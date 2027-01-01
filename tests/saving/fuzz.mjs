// Random work in up to four tabs at once, checked against a simple model: a tab keeps its timeline, file and mark; a file only changes by its own save.
import path from 'path';import {fileURLToPath} from 'url';
import {world,wait,see,start,add,save,openF,press,asks,file,put} from './lib.mjs';
const APP=process.env.APP||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const seed0=+process.argv[2]||1,steps=+process.argv[3]||120;let bad=0,done={};
const run=async i=>{let s=seed0*1000+i;const rnd=n=>{s=(s*1103515245+12345)&0x7fffffff;return Math.floor(s/65536)%n};
 const w=await world(APP,8900+i+10*(seed0%10)),c=await w.ctx();let n=0,k=0;const disk={},T=[];const log=[];
 const txt=t=>t.name+': '+t.items.join(),fail=(t,why)=>{bad++;console.log('✗ seed',seed0,'browser',i,'step',log.length,why,'\n   last:',log.slice(-7).join(' > '))};
 const show=async(t,why)=>{const x=await see(t.p),got=[x.name,x.items,x.file,x.mark].join('|'),want=[t.name,t.items.join(),t.file,t.dirty].join('|');if(got!==want){fail(t,why+': shows '+got+', should be '+want);t.name=x.name;t.items=x.items?x.items.split(','):[];t.file=x.file;t.dirty=x.mark}};
 const disks=async(p,why)=>{for(const f in disk){const g=await file(p,f);if(g!==disk[f].text){fail(null,why+': '+f+' holds '+g+', should hold '+disk[f].text);disk[f].text=g}}};
 const copyTab=async(t,kill)=>{const ss=await t.p.evaluate(()=>JSON.stringify({...sessionStorage}));if(kill){const cr=new Promise(r=>t.p.on('crash',r));const d=await c.newCDPSession(t.p);d.send('Page.crash').catch(()=>{});await Promise.race([cr,wait(3000)]);await t.p.close().catch(()=>{})}const q=await c.newPage();w.prep(q);await q.addInitScript(y=>{if(!sessionStorage.length)for(const[k,v]of Object.entries(JSON.parse(y)))sessionStorage.setItem(k,v)},ss);await q.goto(w.U);await w.ready(q);return q};
 /* with unsaved changes the app asks first: Cancel changes nothing, Save first saves, and then it goes on */
 const leave=async(t,go)=>{await go();await wait(200);const q=await asks(t.p),need=t.dirty&&t.items.length>0;if(!!q!==need&&!(need&&t.copy))fail(t,need?'left unsaved changes without asking':'asked without a reason: '+q);if(!q)return true;
  const a=rnd(3);if(a===0){await press(t.p,'^Cancel');await wait(200);await show(t,'cancel');return false}
  if(a===1&&!(t.file&&disk[t.file].v!==t.seen)){const as=t.file?null:'f'+ ++k+'.tlproj';await t.p.evaluate(n=>{if(n){const was=window.__pick;window.__pick=n;const o=window.showSaveFilePicker;window.showSaveFilePicker=async x=>{const h=await o(x);window.__pick=was;return h}}},as);await press(t.p,'^Save');await wait(600);const f=t.file||as;disk[f]={text:txt(t),v:++k}}
  else await press(t.p,'Don.t save');await wait(500);t.copy=false;return true};
 const fresh=async()=>{const p=await w.tab(c);const t={p,name:'T'+ ++n,items:[],file:'',dirty:false,seen:0};await start(p,t.name);T.push(t);return t};
 await fresh();await fresh();
 for(let j=0;j<steps;j++){const t=T[rnd(T.length)],op=['add','add','add','save','save','reload','discard','new','open','dup','close','fresh','outside','quick','undo','twice'][rnd(16)];done[op]=(done[op]||0)+1;log.push(op+' '+T.indexOf(t));
  if(!['reload','discard','dup','outside','new','open'].includes(op))t.copy=false;
  try{
   if(op==='add'){const x='x'+ ++k;await add(t.p,x,500);t.items.push(x);t.dirty=true}
   else if(op==='quick'){const x='x'+ ++k;await add(t.p,x,0);t.items.push(x);t.dirty=true;await t.p.reload();await w.ready(t.p)}
   else if(op==='undo'){const x='x'+ ++k;await add(t.p,x,450);await t.p.evaluate(()=>App.undo());await wait(500)}
   else if(op==='save'||op==='twice'){const maybe=t.file&&disk[t.file].v!==t.seen,stale=t.file&&disk[t.file].v!==t.seen&&disk[t.file].text!==txt(t)&&disk[t.file].text!==t.was;const as=t.file?null:'f'+ ++k+'.tlproj';await save(t.p,as);if(op==='twice'&&!maybe)await save(t.p,as);const q=await asks(t.p);if(q?t.file&&disk[t.file].v===t.seen:stale)fail(t,stale?'saved over a newer file without asking':'asked without a reason: '+q);
    if(q){const a=rnd(3);if(a===0)await press(t.p,'Cancel');else if(a===1){await press(t.p,'Replace it');await wait(400);disk[t.file]={text:txt(t),v:++k};t.seen=k;t.dirty=false}else{const f='f'+ ++k+'.tlproj';await t.p.evaluate(f=>{window.__pick=f},f);await press(t.p,'new file');await wait(400);t.file=f;disk[f]={text:txt(t),v:++k};t.seen=k;t.dirty=false}}
    else{const f=t.file||as;t.file=f;disk[f]={text:txt(t),v:++k};t.seen=disk[f].v;t.dirty=false}}
   else if(op==='reload'){await t.p.reload();await w.ready(t.p);news(t)}
   else if(op==='discard'){await wait(300);t.p=await copyTab(t,true);news(t)}
   else if(op==='new'){const name='T'+ ++n;if(!await leave(t,()=>start(t.p,name,{ask:false})))continue;t.name=name;t.items=[];t.file='';t.dirty=false}
   else if(op==='open'){const l=Object.keys(disk);if(!l.length)continue;const f=l[rnd(l.length)];if(!await leave(t,()=>openF(t.p,f)))continue;const[a,b]=disk[f].text.split(': ');t.name=a;t.items=b?b.split(','):[];t.file=f;t.seen=disk[f].v;t.dirty=false}
   else if(op==='dup'){if(T.length>3)continue;await wait(300);const p=await copyTab(t);const d={...t,p,items:[...t.items],copy:true};/* an untouched copy of another tab may go without a question */T.push(d);news(d);await show(d,'duplicate')}
   else if(op==='close'){if(T.length<3)continue;await t.p.close();T.splice(T.indexOf(t),1);continue}
   else if(op==='fresh'){if(T.length>3)continue;await fresh()}
   else if(op==='outside'){const l=Object.keys(disk);if(!l.length)continue;const f=l[rnd(l.length)];const x='o'+ ++k;await t.p.evaluate(async([f,x])=>{const h=await __at(f,false),p=JSON.parse(await(await h.getFile()).text());p.items.push({...(p.items[0]||{type:'task',startDate:'2027-03-01',endDate:'2027-03-02',swimlaneId:p.swimlanes[0].id,deps:[],vLine:{enabled:false}}),id:x,name:x});const w=await h.createWritable();await w.write(JSON.stringify(p,null,2));await w.close()},[f,x]);const[a,b]=disk[f].text.split(': ');disk[f]={text:a+': '+(b?b+','+x:x),v:++k}}
   if(t.file&&disk[t.file]&&disk[t.file].v===t.seen)t.was=disk[t.file].text;
   await show(t,op);if(j%5===0)for(const u of T)await show(u,'other tab after '+op);await disks(t.p,op);if(t.p.errs.length){fail(t,'error '+t.p.errs.splice(0).join())}
  }catch(e){fail(t,'stopped: '+String(e.message).split('\n')[0]);break}}
 // a tab that comes back without unsaved changes takes the file's newer version
 function news(t){const d=t.file&&disk[t.file];if(d&&!t.dirty){const[a,b]=d.text.split(': ');t.name=a;t.items=b?b.split(','):[];t.seen=d.v}else if(d&&d.text===txt(t))t.seen=t.seen}
 await w.close()};
await Promise.all([0,1,2,3].map(run));console.log('seed',seed0,JSON.stringify(done),bad?bad+' wrong':'all as expected');process.exit(bad?1:0);
