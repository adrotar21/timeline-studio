import {run} from './run.mjs'; import {person,shareLive,same,live,wait,until,show} from './h.mjs';
const ev=(p,f,a)=>p.evaluate(f,a); const D=p=>p.click('#lv-modal .modal-footer .btn-secondary');
async function duo(X,n=2,o={}){const a=await person(X.b,X.url,{solo:show,...o});const u=await shareLive(a);await D(a);const r=[a];for(let i=1;i<n;i++)r.push(await person(X.b,u));for(const p of r)await live(p);r.url=u;await wait(400);return r}
const me=p=>ev(p,()=>TLSLive._L.me);
const badges=p=>ev(p,()=>[...document.querySelectorAll('.lv-ob:not(.lv-add)')].map(b=>{const l=b.closest('.sl-lbl'),s=b.closest('.sl-sub-lbl');return(s?s.dataset.ssId:l.dataset.slId)+'='+b.textContent+'@'+getComputedStyle(b).backgroundColor}));
await run('people',8202,{
 'names: default, pulse once, rename, remembered':async X=>{const[a,b]=await duo(X);const n=await me(a);X.assert(/^[A-Z]\w+ [A-Z]\w+$/.test(n.name),'default '+n.name);
  X.assert(await ev(a,()=>document.getElementById('lv-chip').classList.contains('lv-pulse')&&!document.querySelector('.modal:not(.hidden)')),'pulses, no pop-up');
  X.assert(await ev(b,()=>!document.querySelector('.modal:not(.hidden),.lv-pop')),'nothing forced on the joiner');
  const c=await me(b);X.assert(c.name!==n.name&&c.color!==n.color,'distinct');await a.click('#lv-chip');await wait(100);await a.screenshot({path:'p_name.png'});await a.keyboard.type('Priya Shah');await a.keyboard.press('Enter');await wait(400);
  X.assert(await ev(a,()=>!document.getElementById('lv-chip').classList.contains('lv-pulse')&&document.querySelector('#lv-chip span').textContent==='Priya Shah'),'renamed');X.assert(await ev(b,()=>document.querySelector('.lv-av').textContent==='PS'),'other sees initials');
  await b.reload();await live(b);X.assert((await me(b)).id===c.id&&(await me(b)).name===c.name,'same person after reload');await a.reload();await live(a);X.assert((await me(a)).name==='Priya Shah'&&await ev(a,()=>!document.querySelector('.lv-pulse')),'name kept')},
 'cursors land on the same date and lane at another zoom':async X=>{const[a,b]=await duo(X);await a.click('#lv-chip');await a.keyboard.type('Lead One');await a.keyboard.press('Enter');
  await ev(b,()=>{App.proj.timescale='weeks';App.proj.zoom=140;App.gs('sl_strategy').collapsed='minimized';App.sched()});await wait(400);
  const r=await a.locator('[data-iid="m_design_review"], [data-iid="m_design"], .tl-item').nth(8).boundingBox();const id=await ev(a,()=>document.querySelectorAll('.tl-item')[8].dataset.iid);
  await ev(b,id=>{document.querySelector(`[data-iid="${id}"]`).scrollIntoView({inline:'center',block:'nearest'})},id);await wait(300);
  await a.mouse.move(r.x+4,r.y+6);await a.mouse.move(r.x+8,r.y+8,{steps:3});await wait(500);
  const q=await ev(b,id=>{const c=document.querySelector('.lv-cur');if(!c)return null;const m=new DOMMatrix(getComputedStyle(c).transform),t=document.querySelector(`[data-iid="${id}"]`).getBoundingClientRect();return{n:c.lastChild.textContent,dx:m.e-t.left,dy:m.f-t.top}},id);
  X.assert(q&&q.n==='Lead One'&&Math.abs(q.dx)<45&&Math.abs(q.dy-8)<14,'cursor on the item '+JSON.stringify(q));X.assert(await ev(a,()=>App.proj.timescale==='months'&&App.gs('sl_strategy').collapsed==='expanded'),'zoom and collapse stay personal');
  await a.mouse.move(5,5);await a.close();await wait(500);X.assert(await ev(b,()=>!document.querySelector('.lv-cur')&&!document.querySelector('.lv-av')),'gone after leaving')},
 'owners: lane, sub-lane rule, rename follows, prepared names, claim':async X=>{const[a,b]=await duo(X);
  await a.hover('.sl-lbl[data-sl-id="sl_launch"], .sl-lbl:last-child');await a.locator('.sl-lbl').last().locator('.lv-ob').click();await wait(100);await a.screenshot({path:'p_owner.png'});await a.locator('.lv-own-pop .lv-item').first().click();await wait(300);
  let q=await badges(b);X.assert(q.length===1,'one badge '+q);const na=await me(a);const col=await ev(a,()=>getComputedStyle(document.querySelector('.lv-chip i')).backgroundColor);X.assert(q[0].endsWith(col),'badge color = cursor color');
  await a.click('#lv-chip');await a.keyboard.type('Adam D');await a.keyboard.press('Enter');await wait(400);X.assert((await badges(b))[0].includes('=AD@'),'rename follows '+await badges(b));
  const L0=a.locator('.sl-lbl').first();await L0.locator('.sl-lbl-main').hover();await L0.locator('.lv-om').click();await a.fill('.lv-own-pop .form-input','Sam Ortiz');await a.keyboard.press('Enter');await wait(300);
  q=await badges(b);X.assert(q.some(x=>x.startsWith('sl_strategy=SO')),'prepared name '+q);
  await L0.locator('.sl-sub-lbl').nth(1).hover();await L0.locator('.sl-sub-lbl').nth(1).locator('.lv-ob').click();await a.fill('.lv-own-pop .form-input','Lee Wu');await a.keyboard.press('Enter');await wait(300);
  q=await badges(b);X.assert(q.some(x=>x.startsWith('ss_approvals=LW'))&&!q.some(x=>x.startsWith('ss_research')),'only the different sub-lane '+q);await a.mouse.move(700,820);await wait(200);await a.screenshot({path:'p_owners.png'});
  await L0.locator('.sl-sub-lbl').nth(0).hover();await L0.locator('.sl-sub-lbl').nth(0).locator('.lv-ob').click();await a.locator('.lv-own-pop .lv-item',{hasText:'Lee Wu'}).click();await wait(300);
  q=await badges(b);X.assert(q.some(x=>x.startsWith('sl_strategy=LW'))&&!q.some(x=>/^ss_/.test(x)),'all the same: main lane only '+q);
  await b.click('#lv-chip');await wait(100);await b.screenshot({path:'p_claim.png'});await b.locator('.lv-pop .lv-item',{hasText:'Lee Wu'}).click();await wait(400);
  X.assert((await me(b)).name==='Lee Wu','claimed');X.assert(await ev(a,()=>{const p=Object.values(App.proj.people);return p.filter(x=>x.name==='Lee Wu').length===1&&!p.find(x=>x.name==='Lee Wu').ph}),'no longer pending');
  await b.click('#lv-chip');await b.fill('.lv-pop .form-input','Leah Wu');await b.keyboard.press('Enter');await wait(400);X.assert(await ev(a,()=>Object.values(App.proj.people).some(x=>x.name==='Leah Wu')),'rename after claim');
  await b.reload();await live(b);await wait(300);X.assert((await badges(b)).some(x=>x.startsWith('sl_strategy=LW')),'owners stored');
  await a.click('#btn-view-menu');await a.locator('#lv-view input').first().uncheck();await wait(200);X.assert((await badges(a)).length===0&&(await badges(b)).length>0,'hide toggle is mine only');await a.locator('#lv-view input').first().check();await a.keyboard.press('Escape');await a.mouse.click(700,820);
  X.assert(await ev(a,()=>!/lv-|Leah|Adam D/.test(App.buildExportSVG(false).svg||App.buildExportSVG(false)+'')),'exports have no badges');
  await ev(a,()=>App.togglePresMode());await wait(200);X.assert(await ev(a,()=>getComputedStyle(document.querySelector('.lv-ob')).display==='none'),'hidden while presenting');await ev(a,()=>App.togglePresMode());X.assert(await ev(a,()=>getComputedStyle(document.querySelector('.lv-ob:not(.lv-add)')).display!=='none'),'back after')},
 'selection and people in table and split view':async X=>{const[a,b]=await duo(X,3);await a.click('[data-view="split"]');await wait(300);await b.locator('[data-iid="m_budget"]').first().click();await wait(400);
  X.assert(await ev(a,()=>!!document.querySelector('.tl-item[data-iid="m_budget"] .lv-sel')&&!!document.querySelector('tr.lv-dr[data-iid="m_budget"]')),'outlined in both');await a.screenshot({path:'p_split.png'})},
 'narrow window and other themes':async X=>{const[a]=await duo(X,2,{vp:{width:1180,height:700}});const o=await ev(a,()=>{const q=s=>document.querySelector(s).getBoundingClientRect();return{l:q('.toolbar-left').right,c:q('.toolbar-center'),r:q('#lv-top').left,over:document.documentElement.scrollWidth>innerWidth}});X.assert(o.c.right<=o.r&&!o.over,'top bar fits '+JSON.stringify(o));
  for(const t of['light','midnight','warm']){await ev(a,t=>{App.snap();App.proj.theme=t;App.applyTheme();App.sched()},t);await wait(250);await a.click('#lv-chip');await wait(120);await a.screenshot({path:'p_'+t+'.png'});await a.keyboard.press('Escape')}},
});
