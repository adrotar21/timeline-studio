import {run} from './run.mjs'; import {person,shareLive,same,live,wait,until,st,show} from './h.mjs';
const ev=(p,f,a)=>p.evaluate(f,a); const D=p=>p.click('#lv-modal .modal-footer .btn-secondary');
async function trio(X,n=3,proj=show){const a=await person(X.b,X.url,{solo:proj});const u=await shareLive(a);await D(a);const r=[a];for(let i=1;i<n;i++)r.push(await person(X.b,u));for(const p of r)await live(p);await same(r,'start');r.url=u;return r}
const item=(p,id)=>ev(p,id=>App.gi(id),id);
await run('edit',8201,{
 'different items at the same moment':async X=>{const[a,b,c]=await trio(X);
  await Promise.all([ev(a,()=>{App.snap();App.gi('m_budget').name='A name';App.sched()}),ev(b,()=>{App.snap();App.gi('m_signoff').name='B name';App.sched()}),ev(c,()=>{App.snap();App.gi('m_bizcase').notes='C note';App.sched()})]);
  await same([a,b,c],'diff items');X.assert((await item(a,'m_signoff')).name==='B name'&&(await item(b,'m_bizcase')).notes==='C note'&&(await item(c,'m_budget')).name==='A name','all three kept')},
 'same item, different fields; then the same field':async X=>{const[a,b]=await trio(X,2);
  await Promise.all([ev(a,()=>{App.snap();App.gi('m_budget').name='N1';App.sched()}),ev(b,()=>{App.snap();App.gi('m_budget').color='#112233';App.sched()})]);
  await same([a,b],'fields');const i=await item(a,'m_budget');X.assert(i.name==='N1'&&i.color==='#112233','both fields kept');
  await Promise.all([ev(a,()=>{App.snap();App.gi('m_budget').name='from A';App.sched()}),ev(b,()=>{App.snap();App.gi('m_budget').name='from B';App.sched()})]);
  await same([a,b],'same field');X.assert(['from A','from B'].includes((await item(a,'m_budget')).name),'one of the two everywhere')},
 'real mouse: drag, resize; panel typing keeps focus':async X=>{const P=JSON.parse(JSON.stringify(show));P.schedulingMode='manual';const[a,b]=await trio(X,2,P);await wait(500);
  const t=await ev(a,()=>{const i=App.proj.items.find(x=>x.type==='task'&&!x.deps.length);return{id:i.id,s:i.startDate,e:i.endDate}});
  const r=await a.locator(`[data-iid="${t.id}"] .tl-task-bar`).first().boundingBox();
  await a.mouse.move(r.x+r.width/2,r.y+10);await a.mouse.down();await a.mouse.move(r.x+r.width/2+60,r.y+12,{steps:5});
  await ev(b,()=>{App.snap();App.gi('m_budget').name='while dragging';App.sched()});await wait(400);
  X.assert(await ev(a,()=>!!document.querySelector('.dragging')),'drag survives an incoming change');
  await a.mouse.move(r.x+r.width/2+121,r.y+12,{steps:4});await a.mouse.up();await same([a,b],'drag');
  X.assert((await item(b,t.id)).startDate>t.s,'moved for the other');X.assert((await item(a,'m_budget')).name==='while dragging','waited change arrived');
  const h=await a.locator(`.tl-task-rs-r[data-iid="${t.id}"]`).first().boundingBox();await a.mouse.move(h.x+2,h.y+5);await a.mouse.down();await a.mouse.move(h.x+50,h.y+5,{steps:4});await a.mouse.up();await same([a,b],'resize');
  X.assert((await item(b,t.id)).duration>(await ev(a,()=>1)),'resized');
  await a.locator(`[data-iid="${t.id}"] .tl-task-bar`).first().click();await a.click('#pp-nm');await a.keyboard.press('End');await a.keyboard.type(' ab');
  await ev(b,id=>{App.snap();App.gi(id).color='#445566';App.gi(id).notes='hi';App.sched()},t.id);await wait(350);await a.keyboard.type('cd');await same([a,b],'typing');
  const n=(await item(b,t.id)).name;X.assert(n.endsWith(' abcd'),'typed text intact: '+n);X.assert(await ev(a,()=>document.activeElement.id==='pp-nm'&&document.getElementById('pp-notes').value==='hi'),'panel refreshed around the cursor')},
 'table typing keeps its place':async X=>{const[a,b]=await trio(X,2);await a.click('[data-view="data"]');await wait(300);
  const q='.dt-in[data-f="notes"][data-id="m_budget"]';await a.click(q);await wait(200);await a.click(q);await a.keyboard.type('hello ');await ev(b,()=>{App.snap();App.gi('m_signoff').name='other';App.sched()});await wait(400);await a.keyboard.type('there');await same([a,b],'table');
  X.assert((await item(b,'m_budget')).notes==='hello there','notes: '+(await item(b,'m_budget')).notes);X.assert(await ev(a,()=>document.querySelector('.dt-in[data-f="name"][data-id="m_signoff"]').value==='other'),'other row updated')},
 'undo only takes back my own changes':async X=>{const[a,b]=await trio(X,2);
  await ev(a,()=>{App.snap();App.gi('m_budget').name='A1';App.sched()});await same([a,b]);await ev(b,()=>{App.snap();App.gi('m_signoff').name='B1';App.sched()});await same([a,b]);
  await ev(a,()=>{App.snap();App.gi('m_budget').name='A2';App.sched()});await same([a,b]);await a.click('#tl-hdr-corner');
  await a.keyboard.press('Control+z');await same([a,b]);X.assert((await item(b,'m_budget')).name==='A1','undo 1');await a.keyboard.press('Control+z');await same([a,b]);
  X.assert((await item(b,'m_budget')).name==='Budget Approved'&&(await item(b,'m_signoff')).name==='B1','undo 2 keeps B');await a.keyboard.press('Control+z');await wait(300);await same([a,b]);X.assert((await item(a,'m_signoff')).name==='B1','nothing more to undo');
  await a.keyboard.press('Control+y');await same([a,b]);X.assert((await item(b,'m_budget')).name==='A1','redo');
  const n=await ev(a,()=>{App.sel=['m_budget'];App.deleteSel();return App.proj.items.length});await same([a,b]);X.assert(!(await item(b,'m_budget')),'deleted');await ev(a,()=>App.undo());await same([a,b]);const i=await item(b,'m_budget');X.assert(i&&i.name==='A1'&&i.deps.length===1,'delete undone whole')},
 'lanes: add, sub-lanes, reorder, delete against an add':async X=>{const[a,b]=await trio(X,2);
  await a.click('#btn-add-menu');await a.click('#btn-add-sw');await a.waitForTimeout(150);if(await ev(a,()=>document.getElementById('sw-modal').classList.contains('hidden')))throw Error('lane dialog');await a.fill('#sw-name','New lane');await a.click('#btn-save-sw');await same([a,b],'lane add');X.assert(await ev(b,()=>App.proj.swimlanes.at(-1).name==='New lane'),'at the end');
  await Promise.all([ev(a,()=>{App._esl=App.proj.swimlanes[0];App.reorderSw(1)}),ev(b,()=>{App.snap();App.proj.swimlanes[2].name='renamed by B';App.sched()})]);await same([a,b],'reorder');X.assert(await ev(b,()=>App.proj.swimlanes[1].id==='sl_strategy'&&App.proj.swimlanes.some(l=>l.name==='renamed by B')),'order + name');
  await Promise.all([ev(a,()=>{App._esl=App.gs('sl_strategy');window.confirm=()=>true;App.delSwM()}),ev(b,()=>App.addItem('task','2026-05-01','sl_strategy'))]);await same([a,b],'delete vs add');
  const r=await ev(b,()=>({l:App.proj.swimlanes.map(l=>l.id),it:App.proj.items.filter(i=>i.name==='New Task').map(i=>i.swimlaneId)}));X.assert(!r.l.includes('sl_strategy')&&r.it.length===1&&r.l.includes(r.it[0]),'added item kept in another lane '+JSON.stringify(r))},
 'dialogs left open do not overwrite others':async X=>{const[a,b]=await trio(X,2);
  await ev(a,()=>App.showSwM(App.proj.swimlanes[0]));await ev(b,()=>{App.snap();const l=App.proj.swimlanes[0];l.color='#123456';l.subSwimlanes.push({id:'ssNew',name:'B sub',height:0,collapsed:'expanded',fontSize:0,links:[]});l.subSwimlanes[0].ownerId='u_zzz';App.sched()});await wait(400);
  await a.fill('#sw-name','A lane');await a.click('#btn-save-sw');await same([a,b],'lane dialog');const l=await ev(b,()=>App.proj.swimlanes[0]);X.assert(l.name==='A lane'&&l.color==='#123456'&&l.subSwimlanes.some(s=>s.id==='ssNew')&&l.subSwimlanes[0].ownerId==='u_zzz','lane merged '+JSON.stringify(l).slice(0,200));
  await a.click('#btn-settings');await wait(200);await ev(b,()=>{App.snap();App.proj.owner='B owner';App.proj.fontSize=14;App.sched()});await wait(400);await a.fill('#s-name','A project');await a.click('#btn-s-apply');await same([a,b],'settings');const p=await st(b);X.assert(p.name==='A project'&&p.owner==='B owner'&&p.fontSize===14,'settings merged '+[p.name,p.owner,p.fontSize])},
 'links between items; a loop made by two people at once':async X=>{const P=JSON.parse(JSON.stringify(show));const[a,b]=await trio(X,2,P);
  const ids=await ev(a,()=>{App.snap();const mk=(id,d)=>App.proj.items.push({...U.deep(App.gi('t_research')),id,name:id,deps:[],startDate:d,duration:5,endDate:d});mk('x1','2026-03-02');mk('x2','2026-04-01');App.sched();return 1});await same([a,b]);
  await Promise.all([ev(a,()=>{App.snap();App.gi('x1').deps.push({id:'x2',type:'FS',lag:0});App.sched()}),ev(b,()=>{App.snap();App.gi('x2').deps.push({id:'x1',type:'FS',lag:0});App.sched()})]);await same([a,b],'loop');await wait(600);await same([a,b],'loop settles');
  await Promise.all([ev(a,()=>{App.snap();App.gi('x1').deps=[{id:'t_research',type:'SS',lag:2}];App.sched()}),ev(b,()=>{App.snap();App.gi('x1').deps.push({id:'m_budget',type:'FF',lag:0});App.sched()})]);await same([a,b],'two links');X.assert((await item(a,'x1')).deps.length===2,'both links kept '+JSON.stringify((await item(a,'x1')).deps))},
 'someone deletes what I have open':async X=>{const[a,b]=await trio(X,2);await a.locator('[data-iid="m_budget"]').first().click();await wait(200);await ev(b,()=>{App.sel=['m_budget'];App.deleteSel()});await same([a,b]);await wait(200);X.assert(await ev(a,()=>!App.sel.length&&!App.editItem&&!document.getElementById('pp-nm')),'panel closed')},
 'eight people, 200 random edits':async X=>{const ps=await trio(X,8);
  await Promise.all(ps.map((p,k)=>ev(p,async k=>{for(let n=0;n<25;n++){const I=App.proj.items,L=App.proj.swimlanes,i=I[Math.floor(Math.random()*I.length)],r=Math.random();App.snap();
    if(r<.3)i.name='p'+k+'n'+n;else if(r<.5){const d=U.addDays('2026-03-01',Math.floor(Math.random()*90));if(i.type==='task'){i.startDate=d;i.endDate=App._calcEndDate(i)}else i.date=d}else if(r<.6)I.push({...U.deep(i),id:U.id(),name:'new'+k,deps:[]});else if(r<.68){App.sel=[i.id];window.confirm=()=>true;App.deleteSel()}else if(r<.76)i.swimlaneId=L[Math.floor(Math.random()*L.length)].id,i.subSwimId='';else if(r<.82)L.push(L.splice(Math.floor(Math.random()*L.length),1)[0]);else if(r<.9)App.undo();else i.progress=n;App.sched();await new Promise(r=>setTimeout(r,20+Math.random()*60))}},k)));
  for(const p of ps)await live(p);await same(ps,'fuzz');const late=await person(X.b,ps.url);await live(late);await same([ps[0],late],'late joiner');X.assert(true,'')},
});
