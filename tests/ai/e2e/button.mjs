// His case: panel closed, tab hidden, suggestions arrive, tab shown, click the button. node button.mjs [port] [button id]
import * as H from '../../live/e2e/h.mjs'; import {plan} from './plan.mjs'; import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
const P=+(process.argv[2]||8300),B=process.argv[3]||'#btn-ai',U='http://localhost:'+P+'/';let ok=0,bad=0;const is=(c,m)=>{c?ok++:bad++;console.log(c?'✓':'✗',m)};
const mcp=new Client({name:'t',version:'1'});await mcp.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+(P+900)+'/mcp')));
const call=async(name,a)=>{const r=await mcp.callTool({name,arguments:a});return r.content[0].text};
const b=await H.browser();
const BIG=n=>({summary:'Update '+n,assistant:'Claude',on_behalf_of:'Adam',lanes:[{action:'add',lane:'Supplier '+n,owner:'Priya',after:'Hardware',why:'x'},{action:'edit',lane:'Validation',color:'#118844',why:'x'}],holidays:[{action:'add',name:'MLK '+n,start:'2027-01-18',why:'x'}],settings:[{setting:'show_holidays',value:true,why:'x'}],
 items:[{action:'add',id:'n1',type:'task',name:'Package '+n,lane:'Supplier '+n,start:'2027-01-18',end:'2027-01-29',why:'x'},{action:'edit',id:'h3',start:'2027-02-01',add_dependencies:[{id:'n1'}],why:'x'},{action:'edit',id:'s1',owner:'Tom Okafor',progress:40,why:'x'}],views:[{action:'add',view:'Exec '+n,hide_lanes:['Hardware'],why:'x'}]});
const hide=(p,h)=>p.evaluate(h=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>h?'hidden':'visible'});Object.defineProperty(document,'hidden',{configurable:true,get:()=>h});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event(h?'blur':'focus'))},h);
const shown=p=>p.evaluate(()=>{const e=document.getElementById('lv-ai');if(!e)return'none';const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+60);return e.contains(t)?'shown '+e.querySelectorAll('.lv-ai-c').length:'covered by '+(t&&(t.id||t.className))});
let n=0;
const ALL=['plain','hidden','frozen','offline','offline+hidden','accepted before','name pop-up open','share dialog open','data view','toast Review','item selected','split view','present mode','fullscreen','version open','double click','hidden, item gone'];
for(const how of ALL.filter(h=>!process.argv[4]||process.argv[4].split(',').some(x=>h.includes(x)))){
  const p=await H.person(b,U,{solo:plan,vp:{width:1440,height:760}});await H.shareLive(p);await p.evaluate(()=>document.getElementById('lv-modal').remove());await H.live(p);await p.waitForTimeout(300);
  const link=(await p.evaluate(()=>TLSLive._test.links())).edit,cdp=await p.context().newCDPSession(p);
  if(how==='accepted before'){await call('suggest_changes',{link,summary:'First',assistant:'Codex',items:[{action:'edit',id:'v1',progress:33,why:'x'},{action:'edit',id:'h1',progress:81,why:'x'}]});await p.waitForTimeout(900);await p.click(B);await p.waitForTimeout(300);await p.click('.lv-ai-all .btn-primary');await p.waitForTimeout(900);await p.click('.lv-ai-h .modal-close')}
  if(/hidden/.test(how))await hide(p,true);if(how==='frozen'){await hide(p,true);await cdp.send('Page.setWebLifecycleState',{state:'frozen'})}
  if(/offline/.test(how))await p.context().setOffline(true),await p.evaluate(()=>{try{TLSLive._L.conn.ws.close()}catch(e){}});
  if(how==='name pop-up open')await p.click('#lv-chip');if(how==='share dialog open')await p.click('#lv-share');if(how==='item selected')await p.evaluate(()=>{App.sel=['h2'];App.openPanel(App.gi('h2'));App.sched()});if(how==='split view')await p.click('.view-btn[data-view=split]');if(how==='present mode')await p.evaluate(()=>App.togglePresMode());if(how==='fullscreen')await p.evaluate(()=>document.getElementById('btn-fullscreen').click()).catch(()=>{});if(how==='version open'){await p.click('#lv-share');await p.locator('#lv-modal .lv-text',{hasText:'Changes and earlier'}).click();await p.waitForTimeout(800)}
  if(how==='data view')await p.click('.view-btn[data-view=data]');
  const t=await call('suggest_changes',{link,...BIG(++n)});if(!/^Suggested/.test(t))console.log(t);
  if(how==='hidden, item gone')await p.evaluate(()=>{App.snap();App.proj.items=App.proj.items.filter(i=>i.id!=='h3')});
  await p.waitForTimeout(700).catch(()=>{});await new Promise(r=>setTimeout(r,700));
  if(how==='frozen')await cdp.send('Page.setWebLifecycleState',{state:'active'});if(/offline/.test(how))await p.context().setOffline(false);if(/hidden|frozen/.test(how))await hide(p,false);
  await p.waitForFunction(b=>{const e=document.querySelector(b);return e&&!e.classList.contains('hidden')&&/\d/.test(e.textContent)},B,{timeout:20000}).catch(()=>console.log('  no count on the button'));
  if(how==='share dialog open')await p.keyboard.press('Escape'),await p.evaluate(()=>{const m=document.getElementById('lv-modal');m&&m.remove()});
  if(how==='version open')await p.evaluate(()=>{const m=document.getElementById('lv-modal');m&&m.remove()});if(how==='double click')await p.dblclick(B);else if(how==='toast Review'){await p.locator('.toast button,.toast a,.toast-action',{hasText:'Review'}).first().click().catch(e=>console.log('no toast'))}else await p.click(B,{timeout:3000}).catch(e=>console.log('  can not click: '+e.message.split('\n').slice(0,9).join(' | ')));
  await p.waitForTimeout(500);const s=await shown(p);is(/^shown [89]/.test(s),how+': '+s);const er=p.errs.filter(e=>!/ERR_|WebSocket/.test(e));if(er.length)console.log(er);await p.context().close();
}
console.log(ok+' passed, '+bad+' failed');await b.close();await mcp.close();process.exit();
