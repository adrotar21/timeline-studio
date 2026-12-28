/* People with the view-only link: they receive everything. Edits are opened to time them, cursors are only counted. */
const fs=require('fs'),path=require('path'),vm=require('vm');const R=path.join(__dirname,'../../..');
globalThis.addEventListener=()=>{};globalThis.TLSYjs=vm.runInThisContext('(()=>{'+fs.readFileSync(path.join(R,'live/yjs.min.js'),'utf8')+';return TLSYjs})')();
const{LiveCrypto}=require(path.join(R,'live/live-core.js'));let S=[],n=0,b=0,cpu0,on=false,stop=false;const gaps={},closes={};
process.on('message',async m=>{
  if(m.do==='join'){const c=await LiveCrypto.open(m.room,m.view,true);for(let i=0;i<m.n;i++)await new Promise((ok,no)=>{const w=new WebSocket(m.relay.replace('http','ws')+'/v1/room/'+m.room,{protocols:['tls-live.v1','a.'+c.auth],headers:{Origin:'http://localhost'}});w.binaryType='arraybuffer';S.push(w);
      w.onmessage=e=>{const u=new Uint8Array(e.data);if(u[0]===6)ok();if(on){n++;b+=u.length;if(u[0]===3){const q=new DataView(e.data).getUint32(1);gaps[i]=gaps[i]||[];gaps[i].push(q)}}};w.onclose=e=>{if(!stop)closes[e.code+' '+e.reason]=(closes[e.code+' '+e.reason]||0)+1;no(new Error('closed '+e.code))}}).catch(()=>{});process.send({joined:S.filter(w=>w.readyState===1).length})}
  if(m.do==='measure'){on=true;n=b=0;cpu0=process.cpuUsage()}
  if(m.do==='stop'){on=false;stop=true;const u=process.cpuUsage(cpu0);let missed=0;for(const k in gaps)for(let i=1;i<gaps[k].length;i++)if(gaps[k][i]!==gaps[k][i-1]+1)missed++;process.send({inMsgs:n,inBytes:b,cpu:(u.user+u.system)/1e6,missed,closes});for(const w of S)w.close();setTimeout(()=>process.exit(0),200)}
});
