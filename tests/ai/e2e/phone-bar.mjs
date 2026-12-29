/* The top bar on phones: every button can be pressed, every menu stays on the screen */
import * as H from '../../live/e2e/h.mjs'; import {plan} from './plan.mjs';
const b=await H.browser();let n=0,f=0;const ok=(c,l)=>{n++;if(!c){f++;console.log('FAIL',l)}};const ev=(p,g,a)=>p.evaluate(g,a);const NEW='http://localhost:8300/';
const d=await H.person(b,NEW,{solo:plan});const live=await H.shareLive(d);await H.live(d);const view=await d.inputValue('#lv-view').catch(()=>'');
const W=(process.argv[2]||'360,390,430,599,601,700,768,844,1024,1200,1366').split(',').map(Number);
await Promise.all(W.map(async w=>{for(const kind of['solo','gm','live']){const x=await b.newContext({viewport:{width:w,height:800}});await x.route(/fonts\./,r=>r.abort());
 if(kind==='gm')await x.route('https://adrotar21.github.io/**',async r=>{const q=await fetch('http://localhost:8300'+new URL(r.request().url()).pathname);r.fulfill({status:q.status,contentType:q.headers.get('content-type'),body:Buffer.from(await q.arrayBuffer())})});
 if(kind!=='live')await x.addInitScript(p=>localStorage.setItem('tls3',p),JSON.stringify(plan));const p=await x.newPage();p.setDefaultTimeout(3000);const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(kind==='gm'?'https://adrotar21.github.io/':kind==='live'?NEW+live.slice(live.indexOf('#')):NEW);await p.waitForTimeout(kind==='live'?2500:900);const T=w+' '+kind+': ';
 for(const sel of[false,true]){if(sel){await ev(p,()=>{App.sel=[App.proj.items[0].id];App.sched()});await p.waitForTimeout(150)}
  const bad=await ev(p,()=>[...document.querySelectorAll('#toolbar button,#project-name-display')].filter(e=>e.offsetWidth&&!e.closest('.save-dropdown,.hidden')&&getComputedStyle(e).visibility!=='hidden').map(e=>{const r=e.getBoundingClientRect();const off=r.left<0||r.right>innerWidth;const at=e.classList.contains('ur-half')?[r.left+(e.id==='btn-undo'?5:25),r.top+(e.id==='btn-undo'?5:23)]:[r.left+r.width/2,r.top+r.height/2];const t=document.elementFromPoint(...at);return off||!(t&&(e===t||e.contains(t)||t.contains(e)&&!t.id))?(e.id||e.className)+(off?' off screen':' covered by '+(t&&(t.id||t.className))):0}).filter(Boolean));ok(!bad.length,T+(sel?'item selected ':'')+bad.join(', '))}
 await ev(p,()=>{App.sel=[];App.sched()});
 for(const[k,m]of[['#btn-file-menu','#file-dropdown'],['#btn-add-menu','#add-dropdown'],['#btn-view-menu','#view-dropdown'],['#btn-tools-menu','#tools-dropdown'],...(kind==='solo'?[['#btn-share-menu','#share-dropdown']]:[])]){if(!await p.isVisible(k)){ok(false,T+'no '+k);continue}await p.click(k);await p.waitForTimeout(120);const r=await p.locator(m).boundingBox();ok(r&&r.x>=0&&r.x+r.width<=w+1,T+m+' '+JSON.stringify(r));await p.keyboard.press('Escape');await ev(p,()=>document.body.click());await p.waitForTimeout(60);if(await p.isVisible(m)){await p.click(k);await p.waitForTimeout(60)}}
 for(const v of['data','split','timeline']){await p.click(`.view-btn[data-view=${v}]`);await p.waitForTimeout(150);ok(await ev(p,()=>App.view)===v,T+v)}
 if(w===390)await p.screenshot({path:`/tmp/pb-${kind}.png`});
 if(kind!=='gm'){await p.click('#btn-ai');await p.waitForTimeout(500);if(w===390)await p.screenshot({path:`/tmp/pb-${kind}-ai.png`})}
 {const e=await ev(p,()=>[...document.querySelectorAll('.view-btn')].filter(b=>![...b.children].some(c=>c.getBoundingClientRect().width>8)).length);ok(!e,T+'empty view buttons '+e)}
 ok(!errs.length,T+errs);await x.close()}}));
console.log(f?f+' FAILED of '+n:'all '+n+' passed');await b.close();process.exit(f?1:0);
