// Direct changes under pressure: junk in the switch, too many, no room, a lost answer, offline, a phone
import * as H from '../../live/e2e/h.mjs'; import {plan} from './plan.mjs'; import {mcp} from './ai-lib.mjs';
let ok=0,bad=0;const is=(c,m,x)=>{c?ok++:bad++;console.log(c?'✓':'✗',m,c||x===undefined?'':'\n     got: '+JSON.stringify(x).slice(0,500))};
const b=await H.browser(),U='http://localhost:8300/',vp={width:1440,height:860},ai=await mcp();
const a=await H.person(b,U,{solo:plan,vp});const u=await H.shareLive(a);await a.evaluate(()=>document.getElementById('lv-modal').remove());await H.live(a);
const it=(p,id)=>p.evaluate(id=>JSON.parse(JSON.stringify(App.gi(id))),id),make=(changes,x={})=>ai.call('make_changes',{link:u,summary:'S',assistant:'Claude',changes,...x}),access=async()=>JSON.parse((await ai.call('read_timeline',{link:u})).text).access;
const put=(k,v,raw)=>a.evaluate(async([k,v,raw])=>{const L=TLSLive._L,m=L.model.doc.getMap('ai');const q=raw?v:await L.crypt.sealHist(new TextEncoder().encode(typeof v==='string'?v:JSON.stringify(v)));L.model.doc.transact(()=>m.set(k,q),'stamp')},[k,v,raw]).then(()=>H.live(a)).then(()=>H.wait(850));
const later=()=>H.wait(60500-Date.now()%60000);
// the switch only counts when it is what the app writes, sealed with the edit link's key
for(const[v,raw,n]of[[true,1,'true'],[{y:1},1,'not sealed'],['{',0,'broken'],[{y:true},0,'y is not 1'],[{y:'1'},0,'text'],[[1],0,'a list'],['null',0,'null']]){await put('on',v,raw);is(/switched off/.test(await access()),'junk in the switch means off: '+n)}
is(await a.evaluate(()=>TLSLiveAI._t.may()===null||!TLSLiveAI._t.may().y),'the app reads it the same way');
await put('on',{y:1,n:'<b>x</b>'.repeat(20),t:'soon',tz:'Nowhere/Land'});let r=await make([{id:'h1',status:'Complete',seen:{status:'On Track'},why:'w'}]);is(/right away/.test(r.text),'a time zone that doesn\'t exist: works, in UTC',r.text);
await a.click('#btn-ai');is(!await a.locator('#lv-ai .lv-ai-may b b').count()&&(await a.textContent('#lv-ai .lv-ai-may .lv-note')).length<90,'a strange name shows as text, cut short',await a.textContent('#lv-ai .lv-ai-may'));
await a.evaluate(()=>TLSLiveAI._t.allow(true));await H.live(a);await H.wait(900);
// a time zone where it is another day
const tz=['Pacific/Kiritimati','Pacific/Pago_Pago'];const days=[];for(const z of tz){await put('on',{y:1,n:'n',t:1,tz:z});await make([{id:'h1',status:days.length?'At Risk':'Off Track',seen:{status:(await it(a,'h1')).status==='complete'?'Complete':'Off Track'},why:'w'}]);await H.wait(500);days.push((await it(a,'h1')).statusDate)}
is(days[0]!==days[1]&&days.every((d,i)=>d===new Date().toLocaleDateString('en-CA',{timeZone:tz[i]})),'the date of a status is the day where the people are: '+days);
// room: 58 finished lists and 3 that wait. The waiting ones stay.
await a.evaluate(async()=>{const L=TLSLive._L,m=L.model.doc.getMap('ai'),s=o=>L.crypt.sealHist(new TextEncoder().encode(JSON.stringify(o))),r=[];
  for(let i=0;i<61;i++){const k=(1000+i).toString(36).padStart(9,'0')+'abc'+(i<10?'0':'')+i;r.push(['s'+k,await s({t:Date.now()-9e7,by:'Old',sum:'L'+i,ch:[{a:'edit',id:'h1',x:'M',why:'w',set:{progress:i+1},was:{progress:70}}]})]);if(i>2)r.push(['d'+k+':0',await s({y:1,n:'P',t:1})])}
  L.model.doc.transact(()=>{for(const[k,v]of r)m.set(k,v)},'stamp')});await H.live(a);await H.wait(900);await later();
r=await make([{id:'h2',status:'Complete',seen:{status:'On Track'},why:'w'}]);await H.wait(600);const S=await a.evaluate(()=>{const m=TLSLive._L.model.doc.getMap('ai'),k=[...m.keys()];return{s:k.filter(x=>x[0]==='s').length,old:k.filter(x=>/^s0000000r[s-u]/.test(x)).length,loose:k.filter(x=>x[0]==='d'&&!m.has('s'+x.slice(1).split(':')[0])).length,on:m.has('on'),wait:TLSLiveAI._t.sets().filter(s=>!s.done[0]).length,made:TLSLiveAI._t.sets().filter(s=>s.now).length}});
is(!r.err&&S.s===60&&S.old===3&&S.wait===3&&!S.loose&&S.on&&S.made>=1,'no more than 60 kept: finished ones make room, waiting ones and the switch stay',S);
// at most 60 an hour, counted from what is there
await a.evaluate(async()=>{const L=TLSLive._L,m=L.model.doc.getMap('ai'),s=o=>L.crypt.sealHist(new TextEncoder().encode(JSON.stringify(o))),r=[];for(let i=0;i<3;i++){const k=(Date.now()-1000+i).toString(36).padStart(9,'0')+'zz'+i;const ch=Array.from({length:19},(x,j)=>({a:'edit',id:'h1',x:'M',why:'w',set:{progress:j+1},was:{progress:0}}));r.push(['s'+k,await s({t:Date.now()-6e4,by:'Loop',now:1,ch})]);for(let j=0;j<19;j++)r.push(['d'+k+':'+j,await s({y:1,n:'Loop (AI)',t:1})])}L.model.doc.transact(()=>{for(const[k,v]of r)m.set(k,v)},'stamp')});await H.live(a);await H.wait(900);
r=await make([{id:'s1',progress:90,seen:{progress:25},why:'w'}]);is(r.err&&/60 is the most/.test(r.text)&&(await it(a,'s1')).progress===25,'an AI stuck in a loop is stopped at 60 an hour',r.text);
await a.evaluate(()=>{const m=TLSLive._L.model.doc.getMap('ai');TLSLive._L.model.doc.transact(()=>{for(const k of[...m.keys()])if(/zz\d(:|$)/.test(k))m.delete(k)},'stamp')});await H.live(a);await H.wait(900);
// 20 at once is the most in one call
r=await make(Array.from({length:21},()=>({id:'h1',progress:1,why:'w'}))).catch(e=>({err:true,text:String(e)}));is(r.err,'21 in one call: refused');
r=await make(['h1','s1','v1','h3','s2','v2'].map((id,i)=>({id,progress:91+i,seen:{progress:{h1:70,s1:25}[id]||0},why:'w'})));await H.wait(600);is(!r.err&&(await it(a,'v2')).progress===96,'six items in one call',r.text);
// offline undo
if(!await a.locator('#lv-ai').count())await a.click('#btn-ai');await a.context().setOffline(true);await a.evaluate(()=>TLSLive._L.conn.ws.close());await H.wait(300);await a.locator('#lv-ai .lv-ai-c.made',{hasText:'Data labeling'}).first().locator('.btn').click();await H.wait(400);is((await it(a,'v2')).progress===0,'offline: undo works here');
await a.context().setOffline(false);await H.live(a);await H.wait(900);r=JSON.parse((await ai.call('read_timeline',{link:u,find:'Data labeling'})).text);is(!r.items[0].progress,'and arrives once back online');
// an app window with someone typing a note in it, while an AI adds one
await a.evaluate(()=>{TLSLiveAI._t.open(false);App.sel=['v1'];App.editItem=App.gi('v1');App.renderPanel(App.gi('v1'))});const n=a.locator('#pp-notes');const has=await n.count();if(has){await n.click();await n.pressSequentially('Mine');r=await make([{id:'v1',add_note:'From the AI',why:'w'}]);await H.wait(600);await a.evaluate(()=>document.activeElement.blur());await H.wait(900);const x=await it(a,'v1');is(/Mine/.test(x.notes),'someone typing in the notes keeps what they typed',x.notes);console.log('     notes then: '+JSON.stringify(x.notes))}else console.log('  (no notes field found)');
// links replaced: the switch starts off again
await a.evaluate(()=>{const m=document.getElementById('lv-modal');m&&m.remove()});await a.click('#lv-share');await a.locator('#lv-modal .lv-text',{hasText:'Replace links'}).click();await a.locator('#lv-modal .btn-primary, #lv-modal .btn-danger').first().click();await a.waitForTimeout(6000);const u2=await a.evaluate(()=>TLSLive._test.links().edit);
r=JSON.parse((await ai.call('read_timeline',{link:u2})).text);is(u2!==u&&/switched off/.test(r.access),'new links: direct changes start switched off',r.access);r=await make([{id:'h1',progress:5,seen:{progress:91},why:'w'}]);is(r.err&&/replaced the links/.test(r.text),'and the old link changes nothing',r.text);
// phone
const p=await H.person(b,u2,{vp:{width:390,height:780}});await H.live(p);await p.evaluate(()=>TLSLiveAI._t.allow(true));await p.evaluate(()=>TLSLiveAI._t.open(true));await p.waitForTimeout(400);is(await p.evaluate(()=>{const e=document.getElementById('lv-ai'),w=e.getBoundingClientRect();return w.left>=0&&w.right<=390&&e.scrollWidth<=e.clientWidth+1}),'fits a phone');await p.screenshot({path:'/tmp/direct-phone.png'});
for(const q of[a,p])for(const x of q.errs)if(!/ERR_|WebSocket|404/.test(x)){bad++;console.log('page error',x)}
console.log(ok+' passed, '+bad+' failed');await b.close();await ai.close();process.exit(bad?1:0);
