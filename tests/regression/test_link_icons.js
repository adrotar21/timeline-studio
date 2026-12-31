#!/usr/bin/env node
/**
 * Timeline Studio — copy links keep everything: milestone icons (v0.51.1), saved views and
 * status descriptions (v0.52.0).
 * Runs the real app.js with a stand-in page. Links used to lose three things: diamonds opened as
 * triangles, saved views forgot which lanes were collapsed, and an edited description of a
 * built-in status went back to the original.
 * Checks new links, links made by earlier versions, the "open in new tab" link, saved files,
 * and that nothing else in a project changes on its way through a link.
 * To run against another version: TLS_APP=/path/to/app.js node tests/regression/test_link_icons.js
 */
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const{assert,assertT,section,summary}=require('../helpers/assert');

const ROOT=path.join(__dirname,'../..');
const appSrc=fs.readFileSync(process.env.TLS_APP||path.join(ROOT,'app.js'),'utf8');
const clone=o=>JSON.parse(JSON.stringify(o));
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
const showcase=()=>JSON.parse(fs.readFileSync(path.join(ROOT,'Showcase.tlproj'),'utf8'));

/* A real link made by v0.51.0: a diamond, a triangle, a star and a task */
const REAL_LINK='ndFNawMhEAbgv7K8vWpQtx8bby29lOZW6KX04LomlTVuWd2UEva_F20SNpBAyNwcZuZxdIt3yJLAQ2JhfVusVWOK-rfYsNkdnzEQKEgIJu4p45RxENT7BBe0TIk3yI8tLCSc8iZl8jjlDQg0JG54DoyfBC-HYpUqIyTW1pkQu1yeOp9NsCtf9GZjzQ8ImsMNBGUCBGFqhR6S7RyRI7UMkH5wbiT_Vn3OerW67ZbLI4VTfpli0zH2VvmVMydUfU5dqMHrryO0vHS1jIao-hNg3INRhXZnPQ3WNWmYmj7jHASmnmQEu3plLtLH6u7bmuYxQvKHeXVbsYqlGP8A';

/* ── Stand-in page ── */
function el(){
  const store={style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},children:[],options:[],value:''};
  return new Proxy(function(){},{
    get(t,k){
      if(k===Symbol.toPrimitive)return()=>'';
      if(k===Symbol.iterator)return undefined;
      if(k in store)return store[k];
      if(k==='querySelectorAll')return()=>[];
      if(k==='querySelector'||k==='closest')return()=>null;
      return()=>undefined;
    },
    set(t,k,v){store[k]=v;return true}
  });
}
const els={},opened=[],saved={};
const location={protocol:'https:',hostname:'x',origin:'https://x',pathname:'/',hash:'',search:''};
const document={addEventListener(){},createElement:()=>el(),getElementById:id=>els[id]||(els[id]=el()),querySelector:()=>null,querySelectorAll:()=>[],
  body:el(),documentElement:el(),head:{appendChild(){}},visibilityState:'visible'};
const ctx={console:{log(){},warn(){},error(){},assert(){}},document,location,window:{addEventListener(){},open:u=>opened.push(u)},navigator:{platform:'',userAgent:''},
  history:{replaceState(){}},localStorage:{getItem:k=>k in saved?saved[k]:null,setItem(k,v){saved[k]=String(v)},removeItem(k){delete saved[k]}},
  setTimeout:()=>0,clearTimeout(){},requestAnimationFrame:()=>0,cancelAnimationFrame(){},
  Blob,Response,CompressionStream,DecompressionStream,URLSearchParams,btoa,atob};
ctx.addEventListener=()=>{};
vm.runInNewContext(appSrc+'\n;globalThis.App=App;globalThis.ICONS=ICONS;globalThis.newProj=newProj;globalThis._skEnc=_skEnc;globalThis._skDec=_skDec;',ctx);
const{App,ICONS,newProj,_skEnc,_skDec}=ctx;
App.toast=()=>{};App.showModal=()=>{};
const ICON_IDS=ICONS.map(i=>i.id);

/* The shape the app draws, on screen and in exports */
const drawn=it=>(ICONS.find(i=>i.id===it.iconType)||ICONS[0]).id;
const shapes=p=>p.items.filter(i=>i.type==='milestone').map(i=>i.name+':'+drawn(i)).join(' ');
const migrated=p=>{App.proj=clone(p);App.migrate();return clone(App.proj)};
async function open(url){
  const u=new URL(url);location.hash=u.hash;location.search=u.search;
  App.proj=newProj();App._mruLinkFile=null;
  if(!await App._loadFromHash())throw new Error('link did not open');
  App.migrate();location.search='';return clone(App.proj);
}
async function share(p){App.proj=clone(p);await App.shareProject();return els['share-url-out'].value}
/* What v0.36.0 to v0.51.0 did to an item's icon */
async function oldLink(p){
  App.proj=clone(p);const packed=App._packProj();
  packed.items.forEach((it,i)=>{const was=p.items[i].iconType;if(!was||was==='diamond')delete it.iconType;else it.iconType=was});
  return'https://x/#p='+await App._compress(JSON.stringify(_skEnc(packed)));
}
function project(icons){
  const p=clone(newProj());p.swimlanes[0].id='lane';
  p.items=icons.map((iconType,n)=>({id:'m'+n,type:'milestone',name:'M'+n,date:'2026-03-02',swimlaneId:'lane',subSwimId:'',subRow:0,color:'#2C5F7C',labelPosition:'right',showDate:true,showDuration:false,deps:[],...(iconType===undefined?{}:{iconType})}));
  return p;
}

(async()=>{
section('New links keep every icon');
{
  const p=project(ICON_IDS),back=await open(await share(p));
  ICON_IDS.forEach((id,n)=>assert(id+' stays '+id,back.items[n].iconType,id));
  const none=project([undefined,'',null]),none2=await open(await share(none));
  assert('an item without an icon looks the same as to its author',shapes(none2),shapes(migrated(none)));
  const twice=await open(await share(await open(await share(p))));
  assert('a copy of a copy',shapes(twice),shapes(p));
  const s=showcase();assertT('Showcase has diamonds',/:diamond/.test(shapes(s)));
  assert('Showcase: every milestone looks the same',shapes(await open(await share(s))),shapes(s));
}

section('Links made before v0.51.1 are repaired');
{
  const p=project(ICON_IDS),back=await open(await oldLink(p));
  ICON_IDS.forEach((id,n)=>assert('old link: '+id,back.items[n].iconType,id));
  const s=showcase();assert('old link: Showcase',shapes(await open(await oldLink(s))),shapes(s));
  const real='https://x/#p='+REAL_LINK;
  const r=await open(real);
  assert('real v0.51.0 link',shapes(r),'Design review:diamond Kickoff:triangle Launch:star');
  assert('real v0.51.0 link: task intact',r.items.find(i=>i.type==='task').endDate,'2026-02-20');
  assert('repaired copy passed on',shapes(await open(await share(r))),shapes(r));
}

section('Recent file in a new tab');
{
  const p=project(ICON_IDS);opened.length=0;
  App._mruCache=[{id:'f',name:'a.tlproj',_state:'ready',handle:{name:'a.tlproj',getFile:async()=>({text:async()=>JSON.stringify(p)})}}];App._fileHandle=null;
  let rec=null;if(App._docs)App._docs.put=async r=>{rec=r};
  await App._openInNewTab('f',false);
  assert('opens one tab',opened.length,1);
  if(rec){ /* since v0.55.2 the new tab gets a backup of its own, with the file */
    assert('the tab opens that backup',new URL(opened[0]).searchParams.get('doc'),rec.id);
    assert('opens as your own file',rec.fileName+' '+(rec.handle===App._mruCache[0].handle),'a.tlproj true');
    assert('icons kept, so saving it back keeps them too',JSON.parse(rec.proj).items.map(i=>i.iconType).join(),ICON_IDS.join());
  }else{
    const back=await open(opened[0]);
    assert('opens as your own file',App._mruLinkFile,'a.tlproj');
    assert('icons kept, so saving it back keeps them too',back.items.map(i=>i.iconType).join(),ICON_IDS.join());
  }
}

section('Saved files are left as they are');
{
  const p=project([...ICON_IDS,undefined]),back=migrated(p);
  assert('icons in a file',back.items.map(i=>i.iconType).join(),p.items.map(i=>i.iconType).join());
  assert('a file item without an icon is still a triangle',drawn(back.items[ICON_IDS.length]),'triangle');
}

section('Making a link does not change the open project');
{
  const p=project(['diamond',undefined]);App.proj=clone(p);const before=JSON.stringify(App.proj);
  await App.shareProject();assertT('project untouched',JSON.stringify(App.proj)===before);
}

section('Nothing else in an item changes on its way through a link');
{
  /* left out of the link on purpose; the app reads a missing one as this value */
  const SAME={labelPosition:'right',showDuration:false};
  const other={labelPosition:['left','top','bottom','center','right'],durationFmt:['days','weeks','months'],durMode:['cal','work'],showDate:[true,false],showDuration:[true,false],showOwner:[true,false],
    showStartDate:[true,false],showEndDate:[true,false],pinned:[true,false],hidden:[true,false],progress:[0,40,100],fontSize:[0,14],textColor:['','#112233'],edgeTextColor:['','#112233'],
    dateFormat:['','MMM D'],owner:['','Pat'],notes:['','n'],status:['','tbd'],statusDate:['','2026-02-02'],
    vLine:[{enabled:false,style:'dashed',color:'#999999',direction:'both',extent:'swim'},{enabled:false,style:'solid',color:'#999999',direction:'both',extent:'swim'},{enabled:true,style:'dashed',color:'#999999',direction:'both',extent:'swim'}]};
  const lost=[];let n=0;
  for(const type of['milestone','task'])for(const k in other)for(const v of other[k]){
    const p=project(['diamond']),it=p.items[0];it.type=type;it[k]=v;
    if(type==='task'){it.startDate='2026-03-02';it.endDate='2026-03-06';it.duration=5;delete it.date}
    const a=migrated(p).items[0],b=await open(await share(p)).then(q=>q.items[0]);n++;
    for(const f of new Set([...Object.keys(a),...Object.keys(b)])){
      const x=f in a?a[f]:SAME[f],y=f in b?b[f]:SAME[f];
      if(JSON.stringify(x)!==JSON.stringify(y))lost.push(`${type} ${k}=${JSON.stringify(v)}: ${f} ${JSON.stringify(x)} -> ${JSON.stringify(y)}`);
    }
  }
  assert(n+' settings, none lost',lost.join('; '),'');
}

section('Saved views keep their collapsed lanes');
/* Lanes as the app makes them, and ids that a hand-made file can have: `a`, `S` and `n` are also short field names in links */
function viewProject(ids){
  const p=clone(newProj()),[a,b,c,s1,s2]=ids;
  const lane=(id,collapsed,subs=[])=>({id,name:'Lane '+id,color:'#2C5F7C',height:120,collapsed,fontSize:0,links:[],subSwimlanes:subs});
  const sub=(id,collapsed)=>({id,name:'Sub '+id,height:0,collapsed,fontSize:0,links:[]});
  p.swimlanes=[lane(a,'minimized'),lane(b,'expanded',[sub(s1,'minimized'),sub(s2,'expanded')]),lane(c,'collapsed')];
  App.proj=p;const slStates=clone(App._captureSlSnapshot().slStates);
  p.views=[{id:'v1',name:'Leadership',created:1,slStates},{id:'v2',name:'All open',created:2,modified:3,slStates:{[a]:{},[b]:{},[c]:{}}}];
  p.swimlanes.forEach(l=>{l.collapsed='expanded';l.subSwimlanes.forEach(s=>s.collapsed='expanded')});
  return clone(p);
}
/* Applies the first saved view and says how each lane and sub-lane ends up */
function applied(p){
  App.proj=clone(p);App.sched=App.autoSave=App.snap=()=>{};App.applyView('v1');
  return App.proj.swimlanes.map(l=>[l.collapsed,...l.subSwimlanes.map(s=>s.collapsed)].join('/')).join(' ');
}
const WANT='minimized expanded/minimized/expanded collapsed';
for(const[label,ids]of[['made in the app',['id_k3x9a','id_b71qz','id_c5m2p','id_s1aaa','id_s2bbb']],['short ids from a hand-made file',['a','S','n','i','t']],['ids that are field names',['name','start','color','id','type']]]){
  const p=viewProject(ids);
  assert(label+': the view itself',applied(p),WANT);
  const back=await open(await share(p));
  assert(label+': after a link',applied(back),WANT);
  assert(label+': the views are exactly the same',JSON.stringify(sorted(back.views)),JSON.stringify(sorted(p.views)));
  assert(label+': a copy of a copy',applied(await open(await share(back))),WANT);
  /* v0.51.1 and earlier wrote the same link, opened it like this, and could save the result to a file */
  App.proj=clone(p);const damaged=clone(_skDec(clone(_skEnc(App._packProj()))));
  assert(label+': a file saved from an old copy',applied(migrated(damaged)),WANT);
}
{
  const p=viewProject(['a1','b1','c1','s1','s2']),before=JSON.stringify(sorted(migrated(p)));
  assertT('a file that was never damaged is untouched',JSON.stringify(sorted(p.views))===JSON.stringify(sorted(migrated(p).views)));
  assertT('loading twice changes nothing',JSON.stringify(sorted(migrated(migrated(p))))===before);
  for(const[label,slStates]of[['null entry',{a1:null}],['text entry',{a1:'x'}],['list',[1,2]],['bad collapse value',{a1:{color:'<b>'}}],['lanes gone',{zz:{c:'minimized'}}],['subs as text',{a1:{subs:'x'}}],['constructor',{constructor:{c:'minimized'}}]]){
    const q=viewProject(['a1','b1','c1','s1','s2']);q.views[0].slStates=slStates;let ok=true;try{migrated(q)}catch(e){ok=false}
    assertT('odd saved view still loads: '+label,ok);
  }
}

section('Edited status descriptions are kept');
{
  const p=project(['star']);p.statusDefs[2].desc='Green: no help needed';p.items[0].status='on-track';
  const back=await open(await share(p));
  assert('edited description',back.statusDefs[2].desc,'Green: no help needed');
  assert('the other statuses',JSON.stringify(back.statusDefs),JSON.stringify(p.statusDefs));
  const e=project(['star']);e.statusDefs[1].desc='';
  assert('emptied description',(await open(await share(e))).statusDefs[1].desc,'');
  App.proj=project(['star']);assertT('unchanged statuses still stay out of the link',!('statusDefs' in App._packProj()));
  const old=project(['star']);old.statusDefs.forEach(s=>delete s.desc);App.proj=clone(old);
  assertT('and so do those of older projects without descriptions',!('statusDefs' in App._packProj()));
}

section('A whole project comes through a link');
{
  const p=viewProject(['id_a','id_b','id_c','id_s1','id_s2']);Object.assign(p,{name:'Everything',owner:'Pat',theme:'midnight',timescale:'weeks',headerLayers:3,depLineStyle:'stepped',rowDensity:'compact',watermark:true,wmDate:'2026-01-02',showHolidays:true,labelWidth:210,schedulingMode:'scheduled',tttEnabled:true,tttMilestoneId:'m0'});
  p.holidays=[{id:'h1',name:'MLK Day',start:'2026-01-19',end:'2026-01-19',schedAround:false}];
  p.swimlanes[0].heightC=64;p.swimlanes[0].links=[{name:'Spec',url:'https://example.com/a'}];p.swimlanes[0].ownerId='p1';p.swimlanes[1].subSwimlanes[0].heightC=40;p.people={p1:{name:'Pat',color:'#112233'}};
  p.statusDefs.push({id:'hold',name:'On hold',desc:'Paused',color:'#111111',shortName:'H',emoji:''});
  p.items=project(ICON_IDS).items;p.items.forEach((it,i)=>{it.swimlaneId=p.swimlanes[i%3].id;it.deps=i?[{id:'m'+(i-1),type:'SS',lag:-2}]:[];it.links=[{name:'L',url:'https://example.com/?i='+i}];it.status='hold'});
  p.items.push({...clone(p.items[1]),id:'t1',type:'task',startDate:'2026-03-02',endDate:'2026-03-06',duration:5,durMode:'work',date:undefined});
  const a=migrated(clone(p)),b=await open(await share(p));
  /* left out of the link and not filled in on opening, because the app reads a missing one as this value */
  for(const q of[a,b]){for(const k of['bgColor','headerColor','zoom'])q[k]=q[k]||newProj()[k];for(const it of q.items){it.labelPosition=it.labelPosition||'right';it.showDuration=!!it.showDuration}}
  for(const k of new Set([...Object.keys(a),...Object.keys(b)]))assertT(k,JSON.stringify(sorted(a[k]))===JSON.stringify(sorted(b[k])));
}

process.exit(summary().failed?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
