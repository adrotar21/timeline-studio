#!/usr/bin/env node
/**
 * Timeline Studio — milestone icons in copy links (v0.51.1)
 * Runs the real app.js with a stand-in page. Before v0.51.1 a link left the icon out when it
 * was a diamond, and the opened copy drew a triangle.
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
vm.runInNewContext(appSrc+'\n;globalThis.App=App;globalThis.ICONS=ICONS;globalThis.newProj=newProj;globalThis._skEnc=_skEnc;',ctx);
const{App,ICONS,newProj,_skEnc}=ctx;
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
  await App._openInNewTab('f',false);
  assert('opens one tab',opened.length,1);
  const back=await open(opened[0]);
  assert('opens as your own file',App._mruLinkFile,'a.tlproj');
  assert('icons kept, so saving it back keeps them too',back.items.map(i=>i.iconType).join(),ICON_IDS.join());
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

process.exit(summary().failed?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
