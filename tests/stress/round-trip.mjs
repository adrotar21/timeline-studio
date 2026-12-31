import {serve} from './serve.mjs';import {launch,page} from './browser.mjs';
const ROOT=new URL('../../',import.meta.url).pathname;
const s=await serve(ROOT,8113),b=await launch(),p=await page(b,'http://127.0.0.1:8113/');
const r=await p.evaluate(async()=>{window.confirm=()=>true;App._LICENSING_ENABLED=false;const J=JSON.stringify,out={plans:0};const note=(k,d)=>{const b=out[k]||(out[k]={n:0,first:d});b.n++};
 let x=5;const R=n=>{x=(x*1103515245+12345)&0x7fffffff;return Math.floor(x/65536)%n};
 const N=['Plain','With, comma','With "quotes"','Tab\there','Two\nlines','=SUM(A1)','-5 offset','+1 count','@home','Ünïcödé 日本 🚀',"It's",'A;B','1','3FS+2d','  spaced  ','Name (SS+2d)','Build','Build'];
 const grab=async f=>{let c='';const B=window.Blob;window.Blob=function(a){c=a[0];return new B(a)};f();window.Blob=B;return c};
 for(let k=0;k<200;k++){const P=App.proj=newProj();P.autoRange=false;P.autoNew=k%2===0;P.swimlanes=['a','b'].map((k,i)=>({id:k,name:['Lane, one','Lane "two"'][i],color:'#336699',height:120,subSwimlanes:i?[{id:'s1',name:'Sub 1',height:0,collapsed:'expanded'},{id:'s2',name:'Sub, 2',height:0,collapsed:'expanded'}]:[],collapsed:'expanded'}));
  const n=2+R(9);P.items=[];for(let i=0;i<n;i++){const l=R(2),ms=R(4)===0,st=App._skipNonWorking(U.addDays('2027-01-04',R(200)));const it={id:'i'+i,name:N[R(N.length)],type:ms?'milestone':'task',swimlaneId:l?'b':'a',subSwimId:l?['s1','s2'][R(2)]:'',subRow:R(4),color:'#2e86ab',durMode:'work',pinned:!!R(2),owner:R(3)?'':'Sam, "S"',notes:['','line1\nline2','a,b\tc','"q"'][R(4)],progress:R(2)?R(101):0,hidden:R(8)===0,status:P.statusDefs?'':'' ,links:R(4)?[]:[{name:'Doc | x',url:'https://example.com/a?b=1,2'}],deps:[]};if(ms)it.date=st;else{it.startDate=st;it.duration=1+R(20);it.endDate=App._calcEndDate(it)}for(let j=0;j<i;j++)if(R(4)===0)it.deps.push({id:'i'+j,type:['FS','SS','FF','SF'][R(4)],lag:R(3)?0:R(9)-4});P.items.push(it)}
  App.migrate();App.runSchedule();const src=P.items.map(i=>({...i}));
  const sum=(l,L)=>{const nm=new Map(l.map((i,n)=>[i.id,n]));const lane=i=>{const s=L.find(q=>q.id===i.swimlaneId);return[s&&s.name,(s&&(s.subSwimlanes||[]).find(q=>q.id===i.subSwimId)||{}).name||'']};return l.map(i=>({name:i.name,type:i.type,start:i.startDate||i.date,end:i.type==='task'?i.endDate:'',dur:i.type==='task'?i.duration:'',lane:lane(i)[0],sub:lane(i)[1],row:i.subRow,color:i.color,owner:i.owner,notes:i.notes,progress:i.progress,hidden:i.hidden,pinned:i.pinned,links:J((i.links||[]).map(l=>[l.name,l.url])),deps:J(i.deps.map(d=>[nm.get(d.id),d.type,d.lag]).sort())}))};
  const order=[...src].sort((a,b)=>(a.swimlaneId<b.swimlaneId?-1:a.swimlaneId>b.swimlaneId?1:0));
  for(const way of['File, export CSV','Data export']){App.proj=P;
   document.getElementById('de-mode').value='all';const csv=await grab(()=>way[0]==='F'?App.exportDataCSV():App.doDataExport('file'));
   const want=sum(way[0]==='F'?order:src,P.swimlanes);const lanes=JSON.parse(J(P.swimlanes));
   App.proj=newProj();App.proj.autoRange=false;App.proj.autoNew=k%2===0;App.proj.swimlanes=lanes;App.proj.items=[];App.migrate();
   App.$.adv_import?0:0;const e={target:{files:[{name:'x.csv',text:async()=>csv}],value:''}};App.handleImportFile(e);await new Promise(r=>setTimeout(r,0));App.$.paste_sw.value='a';
   try{App.doAdvancedImport()}catch(err){note(way+': error',String(err).slice(0,200));continue}
   App.runSchedule();const got=sum(App.proj.items,App.proj.swimlanes);out.plans++;
   if(got.length!==want.length){note(way+': number of items',want.length+' to '+got.length);continue}
   want.forEach((w,i)=>{for(const f in w)if(String(w[f])!==String(got[i][f]))note(way+': '+f,J(w[f])+' to '+J(got[i][f])+' ['+w.name+']')});
  }}
 return out});
for(const k in r)console.log(k,JSON.stringify(r[k]));console.log(p.errs.slice(0,3));await b.close();s.close();
