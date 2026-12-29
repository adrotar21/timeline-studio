// Everything that can go wrong for the AI: what it is told. Needs stage2 on 8300.
import * as H from '../../live/e2e/h.mjs'; import {plan} from './plan.mjs'; import fs from 'fs'; import {Miniflare} from 'miniflare'; import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
let ok=0,bad=0;const is=(c,m,t)=>{c?ok++:bad++;console.log((c?'✓ ':'✗ ')+m+(t?'\n     '+String(t).replace(/\n/g,' ').slice(0,250):''))};
const client=async port=>{const c=new Client({name:'t',version:'1'});await c.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+port+'/mcp')));return async(name,a)=>{try{const r=await c.callTool({name,arguments:a});return{e:!!r.isError,t:r.content.map(x=>x.text).join('\n')}}catch(e){return{thrown:true,t:e.message}}}};
const code=fs.readFileSync('dist/ai-worker.mjs','utf8'),conn=async(port,relay)=>{const m=new Miniflare({modules:true,script:code,scriptPath:'ai.mjs',host:'127.0.0.1',port,compatibilityDate:'2026-06-01',compatibilityFlags:['nodejs_compat'],bindings:{RELAY:relay,APP_ORIGIN:'http://localhost:8300'}});await m.ready;return m};
/* stands between the connector and the real relay; the first letters of the address say what goes wrong */
const proxy=new Miniflare({modules:true,host:'127.0.0.1',port:8971,compatibilityDate:'2026-06-01',script:`export default{async fetch(q){const u=new URL(q.url),[,mode,...rest]=u.pathname.split('/');if(mode==='r429')return new Response(null,{status:429});if(mode==='r500')return new Response('x',{status:500});
 const close=(c,r)=>{const[a,b]=Object.values(new WebSocketPair());b.accept();b.close(c,r);return new Response(null,{status:101,webSocket:a,headers:{'Sec-WebSocket-Protocol':'tls-live.v1'}})};if(/^c4/.test(mode)){const[c,r]=mode.slice(1).split('-');return close(+c,r||'')}
 const r=await fetch('http://127.0.0.1:8965/'+rest.join('/'),{headers:q.headers}),up=r.webSocket;up.binaryType='arraybuffer';up.accept();const[a,b]=Object.values(new WebSocketPair());b.binaryType='arraybuffer';b.accept();
 b.addEventListener('message',e=>{const t=typeof e.data==='string'?0:new Uint8Array(e.data)[0];if(t===3&&mode==='drop'){up.send(e.data);b.close(1011,'');return}if(t===3&&mode==='full'){b.close(4013,'too big');return}if(t===3&&mode==='silent')return;up.send(e.data)});up.addEventListener('message',e=>{if(mode==='mute')return;b.send(e.data)});return new Response(null,{status:101,webSocket:a,headers:{'Sec-WebSocket-Protocol':'tls-live.v1'}})}}`});await proxy.ready;
const b=await H.browser(),a=await H.person(b,'http://localhost:8300/',{solo:plan});await H.shareLive(a);await H.live(a);await a.waitForTimeout(1200);const L=await a.evaluate(()=>TLSLive._test.links()),link=L.edit;
const call=await client(9200),one=(d='2027-01-29')=>({summary:'s',assistant:'Claude',items:[{action:'edit',id:'h2',date:d,why:'moved'}]});let r;
r=await call('read_timeline',{link:'https://example.com/plan'});is(r.e&&/Copy link/.test(r.t),'not a timeline link',r.t);
r=await call('read_timeline',{link:link.slice(0,-9)});is(r.e&&/Part of the link is missing/.test(r.t),'part of the link missing',r.t);
r=await call('read_timeline',{link:link.slice(0,-6)+'AAAAAA'});is(r.e&&/last part of it is wrong/.test(r.t),'link with a wrong key',r.t);
r=await call('read_timeline',{link:link.replace(/live=.{22}/,'live=AAAAAAAAAAAAAAAAAAAAAA')});is(r.e&&/isn't there any more/.test(r.t),'timeline that does not exist',r.t);
r=await call('read_timeline',{link:L.owner});is(r.e&&/private owner link/.test(r.t),'owner link',r.t);
r=await call('read_timeline',{link:L.view});is(!r.e&&/view only: you can read/.test(r.t),'view-only link reads');
r=await call('suggest_changes',{link:L.view,...one()});is(r.e&&/view-only link/.test(r.t),'view-only link can not suggest',r.t);
r=await call('check_suggestions',{link:L.view});is(r.e&&/edit link/.test(r.t),'view-only link can not see suggestions',r.t);
r=await call('check_suggestions',{link});is(!r.e&&/no suggestions/.test(r.t),'nothing suggested yet',r.t);
r=await call('suggest_changes',{link,summary:'s',assistant:'Claude',items:[{action:'edit',id:'h2',date:'2027-01-29',why:'ok'},{action:'edit',id:'nope',date:'2027-02-30',why:'x'},{action:'edit',id:'h3',status:'Great',why:'x'}]});is(r.e&&/Change 2/.test(r.t)&&/Change 3|Statuses/.test(r.t)&&/Nothing was suggested/.test(r.t),'one bad change: the whole list waits, each fault named',r.t);
is(await a.evaluate(()=>TLSLiveAI._t.sets().length)===0,'and nothing reached the timeline');
r=await call('suggest_changes',{link,summary:'s',assistant:'Claude'});is(r.e&&/no changes in the list/.test(r.t),'empty list',r.t);
r=await call('suggest_changes',{link,summary:'s',assistant:'Claude',items:Array.from({length:41},()=>one().items[0])});is(r.e&&/At most 40/.test(r.t),'more than 40',r.t);
r=await call('suggest_changes',{link,...one(),items:[{action:'edit',id:'h2',date:7,why:'x'}]});is((r.e||r.thrown)&&/date/.test(r.t),'a field of the wrong kind',r.t);
r=await call('suggest_changes',{link,items:one().items});is((r.e||r.thrown)&&/summary|assistant/.test(r.t),'a field left out',r.t);
r=await call('read_timeline',{link,lane:'Marketing'});is(r.e&&/Hardware/.test(r.t),'a lane that does not exist',r.t);
r=await call('suggest_changes',{link,...one(),summary:'x'.repeat(230000)});is((r.e||r.thrown),'far too much text at once',r.t);
const two=await Promise.all([call('suggest_changes',{link,...one('2027-01-29')}),call('suggest_changes',{link,...one('2027-02-02'),assistant:'Codex'})]);await a.waitForTimeout(900);is(two.every(x=>!x.e)&&await a.evaluate(()=>TLSLiveAI._t.sets().length)===2,'two AIs at the same moment: both lists arrive');
r=await call('suggest_changes',{link,...one('2027-01-29')});await a.waitForTimeout(500);is(!r.e&&/already on/.test(r.t)&&await a.evaluate(()=>TLSLiveAI._t.sets().length)===2,'the same list sent twice is not added twice',r.t);
/* through the troubled line */
const mk=async(port,mode)=>{const m=await conn(port,'http://127.0.0.1:8971/'+mode);return[await client(port),m]};let port=9300;
for(const[mode,want,what,write] of [['c4003-replaced',/replaced the links/,'links replaced'],['c4010-ended',/owner has ended/,'ended'],['c4008-full',/full: 30 people/,'full'],['c4031-off',/switched off/,'live editing switched off'],['c4031-limit',/midnight UTC/,'daily free limit used up'],['c4031-trouble',/has a problem/,'live server in trouble'],['c4029-busy',/Wait a minute/,'too many at once'],['r429',/Wait a minute/,'too many at once (before connecting)'],['r500',/can't be reached/,'live server answers with an error'],['full',/no room for more/,'no room for more suggestions',1],['drop',/may or may not/,'line lost right after sending',1]]){
  const[c,m]=await mk(++port,mode),q=await c(write?'suggest_changes':'read_timeline',write?{link,...one('2027-03-0'+(port%9+1))}:{link});is(q.e&&want.test(q.t),what,q.t);await m.dispose()}
{const m=await conn(++port,'http://127.0.0.1:1');const c=await client(port),q=await c('read_timeline',{link});is(q.e&&/can't be reached/.test(q.t),'live server can not be reached',q.t);await m.dispose()}
{const[c,m]=await mk(++port,'mute'),[c2,m2]=await mk(++port,'silent');const[q,w]=await Promise.all([c('read_timeline',{link}),c2('suggest_changes',{link,...one('2027-03-20')})]);is(q.e&&/too long to open/.test(q.t),'no answer for 15 seconds',q.t);is(w.e&&/may or may not/.test(w.t),'no answer after sending',w.t);await m.dispose();await m2.dispose()}
/* the timeline moves on */
await a.evaluate(()=>{App.snap();App.proj.items=App.proj.items.filter(i=>i.id!=='h2');App.sched()});await a.waitForTimeout(1500);r=await call('suggest_changes',{link,...one('2027-03-25')});is(r.e&&/h2/.test(r.t),'an item deleted since the AI read it',r.t);
{let n=0,last;for(;n<40;n++){last=await call('check_suggestions',{link});if(last.e)break}is(last.e&&/this timeline. Wait a minute/.test(last.t),'too many calls for one timeline ('+n+' more)',last.t)}
console.log(ok+' passed, '+bad+' failed');await b.close();await proxy.dispose();process.exit();
