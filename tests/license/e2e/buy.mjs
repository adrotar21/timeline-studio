/* The whole way in a real browser: pricing button > checkout > key > the app, then what goes wrong later.
   Real app and real license service on this computer; only Stripe and the mail service are stand-ins.
   Needs Playwright: node tests/license/e2e/buy.mjs [folder for screenshots] */
import http from 'http';import fs from 'fs';import path from 'path';import{createRequire}from 'module';import{fileURLToPath}from 'url';
const require=createRequire(import.meta.url),here=path.dirname(fileURLToPath(import.meta.url)),root=path.join(here,'../../..');
const{chromium}=require('playwright'),{makeDB,makeStripe}=require('../fakes'),W=await import(path.join(root,'worker-license/license-worker.js'));
const shots=process.argv[2];let bad=0;const ok=(n,c,x)=>{if(!c)bad++;console.log((c?'✓ ':'✗ ')+n+(c||x===undefined?'':' → '+x))};
const APP='http://localhost:8871',LIC='http://localhost:8872',DAY=86400;
let skew=0;const real=Date.now;Date.now=()=>real()+skew*1000;const t=()=>Math.floor(Date.now()/1000);
const DB=makeDB(fs.readFileSync(path.join(root,'worker-license/schema.sql'),'utf8')),S=makeStripe(t);S.payPage=APP+'/pay';
const env={DB,FETCH:S.fetch,MODE:'test',STRIPE_KEY:'sk_test_x',BASE:LIC,SITE:APP+'/site',APP_ORIGIN:APP,RESEND_KEY:'re_x',MAIL_FROM:'a@b.c',SUPPORT:'help@timelinestudio.io'};
const work=async(method,url,body,headers)=>{const jobs=[];const r=await W.default.fetch(new Request(url,{method,body:method==='GET'||method==='HEAD'?undefined:body,headers}),env,{waitUntil:p=>jobs.push(p)});await Promise.all(jobs);return r};
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
http.createServer((q,r)=>{const u=new URL(q.url,APP);
  if(u.pathname==='/site/'){r.setHeader('Content-Type','text/html');return r.end(`<form method="post" action="${LIC}/buy"><button>Start the 30-day free trial</button></form>`)}
  if(u.pathname==='/pay')return r.end('Stripe');
  const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))}).listen(8871);
http.createServer(async(q,r)=>{const c=[];for await(const x of q)c.push(x);const a=await work(q.method,LIC+q.url,Buffer.concat(c),q.headers);r.writeHead(a.status,Object.fromEntries(a.headers));r.end(Buffer.from(await a.arrayBuffer()))}).listen(8872);

const b=await chromium.launch();
const person=async()=>{const ctx=await b.newContext({viewport:{width:1280,height:850},acceptDownloads:true});ctx.setDefaultTimeout(6000);let down=false;
  await ctx.route(/^https:/,async route=>{const q=route.request(),u=new URL(q.url());
    if(u.hostname==='license.timelinestudio.io'){if(down)return down==='500'?route.fulfill({status:500,body:'x'}):route.abort();const a=await work(q.method(),LIC+u.pathname,q.postData(),{'content-type':'application/json'});return route.fulfill({status:a.status,headers:Object.fromEntries(a.headers),body:await a.text()})}
    return route.abort()});
  return{ctx,down:v=>{down=v}}};
const tier=p=>p.evaluate(()=>App._resolvedTier),lic=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('tls3_license')||'null'));
const ready=async p=>{await p.waitForFunction(()=>typeof App!=='undefined'&&App.proj&&App.$&&App.$.lic_badge);await p.waitForTimeout(700)};
const later=async(p,days)=>{await p.evaluate(d=>{for(const k of['tls3_license']){const l=JSON.parse(localStorage.getItem(k));for(const f of['expiresAt','lastChecked'])if(l[f])l[f]=new Date(new Date(l[f]).getTime()-d*864e5).toISOString();localStorage.setItem(k,JSON.stringify(l))}},days);await p.reload();await ready(p)};
const shot=(p,n)=>shots?p.screenshot({path:path.join(shots,n+'.png')}):0;

const A=await person(),p=await A.ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(APP+'/');await ready(p);ok('starts on Free',await tier(p)==='free');
await p.goto(APP+'/site/');await p.click('button');await p.waitForURL(APP+'/pay');ok('the button leads to Stripe',true);
const s=Object.values(S.sessions).pop(),sub=S.pay(s.id,'pat@example.com');
await p.goto(LIC+'/thanks?session_id='+s.id);const key=await p.textContent('#key');ok('back from Stripe: the key is on the page',/^TST-/.test(key),key);await shot(p,'thanks');
await p.click('text=Open Timeline Studio with this key');await ready(p);await p.waitForFunction(()=>App._resolvedTier==='boardroom',null,{timeout:5000}).catch(()=>{});
ok('one click: Boardroom is on',await tier(p)==='boardroom',await tier(p));ok('the key is gone from the address',!p.url().includes('license'),p.url());
await p.reload();await ready(p);ok('still on after a reload',await tier(p)==='boardroom');
await p.evaluate(()=>App._openUpgradeSettings());await p.waitForTimeout(500);await p.click('#lic-details-toggle');const card=await p.textContent('#lic-card');
ok('Settings: active, trial date, address hidden',/Active/.test(card)&&/Free trial until/.test(card)&&/p•••@example\.com/.test(card),card.replace(/\s+/g,' '));await shot(p,'settings');
await p.keyboard.press('Escape');await p.evaluate(()=>{window.showSaveFilePicker=undefined});
const[dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>App.saveFile(true))]);const file=fs.readFileSync(await dl.path(),'utf8');ok('a saved file doesn’t hold the key',!file.includes(key)&&!file.includes('_licenseKey'));

A.down(true);await later(p,20);ok('20 days offline: still on',await tier(p)==='boardroom');
A.down('500');await later(p,20);ok('service broken, 10 days past the trial: still on',await tier(p)==='boardroom');
await later(p,40);ok('a month past and still nothing: Free',await tier(p)==='free');ok('but the key is kept',(await lic(p)).key===key);
skew=30*DAY+60;S.renew(sub);A.down(false);await p.reload();await ready(p);ok('back online: on again by itself',await tier(p)==='boardroom',await tier(p));
await p.evaluate(()=>{indexedDB.deleteDatabase;localStorage.removeItem('tls3_license')});await p.reload();await ready(p);ok('browser storage half cleared: comes back',await tier(p)==='boardroom',await tier(p));

const B=await person(),q=await B.ctx.newPage();q.on('pageerror',e=>errs.push(e.message));await q.goto(APP+'/');await ready(q);await q.evaluate(()=>App._openUpgradeSettings());await q.waitForTimeout(400);await shot(q,'free');
const type=async k=>{await q.fill('#s-lic-key',k);await q.click('#btn-lic-activate');await q.waitForTimeout(500)};
const said=()=>q.evaluate(()=>document.body.innerText);
await type('TST-WRONG-KEY');ok('typo: says so',/wasn’t found/.test(await said())&&await tier(q)==='free');
B.down(true);await type(key);ok('no connection: says so',/Couldn’t reach the license service/.test(await said())&&await tier(q)==='free');B.down(false);
await type(key.toLowerCase().replace(/-/g,' '));ok('second computer, typed by hand',await tier(q)==='boardroom',await tier(q));
sub.status='canceled';sub.ended_at=t();await W.sync(env,sub.id);await later(q,4);await q.waitForTimeout(400);
ok('subscription ended: Free, with the reason',await tier(q)==='free'&&/subscription has ended/.test(await said()),await tier(q));ok('and stays so',!(await lic(q)));await shot(q,'ended');await q.reload();await ready(q);ok('after a reload too',await tier(q)==='free');
const C=await person(),r=await C.ctx.newPage();await r.addInitScript(()=>{if(!localStorage.getItem('tls3'))localStorage.setItem('tls3',JSON.stringify({name:'From a colleague',swimlanes:[{id:'a',name:'L',color:'#2C5F7C',height:120}],items:[],views:[],_licenseKey:'TST-AAAAA-AAAAA-AAAAA-AAAAA'}))});
await r.goto(APP+'/');await ready(r);ok('an old file’s key is dropped and not used',await r.evaluate(()=>App.proj.name==='From a colleague'&&!App.proj._licenseKey&&App._resolvedTier==='free'));
await r.goto(LIC+'/recover');await shot(r,'recover');
ok('no errors on the page',!errs.length,errs.join('; '));
await b.close();console.log(bad?bad+' FAILED':'all good');process.exit(bad?1:0);
