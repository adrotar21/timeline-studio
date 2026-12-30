/* The real app.js with a stand-in page, for tests of what it works out rather than what it draws.
   load(src): app.js source → {App, newProj, U, …}. Every call is a separate copy of the app. */
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.join(__dirname,'../..');
function el(){
  const store={style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},children:[],options:[],value:''};
  return new Proxy(function(){},{
    get(t,k){if(k===Symbol.toPrimitive)return()=>'';if(k===Symbol.iterator)return undefined;if(k in store)return store[k];if(k==='querySelectorAll')return()=>[];if(k==='querySelector'||k==='closest')return()=>null;return()=>undefined},
    set(t,k,v){store[k]=v;return true}});
}
function load(src){
  const els={},saved={},location={protocol:'https:',hostname:'x',origin:'https://x',pathname:'/',hash:'',search:''};
  const document={addEventListener(){},createElement:()=>el(),getElementById:id=>els[id]||(els[id]=el()),querySelector:()=>null,querySelectorAll:()=>[],body:el(),documentElement:el(),head:{appendChild(){}},visibilityState:'visible'};
  const ctx={console:{log(){},warn(){},error(){},assert(){}},document,location,window:{addEventListener(){},open(){}},navigator:{platform:'',userAgent:''},history:{replaceState(){}},
    localStorage:{getItem:k=>k in saved?saved[k]:null,setItem(k,v){saved[k]=String(v)},removeItem(k){delete saved[k]}},setTimeout:()=>0,clearTimeout(){},requestAnimationFrame:()=>0,cancelAnimationFrame(){},
    Blob,Response,CompressionStream,DecompressionStream,URLSearchParams,btoa,atob,addEventListener(){},performance:{now:()=>0}};
  /* a function in this realm, not a new context: arrays then have the same constructor everywhere, which the live part needs */
  const names=Object.keys(ctx),run=vm.runInThisContext('(function('+names.join(',')+'){'+(src||fs.readFileSync(process.env.TLS_APP||path.join(ROOT,'app.js'),'utf8'))+'\n;return{App,U,newProj,_skEnc,_skDec}})');
  Object.assign(ctx,run(...names.map(n=>ctx[n])));
  const A=ctx.App;A.said=[];A.toast=m=>{A.said.push(String(m))};A.showModal=()=>{};A._LICENSING_ENABLED=false;A.$=new Proxy({},{get:(t,k)=>document.getElementById(String(k)),set:()=>true});
  for(const k of['sched','autoSave','markDirty','refreshPanel','renderPanel','openPanel','closePanel','applyTheme'])A[k]=()=>{};
  return{App:A,U:ctx.U,newProj:ctx.newProj,_skEnc:ctx._skEnc,_skDec:ctx._skDec,els,ctx,location};
}
module.exports={load,ROOT};
