/* The other people, for browser.html: a stand-in relay plus any number of simulated editors, in a background thread.
   Everything it sends has the real format and encryption. Nothing leaves this browser. */
importScripts('../../../live/yjs.min.js','../../../live/live-core.js');
const{LiveModel,LiveFeed,LiveCrypto,Y}=TLSLiveCore,te=new TextEncoder(),rnd=Math.random,now=()=>performance.timeOrigin+performance.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const frame=(t,n,b)=>{const o=new Uint8Array(1+n.length*4+(b?b.byteLength:0)),d=new DataView(o.buffer);o[0]=t;n.forEach((x,i)=>d.setUint32(1+i*4,x>>>0));if(b)o.set(b,1+n.length*4);return o};
let c,m,seq=0,rows=0,run=0,feeds=[],who=0,sent=0,queue=[],flushT=0,storeQ=[],storeT=0,first=[];
const post=f=>{sent++;postMessage({f},[f.buffer])};
onmessage=async e=>{
  const d=e.data;
  if(d.init){c=await LiveCrypto.open(d.room,d.key);m=new LiveModel();m.seed(d.proj,{});m.startUndo();
    /* same batching as LiveLink: others see it after 50 ms, the stored copy follows within 700 ms */
    m.doc.on('update',(u,o)=>{if(o==='net')return;queue.push(u);storeQ.push(u);const w=who;
      if(!flushT)flushT=setTimeout(async()=>{flushT=0;const x=Y.mergeUpdates(queue);queue=[];post(frame(4,[w*2+2],await c.seal('edit',x)))},50);
      if(!storeT)storeT=setTimeout(async()=>{storeT=0;const x=Y.mergeUpdates(storeQ);storeQ=[];const s=await c.seal('edit',x);rows++;post(frame(3,[++seq,w*2+2],s))},700)});
    postMessage({ready:c.viewKey});return}
  if(d.open){const peers=Array.from({length:d.n},(_,i)=>i*2+2);
    post(frame(1,[],te.encode(JSON.stringify({conn:999,seq,peers,role:d.view?'view':'edit',own:false,view:true,until:Date.now()+9e9,snapAt:Date.now()}))));
    post(frame(2,[seq],await c.seal('snap',m.export())));post(frame(6,[seq]));rows=0;return}
  if(d.f){const u=new Uint8Array(d.f);if(u[0]===3){const n=new DataView(u.buffer).getUint32(1);try{Y.applyUpdate(m.doc,await c.unseal('edit',u.slice(5)),'net');m.pull()}catch(x){}post(frame(7,[n,++seq,++rows]))}else if(u[0]===2)rows=0;return}
  if(d.go){const r=++run;for(let i=0;i<d.n;i++)person(i,d,r);return}
  if(d.stop){run++;postMessage({stopped:sent});sent=0}
};
async function person(i,o,r){
  const me={id:'u_sim'+i,name:'Person '+(i+1),color:['#2563EB','#0F766E','#15803D','#B45309','#E2553D','#B91C1C','#DB2777','#86198F'][i%8]};let sel=[],at={d:20540+rnd()*150,l:0,y:.5};
  const feed=new LiveFeed(m,c,()=>me),L=m.proj.swimlanes;
  const here=async()=>{at.d+=(rnd()-.5)*4;at.y=Math.max(0,Math.min(1,at.y+(rnd()-.5)*.2));post(frame(5,[i*2+2],await c.seal('here',te.encode(JSON.stringify({u:me.id,n:me.name,c:me.color,cur:{v:'t',d:+at.d.toFixed(3),l:L[i%L.length].id,y:+at.y.toFixed(3)},sel})))))};
  const push=()=>{who=i;m.onWrite=(b,s,g,or)=>{if(or==='me')feed.add(b,s,g,sel[0])};m.push('me')};
  await sleep(rnd()*400);here();await sleep(rnd()*1500);
  (async()=>{while(run===r){const t=now()+2000;while(now()<t&&run===r){here();await sleep(70)}if(o.move<1)await sleep(2000*(1/o.move-1)*(.6+rnd()*.8))}})();
  while(run===r){
    await sleep(o.edit*1000*(.5+rnd()));if(run!==r)break;
    const I=m.proj.items,it=I[Math.floor(rnd()*I.length)];sel=[it.id];here();
    if(rnd()<.6){const day=new Date(Date.UTC(2026,2,1+Math.floor(rnd()*150))).toISOString().slice(0,10);if(it.type==='task'){const len=Date.parse(it.endDate)-Date.parse(it.startDate);it.startDate=day;it.endDate=new Date(Date.parse(day)+Math.max(0,len||0)).toISOString().slice(0,10)}else it.date=day;it.notes='~'+now().toFixed(1)+'~';push()}
    else for(let k=1;k<=12&&run===r;k++){it.name='Task name typed'.slice(0,k);it.notes='~'+now().toFixed(1)+'~';push();await sleep(180+rnd()*120)}
  }
}
