#!/usr/bin/env node
/* Does saving behave the way the table says? Real app, real browser. Usage: node tests/saving/run.mjs [which] [port]
   APP: folder of the app (default: this repository). OLD: folder of an earlier version, for the rows about updating (default: taken from git). */
import {execFileSync} from 'child_process';import fs from 'fs';import os from 'os';import path from 'path';import {fileURLToPath} from 'url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');process.env.APP=process.env.APP||ROOT;
if(!process.env.OLD){const d=fs.mkdtempSync(path.join(os.tmpdir(),'tls-old-')),T=path.join(d,'o.tar');execFileSync('git',['-C',ROOT,'archive','-o',T,'9c8f79d','app.js','index.html','styles.css','live','ai']);execFileSync('tar',['-xf','o.tar'],{cwd:d});process.env.OLD=d}
const{world,FILES,NAME}=await import('./lib.mjs');
const R=FILES?{...(await import('./rows-files.mjs')).rows,...(await import('./rows-states.mjs')).rows,...(await import('./rows-failures.mjs')).rows}:(await import('./rows-download.mjs')).rows;Object.assign(R,(await import('./rows-look.mjs')).rows);
/* Known and not fixed yet: reported, but they don't fail the run */
const OPEN=(fs.existsSync(path.join(ROOT,'tests/saving/open.txt'))?fs.readFileSync(path.join(ROOT,'tests/saving/open.txt'),'utf8').split('\n'):[]).map(l=>l.split(' ')[0]).filter(Boolean);
const only=process.argv[2]?new RegExp(process.argv[2]):null,port=+(process.argv[3]||8200),q=Object.entries(R).filter(([k])=>!only||only.test(k)),out={};
const one=async(w,f)=>{const l=[];const t=(what,got,want=true)=>l.push([got===want||String(got)===String(want),what,got,want]);let to;
  try{await Promise.race([f(w,t),new Promise((r,x)=>{to=setTimeout(()=>x(Error('took too long')),90000)})])}catch(e){l.push([false,'ran',String(e.message).split('\n')[0].slice(0,140),''])}clearTimeout(to);for(const c of w.b.contexts())await c.close().catch(()=>{});return l};
await Promise.all([...Array(+(process.env.TABS||3)).keys()].map(async i=>{const w=await world(process.env.APP,port+i);while(q.length){const[k,f]=q.shift();let l=await one(w,f);
  if(l.some(x=>!x[0])&&!OPEN.includes(k.split(' ')[0])){w.s.use(process.env.APP);const again=await one(w,f);if(again.every(x=>x[0]))console.log('  (second try: '+k+' — '+l.filter(x=>!x[0]).map(x=>x[1]+' '+x[2]).join('; ')+')');l=again}
  w.s.use(process.env.APP);out[k]=l}await w.close()}));
let bad=0,open=0,ok=0;for(const k of Object.keys(out).sort((a,b)=>parseInt(a.replace('D',''))-parseInt(b.replace('D','')))){const l=out[k].filter(x=>!x[0]),o=OPEN.includes(k.split(' ')[0]);if(!l.length)ok++;else if(o)open++;else bad++;console.log((l.length?o?'○ (known) ':'✗ ':'✓ ')+k+(l.length&&!o?'\n'+l.map(x=>'     '+x[1]+': got "'+x[2]+'", should be "'+x[3]+'"').join('\n'):''))}
console.log(NAME+' on '+os.platform()+': '+ok+' as expected, '+open+' known and open, '+bad+' wrong');process.exit(bad?1:0);
