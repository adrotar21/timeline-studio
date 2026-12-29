// The last release (0.52.0) and the one before live co-editing knew AIs (0.51.1), open next to this one while an AI changes things by itself
// A page of an old version is served from its own folder, at the same address
import * as H from '../../live/e2e/h.mjs'; import {plan} from './plan.mjs'; import {mcp} from './ai-lib.mjs'; import fs from 'fs'; import path from 'path';
let ok=0,bad=0;const is=(c,m,x)=>{c?ok++:bad++;console.log(c?'✓':'✗',m,c||x===undefined?'':'\n     got: '+JSON.stringify(x).slice(0,500))};
const b=await H.browser(),U='http://localhost:8300/',vp={width:1440,height:860},ai=await mcp(),T={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const old=async(dir,url)=>{const ctx=await b.newContext({viewport:vp});await ctx.grantPermissions(['local-network-access']);await ctx.route(/^http:\/\/localhost:8300\//,r=>{const u=new URL(r.request().url()),f=dir+(u.pathname==='/'?'/index.html':u.pathname);return fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),contentType:T[path.extname(f)]||'application/octet-stream'}):r.fulfill({status:404})});
  await ctx.addInitScript(()=>addEventListener('DOMContentLoaded',()=>{App._LICENSING_ENABLED=false}));const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));await p.goto(url);await H.live(p).catch(async e=>{console.log(dir,p.errs,await p.evaluate(()=>[TLSLive?._L?.started,TLSLive?._L?.conn?.state,document.body.innerText.slice(0,300)]).catch(String));throw e});return p};
const it=(p,id)=>p.evaluate(id=>JSON.parse(JSON.stringify(App.gi(id))),id),set=(p,id,o)=>p.evaluate(([id,o])=>{App.snap();Object.assign(App.gi(id),o);App.sched()},[id,o]);
const make=(u,changes)=>ai.call('make_changes',{link:u,summary:'Ticket closed',assistant:'Claude',changes});
const a=await H.person(b,U,{solo:plan,vp});const u=await H.shareLive(a);await a.evaluate(()=>document.getElementById('lv-modal').remove());await H.live(a);
const o2=await old('/tmp/v520',u),o1=await old('/tmp/v511',u);is(await o2.evaluate(()=>TLSLive.BUILD)==='2026-12-29a'&&await o1.evaluate(()=>!window.TLSAI),'three versions have it open');
await a.evaluate(()=>TLSLiveAI._t.allow(true));await H.live(a);await a.waitForTimeout(900);is(!(await it(o2,'h1')).x&&await o2.evaluate(()=>TLSLiveAI._t.sets().length)===0,'the older ones don\'t trip over the switch');
let r=await make(u,[{id:'h1',status:'Complete',seen:{status:'On Track'},add_note:'n',why:'w'}]);await H.wait(900);const l=await Promise.all([a,o2,o1].map(p=>it(p,'h1')));is(!r.err&&l.every(x=>x.status==='complete'&&x.notes==='n'),'the change shows in all three',r.text);
is(await o2.evaluate(()=>TLSLiveAI._t.sets().length===1&&TLSLiveAI._t.sets()[0].done[0].y===true)&&!await o2.locator('#btn-ai .tg-n').count(),'0.52.0 lists it as accepted, nothing waits');
for(const[p,n]of[[o2,'0.52.0'],[o1,'0.51.1']]){await p.click('#lv-share');await p.locator('#lv-modal .lv-text',{hasText:'Changes and earlier'}).click();await p.waitForTimeout(700);const t=await p.locator('.lv-feed').textContent();is(/Claude \(AI\) changed Mount and housing/.test(t),n+' has it in the history',t);await p.evaluate(()=>document.getElementById('lv-modal').remove())}
await set(o1,'h1',{owner:'Someone old'});await set(o2,'s1',{progress:33});await H.wait(900);
await a.click('#btn-ai');await a.locator('#lv-ai .lv-ai-c.made .btn').first().click();await H.wait(900);const m=await Promise.all([a,o2,o1].map(p=>it(p,'h1')));is(m.every(x=>x.status==='on-track'&&!x.notes&&x.owner==='Someone old'),'undone here: undone in all three, their own edits stay',m);
is(await o2.evaluate(()=>TLSLiveAI._t.sets()[0].done[0].y===false),'0.52.0 then lists it as skipped');
// only old pages are left: what this version stored stays, and an AI still works by the switch
await a.context().close();await set(o1,'h3',{progress:10});await o1.evaluate(()=>TLSLive._L.conn.compact());await H.wait(900);r=await make(u,[{id:'v1',status:'Complete',seen:{status:'On Track'},why:'w'}]);is(/right away/.test(r.text)&&await H.until(async()=>(await it(o1,'v1')).status==='complete',4000),'an old version stores the full copy: the switch and the records survive',r.text);
r=await make(u,[{id:'h1',status:'Complete',seen:{status:'On Track'},why:'w'}]);is(r.err&&/undone this same change/.test(r.text),'and so does the undo',r.text);
const c=await H.person(b,u,{vp});await H.live(c);is(await c.evaluate(()=>TLSLiveAI._t.sets().filter(s=>s.now).length)===2,'and this version finds them again');await H.same([c,o2],'at the end');
for(const p of[o1,o2,c])for(const x of p.errs)if(!/ERR_|WebSocket|404/.test(x)){bad++;console.log('page error',x)}
console.log(ok+' passed, '+bad+' failed');await b.close();await ai.close();process.exit(bad?1:0);
