/* What people see when live editing is paused, switched off or unreachable, and which copies offer it at all */
import {run} from './run.mjs'; import {relay,R} from './relay.mjs'; import {person,shareLive,same,live,wait,until,show,st,key} from './h.mjs'; import fs from 'fs'; import path from 'path';
const ev=(p,f,a)=>p.evaluate(f,a),D=p=>p.click('#lv-modal .modal-footer .btn-secondary');
const set=(p,id,o)=>ev(p,([id,o])=>{App.snap();Object.assign(App.gi(id),o);App.sched()},[id,o]),name=(p,id)=>ev(p,id=>App.gi(id)?.name,id);
/* The way Cloudflare fails once a free daily limit is used up: storing fails first, later rooms can't start at all */
const E="throw new Error('Exceeded allowed rows written in Durable Objects free tier.')";
const patch=c=>{const n=c.replace("const origin = request.headers.get('Origin');","if(url.searchParams.has('lim')){globalThis.LIM=url.searchParams.get('lim');return new Response('ok')}\n    const origin = request.headers.get('Origin');")
  .replace("const seq = this.lastSeq() + 1;","if(globalThis.LIM)"+E+";const seq = this.lastSeq() + 1;").replace("if (!this.ready) return refuseSocket(4004","if(globalThis.LIM==='all')"+E+";if (!this.ready) return refuseSocket(4004").replace("async countNew(ip) {","async countNew(ip) {if(globalThis.LIM==='all')"+E+";");
  if(n.split(E).length!==4)throw new Error('patch');return n};
const lim=(X,v)=>fetch(X.relayUrl+'/v1/room/'+'z'.repeat(22)+'?lim='+v),bar=p=>ev(p,()=>document.querySelector('#lv-pause')?.innerText||''),now=p=>ev(p,()=>TLSLive._L.conn.connect());
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
/* The app at one of its real addresses, served from this folder; everything else is refused and written down */
async function at(X,base,hash='',before){
  const ctx=await X.b.newContext({viewport:{width:1300,height:800}}),out=[],inn=[];
  await ctx.route('**/*',r=>{const u=r.request().url().split('#')[0];if(!u.startsWith(base)){out.push(u);return r.abort()}const f=path.join(R,u.slice(base.length).split('?')[0]||'index.html');inn.push(u.slice(base.length));return fs.existsSync(f)?r.fulfill({contentType:T[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)}):r.fulfill({status:404})});
  await ctx.addInitScript(p=>{if(!localStorage.getItem('tls3')){localStorage.setItem('tls3',p);localStorage.setItem('tls3_live_rooms',JSON.stringify([{room:'r'.repeat(22),key:'k'.repeat(43),name:'Old live one',admin:'a'.repeat(43),at:Date.now(),until:Date.now()+864e5}]))}},JSON.stringify(show));
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push('ERR '+e.message));p.ws=[];p.on('websocket',w=>p.ws.push(w.url()));await p.goto(base+hash);await p.waitForTimeout(700);return{p,out,inn};
}
await run('down',8210,{
 'limit used up while people edit: a clear message, nothing lost':async X=>{
  const a=await person(X.b,X.url,{solo:show}),u=await shareLive(a);await D(a);const b=await person(X.b,u);await live(b);const v=await person(X.b,await ev(a,()=>location.origin+'/#view='+TLSLive._L.room+','+TLSLive._L.crypt.viewKey));await until(()=>ev(v,()=>TLSLive._L.started),9000,'viewer');
  await lim(X,'1');await set(a,'m_budget',{name:'typed during the pause'});await until(async()=>/paused/.test(await bar(a)),9000,'message');const t=await bar(a);
  X.assert(/free limit/.test(t)&&/(today|tomorrow) at \d/.test(t)&&/stay in this browser/.test(t),'says why, until when and that work is kept: '+t);await a.screenshot({path:'d_pause.png'});
  await set(a,'m_signoff',{name:'and this too'});await wait(600);X.assert(await name(a,'m_signoff')==='and this too','can go on working');X.assert((await ev(a,()=>TLSLive._L.conn._rt))>0&&await ev(a,()=>document.getElementById('file-subtitle').innerText.includes('will sync')),'waiting');
  await lim(X,'all');await now(a);await wait(700);await now(a);await wait(700);X.assert(/paused/.test(await bar(a)),'message stays while it keeps trying');X.assert(await ev(a,()=>document.querySelectorAll('#lv-pause').length)===1,'one bar');
  const c=await person(X.b,u);await until(()=>ev(c,()=>/paused/.test(document.querySelector('.lv-card-t')?.textContent||'')),9000,'newcomer');const ct=await ev(c,()=>document.querySelector('.lv-card').innerText);X.assert(/safe/.test(ct)&&/at \d/.test(ct),'newcomer told: '+ct);await c.screenshot({path:'d_card.png'});
  for(const p of[b,v]){await ev(p,()=>TLSLive._L.conn._drop());await until(async()=>/paused/.test(await bar(p)),9000,'others')}X.assert(/last version/.test(await bar(v))&&!/sent then/.test(await bar(v)),'viewer text '+await bar(v));
  await lim(X,'');for(const p of[a,b,v,c])await now(p);await live(a);await live(b);await until(()=>ev(c,()=>TLSLive._L.started),9000,'newcomer in');await same([a,b,c],'after the pause');
  X.assert(await name(b,'m_budget')==='typed during the pause'&&await name(b,'m_signoff')==='and this too','everything arrived');await until(async()=>!(await bar(a))&&!(await bar(b))&&!(await bar(v)),5000,'message gone')},
 'limit used up, tab closed, opened again the next day':async X=>{
  const a=await person(X.b,X.url,{solo:show}),u=await shareLive(a);await D(a);await live(a);await lim(X,'all');await set(a,'m_budget',{name:'kept overnight'});await until(async()=>/paused/.test(await bar(a)),9000,'message');await wait(600);const ctx=a.context();await a.close({runBeforeUnload:false});
  const n=await ctx.newPage();n.errs=[];await n.goto(u);await until(()=>ev(n,()=>/paused/.test(document.querySelector('.lv-card-t')?.textContent||'')),9000,'card');X.assert(await ev(n,()=>JSON.parse(localStorage.getItem('tls3_live_rooms'))[0].admin.length===43),'still the owner');
  await lim(X,'');await now(n);await live(n);X.assert(await name(n,'m_budget')==='kept overnight','arrived');const b=await person(X.b,u);await live(b);X.assert(await name(b,'m_budget')==='kept overnight','for others too')},
 'limit used up: a new one is refused kindly, own timeline untouched':async X=>{
  await lim(X,'all');const a=await person(X.b,X.url,{solo:show}),was=key(await ev(a,()=>JSON.parse(JSON.stringify(App.proj,(k,v)=>k[0]==='_'?undefined:v))));await a.click('#btn-file-menu');await a.click('#btn-share-live');await a.click('#lv-modal .btn-primary');await until(()=>ev(a,()=>document.querySelector('.lv-err').textContent.length>9),15000,'error');
  const t=await ev(a,()=>document.querySelector('.lv-err').textContent);X.assert(/free limit/.test(t)&&/Nothing has changed/.test(t),t);await D(a);X.assert(key(await ev(a,()=>JSON.parse(JSON.stringify(App.proj,(k,v)=>k[0]==='_'?undefined:v))))===was&&await ev(a,()=>!location.hash),'same timeline');
  await ev(a,()=>{App.snap();App.gi('m_budget').name='solo goes on';App.sched();App.autoSave()});await wait(700);X.assert(await ev(a,()=>localStorage.getItem('tls3').includes('solo goes on')),'solo saves as before');await lim(X,'')},
 'relay gone altogether':async X=>{
  const a=await person(X.b,X.url,{solo:show}),u=await shareLive(a);await D(a);await live(a);const s=await person(X.b,X.url,{solo:show});await X.mf.dispose();
  await set(a,'m_budget',{name:'while gone'});await ev(a,()=>{TLSLive._L.conn.tries=6});await until(async()=>/Can.t reach/.test(await bar(a)),25000,'bar');X.assert(/stay in this browser/.test(await bar(a)),'says it is kept');
  await ev(s,()=>{App.snap();App.gi('m_budget').name='alone';App.sched();App.undo();App.redo()});X.assert(await name(s,'m_budget')==='alone'&&!s.reqs.some(q=>q.includes('live')),'solo use knows nothing of it');
  await s.click('#btn-file-menu');await s.click('#btn-share-live');await s.click('#lv-modal .btn-primary');await until(()=>ev(s,()=>/works as usual/.test(document.querySelector('.lv-err').textContent)),20000,'told');void u;
  X.mf=await relay({port:8210+665,bindings:{PAUSED:'1'}})},
 'switched off with PAUSED':async X=>{
  const a=await person(X.b,X.url+'#live='+'z'.repeat(22)+','+'k'.repeat(43));await until(()=>ev(a,()=>/switched off/.test(document.querySelector('.lv-card-t')?.textContent||'')),9000,'card');const t=await ev(a,()=>document.querySelector('.lv-card').innerText);X.assert(/safe/.test(t)&&!/free limit|\d:\d/.test(t),t);
  const s=await person(X.b,X.url,{solo:show});await s.click('#btn-file-menu');await s.click('#btn-share-live');await s.click('#lv-modal .btn-primary');await until(()=>ev(s,()=>/switched off/.test(document.querySelector('.lv-err').textContent)),15000,'told')},
 'a copy at an address that is not on the list: no live editing, nothing loaded, nothing sent':async X=>{
  const B='https://someone.github.io/timeline-studio/',{p,out,inn}=await at(X,B);await p.click('#btn-file-menu');const m=await ev(p,()=>document.getElementById('file-dropdown').innerText);
  X.assert(!/live|together|send a copy/i.test(m)&&/Share via Link/.test(m),'File menu as before: '+m.replace(/\n/g,' | '));await p.click('#btn-help');X.assert(!/live timeline|edit together/i.test(await ev(p,()=>document.getElementById('help-body').innerText)),'help');
  X.assert(!inn.some(x=>x.startsWith('live/'))&&!p.ws.length&&!out.some(x=>/studio-live/.test(x)),'nothing of live/ loaded: '+inn);X.assert(!await ev(p,()=>document.querySelector('.toast')?.innerText.includes('Old live one')),'no reminder');
  const q=await at(X,B,'#live='+'z'.repeat(22)+','+'k'.repeat(43));const t=await ev(q.p,()=>document.querySelector('#live-refused')?.innerText||'');X.assert(/can't open live timelines/.test(t)&&/Nothing was opened or sent/.test(t),'clear message: '+t);await q.p.screenshot({path:'d_refused.png'});
  X.assert(!q.inn.some(x=>x.startsWith('live/'))&&!q.p.ws.length&&!q.out.some(x=>/studio-live/.test(x)),'nothing loaded or sent for a live link');
  await q.p.click('#live-refused .btn');await q.p.waitForTimeout(800);X.assert(await ev(q.p,()=>!location.hash&&App.proj.items.length===30&&!document.querySelector('#live-refused')),'back to own timelines')},
 'the public app offers it':async X=>{
  const{p,out,inn}=await at(X,'https://app.timelinestudio.io/');X.assert(!inn.some(x=>x.startsWith('live/')),'nothing loaded at first');await p.click('#btn-file-menu');const m=await ev(p,()=>document.getElementById('file-dropdown').innerText);X.assert(/Edit together/.test(m)&&/Send a copy/.test(m)&&/Old live one/.test(m),m);
  await p.click('#btn-help');X.assert(/edit together/i.test(await ev(p,()=>document.getElementById('help-body').innerText)),'in the help');await p.click('#help-modal .modal-close');
  await p.click('#btn-file-menu');await p.click('#btn-share-live');await p.waitForSelector('#lv-modal');const got=inn.filter(x=>/^(live|ai)\//.test(x)).map(x=>x.split('?')[0]).sort().join();X.assert(got==='ai/ai-core.js,live/live-ai.js,live/live-core.js,live/live-ui.js,live/live.css,live/yjs.min.js'&&!out.some(x=>/studio-live/.test(x)),'loads its files, sends nothing before "Make it live": '+got)},
},{patch});
