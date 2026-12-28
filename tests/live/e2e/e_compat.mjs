/* Live timelines from the first test version (v0.50.0): made there, opened here, and both versions at once.
   TLS_R1 = folder with that version: git archive ccb37c7 | tar x -C <folder> */
import {relay,site,R} from './relay.mjs'; import * as H from './h.mjs'; import fs from 'fs';
const{person,shareLive,live,same,until,wait,show}=H,OLD=process.env.TLS_R1;if(!OLD){console.log('compat: set TLS_R1 to run this');process.exit(0)}
const ev=(p,f,a)=>p.evaluate(f,a),DIR='/tmp/lvcompat'+process.pid,P=8209;let ok=0,bad=0;const A=(c,m)=>{if(c)ok++;else{bad++;console.log('   ✗ '+m)}};
const oldCode=fs.readFileSync(OLD+'/worker-live/live-worker.js','utf8');const b=await H.browser();
const set=(p,id,o)=>ev(p,([id,o])=>{App.snap();Object.assign(App.gi(id),o);App.sched()},[id,o]);
try{
 let s=await site(P,OLD+'/'),mf=await relay({port:P+665,persist:DIR,patch:()=>oldCode});
 const a=await person(b,`http://localhost:${P}/`,{solo:show});const url=await shareLive(a);await live(a);await set(a,'m_budget',{name:'Made before'});await wait(300);await live(a);await ev(a,()=>TLSLive._L.conn.compact());await wait(400);
 /* the server is updated first; a page that is still the old one carries on */
 await mf.dispose();mf=await relay({port:P+665,persist:DIR});await until(()=>ev(a,()=>TLSLive._L.conn.live),20000,'old page reconnects');A(await ev(a,()=>App.gi('m_budget').name)==='Made before','old page, new server');
 const old2=await person(b,url);await live(old2);await set(old2,'m_signoff',{name:'Old page edit'});await same([a,old2],'old pages');
 s.close();s.closeAllConnections();s=await site(P,R);
 const n=await person(b,url);await live(n);A(await ev(n,()=>App.gi('m_signoff').name==='Old page edit'&&App.proj.items.length===30),'new page opens it');
 A(await ev(n,()=>!TLSLive._L.own&&!TLSLive._L.viewOn),'no view-only link until the owner has been back');await n.click('#lv-share');A(/shows here once/.test(await n.innerText('#lv-modal')),'and it says so');await n.click('#lv-modal .modal-footer .btn');
 await set(n,'m_budget',{name:'New page edit'});await until(()=>ev(old2,()=>App.gi('m_budget').name==='New page edit'),6000,'new to old');await set(old2,'m_budget',{notes:'back'});await until(()=>ev(n,()=>App.gi('m_budget').notes==='back'),6000,'old to new');await wait(3200);
 await a.reload();await live(a);await until(()=>ev(a,()=>TLSLive._L.own&&TLSLive._L.viewOn),6000,'owner upgraded');const l=await ev(a,()=>TLSLive._test.links());A(l.edit===url,'same edit link as before');
 const v=await person(b,l.view);await live(v);await same([a,n,old2,v],'four ways in');await set(a,'m_budget',{owner:'Z'});await until(()=>ev(v,()=>App.gi('m_budget').owner==='Z'),6000,'viewer follows');
 await a.click('#file-subtitle');await a.waitForSelector('.lv-ver');await a.click('text=What changed since');await until(()=>ev(a,()=>!document.querySelector('.lv-diff').classList.contains('hidden')),5000,'version from before');A(/New page edit|Made before/.test(await a.innerText('.lv-diff')),'compared');await a.keyboard.press('Escape');
 await a.click('#lv-share');await a.click('text=Replace links…');await Promise.all([a.waitForNavigation(),a.click('text=Replace all links >> nth=-1')]);await live(a);A(await ev(a,()=>App.gi('m_budget').name==='New page edit'),'links replaced on an old timeline');await until(()=>ev(old2,()=>/link doesn/.test(document.querySelector('#lv-bar')?.innerText||'')),8000,'old page is told');
 for(const[k,p]of Object.entries({a,old2,n,v}))for(const e of p.errs)if(/^ERR/.test(e)){bad++;console.log('   ✗',k,e)}
 await mf.dispose();s.close();
}catch(e){bad++;console.log('   ✗ threw '+String(e.stack||e).slice(0,500))}
await b.close();fs.rmSync(DIR,{recursive:true,force:true});console.log((bad?'✗':'✓')+' compat: '+ok+' checks passed, '+bad+' failed');process.exit(bad?1:0);
