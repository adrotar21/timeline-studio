#!/usr/bin/env node
/**
 * Timeline Studio — a timeline is only ever saved to its own file (v0.55.2).
 * Runs the real app.js once per "tab". The tabs share localStorage, the browser's databases and the files on
 * disk, as real tabs do; each has its own sessionStorage. Before v0.55.2 a reloaded tab showed whichever
 * timeline changed last in ANY tab but kept its own file, so saving wrote one timeline over another.
 * To run against another version: TLS_APP=/path/to/app.js node tests/regression/test_file_and_timeline.js
 */
const fs=require('fs'),path=require('path'),vm=require('vm');
const{assert,assertT,section,summary}=require('../helpers/assert');
const appSrc=fs.readFileSync(process.env.TLS_APP||path.join(__dirname,'../../app.js'),'utf8');
const tick=()=>new Promise(r=>setImmediate(r)),settle=async()=>{for(let i=0;i<60;i++)await tick()};

/* ── Stand-in browser ── */
function el(){
  const store={style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},children:[],options:[],value:''};
  return new Proxy(function(){},{get(t,k){if(k===Symbol.toPrimitive)return()=>'';if(k===Symbol.iterator)return undefined;if(k in store)return store[k];if(k==='querySelectorAll')return()=>[];if(k==='querySelector'||k==='closest')return()=>null;return()=>undefined},set(t,k,v){store[k]=v;return true}});
}
const storage=m=>({getItem:k=>k in m?m[k]:null,setItem(k,v){m[k]=String(v)},removeItem(k){delete m[k]}});
function databases(){
  const all={},copy=v=>{if(!v||typeof v!=='object')return v;const o={...v};return o};
  const later=(r,f)=>setImmediate(()=>{try{r.result=f();r.onsuccess&&r.onsuccess()}catch(e){r.error=e;r.onerror&&r.onerror(e)}});
  return{open(name){const r={};setImmediate(()=>{const fresh=!all[name],db=all[name]=all[name]||{};
    r.result={objectStoreNames:{contains:n=>n in db},createObjectStore(n,o){db[n]={m:new Map(),key:o&&o.keyPath}},close(){},
      transaction(){const tx={objectStore(n){const s=db[n],q=f=>{const x={};later(x,f);return x};return{get:k=>q(()=>copy(s.m.get(k))),getAll:()=>q(()=>[...s.m.values()].map(copy)),put:(v,k)=>q(()=>{s.m.set(s.key?v[s.key]:k,copy(v))}),delete:k=>q(()=>{s.m.delete(k)}),clear:()=>q(()=>s.m.clear())}}};setImmediate(()=>setImmediate(()=>tx.oncomplete&&tx.oncomplete()));return tx}};
    if(fresh&&r.onupgradeneeded)r.onupgradeneeded({target:r});r.onsuccess&&r.onsuccess({target:r})});return r}};
}
function machine(){
  const local={},idb=databases(),disk={},locks=new Set();let clock=1.8e12;
  const handle=name=>({kind:'file',name,queryPermission:async()=>'granted',requestPermission:async()=>'granted',isSameEntry:async o=>o.name===name,
    getFile:async()=>{if(!disk[name])throw Error('NotFoundError');const f=disk[name];return{lastModified:f.t,text:async()=>f.text}},
    createWritable:async()=>{let b='';return{write:async d=>{b+=d},close:async()=>{disk[name]={text:b,t:++clock}}}}});
  /* a tab: open() starts the app in it, as a load or a reload does */
  const tab=(session={})=>{
    const T={session,asked:[],answer:'',pick:null,mine:[]};
    T.open=async()=>{
      T.close();
      const els={},document={addEventListener(){},createElement:()=>el(),getElementById:id=>id==='ask-modal'?null:els[id]||(els[id]=el()),querySelector:()=>null,querySelectorAll:()=>[],body:el(),documentElement:el(),head:{appendChild(){}},visibilityState:'visible'};
      class Clock extends Date{constructor(...a){super(...(a.length?a:[++clock]))}static now(){return++clock}}
      const ctx={console:{log(){},warn(){},error(){},assert(){}},document,location:{protocol:'https:',hostname:'x',origin:'https://x',pathname:'/',hash:'',search:''},navigator:{platform:'',userAgent:'',locks:{
          request:async(n,o,f)=>{if(typeof o==='function')return o({name:n});const free=!locks.has(n);if(free){locks.add(n);T.mine.push(n)}f(free?{name:n}:null)},query:async()=>({held:[...locks].map(name=>({name}))})}},
        history:{replaceState(){}},localStorage:storage(local),sessionStorage:storage(session),indexedDB:idb,Date:Clock,performance:{getEntriesByType:()=>[{type:'reload'}]},
        setTimeout:f=>{setImmediate(f);return 0},clearTimeout(){},requestAnimationFrame:()=>0,cancelAnimationFrame(){},Blob,Response,CompressionStream,DecompressionStream,URLSearchParams,btoa,atob};
      ctx.window={addEventListener(){},open(){},indexedDB:idb,showOpenFilePicker(){},showSaveFilePicker:async()=>{T.asked.push('where');if(!T.pick)throw Object.assign(Error(),{name:'AbortError'});return handle(T.pick)}};
      ctx.addEventListener=()=>{};ctx.confirm=()=>{T.asked.push('replace');return T.answer==='over'};
      ctx.ask=async()=>{T.asked.push('replace');return T.answer};
      vm.runInNewContext(appSrc+'\n;globalThis.App=App;globalThis.newProj=newProj;if(typeof askUser==="function")askUser=ask;',ctx);
      const A=T.A=ctx.App;A.$=new Proxy({},{get:(t,k)=>t[k]||(t[k]=el())});A.toast=()=>{};A.sched=()=>{};A.applyTheme=()=>{};for(const k of['_updateFileIndicator','_docTitle','refreshPanel','_updateMRU'])A[k]=()=>{};
      if(A._docs){const from=await A._docs.claim();await A._docs.start(from);A.migrate();if(A._docs._then)A._docs._then();await settle();await A._relink()}
      else{A.loadAuto();A.migrate();A._fileHandle=await A._loadHandle()} /* what v0.55.1 did, in short */
      await settle();return T;
    };
    T.close=()=>{for(const n of T.mine)locks.delete(n);T.mine=[]};
    T.fresh=async name=>{if(T.A._show)T.A._show(blank(name));else{T.A.proj=blank(name);T.A._fileHandle=null;await T.A._clearHandle();T.A.autoSave()}await settle()};
    T.add=async n=>{T.A.snap();T.A.proj.items.push({id:'i'+(++clock),type:'task',name:n,startDate:'2027-03-01',endDate:'2027-03-05',swimlaneId:T.A.proj.swimlanes[0].id,deps:[]});await T.A.autoSave();await settle()};
    T.save=async(as,answer='')=>{T.asked=[];T.pick=as||null;T.answer=answer;await T.A.saveFile();await settle();return T.asked.join()};
    T.see=()=>T.A.proj.name+': '+T.A.proj.items.map(i=>i.name).join();
    return T;
  };
  let lane=0;const blank=name=>({version:3,schedRules:2,name,items:[],swimlanes:[{id:'lane'+(++lane),name:'Lane',subSwimlanes:[]}],holidays:[],statuses:[],views:[]});
  const on=n=>{if(!disk[n])return'no file';const p=JSON.parse(disk[n].text);return p.name+': '+p.items.map(i=>i.name).join()};
  return{tab,on,disk,handle,local,touch:(n,f)=>{const p=JSON.parse(disk[n].text);f(p);disk[n]={text:JSON.stringify(p,null,2),t:++clock}}};
}
const two=async m=>{const p=await m.tab().open();await p.fresh('A');await p.add('a1');await p.save('a.tlproj');const q=await m.tab().open();await q.fresh('B');await q.add('b1');await q.save('b.tlproj');return[p,q]};

(async()=>{
section('Two tabs, two timelines: reload one, then save');
{
  const m=machine(),[p,q]=await two(m);await q.add('b2');await p.open();
  assert('the reloaded tab shows its own timeline',p.see(),'A: a1');
  await p.add('a2');await p.save();
  assert('its file holds its own timeline',m.on('a.tlproj'),'A: a1,a2');
  assert('the other file is untouched',m.on('b.tlproj'),'B: b1');
  await q.open();assert('the other tab too, with its unsaved change',q.see(),'B: b1,b2');
  assertT('and still marked as unsaved',q.A._unsaved);
}
section('A tab the browser unloaded, or brought back after a restart');
{
  const m=machine(),[p,q]=await two(m);await p.add('a2');p.close();q.close();
  const q2=await m.tab({...q.session}).open(),p2=await m.tab({...p.session}).open();
  assert('first tab',p2.see(),'A: a1,a2');assert('second tab',q2.see(),'B: b1');
  await p2.save();await q2.save();assert('file a',m.on('a.tlproj'),'A: a1,a2');assert('file b',m.on('b.tlproj'),'B: b1');
}
section('A duplicated tab');
{
  const m=machine(),[p]=await two(m);await p.add('a2');
  const d=await m.tab({...p.session}).open();assert('starts from the same timeline',d.see(),'A: a1,a2');
  await d.fresh('C');await d.add('c1');await p.open();assert('the first tab keeps its own',p.see(),'A: a1,a2');
  await p.save();assert('and its file',m.on('a.tlproj'),'A: a1,a2');
  await d.open();assert('so does the duplicate',d.see(),'C: c1');
}
section('One file in two tabs: the later save does not wipe out the other');
{
  const m=machine(),[p]=await two(m);const d=await m.tab({...p.session}).open();
  await p.add('a2');await p.save();await d.add('d1');
  assert('asks first',await d.save(),'replace');assert('cancel leaves the file',m.on('a.tlproj'),'A: a1,a2');
  await d.save('a-two.tlproj','new');assert('a new file for this one',m.on('a-two.tlproj')+' | '+m.on('a.tlproj'),'A: a1,d1 | A: a1,a2');
  await p.add('a3');assert('no question without a reason',await p.save(),'');
}
section('The very first save counts as well');
{
  const m=machine(),p=await m.tab().open();await p.fresh('A');await p.add('a1');await p.save('a.tlproj');
  m.touch('a.tlproj',x=>{x.items[0].name='changed elsewhere'});await p.add('a2');
  assert('asks',await p.save(),'replace');assert('file kept',m.on('a.tlproj'),'A: changed elsewhere');
}
section('Opening another timeline');
if(process.env.TLS_APP)console.log('  (needs v0.55.2)');else{
  const m=machine(),[p]=await two(m);const text=m.disk['b.tlproj'].text;
  p.A._show(JSON.parse(text),{handle:m.handle('b.tlproj'),name:'b.tlproj',text});await settle();
  p.A.undo();assert('undo does not bring the first one into the second file',p.see(),'B: b1');
  await p.open();assert('a reload keeps the pair',p.see()+' '+p.A._fileHandle.name,'B: b1 b.tlproj');
  for(const bad of[null,[],{},{items:null},{items:[null],swimlanes:[]}]){let said='';try{p.A._show(bad)}catch(e){said=e.message}assert('refuses '+JSON.stringify(bad),said+' '+p.see(),'not a timeline B: b1')}
}
section('A last-moment backup never meets another timeline\'s file');
if(process.env.TLS_APP)console.log('  (needs v0.55.2)');else{
  const m=machine(),[p]=await two(m),was=p.A._docs.put;p.A._docs.put=()=>new Promise(()=>{}); // the page goes away before the database is written
  await p.fresh('C');await p.add('c1');await p.open();
  assert('the timeline is there, without the old file',p.see()+' '+p.A._fileHandle,'C: c1 null');
}
section('Two quick reloads around another tab\'s change (found by random testing)');
if(process.env.TLS_APP)console.log('  (needs v0.55.2)');else{
  const m=machine(),[p,q]=await two(m),D=p.A._docs;D.put=()=>new Promise(()=>{});await p.add('a2');await p.open(); // only the last-moment backup has a2
  assert('first reload',p.see(),'A: a1,a2');await q.add('b2');await p.open();assert('second reload, after the other tab wrote over that backup',p.see(),'A: a1,a2');
  p.A.undoStack=[];await p.add('a3');p.A.undo();await settle();await p.open();assert('an undo is backed up as well',p.see()+' '+p.A._unsaved,'A: a1,a2 true');
}
section('First start after an older version');
if(process.env.TLS_APP)console.log('  (needs v0.55.2)');else{
  const older=async(m,p,proj,file,id='tab_old')=>{ /* what the version before left behind */
    m.local.tls3=JSON.stringify(proj);m.local.tls3_saveTime=String(1.9e12);delete m.local.tls3_owner;
    const T=m.tab({tls3_tabId:id});const db=await p.A._openHandleDB();db.transaction('handles').objectStore('handles').put(m.handle(file),id);await settle();return T.open()};
  let m=machine(),[p]=await two(m),A=JSON.parse(m.disk['a.tlproj'].text);
  let o=await older(m,p,A,'a.tlproj');assert('same timeline: linked and saved',o.see()+' '+(o.A._fileHandle||{}).name+' '+o.A._unsaved,'A: a1 a.tlproj false');
  A.items.push({...A.items[0],id:'x',name:'a2'});o.close();o=await older(m,p,A,'a.tlproj','tab_old2');
  assert('with unsaved changes: linked and marked',o.see()+' '+(o.A._fileHandle||{}).name+' '+o.A._unsaved,'A: a1,a2 a.tlproj true');
  assert('saves without a question',await o.save()+m.on('a.tlproj'),'A: a1,a2');
  A.items.push({...A.items[0],id:'y',name:'a3'});o.close();m.local.tls3=JSON.stringify(A);m.local.tls3_saveTime=String(1.95e12);await o.open();
  assert('back to an older version for a while, and forward again',o.see()+' '+(o.A._storedHandle||o.A._fileHandle||{}).name+' '+o.A._unsaved,'A: a1,a2,a3 a.tlproj true');
  const D={...A,name:'A (Copy)'};o.close();m.local.tls3=JSON.stringify(D);m.local.tls3_saveTime=String(1.96e12);await o.open();
  assert('an older version made a duplicate meanwhile: it does not take this one\'s place',o.see(),'A: a1,a2,a3');
  m=machine();[p]=await two(m);o=await older(m,p,JSON.parse(m.disk['b.tlproj'].text),'a.tlproj');
  assert('another timeline than the file: not linked',o.see()+' '+o.A._fileHandle,'B: b1 null');
  assert('saving asks where',await o.save(),'where');assert('the file is safe',m.on('a.tlproj'),'A: a1');
}
section('An older version still open in another tab');
if(process.env.TLS_APP)console.log('  (needs v0.55.2)');else{
  const m=machine(),[p]=await two(m);const O=JSON.parse(m.disk['b.tlproj'].text);O.name='Old';O.items[0].name='o1';
  m.local.tls3=JSON.stringify(O);m.local.tls3_saveTime=String(1.9e12);await p.add('a2');
  const o=await m.tab({tls3_tabId:'tab_old'}).open();assert('finds its own timeline when it reloads',o.see(),'Old: o1');
}
const r=summary();process.exitCode=r.failed?1:0;
})().catch(e=>{console.error(e);process.exitCode=1});
