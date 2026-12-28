import {chromium as pw} from 'playwright'; import c from '@sparticuz/chromium'; import fs from 'fs'; import {R} from './relay.mjs';
export const show=JSON.parse(fs.readFileSync(R+'Showcase.tlproj','utf8'));
export async function browser(){return pw.launch({executablePath:await c.executablePath(),args:['--no-sandbox','--no-proxy-server','--no-zygote'],headless:true})}
export async function person(b,url='http://localhost:8123/',o={}){
  const ctx=await b.newContext({viewport:o.vp||{width:1500,height:850},acceptDownloads:true,...(o.ctx||{})});await ctx.grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{});
  await ctx.addInitScript(()=>{addEventListener('DOMContentLoaded',()=>{App._LICENSING_ENABLED=false})});
  if(o.solo)await ctx.addInitScript(p=>{if(!localStorage.getItem('tls3'))localStorage.setItem('tls3',p)},JSON.stringify(o.solo));
  const p=await ctx.newPage();p.errs=[];p.reqs=[];p.on('pageerror',e=>p.errs.push('ERR '+e.message+'\n'+(e.stack||'').split('\n').slice(1,4).join('\n')));p.on('console',m=>{if(m.type()==='error')p.errs.push('CON '+m.text())});p.on('request',r=>p.reqs.push(r.url()));
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.goto(url);await p.waitForTimeout(500);return p;
}
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
export async function until(f,ms=6000,label=''){const t=Date.now();let e;while(Date.now()-t<ms){try{if(await f())return true}catch(x){e=x}await wait(60)}throw new Error('timeout '+label+(e?' '+e.message:''))}
export const st=p=>p.evaluate(()=>{const s=JSON.parse(JSON.stringify(App.proj,(k,v)=>k[0]==='_'||k==='collapsed'?undefined:v));for(const k of TLSLiveCore.PERSONAL)delete s[k];return s});
const sortd=v=>Array.isArray(v)?v.map(sortd):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sortd(v[k])])):v;
export const key=o=>JSON.stringify(sortd(o));
export async function same(ps,label){let l;try{await until(async()=>{l=[];for(const p of ps)l.push(key(await st(p)));return l.every(x=>x===l[0])},8000)}catch(e){for(let i=1;i<l.length;i++)if(l[i]!==l[0]){let k=0;while(l[i][k]===l[0][k])k++;console.log('DIFF',l[0].slice(k-80,k+120),'\n ----',l[i].slice(k-80,k+120))}throw new Error('not same: '+label)}}
export async function shareLive(p){await p.click('#btn-file-menu');await p.click('#btn-share-live');await p.waitForSelector('#lv-modal .btn-primary');await p.click('#lv-modal .btn-primary');await p.waitForSelector('#lv-url',{timeout:20000});const u=await p.inputValue('#lv-url');return u}
export const live=p=>until(()=>p.evaluate(()=>TLSLive._L.started&&TLSLive._L.conn.live&&!TLSLive._L.conn.pending),15000,'live');
