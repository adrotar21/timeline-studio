/* Timeline Studio — live co-editing, part 2: everything on the page.
 *
 * Runs only while a live timeline is open. It wraps a handful of App methods
 * (listed in hookApp) for the life of the page and leaves app.js itself alone.
 * Leaving a live timeline is a normal page load, so nothing carries over into
 * the person's own timelines, which are never read or written here.
 *
 * All names and text from other people go in with textContent, never as HTML.
 */
(function(){
'use strict';
const C=window.TLSLiveCore,{LiveModel,LiveCrypto,LiveLink,mergeDialog,PERSONAL,Y,clean}=C;
const LOCAL=location.protocol==='http:';
const RELAY=LOCAL?'http://'+location.hostname+':'+(+location.port+665):'https://timeline-studio-live.adamjdrotar.workers.dev';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const btn=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b};
const ls={get(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

/* ── Names and colors ────────────────────────────────────────────────── */
const COLORS_L=[['Blue','#2563EB'],['Teal','#0F766E'],['Green','#15803D'],['Amber','#B45309'],['Coral','#E2553D'],['Red','#B91C1C'],['Pink','#DB2777'],['Plum','#86198F'],['Violet','#7C3AED'],['Indigo','#3730A3'],['Sky','#0284C7'],['Slate','#475569']];
const ANIMALS=['Heron','Otter','Falcon','Fox','Lynx','Osprey','Badger','Puma','Crane','Marten','Raven','Bison','Wren','Moose','Tern','Elk','Hare','Ibis'];
const pick=a=>a[crypto.getRandomValues(new Uint32Array(1))[0]%a.length];
const initials=n=>{const w=String(n||'').trim().split(/\s+/).filter(Boolean);if(!w.length)return'?';const a=[...w[0]],b=w.length>1?[...w[w.length-1]]:null;return(b?a[0]+b[0]:a.slice(0,2).join('')).toUpperCase()};

const L={on:false,peers:new Map(),me:null,prefs:null,hist:null};
const O={};           // App's own methods, before wrapping

function loadMe(){
  let m=ls.get('tls3_live_me',null);
  if(!m||!clean.ID(m.id)||typeof m.name!=='string'||!clean.HEX(m.color)){const c=pick(COLORS_L);m={id:'u_'+LiveCrypto.token(9),name:c[0]+' '+pick(ANIMALS),color:c[1],set:false,seen:false};ls.set('tls3_live_me',m)}
  return m;
}
const saveMe=()=>ls.set('tls3_live_me',L.me);
/* Who I am in this timeline: usually my own ID, or a name someone prepared for me that I said is mine */
const myId=()=>L.as||L.me.id;
const person=id=>{
  if(!id)return null;
  if(id===myId())return{id,name:L.me.name,color:L.me.color,me:true};
  for(const p of L.peers.values())if(p.u===id)return{id,name:p.n,color:p.c,here:true};
  const s=App.proj.people&&App.proj.people[id];return s?{id,name:s.name||'Someone',color:s.color,ph:s.ph}:{id,name:'Someone',color:'#64748b'};
};
const setPerson=(id,o)=>{if(!App.proj.people)App.proj.people={};App.proj.people[id]=o};

/* ── Rooms this browser has opened (so a lost link can be found again) ─ */
const rooms=()=>ls.get('tls3_live_rooms',[]).filter(r=>r&&r.room&&r.key);
function rememberRoom(x){const l=rooms(),old=l.find(r=>r.room===L.room)||{};ls.set('tls3_live_rooms',[{...old,room:L.room,key:L.key,at:Date.now(),...x},...l.filter(r=>r.room!==L.room)].slice(0,12))}
const roomInfo=()=>rooms().find(r=>r.room===L.room)||{};
const linkOf=(room,key)=>location.origin+location.pathname+'#live='+room+','+key;

/* ── Start ───────────────────────────────────────────────────────────── */
/* Second line of defense while other people's data is on the page: the browser itself
   refuses inline scripts, scripts from elsewhere, and connections to unknown servers. */
function lockDown(){
  if(L.locked)return;L.locked=true;
  const m=document.createElement('meta');m.httpEquiv='Content-Security-Policy';
  const ws=RELAY.replace(/^http/,'ws');
  m.content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' data: blob: "+RELAY+" "+ws+" https://timeline-studio-usage.adamjdrotar.workers.dev https://api.lemonsqueezy.com; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
  document.head.appendChild(m);
}
async function begin(room,key,model){
  lockDown();
  L.on=true;L.room=room;L.key=key;L.me=loadMe();L.prefs=Object.assign({owners:true,cursors:true},ls.get('tls3_live_prefs',{}));
  L.as=clean.ID(roomInfo().as)||'';
  L.crypt=await LiveCrypto.open(room,key);
  L.model=model||new LiveModel();
  L.conn=new LiveLink(RELAY,L.crypt,L.model,{
    state:onState,changed:()=>pullSoon(),synced:onSynced,broken:onBroken,
    hello:()=>{for(const c of[...L.peers.keys()])if(!L.conn.peers.has(c))L.peers.delete(c)},
    join:c=>{L.conn.peers.add(c);clearTimeout(L.jt);L.jt=setTimeout(()=>here(true),Math.random()*250)},
    left:c=>{L.conn.peers.delete(c);L.peers.delete(c);showPeople();decorate();drawCursors()},
    presence:onPresence,versions:v=>{L.hist=v;if(L.histCb)L.histCb()},
  });
}
async function open(hash){
  const a=LiveCrypto.parse(hash);
  hookApp();
  if(!a||!a.ok){card('This link is incomplete','Part of it is missing, usually because it was cut off when it was copied. Ask the sender to copy it again with the Copy link button.');return}
  await begin(a.room,a.key);
  buildBar();card('Opening the shared timeline…','',true);
  L.conn.connect();
}
function personalView(){
  const v={};for(const k of PERSONAL)v[k]=App.proj[k];
  const c={};for(const l of App.proj.swimlanes){if(l.collapsed&&l.collapsed!=='expanded')c[l.id]=l.collapsed;for(const s of l.subSwimlanes||[])if(s.collapsed&&s.collapsed!=='expanded')c[s.id]=s.collapsed}
  v.c=c;return v;
}
function applyView(p,v){
  if(!v||typeof v!=='object')return;
  const d=newProj();
  for(const k of PERSONAL)if(v[k]!==undefined&&typeof v[k]===typeof d[k])p[k]=typeof v[k]==='string'?(/^[\w-]{1,30}$/.test(v[k])?v[k]:d[k]):v[k];
  p.zoom=Math.max(10,Math.min(1000,+p.zoom||100));p.labelWidth=Math.max(80,Math.min(400,+p.labelWidth||160));p.headerLayers=[1,2,3].includes(p.headerLayers)?p.headerLayers:2;
  const c=v.c&&typeof v.c==='object'?v.c:{};
  for(const l of p.swimlanes){if(['minimized','collapsed'].includes(c[l.id]))l.collapsed=c[l.id];for(const s of l.subSwimlanes||[])if(c[s.id]==='minimized')s.collapsed='minimized'}
}
function onSynced(first){
  if(first&&!L.started){
    if(!L.model.proj){
      if(L.model.isEmpty()){L.conn.destroy();onBroken('unreadable');return}
      if(L.model.format()>C.LIVE_FORMAT){L.conn.destroy();card('This timeline needs a newer version','Reload the page to get the latest Timeline Studio, then open the link again.');return}
      const p=L.model.build(newProj());
      applyView(p,(ls.get('tls3_live_view',{})[L.room]||{}).v||L.model.startView());
      App.proj=p;App.migrate();App.sel=[];App.slSel=[];App.undoStack=[];App.redoStack=[];
      App.applyTheme();App._renderEmptyPanel();if(p.items.length)App._pendingFit=true;
      L.model.push('auto');
    }
    L.started=true;L.model.startUndo();
    settleIdentity();card(null);rememberRoom({name:App.proj.name});
    O.sched.call(App);buildBar();
    if(L.conn.recovered)App.toast('Changes you made here while offline have been added','info',5000);
    L.poll=setInterval(()=>{if(document.visibilityState==='visible')pushNow('me')},1500);
  }else pullSoon();
  here(true);showPeople();
}
/* First visit: avoid a name or color someone here already has. Later: carry my latest name over. */
function settleIdentity(){
  const people=App.proj.people||{},mine=people[myId()];
  if(mine){if(!L.me.set&&!mine.ph&&mine.name){L.me.name=mine.name;L.me.color=mine.color;saveMe()}else if(mine.name!==L.me.name||mine.color!==L.me.color){setPerson(myId(),{name:L.me.name,color:L.me.color});pushSoon()}return}
  if(!L.me.set)dodge();
}
function dodge(){
  const taken=new Set(),names=new Set();const people=App.proj.people||{};
  for(const id in people)if(id!==myId()){taken.add(people[id].color);names.add(people[id].name)}
  for(const p of L.peers.values())if(p.u!==myId()){taken.add(p.c);names.add(p.n)}
  if(!taken.has(L.me.color)&&!names.has(L.me.name))return false;
  const free=COLORS_L.filter(c=>!taken.has(c[1]));const c=pick(free.length?free:COLORS_L);
  let n;for(let i=0;i<40;i++){n=c[0]+' '+pick(ANIMALS);if(!names.has(n))break}
  L.me.name=n;L.me.color=c[1];saveMe();return true;
}

/* ── Keeping App.proj and the shared document in step ────────────────── */
const settingsOpen=()=>{const m=$('settings-modal');return m&&!m.classList.contains('hidden')};
function pushNow(origin){
  if(!L.started||!L.model.proj)return;
  clearTimeout(L.pt);L.pt=null;
  if(App.proj!==L.model.proj){App.proj=L.model.proj;App.toast('That can\'t replace a shared timeline. Open it in its own tab instead.','error',5000);O.sched.call(App)}
  App.runSchedule();
  const did=L.model.push(origin,settingsOpen());
  if(did){syncStacks();L.conn._pump()}
  return did;
}
const pushSoon=()=>{if(L.started&&!L.pt)L.pt=setTimeout(()=>pushNow('me'),40)};
const pullSoon=()=>{if(!L.lt)L.lt=setTimeout(()=>{L.lt=null;pullNow()},30)};
function pullNow(){
  if(!L.started)return;
  if(L.down){L.pullWaits=true;return}   // mid-drag: the page elements being dragged must stay put
  L.pullWaits=false;
  pushNow('me');takeIn(false);
}
/* Apply what is waiting in the document. undoing: it came from this person's own undo or redo. */
function takeIn(undoing){
  const p=App.proj,edited=App.editItem&&App.editItem.id,ch=L.model.pull();
  if(!ch.any)return false;
  App.migrate();
  if(p.autoRange&&ch.items.size&&p.items.some(i=>{const a=i.type==='task'?i.startDate:i.date,b=i.type==='task'?i.endDate:i.date;return a<p.timelineStart||b>p.timelineEnd}))O.autoRange.call(App);
  App.runSchedule();
  L.model.push('auto');syncStacks();
  if(ch.meta){App.applyTheme();rememberSoon()}
  const lost=App.sel.length;App.sel=App.sel.filter(id=>App.gi(id));
  App.slSel=App.slSel.filter(s=>App.gs(s.slId));
  if(edited&&!App.gi(edited)){App.closePanel();if(!undoing)App.toast('Someone else deleted the item you had selected','info',3500)}
  else if(lost!==App.sel.length&&App.sel.length===0)App.closePanel();
  else if(ch.meta||ch.lanes.size||App.sel.some(id=>ch.items.has(id)))softPanel();
  L.remoteDT=!undoing;
  O.sched.call(App,true,true);
  if(ch.people)showPeople();
  return true;
}
let rs;const rememberSoon=()=>{clearTimeout(rs);rs=setTimeout(()=>rememberRoom({name:App.proj.name}),1000)};
function syncStacks(){const u=L.model.um;if(!u)return;App.undoStack=new Array(u.undoStack.length).fill(0);App.redoStack=new Array(u.redoStack.length).fill(0)}

/* Redraw the side panel without taking the cursor out of the box being typed in */
const isText=a=>a.tagName==='TEXTAREA'||(a.tagName==='INPUT'&&/^(text|search|url|)$/.test(a.getAttribute('type')||''));
const isPicker=a=>a.tagName==='SELECT'||(a.tagName==='INPUT'&&/^(date|number|range|color)$/.test(a.type));
function softPanel(){
  const a=document.activeElement,box=App.$.panel_body;
  if(!a||!box.contains(a)){App.refreshPanel();return}
  if(isPicker(a)){L.panelStale=true;return}
  const sel=a.id?'#'+CSS.escape(a.id):a.dataset.li!=null?'.'+a.classList[0]+'[data-li="'+(+a.dataset.li)+'"]':'';
  const s=isText(a)?[a.selectionStart,a.selectionEnd,a.scrollTop]:null;
  App.refreshPanel();
  const b=sel&&box.querySelector(sel);if(!b)return;b.focus({preventScroll:true});
  if(s&&isText(b)){try{b.setSelectionRange(Math.min(s[0],b.value.length),Math.min(s[1],b.value.length));b.scrollTop=s[2]}catch(e){}}
}

/* ── App methods that behave differently in a live timeline ──────────── */
function soloTab(){window.open(location.origin+location.pathname,'_blank','noopener');App.toast('Your own timelines open in a separate tab, so this shared one stays as it is','info',4500)}
function hookApp(){
  if(L.hooked)return;L.hooked=true;
  for(const k of['sched','snap','undo','redo','autoSave','markDirty','markClean','saveFile','openFile','newProjAct','_openFromMRU','_openInNewTab','_tryReconnect','_updateFileIndicator','renderTL','renderDT','showSwM','saveSwM','showSettings','applySettings','togglePresMode','_packProj','autoRange','shareProject','_docTitle'])O[k]=App[k];
  App._shareMode=true;App._fileHandle=null;App._storedHandle=null;App._fileLastModified=0;App._unsaved=false;
  App.$.unsaved_dot.classList.add('hidden');
  App.sched=function(tl,dt){O.sched.call(App,tl,dt);pushSoon();if(L.selKey!==App.sel.join())here()};
  App.autoSave=()=>{pushSoon();saveView()};
  App.markDirty=App.markClean=()=>{App._unsaved=false;App._docTitle(false)};
  App.snap=()=>{if(!L.started)return;pushNow('me');L.model.um.stopCapturing();App.undoStack=[...App.undoStack,0];App.redoStack=[]};
  const step=(can,go,msg)=>()=>{
    if(!L.started)return;pushNow('me');const u=L.model.um;if(!u[can]())return;
    u.stopCapturing();u[go]();u.stopCapturing();takeIn(true);syncStacks();App.refreshPanel();App.toast(msg);
  };
  App.undo=step('canUndo','undo','Undone');App.redo=step('canRedo','redo','Redone');
  App.saveFile=saveCopy;
  App.openFile=App.newProjAct=App._openFromMRU=App._openInNewTab=soloTab;
  App._tryReconnect=async()=>{linkDialog();return true};
  App._updateFileIndicator=status;
  App._packProj=src=>{const p=O._packProj.call(App,src);if(!src){p.name=(p.name||'Timeline')+' (copy, '+U.fmt(U.iso(new Date()),'MMM D')+')'}return p};
  App.renderTL=()=>{O.renderTL.call(App);L.tl=null;decorate();drawCursors(true)};
  App.renderDT=renderDT;
  App.showSwM=sl=>{O.showSwM.call(App,sl);L.swBase=sl?U.deep(sl):null};
  App.saveSwM=()=>{
    const sl=App._esl,base=L.swBase;
    if(sl&&!App.gs(sl.id)){$('sw-modal').classList.add('hidden');App.toast('Someone else deleted this swimlane','error',4000);return}
    if(!sl||!base){O.saveSwM.call(App);return}
    pushNow('me');const now=U.deep(sl);O.saveSwM.call(App);
    const mine=U.deep(sl);for(const s of mine.subSwimlanes||[]){const b=(base.subSwimlanes||[]).find(x=>x.id===s.id);if(b){for(const k of['heightC','ownerId'])if(s[k]===undefined&&b[k]!==undefined)s[k]=b[k]}}
    const m=mergeDialog(base,mine,now);for(const k of Object.keys(sl))if(!(k in m))delete sl[k];Object.assign(sl,m);
  };
  const META=()=>{const o={};for(const k in App.proj)if(!PERSONAL.includes(k)&&!['swimlanes','items','views','people'].includes(k)&&k[0]!=='_')o[k]=App.proj[k];return U.deep(o)};
  App.showSettings=()=>{L.setBase=META();O.showSettings.call(App)};
  App.applySettings=()=>{
    const base=L.setBase,now=META();O.applySettings.call(App);if(!base)return;
    if(now.theme!==base.theme&&App._settingsOrigTheme==null)now.theme=base.theme;
    const mine=META();for(const k in mine){const v=mergeDialog(base[k],mine[k],now[k]);if(v!==undefined)App.proj[k]=v}
    App.applyTheme();App.sched();
  };
  App.togglePresMode=()=>{O.togglePresMode.call(App);document.body.classList.toggle('lv-present',App._presMode);here(true);drawCursors(true)};
  App._presCleanup=(f=>function(){f.call(App);document.body.classList.remove('lv-present')})(App._presCleanup);
  const cb=$('btn-share-banner-dismiss');if(cb)cb.click();
  const sv=$('btn-save'),sa=$('btn-save-as'),nw=$('btn-new'),op=$('btn-open-recent'),lv=$('btn-share-live');
  const label=(n,t)=>{if(n){const s=n.querySelector('span');n.textContent='';if(s)n.append(s);n.append(' '+t)}};
  label(sv,'Save a copy to this computer');if(sa)sa.style.display='none';
  label(nw,'New (in a new tab)');label(op,'Open (in a new tab)');if(op)op.onclick=null;
  label(lv,'Edit together: link and people…');
  App._toggleMRU=soloTab;
  document.addEventListener('mousedown',e=>{if(e.target.closest('#tl-container,#data-container'))L.down=true},true);
  const release=()=>{if(!L.down)return;L.down=false;setTimeout(()=>{if(L.pullWaits)pullNow()},0)};
  document.addEventListener('mouseup',release,true);
  document.addEventListener('mousemove',e=>{if(L.down&&e.buttons===0)release();onMove(e)},true);
  document.addEventListener('focusout',()=>setTimeout(freshen,180));
  document.addEventListener('mouseleave',()=>{L.cur=null;here()});
  App.$.tl_body_scroll.addEventListener('scroll',()=>drawCursors(true));
  App.$.data_table_wrap&&App.$.data_table_wrap.addEventListener('scroll',()=>drawCursors(true),true);
  addEventListener('resize',()=>drawCursors(true));
  addEventListener('beforeunload',e=>{if(L.conn&&L.conn.pending){e.preventDefault();e.returnValue=''}});
  addEventListener('pagehide',()=>{pushNow('me');L.conn&&L.conn.flush()});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){pushNow('me');L.conn&&L.conn.flush();L.cur=null}here(true)});
  status();
}
function freshen(){
  const a=document.activeElement;
  if(L.panelStale&&!(a&&App.$.panel_body.contains(a)&&isPicker(a))){L.panelStale=false;softPanel()}
  if(L.dtStale&&!(a&&App.$.dt_body.contains(a)&&isPicker(a))){L.dtStale=false;L.remoteDT=true;O.sched.call(App,false,true)}
}
/* The table is rebuilt on every draw; when that is because of someone else, keep this person's place in it */
function renderDT(){
  const remote=L.remoteDT;L.remoteDT=false;const a=document.activeElement,tb=App.$.dt_body;
  let back=null;
  if(remote&&a&&tb.contains(a)){
    if(isPicker(a)){L.dtStale=true;return}
    if(a.dataset.id&&isText(a))back={q:'[data-id="'+CSS.escape(a.dataset.id)+'"][data-f="'+a.dataset.f+'"]',s:a.selectionStart,e:a.selectionEnd};
  }
  L.mute=true;O.renderDT.call(App);L.mute=false;
  if(back){const b=tb.querySelector(back.q);if(b){b.focus({preventScroll:true});try{b.setSelectionRange(back.s,back.e)}catch(e){}}}
  decorateDT();drawCursors(true);
}
let vt;function saveView(){clearTimeout(vt);vt=setTimeout(()=>{if(!L.started)return;const all=ls.get('tls3_live_view',{});all[L.room]={t:Date.now(),v:personalView()};const keep=Object.entries(all).sort((a,b)=>b[1].t-a[1].t).slice(0,15);ls.set('tls3_live_view',Object.fromEntries(keep))},600)}

async function saveCopy(){
  if(!L.started)return;pushNow('me');
  const data=JSON.stringify(App.proj,(k,v)=>k[0]==='_'?undefined:v,2),name=(App.proj.name||'timeline').replace(/[\\/:*?"<>|]/g,'-')+' (copy '+U.iso(new Date())+').tlproj';
  if(window.showSaveFilePicker){
    try{const h=await showSaveFilePicker({suggestedName:name,types:[{description:'Timeline Project',accept:{'application/json':['.tlproj','.json']}}]});const w=await h.createWritable();await w.write(data);await w.close();App.toast('Copy saved. The shared timeline stays live.','success',3500);return}
    catch(e){if(e.name==='AbortError')return}
  }
  const a=el('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);App.toast('Copy downloaded. The shared timeline stays live.','success',3500);
}

/* ── Connection status ───────────────────────────────────────────────── */
function onState(s){
  if(s==='offline'&&L.started&&!L.warned){L.warned=true;App.toast('Connection lost. You can keep working: your changes are kept here and sent when you\'re back online.','info',6000)}
  if(s==='live')L.warned=false;
  if(s==='offline'&&!L.started&&L.conn.tries>=3)card('Can\'t reach the shared timeline yet','Still trying. If this goes on, check your connection, or whether your network blocks this address.',true);
  status();
}
function status(){
  const e=App.$.file_subtitle;if(!e)return;
  const c=L.conn,s=!c?'':c.state==='closed'?'ended':c.state==='live'?(c.pending?'saving':'live'):L.started?'offline':'opening';
  const t={live:'Live · all changes saved',saving:'Live · saving…',offline:'Offline · will sync when back',opening:'Opening…',ended:'No longer live'}[s]||'';
  const cls='file-subtitle'+(s==='live'||s==='saving'?' fi-linked':s==='offline'||s==='ended'?' fi-dirty':'');
  if(e.textContent!==t){[...e.childNodes].forEach(n=>{if(n.nodeType===3)n.remove()});e.append(t)}
  if(e.className!==cls)e.className=cls;
  if(App.$.project_name_display)App.$.project_name_display.dataset.tooltip='Shared timeline. Double-click to rename it for everyone';
  const b=$('lv-share');if(b)b.dataset.s=s;
}
function onBroken(why){
  const T={badlink:['This link doesn\'t open the timeline','The timeline exists, but the key at the end of the link is wrong. Ask the sender to copy the link again.'],
    missing:['This shared timeline isn\'t there','It may have been ended by the person who shared it, or removed because nobody opened it for 90 days. If someone has a saved copy, they can share it again.'],
    ended:['Sharing has ended','The person who shared this timeline ended it.'],
    unreadable:['This timeline can\'t be read','What is stored doesn\'t match this link. Ask the sender for the link again.'],
    toobig:['This timeline has reached its size limit','Recent changes on this computer are not being shared any more. Save a copy, then start a new shared timeline from it.']};
  const t=T[why]||T.unreadable;
  if(why==='missing'||why==='ended')ls.set('tls3_live_rooms',rooms().filter(r=>r.room!==L.room));
  if(L.started){
    L.peers.clear();showPeople();drawCursors(true);decorate();
    let b=$('lv-bar');if(b)b.remove();b=el('div','lv-bar');b.id='lv-bar';
    b.append(el('b','',t[0]+'. '),el('span','',why==='ended'?'What you see is still here until you close this tab.':t[1]),btn('btn btn-primary','Save a copy',saveCopy),btn('btn btn-secondary','My own timelines',goSolo));
    $('main-content').before(b);status();
  }else card(t[0],t[1]);
}
const goSolo=()=>{history.replaceState(null,'',location.pathname);location.reload()};
function card(title,text,busy){
  let c=$('lv-card');if(c)c.remove();if(!title)return;
  c=el('div','lv-card');c.id='lv-card';c.setAttribute('role','status');
  c.append(el('div','lv-card-t',title));if(text)c.append(el('p','',text));
  if(busy)c.append(el('div','lv-spin'));
  if(!busy)c.append(btn('btn btn-primary','Go to my own timelines',goSolo));
  $('main-content').append(c);
}

/* ── Who is here ─────────────────────────────────────────────────────── */
function here(now){
  if(!L.started)return;L.selKey=App.sel.join();
  const wait=now?0:Math.max(0,70-(Date.now()-(L.sentAt||0)));
  if(L.ht){if(!now)return;clearTimeout(L.ht)}
  L.ht=setTimeout(()=>{L.ht=null;L.sentAt=Date.now();if(!L.conn.peers||!L.conn.peers.size)return;
    L.conn.sendPresence({u:myId(),n:L.me.name,c:L.me.color,cur:document.visibilityState==='visible'&&!App._presMode?L.cur||null:null,sel:App.sel.slice(0,12)})},wait);
}
function onPresence(conn,o){
  const u=clean.ID(o.u);if(!u)return;
  if(!L.peers.has(conn)&&L.peers.size>60)return;
  const cur=o.cur&&typeof o.cur==='object'?o.cur:null,num=v=>typeof v==='number'&&isFinite(v)?v:0;
  const old=L.peers.get(conn);
  const p={u,n:clean.TEXT(40)(o.n)||'Someone',c:clean.HEX(o.c)||'#64748b',at:Date.now(),
    cur:cur?{v:cur.v==='d'?'d':'t',d:num(cur.d),l:clean.ID(cur.l),s:clean.ID(cur.s),y:Math.max(-5,Math.min(50,num(cur.y))),i:clean.ID(cur.i),x:num(cur.x)}:null,
    sel:Array.isArray(o.sel)?o.sel.slice(0,12).map(clean.ID).filter(Boolean):[]};
  L.peers.set(conn,p);
  if(!old||old.n!==p.n||old.c!==p.c||old.u!==p.u){
    /* Two newcomers can draw the same name or color at once: the later ID moves */
    if(!L.me.set&&p.u!==myId()&&(p.c===L.me.color||p.n===L.me.name)&&!(App.proj.people||{})[myId()]&&myId()>p.u&&dodge()){here(true);showChip()}
    showPeople();decorate();
  }else if(old.sel.join()!==p.sel.join()){decorate();decorateDT()}
  drawCursors();
}
const others=()=>{const m=new Map();for(const[c,p]of L.peers)if(p.u!==myId()){const o=m.get(p.u);if(!o||(p.at>o.at))m.set(p.u,{...p,conn:c})}return[...m.values()]};
function buildBar(){
  if($('lv-top'))return;
  const t=el('div','lv-top');t.id='lv-top';
  const who=el('div','lv-who');who.id='lv-who';
  const chip=btn('lv-chip','',e=>{e.stopPropagation();namePop(chip)});chip.id='lv-chip';
  const s=btn('lv-share','',e=>{e.stopPropagation();linkDialog()});s.id='lv-share';s.append(el('i'),'Share');s.dataset.tooltip='Link and people for this shared timeline';
  t.append(who,chip,s,el('div','toolbar-separator'));
  const r=document.querySelector('.toolbar-right');r.insertBefore(t,r.firstChild);
  const v=$('view-dropdown');
  if(v&&!$('lv-view')){
    const d=el('div','dd-section');d.id='lv-view';d.append(el('div','dd-section-label','Edit together'));
    for(const[k,l]of[['owners','Owner badges'],['cursors','Other people\'s cursors']]){const row=el('label','lv-row'),c=el('input');c.type='checkbox';c.checked=L.prefs[k];c.onchange=()=>{L.prefs[k]=c.checked;ls.set('tls3_live_prefs',L.prefs);decorate();drawCursors(true)};row.append(c,l);d.append(row)}
    v.insertBefore(d,v.firstChild);
  }
  showChip();showPeople();status();
}
function showChip(){
  const c=$('lv-chip');if(!c)return;c.textContent='';
  const d=el('i');d.style.background=L.me.color;c.append(d,el('span','',L.me.name));
  if(!L.me.set&&!L.me.seen){c.append(el('em','','edit your name'));c.classList.add('lv-pulse')}else c.classList.remove('lv-pulse');
  c.dataset.tooltip=L.me.set?'Your name and color, as others see them':'Others see you as '+U.esc(L.me.name)+'. Click to use your own name';
}
function showPeople(){
  const w=$('lv-who');if(!w)return;w.textContent='';const l=others();
  for(const p of l.slice(0,4)){const a=btn('lv-av',initials(p.n),()=>goTo(p));a.style.background=p.c;a.dataset.tooltip=U.esc(p.n)+' is here. Click to go to their cursor';w.append(a)}
  if(l.length>4){const m=btn('lv-av lv-more','+'+(l.length-4),()=>linkDialog());w.append(m)}
}
function goTo(p){
  const q=[...L.peers.values()].find(x=>x.u===p.u),at=q&&q.cur?spot(q.cur):null;
  if(!at){const it=q&&q.sel[0]&&App.gi(q.sel[0]);if(it){App._scrollItemClear(it);return}App.toast(p.n+' isn\'t pointing at anything right now','info');return}
  if(q.cur.v==='t'){const b=App.$.tl_body_scroll,r=b.getBoundingClientRect();b.scrollTo({left:b.scrollLeft+at.x-r.left-r.width/3,top:b.scrollTop+at.y-r.top-r.height/2,behavior:'smooth'})}
  else{const r=App.$.dt_body.querySelector('tr[data-iid="'+CSS.escape(q.cur.i)+'"]');if(r)r.scrollIntoView({block:'center',behavior:'smooth'})}
}

/* ── Small pop-ups anchored to a button ──────────────────────────────── */
function pop(anchor,cls){
  closePop();const p=el('div','lv-pop '+(cls||''));document.body.append(p);L.pop=p;L.popFrom=anchor;
  p.place=()=>{const r=anchor.getBoundingClientRect(),w=p.offsetWidth,h=p.offsetHeight;let x=r.left,y=r.bottom+6;if(y+h>innerHeight-8)y=Math.max(8,r.top-h-6);p.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';p.style.top=y+'px'};
  p.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){closePop();anchor.focus&&anchor.focus()}});
  return p;
}
function closePop(){if(L.pop){App.hideTT();const p=L.pop;L.pop=null;p.onclose&&p.onclose();p.remove()}}
document.addEventListener('pointerdown',e=>{if(L.pop&&!L.pop.contains(e.target)&&!(L.popFrom&&L.popFrom.contains&&L.popFrom.contains(e.target)))closePop()},true);

function namePop(anchor){
  if(L.pop&&L.pop.kind==='name'){closePop();return}
  L.me.seen=true;saveMe();showChip();
  const p=pop(anchor,'lv-name');p.kind='name';
  const f=el('input','form-input');f.maxLength=40;f.value=L.me.set?L.me.name:'';f.placeholder=L.me.name;f.setAttribute('aria-label','Your name');
  const save=()=>{const n=f.value.trim().replace(/\s+/g,' ').slice(0,40);if(!n||n===L.me.name)return;L.me.name=n;L.me.set=true;meChanged()};
  f.onkeydown=e=>{if(e.key==='Enter'){save();closePop()}};p.onclose=save;
  p.append(el('div','lv-h','Your name'),f,el('div','lv-note','Shown next to your cursor and on lanes you own. Saved in this browser, no account.'));
  const sw=el('div','lv-sw');
  for(const[n,c]of COLORS_L){const b=btn('lv-c'+(c===L.me.color?' on':''),'',()=>{L.me.color=c;for(const x of sw.children)x.classList.toggle('on',x===b);meChanged()});b.style.background=c;b.title=n;b.setAttribute('aria-label',n);sw.append(b)}
  p.append(sw);
  const online=new Set(others().map(o=>o.u)),known=Object.entries(App.proj.people||{}).filter(([id])=>id!==myId()&&!online.has(id));
  if(known.length){
    p.append(el('div','lv-h lv-h2','Already on this timeline?'));const list=el('div','lv-list');
    for(const[id,x]of known.slice(0,40)){const b=btn('lv-item','',()=>{beSomeone(id,x);p.onclose=null;closePop()});b.append(badge(x),el('span','',x.name),el('em','','That\'s me'));list.append(b)}
    p.append(list);
  }
  p.place();f.focus();
}
function meChanged(){
  saveMe();if((App.proj.people||{})[myId()]){setPerson(myId(),{name:L.me.name,color:L.me.color});pushSoon()}
  showChip();here(true);O.sched.call(App,true,false);
}
/* Take over a name that was prepared for me, or that I used on another computer */
function beSomeone(id,x){
  const was=myId();L.as=id;rememberRoom({as:id});
  L.me.name=x.name;L.me.color=x.color;L.me.set=true;
  App.snap();
  for(const l of App.proj.swimlanes){if(l.ownerId===was)l.ownerId=id;for(const s of l.subSwimlanes||[])if(s.ownerId===was)s.ownerId=id}
  if(App.proj.people)delete App.proj.people[was];
  setPerson(id,{name:x.name,color:x.color});meChanged();App.sched();App.toast('You\'re '+x.name+' on this timeline');
}

/* ── Lane owners ─────────────────────────────────────────────────────── */
const badge=(x,big)=>{const b=el('i','lv-b'+(big?' big':''),initials(x.name));b.style.background=x.color;return b};
/* One owner for the lane; a sub-lane shows its own only where it differs */
function ownersShown(l){
  const subs=l.subSwimlanes||[],eff=subs.map(s=>s.ownerId||l.ownerId||'');
  if(subs.length&&eff[0]&&eff.every(x=>x===eff[0]))return{main:eff[0],subs:subs.map(()=>'')};
  return{main:l.ownerId||'',subs:subs.map((s,i)=>s.ownerId&&s.ownerId!==l.ownerId?s.ownerId:'')};
}
function setOwner(l,s,id){
  App.snap();const p=id&&person(id);
  if(id&&p)setPerson(id,{name:p.name,color:p.color,...(p.ph?{ph:true}:{})});
  const put=(o,v)=>{if(v)o.ownerId=v;else delete o.ownerId},subs=l.subSwimlanes||[];
  if(!s)put(l,id);else put(s,id&&id!==l.ownerId?id:'');
  /* all sub-lanes under one person: that is simply the lane's owner */
  if(s&&subs.length){const e=subs.map(x=>x.ownerId||l.ownerId||'');if(e[0]&&e.every(x=>x===e[0]))put(l,e[0])}
  for(const x of subs)if(x.ownerId&&x.ownerId===l.ownerId)delete x.ownerId;
  App.sched();
}
function ownerPop(anchor,l,s){
  const p=pop(anchor,'lv-own-pop'),cur=s?s.ownerId||'':l.ownerId||'';
  App.hideTT();
  const title=el('div','lv-h','Owner of ');title.append(el('b','',(s||l).name||'this lane'));p.append(title);
  const list=el('div','lv-list');p.append(list);
  const add=(id,x,note)=>{const b=btn('lv-item'+(id===cur?' on':''),'',()=>{setOwner(l,s,id);closePop()});b.append(id?badge(x):el('i','lv-b none',''),el('span','',x.name));if(note)b.append(el('em','',note));list.append(b)};
  add(myId(),L.me,'you');
  const seen=new Set([myId()]);
  for(const o of others()){seen.add(o.u);add(o.u,{name:o.n,color:o.c},'here now')}
  for(const[id,x]of Object.entries(App.proj.people||{}))if(!seen.has(id)&&x.name)add(id,x,x.ph?'hasn\'t joined yet':'');
  if(s){const lo=l.ownerId&&person(l.ownerId);add('',{name:lo?'Same as the lane ('+lo.name+')':'No separate owner'})}else add('',{name:'No owner'});
  const f=el('input','form-input');f.maxLength=40;f.placeholder='Someone else: type a name, press Enter';
  f.onkeydown=e=>{if(e.key!=='Enter')return;const n=f.value.trim().replace(/\s+/g,' ');if(!n)return;
    const hit=Object.entries(App.proj.people||{}).find(([,x])=>x.name.toLowerCase()===n.toLowerCase());let id=hit&&hit[0];
    if(!id){id='p_'+LiveCrypto.token(9);const used=new Set(Object.values(App.proj.people||{}).map(x=>x.color).concat(L.me.color,others().map(o=>o.c)));const free=COLORS_L.filter(c=>!used.has(c[1]));setPerson(id,{name:n.slice(0,40),color:pick(free.length?free:COLORS_L)[1],ph:true})}
    setOwner(l,s,id);closePop()};
  p.append(f,el('div','lv-note','A label only: anyone with the link can still edit this lane.'));
  p.place();
}

/* ── Drawn on top of the timeline after every render ─────────────────── */
function decorate(){
  if(!L.started)return;
  const box=App.$.tl_sl_labels,showO=L.prefs.owners;
  box.querySelectorAll('.lv-ob').forEach(n=>n.remove());
  if(showO)for(const l of App.proj.swimlanes){
    const lab=box.querySelector('.sl-lbl[data-sl-id="'+CSS.escape(l.id)+'"]');if(!lab||lab.classList.contains('sl-hidden-indicator'))continue;
    const o=ownersShown(l),subs=lab.querySelector('.sl-lbl-subs');
    const put=(host,id,s,cls)=>{
      const x=id?person(id):null,b=btn('lv-ob '+cls+(x?'':' lv-add'),x?initials(x.name):'+',e=>{e.stopPropagation();ownerPop(b,l,s)});
      if(x)b.style.background=x.color;b.dataset.tooltip=x?'Owner: '+U.esc(x.name)+(x.me?' (you)':''):s?'Give this sub-lane its own owner':'Set an owner for this lane';b.setAttribute('aria-label',x?'Owner: '+x.name:'Set owner');
      for(const t of['mousedown','dblclick','contextmenu'])b.addEventListener(t,e=>e.stopPropagation());
      host.append(b);
    };
    put(subs?lab.querySelector('.sl-lbl-main'):lab,o.main,null,subs?'lv-om':'lv-ol');
    if(subs)(l.subSwimlanes||[]).forEach((s,i)=>{const h=subs.querySelector('.sl-sub-lbl[data-ss-id="'+CSS.escape(s.id)+'"]');if(h)put(h,o.subs[i],s,'lv-os')});
  }
  App.$.tl_body.querySelectorAll('.lv-sel').forEach(n=>n.remove());
  if(L.prefs.cursors&&!App._presMode)for(const p of others())p.sel.forEach((id,i)=>{
    const it=App.$.tl_body.querySelector('.tl-item[data-iid="'+CSS.escape(id)+'"]');if(!it)return;
    const s=el('div','lv-sel');s.style.borderColor=p.c;if(i===0){const t=el('span','',p.n);t.style.background=p.c;if(it.getBoundingClientRect().top-App.$.tl_body.getBoundingClientRect().top<18)t.className='under';s.append(t)}it.append(s);
  });
}
function decorateDT(){
  if(!L.started||App.view==='timeline')return;const tb=App.$.dt_body;
  tb.querySelectorAll('.lv-dr').forEach(r=>{r.classList.remove('lv-dr');r.style.removeProperty('--lv');r.removeAttribute('title')});
  if(L.prefs.cursors)for(const p of others())for(const id of p.sel){const r=tb.querySelector('tr[data-iid="'+CSS.escape(id)+'"]');if(r){r.classList.add('lv-dr');r.style.setProperty('--lv',p.c);r.title=p.n+' has this selected'}}
  if(L.prefs.owners)for(const h of tb.querySelectorAll('.dt-sw-hdr')){const l=App.gs(h.dataset.slId),x=l&&person(ownersShown(l).main);if(x){const b=badge(x);b.title='Owner: '+x.name;h.firstElementChild.append(b)}}
}

/* Cursors are sent as "this date, this lane, this far down it", so they land in the right
   place for someone with another zoom, scale or set of collapsed lanes. */
const metrics=()=>L.tl||(L.tl=App.met());
const dayNo=iso=>Date.UTC(+iso.slice(0,4),+iso.slice(5,7)-1,+iso.slice(8,10))/864e5;
function xToDay(x){const t=metrics(),i=Math.max(0,Math.min(t.cols.length-1,Math.floor(x/t.cw))),c=t.cols[i];if(!c)return 0;return dayNo(c.start)+(x/t.cw-i)*(dayNo(c.end)-dayNo(c.start)+1)}
function dayToX(d){const t=metrics(),n=t.cols.length;if(!n)return 0;let i=0;while(i<n-1&&dayNo(t.cols[i+1].start)<=d)i++;const c=t.cols[i];return(i+(d-dayNo(c.start))/(dayNo(c.end)-dayNo(c.start)+1))*t.cw}
function onMove(e){
  if(!L.started)return;let c=null;const t=e.target;
  if(t.closest&&!App._presMode){
    if(t.closest('#tl-body-scroll,#tl-sl-labels')){
      const x=e.clientX-App.$.tl_body.getBoundingClientRect().left-(App._fitLeftPad||0);
      c={v:'t',d:+xToDay(x).toFixed(3)};
      for(const lab of App.$.tl_sl_labels.children){const r=lab.getBoundingClientRect();if(e.clientY<r.top||e.clientY>=r.bottom||!lab.dataset.slId)continue;c.l=lab.dataset.slId;c.y=(e.clientY-r.top)/r.height;for(const s of lab.querySelectorAll('.sl-sub-lbl')){const q=s.getBoundingClientRect();if(e.clientY>=q.top&&e.clientY<q.bottom){c.s=s.dataset.ssId;c.y=(e.clientY-q.top)/q.height}}break}
      if(!c.l){const last=App.$.tl_sl_labels.lastElementChild;c.y=last?(e.clientY-last.getBoundingClientRect().bottom)/100:0}
      c.y=+c.y.toFixed(3);
    }else{const r=t.closest('#dt-body tr[data-iid]');if(r){const q=r.getBoundingClientRect();c={v:'d',i:r.dataset.iid,x:Math.round(e.clientX-q.left),y:+((e.clientY-q.top)/q.height).toFixed(2)}}}
  }
  if(!c&&!L.cur)return;L.cur=c;here();
}
function spot(c){
  if(c.v==='d'){if(App.view==='timeline')return null;const r=App.$.dt_body.querySelector('tr[data-iid="'+CSS.escape(c.i||'-')+'"]');if(!r)return null;const q=r.getBoundingClientRect();return{x:q.left+c.x,y:q.top+c.y*q.height,box:App.$.data_table_wrap}}
  if(App.view==='data')return null;
  const x=App.$.tl_body.getBoundingClientRect().left+(App._fitLeftPad||0)+dayToX(c.d);let y;
  if(c.l){
    const lab=App.$.tl_sl_labels.querySelector('.sl-lbl[data-sl-id="'+CSS.escape(c.l)+'"]');if(!lab)return null;
    const s=c.s&&lab.querySelector('.sl-sub-lbl[data-ss-id="'+CSS.escape(c.s)+'"]'),r=(s||lab).getBoundingClientRect();y=r.top+(c.s&&!s?.5:c.y)*r.height;
  }else{const last=App.$.tl_sl_labels.lastElementChild;if(!last)return null;y=last.getBoundingClientRect().bottom+c.y*100}
  return{x,y,box:App.$.tl_body_scroll};
}
function drawCursors(jump){
  if(!L.started)return;
  if(L.dc){L.dcJump=L.dcJump||jump;return}L.dcJump=jump;
  L.dc=requestAnimationFrame(()=>{
    L.dc=null;let lay=$('lv-cursors');if(!lay){lay=el('div');lay.id='lv-cursors';document.body.append(lay)}
    const seen=new Set(),pp=App.$.props_panel.getBoundingClientRect(),edge=App.panelCollapsed||!pp.width?innerWidth:pp.left-4;   // not over the side panel
    if(L.prefs.cursors&&!App._presMode)for(const[conn,p]of L.peers){
      if(!p.cur||p.u===myId()&&!p.cur)continue;const s=spot(p.cur);if(!s||!s.box)continue;
      const b=s.box.getBoundingClientRect();if(s.x<b.left||s.y<b.top||s.x>Math.min(b.right-6,edge)||s.y>b.bottom-6)continue;
      let c=lay.querySelector('[data-c="'+conn+'"]');
      if(!c){c=el('div','lv-cur');c.dataset.c=conn;c.innerHTML='<svg width="16" height="20" viewBox="0 0 16 20"><path d="M1 1l14 10.5-6.2.8L5.6 18z" fill="currentColor" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';c.append(el('span'));lay.append(c);c.classList.add('lv-now')}
      else c.classList.toggle('lv-now',!!L.dcJump);
      const n=c.lastChild;if(n.textContent!==p.n)n.textContent=p.n;c.style.color=p.c;n.style.background=p.c;
      c.classList.toggle('lv-idle',Date.now()-p.at>12000);
      c.style.transform='translate('+Math.round(s.x)+'px,'+Math.round(s.y)+'px)';seen.add(String(conn));
    }
    for(const c of[...lay.children])if(!seen.has(c.dataset.c))c.remove();
    clearTimeout(L.idle);L.idle=setTimeout(()=>drawCursors(true),13000);
  });
}

/* ── Dialogs ─────────────────────────────────────────────────────────── */
function dialog(title){
  closeDialog();const m=el('div','modal');m.id='lv-modal';const ov=el('div','modal-overlay'),c=el('div','modal-content');c.style.width='480px';c.setAttribute('role','dialog');c.setAttribute('aria-label',title);
  const h=el('div','modal-header');h.append(el('h2','',title));const x=btn('modal-close','×',closeDialog);x.setAttribute('aria-label','Close');h.append(x);
  const b=el('div','modal-body lv-dlg'),f=el('div','modal-footer');c.append(h,b,f);m.append(ov,c);document.body.append(m);ov.onclick=()=>{if(!m.busy)closeDialog()};
  m.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'&&!m.busy)closeDialog()});
  return{m,b,f};
}
const closeDialog=()=>{const m=$('lv-modal');if(m)m.remove();L.histCb=null};
const when=t=>{const d=new Date(t),n=new Date();const time=d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});return d.toDateString()===n.toDateString()?'Today, '+time:d.toLocaleDateString([],{month:'short',day:'numeric',...(d.getFullYear()!==n.getFullYear()?{year:'numeric'}:{})})+', '+time};

function share(){
  if(L.on){linkDialog();return}
  const{m,b,f}=dialog('Edit together');
  const p=el('p');p.append('This makes a shared, live copy of ',el('b','',App.proj.name||'this timeline'),'. Everyone with the link can edit it at the same time or whenever suits them, and all changes land in one place.');
  const u=el('ul');for(const t of['Your own version here stays as it is and is not connected to the shared one.','It is encrypted before it leaves this computer. The key is in the link, so the server can\'t read your timeline, but anyone you give the link to can open and change it.','It is removed after 90 days with nobody opening it. You can save a copy at any time.'])u.append(el('li','',t));
  b.append(p,u);
  const old=rooms();
  if(old.length){b.append(el('div','lv-h lv-h2','Shared timelines opened in this browser'));const list=el('div','lv-list');for(const r of old){const a=el('a','lv-item');a.href=linkOf(r.room,r.key);a.onclick=e=>{e.preventDefault();location.hash='#live='+r.room+','+r.key};a.append(el('span','',r.name||'Untitled'),el('em','',when(r.at)));list.append(a)}b.append(list)}
  const err=el('div','lv-err');b.append(err);
  const go=btn('btn btn-primary','Create shared timeline',async()=>{
    go.disabled=true;m.busy=true;go.textContent='Encrypting and sharing…';err.textContent='';
    try{await create();closeDialog();linkDialog(true)}
    catch(e){m.busy=false;go.disabled=false;go.textContent='Try again';L.on=false;
      err.textContent=e.status===413||e.tooBig?'This timeline is too large to share live. Send a copy or the .tlproj file instead.':e.status===429?'Too many new shared timelines from this network. Try again in a minute, or tomorrow if it keeps happening.':e.status===503?'Today\'s limit for new shared timelines has been reached. Existing ones still work. Please try again tomorrow.':'Couldn\'t reach the sharing service. Check your connection, or whether your network blocks it.'}
  });
  f.append(btn('btn btn-secondary','Cancel',closeDialog),go);go.focus();
}
async function create(){
  if(!App._shareMode){try{localStorage.setItem('tls3',JSON.stringify(App.proj));localStorage.setItem('tls3_saveTime',String(Date.now()))}catch(e){}}
  const copy=U.deep(App.proj);for(const k of Object.keys(copy))if(k[0]==='_')delete copy[k];copy.defaultFolder='';if(!copy.people)copy.people={};
  const room=LiveCrypto.token(16),key=LiveCrypto.token(32),admin=LiveCrypto.token(32);
  const model=new LiveModel(),view=(()=>{const keep=App.proj;App.proj=copy;try{return personalView()}finally{App.proj=keep}})();
  model.seed(copy,view);
  await begin(room,key,model);
  try{await L.conn.create(admin)}catch(e){L.conn.destroy();throw e}
  hookApp();
  App.proj=copy;App.sel=[];App.undoStack=[];App.redoStack=[];App.closePanel();
  history.replaceState(null,'',location.pathname+'#live='+room+','+key);App._liveLink=location.hash;
  L.conn.connect();rememberRoom({name:copy.name,admin,mine:true});buildBar();App.sched();
}
async function copyLink(b){
  const url=linkOf(L.room,L.key);
  try{await navigator.clipboard.writeText(url);b.textContent='Copied';setTimeout(()=>{b.textContent='Copy link'},1800)}
  catch(e){const i=$('lv-url');i&&i.select();App.toast('Press Ctrl+C to copy the link','info',4000)}
}
function linkDialog(fresh){
  if(!L.on)return;
  const{b,f}=dialog(fresh?'Your shared timeline is live':'Edit together');
  const row=el('div','lv-link'),i=el('input','form-input');i.id='lv-url';i.readOnly=true;i.value=linkOf(L.room,L.key);i.onfocus=()=>i.select();i.setAttribute('aria-label','Link for editing together');const cp=btn('btn btn-primary','Copy link',()=>copyLink(cp));row.append(i,cp);
  b.append(el('p','',fresh?'Send this link to the people who should edit with you. Keep it yourself too: without it nobody can open the timeline.':'Anyone with this link can open and edit this timeline. Share it only with people who should.'),row);
  const l=others();b.append(el('div','lv-h lv-h2',l.length?'Here now':'Nobody else is here right now'));
  if(l.length){const list=el('div','lv-list');for(const p of l){const r=el('div','lv-item');r.append(badge({name:p.n,color:p.c}),el('span','',p.n));list.append(r)}b.append(list)}
  const more=el('div','lv-more-row');
  more.append(btn('lv-text','Earlier versions',histDialog),btn('lv-text','Save a copy',()=>{closeDialog();saveCopy()}),btn('lv-text','Send a copy instead',()=>{closeDialog();App.shareProject()}));
  if(roomInfo().admin)more.append(btn('lv-text lv-danger','End sharing…',endDialog));
  b.append(more);f.append(btn('btn btn-secondary','Done',closeDialog));if(fresh)cp.focus();
}
function endDialog(){
  const{b,f}=dialog('End sharing?');
  b.append(el('p','','This deletes the shared timeline for everyone, and the link stops working. It can\'t be undone. Save a copy first if you want to keep it.'));
  const err=el('div','lv-err');b.append(err);
  const go=btn('btn btn-danger','End sharing for everyone',async()=>{go.disabled=true;try{const s=await LiveLink.end(RELAY,L.room,roomInfo().admin);if(s!==204&&s!==404)throw 0;closeDialog()}catch(e){go.disabled=false;err.textContent='That didn\'t go through. Try again.'}});
  f.append(btn('btn btn-secondary','Save a copy',saveCopy),btn('btn btn-secondary','Keep sharing',closeDialog),go);
}
function histDialog(){
  const{b,f}=dialog('Earlier versions');
  const list=el('div','lv-list');b.append(el('p','','Saved automatically about once an hour while people are editing. Restoring one replaces the timeline for everyone, and you can undo it.'),list);
  L.hist=null;L.histCb=()=>{
    list.textContent='';if(!L.hist.length)list.append(el('div','lv-note','None yet. The first one appears after about an hour of use.'));
    for(const v of L.hist){const r=el('div','lv-item');const go=btn('lv-text','Restore',()=>{go.textContent='Click again to restore';go.onclick=async()=>{go.disabled=true;try{await restore(+v.id);closeDialog();App.toast('Restored the version from '+when(v.at),'success',4000)}catch(e){go.disabled=false;go.textContent='Couldn\'t load it. Try again'}}});r.append(el('span','',when(+v.at)),go);list.append(r)}
  };
  list.append(el('div','lv-note',L.conn.live?'Loading…':'You\'re offline. Earlier versions need a connection.'));L.conn.askVersions();
  f.append(btn('btn btn-secondary','Close',closeDialog));
}
async function restore(id){
  const u=await L.conn.getVersion(id),m=new LiveModel();Y.applyUpdate(m.doc,u,'net');if(m.isEmpty())throw new Error('empty');
  const old=m.build(newProj());App.snap();const p=App.proj,open={};
  for(const l of p.swimlanes){open[l.id]=l.collapsed;for(const s of l.subSwimlanes||[])open[s.id]=s.collapsed}
  for(const l of old.swimlanes){if(open[l.id])l.collapsed=open[l.id];for(const s of l.subSwimlanes||[])if(open[s.id])s.collapsed=open[s.id]}
  for(const k in m.shadow.meta)p[k]=old[k];
  p.swimlanes.splice(0,p.swimlanes.length,...old.swimlanes);p.items.splice(0,p.items.length,...old.items);p.views=old.views;p.people={...(p.people||{}),...old.people};
  App.sel=[];App.closePanel();App.migrate();App.applyTheme();pushNow('me');App.sched();
}

window.TLSLive={open,share,_L:L,_test:{pushNow,pullNow,ownersShown,spot,initials}};
})();
