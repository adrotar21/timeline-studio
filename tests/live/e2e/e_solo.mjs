import {site,OLD} from './relay.mjs'; import {browser,show,wait,key} from './h.mjs'; import fs from 'fs'; import crypto from 'crypto';
const PM=8204,PB=8205; const s1=await site(PM,OLD),s2=await site(PB); const b=await browser();
let ok=0,bad=0;const A=(c,m)=>{if(c)ok++;else{bad++;console.log('   ✗ '+m)}};
const pack=o=>JSON.stringify(o);
// projects
const P={showcase:show};
P.v3=JSON.parse(pack(show));P.v3.version=3;Object.assign(P.v3,{showFloat:true,hideMode:true,schedulingMode:'scheduled',rowDensity:'compact',theme:'midnight',showWeekends:true,showHolidays:true,holidays:[{date:'2026-05-25',name:"Memorial & \"Rest\" Day"}],watermark:true,wmDate:'2026-05-01',wmShowOwner:true,dateFormat:'M/D/YY',views:[{id:'v1',name:"Kay's <view>",filters:{}}],defaultFolder:"C:\\Users\\O'Brien & Co\\\"plans\""});P.v3.items[0].name='R&D <b>phase</b> "A" & Tom\'s';P.v3.items[1].notes='a < b && c > d';P.v3.items[2].links=[{name:'Spec & "docs"',url:"https://example.com/a?b=1&c='2'"}];P.v3.swimlanes[0].name="Ops & Tom's lane";
P.v1={version:1,name:'Old one',timescale:'weeks',swimlanes:[{id:'a',name:'First & second',color:'#336699',height:120},{id:'b',name:'B',color:'#993366',height:90}],items:[{id:'i1',type:'task',name:'Old task',startDate:'2026-02-01',endDate:'2026-03-10',swimlaneId:'a',color:'#336699',deps:[]},{id:'i2',type:'milestone',name:'Gate',date:'2026-03-15',swimlaneId:'b',color:'#993366',shape:'diamond',deps:['i1']}]};
P.odd={name:'Odd',items:[{id:'x1',type:'task',name:'No lane',startDate:'2026-01-05',endDate:'2026-01-20'},{id:'x2',type:'milestone',name:'',date:'2026-02-02',swimlaneId:'nope',status:'zzz',links:null}],swimlanes:[]};
{const big=JSON.parse(pack(show));big.items=[];for(let i=0;i<300;i++){const o=JSON.parse(pack(show.items[i%30]));o.id='b'+i;o.name+=' '+i;o.deps=(o.deps||[]).map(d=>typeof d==='object'?{...d,from:'b'+Math.max(0,i-1),id:'b'+Math.max(0,i-1)}:d).slice(0,0);big.items.push(o)}P.big=big}
async function mk(port,init){const ctx=await b.newContext({viewport:{width:1500,height:850},acceptDownloads:true});await ctx.addInitScript(([init])=>{let s=12345;Math.random=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff};const T0=1782000000000;let n=0;const D=Date;class F extends D{constructor(...a){a.length?super(...a):super(T0+(n++))}static now(){return T0+(n++)}}window.Date=F;if(crypto.randomUUID)crypto.randomUUID=()=>'00000000-0000-4000-8000-'+String(++n).padStart(12,'0');
   addEventListener('DOMContentLoaded',()=>{if(typeof App==='undefined')return;App._LICENSING_ENABLED=false;window.showSaveFilePicker=undefined;window.confirm=()=>true});for(const k in init||{})if(localStorage.getItem(k)===null)localStorage.setItem(k,init[k])},[init]);
  const p=await ctx.newPage();p.errs=[];p.reqs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))p.errs.push(m.text())});p.on('request',r=>p.reqs.push(r.method()+' '+r.url().replace(/:\d+/,'')));p.on('websocket',w=>p.reqs.push('WS '+w.url()));await p.route(/fonts\./,r=>r.abort());await p.goto('http://localhost:'+port+'/');await wait(250);return p}
/* _float is a scratch value recomputed on every draw; what the delayed autosave catches of it depends on timing, in the old version too */
const norm=h=>h.replace(/,\\*"_float\\*":(-?\d+|null)/g,'').replace(/:820[45]/g,'').replace(/0\.(49\.2|50\.0)/g,'V');
/* 0.55.0: menus and windows that say which date rules a timeline uses. In an older timeline they are the only thing on the page that may differ */
const RULES=()=>{const c=(document.getElementById('app')||document.body).cloneNode(true),q=s=>[...c.querySelectorAll(s)];
  q('[data-rules="new"],#btn-all-auto,#btn-rules,#pill-rules,#rules-modal').forEach(e=>e.remove());q('#btn-rules-settings').forEach(e=>e.closest('div').remove());
  q('[data-rules="old"]').forEach(e=>{e.removeAttribute('data-rules');if(e.tagName==='SPAN')e.replaceWith(...e.childNodes)});
  q('#btn-propagate-sel,#btn-toggle-sched,#pill-auto').forEach(e=>{e.removeAttribute('data-tooltip')});q('#propagate-label').forEach(e=>e.replaceWith(...e.childNodes));q('#ctx-pin').forEach(e=>e.removeAttribute('id'));
  q('#imp-file-input').forEach(e=>e.removeAttribute('accept'));q('#imp-durmode-row').forEach(e=>e.replaceWith(...e.childNodes));q('#imp-durmode').forEach(e=>{e.removeAttribute('style');e.nextElementSibling?.removeAttribute('style')});q('#sched-transition-modal .modal-body>p').forEach(e=>e.remove());
  return c.innerHTML.replace('<!-- Update an older timeline to the current date rules -->','').replace(/\s+/g,' ').replace(/> </g,'><')};
const snap=async(p,label)=>{await wait(p.big?900:600);const all=await p.evaluate(RULES);return{...await p.evaluate(()=>({proj:JSON.stringify(App.proj),tl:App.$.tl_body?.innerHTML||'',ls:JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])),undo:App.undoStack.length})),all}};
const cmp=(m,n,l)=>{for(const k of ['proj','tl','all','ls','undo']){let a=norm(String(m[k])),c=norm(String(n[k]));if(k==='all'){const hd=x=>x.replace(/<header id="toolbar">.*?<\/header>/s,'').replace(/\s*<!-- What is switched on or selected.*?(?=\s*<!-- Context Menu -->)/s,'');const cv=x=>x.replace(/<canvas id="pres-canvas"([^>]*)>/,(m,t)=>'<canvas '+t.match(/[\w-]+="[^"]*"/g).sort().join(' ')+'>');a=cv(hd(a));c=cv(hd(c))}if(k==='all')c=c.replace(/\s*<!-- AI and sharing:.*?<div class="toolbar-separator tg-sep"><\/div>/s,'').replace(/\s*<div class="save-dd-item(?: hidden)?" id="btn-share-live">.*?<\/div>/s,'').replace('<span>📄</span> Send a copy…','<span>🔗</span> Share via Link'),a=a.replace(/<h2>(?:Share|Send a copy).*?<\/h2>/,''),c=c.replace(/<h2>Send a copy<\/h2>/,'');const sh=/(share-proj-name"><\/strong>)[^<]*/;a=a.replace(sh,'$1');c=c.replace(sh,'$1');if(a!==c){let i=0;while(a[i]===c[i])i++;A(false,l+' '+k+' differs @'+i+'\n     M '+a.slice(Math.max(0,i-60),i+140)+'\n     B '+c.slice(Math.max(0,i-60),i+140))}else A(true)}};
const dl=async(p,f)=>{const[d]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.evaluate(f)]);return fs.readFileSync(await d.path())};
/* 0.55.0: Predecessors holds row numbers, and the names went to a column of their own beside it */
const csvBefore=t=>{const rows=t.match(/(?:"(?:[^"]|"")*",?)+/g).map(r=>r.match(/"(?:[^"]|"")*"/g)),i=rows[0].indexOf('"Predecessor Names"');A(i>0,'csv has the names column');return rows.map((r,n)=>[...r.slice(0,i-1),n?r[i]:'"Predecessors"',...r.slice(i+1)].join(',')).join('\n')};
const steps=[
 ['undo/redo',p=>p.evaluate(()=>{App.snap();App.proj.name='changed & <x>';if(App.proj.items[0])App.proj.items[0].name='zz';App.sched();App.undo();App.redo();App.undo()})],
 ['add items',p=>p.evaluate(()=>{App.addItem('task','2026-04-02');App.addItem('milestone','2026-05-02');App.sched()})],
 ['panel',p=>p.evaluate(()=>{const i=App.proj.items[0];App.sel=[i.id];App.openPanel(i)})],
 ['lane menu',p=>p.evaluate(()=>{App.closePanel();App.sel=[]})],
 ['table',p=>p.evaluate(()=>App.setView('table'))],['split',p=>p.evaluate(()=>App.setView('split'))],['timeline',p=>p.evaluate(()=>App.setView('timeline'))],
 ['present',p=>p.evaluate(()=>App.togglePresMode())],['present off',p=>p.evaluate(()=>App.togglePresMode())],
 ['crit path',p=>p.evaluate(()=>App.toggleCritPath())],
 ['delete all undo',p=>p.evaluate(()=>{App.sel=App.proj.items.map(i=>i.id);App.deleteSel();App.undo()})],
];
const only=process.argv[2];
await Promise.all(Object.entries(P).filter(([n])=>!only||n===only).map(async([n,proj])=>{
  const init={tls3:pack(proj)};const[m,x]=await Promise.all([mk(PM,init),mk(PB,init)]);
  m.big=x.big=n==='big';/* and 600 ms for the others: the autosave runs 400 ms after the last change */
  cmp(await snap(m),await snap(x),n+' load from browser storage');
  for(const[l,f]of steps){await f(m);await f(x);cmp(await snap(m),await snap(x),n+' '+l)}
  for(const[l,f]of[['csv',()=>App.exportDataCSV()],['svg',()=>App.exportSVG()],['save file',()=>App.saveFile()]]){const[a,c]=[await dl(m,f),await dl(x,f)];let na=norm(a.toString('latin1')),nc=norm(c.toString('latin1'));if(l==='csv')nc=csvBefore(nc);A(na===nc,n+' export '+l+' '+a.length+' vs '+c.length);if(l==='save file'){fs.writeFileSync('/tmp/s_'+n+'.tlproj',c);A(!/ownerId|people|copiedAt/.test(nc),'no live fields in file')}}
  // files written by the new one open in the old one and the other way round
  const[m2,x2]=await Promise.all([mk(PM),mk(PB)]);await m2.setInputFiles('#file-input','/tmp/s_'+n+'.tlproj');await x2.setInputFiles('#file-input','/tmp/s_'+n+'.tlproj');await wait(400);cmp(await snap(m2),await snap(x2),n+' open file');
  A(await x2.evaluate(()=>App.proj.name)===(proj.name||'New Timeline'),n+' name after open: '+await x2.evaluate(()=>App.proj.name));
  // #p= links across versions
  const link=p=>p.evaluate(async()=>{document.getElementById('share-url-out').value='';await App.shareProject();return new URL(document.getElementById('share-url-out').value).hash});
  if(n!=='big'){const[lm,lx]=[await link(m),await link(x)];A(/^#p=/.test(lm)&&/^#p=/.test(lx),n+' links');
   const R=[];for(const[port,h]of[[PM,lm],[PB,lm],[PM,lx],[PB,lx]]){const p=await mk(port);await p.goto('about:blank');await p.goto('http://localhost:'+port+'/'+h);await wait(400);R.push(await p.evaluate(()=>{const o=JSON.parse(JSON.stringify(App.proj));delete o.copiedAt;for(const i of o.items)delete i.iconType;return{p:JSON.stringify(o),ban:document.querySelector('.share-banner-text').textContent,ls:localStorage.getItem('tls3')}}));A(!p.errs.length,n+' link errs '+p.errs);await p.context().close()}
   A(R.every(r=>r.p===R[0].p),n+' #p= links open the same in old and new');A(R.every(r=>r.ls===R[0].ls),'autosave same');A(/copy made/.test(R[3].ban),n+' banner '+R[3].ban.slice(0,120))}
  const q=p=>JSON.stringify(p.reqs.filter(r=>!r.startsWith('GET blob')&&!r.startsWith('GET data')).map(r=>r.replace(/\?v=[\w-]+$/,'')));A(q(m)===q(x),n+' requests differ '+q(m)+q(x));A(x.reqs.every(r=>!/live|WS|workers/.test(r)),n+' no live files or connections');
  A(!m.errs.length&&!x.errs.length,n+' errors '+m.errs+'|'+x.errs);
  console.log((1?'✓ ':'')+'solo: '+n+' compared, old against new');for(const p of[m,x,m2,x2])await p.context().close();
}));
console.log('solo: '+ok+' checks passed, '+bad+' failed');await b.close();s1.close();s2.close();process.exit(bad?1:0);
