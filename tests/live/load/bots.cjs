/* Simulated people for the load test. Uses the app's own live/live-core.js (same batching, encryption
   and messages as the page); only the page itself is missing. Run by load.mjs, one process per group. */
const fs=require('fs'),path=require('path'),vm=require('vm');
const R=path.join(__dirname,'../../..'),ORIGIN='http://localhost';
globalThis.addEventListener=()=>{};globalThis.removeEventListener=()=>{};
const WS=globalThis.WebSocket,F=globalThis.fetch;
const out={},closes={};let inMsgs=0,inBytes=0;                       // sent: type → [messages, bytes]
globalThis.WebSocket=class extends WS{
  constructor(u,p){super(u,{protocols:p,headers:{Origin:ORIGIN}});this.addEventListener('message',e=>{if(typeof e.data!=='string'){inMsgs++;inBytes+=e.data.byteLength}});this.addEventListener('close',e=>{if(!stopping)closes[e.code+' '+e.reason]=(closes[e.code+' '+e.reason]||0)+1})}
  send(d){const k=typeof d==='string'?'ping':d[0],o=out[k]||(out[k]=[0,0]);o[0]++;o[1]+=d.length;super.send(d)}
};
globalThis.fetch=(u,o={})=>F(u,{...o,headers:{...o.headers,Origin:ORIGIN}});
globalThis.TLSYjs=vm.runInThisContext('(()=>{'+fs.readFileSync(path.join(R,'live/yjs.min.js'),'utf8')+';return TLSYjs})')();
const C=require(path.join(R,'live/live-core.js')),{LiveModel,LiveCrypto,LiveLink,LiveFeed,Y}=C;
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),rnd=Math.random,now=()=>performance.timeOrigin+performance.now();
const blank=()=>({name:'',swimlanes:[],items:[],views:[],people:{}});
let stopping=false,measuring=false;const lat={edit:[],cursor:[]};
/* cuts: whether cursor messages are opened. Only a few "probe" people do, to keep this machine from being the bottleneck. */
class Link extends LiveLink{
  async _in(u,srv,done){
    if(u[0]===5&&!this.probe)return;
    return super._in(u,srv,done);
  }
}
const stamp=v=>{const m=/~(\d+\.?\d*)~/.exec(v||'');return m?+m[1]:0};
async function join(a,i){
  const c=await LiveCrypto.open(a.room,a.key),m=new LiveModel(),me={id:'u_bot'+a.first+'_'+i,name:'Person '+(a.first+i),color:'#2563EB'};
  const p={i:a.first+i,m,me,sel:[],lastStamp:0};
  p.feed=new LiveFeed(m,c,()=>me);
  await new Promise((ok,no)=>{
    p.l=new Link(a.relay,c,m,{state(){},changed(){},synced:f=>{if(f){m.build(blank());m.startUndo();m.onWrite=(b,s,chg,o)=>{if(o!=='me')return;const t=Date.now();if(t-p.lastStamp>15000){p.lastStamp=t;m.stamp({u:me.id,n:me.name,t})}p.feed.add(b,s,chg,p.sel[0])};ok()}},
      presence:(conn,o)=>{if(measuring&&o.t)lat.cursor.push(now()-o.t)},left(c){p.l.peers.delete(c)},join(c){p.l.peers.add(c)},broken:w=>{p.broken=w;no(new Error(w))},hello(){}});
    p.l.probe=i===0;setTimeout(()=>no(new Error('join timeout')),60000);p.l.connect();
  });
  if(i<2)m.doc.on('update',(u,o,d,tr)=>{if(o!=='net'||!measuring)return;const t=now();for(const evs of tr.changedParentTypes.values())for(const e of evs)if(e.target instanceof Y.Map&&e.target.parent===m.maps.items)for(const k of e.changes.keys.keys()){const s=k==='notes'||k==='name'?stamp(e.target.get(k)):0;if(s&&s>p.t0&&!p.had.has(s)){p.had.add(s);lat.edit.push(t-s)}}});
  p.t0=now();p.had=new Set();return p;
}
const here=(p,moving)=>p.l.sendPresence({u:p.me.id,n:p.me.name,c:p.me.color,cur:moving?{v:'t',d:+(20500+rnd()*200).toFixed(3),l:p.m.proj.swimlanes[0].id,y:+rnd().toFixed(3)}:null,sel:p.sel,t:+now().toFixed(1)});
/* one person: moves the mouse part of the time (a message every 70 ms, as the page does) and edits now and then */
async function live(p,o){
  await sleep(rnd()*2000);
  (async()=>{while(!stopping){const t=now()+2000/1;while(now()<t&&!stopping){here(p,true);await sleep((+process.env.CURSOR_MS||70)+rnd()*4)}if(o.move<1)await sleep(2000*(1/o.move-1)*(.6+rnd()*.8))}})();
  while(!stopping){
    await sleep(o.edit*1000*(.5+rnd()));if(stopping)break;
    const I=p.m.proj.items,it=I[Math.floor(rnd()*I.length)];p.sel=[it.id];here(p,true);
    if(rnd()<.6){it.notes='moved ~'+now().toFixed(1)+'~';const d=new Date(Date.UTC(2026,2,1+Math.floor(rnd()*200))).toISOString().slice(0,10);if(it.type==='task')it.startDate=d;else it.date=d;p.m.push('me')}
    else for(let k=0;k<12&&!stopping;k++){it.name='Task name'.slice(0,k)+' ~'+now().toFixed(1)+'~';p.m.push('me');await sleep(180+rnd()*120)}   // typing
    p.edits=(p.edits||0)+1;
  }
}
const pct=(a,q)=>{if(!a.length)return null;a.sort((x,y)=>x-y);return+a[Math.min(a.length-1,Math.floor(a.length*q))].toFixed(1)};
process.on('message',async m=>{
  try{
    if(m.do==='create'){const c=await LiveCrypto.open(m.room,m.key),d=new LiveModel();d.seed(m.proj,{});const l=new LiveLink(m.relay,c,d,{state(){}},{});await l.create(LiveCrypto.token(32),18);process.send({snap:(await c.seal('snap',d.export())).byteLength,view:c.viewKey});l.destroy()}
    if(m.do==='join'){const P=globalThis.P=[];const t=now();for(let i=0;i<m.n;i++)P.push(await join(m,i));process.send({joined:P.length,joinMs:(now()-t)/m.n})}
    if(m.do==='go'){for(const p of P)live(p,m)}
    if(m.do==='measure'){measuring=true;for(const k in out)out[k]=[0,0];inMsgs=inBytes=0;for(const p of P)p.edits=0;globalThis.cpu0=process.cpuUsage();globalThis.maxRows=0;setInterval(()=>{for(const p of P)maxRows=Math.max(maxRows,p.l.rows||0)},200)}
    if(m.do==='stop'){measuring=false;const u=process.cpuUsage(cpu0);const o=JSON.parse(JSON.stringify(out));const r={out:o,inMsgs,inBytes,edits:P.reduce((a,p)=>a+p.edits,0),cpu:(u.user+u.system)/1e6,maxRows,lat};stopping=true;
      await sleep(3500);r.closes=closes;r.broken=P.filter(p=>p.broken).length;r.unsent=P.filter(p=>p.l.pending).length;
      /* everyone must end up with the same timeline */
      r.states=[];for(const p of P){const h=require('crypto').createHash('sha1');h.update(JSON.stringify(Object.keys(p.m.maps).map(k=>{const j=p.m.maps[k].toJSON();return Object.keys(j).sort().map(i=>[i,j[i]&&typeof j[i]==='object'?Object.keys(j[i]).sort().map(q=>[q,j[i][q]]):j[i]])})));r.states.push(h.digest('hex').slice(0,10))}
      process.send(r);for(const p of P)p.l.destroy();setTimeout(()=>process.exit(0),200)}
  }catch(e){process.send({error:String(e.stack||e)})}
});
