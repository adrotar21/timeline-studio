#!/usr/bin/env node
/**
 * Timeline Studio — safe loading tests (v0.49.3)
 * Runs the real app.js with a stand-in page, loads projects whose fields contain
 * HTML, and checks that none of it reaches the page or an export as HTML.
 * Also checks that ordinary projects come through loading unchanged.
 * To run against another version: TLS_APP=/path/to/app.js node tests/regression/test_safe_loading.js
 */
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const{assert,assertT,assertF,assertIncludes,section,summary}=require('../helpers/assert');

const ROOT=path.join(__dirname,'../..');
const appSrc=fs.readFileSync(process.env.TLS_APP||path.join(ROOT,'app.js'),'utf8');
const showcase=()=>JSON.parse(fs.readFileSync(path.join(ROOT,'Showcase.tlproj'),'utf8'));

/* ── Stand-in page: every element accepts anything and records the HTML written to it ── */
let written=[];
function el(){
  const base=function(){};
  const store={style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},children:[],options:[],value:'',checked:false};
  return new Proxy(base,{
    get(t,k){
      if(k===Symbol.toPrimitive)return()=>'';
      if(k===Symbol.iterator)return undefined;
      if(k in store)return store[k];
      if(k==='querySelectorAll')return()=>[];
      if(k==='querySelector'||k==='closest')return()=>null;
      if(k==='getContext')return()=>({font:'',measureText:s=>({width:String(s).length*6}),drawImage(){}});
      if(k==='getBoundingClientRect')return()=>({left:0,right:10,top:0,bottom:10,width:10,height:10});
      if(/^(offset|client|scroll)/.test(String(k)))return 1000;
      return()=>undefined;
    },
    set(t,k,v){if(k==='innerHTML')written.push(String(v));store[k]=v;return true}
  });
}
function load(protocol){
  const els={},head=[];
  const document={addEventListener(){},removeEventListener(){},createElement:()=>el(),createElementNS:()=>el(),createTextNode:()=>el(),
    getElementById:id=>els[id]||(els[id]=el()),querySelector:()=>null,querySelectorAll:()=>[],body:el(),documentElement:el(),
    head:{appendChild:n=>head.push(n)},visibilityState:'visible'};
  const opened=[];
  const win={addEventListener(){},open:(...a)=>opened.push(a),innerWidth:1500,innerHeight:900,devicePixelRatio:1};
  const ctx={console:{log(){},warn(){},error(){},assert(){}},document,window:win,navigator:{platform:'',userAgent:''},location:{protocol,hostname:'x',origin:'x',pathname:'/',hash:'',search:''},
    localStorage:{getItem:()=>null,setItem(){},removeItem(){}},setTimeout:()=>0,clearTimeout(){},requestAnimationFrame:()=>0,cancelAnimationFrame(){},confirm:()=>true,Image:function(){}};
  ctx.globalThis=ctx;ctx.addEventListener=()=>{};
  vm.runInNewContext(appSrc+'\n;globalThis.App=App;globalThis.U=U;globalThis._skDec=_skDec;',ctx);
  const App=ctx.App;App.$=new Proxy({},{get:(t,k)=>t[k]||(t[k]=el())});
  App._LICENSING_ENABLED=false;App.bindPanel=()=>{};App.bindDT=()=>{};App.bindRH=()=>{};App.toast=()=>{};
  return{App,U:ctx.U,_skDec:ctx._skDec,opened,head};
}
const env=load('file:');const{App,U}=env;

/* A project that uses every feature the app draws (trimmed, to keep this quick) */
function full(){
  const p=showcase();p.items=p.items.slice(0,14);p.timelineEnd='2026-07-31';p.autoRange=false;
  p.holidays=[{name:'Founders\' Day',start:'2026-03-02',end:'2026-03-04',schedAround:true}];p.showHolidays=true;p.holidayLabels=true;p.showWeekends=true;
  p.showFloat=true;p.watermark=true;p.wmShowOwner=true;p.owner='PM Office';p.tttEnabled=true;p.tttMilestoneId=p.items.find(i=>i.type==='milestone').id;
  p.items.forEach((it,i)=>{it.links=[{name:'Spec',url:'https://example.com/a?x=1&y=2'}];it.showStartDate=it.showEndDate=it.showDuration=true;it.vLine.enabled=i%3===0;it.textColor='#112233';it.edgeTextColor='#334455';it.status=it.status||'tbd'});
  p.swimlanes.forEach(s=>{s.links=[{name:'L',url:'https://lane.test/'}];s.fontSize=12});
  p.views=[{id:'v1',name:'View',created:1,slStates:Object.fromEntries(p.swimlanes.map(s=>[s.id,{c:'minimized'}]))}];
  return p;
}
function drawAll(){
  written=[];const out=[];
  const run=f=>{try{const r=f();if(typeof r==='string')out.push(r)}catch(e){/* a broken value may stop one view; what matters is what was written */}};
  for(const[badgePos,mode]of[['inline','emoji'],['top-left','emoji'],['top-left','text']]){
    run(()=>{App.proj.statusDisplay={...App.proj.statusDisplay,show:true,badgePos,mode}});
    run(()=>App.renderTL());run(()=>App.buildExportSVG(false));
  }
  run(()=>App.renderDT());run(()=>App._populateFilterDropdowns());run(()=>App.renderHolList());run(()=>App.renderSettingsLinks());
  run(()=>App._renderMyViewsPanel());run(()=>App._renderManageViewsList());run(()=>App.showPaste());
  run(()=>{App._pendingStatusDefs=App.proj.statusDefs;App.renderStatusDefList();App.showStatusImpact(new Map(App.proj.statusDefs.map(s=>[s,[]])),App.proj.statusDefs.map(sd=>({sd,changes:[],count:1})))});
  for(const it of App.proj.items.filter((x,i)=>i<2||i===5||x.id===App.proj.tttMilestoneId)){run(()=>{App.sel=[it.id];App.renderPanel(it)});
    for(const k of['name','status','swimlaneId','subSwimId','color','progress'])run(()=>App._buildDtCtxMenu(k,it,0,0))}
  run(()=>{App.sel=App.proj.items.map(i=>i.id);App.renderBulkPanel()});
  run(()=>App.showCtx({preventDefault(){},stopPropagation(){},clientX:0,clientY:0},App.proj.items[0].id));
  return out.concat(written).join('\n');
}

section('Safe loading — ordinary projects are unchanged');
for(const[name,mk]of[['Showcase',showcase],['full-feature project',full]]){
  const p=mk(),before=JSON.stringify(p);App.proj=p;if(App._cleanProj)App._cleanProj(p);
  assertT(name+' identical after cleaning',JSON.stringify(p)===before);
}
App.proj=full();App.migrate();
const good=drawAll();
assertT('stand-in page draws the project',good.length>50000&&good.includes('Market Research'));

section('Safe loading — HTML in any field stays text');
const MARK='"\'><x-mark>';
const keys=new Set();
(function walk(o){if(Array.isArray(o))return o.forEach(walk);if(o&&typeof o==='object')for(const k in o){keys.add(k);walk(o[k])}})(full());
const rig=(o,key,f)=>{if(Array.isArray(o))o.forEach(x=>rig(x,key,f));else if(o&&typeof o==='object')for(const k of Object.keys(o)){if(k===key&&(o[k]===null||typeof o[k]!=='object'))o[k]=f(o[k]);else rig(o[k],key,f)}};
let drawn=0,leaks=[];
for(const shape of[v=>String(v??'')+MARK,()=>[MARK]])for(const key of keys){
  const p=full();rig(p,key,shape);App.proj=p;
  try{App.migrate()}catch(e){}
  drawn++;if(drawAll().includes('<x-mark'))leaks.push(key);
}
assert('fields that leaked HTML ('+drawn+' loads)',[...new Set(leaks)].join(','),'');
{
  const p=full();p.items[0]=JSON.parse(JSON.stringify(p.items[0]).replace(/}$/,',"__proto__":{"color":'+JSON.stringify(MARK)+'}}'));delete p.items[0].color;
  App.proj=env._skDec(p);try{App.migrate()}catch(e){}
  assertF('inherited values cannot get around the cleaning',drawAll().includes('<x-mark'));
}

section('Safe loading — typed text is kept exactly');
{
  const p=showcase(),t='R&D <plan> "A" \'b\'';
  p.name=p.items[0].name=p.items[0].owner=p.items[0].notes=p.swimlanes[0].name=t;p.statusDefs[1].emoji='<3';p.dateFormat="custom:D 'of' MMM <x>";
  App.proj=p;App.migrate();
  assert('names, owners, notes',[p.name,p.items[0].name,p.items[0].owner,p.items[0].notes,p.swimlanes[0].name].every(x=>x===t),true);
  assert('status emoji and custom date format',p.statusDefs[1].emoji+p.dateFormat,"<3custom:D 'of' MMM <x>");
  assertIncludes('shown escaped',drawAll(),'R&amp;D &lt;plan&gt; &quot;A&quot;');
}

section('Safe loading — ids, colors, numbers, links');
{
  const p={version:3,name:'x',swimlanes:[{id:"Bob's <lane>",name:'L',color:'red;x:1',subSwimlanes:[]}],
    items:[{id:'a"1',type:'milestone',name:'A',date:'2026-01-01',swimlaneId:"Bob's <lane>",color:'rgb(1, 2, 3)',fontSize:'12'},
      {id:'b',type:'task',name:'B',startDate:'2026-01-01',endDate:'2026-01-05',swimlaneId:"Bob's <lane>",color:'steelblue',fontSize:'1px',deps:[{id:'a"1',type:'FS',lag:'2x'}],
        links:[{name:'1',url:' JavaScript:x'},{name:'2',url:'java\tscript:x'},{name:'3',url:'file://server/share/plan.xlsx'},{name:'4',url:'mailto:a@b.test'},{name:'5',url:'https://a.test/?q="x"&y'}]}],
    views:[{id:'v',name:'V',created:1,slStates:{"Bob's <lane>":{c:'minimized'}}}]};
  App.proj=p;App.migrate();const[l]=p.swimlanes,[a,b]=p.items;
  assertF('ids hold no HTML characters',/[<>"'`&\\]/.test(l.id+a.id));
  assertT('items still find their lane',a.swimlaneId===l.id&&b.swimlaneId===l.id);
  assertT('links between items still match',b.deps[0].id===a.id);
  assert('saved views still match',Object.keys(p.views[0].slStates)[0],l.id);
  assert('real colors kept',a.color+'|'+b.color,'rgb(1, 2, 3)|steelblue');
  assertF('color cannot carry extra styles',l.color.includes(';'));
  assert('numbers as text kept, junk dropped',a.fontSize+'|'+b.fontSize+'|'+(b.deps[0].lag||0),'12|0|0');
  assert('links that run code are emptied, others kept',b.links.map(x=>x.url).join(' '),'  file://server/share/plan.xlsx mailto:a@b.test https://a.test/?q="x"&y');
  env.opened.length=0;U.openUrl('javascript:x');U.openUrl('https://a.test/');
  assert('only the web link opens, with no handle back to this tab',JSON.stringify(env.opened),'[["https://a.test/","_blank","noopener"]]');
}
{
  let deep={};const root={version:3,name:'d',swimlanes:[],items:[],x:deep};for(let i=0;i<50000;i++){deep.x={};deep=deep.x}
  App.proj=root;let ok=true;try{App.migrate()}catch(e){ok=false}assertT('very deep nesting does not stop the cleaning',ok);
}

section('Safe loading — imported rows');
{
  App.markDirty=()=>{};App.proj=showcase();App.migrate();const n=App.proj.items.length;
  App._impData={headers:[],rows:[['A','2026-02-01',MARK,MARK,MARK,MARK]]};App._impOverloads=[];
  App._impMappings=['Name','Start','TextColor','LabelPos','DateFormat','Swimlane'].map((f,i)=>({srcIdx:i,tgtField:f}));
  App.$.paste_sw.value=App.proj.swimlanes[0].id;App.doAdvancedImport();
  App.proj.items=App.proj.items.slice(n);assert('row imported',App.proj.items.length,1);
  assertF('no HTML from imported cells',drawAll().includes('<x-mark'));
}

section('Safe loading — page policy');
{
  const web=load('https:');
  assert('hosted copies only run the site\'s own script files',web.head.map(m=>m.httpEquiv+': '+m.content).join(),"Content-Security-Policy: script-src 'self'; object-src 'none'; base-uri 'self'");
  assert('downloaded copies are left alone',env.head.length,0);
  const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
  assertF('index.html has no inline scripts or handlers the policy would block',/<script(?![^>]*\bsrc=)|\son[a-z]+\s*=\s*["']/i.test(html));
  assertF('app.js writes no inline handlers the policy would block',/<[a-z][^>`]*\son(click|change|input|load|error|mouse\w+|key\w+)\s*=\s*\\?["']/i.test(appSrc));
}
const r=summary();
process.exit(r.failed?1:0);
