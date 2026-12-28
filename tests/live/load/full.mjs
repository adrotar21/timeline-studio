/* The 31st editor and the 101st viewer: refused while it is full, let in once someone leaves. */
import {fork} from 'child_process';import crypto from 'crypto';import {plan} from './load.mjs';import path from 'path';import {fileURLToPath} from 'url';
const D=path.dirname(fileURLToPath(import.meta.url)),RELAY=process.env.RELAY||'http://127.0.0.1:8788',tok=n=>{for(;;){const t=crypto.randomBytes(n).toString('base64url');if(/[A-Za-z0-9]$/.test(t))return t}};
const hk=async(raw,room,info)=>Buffer.from(await crypto.webcrypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:Buffer.from('timeline-studio-live/'+room),info:Buffer.from(info)},await crypto.webcrypto.subtle.importKey('raw',raw,'HKDF',false,['deriveBits']),256));
const room=tok(16),key=tok(32),c=fork(D+'/bots.cjs');const made=await new Promise(r=>{c.once('message',r);c.send({do:'create',relay:RELAY,room,key,proj:plan(30)})});c.kill();
const E=Buffer.from(key,'base64url'),C=await hk(E,room,'content'),edit=(await hk(E,room,'access')).toString('base64url'),view=(await hk(C,room,'view access')).toString('base64url');
const join=t=>new Promise(r=>{const w=new WebSocket(RELAY.replace('http','ws')+'/v1/room/'+room,{protocols:['tls-live.v1','a.'+t],headers:{Origin:'http://localhost'}});w.binaryType='arraybuffer';w.onmessage=e=>{if(new Uint8Array(e.data)[0]===6)r({w,ok:true})};w.onclose=e=>r({w,code:e.code,why:e.reason})});
for(const[n,t,max]of[['editors',edit,30],['viewers',view,100]]){const L=[];for(let i=0;i<max;i++)L.push(await join(t));const over=await join(t);L[0].w.close();await new Promise(r=>setTimeout(r,500));const again=await join(t);
  console.log(n+': '+L.filter(x=>x.ok).length+' let in, next one: '+(over.ok?'let in':over.code+' '+over.why)+', after one leaves: '+(again.ok?'let in':'refused'));}
process.exit(0);
