// What the person sees when something goes wrong while going through suggestions
import * as H from '../../live/e2e/h.mjs'; import {plan} from './plan.mjs';
let ok=0,bad=0;const is=(c,m)=>{c?ok++:bad++;console.log(c?'✓':'✗',m)};const b=await H.browser(),U='http://localhost:8300/';
const mk=async()=>{const a=await H.person(b,U,{solo:plan,vp:{width:1440,height:760}});const u=await H.shareLive(a);await a.evaluate(()=>document.getElementById('lv-modal').remove());await H.live(a);return[a,u]};
const leave=(p,items,x={})=>p.evaluate(async([items,x])=>{const t=TLSLiveAI._t,r=t.take(JSON.stringify({assistant:'Claude',summary:'S',items,...x}));if(r.bad)throw new Error(r.bad);await t.leave(r.set)},[items,x]);
const [a,u]=await mk(),c=await H.person(b,u,{vp:{width:1440,height:760}});await H.live(c);const it=(p,id)=>p.evaluate(id=>App.gi(id),id),toast=p=>p.locator('.toast').allTextContents().then(x=>x.join(' | '));
// connection lost while accepting
await leave(a,[{action:'edit',id:'h2',date:'2027-01-29',why:'m'},{action:'edit',id:'s1',progress:40,why:'m'}]);await a.waitForTimeout(600);await a.click('#btn-ai');
await a.context().setOffline(true);await a.evaluate(()=>TLSLive._L.conn.ws.close());await a.waitForTimeout(300);await a.locator('.lv-ai-all .btn-primary').click();await a.waitForTimeout(500);
is((await it(a,'h2')).date==='2027-01-29'&&(await it(c,'h2')).date==='2027-01-15','offline: accepting works here, others do not see it yet');is(/Offline/.test(await a.textContent('#file-subtitle')),'and the top bar says so: '+await a.textContent('#file-subtitle'));
// meanwhile someone else skips one of them
await c.waitForTimeout(300);await c.click('#btn-ai');await c.locator('.lv-ai-c').nth(1).locator('.lv-text').click();await c.waitForTimeout(300);
await a.context().setOffline(false);await H.live(a);await H.same([a,c],'back online');await a.waitForTimeout(500);
is((await it(c,'h2')).date==='2027-01-29','back online: it arrives for the others');
const st=await Promise.all([a,c].map(p=>p.evaluate(()=>JSON.stringify(TLSLiveAI._t.sets()[0].done.map(d=>d&&d.y)))));is(st[0]===st[1],'both see the same decisions '+st);
// something deleted since
await leave(a,[{action:'edit',id:'v2',end:'2027-03-20',why:'m'},{action:'edit',id:'v3',date:'2027-03-15',why:'m'}]);await a.waitForTimeout(500);await c.evaluate(()=>{App.snap();App.proj.items=App.proj.items.filter(i=>i.id!=='v3');App.sched()});await a.waitForTimeout(900);
const card=a.locator('.lv-ai-c:not(.done)').nth(1);is(/not on the timeline any more/.test(await card.textContent())&&await card.locator('.lv-ai-b .btn').isDisabled(),'item deleted since: says so and can not be accepted');
is(/Accept 1/.test(await a.textContent('.lv-ai-all .btn-primary')),'the other one still can');await a.locator('.lv-ai-all .btn-primary').click();await a.waitForTimeout(500);await a.locator('.lv-ai-c:not(.done) .lv-text').first().click();await a.waitForTimeout(400);
// two people accept the same at once
await leave(a,[{action:'add',id:'z',type:'milestone',name:'Review',lane:'Hardware',date:'2027-02-03',why:'m'}]);await a.waitForTimeout(700);await Promise.all([a,c].map(p=>p.locator('.lv-ai-c:not(.done) .lv-ai-b .btn').first().click()));await H.same([a,c],'both');is(await a.evaluate(()=>App.proj.items.filter(i=>i.name==='Review').length)===1,'two people accept the same new item: one item');
// clipboard refused
await a.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('no'))}})});await a.waitForTimeout(500);await a.getByRole('button',{name:'Copy the request'}).click();await a.waitForTimeout(300);
is(await a.evaluate(()=>{const t=document.querySelector('#lv-modal textarea');return !!t&&t.selectionEnd-t.selectionStart===t.value.length&&/#live=/.test(t.value)}),'copying not allowed by the browser: the text shows, selected');await a.keyboard.press('Escape');await a.evaluate(()=>{const m=document.getElementById('lv-modal');m&&m.remove()});
// Codex not installed
await a.evaluate(()=>{HTMLAnchorElement.prototype.click=function(){}});await a.getByRole('button',{name:'Open in Codex'}).click();await a.waitForTimeout(3300);is(/Codex/.test(await toast(a)),'the app does not open: '+await toast(a));
// ended while the list is open
await leave(a,[{action:'edit',id:'h1',progress:90,why:'m'}]);await c.waitForTimeout(800);await a.evaluate(()=>fetch);await a.click('#lv-share');await a.locator('#lv-modal .lv-text',{hasText:'End sharing'}).click();await a.locator('#lv-modal .btn-danger').click();await c.waitForTimeout(900);
const p0=(await it(c,'h1')).progress,btn=c.locator('.lv-ai-c:not(.done) .lv-ai-b .btn').first();const vis=await btn.isVisible().catch(()=>false);if(vis&&!await btn.isDisabled())await btn.click();await c.waitForTimeout(400);
is(!vis||(await it(c,'h1')).progress===p0,'ended while the list is open: nothing can be accepted into nowhere');is(/Sharing has ended/.test(await c.textContent('#lv-bar')),'and says that sharing has ended');console.log('   panel then: '+await c.evaluate(()=>{const e=document.getElementById('lv-ai');return e?e.textContent.slice(0,160):'closed'}));
// AI clicked while still opening
const d=await H.person(b,u,{});is(await d.locator('#lv-card').textContent().then(t=>/isn't there/.test(t)),'an ended link says what happened');await d.click('#btn-ai').catch(()=>{});await d.waitForTimeout(300);console.log('   AI button there: '+await toast(d));
// the server can not be reached when making it live from the AI button
const e=await H.person(b,U,{solo:plan});await e.route(/:8965/,r=>r.abort());await e.click('#btn-ai');await e.click('#lv-modal .btn-primary');await e.waitForFunction(()=>document.querySelector('#lv-modal .lv-err').textContent,null,{timeout:25000}).catch(()=>{});const er=await e.textContent('#lv-modal .lv-err');is(/Couldn't reach/.test(er)&&!await e.evaluate(()=>TLSLive._L.on),'can not make it live: '+er);
for(const p of [a,c,d,e])for(const x of p.errs)if(!/ERR_|WebSocket|404/.test(x)){bad++;console.log('page error',x)}
console.log(ok+' passed, '+bad+' failed');await b.close();
