import {serve} from './serve.mjs';import {launch,page} from './browser.mjs';
const ROOT=new URL('../../',import.meta.url).pathname;
const s=await serve(ROOT,8115),b=await launch();
for(const n of [250,1000,2500,5000]){const p=await page(b,'http://127.0.0.1:8115/');
 console.log(n,JSON.stringify(await p.evaluate(async n=>{App._LICENSING_ENABLED=false;App.toast=()=>{};window.confirm=()=>true;const t=async f=>{const a=performance.now();await f();return Math.round(performance.now()-a)};let x=9;const R=k=>{x=(x*1103515245+12345)&0x7fffffff;return Math.floor(x/65536)%k};
  const P=newProj();P.autoNew=true;P.swimlanes=[...Array(Math.max(5,n/50|0))].map((_,i)=>({id:'l'+i,name:'Lane '+i,color:'#336699',height:120,subSwimlanes:[],collapsed:'expanded'}));P.items=[...Array(n)].map((_,i)=>{const d=1+R(12),ms=R(6)===0;return{id:'i'+i,name:'Task '+i,type:ms?'milestone':'task',swimlaneId:P.swimlanes[R(P.swimlanes.length)].id,subRow:R(6),color:'#336699',durMode:'work',pinned:R(6)===0,...(ms?{date:'2027-02-01'}:{startDate:'2027-02-01',endDate:'2027-02-05',duration:d}),deps:i>20&&R(10)<7?[{id:'i'+(i-1-R(20)),type:'FS',lag:0}]:[]}});
  const o={};App.proj=P;App.undoStack=[];App.sel=[];o.open=await t(()=>{App.migrate();App.runSchedule();App.renderTL()});
  o.schedule=await t(()=>App.runSchedule());o.draw=await t(()=>App.renderTL());App.proj.showFloat=true;o.critical=await t(()=>{App._cpCache=null;App.calculateFloat();App.getCriticalPath()});App.proj.showFloat=false;
  o.snapshot=await t(()=>App.snap());o.undo=await t(()=>{App.undo();App.runSchedule();App.renderTL()});
  App.sel=[P.items[0].id];o.moveOne=await t(()=>{App._nudgeSnapped=false;App.nudge('ArrowRight',false);App.runSchedule();App.renderTL()});
  o.dataView=await t(()=>{App.setView('data');});await new Promise(r=>setTimeout(r,50));o.dataDraw=await t(()=>App.renderDT?App.renderDT():App.renderData&&App.renderData());App.setView('timeline');
  o.autosave=await t(()=>{localStorage.setItem('x',JSON.stringify(App.proj))});o.kb=Math.round(JSON.stringify(App.proj).length/1024);localStorage.removeItem('x');
  let svg='';o.exportSvg=await t(()=>{svg=App.buildExportSVG(false)});o.svgKb=Math.round(svg.length/1024);
  for(let i=0;i<45;i++)App.snap();o.undoMb=Math.round(App.undoStack.reduce((a,q)=>a+JSON.stringify(q).length,0)/1048576);return o},n)),p.errs.slice(0,2));await p.context().close()}
await b.close();s.close();
