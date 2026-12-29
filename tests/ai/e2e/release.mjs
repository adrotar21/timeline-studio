import {start} from './release-setup.mjs'; import * as H from '../../live/e2e/h.mjs'; import {plan} from './plan.mjs'; import fs from 'fs'; import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
let n=0,bad=0;const ok=(c,l)=>{n++;if(!c)bad++;console.log(c?'✓':'✗',l)};
const mcp=async u=>{const c=new Client({name:'t',version:'1'});await c.connect(new StreamableHTTPClientTransport(new URL(u+'/mcp')));return{c,call:async(name,a)=>{const r=await c.callTool({name,arguments:a});return{err:!!r.isError,text:r.content.map(x=>x.text).join('\n')}}}};
const b=await H.browser();let S=await start();
const a=await H.person(b,S.app,{solo:plan});await H.shareLive(a);await H.live(a);const L=await a.evaluate(()=>TLSLive._test.links());
let m=await mcp(S.ai);ok((await m.c.listTools()).tools.length===3,'three tools');
let r=await m.call('read_timeline',{link:L.edit});ok(!r.err&&/Mount and housing/.test(r.text),'reads through the private door');
r=await m.call('suggest_changes',{link:L.edit,summary:'s',assistant:'Claude',items:[{action:'edit',id:'h2',date:'2027-01-29',why:'w'}]});ok(!r.err&&/Suggested 1 change/.test(r.text),'suggests');
await H.until(async()=>/Review/.test(await a.innerText('#btn-ai')),6000,'arrives');ok(true,'arrives in the open page');
r=await m.call('check_suggestions',{link:L.edit});ok(/waiting/.test(r.text),'checks');
r=await m.call('read_timeline',{link:L.view});ok(!r.err&&/view only/.test(r.text),'view-only link reads');r=await m.call('suggest_changes',{link:L.view,summary:'s',assistant:'C',items:[{action:'edit',id:'h2',date:'2027-01-29',why:'w'}]});ok(r.err&&/view-only/.test(r.text),'and can\'t suggest');
r=await m.call('read_timeline',{link:L.edit.slice(0,-3)+'abc'});ok(r.err&&/doesn't open/.test(r.text),'wrong key');
r=await m.call('read_timeline',{link:'https://x/#live='+'A'.repeat(22)+','+'B'.repeat(43)});ok(r.err&&/isn't there/.test(r.text),'missing timeline: '+r.text.slice(0,60));
/* one exact count per timeline */
let refused=0;for(let i=0;i<34;i++)if((await m.call('check_suggestions',{link:L.edit})).err)refused++;ok(refused>=4&&refused<=12,'30 calls a minute for one timeline, then it says wait ('+refused+' of 34 refused)');
/* people are never held up by it, and nobody else gets the door */
const pub=(p,h={},method='GET')=>fetch(S.relay+p,{method,headers:h}).then(x=>x.status);
ok(await pub('/v1/room/'+'A'.repeat(22))===403,'the public address still wants the app\'s own origin');ok(await pub('/v1/room/'+'A'.repeat(22),{'X-Caller':'ai','CF-Worker':'timeline-studio-ai'})===403,'a claimed header opens nothing');
const live=await S.mf.getWorker('ai');void live;
const door=await S.mf.getBindings('ai').then(x=>x.LIVE);
for(const[me,body]of[['POST','x'],['PUT','x'],['DELETE',null]])ok((await door.fetch('https://live/v1/room/'+'A'.repeat(22),{method:me,body:body||undefined})).status===405,'the door refuses '+me);ok((await door.fetch('https://live/v1/room/'+'A'.repeat(22))).status===405,'and a plain visit');ok((await door.fetch('https://live/other')).status===404,'and other paths');
/* the front of the connector */
const home=await fetch(S.ai+'/');ok(home.status===200&&/ai\.timelinestudio\.io\/mcp/.test(await home.text()),'its page says what it is');
for(const p of['/connector','/sample','/connector-check.js','/app.js'])ok((await fetch(S.ai+p)).status===404,'no trial page '+p);
ok((await fetch(S.ai+'/mcp',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json'},body:'{}'})).status===403,'other websites can\'t call it');
/* large */
const big={...plan,items:Array.from({length:1000},(_,i)=>({...plan.items[0],id:'x'+i,name:'Item '+i,row:i%20}))};
const g=await H.person(b,S.app,{solo:big});await H.shareLive(g);await H.live(g);const G=await g.evaluate(()=>TLSLive._test.links());r=await m.call('read_timeline',{link:G.edit});ok(!r.err&&/page 2/.test(r.text),'1,000 items');
await m.c.close();for(const x of[a,g]){const e=x.errs.filter(q=>!/ERR_FAILED|429|ERR_TUNNEL/.test(q));ok(!e.length,'page errors '+e);await x.context().close()}await S.stop();
/* switched off, limits, trouble */
S=await start({ai:{PAUSED:'1'}});m=await mcp(S.ai);r=await m.call('read_timeline',{link:L.edit});ok(r.err&&/switched off/.test(r.text),'PAUSED on the connector: '+r.text.slice(0,70));
let p=await H.person(b,S.app,{solo:plan});await H.shareLive(p);await H.live(p);ok(true,'and people still edit live');await p.context().close();await m.c.close();await S.stop();
S=await start({live:{PAUSED:'1'}});m=await mcp(S.ai);r=await m.call('read_timeline',{link:L.edit});ok(r.err&&/switched off for now/.test(r.text),'live editing off: the AI is told');await m.c.close();await S.stop();
S=await start({most:3});p=await H.person(b,S.app,{solo:plan});await H.shareLive(p);await H.live(p);const Q=await p.evaluate(()=>TLSLive._test.links());m=await mcp(S.ai);const rs=[];for(let i=0;i<5;i++)rs.push(await m.call('read_timeline',{link:Q.edit}));ok(rs.slice(0,3).every(x=>!x.err)&&rs.slice(3).every(x=>x.err&&/Too many requests at once/.test(x.text)),'the shared limit: '+rs.map(x=>+x.err));
const p2=await H.person(b,Q.edit,{});await H.live(p2);ok(true,'a person joins while the connector is at its limit');await m.c.close();await S.stop();
S=await start({relay:c=>c.replace('return await openRoom(request, this.env, m[1]);',"throw new Error('Exceeded allowed duration in Durable Objects free tier.');")});m=await mcp(S.ai);r=await m.call('read_timeline',{link:Q.edit});ok(r.err&&/today's free limit/.test(r.text),'daily limit used up: '+r.text.slice(0,70));await m.c.close();await S.stop();
console.log(n-bad,'of',n);await b.close();process.exit(bad?1:0);
