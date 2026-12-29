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
const C=window.TLSLiveCore,{LiveModel,LiveFeed,LiveCrypto,LiveLink,mergeDialog,describe,PERSONAL,Y,clean}=C;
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

/* L.view: opened with the view-only link. L.own: this browser holds the owner's secret (checked by the relay).
   L.look: looking at an earlier version. Peers are people who can edit; watch are people with the view-only link. */
const L={on:false,peers:new Map(),watch:new Map(),me:null,prefs:null,view:false,own:false,look:null};
const ro=()=>L.view||!!L.look;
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
const rooms=()=>ls.get('tls3_live_rooms',[]).filter(r=>r&&r.room&&(r.key||r.vkey));
/* An owner's entry is never pushed out by newer ones: it holds the only proof of who made the timeline */
function keepRooms(l){let n=0;ls.set('tls3_live_rooms',l.filter(r=>r.admin||++n<=30))}
/* Only while this tab's link works: a tab left open with a replaced link must not write its old key back */
function rememberRoom(x){if(L.conn&&L.conn.closed)return;const l=rooms(),old=l.find(r=>r.room===L.room)||{};keepRooms([{...old,room:L.room,[L.view?'vkey':'key']:L.key,at:Date.now(),...x},...l.filter(r=>r.room!==L.room)])}
/* all: the timeline is gone. Otherwise only this link stopped working, and a newer one may be stored next to it. */
const forgetRoom=all=>{const k=L.view?'vkey':'key';ls.set('tls3_live_rooms',rooms().filter(r=>r.room!==L.room||(!all&&(r[k]!==L.key||(delete r[k],r.key||r.vkey)))))};
const roomInfo=()=>rooms().find(r=>r.room===L.room)||{};
const base=()=>location.origin+location.pathname;
const editLink=()=>base()+'#live='+L.room+','+L.key;
const viewLink=()=>base()+'#view='+L.room+','+L.crypt.viewKey;
const ownerLink=()=>base()+'#own='+L.room+','+L.key+'.'+L.conn.who.admin;

/* ── Start ───────────────────────────────────────────────────────────── */
/* Second line of defense while other people's data is on the page: the browser itself
   refuses inline scripts, scripts from elsewhere, and connections to unknown servers. */
function lockDown(){
  if(L.locked)return;L.locked=true;
  const m=document.createElement('meta');m.httpEquiv='Content-Security-Policy';
  const ws=RELAY.replace(/^http/,'ws');
  m.content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' data: blob: "+RELAY+" "+ws+" https://timeline-studio-usage.adamjdrotar.workers.dev "+App._licenseHost()+"; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
  document.head.appendChild(m);
}
async function begin(room,key,model,how){
  lockDown();
  L.on=true;L.room=room;L.key=key;L.view=!!(how&&how.view);L.me=loadMe();L.prefs=Object.assign({owners:true,cursors:true},ls.get('tls3_live_prefs',{}));
  L.as=L.view?'':clean.ID(roomInfo().as)||'';
  L.crypt=await LiveCrypto.open(room,key,L.view);
  L.model=model||new LiveModel();L.model.readOnly=L.view;
  if(!L.view){L.feed=new LiveFeed(L.model,L.crypt,()=>({id:myId(),name:L.me.name}));L.model.onWrite=onWrite}
  const admin=L.view?'':(how&&how.admin)||roomInfo().admin||'';
  L.conn=new LiveLink(RELAY,L.crypt,L.model,{
    state:onState,changed:()=>pullSoon(),synced:onSynced,broken:onBroken,
    hello:onHello,
    join:c=>{L.conn.peers.add(c);clearTimeout(L.jt);L.jt=setTimeout(()=>here(true),Math.random()*250)},
    left:c=>{L.conn.peers.delete(c);L.peers.delete(c);L.watch.delete(c);showPeople();decorate();drawCursors()},
    presence:onPresence,
  },{view:L.view,admin});
}
function onHello(h){
  for(const m of[L.peers,L.watch])for(const c of[...m.keys()])if(!L.conn.peers.has(c))m.delete(c);
  const tried=L.conn.who.admin,kept=roomInfo().admin;L.own=!!tried&&h.own!==false;L.until=typeof h.until==='number'?h.until:0;
  if(tried&&!L.own){
    if(L.claim)App.toast('That owner link doesn\'t work'+(kept&&kept!==tried?', so nothing has changed: you still own this timeline.':'. You can still edit.'),'error',6000);
    if(kept&&kept!==tried){L.claim=false;L.conn.who.admin=kept;L.conn._drop();return}   // a wrong link must not cost the real owner anything
    L.conn.who.admin='';if(kept)rememberRoom({admin:undefined,mine:false});
  }
  if(L.own&&roomInfo().next&&!L.conn.moving){rememberRoom({next:undefined});App.toast('The links were not replaced. The ones you had still work.','info',6000)}
  if(L.own){rememberRoom({admin:L.conn.who.admin,mine:true});if(L.claim)App.toast('This browser now has your owner rights for this timeline','success',5000)}
  L.claim=false;L.viewOn=!!h.view;
  if(L.own&&!L.viewOn&&h.view===false)L.conn.allowView().then(ok=>{L.viewOn=ok}).catch(()=>{});
}
async function open(hash){
  const a=LiveCrypto.parse(hash);
  hookApp();
  if(!a||!a.ok){card('This link is incomplete','Part of it is missing, usually because it was cut off when it was copied. Ask the sender to copy it again with the Copy link button.');return}
  if(a.kind==='own'){
    /* the owner's secret must not stay in the address bar, where it could be copied and passed on */
    history.replaceState(null,'',location.pathname+'#live='+a.room+','+a.key);App._liveLink=location.hash;L.claim=true;
  }
  await begin(a.room,a.key,null,{view:a.kind==='view',admin:a.admin});
  buildBar();card('Opening the shared timeline…','',true);
  L.conn.connect();
}
function personalView(){
  const v={};for(const k of PERSONAL)if(!ro()||!/^lock/.test(k))v[k]=App.proj[k];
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
    if(L.view)settle();
    L.started=true;L.model.startUndo();
    settleIdentity();card(null);rememberRoom({name:App.proj.name,until:L.until});
    if(L.own&&!L.model.maps.meta.get('_by'))madeBy();
    O.sched.call(App);buildBar();
    if(L.conn.recovered)App.toast('Changes you made here while offline have been added','info',5000);
    L.poll=setInterval(()=>{if(document.visibilityState==='visible')pushNow('me')},1500);setInterval(status,30000);
    if(L.own&&ls.get('tls3_live_fresh','')===L.room)linkDialog('new');
    if(window.TLSLiveAI&&LiveLoader.aiOn())TLSLiveAI.start(L,{el,btn,dialog,closeDialog,myId,pushNow,softPanel,editLink,copyText,histDialog,ago,niceVal,dayToX,metrics,ro,ls,personFor});
  }else pullSoon();
  here(true);showPeople();
}
/* First visit: avoid a name or color someone here already has. Later: carry my latest name over. */
function settleIdentity(){
  const people=App.proj.people||{},mine=L.view?null:people[myId()];
  if(mine){if(!L.me.set&&!mine.ph&&mine.name){L.me.name=mine.name;L.me.color=mine.color;saveMe()}else if(mine.name!==L.me.name||mine.color!==L.me.color){setPerson(myId(),{name:L.me.name,color:L.me.color});pushSoon()}return}
  if(!L.me.set)dodge();
}
function dodge(){
  const taken=new Set(),names=new Set();const people=App.proj.people||{};
  for(const id in people)if(id!==myId()){taken.add(people[id].color);names.add(people[id].name)}
  for(const p of[...L.peers.values(),...L.watch.values()])if(p.u!==myId()){taken.add(p.c);names.add(p.n)}
  if(!taken.has(L.me.color)&&!names.has(L.me.name))return false;
  const free=COLORS_L.filter(c=>!taken.has(c[1]));const c=pick(free.length?free:COLORS_L);
  let n;for(let i=0;i<40;i++){n=c[0]+' '+pick(ANIMALS);if(!names.has(n))break}
  L.me.name=n;L.me.color=c[1];saveMe();return true;
}

/* Who made it, for the people who may need a new link from them */
const madeBy=()=>L.model.doc.transact(()=>L.model.maps.meta.set('_by',{u:myId(),n:L.me.name}),'stamp');
const maker=()=>{const v=L.model.maps.meta.get('_by');return v&&typeof v==='object'?clean.TEXT(40)(v.n):''};

/* ── Who changed what ────────────────────────────────────────────────── */
function stampLast(){const l=L.model.last(),now=Date.now();if(!l||l.u!==myId()||l.n!==L.me.name||now-l.t>15000)L.model.stamp({u:myId(),n:L.me.name,t:now});status()}
function onWrite(before,after,chg,origin){
  if(origin!=='me'||L.quiet||!['items','lanes','subs','meta','views'].some(c=>chg[c]))return;
  stampLast();L.feed.add(before,after,chg,App.sel[0]);
}

/* ── Looking without changing (view-only link, or an earlier version) ── */
const M=()=>L.look?L.look.model:L.model;
/* Remember what the timeline looks like untouched, to notice and take back a stray edit */
function settle(){const p=App.proj;p.locked=p.lockH=p.lockV=true;App.runSchedule();L.base=M().flatten(p)}
let denied=0;
function deny(){if(Date.now()-denied<2500)return;denied=Date.now();App.toast(L.look?'This is an earlier version. Go back to the live one to make changes.':'View only: you can look around, but not change this timeline','info',3000)}
/* The buttons and boxes that edit are switched off below. This catches anything they miss: it is put back at once. */
function putBack(){
  const was=App.proj,open={};for(const l of was.swimlanes){open[l.id]=l.collapsed;for(const s of l.subSwimlanes||[])open[s.id]=s.collapsed}
  const p=newProj();for(const k of PERSONAL)p[k]=was[k];M().build(p);
  for(const l of p.swimlanes){if(open[l.id])l.collapsed=open[l.id];for(const s of l.subSwimlanes||[])if(open[s.id])s.collapsed=open[s.id]}
  App.proj=p;App.migrate();App.sel=App.sel.filter(id=>App.gi(id));App.applyTheme();settle();App.refreshPanel();deny();
}
const EDITS=['addItem','deleteSel','dupSel','clearSelDeps','showCtx','ctxAct','dtCtxAct','showBulkLinks','doBulkLinks','linkDepFromSel','showSwM','delSwM','reorderSw','addSubSw','propagateFrom','toggleSchedulingMode','showScheduleTransition','applyScheduleTransition','pinAllAndStayManual','stageFP','activateFP','fpApply','autoArrange','autoFitHeights','showSettings','showSettingsShortcuts','showPaste','doPaste','toggleAdvImport','doAdvancedImport','overwriteView','updateView','deleteView','renameView','clearAllViews','captureCurrentView','showSaveViewPrompt','_showSlFmtPopover','_showHdrFmtPopover','_applySlFs','_applyHdrFs','showApplyModal','doApply','startDrag','startTR','nudge','_buildDtCtxMenu','_execDtCtxAction','createFromTemplate'];
const lockBoxes=box=>{if(ro()&&box)for(const e of box.querySelectorAll('input,select,textarea,button'))e.disabled=true};

/* ── Keeping App.proj and the shared document in step ────────────────── */
const settingsOpen=()=>{const m=$('settings-modal');return m&&!m.classList.contains('hidden')};
function pushNow(origin){
  if(!L.started||!L.model.proj||ro())return;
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
  if(!L.started||L.look)return;
  if(L.down){L.pullWaits=true;return}   // mid-drag: the page elements being dragged must stay put
  L.pullWaits=false;
  pushNow('me');takeIn(false);
}
/* Apply what is waiting in the document. undoing: it came from this person's own undo or redo. */
function takeIn(undoing){
  const p=App.proj,edited=App.editItem&&App.editItem.id,ch=L.model.pull();
  if(L.model.maps.meta.get('_last'))status();
  if(!ch.any)return false;
  App.migrate();
  if(p.autoRange&&ch.items.size&&p.items.some(i=>{const a=i.type==='task'?i.startDate:i.date,b=i.type==='task'?i.endDate:i.date;return a<p.timelineStart||b>p.timelineEnd}))O.autoRange.call(App);
  App.runSchedule();
  if(L.view)settle();else L.model.push('auto');
  syncStacks();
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
  for(const k of['sched','snap','undo','redo','autoSave','markDirty','markClean','saveFile','openFile','newProjAct','_openFromMRU','_openInNewTab','_tryReconnect','_updateFileIndicator','renderTL','renderDT','showSwM','saveSwM','showSettings','applySettings','togglePresMode','_packProj','autoRange','shareProject','_docTitle','showModal','renderPanel','renderBulkPanel','_startLockedDragDetect','_toggleMRU','_renderEmptyPanel',...EDITS])O[k]=App[k];
  for(const k of EDITS){const f=App[k];App[k]=function(...a){if(ro()){deny();return}return f.apply(App,a)}}
  App._shareMode=true;App._fileHandle=null;App._storedHandle=null;App._fileLastModified=0;App._unsaved=false;
  App.$.unsaved_dot.classList.add('hidden');
  App.sched=function(tl,dt){if(ro()&&L.base&&L.started&&M().drifted(L.base))putBack();O.sched.call(App,tl,dt);pushSoon();if(L.selKey!==App.sel.join())here()};
  App.autoSave=()=>{pushSoon();saveView()};
  App.markDirty=App.markClean=()=>{App._unsaved=false;App._docTitle(false)};
  App.snap=()=>{if(!L.started||ro())return;pushNow('me');L.model.um.stopCapturing();App.undoStack=[...App.undoStack,0];App.redoStack=[]};
  const step=(can,go,msg)=>()=>{
    if(ro()){deny();return}
    if(!L.started)return;pushNow('me');if(L.model.hasDirty())takeIn(false);const u=L.model.um;if(!u[can]())return;
    const was={};for(const c in L.model.shadow)was[c]={...L.model.shadow[c]};
    u.stopCapturing();u[go]();u.stopCapturing();takeIn(true);stampLast();L.feed.add(was,L.model.shadow,null,App.sel[0]);syncStacks();App.refreshPanel();App.toast(msg);
  };
  App.undo=step('canUndo','undo','Undone');App.redo=step('canRedo','redo','Redone');
  App.saveFile=saveCopy;
  App.openFile=App.newProjAct=soloTab;
  App._openFromMRU=id=>{const e=App._mruCache.find(x=>x.id===id);if(e&&e.handle)O._openInNewTab.call(App,id,false);else soloTab()};
  App._tryReconnect=async()=>{if(L.view)linkDialog();else histDialog();return true};
  App._docTitle=()=>{document.title=(App.proj&&App.proj.name||'Timeline')+' (live) — Timeline Studio'};
  App.showModal=function(id){if(ro()&&['pname-modal','sw-modal','settings-modal','paste-modal','bulk-links-modal','apply-modal','save-view-modal','manage-views-modal','sched-transition-modal'].includes(id)){deny();return}return O.showModal.apply(App,arguments)};
  for(const k of['renderPanel','renderBulkPanel'])App[k]=function(){O[k].apply(App,arguments);lockBoxes(App.$.panel_body)};
  App._renderEmptyPanel=()=>{O._renderEmptyPanel.call(App);if(ro())App.$.panel_body.querySelectorAll('div').forEach(d=>{if(/to edit its/.test(d.textContent)&&!d.children.length)d.textContent='Select an item to see its details'})};
  App._startLockedDragDetect=e=>{if(ro())return;O._startLockedDragDetect.call(App,e)};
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
  App.togglePresMode=()=>{O.togglePresMode.call(App);document.documentElement.classList.toggle('lv-present',App._presMode);here(true);drawCursors(true)};
  App._presCleanup=(f=>function(){f.call(App);document.documentElement.classList.remove('lv-present')})(App._presCleanup);
  const cb=$('btn-share-banner-dismiss');if(cb)cb.click();
  const label=(n,t)=>{if(n){const s=n.querySelector('span');n.textContent='';if(s)n.append(s);n.append(' '+t)}};
  label($('btn-save'),'Save a copy to this computer');const sa=$('btn-save-as');if(sa)sa.style.display='none';
  label($('btn-new'),'New (in a new tab)');label($('btn-share-live'),'Share this live timeline…');
  document.addEventListener('mousedown',e=>{if(e.target.closest('#tl-container,#data-container'))L.down=true},true);
  const release=()=>{if(!L.down)return;L.down=false;setTimeout(()=>{if(L.pullWaits)pullNow()},0)};
  document.addEventListener('mouseup',release,true);
  document.addEventListener('mousemove',e=>{if(L.down&&e.buttons===0)release();onMove(e)},true);
  document.addEventListener('focusout',()=>setTimeout(freshen,180));
  document.addEventListener('mouseleave',()=>{L.cur=null;here()});
  App.$.tl_body_scroll.addEventListener('scroll',()=>drawCursors(true));
  App.$.data_table_wrap&&App.$.data_table_wrap.addEventListener('scroll',()=>drawCursors(true),true);
  addEventListener('resize',()=>{drawCursors(true);if($('lv-who')&&L.cap!==roomFor())showPeople()});
  addEventListener('beforeunload',e=>{if(L.conn&&L.conn.pending){e.preventDefault();e.returnValue=''}});
  addEventListener('pagehide',()=>{pushNow('me');if(L.conn&&!L.view)L.conn.flush()});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){pushNow('me');if(L.conn&&!L.view){L.conn.flush();if(L.feed)L.feed.flush().then(()=>L.conn.flush())}L.cur=null}here(true)});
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
  O.renderDT.call(App);lockBoxes(tb);
  if(back){const b=tb.querySelector(back.q);if(b){b.focus({preventScroll:true});try{b.setSelectionRange(back.s,back.e)}catch(e){}}}
  decorateDT();drawCursors(true);
}
let vt;function saveView(){clearTimeout(vt);vt=setTimeout(()=>{if(!L.started||L.look)return;const all=ls.get('tls3_live_view',{});all[L.room]={t:Date.now(),v:personalView()};const keep=Object.entries(all).sort((a,b)=>b[1].t-a[1].t).slice(0,15);ls.set('tls3_live_view',Object.fromEntries(keep))},600)}

async function saveCopy(){
  if(!L.started)return;pushNow('me');
  const data=JSON.stringify(ro()?{...App.proj,locked:false,lockH:false,lockV:false}:App.proj,(k,v)=>k[0]==='_'?undefined:v,2),name=(App.proj.name||'timeline').replace(/[\\/:*?"<>|]/g,'-')+(L.look?' (version '+U.iso(new Date(L.look.at)):' (copy '+U.iso(new Date()))+').tlproj';
  if(window.showSaveFilePicker){
    try{const h=await showSaveFilePicker({suggestedName:name,types:[{description:'Timeline Project',accept:{'application/json':['.tlproj','.json']}}]});const w=await h.createWritable();await w.write(data);await w.close();App.toast('Copy saved. The shared timeline stays live.','success',3500);return}
    catch(e){if(e.name==='AbortError')return}
  }
  const a=el('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);App.toast('Copy downloaded. The shared timeline stays live.','success',3500);
}

/* ── Connection status ───────────────────────────────────────────────── */
/* Cloudflare's daily limits start again at 00:00 UTC */
const resetsAt=()=>{const d=new Date();d.setUTCHours(24,0,0,0);const t=d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});return(d.toDateString()===new Date().toDateString()?'today at ':'tomorrow at ')+t};
/* Why it can't connect, in words. '' while it is most likely this person's own connection. */
function pauseText(why){
  if(why==='limit')return['Live editing is paused','Today\'s free limit for live editing has been used up. It comes back by itself '+resetsAt()+'.'];
  if(why==='off')return['Live editing is switched off for now','It comes back by itself once it is switched on again.'];
  return null;
}
/* A bar that stays while live editing is away, so nobody thinks the others can see their changes */
function pauseBar(){
  const c=L.conn,done=c.state==='live'&&!c.pending;if(done){c.paused='';L.away=false}
  if(!L.started||c.state==='closed'||done||!(c.paused&&c.paused!=='trouble')&&c.tries<7&&!L.away){if(done||c.state==='closed'){const o=$('lv-pause');if(o)o.remove()}return}
  L.away=true;
  const t=pauseText(c.paused)||['Can\'t reach live editing right now','Still trying. It may be your connection, or live editing may be down for the day.'];
  const text=t[1]+(L.view?' Until then you see the last version that arrived here.':' You can keep working: your changes stay in this browser and are sent then. Others can\'t see them yet.');
  let b=$('lv-pause');if(b&&b.dataset.t===text)return;if(b)b.remove();
  b=el('div','lv-bar');b.id='lv-pause';b.dataset.t=text;b.setAttribute('role','status');b.append(el('b','',t[0]+'. '),el('span','',text),btn('btn btn-secondary','Save a copy',saveCopy));$('main-content').before(b);
}
function onState(s){
  const why=L.conn.paused&&L.conn.paused!=='trouble'?L.conn.paused:'';
  if(s==='offline'&&L.started&&!L.warned&&!why){L.warned=true;App.toast('Connection lost. You can keep working: your changes are kept here and sent when you\'re back online.','info',6000)}
  if(s==='live'&&!L.conn.pending)L.warned=false;
  pauseBar();
  if(s==='offline'&&!L.started&&why){const t=pauseText(why);card(t[0],t[1]+' This timeline is safe and opens here by itself then.',true);status();return}
  if(s==='offline'&&!L.started&&L.conn.lastCode===4008)card('This timeline is full right now',L.view?'As many people as it can take are looking at it. It opens by itself as soon as someone leaves.':'As many people as it can take are editing it. It opens by itself as soon as someone leaves.',true);
  else if(s==='offline'&&!L.started&&L.conn.tries>=3)card('Can\'t reach the shared timeline yet','Still trying. If this goes on, check your connection, or whether your network blocks this address. Live editing may also be down for the day.',true);
  status();
}
const ago=t=>{const m=(Date.now()-t)/6e4;return m<1?'just now':m<60?Math.floor(m)+' min ago':when(t)};
function status(){
  const e=App.$.file_subtitle;if(!e)return;
  const c=L.conn,s=!c?'':c.state==='closed'?'ended':c.state==='live'?(c.pending?'saving':'live'):L.started?'offline':'opening';
  const l=L.started&&L.model.last(),who=l?(l.u===myId()&&!L.view?'You':l.n||'Someone')+', '+ago(l.t):'';
  const t=L.look?'Version from '+when(L.look.at):{live:l?'Last change: '+who:'All changes saved',saving:'Saving…',offline:L.view?'Offline · may be out of date':'Offline · will sync when back',opening:'Opening…',ended:L.why==='replaced'?'This link was replaced':L.why==='toobig'?'No longer shared from here':'No longer live'}[s]||'';
  const cls='file-subtitle'+(s==='live'||s==='saving'?' fi-linked':s==='offline'||s==='ended'?' fi-dirty':'');
  if(e.textContent!==t){[...e.childNodes].forEach(n=>{if(n.nodeType===3)n.remove()});e.append(t)}
  if(e.className!==cls)e.className=cls;
  if(App.$.project_name_display)App.$.project_name_display.dataset.tooltip=L.look?'An earlier version of this live timeline':(ro()?'Live timeline, view only':'Live timeline. Double-click to rename it for everyone')+(l?'<br>Last change by '+U.esc(who):'');
  /* The label is for what is out of the ordinary. That it is live shows on the Share button and in the bar's color. */
  const b=$('lv-pill');if(b){b.dataset.s=s;const x=L.look?'EARLIER VERSION':s==='ended'?(L.why==='replaced'?'OLD LINK':L.why==='toobig'?'STOPPED':'ENDED'):s==='offline'?'OFFLINE':L.view?'VIEW ONLY':'';b.lastChild.textContent=x;b.classList.toggle('hidden',!x)}
  L.sState=s;shareButton();
  const h=document.documentElement.classList;h.toggle('lv-on',L.on&&s!=='ended');h.toggle('lv-ro',ro());h.toggle('lv-look',!!L.look);
}
function onBroken(why){
  const T={badlink:['This link doesn\'t open the timeline','The timeline exists, but the key at the end of the link is wrong. Ask the sender to copy the link again.'],
    missing:['This shared timeline isn\'t there','It may have been ended by the person who shared it, or removed because nobody opened it for a long time. If someone has a saved copy, they can share it again.'],
    replaced:['This link has been replaced','The owner made new links for this timeline, so the old ones no longer open it. Ask '+(L.started&&maker()||'the owner')+' for the new link.'],
    ended:['Sharing has ended','The person who shared this timeline ended it.'],
    unreadable:['This timeline can\'t be read','What is stored doesn\'t match this link. Ask the sender for the link again.'],
    toobig:['This timeline has reached its size limit','Recent changes on this computer are not being shared any more. Save a copy, then start a new shared timeline from it.']};
  const t=T[why]||T.unreadable;L.why=why;
  if(why==='replaced'||why==='badlink'){
    /* this browser may know better: it was replacing the links when the connection broke, or another tab did it */
    const r=roomInfo(),n=!L.view&&(r.next&&r.next.key!==L.key?r.next:r.key!==L.key&&r.key?{key:r.key}:null);
    if(n&&/^[\w-]{43}$/.test(n.key)){
      ls.set('tls3_live_rooms',rooms().map(x=>x.room!==L.room?x:{...x,key:n.key,...(n.admin?{admin:n.admin,mine:true}:{}),next:undefined}));
      if(n.admin)ls.set('tls3_live_fresh',L.room);
      history.replaceState(null,'',location.pathname+'#live='+L.room+','+n.key);location.reload();return;
    }
  }
  if(why==='missing'||why==='ended')forgetRoom(true);else if(why==='replaced')forgetRoom();
  if(L.look)leaveLook();
  if(L.started){
    if(L.ai)L.ai.end();closeDialog();L.peers.clear();L.watch.clear();showPeople();drawCursors(true);decorate();const o=$('lv-pause');if(o)o.remove();
    let b=$('lv-bar');if(b)b.remove();b=el('div','lv-bar');b.id='lv-bar';
    b.append(el('b','',t[0]+'. '),el('span','',why==='ended'?'What you see is still here until you close this tab.':t[1]+(why==='replaced'?' What you see is still here until you close this tab.':'')),btn('btn btn-primary','Save a copy',saveCopy),btn('btn btn-secondary','My own timelines',goSolo));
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
  if(!L.started)return;L.selKey=App.sel.join();if(L.view&&!now)return;
  const wait=now?0:Math.max(0,70-(Date.now()-(L.sentAt||0)));
  if(L.ht){if(!now)return;clearTimeout(L.ht)}
  L.ht=setTimeout(()=>{L.ht=null;L.sentAt=Date.now();if(!L.conn.peers||!L.conn.peers.size)return;
    L.conn.sendPresence({u:myId(),n:L.me.name,c:L.me.color,cur:document.visibilityState==='visible'&&!App._presMode&&!ro()?L.cur||null:null,sel:ro()?[]:App.sel.slice(0,12)})},wait);
}
function onPresence(conn,o){
  const u=clean.ID(o.u);if(!u)return;
  if(conn&1){   // the relay marks view-only connections; they have a name here and nothing else
    if(!L.watch.has(conn)&&L.watch.size>200)return;
    L.watch.set(conn,{u,n:clean.TEXT(40)(o.n)||'Someone',c:clean.HEX(o.c)||'#64748b'});showPeople();return;
  }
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
const watchers=()=>[...new Map([...L.watch.values()].map(p=>[p.u,p])).values()];
const others=()=>{const m=new Map();for(const[c,p]of L.peers)if(p.u!==myId()){const o=m.get(p.u);if(!o||(p.at>o.at))m.set(p.u,{...p,conn:c})}return[...m.values()]};
function buildBar(){
  if($('lv-top'))return;
  const t=el('div','lv-top');t.id='lv-top';
  const who=el('div','lv-who');who.id='lv-who';
  const chip=btn('lv-chip','',e=>{e.stopPropagation();namePop(chip)});chip.id='lv-chip';
  const s=btn('lv-share','',e=>{e.stopPropagation();linkDialog()});s.id='lv-share';s.append(el('i'),el('span','','Share'));
  const pl=btn('lv-pill hidden','',e=>{e.stopPropagation();if(L.look)return;linkDialog()});pl.id='lv-pill';pl.append(el('i'),el('span'));pl.dataset.tooltip='Live: everyone with the link sees this same version, and changes show up as they happen.<br>Click for links and people';
  $('project-name-display').before(pl);
  const ai=$('btn-ai'),sg=$('share-group');   // the bar has its own Share here; the AI button moves in beside it
  const you=el('div','lv-you');you.append(chip);t.append(who,you);if(ai){ai.classList.toggle('hidden',L.view||!LiveLoader.aiOn());t.append(ai)}t.append(s);
  if(sg)sg.classList.add('hidden');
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
  const d=el('i','',initials(L.me.name)),fresh=!L.me.set&&!L.me.seen;d.style.background=L.me.color;c.append(d,el('span','',L.me.name));
  if(!L.me.set){const m=el('em');m.innerHTML='<svg width="8" height="8" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z" fill="currentColor"/></svg>';c.append(m)}
  c.classList.toggle('lv-pulse',fresh);c.setAttribute('aria-label','You: '+L.me.name+'. Change your name or color');
  nameHint(fresh&&!L.noHint);
  c.dataset.tooltip=L.me.set?'You: '+U.esc(L.me.name)+'. Click to change your name or color':'Others see you as '+U.esc(L.me.name)+'. Click to use your own name';
}
/* First time on a live timeline: say which name the others see. It hangs under the bar, so it takes no room in it. */
function nameHint(on){
  let h=$('lv-hint');if(!on){if(h)h.remove();return}
  if(!h){h=el('div','lv-hint');h.id='lv-hint';h.setAttribute('role','note');$('lv-chip').after(h)}
  h.textContent='';const s=el('span','','Others see you as ');s.append(el('b','',L.me.name));
  const x=btn('','×',()=>{L.noHint=true;nameHint(false)});x.setAttribute('aria-label','Dismiss');
  h.append(s,btn('','Add your name',e=>{e.stopPropagation();namePop($('lv-chip'))}),x);
}
function shareButton(){
  const s=$('lv-share');if(!s)return;const n=others().length+(L.view?0:1),st=L.sState;s.dataset.s=st||'';
  let b=s.querySelector('b');const many=n>1&&st!=='offline'&&st!=='ended';
  if(many&&!b){b=el('b');s.append(b)}if(!many&&b)b.remove();else if(b)b.textContent=n;
  const t=st==='offline'?'Not connected right now':st==='ended'?'':n===0?'Live. Nobody is editing right now':n===1?(L.view?'Live. 1 person is editing':'Live. You are the only one here'):'Live. '+n+' people are editing'+(L.view?'':', you included');
  s.dataset.tooltip=(t?t+'.<br>':'')+'Click for links and people';s.setAttribute('aria-label','Share'+(t?'. '+t:''));
}
/* How many other people fit in the bar as circles */
const roomFor=()=>innerWidth<1000?1:innerWidth<1300?2:4;
function showPeople(){
  shareButton();
  const w=$('lv-who');if(!w)return;w.textContent='';const l=others(),cap=L.cap=roomFor();
  for(const p of l.slice(0,cap)){const a=btn('lv-av',initials(p.n),()=>goTo(p));a.style.background=p.c;a.dataset.tooltip=U.esc(p.n)+' is here. Click to go to their cursor';w.append(a)}
  if(l.length>cap){const m=btn('lv-av lv-more','+'+(l.length-cap),()=>linkDialog());w.append(m)}
  const v=watchers();if(v.length){const e=btn('lv-eye','👁 '+v.length,()=>linkDialog());e.dataset.tooltip=U.esc(v.slice(0,8).map(p=>p.n).join(', '))+(v.length>8?' and '+(v.length-8)+' more':'')+(v.length===1?' is':' are')+' looking, view only';w.append(e)}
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
  if(L.view)p.querySelector('.lv-note').textContent='So the people editing know who is looking. Saved in this browser, no account.';
  const sw=el('div','lv-sw');
  for(const[n,c]of COLORS_L){const b=btn('lv-c'+(c===L.me.color?' on':''),'',()=>{L.me.color=c;for(const x of sw.children)x.classList.toggle('on',x===b);meChanged()});b.style.background=c;b.title=n;b.setAttribute('aria-label',n);sw.append(b)}
  p.append(sw);
  const online=new Set(others().map(o=>o.u)),known=ro()?[]:Object.entries(App.proj.people||{}).filter(([id])=>id!==myId()&&!online.has(id));
  if(known.length){
    p.append(el('div','lv-h lv-h2','Already on this timeline?'));const list=el('div','lv-list');
    for(const[id,x]of known.slice(0,40)){const b=btn('lv-item','',()=>{beSomeone(id,x);p.onclose=null;closePop()});b.append(badge(x),el('span','',x.name),el('em','','That\'s me'));list.append(b)}
    p.append(list);
  }
  p.place();f.focus();
}
function meChanged(){
  saveMe();if(!ro()&&(App.proj.people||{})[myId()]){setPerson(myId(),{name:L.me.name,color:L.me.color});pushSoon()}
  if(L.own&&L.started&&!ro()&&(L.model.maps.meta.get('_by')||{}).u===myId())madeBy();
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
/* Someone by name: a person already known here, or a new one who hasn't joined yet */
function personFor(n){
  if(n.toLowerCase()===L.me.name.toLowerCase()&&L.me.name)return myId();
  const hit=Object.entries(App.proj.people||{}).find(([,x])=>x.name.toLowerCase()===n.toLowerCase());if(hit)return hit[0];
  const id='p_'+LiveCrypto.token(9),used=new Set(Object.values(App.proj.people||{}).map(x=>x.color).concat(L.me.color,others().map(o=>o.c))),free=COLORS_L.filter(c=>!used.has(c[1]));
  setPerson(id,{name:n.slice(0,40),color:pick(free.length?free:COLORS_L)[1],ph:true});return id;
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
    const id=personFor(n);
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
      if(!id&&ro())return;
      const x=id?person(id):null,b=btn('lv-ob '+cls+(x?'':' lv-add'),x?initials(x.name):'+',e=>{e.stopPropagation();if(!ro())ownerPop(b,l,s)});
      if(x)b.style.background=x.color;b.dataset.tooltip=x?'Owner: '+U.esc(x.name)+(x.me?' (you)':''):s?'Give this sub-lane its own owner':'Set an owner for this lane';b.setAttribute('aria-label',x?'Owner: '+x.name:'Set owner');
      for(const t of['mousedown','dblclick','contextmenu'])b.addEventListener(t,e=>e.stopPropagation());
      host.append(b);
    };
    put(subs?lab.querySelector('.sl-lbl-main'):lab,o.main,null,subs?'lv-om':'lv-ol');
    if(subs)(l.subSwimlanes||[]).forEach((s,i)=>{const h=subs.querySelector('.sl-sub-lbl[data-ss-id="'+CSS.escape(s.id)+'"]');if(h)put(h,o.subs[i],s,'lv-os')});
  }
  if(L.ai)L.ai.draw();
  App.$.tl_body.querySelectorAll('.lv-sel').forEach(n=>n.remove());
  if(L.prefs.cursors&&!App._presMode&&!L.look)for(const p of others())p.sel.forEach((id,i)=>{
    const it=App.$.tl_body.querySelector('.tl-item[data-iid="'+CSS.escape(id)+'"]');if(!it)return;
    const s=el('div','lv-sel');s.style.borderColor=p.c;if(i===0){const t=el('span','',p.n);t.style.background=p.c;if(it.getBoundingClientRect().top-App.$.tl_body.getBoundingClientRect().top<18)t.className='under';s.append(t)}it.append(s);
  });
}
function decorateDT(){
  if(!L.started||App.view==='timeline')return;const tb=App.$.dt_body;
  tb.querySelectorAll('.lv-dr').forEach(r=>{r.classList.remove('lv-dr');r.style.removeProperty('--lv');r.removeAttribute('title')});
  if(L.prefs.cursors&&!L.look)for(const p of others())for(const id of p.sel){const r=tb.querySelector('tr[data-iid="'+CSS.escape(id)+'"]');if(r){r.classList.add('lv-dr');r.style.setProperty('--lv',p.c);r.title=p.n+' has this selected'}}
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
    if(L.prefs.cursors&&!App._presMode&&!L.look)for(const[conn,p]of L.peers){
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
const closeDialog=()=>{const m=$('lv-modal');if(m)m.remove()};
const when=t=>{const d=new Date(t),n=new Date();const time=d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});return d.toDateString()===n.toDateString()?'Today, '+time:d.toLocaleDateString([],{month:'short',day:'numeric',...(d.getFullYear()!==n.getFullYear()?{year:'numeric'}:{})})+', '+time};

/* The AI button in the top bar: the suggestions in a live timeline, otherwise how to get one */
function ai(){
  if(!L.on){share(true);return}
  if(L.ai)L.ai.toggle();else App.toast(L.why?'This link doesn\'t open a live timeline, so there is nothing for an AI to work on here.':'The timeline is still opening. Try again in a moment.','info',4000);
}
function share(forAI){
  if(L.on){linkDialog();return}
  const{m,b,f}=dialog(forAI?'Work with an AI':'Edit together');
  if(forAI){
    b.append(el('p','','Claude, Codex, ChatGPT or Grok can update this timeline from a Slack thread, a document or your mail. It suggests, and nothing changes until you accept it. You can also let it make small changes by itself.'));
    const o=el('ol','lv-steps');for(const[t,x]of[['Make a live version.','That gives the AI a link to work with.'],['Connect your AI.','Once, with a button or an address to paste.'],['Ask in its chat.','Then accept or skip each change here.']]){const i=el('li');i.append(el('b','',t),' '+x);o.append(i)}
    b.append(o,el('div','lv-h lv-h3','About the live version'));
  }
  const p=el('p');p.append('This makes a live version of ',el('b','',App.proj.name||'this timeline'),' for the team to work from. Everyone with the link sees the same thing and can edit it, together or at different times.');
  /* People were told that this copy keeps everything in the browser */
  if(App._isGitHubPages)b.append(el('div','lv-ai-ok','Until now this copy kept everything in your browser. A live timeline is different: it is stored, encrypted, on the Timeline Studio server, outside your company. Check that your company allows that'+(forAI?', and that you may give the timeline to an AI':'')+'.'));
  const u=el('ul');for(const t of['You get one link for people who can edit and another for people who can only look.','The version you have open now stays on this computer as it is, not connected to the live one.','It is encrypted before it leaves this computer. The key is in the links, so the server can\'t read your timeline, but anyone who has a link can.','It stays for a year after anyone last opened it (90 days if nobody comes back after the first day). Earlier versions are kept, and you can save a copy at any time.'])u.append(el('li','',t));
  if(forAI)u.append(el('li','','An AI you give the link to can read the whole timeline, and so can the company that runs it. The Timeline Studio connector reads it while it answers, and keeps nothing.'));else b.append(p);
  b.append(u);
  const err=el('div','lv-err');b.append(err);
  const go=btn('btn btn-primary',forAI?'Make it live and continue':'Make it live',async()=>{
    go.disabled=true;m.busy=true;go.textContent='Encrypting and sharing…';err.textContent='';
    try{L.aiFirst=!!forAI;await create();closeDialog();if(!forAI)linkDialog(true)}
    catch(e){L.aiFirst=false;m.busy=false;go.disabled=false;go.textContent='Try again';L.on=false;
      err.textContent=e.status===413||e.tooBig?'This timeline is too large to share live. Send a copy or the .tlproj file instead.':e.status===429?'Too many new shared timelines from this network. Try again in a minute, or tomorrow if it keeps happening.':e.status===507||e.status===423?pauseText(e.status===507?'limit':'off').join('. ')+' Nothing has changed in your own timeline.':e.status===503?'Today\'s limit for new shared timelines has been reached. Existing ones still work. Please try again tomorrow.':'Couldn\'t reach the sharing service. Check your connection, or whether your network blocks it. Your own timeline works as usual.'}
  });
  f.append(btn('btn btn-secondary','Cancel',closeDialog),go);go.focus();
}
async function create(){
  if(!App._shareMode){try{localStorage.setItem('tls3',JSON.stringify(App.proj));localStorage.setItem('tls3_saveTime',String(Date.now()))}catch(e){}}
  const copy=U.deep(App.proj);for(const k of Object.keys(copy))if(k[0]==='_')delete copy[k];copy.defaultFolder='';if(!copy.people)copy.people={};
  const room=LiveCrypto.token(16),key=LiveCrypto.token(32),admin=LiveCrypto.token(32);
  const model=new LiveModel(),view=(()=>{const keep=App.proj;App.proj=copy;try{return personalView()}finally{App.proj=keep}})();
  model.seed(copy,view);
  await begin(room,key,model,{admin});madeBy();
  try{await L.conn.create(admin)}catch(e){L.conn.destroy();L.conn=null;throw e}
  hookApp();
  App.proj=copy;App.sel=[];App.undoStack=[];App.redoStack=[];App.closePanel();
  history.replaceState(null,'',location.pathname+'#live='+room+','+key);App._liveLink=location.hash;
  L.own=true;L.conn.connect();rememberRoom({name:copy.name,admin,mine:true});buildBar();App.sched();
}
async function copyText(b,url,box){
  const t=b.textContent;
  try{await navigator.clipboard.writeText(url);b.textContent='Copied';setTimeout(()=>{b.textContent=t},1800)}
  catch(e){box&&box.select();App.toast('Press Ctrl+C to copy the link','info',4000)}
}
function linkRow(id,url,label,also){
  const row=el('div','lv-link'),i=el('input','form-input');i.id=id;i.readOnly=true;i.value=url;i.onfocus=()=>i.select();i.setAttribute('aria-label',label);
  const c=btn('btn btn-primary','Copy link',()=>{copyText(c,url,i);also&&also()});row.append(i,c);return row;
}
const longDate=t=>new Date(t).toLocaleDateString([],{month:'long',day:'numeric',year:'numeric'});
function linkDialog(fresh){
  if(fresh)ls.set('tls3_live_fresh','');
  if(!L.on||!L.crypt||!L.started&&!fresh)return;
  const{b,f}=dialog(fresh==='new'?'New links are ready':fresh?'Your timeline is live':L.view?'Live timeline, view only':'Share this live timeline');
  const by=maker();
  if(!L.view){
    b.append(el('div','lv-h','People who can edit'),el('p','','Anyone with this link can open and change the timeline.'),linkRow('lv-url',editLink(),'Link for editing'));
  }else b.append(el('p','','You see changes as they happen, but you can\'t make any. To edit, ask '+(by||'the person who shared it')+' for the edit link.'));
  if(L.view||L.viewOn||fresh)b.append(el('div','lv-h'+(L.view?'':' lv-h3'),'People who can only look'),el('p','','They see changes as they happen. They can\'t change anything or open earlier versions.'),linkRow('lv-vurl',viewLink(),'View-only link',()=>L.conn.compact()));
  else if(!L.own)b.append(el('div','lv-note','A view-only link shows here once '+(by||'the owner')+' has opened the timeline again.'));
  const l=others(),v=watchers();
  if(!fresh){b.append(el('div','lv-h lv-h2',l.length||v.length?'Here now':'Nobody else is here right now'));
    if(l.length||v.length){const list=el('div','lv-list');for(const[p,w]of[...l.map(p=>[p,0]),...v.map(p=>[p,1])]){const q=el('div','lv-item');q.append(badge({name:p.n,color:p.c}),el('span','',p.n));if(w)q.append(el('em','','looking'));list.append(q)}b.append(list)}}
  if(L.own){
    const o=el('div','lv-own');o.append(el('b','','You own this timeline'),el('p','',fresh?'This browser remembers that. Save your private owner link too, so you can still manage it from another computer.':'Only you can replace its links or end it.'));
    const q=el('div','lv-own-row');q.append(btn('lv-text','Owner link…',ownerDialog));
    if(!fresh)q.append(btn('lv-text','Replace links…',replaceDialog),btn('lv-text lv-danger','End sharing…',endDialog));
    o.append(q);b.append(o);
  }else if(!L.view&&by)b.append(el('div','lv-note','Made by '+by+', who can also replace the links or end sharing.'));
  if(L.until)b.append(el('div','lv-note','Kept until '+longDate(L.until)+(L.until-Date.now()<100*864e5?'. Once it has been opened on a second day, that becomes a year after the last visit.':'. The date moves on whenever someone opens the timeline.')));
  const more=el('div','lv-more-row');
  if(L.ai)more.append(btn('lv-text','✨ Work with an AI',()=>L.ai.connect()));
  if(!L.view)more.append(btn('lv-text','Changes and earlier versions',histDialog));
  more.append(btn('lv-text','Save a copy',()=>{closeDialog();saveCopy()}),btn('lv-text','Send a copy instead',()=>{closeDialog();App.shareProject()}));
  b.append(more);f.append(btn('btn btn-secondary','Done',closeDialog));if(fresh)b.querySelector('.lv-link .btn').focus();
}
function ownerDialog(){
  const{b,f}=dialog('Your private owner link');
  b.append(el('p','','Open this link on another computer and that browser becomes an owner too. Keep it where only you can see it, such as a password manager. Don\'t send it to the team.'),linkRow('lv-ourl',ownerLink(),'Private owner link'));
  const u=el('ul');for(const t of['If this browser\'s data is cleared and you don\'t have this link, the timeline keeps working for everyone, but nobody can replace its links or end it any more.','If someone else gets this link, they can do everything you can, including ending the timeline. Replacing the links makes theirs useless, as long as you do it first.'])u.append(el('li','',t));
  b.append(u);f.append(btn('btn btn-secondary','Back',()=>linkDialog()));
}
function replaceDialog(){
  const{m,b,f}=dialog('Replace all links?');
  b.append(el('p','','Do this when a link has reached someone it shouldn\'t. The edit, view-only and owner links handed out so far stop working for good, and everyone who has the timeline open is disconnected.'));
  const u=el('ul');for(const t of['The timeline, its changes and its earlier versions stay.','You get new links to send to the people who should still have it.','What someone has already seen or saved can\'t be taken back.'])u.append(el('li','',t));b.append(u);
  const err=el('div','lv-err');b.append(err);
  const go=btn('btn btn-danger','Replace all links',async()=>{
    if(!L.conn.live){err.textContent='You\'re offline. This needs a connection.';return}
    go.disabled=true;m.busy=true;go.textContent='Making new links…';err.textContent='';
    try{
      pushNow('me');await L.feed.flush();
      const key=LiveCrypto.token(32),admin=LiveCrypto.token(32),next=await LiveCrypto.open(L.room,key);
      rememberRoom({next:{key,admin}});   // before anything happens: these must not exist only in this page's memory
      await L.conn.replaceLinks(next,admin);
      ls.set('tls3_live_rooms',rooms().map(x=>x.room!==L.room?x:{...x,key,admin,mine:true,name:App.proj.name,next:undefined,vkey:undefined}));ls.set('tls3_live_fresh',L.room);
      history.replaceState(null,'',location.pathname+'#live='+L.room+','+key);location.reload();
    }catch(e){
      m.busy=false;
      if(e.unsure){go.textContent='Reload';go.disabled=false;go.onclick=()=>location.reload();err.textContent='The connection dropped at the last step. Reload when you\'re back online: the page finds out which links are valid and opens with those.';return}
      rememberRoom({next:undefined});go.disabled=false;go.textContent='Try again';err.textContent='That didn\'t go through, and the old links still work. Try again.'}
  });
  f.append(btn('btn btn-secondary','Cancel',()=>linkDialog()),go);
}
function endDialog(){
  const{b,f}=dialog('End sharing?');
  b.append(el('p','','This deletes the live timeline and its earlier versions for everyone, and all links stop working. It can\'t be undone. Save a copy first if you want to keep it.'));
  const err=el('div','lv-err');b.append(err);
  const go=btn('btn btn-danger','End sharing for everyone',async()=>{go.disabled=true;try{const s=await LiveLink.end(RELAY,L.room,L.conn.who.admin);if(s!==204&&s!==404)throw 0;closeDialog()}catch(e){go.disabled=false;err.textContent='That didn\'t go through. Try again.'}});
  f.append(btn('btn btn-secondary','Save a copy',saveCopy),btn('btn btn-secondary','Keep sharing',closeDialog),go);
}

/* ── Changes and earlier versions ────────────────────────────────────── */
const niceVal=v=>{if(v==null)return'';if(v==='')return'none';if(/^\d{4}-\d\d-\d\d$/.test(v))return U.fmt(v,+v.slice(0,4)===new Date().getFullYear()?'MMM D':'MMM D, YYYY');return v.length>60?v.slice(0,58)+'…':v};
/* One change as a sentence. Everything goes in as text, never as HTML. */
function sentence(e,who){
  const s=el('span','lv-say'),name=e.c==='meta'?'the timeline':e.x||'an unnamed '+({items:'item',lanes:'swimlane',subs:'sub-lane'}[e.c]);
  const kind={lanes:'swimlane ',subs:'sub-lane '}[e.c]||'',put=(...a)=>s.append(...a);
  if(who)put(el('b','',who),' ');
  const w=who?x=>x:x=>x[0].toUpperCase()+x.slice(1);
  if(e.a==='back'){put(w('went back to the version from '),el('b','',when(+e.x||0)));return s}
  if(e.a==='add'||e.a==='del'){put(w(e.a==='add'?'added ':'deleted ')+(e.x?kind:''),el('b','',name));if(e.f[0]&&e.f[0][2])put(e.a==='add'?' on '+niceVal(e.f[0][2]):' ('+niceVal(e.f[0][2])+')');return s}
  put(w('changed ')+(e.x?kind:''),el('b','',name));
  if(e.a==='many'){put(' and '+e.k+' more');return s}
  e.f.forEach((q,i)=>{put(i?', ':': ',q[0]);if(q.length>1)put(' ',el('i','',niceVal(q[1])),' → ',el('i','',niceVal(q[2])))});
  return s;
}
function histDialog(){
  if(L.view||!L.started)return;
  if(L.look)leaveLook();
  const{m,b,f}=dialog('Changes and earlier versions');m.querySelector('.modal-content').style.width='620px';
  b.append(el('p','','Everyone always sees the latest version. This is here for when you want to know what changed, or go back.'));
  const feed=el('div','lv-list lv-feed'),vers=el('div','lv-list lv-vers');
  b.append(el('div','lv-h lv-h2','Recent changes'),feed,el('div','lv-h lv-h2','Earlier versions'),el('div','lv-note lv-note0','Kept about once an hour while people edit, then one a day and one a week.'),vers);
  feed.append(el('div','lv-note','Loading…'));vers.append(el('div','lv-note','Loading…'));
  pushNow('me');
  L.feed.read().then(l=>{
    feed.textContent='';if(!l.length)feed.append(el('div','lv-note','None yet. Changes made from now on show up here.'));
    for(const e of l){const r=el('div','lv-item lv-chg');r.append(sentence(e,e.u===myId()?'You':e.n));if(e.v)r.firstChild.append(' (suggested by '+e.v+')');if(e.r&&L.ai)L.ai.undoRow(r,e);r.append(el('em','',ago(e.t)));feed.append(r)}
  });
  L.conn.versions().then(l=>{
    vers.textContent='';if(!l.length)vers.append(el('div','lv-note','None yet. The first one appears after about an hour of use.'));
    for(const v of l)vers.append(versionRow(v));
  }).catch(()=>{vers.textContent='';vers.append(el('div','lv-note',L.conn.live?'Couldn\'t load them. Close this and try again.':'You\'re offline. Earlier versions need a connection.'))});
  f.append(btn('btn btn-secondary','Close',closeDialog));
}
const versionModel=async v=>{const m=new LiveModel();Y.applyUpdate(m.doc,await L.conn.getVersion(v.id),'net');if(m.isEmpty()||m.format()>C.LIVE_FORMAT)throw new Error('empty');m.readOnly=true;const p=m.build(newProj());return{m,p}};
function versionRow(v){
  const box=el('div','lv-ver'),r=el('div','lv-item'),out=el('div','lv-diff hidden');
  const busy=(b,fn)=>async()=>{const t=b.textContent;b.disabled=true;b.textContent='Loading…';try{await fn();b.textContent=t}catch(e){b.textContent='Didn\'t load, try again'}b.disabled=false};
  const what=btn('lv-text','What changed since');what.onclick=busy(what,async()=>{
    if(!out.classList.contains('hidden')){out.classList.add('hidden');return}
    const{m}=await versionModel(v),d=describe(m.shadow,L.model.shadow);m.doc.destroy();out.textContent='';
    for(const e of d.list.slice(0,60))out.append(sentence({...e,f:e.f||[]}));
    if(d.list.length>60)out.append(el('span','lv-note','…and '+(d.list.length-60)+' more'));
    if(d.look)out.append(el('span','lv-note',(d.list.length?'Also ':'')+d.look+(d.look===1?' change':' changes')+' to colors, sizes or layout'));
    if(!d.list.length&&!d.look)out.append(el('span','lv-note','Nothing. It is the same as now.'));
    out.classList.remove('hidden');
  });
  const open=btn('lv-text','Look at it');open.onclick=busy(open,async()=>{const x=await versionModel(v);closeDialog();enterLook(v,x)});
  r.append(el('span','',when(+v.at)),what,open);box.append(r,out);return box;
}
function enterLook(v,x){
  pushNow('me');const view=personalView();App.closePanel();App.sel=[];App.slSel=[];
  L.look={id:v.id,at:+v.at,model:x.m,back:view};L.cur=null;
  applyView(x.p,view);App.proj=x.p;App.migrate();settle();App.applyTheme();App._renderEmptyPanel();
  let b=$('lv-lookbar');if(b)b.remove();b=el('div','lv-bar lv-lookbar');b.id='lv-lookbar';
  const go=btn('btn btn-primary','Go back to this version',()=>{
    if(!b.sure){b.sure=true;go.textContent='Yes, for everyone';return}
    const{model,at}=L.look;leaveLook();restore(model,at);App.toast('Now showing the version from '+when(at)+'. Undo brings the other one back.','success',5000)});
  b.append(el('b','','Version from '+when(+v.at)+'. '),el('span','','Only you see this. The live timeline carries on as it was.'),btn('btn btn-secondary','Back to live',leaveLook),btn('btn btn-secondary','Save a copy',saveCopy),go);
  $('main-content').before(b);status();here(true);O.sched.call(App);drawCursors(true);
}
function leaveLook(){
  if(!L.look)return;const v=personalView();L.look=null;L.base=null;const b=$('lv-lookbar');if(b)b.remove();
  App.closePanel();App.sel=[];App.slSel=[];App.proj=L.model.proj;
  for(const k of['zoom','timescale','headerLayers'])App.proj[k]=v[k];
  App.applyTheme();App._renderEmptyPanel();status();takeIn(false);O.sched.call(App);here(true);
}
/* Everyone's timeline becomes that version again. One undo step. */
function restore(m,at){
  const old=m.proj;App.snap();const p=App.proj,open={};
  for(const l of p.swimlanes){open[l.id]=l.collapsed;for(const s of l.subSwimlanes||[])open[s.id]=s.collapsed}
  for(const l of old.swimlanes){if(open[l.id])l.collapsed=open[l.id];for(const s of l.subSwimlanes||[])if(open[s.id])s.collapsed=open[s.id]}
  for(const k in m.shadow.meta)p[k]=old[k];
  p.swimlanes.splice(0,p.swimlanes.length,...old.swimlanes);p.items.splice(0,p.items.length,...old.items);p.views=old.views;p.people={...old.people,...(p.people||{})};
  App.sel=[];App.closePanel();App.migrate();App.applyTheme();
  L.quiet=true;const did=pushNow('me');L.quiet=false;
  if(did){stampLast();L.feed.note({a:'back',c:'meta',id:'',x:String(at),f:[]})}
  App.sched();
}

/* A page opened before an update loads these files later. If its own part is older, it has to be reloaded first. */
const BUILD='2026-12-29f';
const fresh=f=>(...a)=>{
  if(typeof LiveLoader==='undefined'||LiveLoader.BUILD===BUILD)return f(...a);
  if(f===open){try{if(!sessionStorage.getItem('tls3_reloaded')){sessionStorage.setItem('tls3_reloaded','1');location.reload();return}}catch(e){}}
  App.toast('Timeline Studio was updated while this page was open. Reload the page, then try again.','info',15000,'Reload',()=>location.reload());
};
window.TLSLive={BUILD,open:fresh(open),share:fresh(()=>share()),ai:fresh(ai),_L:L,_test:{pushNow,pullNow,ownersShown,spot,initials,deny,versionModel,enterLook,leaveLook,restore,links:()=>({edit:editLink(),view:viewLink(),owner:L.own?ownerLink():''})}};
})();
