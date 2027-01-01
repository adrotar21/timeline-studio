const {execSync}=require('child_process');const R=require('path').join(__dirname,'../..');const {load}=require(R+'/tests/helpers/real-app');const g=c=>execSync('git -C '+R+' '+c,{maxBuffer:1e9}).toString();
const commits=g("log --first-parent --reverse --format='%h' master -- app.js").trim().split('\n');const seen=new Set(),vers=[];
for(const c of commits){const src=g('show '+c+':app.js'),v=(src.match(/_version:'([^']+)'/)||src.match(/v(\d+\.\d+\.\d+)/)||[])[1]||c;if(seen.has(v))continue;seen.add(v);vers.push([v,c,src])}
const now=load(),A=now.App,J=JSON.stringify;let x=3;const Rn=n=>{x=(x*1103515245+12345)&0x7fffffff;return Math.floor(x/65536)%n};
const res={versions:vers.length,first:vers[0][0],last:vers.at(-1)[0],plans:0,cantLoad:[],diff:{}};
const dates=p=>p.items.map(i=>[i.id,i.type==='task'?i.startDate+' '+i.endDate:i.date]);
for(const[v,c,src]of vers){let o;try{o=load(src+(src.includes('_skEnc')?'':'\n;var _skEnc=null,_skDec=null;'))}catch(e){res.cantLoad.push(v+': '+String(e.message).slice(0,60));continue}
 for(const mode of['manual','scheduled'])for(let k=0;k<6;k++){let p;try{p=o.App.proj=o.newProj();p.schedulingMode=mode;if(mode==='scheduled')p.autoNew=true;p.swimlanes=[{id:'a',name:'A',color:'#336699',height:120,subSwimlanes:[],collapsed:'expanded'}];p.items=[];
   for(let i=0;i<8;i++){const ms=Rn(4)===0,st=o.U.addDays('2027-01-04',Rn(90));const it={id:'i'+i,name:'n'+i,type:ms?'milestone':'task',swimlaneId:'a',subRow:0,color:'#336699',deps:[],pinned:Rn(4)===0};if(ms)it.date=st;else{const d=1+Rn(15);it.startDate=st;it.duration=d;if(k%2){it.durMode='work'}it.endDate=o.App._calcEndDate?o.App._calcEndDate(it):o.U.addDays(st,d-1)}for(let j=0;j<i;j++)if(Rn(4)===0)it.deps.push({id:'i'+j,type:['FS','SS','FF','SF'][Rn(4)],lag:Rn(3)?0:Rn(5)});p.items.push(it)}
   if(o.App.migrate)o.App.migrate();if(o.App.runSchedule)o.App.runSchedule()}catch(e){(res.diff['old version failed on its own plan']||(res.diff['old version failed on its own plan']=[])).push(v+' '+String(e.message).slice(0,80));continue}
   const file=J(o.App.proj),want=dates(JSON.parse(file));res.plans++;
   try{A.proj=JSON.parse(file);A.sel=[];A.undoStack=[];A.migrate();A.runSchedule();A.getCriticalPath();A.getViolatedDepIds();const got=dates(A.proj);if(J(got)!==J(want)){const b=got.find((q,i)=>J(q)!==J(want[i])),w=want.find(q=>q[0]===b[0]);const sf=JSON.parse(file).items.some(i=>(i.deps||[]).some(d=>d.type==='SF'));const key='dates differ, '+mode+(sf?', with a Start-to-Finish link':', without');(res.diff[key]||(res.diff[key]=[])).push(v+': '+w[1]+' to '+b[1])}
     const again=J(dates(A.proj));A.proj=JSON.parse(J(A.proj));A.migrate();A.runSchedule();if(J(dates(A.proj))!==again)(res.diff['second open differs']||(res.diff['second open differs']=[])).push(v)}catch(e){(res.diff['error now']||(res.diff['error now']=[])).push(v+' '+String(e.message).slice(0,90))}
 }}
for(const k in res.diff){const l=res.diff[k];res.diff[k]={n:l.length,versions:[...new Set(l.map(s=>s.split(/[: ]/)[0]))].join(' ').slice(0,300),ex:l.slice(0,3)}}
console.log(JSON.stringify(res,null,1));
