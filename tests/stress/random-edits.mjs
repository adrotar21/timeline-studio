import {serve} from './serve.mjs';import {launch,page} from './browser.mjs';import fs from 'fs';
const ROOT=new URL('../../',import.meta.url).pathname;
const seeds=+process.argv[2]||12,steps=+process.argv[3]||60,only=process.argv[4];const s=await serve(ROOT,8111),b=await launch();
let J;const all={},q=[...Array(seeds).keys()];let done=0,ops=0;const older=JSON.parse(fs.readFileSync(ROOT+'tests/core/older-plans.json'));
await Promise.all([0,1,2,3].map(async()=>{const p=await page(b,'http://127.0.0.1:8111/');await p.evaluate(fs.readFileSync(new URL('random-edits-page.js',import.meta.url),'utf8'));
 while(q.length){const k=q.shift();const r=await p.evaluate(([k,steps,old,only])=>{localStorage.clear();App.toast=()=>{};if(old){App.proj=old}else{App.proj=newProj();App.proj.autoNew=k%2===0}App._LICENSING_ENABLED=false;App.undoStack=[];App.redoStack=[];App.sel=[];App.migrate();App.runSchedule();App.renderTL();return fz(k+1,steps,only?{ops:only.split(',')}:{})},[k,steps,k%3===2?older[k%older.length].plan:null,only]);
  if(r.sl)console.log(J=JSON.stringify(r.sl));done++;ops+=r.steps;for(const x in r.bad){const a=all[x]||(all[x]={n:0,seeds:[],first:r.bad[x].first});a.n+=r.bad[x].n;a.seeds.push(k+1+(k%3===2?'old':''))}}
 if(p.errs.length)all['page error']={n:p.errs.length,first:p.errs[0],seeds:[]};}));
console.log('plans',done,'edits',ops);for(const x in all)console.log(all[x].n+' x '+x+' | first: '+all[x].first+' | seeds '+all[x].seeds.slice(0,8).join(' '));await b.close();s.close();
