// Changes an AI makes by itself: the switch, a change with the app closed, the history, the undo, and what must not get through
import * as H from '../../live/e2e/h.mjs'; import {plan} from './plan.mjs'; import {mcp} from './ai-lib.mjs';
let ok=0,bad=0;const is=(c,m,x)=>{c?ok++:bad++;console.log(c?'✓':'✗',m,c||x===undefined?'':'\n     got: '+(typeof x==='string'?x:JSON.stringify(x)).slice(0,600))};
const b=await H.browser(),U='http://localhost:8300/',vp={width:1440,height:860};let ai=await mcp();
const mk=async()=>{const a=await H.person(b,U,{solo:plan,vp});const u=await H.shareLive(a);await a.evaluate(()=>document.getElementById('lv-modal').remove());await H.live(a);return[a,u]};
const it=(p,id)=>p.evaluate(id=>JSON.parse(JSON.stringify(App.gi(id))),id),toast=p=>p.locator('.toast').allTextContents().then(x=>x.join(' | '));
const make=(link,changes,x={})=>ai.call('make_changes',{link,summary:'The supplier ticket was closed',assistant:'Claude',on_behalf_of:'Adam',changes,...x});
const read=async(link,find)=>JSON.parse((await ai.call('read_timeline',{link,...(find?{find}:{})})).text);
const undoIn=async(p,name)=>{const c=p.locator('#lv-ai .lv-ai-c.made',{hasText:name}).first();await c.locator('.btn').click();await p.waitForTimeout(500)};
let r;
const [a,u]=await mk();const vlink=await a.evaluate(()=>TLSLive._test.links().view),olink=await a.evaluate(()=>TLSLive._test.links().owner);
// ── off unless someone switches it on
r=await read(u);is(/switched off/.test(r.access),'off by default, and the AI is told',r.access);
r=await make(u,[{id:'h1',status:'Complete',seen:{status:'On Track'},why:'Ticket closed'}]);is(!r.err&&/switched off.*left as suggestions/.test(r.text),'while off, the same call leaves a suggestion',r.text);
await a.waitForTimeout(500);is((await it(a,'h1')).status==='on-track','and nothing on the timeline changed');
r=await make(u,[{id:'h1',status:'Complete',seen:{status:'On Track'},why:'Ticket closed'}]);is(/already on/.test(r.text)&&await a.evaluate(()=>TLSLiveAI._t.sets().length)===1,'sent again: not suggested twice',r.text);
await a.click('#btn-ai');await a.locator('.lv-ai-c .lv-text').first().click();await a.waitForTimeout(300);await H.live(a);await a.waitForTimeout(900);
r=await make(u,[{id:'h1',status:'Complete',seen:{status:'On Track'},why:'Ticket closed'}]);is(/already skipped/.test(r.text)&&await a.evaluate(()=>TLSLiveAI._t.sets().length)===1,'skipped by a person: an AI on a schedule does not leave it again',r.text);
// ── the switch
is(!await a.locator('#lv-ai #lv-ai-may').isChecked(),'the switch shows, off');await a.locator('#lv-ai #lv-ai-may').click();await a.waitForTimeout(700);is(await a.locator('#lv-ai #lv-ai-may').isChecked(),'switched on in the app');
const c=await H.person(b,u,{vp});await H.live(c);await c.click('#btn-ai');await c.waitForTimeout(300);is(await c.locator('#lv-ai #lv-ai-may').isChecked()&&/Switched on by/.test(await c.textContent('#lv-ai .lv-ai-may')),'everyone with the edit link sees who switched it on',await c.textContent('#lv-ai .lv-ai-may'));
await H.live(a);r=await read(u);is(/switched on/.test(r.access),'the AI is told it may',r.access);
await a.locator('#lv-ai .lv-ai-may .lv-text').click();await a.waitForTimeout(200);r=await a.evaluate(()=>navigator.clipboard.readText());is(/scheduled check/.test(r)&&r.includes(u.slice(u.indexOf('#'))),'the request for watching something can be copied',r);
// ── with the app closed
await a.context().close();await c.context().close();await H.wait(400);
r=await make(u,[{id:'h2',status:'Complete',seen:{status:'On Track'},add_note:'Closed in the supplier tracker on Jan 14',add_link:{name:'Ticket',url:'https://example.com/t/1'},why:'The supplier closed the delivery ticket',source:'Supplier tracker, Jan 14'}]);is(!r.err&&/right away/.test(r.text),'a change goes in with nobody there',r.text);
r=await read(u,'h2');is(r.items[0].status==='Complete'&&/Ten units from the supplier\nClosed in the supplier/.test(r.items[0].notes)&&r.items[0].links[0].url==='https://example.com/t/1','and is there when it is read again',r.items[0]);
r=await make(u,[{id:'h2',status:'Complete',seen:{status:'On Track'},add_note:'Closed in the supplier tracker on Jan 14',add_link:{name:'Ticket',url:'https://example.com/t/1'},why:'x'}]);is(/Nothing needed changing/.test(r.text),'the same call again (the answer got lost): not done twice',r.text);
const d=await H.person(b,u,{vp});await H.live(d);let x=await it(d,'h2');is(x.status==='complete'&&x.notes.split('Closed in').length===2&&x.links.length===1&&/^\d{4}-/.test(x.statusDate),'someone opens it later and sees it, once',x);
is(/Claude \(AI\)/.test(await d.textContent('#file-subtitle')),'the top bar says who changed it last',await d.textContent('#file-subtitle'));
await d.evaluate(()=>document.querySelector('#lv-modal')?.remove());await d.click('#btn-ai');await d.waitForTimeout(300);let t=await d.textContent('#lv-ai');is(/Changed by an AI/.test(t)&&/Status.*On Track.*Complete/.test(t)&&/supplier closed/.test(t)&&/Supplier tracker, Jan 14/.test(t),'listed under AI with before, after, why and source',t);await d.screenshot({path:'/tmp/direct-panel.png'});
const hist=async p=>{await p.evaluate(()=>{const m=document.getElementById('lv-modal');m&&m.remove()});await p.click('#lv-share');await p.locator('#lv-modal .lv-text',{hasText:'Changes and earlier'}).click();await p.waitForTimeout(700)};
await hist(d);t=await d.locator('.lv-feed .lv-chg').first().textContent();is(/^Claude \(AI\) changed B-sample cameras delivered: notes, status On Track → Complete, links/.test(t)&&/Undo/.test(t),'in the history under the AI\'s name, with an undo',t);is(/AI makes small changes itself off → on/.test(await d.textContent('.lv-feed')),'and so is switching it on',await d.textContent('.lv-feed'));await d.screenshot({path:'/tmp/direct-hist.png'});
// ── undo, later, by someone else, from the history
await d.locator('.lv-feed .lv-chg').first().getByRole('button',{name:/Undo/}).click();await d.waitForTimeout(1200);x=await it(d,'h2');is(x.status==='on-track'&&x.notes==='Ten units from the supplier'&&!x.links.length&&!x.statusDate,'one press puts all of it back as it was',x);
t=await d.textContent('.lv-feed');is(/Undone by/.test(t),'the history says who undid it',t);is(await d.locator('.lv-feed').getByRole('button',{name:/Undo/}).count()===0,'and has no second undo for it');await d.evaluate(()=>document.getElementById('lv-modal').remove());
await H.live(d);r=await make(u,[{id:'h2',status:'Complete',seen:{status:'On Track'},why:'Ticket closed'}]);is(r.err&&/undone this same change/.test(r.text),'an AI on a schedule can not put back what a person undid',r.text);
r=await ai.call('check_suggestions',{link:u});is(/"made_directly":true/.test(r.text)&&/undone by a person/.test(r.text)&&/skipped/.test(r.text),'and can look up what became of it',r.text);
await d.keyboard.press('Escape');await d.evaluate(()=>App.undo());await d.waitForTimeout(400);is((await it(d,'h2')).status==='complete','the undo is an edit of that person: Ctrl+Z takes it back');await d.evaluate(()=>App.redo());await d.waitForTimeout(900);
// ── what it can't do
const same=async(f,m)=>{const k=JSON.stringify(await H.st(d));const r=await f();await d.waitForTimeout(500);is(r.err&&JSON.stringify(await H.st(d))===k,m,r.text)};
for(const[f,m]of[[{end:'2027-02-01'},'a date'],[{name:'X'},'a name'],[{replace_notes:'x'},'replacing the notes'],[{lane:'Software'},'a lane'],[{remove_link:'x'},'taking a link off'],[{hidden:true},'hiding'],[{action:'remove'},'removing']])await same(()=>make(u,[{id:'h1',...f,why:'w'}]),'directly it can\'t do: '+m);
await same(()=>make(u,[{id:'h1',status:'',seen:{status:'On Track'},why:'w'}]),'nor empty a status');await same(()=>make(u,[{id:'h1',owner:' ',seen:{owner:'Priya Shah'},why:'w'}]),'nor an owner');
await same(()=>make(u,[{id:'h1',status:'Complete',why:'w'}]),'nor change a status without saying what it saw');await same(()=>make(u,[{id:'nope',status:'Complete',seen:{status:''},why:'w'}]),'nor an item that isn\'t there');await same(()=>make(u,[{id:'h1',status:'Shipped',seen:{status:'On Track'},why:'w'}]),'nor a status that isn\'t there');await same(()=>make(u,[{id:'h2',progress:50,seen:{progress:0},why:'w'}]),'nor progress on a milestone');
await same(()=>make(u,[{id:'h1',add_link:{name:'x',url:'javascript:alert(1)'},why:'w'}]),'nor a harmful link');await same(()=>make(u,[{id:'h1',progress:80,seen:{progress:70},why:'w'},{id:'h1',status:'Nope',seen:{status:'On Track'},why:'w'}]),'one bad entry: none of it goes in');
await same(()=>make(vlink,[{id:'h1',status:'Complete',seen:{status:'On Track'},why:'w'}]),'a view-only link changes nothing');await same(()=>make(olink,[{id:'h1',status:'Complete',seen:{status:'On Track'},why:'w'}]),'the owner link is refused');
r=await ai.call('suggest_changes',{link:u,summary:'s',assistant:'Claude',items:[],settings:[{setting:'on',value:true,why:'w'}]});is(r.err,'no setting of that name can be suggested',r.text);
// ── someone changed it since the AI read it
await d.evaluate(()=>{App.snap();App.gi('v1').status='at-risk';App.sched()});await d.waitForTimeout(1100);await same(()=>make(u,[{id:'v1',status:'Complete',seen:{status:'On Track'},why:'w'}]),'changed by a person since: nothing goes in');
r=await make(u,[{id:'v1',status:'Complete',seen:{status:'On Track'},why:'w'}]);is(/"At Risk" now, not "On Track"/.test(r.text),'and it is told what it is now',r.text);
// ── while people have it open
const e=await H.person(b,u,{vp});await H.live(e);r=await make(u,[{id:'s1',progress:60,seen:{progress:25},why:'Sprint closed'},{id:'v2',owner:'Marcus Bell',seen:{owner:'Elena Ruiz'},add_note:'Handed over',why:'Said in the stand-up'}]);await d.waitForTimeout(700);
is((await it(d,'s1')).progress===60&&(await it(e,'v2')).owner==='Marcus Bell','two changes show for everyone at once',r.text);is(/Claude \(AI\) changed 2 things/.test(await toast(d)),'with a message',await toast(d));
const m=await e.evaluate(()=>App.undoStack.length);is(m===0,'an AI\'s change is not in anyone\'s own undo');
await d.evaluate(()=>{App.snap();App.gi('v2').owner='Tom Okafor';App.sched()});await d.waitForTimeout(400);if(!await d.locator('#lv-ai').count())await d.click('#btn-ai');await undoIn(d,'Data labeling');x=await it(d,'v2');is(x.owner==='Tom Okafor'&&!x.notes,'undo leaves what a person changed after it',x);is(/owner has been changed again/.test(await toast(d)),'and says so',await toast(d));
// both press undo at the same moment
if(!await e.locator('#lv-ai').count())await e.click('#btn-ai');await e.waitForTimeout(300);await Promise.all([d,e].map(p=>p.locator('#lv-ai .lv-ai-c.made',{hasText:'Gaze'}).locator('.btn').click().catch(()=>{})));await H.same([d,e],'both undo');is((await it(d,'s1')).progress===25,'two people press undo at once: it goes back once');
// a person types notes while the AI adds one
await e.evaluate(()=>{App.snap();App.gi('s2').owner='Typed here';App.sched()});r=await make(u,[{id:'s2',status:'Complete',seen:{status:''},why:'w'}]);await d.waitForTimeout(700);await H.same([d,e],'typing');x=await it(d,'s2');is(x.owner==='Typed here'&&x.status==='complete','someone edits another field of the same item at that moment: both stay',x);
// two AIs at once on one item (first a new minute: 30 calls a minute per timeline is the limit)
r=await make(u,[{id:'h1',progress:71,why:'w'}]);await H.wait(60500-Date.now()%60000);
const both=await Promise.all(['Claude','Codex'].map(n=>make(u,[{id:'h3',progress:n==='Claude'?40:45,seen:{progress:0},why:'w'}],{assistant:n})));await d.waitForTimeout(700);await H.same([d,e],'two AIs');x=await it(d,'h3');is([40,45].includes(x.progress)&&both.some(r=>!r.err),'two AIs at once: one value, the same for everyone: '+x.progress,both);
// an AI that gives itself a person's name
r=await make(u,[{id:'h3',add_note:'n1',why:'w'}],{assistant:'Adam'});await d.waitForTimeout(400);await hist(d);t=await d.locator('.lv-feed .lv-chg').first().textContent();is(/^Adam \(AI\) /.test(t),'a borrowed name still says AI',t);await d.evaluate(()=>document.getElementById('lv-modal').remove());
// item deleted since: undo says so
await make(u,[{id:'v3',status:'Complete',seen:{status:''},why:'w'}]);await d.waitForTimeout(400);await e.evaluate(()=>{App.snap();App.proj.items=App.proj.items.filter(i=>i.id!=='v3');App.sched()});await d.waitForTimeout(600);if(!await d.locator('#lv-ai').count())await d.click('#btn-ai');await undoIn(d,'Track test');is(/not on the timeline any more/.test(await toast(d)),'the item was deleted since: undo says so',await toast(d));
// ── off again
await e.locator('#lv-ai #lv-ai-may').click();await H.live(e);await e.waitForTimeout(900);r=await make(u,[{id:'h1',progress:90,seen:{progress:70},why:'w'}]);is(/left as suggestions/.test(r.text)&&(await it(d,'h1')).progress===70,'switched off: from then on it only suggests',r.text);
// view-only page has no panel and no switch
const v=await H.person(b,vlink,{vp});await v.waitForTimeout(900);is(!await v.locator('#lv-ai-may').count()&&!await v.evaluate(()=>!!TLSLive._L.ai),'someone with the view-only link has no switch');
await d.locator('#lv-ai').screenshot({path:'/tmp/direct-panel2.png'});
for(const p of[d,e,v])for(const x of p.errs)if(!/ERR_|WebSocket|404/.test(x)){bad++;console.log('page error',x)}
console.log(ok+' passed, '+bad+' failed');await b.close();await ai.close();process.exit(bad?1:0);
