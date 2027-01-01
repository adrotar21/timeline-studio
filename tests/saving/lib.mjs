// Real app, real files: the file windows hand out files of the browser's private file system, so writing, handles and time stamps are real.
import {serve} from './serve.mjs';import {launch} from './browser.mjs';
export {FILES,NAME} from './browser.mjs';
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
const INIT=()=>{
  if(window.__noFS){try{delete window.showSaveFilePicker;delete window.showOpenFilePicker}catch(e){}window.showSaveFilePicker=undefined;window.showOpenFilePicker=undefined}
  const at=async(path,create)=>{let d=await navigator.storage.getDirectory();const l=path.split('/');for(const x of l.slice(0,-1))d=await d.getDirectoryHandle(x,{create:true});return d.getFileHandle(l.at(-1),{create})};
  window.__asked=[];window.__at=at;const abort=()=>{throw new DOMException('cancelled','AbortError')};
  if(window.showSaveFilePicker){window.showSaveFilePicker=async o=>{__asked.push('save');if(!window.__pick)abort();const n=window.__pick;window.__pick=null;return at(n,true)};
    window.showOpenFilePicker=async()=>{__asked.push('open');if(!window.__pick)abort();const n=window.__pick;window.__pick=null;return[await at(n,false)]}}
  window.__downloads=[];const c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download)window.__downloads.push(this.download);return c.call(this)};
  window.__toasts=[];new MutationObserver(l=>{for(const m of l)for(const n of m.addedNodes)if(n.classList&&n.classList.contains('toast'))__toasts.push(n.textContent)}).observe(document,{childList:true,subtree:true});
};
export async function world(root,port){
  const s=await serve(root,port),b=await launch(),GM=process.env.GM,U=GM?'https://adrotar21.github.io/timeline-studio/':'http://127.0.0.1:'+port+'/';
  const ctx=async(o={})=>{const c=await b.newContext({viewport:{width:1300,height:800},acceptDownloads:true});await c.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/,async r=>{const u=new URL(r.request().url());if(GM&&u.href.startsWith(U)){const a=await fetch('http://127.0.0.1:'+port+'/'+u.pathname.slice(17));return r.fulfill({status:a.status,contentType:a.headers.get('content-type')||'text/html',body:Buffer.from(await a.arrayBuffer())})}return r.abort()});if(o.noFS)await c.addInitScript(()=>{window.__noFS=true});if(o.before)await c.addInitScript(o.before);await c.addInitScript(INIT);c.on('page',p=>prep(p));return c};
  const prep=p=>{if(p.dlg)return;p.dlg=[];p.answer=true;p.errs=[];p.on('dialog',async d=>{p.dlg.push(d.type()+': '+d.message());try{await(p.answer?d.accept():d.dismiss())}catch(e){}});p.on('pageerror',e=>p.errs.push(String(e).slice(0,200)))};
  const ready=async p=>{await p.waitForFunction(()=>typeof App!=='undefined'&&App.proj&&App.$&&App.$.tl_body&&document.querySelector('.sw-row, .sl-lbl'),null,{timeout:8000});await wait(350)};
  const tab=async(c,url=U)=>{const p=await c.newPage();prep(p);await p.goto(url);await ready(p);return p};
  return{s,b,U,ctx,tab,ready,prep,close:async()=>{await b.close();s.close()}};
}
export const reload=async(w,p)=>{await p.reload();await w.ready(p)};
/* what the person sees, and what the app would write to */
export const see=p=>p.evaluate(()=>({name:App.proj.name,items:App.proj.items.map(i=>i.name).join(),file:App._fileHandle?App._fileHandle.name:'',shows:App.$.file_subtitle.textContent.trim(),mark:!App.$.unsaved_dot.classList.contains('hidden'),title:document.title}));
export const file=(p,n)=>p.evaluate(async n=>{try{const t=await(await(await __at(n,false)).getFile()).text();const q=JSON.parse(t);return q.name+': '+q.items.map(i=>i.name).join()}catch(e){return e instanceof SyntaxError?'not a timeline':'no file'}},n);
export const put=(p,n,text)=>p.evaluate(async([n,t])=>{const h=await __at(n,true),w=await h.createWritable();await w.write(t);await w.close()},[n,text]);
/* an in-app question, where the version has one: press the button with these words */
export const press=async(p,re)=>{for(let i=0;i<25;i++){const ok=await p.evaluate(r=>{const m=document.querySelector('#ask-modal:not(.hidden)');if(!m)return false;const b=[...m.querySelectorAll('button')].find(b=>new RegExp(r,'i').test(b.textContent));if(!b)return false;b.click();return true},re);if(ok)return true;await wait(40)}return false};
export const asks=p=>p.evaluate(()=>{const m=document.querySelector('#ask-modal:not(.hidden)');return m?m.innerText.replace(/\s+/g,' ').trim():''});
export async function start(p,name,o={}){p.answer=true;await p.evaluate(([n,t])=>{App.newProjAct();App.$.np_name.value=n;document.getElementById('np-template').value=t||'blank';App.createFromTemplate()},[name,o.tpl]);if(o.ask!==false)await Promise.race([press(p,o.press||'^(Open|Start|Go on|Continue|Don.t save)'),wait(o.quick?0:250)]);await wait(200)}
export async function add(p,name,ms=700){await p.evaluate(n=>{App.addItem('task','2027-03-01');App.gi(App.sel[0]).name=n;App.autoSave()},name);await wait(ms)}
export async function save(p,as,o={}){await p.evaluate(n=>{window.__pick=n||null},as||null);await p.evaluate(()=>{document.activeElement&&document.activeElement.blur()});await p.keyboard.press(o.key||'Control+s');await wait(o.ms||500)}
export async function openF(p,n,o={}){await p.evaluate(n=>{window.__pick=n},n);p.answer=o.answer!==false;await p.evaluate(()=>{App.openFile()});if(o.press)await press(p,o.press);await wait(450)}
export const toasts=p=>p.evaluate(()=>__toasts.splice(0).join(' | '));
