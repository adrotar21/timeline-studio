/* Load test of the live relay on this computer. Needs only Cloudflare's "workerd" running a local copy (see README.md).
   node load.mjs <editors> <viewers> <items: 30|300|1000> <ordinary|nonstop> [seconds] */
import {fork,execSync} from 'child_process';import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';import crypto from 'crypto';
const D=path.dirname(fileURLToPath(import.meta.url));const [E,V,I,mode,secs=30]=process.argv.slice(2).map((x,i)=>i===3?x:+x);
const RELAY=process.env.RELAY||'http://127.0.0.1:8788';
export function plan(n){
  const p=JSON.parse(fs.readFileSync(path.join(D,'../../../Showcase.tlproj'),'utf8')),base=p.items,out=[...base];p.schedulingMode='manual';
  for(let k=1;out.length<n;k++)for(const i of base){if(out.length>=n)break;const c=JSON.parse(JSON.stringify(i));c.id=i.id+'_'+k;c.name=i.name+' '+k;c.deps=(c.deps||[]).map(d=>typeof d==='string'?d+'_'+k:{...d,id:d.id+'_'+k});out.push(c)}
  p.items=out.slice(0,n);const ids=new Set(p.items.map(i=>i.id));for(const i of p.items)i.deps=(i.deps||[]).filter(d=>ids.has(typeof d==='string'?d:d.id));return p;
}
const tok=n=>{for(;;){const t=crypto.randomBytes(n).toString('base64url');if(/[A-Za-z0-9]$/.test(t))return t}};
const ask=(c,m)=>new Promise((ok,no)=>{c.once('message',r=>r.error?no(new Error(r.error)):ok(r));c.send(m)});
const pid=()=>process.env.WORKERD_PID||execSync('pgrep -x workerd | tail -1').toString().trim();
const cpu=()=>{const s=fs.readFileSync(`/proc/${pid()}/stat`,'utf8').split(') ')[1].split(' ');return(+s[11]+ +s[12])/100};
const rss=()=>+/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid()}/status`,'utf8'))[1]/1024;
const total=()=>fs.readFileSync('/proc/stat','utf8').split('\n')[0].split(/\s+/).slice(1).map(Number);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const room=tok(16),key=tok(32),rel={relay:RELAY,room,key};
  const maker=fork(D+'/bots.cjs'),made=await ask(maker,{do:'create',...rel,proj:plan(I)});maker.kill();
  const G=Math.min(3,Math.ceil(E/10)),ed=[],vi=[];
  for(let g=0,f=0;g<G;g++){const n=Math.floor(E/G)+(g<E%G?1:0),c=fork(D+'/bots.cjs');ed.push(c);c.n=n;c.f=f;f+=n}
  const joined=[];for(const c of ed)joined.push(await ask(c,{do:'join',...rel,n:c.n,first:c.f}));
  if(V)for(let g=0;g<2;g++){const c=fork(D+'/viewers.cjs');vi.push(c);joined.push(await ask(c,{do:'join',relay:RELAY,room,view:made.view,n:Math.ceil(V/2)}))}
  const o=mode==='nonstop'?{move:1,edit:4}:{move:.3,edit:20};
  for(const c of ed)c.send({do:'go',...o});await wait(5000);
  const stats=()=>process.env.STATS?fetch(RELAY+'/v1/room/'+room,{headers:{Origin:'http://localhost','X-Stats':'1'}}).then(r=>r.json()):null,s0=await stats();const c0=cpu(),t0=total();for(const c of[...ed,...vi])c.send({do:'measure'});const T=Date.now();await wait(secs*1000);
  const wc=cpu()-c0,t1=total(),el=(Date.now()-T)/1000,mem=rss(),s1=await stats();
  const R=await Promise.all(ed.map(c=>ask(c,{do:'stop'}))),W=await Promise.all(vi.map(c=>ask(c,{do:'stop'})));
  const sum={};for(const r of R)for(const k in r.out){sum[k]=sum[k]||[0,0];sum[k][0]+=r.out[k][0];sum[k][1]+=r.out[k][1]}
  const q=(k,p)=>{const a=R.flatMap(r=>r.lat[k]).sort((x,y)=>x-y);return a.length?Math.round(a[Math.min(a.length-1,Math.floor(a.length*p))]):null};
  const sent=Object.entries(sum).reduce((a,[k,v])=>k==='ping'?a:a+v[0],0),idle=(t1[3]-t0[3])/(t1.reduce((a,b)=>a+b)-t0.reduce((a,b)=>a+b)),cl={};
  for(const r of[...R,...W])for(const k in r.closes)cl[k]=(cl[k]||0)+r.closes[k];
  const per=k=>+((sum[k]||[0])[0]/el/E).toFixed(2);
  console.log(JSON.stringify({...(s1?{rowsPerSec:{read:Math.round((s1.read-s0.read)/el),written:+((s1.written-s0.written)/el).toFixed(1)}}:{}),...(process.env.CURSOR_MS?{cursorMsSet:+process.env.CURSOR_MS}:{}),editors:E,viewers:V,items:I,mode,snapKB:Math.round(made.snap/1024),joined:joined.map(j=>j.joined),
    sentPerSec:Math.round(sent/el),deliveredPerSec:Math.round([...R,...W].reduce((a,r)=>a+r.inMsgs,0)/el),perEditorPerSec:{cursor:per(5),live:per(4),stored:per(3),full:per(2)},avgBytes:{cursor:Math.round((sum[5]||[1,0])[1]/(sum[5]||[1])[0]),live:sum[4]&&Math.round(sum[4][1]/sum[4][0]),stored:sum[3]&&Math.round(sum[3][1]/sum[3][0])},
    recvKBpsEach:+(R[0].inBytes/el/ed[0].n/1024).toFixed(1),edits:R.reduce((a,r)=>a+r.edits,0),editMs:[q('edit',.5),q('edit',.95),q('edit',.99)],cursorMs:[q('cursor',.5),q('cursor',.95),q('cursor',.99)],
    relayCpuPct:Math.round(wc/el*100),relayUsPerMsgIn:Math.round(wc/sent*1e6),relayMB:Math.round(mem),machineIdlePct:Math.round(idle*100),botCpu:R.map(r=>+(r.cpu/el).toFixed(2)),viewerCpu:W.map(r=>+(r.cpu/el).toFixed(2)),maxRows:Math.max(...R.map(r=>r.maxRows)),fullCopies:(sum[2]||[0])[0],closes:cl,broken:R.reduce((a,r)=>a+r.broken,0),unsent:R.reduce((a,r)=>a+r.unsent,0),viewerGaps:W.reduce((a,r)=>a+r.missed,0),sameEverywhere:new Set(R.flatMap(r=>r.states)).size===1}));
  process.exit(0);
}
