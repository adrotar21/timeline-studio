/* Timeline Studio — live co-editing, part 1: data, encryption, connection.
 *
 * Loaded only for a live (shared) timeline. Nothing here touches the page.
 *
 *   LiveModel   keeps App.proj and a shared Yjs document in step. The app goes on
 *               editing plain App.proj exactly as it does alone; after each edit
 *               the model works out which fields changed and writes only those to
 *               the shared document, and it patches other people's changes back
 *               into App.proj in place. Two people changing different fields of
 *               the same item both keep their change; for the same field, the
 *               later one wins, everywhere the same.
 *   LiveCrypto  AES-256-GCM. The key is in the part of the link after "#".
 *               edit link  #live=room,E      E opens everything below
 *               view link  #view=room,C      C = one-way from E: reads the timeline only
 *               owner link #own=room,E.A     E plus the owner's secret A
 *   LiveLink    the WebSocket to the relay (worker-live/): reconnects, resends
 *               what was not confirmed, and keeps unsent work in IndexedDB.
 */
(function(root){
'use strict';
const Y=root.TLSYjs;
const LIVE_FORMAT=1;               // raise only for a change older clients can't read

/* ── Clean-up of everything that arrives ─────────────────────────────── */
const ID=v=>typeof v==='string'&&v.length>0&&v.length<=100&&!/[<>"'&`\\\u0000-\u001f]/.test(v)&&!(v in Object.prototype)?v:'';
const HEX=v=>typeof v==='string'&&/^#[0-9a-fA-F]{3,8}$/.test(v)?v:'';
const DATE=v=>typeof v==='string'&&/^(19|20|21)\d\d-\d{2}-\d{2}$/.test(v)&&!isNaN(new Date(v+'T12:00:00'))?v:'';
const TEXT=(n)=>v=>typeof v==='string'?v.slice(0,n):typeof v==='number'?String(v):'';
const TOKEN=v=>typeof v==='string'&&/^[\w .-]{0,40}$/.test(v)?v:'';
const FMT=v=>typeof v==='string'&&v.length<=80&&!/[<>"&`]/.test(v)?v:'';
const BOOL=v=>v===true;
const NUM=(lo,hi,d)=>v=>{const n=typeof v==='number'?v:NaN;return isFinite(n)?Math.max(lo,Math.min(hi,n)):d};
const NUMN=(lo,hi)=>v=>{const n=typeof v==='number'?v:NaN;return isFinite(n)?Math.max(lo,Math.min(hi,n)):null};
const ONE=(list,d)=>v=>list.includes(v)?v:d;
/* the same test as U.badUrl in app.js */
const URLX=v=>{const s=TEXT(2000)(v);return /^(javascript|vbscript|data|blob|filesystem):/i.test(s.replace(/[\u0000-\u0020\u007f-\u00a0\u200b-\u200f\u2028\u2029\ufeff]/g,''))?'':s};
const LINKS=v=>Array.isArray(v)?v.slice(0,20).filter(o=>o&&typeof o==='object').map(o=>({name:TEXT(300)(o.name),url:URLX(o.url)})):[];
const VLINE=v=>{v=v&&typeof v==='object'?v:{};return{enabled:BOOL(v.enabled),style:ONE(['dashed','solid'],'dashed')(v.style),color:HEX(v.color)||'#999999',direction:ONE(['both','up','down'],'both')(v.direction),extent:ONE(['sub','swim','all','full','timeline'],'swim')(v.extent)}};
const F_ITEM={
  type:ONE(['task','milestone'],'task'),name:TEXT(500),swimlaneId:ID,subSwimId:ID,subRow:NUM(0,500,0),color:v=>HEX(v)||'#2C5F7C',
  iconType:TOKEN,labelPosition:TOKEN,showDate:BOOL,showDuration:BOOL,showOwner:BOOL,durationFmt:TOKEN,showStartDate:BOOL,showEndDate:BOOL,
  textColor:HEX,edgeTextColor:HEX,dateFormat:FMT,progress:NUM(0,100,0),pinned:BOOL,noEarlier:DATE,hidden:BOOL,duration:NUMN(0,40000),durMode:ONE(['cal','work'],'cal'),
  fontSize:NUM(0,200,0),owner:TEXT(300),notes:TEXT(20000),status:ID,statusDate:DATE,startDate:DATE,endDate:DATE,date:DATE,vLine:VLINE,links:LINKS,
};
const F_DEP=v=>{v=v&&typeof v==='object'?v:{};return{type:ONE(['FS','SS','FF','SF'],'FS')(v.type),lag:NUM(-5000,5000,0)(v.lag),n:NUM(0,1e6,0)(v.n)}};
const F_LANE={name:TEXT(300),color:v=>HEX(v)||'#2C5F7C',height:NUM(0,20000,120),heightC:NUMN(0,20000),fontSize:NUM(0,200,0),links:LINKS,ownerId:ID};
const F_SUB={laneId:ID,name:TEXT(300),height:NUM(0,20000,0),heightC:NUMN(0,20000),fontSize:NUM(0,200,0),links:LINKS,ownerId:ID};
const F_VIEW={name:TEXT(80),created:NUM(0,1e15,0),modified:NUMN(0,1e15),slStates:v=>{const o={};if(v&&typeof v==='object')for(const k of Object.keys(v).slice(0,500)){if(!ID(k)||!v[k]||typeof v[k]!=='object')continue;const e={};if(TOKEN(v[k].c))e.c=TOKEN(v[k].c);if(v[k].subs&&typeof v[k].subs==='object'){e.subs={};for(const s of Object.keys(v[k].subs).slice(0,500))if(ID(s)&&TOKEN(v[k].subs[s]))e.subs[s]=TOKEN(v[k].subs[s])}o[k]=e}return o}};
const F_PERSON={name:v=>TEXT(40)(v).trim(),color:v=>HEX(v)||'#64748b',ph:BOOL};
const F_META={
  name:TEXT(300),owner:TEXT(300),version:NUM(1,1000,3),dateFormat:v=>FMT(v)||'MMM D, YYYY',timelineStart:DATE,timelineEnd:DATE,autoRange:BOOL,showToday:BOOL,
  depLineStyle:TOKEN,theme:TOKEN,bgColor:HEX,headerColor:HEX,fontSize:NUM(4,60,11),monthFormat:TOKEN,quarterFormat:TOKEN,headerFontSize:NUM(7,16,10.5),
  dayLabelFormat:TOKEN,dayColumnWidth:TOKEN,watermark:BOOL,wmDate:DATE,wmPos:TOKEN,wmShowOwner:BOOL,showWeekends:BOOL,weekendOpacity:NUM(0,100,8),weekendAutoHide:BOOL,
  showHolidays:BOOL,holidayOpacity:NUM(0,100,12),holidayColor:v=>HEX(v)||'#e5534b',holidayLabels:BOOL,scheduleAroundNonWorking:BOOL,tttEnabled:BOOL,tttMilestoneId:ID,
  schedulingMode:ONE(['manual','scheduled'],'manual'),schedRules:NUM(1,99,1),autoNew:BOOL,autoSortSwimlanes:BOOL,arrangeSimple:NUM(0,100,50),arrangeSpread:NUM(0,100,50),arrangePadding:NUM(0,100,50),
  arrangeDateWeight:NUM(0,100,20),arrangeLabels:BOOL,
  holidays:v=>Array.isArray(v)?v.slice(0,1000).filter(h=>h&&typeof h==='object'&&DATE(h.start)).map(h=>({...(ID(h.id)?{id:h.id}:{}),name:TEXT(200)(h.name),start:h.start,end:DATE(h.end)||h.start,schedAround:h.schedAround!==false})):[],
  statusDefs:v=>{const a=Array.isArray(v)?v.slice(0,100).filter(s=>s&&typeof s==='object'&&ID(s.id)).map(s=>({id:s.id,name:TEXT(100)(s.name),desc:TEXT(500)(s.desc),color:HEX(s.color),shortName:TEXT(20)(s.shortName),emoji:TEXT(16)(s.emoji).replace(/[<>"'&`]/g,'')})):[];return a.length?a:[{id:'blank',name:'',desc:'',color:'',shortName:'',emoji:''}]},
  statusDisplay:v=>{v=v&&typeof v==='object'?v:{};return{show:BOOL(v.show),mode:TOKEN(v.mode)||'emoji',badgePos:TOKEN(v.badgePos)||'inline',colorOverride:BOOL(v.colorOverride),blankColor:HEX(v.blankColor)}},
};
/* Each person keeps their own: how the timeline is shown, not what is in it */
const PERSONAL=['zoom','timescale','headerLayers','locked','lockH','lockV','hideMode','rowDensity','showFloat','showDeps','depFilter','labelWidth'];
const COLLS={lanes:F_LANE,subs:F_SUB,items:F_ITEM,views:F_VIEW,people:F_PERSON};
const LIMITS={lanes:300,subs:1500,items:5000,views:50,people:500,deps:200};

const eq=(a,b)=>a===b||(a!=null&&b!=null&&typeof a==='object'&&typeof b==='object'&&JSON.stringify(a)===JSON.stringify(b));

/* Positions for a list so that moving one entry changes only that entry.
   ids: wanted order. prev: id → number or undefined. Returns id → number. */
function orderKeys(ids,prev){
  const out={},n=ids.length;if(!n)return out;
  const lt=(a,b)=>prev[a]<prev[b]||(prev[a]===prev[b]&&a<b);
  /* longest run already in order (patience method): those keep their number */
  const known=[];for(let i=0;i<n;i++)if(typeof prev[ids[i]]==='number'&&isFinite(prev[ids[i]]))known.push(i);
  const tails=[],back=new Array(n).fill(-1);
  for(const i of known){let lo=0,hi=tails.length;while(lo<hi){const m=(lo+hi)>>1;if(lt(ids[tails[m]],ids[i]))lo=m+1;else hi=m}back[i]=lo?tails[lo-1]:-1;tails[lo]=i}
  const keep=new Set();for(let i=tails.length?tails[tails.length-1]:-1;i>=0;i=back[i])keep.add(i);
  for(const i of keep)out[ids[i]]=prev[ids[i]];
  let i=0;
  while(i<n){
    if(keep.has(i)){i++;continue}
    let j=i;while(j<n&&!keep.has(j))j++;
    const L=i>0?out[ids[i-1]]:null,R=j<n?out[ids[j]]:null,c=j-i;
    for(let k=0;k<c;k++){
      let v;
      if(L==null&&R==null)v=(k+1)*1024;else if(R==null)v=L+(k+1)*1024;else if(L==null)v=R-(c-k)*1024;
      else{v=L+(R-L)*(k+1)/(c+1);if(!(v>L&&v<R)||R-L<1e-6){ids.forEach((id,x)=>{out[id]=(x+1)*1024});return out}}
      out[ids[i+k]]=v;
    }
    i=j;
  }
  return out;
}

class LiveModel{
  constructor(){
    this.doc=new Y.Doc();
    this.maps={};for(const c of ['meta',...Object.keys(COLLS)])this.maps[c]=this.doc.getMap(c);
    this.shadow={meta:{},lanes:{},subs:{},items:{},views:{},people:{}}; // what App.proj held after the last sync
    this.dirty={};                                                        // ids changed in the document since then
    this.proj=null;
    for(const c of Object.keys(this.maps))this.maps[c].observeDeep(evs=>{
      const d=this.dirty[c]||(this.dirty[c]=new Set());
      for(const e of evs){if(e.path.length)d.add(e.path[0]);else for(const k of e.changes.keys.keys())d.add(k)}
    });
    this.feed=this.doc.getMap('feed');   // who changed what, sealed for editors (see LiveFeed)
    this.um=null;this.readOnly=false;this.onWrite=null;
  }
  startUndo(){
    this.um=new Y.UndoManager(Object.values(this.maps),{trackedOrigins:new Set(['me']),captureTimeout:1e12});
  }
  hasDirty(){for(const c in this.dirty)if(this.dirty[c].size)return true;return false}
  isEmpty(){return this.maps.meta.get('_live')===undefined}
  format(){const v=this.maps.meta.get('_live');return typeof v==='number'?v:0}

  /* App.proj → the flat, cleaned form that is shared */
  flatten(p){
    const S={meta:{},lanes:{},subs:{},items:{},views:{},people:{}},sh=this.shadow;
    for(const k in F_META)if(p[k]!==undefined)S.meta[k]=F_META[k](p[k]);
    const take=(src,F,extra)=>{const o={};for(const k in F)if(src[k]!==undefined&&(src[k]!==null||k==='duration'))o[k]=F[k](src[k]);return Object.assign(o,extra)};
    const ord=(list,c)=>{const ids=[],seen=new Set(),objs=[];for(const x of list||[]){const id=x&&ID(x.id);if(!id||seen.has(id))continue;seen.add(id);ids.push(id);objs.push(x)}const pv={};for(const id of ids)pv[id]=sh[c][id]?sh[c][id]._o:undefined;return{objs,o:orderKeys(ids,pv)}};
    const L=ord(p.swimlanes,'lanes');
    const subs=[];
    for(const sl of L.objs){
      const r=take(sl,F_LANE,{_o:L.o[sl.id]});if(!r.ownerId)delete r.ownerId;S.lanes[sl.id]=r;
      for(const ss of sl.subSwimlanes||[])subs.push([ss,sl.id]);
    }
    const Sb=ord(subs.map(s=>s[0]),'subs'),laneOf=new Map(subs.map(([s,l])=>[s,l]));
    for(const ss of Sb.objs){const r=take(ss,F_SUB,{_o:Sb.o[ss.id],laneId:laneOf.get(ss)});if(!r.ownerId)delete r.ownerId;S.subs[ss.id]=r}
    const I=ord(p.items,'items');
    for(const it of I.objs){
      const r=take(it,F_ITEM,{_o:I.o[it.id]});
      const was=sh.items[it.id],same=was&&this._depOrderOk(it,was);let last=-1;
      (it.deps||[]).forEach((d,n)=>{
        const pid=ID(typeof d==='string'?d:d&&d.id),k='dep:'+pid;if(!pid||pid===it.id||k in r)return;
        const v=F_DEP({type:d.type,lag:d.lag});v.n=same&&was[k]?was[k].n:Math.max(last+1,same?n:0);last=v.n;r[k]=v;
      });
      S.items[it.id]=r;
    }
    const V=ord(p.views,'views');for(const v of V.objs)S.views[v.id]=take(v,F_VIEW,{_o:V.o[v.id]});
    const P=p.people&&typeof p.people==='object'?p.people:{};
    for(const id of Object.keys(P))if(ID(id)&&P[id])S.people[id]=take(P[id],F_PERSON,{});
    return S;
  }
  /* keep the stored link numbers while their relative order is unchanged */
  _depOrderOk(it,sh){let last=-1;for(const d of it.deps||[]){const o=sh['dep:'+(typeof d==='string'?d:d.id)];if(!o)continue;if(o.n<last)return false;last=o.n}return true}

  /* Write what changed in App.proj since the last sync. origin 'me' can be undone; 'auto' is follow-up maths. */
  push(origin,skipMeta){
    if(!this.proj||this.readOnly)return false;
    const S=this.flatten(this.proj),sh=this.shadow,ops=[],chg={};
    const mark=(c,id)=>(chg[c]||(chg[c]=[])).push(id);
    if(skipMeta)S.meta=sh.meta;   // the Settings window previews its choices live; share them on Apply
    for(const k in S.meta)if(!eq(S.meta[k],sh.meta[k])){mark('meta',k);ops.push(()=>this.maps.meta.set(k,S.meta[k]))}
    for(const c in COLLS){
      const m=this.maps[c];
      for(const id in sh[c])if(!(id in S[c])){mark(c,id);ops.push(()=>{if(m.has(id))m.delete(id)})}
      for(const id in S[c]){
        const a=S[c][id],b=sh[c][id];
        if(!b){mark(c,id);ops.push(()=>{const y=new Y.Map();for(const k in a)y.set(k,a[k]);m.set(id,y)});continue}
        const ch=[];for(const k in a)if(!eq(a[k],b[k]))ch.push([k,a[k]]);for(const k in b)if(!(k in a))ch.push([k]);
        if(ch.length)mark(c,id);
        if(ch.length)ops.push(()=>{const y=m.get(id);if(!(y instanceof Y.Map))return;for(const x of ch)if(x.length===2)y.set(x[0],x[1]);else y.delete(x[0])});
      }
    }
    if(!ops.length)return false;
    /* our own writes are already in App.proj, so they must not come back as "changed" —
       unless someone else's change to the same record is still waiting to be applied */
    const before={};for(const c in this.dirty)before[c]=new Set(this.dirty[c]);
    this.doc.transact(()=>{for(const f of ops)f()},origin||'me');
    this.dirty=before;
    this.shadow=S;
    if(this.onWrite)this.onWrite(sh,S,chg,origin||'me');
    return true;
  }

  _read(c,id){
    if(c==='meta')return this.maps.meta.get(id);
    const y=this.maps[c].get(id);if(!(y instanceof Y.Map)||!ID(id))return null;
    const F=COLLS[c],r={};let deps=0;
    for(const[k,v]of y.entries()){
      if(k==='_o'){if(typeof v==='number'&&isFinite(v))r._o=v}
      else if(c==='items'&&k.startsWith('dep:')){if(ID(k.slice(4))&&k.slice(4)!==id&&++deps<=LIMITS.deps)r[k]=F_DEP(v)}
      else if(Object.prototype.hasOwnProperty.call(F,k)&&v!==undefined&&(v!==null||k==='duration'))r[k]=F[k](v);
    }
    if(c!=='people'&&r._o===undefined)r._o=0;
    if(!r.ownerId)delete r.ownerId;
    return r;
  }

  /* Bring other people's changes into App.proj, in place. Returns what changed. */
  pull(){
    const p=this.proj,ch={meta:false,lanes:new Set(),items:new Set(),people:false,gone:new Set(),any:false};
    if(!p||!this.hasDirty())return ch;
    const D=this.dirty;this.dirty={};const sh=this.shadow;
    for(const k of D.meta||[]){
      if(!Object.prototype.hasOwnProperty.call(F_META,k))continue;const raw=this.maps.meta.get(k);
      /* taken away again: someone undid the update to the current date rules */
      if(raw===undefined&&(k==='schedRules'||k==='autoNew')&&sh.meta[k]!==undefined){delete sh.meta[k];delete p[k];ch.meta=ch.any=true}
      if(raw===undefined)continue;
      const v=F_META[k](raw);if(eq(v,sh.meta[k]))continue;sh.meta[k]=v;p[k]=clone(v);ch.meta=ch.any=true;
    }
    const patch=(obj,rec,old,F)=>{for(const k in F){if(k==='laneId')continue;if(k in rec){if(!old||!eq(rec[k],old[k]))obj[k]=clone(rec[k])}else if(old&&k in old)delete obj[k]}};
    const byId=l=>new Map((l||[]).map(o=>[o.id,o]));
    const sortBy=(list,c)=>list.sort((a,b)=>{const x=sh[c][a.id]?sh[c][a.id]._o:0,y=sh[c][b.id]?sh[c][b.id]._o:0;return x-y||(a.id<b.id?-1:a.id>b.id?1:0)});
    /* lanes + sub-lanes */
    if((D.lanes&&D.lanes.size)||(D.subs&&D.subs.size)){
      const lanes=byId(p.swimlanes);
      for(const id of D.lanes||[]){
        const rec=this._read('lanes',id),old=sh.lanes[id];
        if(!rec){if(old){delete sh.lanes[id];lanes.delete(id);ch.gone.add(id);ch.lanes.add(id);ch.any=true}continue}
        if(!old&&Object.keys(sh.lanes).length>=LIMITS.lanes)continue;
        if(old&&eq(sortKeys(rec),sortKeys(old)))continue;
        let o=lanes.get(id);if(!o){o={id,name:'',color:'#2C5F7C',height:120,subSwimlanes:[],collapsed:'expanded',fontSize:0,links:[]};lanes.set(id,o)}
        patch(o,rec,old,F_LANE);sh.lanes[id]=rec;ch.lanes.add(id);ch.any=true;
      }
      const subObj=new Map();for(const l of p.swimlanes)for(const s of l.subSwimlanes||[])subObj.set(s.id,s);
      for(const id of D.subs||[]){
        const rec=this._read('subs',id),old=sh.subs[id];
        if(!rec){if(old){delete sh.subs[id];ch.gone.add(id);ch.lanes.add(old.laneId);ch.any=true}continue}
        if(!old&&Object.keys(sh.subs).length>=LIMITS.subs)continue;
        if(old&&eq(sortKeys(rec),sortKeys(old)))continue;
        let o=subObj.get(id);if(!o){o={id,name:'',height:0,collapsed:'expanded',fontSize:0,links:[]};subObj.set(id,o)}
        patch(o,rec,old,F_SUB);sh.subs[id]=rec;ch.lanes.add(rec.laneId);ch.any=true;
      }
      const list=sortBy([...lanes.values()].filter(l=>sh.lanes[l.id]),'lanes');
      p.swimlanes.splice(0,p.swimlanes.length,...list);
      const per=new Map(list.map(l=>[l.id,[]]));
      for(const[id,o]of subObj){const r=sh.subs[id];if(r&&per.has(r.laneId))per.get(r.laneId).push(o)}
      for(const l of list)l.subSwimlanes=sortBy(per.get(l.id),'subs');
    }
    if(D.items&&D.items.size){
      const items=byId(p.items);let resort=false,count=Object.keys(sh.items).length;
      for(const id of D.items){
        const rec=this._read('items',id),old=sh.items[id];
        if(!rec){if(old){delete sh.items[id];count--;items.delete(id);ch.gone.add(id);ch.items.add(id);ch.any=resort=true}continue}
        if(!old&&count>=LIMITS.items)continue;
        if(old&&eq(sortKeys(rec),sortKeys(old)))continue;
        let o=items.get(id);if(!o){o={id,deps:[]};items.set(id,o);resort=true}
        if(!old||old._o!==rec._o)resort=true;
        patch(o,rec,old,F_ITEM);
        o.deps=Object.keys(rec).filter(k=>k.startsWith('dep:')).sort((a,b)=>rec[a].n-rec[b].n||(a<b?-1:1)).map(k=>({id:k.slice(4),type:rec[k].type,lag:rec[k].lag}));
        if(!old)count++;sh.items[id]=rec;ch.items.add(id);ch.any=true;
      }
      if(resort){const list=sortBy([...items.values()].filter(i=>sh.items[i.id]),'items');p.items.splice(0,p.items.length,...list)}
    }
    if(D.views&&D.views.size){
      const views=byId(p.views);
      for(const id of D.views){const rec=this._read('views',id),old=sh.views[id];if(!rec){delete sh.views[id];views.delete(id);continue}if(!old&&Object.keys(sh.views).length>=LIMITS.views)continue;let o=views.get(id);if(!o){o={id};views.set(id,o)}patch(o,rec,old,F_VIEW);if(!o.slStates)o.slStates={};sh.views[id]=rec}
      p.views=sortBy([...views.values()].filter(v=>sh.views[v.id]),'views');ch.any=true;
    }
    if(D.people&&D.people.size){
      if(!p.people)p.people={};
      for(const id of D.people){const rec=this._read('people',id);if(!rec){delete sh.people[id];delete p.people[id]}else{if(!sh.people[id]&&Object.keys(sh.people).length>=LIMITS.people)continue;sh.people[id]=rec;p.people[id]=clone(rec)}}
      ch.people=ch.any=true;
    }
    this.repair(p);
    return ch;
  }
  /* Someone deleted a lane while someone else added to it: keep the item, in the first lane */
  repair(p){
    if(!p.swimlanes.length)return;
    const L=new Map(p.swimlanes.map(l=>[l.id,new Set((l.subSwimlanes||[]).map(s=>s.id))]));
    for(const it of p.items){
      if(!L.has(it.swimlaneId)){it.swimlaneId=p.swimlanes[0].id;it.subSwimId=''}
      if(it.subSwimId&&!L.get(it.swimlaneId).has(it.subSwimId))it.subSwimId='';
      if(it.type==='task'){if(!it.startDate)it.startDate=it.date||it.endDate||'2026-01-01';if(!it.endDate)it.endDate=it.startDate}else if(!it.date)it.date=it.startDate||'2026-01-01';
    }
  }
  /* First fill of the document from an existing project */
  seed(p,view){
    this.doc.transact(()=>{
      this.maps.meta.set('_live',LIVE_FORMAT);
      this.maps.meta.set('_view',view||{});
    },'seed');
    this.proj=p;this.push('seed');
  }
  /* A complete App.proj from the document (opening a shared timeline) */
  build(base){
    const p=base;p.swimlanes=[];p.items=[];p.views=[];p.people={};
    delete p.schedRules;delete p.autoNew;   // a timeline without them keeps the earlier date rules (see _net in app.js)
    this.shadow={meta:{},lanes:{},subs:{},items:{},views:{},people:{}};
    this.dirty={};for(const c in this.maps)this.dirty[c]=new Set(this.maps[c].keys());
    this.proj=p;this.pull();
    return p;
  }
  /* Does App.proj hold anything the shared document doesn't? (someone who can only look tried to edit) */
  drifted(base){const S=this.flatten(this.proj);for(const c in S)if(!eq(S[c],base[c]))return true;return false}
  /* Who changed something last, and when: one small record, for the label in the top bar */
  last(){const v=this.maps.meta.get('_last');return v&&typeof v==='object'&&typeof v.t==='number'&&isFinite(v.t)?{u:ID(v.u),n:TEXT(40)(v.n),t:v.t}:null}
  stamp(o){if(!this.readOnly)this.doc.transact(()=>this.maps.meta.set('_last',o),'stamp')}
  /* A full copy without the text that undo is still holding on to */
  export(){const d=new Y.Doc();Y.applyUpdate(d,Y.encodeStateAsUpdate(this.doc));const u=Y.encodeStateAsUpdate(d);d.destroy();return u}
  startView(){const v=this.maps.meta.get('_view');return v&&typeof v==='object'?v:{}}
}
const clone=v=>v&&typeof v==='object'?JSON.parse(JSON.stringify(v)):v;
const sortKeys=o=>{const r={};for(const k of Object.keys(o).sort())r[k]=o[k];return r};

/* Changes made in an open dialog are written all at once, with every field, on Save.
   Keep what someone else changed meanwhile wherever this person left the field alone. */
function mergeDialog(base,mine,theirs){
  const hex=v=>typeof v==='string'&&v[0]==='#'?v.toLowerCase():v;   // color boxes hand back lower case
  if(eq(hex(mine),hex(base)))return theirs;if(eq(hex(theirs),hex(base)))return mine;
  const isObj=o=>o&&typeof o==='object'&&!Array.isArray(o);
  const idList=a=>Array.isArray(a)&&a.every(x=>x&&typeof x==='object'&&x.id);
  if(isObj(base)&&isObj(mine)&&isObj(theirs)){
    const out={};for(const k of new Set([...Object.keys(theirs),...Object.keys(mine)])){const v=mergeDialog(base[k],mine[k],theirs[k]);if(v!==undefined)out[k]=v}return out;
  }
  if(idList(base)&&idList(mine)&&idList(theirs)){
    const B=new Map(base.map(x=>[x.id,x])),T=new Map(theirs.map(x=>[x.id,x])),out=[];
    for(const m of mine){const b=B.get(m.id),t=T.get(m.id);if(!b){out.push(m);continue}if(!t)continue;out.push(mergeDialog(b,m,t))}
    for(const t of theirs)if(!B.has(t.id)&&!out.some(o=>o.id===t.id))out.push(t);
    return out;
  }
  return mine;
}

/* ── What changed, in words ──────────────────────────────────────────── */
/* Fields worth naming. Everything else (colors, sizes, rows, label places) counts as "look". */
const SAY={
  items:{name:'name',startDate:'start',endDate:'end',date:'date',swimlaneId:'lane',subSwimId:'sub-lane',owner:'owner',status:'status',progress:'progress',notes:'notes',links:'links',type:'type',hidden:'hidden',pinned:'dates',noEarlier:'no earlier than'},
  lanes:{name:'name',ownerId:'owner',links:'links'},subs:{name:'name',ownerId:'owner',laneId:'lane',links:'links'},
  meta:{name:'name',owner:'owner',statusDefs:'statuses',holidays:'holidays',schedulingMode:'scheduling',schedRules:'date rules',autoNew:'new items start as'},
};
const KIND={items:'',lanes:'swimlane',subs:'sub-lane',meta:''};
const none=v=>v===undefined||v===null||v===''||v===false||(Array.isArray(v)&&!v.length);
/* before, after: flattened timelines. chg: {items:[ids],…,meta:[keys]}, or left out to compare everything.
   Returns {list:[{a:'add'|'del'|'edit',c,id,x:name,f:[[label,old,new]]}], look:number} */
function describe(before,after,chg){
  const list=[];let look=0;
  const who=(S,id)=>id?(S.people[id]||{}).name||(before.people[id]||after.people[id]||{}).name||'someone':'';
  const name=(c,id)=>id?((after[c][id]||before[c][id]||{}).name||'unnamed'):'';
  const show=(S,c,k,v,rec)=>{
    if(k==='swimlaneId'||k==='laneId')return name('lanes',v);if(k==='subSwimId')return name('subs',v);if(k==='ownerId')return who(S,v);
    if(k==='status'){const d=((S.meta.statusDefs||[]).find(s=>s.id===v))||((after.meta.statusDefs||[]).find(s=>s.id===v));return d?d.name:''}
    if(k==='progress')return v?v+'%':'0%';if(k==='notes'||k==='links'||k==='statusDefs'||k==='holidays')return null;
    if(k==='hidden')return v?'hidden':'shown';if(k==='pinned')return v?'pinned':(S.meta.schedRules>=2?'auto':'not pinned');if(k==='autoNew')return v?'auto':'pinned';if(k==='schedRules')return v>=2?'current':'earlier';if(k==='schedulingMode')return v==='scheduled'?'automatic':'manual';
    return v==null?'':String(v);
  };
  for(const c of['items','lanes','subs']){
    const ids=chg?chg[c]||[]:[...new Set([...Object.keys(before[c]),...Object.keys(after[c])])];
    for(const id of ids){
      const a=before[c][id],b=after[c][id];if(!a&&!b)continue;
      if(!a||!b){const r=b||a;if(c==='subs'&&(chg?chg.lanes||[]:Object.keys({...before.lanes,...after.lanes})).includes(r.laneId)&&(!before.lanes[r.laneId]||!after.lanes[r.laneId]))continue;
        const when=c==='items'?(r.type==='task'?r.startDate:r.date)||'':'';list.push({a:b?'add':'del',c,id,x:r.name||'',f:when?[['on','',when]]:[]});continue}
      const f=[];let lk=false,deps=false;
      for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
        const u=a[k],v=b[k];if(eq(u,v)||(none(u)&&none(v)))continue;
        if(k.startsWith('dep:')){if(!u||!v||u.type!==v.type||u.lag!==v.lag)deps=true;continue}
        const l=SAY[c][k];if(!l){if(k!=='_o'&&u!==undefined&&v!==undefined)lk=true;continue}
        if(k==='progress'&&!u&&!v)continue;
        if((k==='date'&&b.type==='task')||((k==='startDate'||k==='endDate')&&b.type!=='task'))continue;
        const o=show(before,c,k,u,a),n=show(after,c,k,v,b);if(o!==null&&o===n)continue;
        f.push(o===null?[l]:[l,o,n]);
      }
      if(deps)f.push(['dependencies']);
      if(f.length)list.push({a:'edit',c,id,x:b.name||a.name||'',f});else if(lk)look++;
    }
  }
  const mf=[];for(const k of chg?chg.meta||[]:new Set([...Object.keys(before.meta),...Object.keys(after.meta)])){
    const u=before.meta[k],v=after.meta[k];if(eq(u,v)||(none(u)&&none(v)))continue;
    const l=SAY.meta[k];if(!l){if(u!==undefined&&v!==undefined&&k!=='timelineStart'&&k!=='timelineEnd'&&k!=='version')look++;continue}
    const o=show(before,'meta',k,u),n=show(after,'meta',k,v);mf.push(o===null?[l]:[l,o,n]);
  }
  if(mf.length)list.push({a:'edit',c:'meta',id:'meta',x:'',f:mf});
  return{list,look};
}
const cleanEntry=e=>{
  if(!e||typeof e!=='object'||typeof e.t!=='number'||!isFinite(e.t))return null;
  const T=TEXT(120),a=ONE(['add','del','edit','many','back'],'edit')(e.a);
  return{t:e.t,u:ID(e.u),n:T(e.n).slice(0,40)||'Someone',a,c:ONE(['items','lanes','subs','meta'],'items')(e.c),id:ID(e.id),x:T(e.x),k:NUM(0,1e5,0)(e.k),...(T(e.v)?{v:T(e.v).slice(0,40)}:{}),...(ID(e.r)?{r:e.r}:{}),
    f:Array.isArray(e.f)?e.f.slice(0,12).filter(Array.isArray).map(q=>q.length>1?[T(q[0]),T(q[1]),T(q[2])]:[T(q[0])]):[]};
};
/* Recent changes: one sealed record per person and thing, updated while they keep working on it.
   Sealed with a key the view-only link can't produce, so only editors can read it. */
class LiveFeed{
  constructor(model,crypt,me){Object.assign(this,{m:model,c:crypt,me});this.open=new Map();this.todo=new Set();this.q=Promise.resolve()}
  static get MAX(){return 120}
  add(before,after,chg,first){
    const d=describe(before,after,chg),now=Date.now();if(!d.list.length)return;
    if(this.via)for(const e of d.list)e.v=this.via;   // accepted from an AI's suggestion
    if(d.list.length>6){const e=d.list.find(x=>x.id===first)||d.list[0];this._put('many',{a:'many',c:e.c,id:e.id,x:e.x,k:d.list.length-1,f:[],...(this.via?{v:this.via}:{})},now,false);return}
    for(const e of d.list)this._put(e.c+'/'+e.id,e,now,true);
  }
  note(o){this._put('n'+Math.random(),o,Date.now(),false)}
  _put(id,e,now,join){
    let h=join?this.open.get(id):null;if(h&&now-h.e.t>6e5)h=null;
    if(h){
      const o=h.e;
      if(e.a==='del'){if(o.a==='add'){this._drop(id,h);return}o.a='del';o.f=e.f}
      else if(e.a==='add'){if(o.a==='del'){this._drop(id,h);return}o.a='add';o.f=e.f}
      else if(o.a==='add'){const w=e.f.find(q=>q[0]==='start'||q[0]==='date');if(w)o.f=[['on','',w[2]]]}
      else for(const q of e.f){const p=o.f.find(x=>x[0]===q[0]);if(!p)o.f.push(q);else if(q.length>1){p[2]=q[2];if(p[1]===p[2])o.f=o.f.filter(x=>x!==p)}}
      o.x=e.x;o.t=now;if(e.v)o.v=e.v;else delete o.v;if(!o.f.length&&o.a==='edit'){this._drop(id,h);return}
    }else{h={k:now.toString(36).padStart(9,'0')+'.'+LiveCrypto.token(4),e:{...e,f:e.f.map(q=>[...q]),t:now}};if(join)this.open.set(id,h)}
    this.todo.add(h);clearTimeout(this._t);this._t=setTimeout(()=>this.flush(),2500);
  }
  _drop(id,h){this.open.delete(id);this.todo.delete(h);if(this.m.feed.has(h.k))this.m.doc.transact(()=>this.m.feed.delete(h.k),'stamp')}
  flush(){
    clearTimeout(this._t);if(!this.todo.size)return this.q;
    const l=[...this.todo];this.todo.clear();const p=this.me();
    return this.q=this.q.then(async()=>{
      const out=[];for(const h of l)out.push([h.k,await this.c.sealHist(te.encode(JSON.stringify({...h.e,u:p.id,n:p.name})))]);
      this.m.doc.transact(()=>{const f=this.m.feed;for(const[k,v]of out)f.set(k,v);if(f.size>LiveFeed.MAX+20)for(const k of[...f.keys()].sort().slice(0,f.size-LiveFeed.MAX))f.delete(k)},'stamp');
    }).catch(()=>{});
  }
  async read(){
    await this.flush();const out=[];
    for(const[k,v]of[...this.m.feed.entries()].sort((a,b)=>a[0]<b[0]?1:-1).slice(0,300)){if(!(v instanceof Uint8Array)||v.byteLength>8000)continue;try{const e=cleanEntry(JSON.parse(td.decode(await this.c.unsealHist(v))));if(e)out.push(e)}catch(e){}}
    return out.sort((a,b)=>b.t-a.t);
  }
}

/* ── Encryption ──────────────────────────────────────────────────────── */
const b64u=b=>{let s='';const u=new Uint8Array(b);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const unb64u=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
const te=new TextEncoder(),td=new TextDecoder();
const MAX_PLAIN=16e6;   // a small message can't be made to unpack into gigabytes
const pipe=async(u8,s,max)=>{
  const r=new Blob([u8]).stream().pipeThrough(s).getReader(),parts=[];let n=0;
  for(;;){const{done,value}=await r.read();if(done)break;n+=value.byteLength;if(max&&n>max){r.cancel().catch(()=>{});throw new Error('too big')}parts.push(value)}
  const out=new Uint8Array(n);let o=0;for(const x of parts){out.set(x,o);o+=x.byteLength}return out;
};
class LiveCrypto{
  static random(n){return crypto.getRandomValues(new Uint8Array(n))}
  /* ends in a letter or digit, so chat apps don't cut the link short */
  static token(n){for(;;){const t=b64u(this.random(n));if(/[A-Za-z0-9]$/.test(t))return t}}
  static async sha(text){return b64u(await crypto.subtle.digest('SHA-256',te.encode(text)))}
  static parse(hash){
    const m=/^#(live|view|own)=([^,]*),?(.*)$/.exec(hash||'');if(!m)return null;
    const cut=s=>(s||'').replace(/[^A-Za-z0-9_-].*$/,''),T=/^[A-Za-z0-9_-]{43}$/,room=m[2],[k,a]=(m[3]||'').split('.'),key=cut(k);
    const o={kind:{live:'edit',view:'view',own:'own'}[m[1]],room,key,ok:/^[A-Za-z0-9_-]{22}$/.test(room)&&T.test(key)};
    if(o.kind==='own'){o.admin=cut(a);o.ok=o.ok&&T.test(o.admin)}
    return o;
  }
  /* key: what the link holds. view: it is the view-only link's key. */
  static async open(room,key,view){
    const c=new LiveCrypto();c.room=room;
    const from=async raw=>{const b=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveBits']);return i=>crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:te.encode('timeline-studio-live/'+room),info:te.encode(i)},b,256)};
    const aes=raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
    let content=unb64u(key);
    if(!view){const E=await from(content);content=await E('content');c.auth=b64u(await E('access'));c.hist=await aes(await E('history'))}
    c.key=await aes(content);c.viewKey=b64u(content);
    c.viewAuth=b64u(await(await from(content))('view access'));if(view)c.auth=c.viewAuth;
    return c;
  }
  async sealHist(u8){const iv=LiveCrypto.random(12),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},this.hist,u8),o=new Uint8Array(12+ct.byteLength);o.set(iv);o.set(new Uint8Array(ct),12);return o}
  async unsealHist(u8){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:u8.subarray(0,12)},this.hist,u8.subarray(12)))}
  /* kind keeps a stored message from being replayed as another type */
  async seal(kind,u8){
    let flag=0,data=u8;
    if(u8.byteLength>400&&typeof CompressionStream!=='undefined'){const z=await pipe(u8,new CompressionStream('deflate-raw'));if(z.byteLength<u8.byteLength){data=z;flag=1}}
    const plain=new Uint8Array(data.byteLength+1);plain[0]=flag;plain.set(data,1);
    const iv=LiveCrypto.random(12);
    const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode(this.room+'/'+kind)},this.key,plain);
    const out=new Uint8Array(13+ct.byteLength);out[0]=1;out.set(iv,1);out.set(new Uint8Array(ct),13);return out;
  }
  async unseal(kind,u8){
    if(u8[0]!==1)throw new Error('format');
    const p=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:u8.subarray(1,13),additionalData:te.encode(this.room+'/'+kind)},this.key,u8.subarray(13)));
    const body=p.subarray(1);
    return p[0]===1?pipe(body,new DecompressionStream('deflate-raw'),MAX_PLAIN):body;
  }
}
/* Small synchronous SHA-256, only for the proof of work below */
const K256=(()=>{const k=[],p=[];let n=2;while(k.length<64){if(p.every(q=>n%q)){p.push(n);k.push((Math.pow(n,1/3)%1*4294967296)|0)}n++}return k})();
function sha256words(str){
  const l=str.length,n=((l+8)>>6)+1,w=new Int32Array(n*16);
  for(let i=0;i<l;i++)w[i>>2]|=str.charCodeAt(i)<<(24-(i%4)*8);
  w[l>>2]|=0x80<<(24-(l%4)*8);w[n*16-1]=l*8;
  let h=[0x6a09e667,0xbb67ae85|0,0x3c6ef372,0xa54ff53a|0,0x510e527f,0x9b05688c|0,0x1f83d9ab,0x5be0cd19];
  const W=new Int32Array(64);
  for(let b=0;b<n;b++){
    let[a,c,d,e,f,g,j,k]=h;
    for(let i=0;i<64;i++){
      if(i<16)W[i]=w[b*16+i];else{const x=W[i-15],y=W[i-2];W[i]=(W[i-16]+((x>>>7|x<<25)^(x>>>18|x<<14)^(x>>>3))+W[i-7]+((y>>>17|y<<15)^(y>>>19|y<<13)^(y>>>10)))|0}
      const t1=(k+((f>>>6|f<<26)^(f>>>11|f<<21)^(f>>>25|f<<7))+((f&g)^(~f&j))+K256[i]+W[i])|0,t2=(((a>>>2|a<<30)^(a>>>13|a<<19)^(a>>>22|a<<10))+((a&c)^(a&d)^(c&d)))|0;
      k=j;j=g;g=f;f=(e+t1)|0;e=d;d=c;c=a;a=(t1+t2)|0;
    }
    h=[(h[0]+a)|0,(h[1]+c)|0,(h[2]+d)|0,(h[3]+e)|0,(h[4]+f)|0,(h[5]+g)|0,(h[6]+j)|0,(h[7]+k)|0];
  }
  return h;
}
/* Starting a shared timeline costs the browser about a second of maths: nothing to a
   person, expensive for a script that wants thousands. Bound to this one room. */
async function proofOfWork(room,auth,bits){
  const pre=room+'.'+auth+'.';let n=0;const mask=bits>=32?-1:~((1<<(32-bits))-1);
  for(;;){for(let i=0;i<4000;i++,n++)if((sha256words(pre+n)[0]&mask)===0)return n;await new Promise(r=>setTimeout(r))}
}

/* ── Unsent work, kept on this computer until the relay confirms it ──── */
const Store={
  _db(){return new Promise((ok,no)=>{const r=indexedDB.open('tls3_live',1);r.onupgradeneeded=()=>r.result.createObjectStore('unsent');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})},
  async _tx(mode,fn){try{const db=await this._db();const tx=db.transaction('unsent',mode),q=fn(tx.objectStore('unsent'));const v=await new Promise((ok,no)=>{tx.oncomplete=()=>ok(q&&q.result);tx.onerror=()=>no(tx.error)});db.close();return v}catch(e){return undefined}},
  /* One record per open tab, so that tabs can't overwrite or clear each other's unsent work. Records that a
     closed tab left behind are taken along by whichever tab connects next. */
  get tab(){return this._tab||(this._tab=LiveCrypto.token(6))},   // on first use: the AI connector loads this file where nothing random is allowed at start
  _all:room=>IDBKeyRange.bound(room,room+'~'),   // room names all have the same length
  async list(room){const k=await this._tx('readonly',s=>s.getAllKeys(this._all(room))),v=await this._tx('readonly',s=>s.getAll(this._all(room)));return(k||[]).map((x,i)=>[x,v&&v[i]]).filter(e=>e[1]&&e[1].byteLength)},
  put(room,u8){return this._tx('readwrite',s=>s.put(u8,room+'/'+this.tab))},
  del(room){return this._tx('readwrite',s=>s.delete(room+'/'+this.tab))},
  /* only if it still is what we took along: its tab may be open and still adding to it */
  drop(key,was){return this._tx('readwrite',s=>{const q=s.get(key);q.onsuccess=()=>{const v=q.result;if(v&&v.byteLength===was.byteLength&&v.every((x,i)=>x===was[i]))s.delete(key)}})},
};

/* ── Connection ──────────────────────────────────────────────────────── */
const u32=(u8,o)=>new DataView(u8.buffer,u8.byteOffset).getUint32(o);
const head=(type,nums,body)=>{const o=new Uint8Array(1+nums.length*4+body.byteLength),dv=new DataView(o.buffer);o[0]=type;nums.forEach((n,i)=>dv.setUint32(1+i*4,n>>>0));o.set(body,1+nums.length*4);return o};
const FINAL={4003:'badlink',4004:'missing',4010:'ended'};
class LiveLink{
  /* on: {state(s), synced(first), presence(conn,obj), left(conn), join(conn), broken(why), hello(h)}
     who: {view: opened with the view-only link, admin: the owner's secret, if this browser has it} */
  constructor(relay,crypt,model,on,who){
    Object.assign(this,{relay,c:crypt,m:model,on,who:who||{}});this._want=new Map();
    this.ws=null;this.state='connecting';this.tries=0;this.seq=0;this.waiting=new Map();this.nextId=1;this.out=[];this.stored=[];
    this.inq=Promise.resolve();this.outq=Promise.resolve();this.everSynced=false;this.closed=false;this.gen=0;this.bad=0;
    this.m.doc.on('update',(u,origin)=>{if(origin==='net')return;this.out.push(u);this.stored.push(u);this._persist();this._pump()});
    this._online=()=>{if(this.state==='offline'){clearTimeout(this._rt);this.connect()}};
    addEventListener('online',this._online);
    this._ping=setInterval(()=>{if(this.ws&&this.ws.readyState===1){if(this._pinged&&Date.now()-this._pinged>45000){this._drop();return}if(!this._pinged)this._pinged=Date.now();try{this.ws.send('ping')}catch(e){}}},25000);
  }
  static url(relay,room){return relay.replace(/^http/,'ws')+'/v1/room/'+room}
  get pending(){return this.stored.length>0||this.waiting.size>0}
  setState(s){if(s!==this.state){this.state=s;this.on.state(s)}else this.on.state(s)}
  async create(admin,bits){
    const auth=await LiveCrypto.sha(this.c.auth);
    const snap=await this.c.seal('snap',this.m.export());
    const pow=await proofOfWork(this.c.room,auth,bits||18);
    const s=await this._call('POST',{auth,admin:await LiveCrypto.sha(admin),view:await LiveCrypto.sha(this.c.viewAuth),pow},[snap]);
    if(s!==201)throw Object.assign(new Error('create '+s),{status:s});
    this.stored=[];this.out=[];clearTimeout(this._pt);this._pt=null;await Store.del(this.c.room);
  }
  async _call(method,head,parts,admin){
    const h=te.encode(JSON.stringify(head)),n=parts.reduce((a,p)=>a+p.byteLength,0),body=new Uint8Array(2+h.byteLength+n);
    body[0]=h.byteLength>>8;body[1]=h.byteLength&255;body.set(h,2);let o=2+h.byteLength;for(const p of parts){body.set(p,o);o+=p.byteLength}
    const r=await fetch(this.relay+'/v1/room/'+this.c.room,{method,body,credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/octet-stream',...(admin?{'X-Live-Admin':admin}:{})}});
    return r.status;
  }
  /* A timeline made before view-only links existed: its owner's browser switches them on */
  async allowView(){return(await this._call('PUT',{op:'view',view:await LiveCrypto.sha(this.c.viewAuth)},[],this.who.admin))===204}
  /* New keys for everything, so that every link handed out before stops working. Same timeline, same history.
     Throws {unsure:true} when the connection broke at the one moment that matters: then the caller must
     find out which links are valid (it has saved both). */
  async replaceLinks(next,admin){
    const put=(h,parts)=>this._call('PUT',h,parts||[],this.who.admin),sha=LiveCrypto.sha,done=new Map();
    const wait=async ok=>{const t=Date.now();while(!ok()){if(this.moved)return;if(Date.now()-t>15000)throw new Error('offline');await new Promise(r=>setTimeout(r,120))}};
    this.moving=true;this.moved=false;
    try{
      let s=await put({op:'hold'});if(s!==204)throw Object.assign(new Error('hold '+s),{status:s});
      for(let i=0;i<6;i++){
        await wait(()=>{if(this.pending)this.flush();return this.live&&!this.pending});
        const list=await this.versions();
        for(const v of list)if(!done.has(v.id)){
          let u=null;try{u=await this.getVersion(v.id)}catch(e){if(/^(offline|timeout)$/.test(e.message))throw e}   // unreadable: dropped
          done.set(v.id,u&&await next.seal('snap',u));
        }
        if(this.pending||!this.live)continue;
        const seq=this.seq,d=new Y.Doc();Y.applyUpdate(d,Y.encodeStateAsUpdate(this.m.doc));
        const f=d.getMap('feed'),again=[];for(const[k,v]of f.entries()){try{again.push([k,await next.sealHist(await this.c.unsealHist(v))])}catch(e){again.push([k])}}
        d.transact(()=>{for(const[k,v]of again)if(v)f.set(k,v);else f.delete(k)});
        const cur=await next.seal('snap',Y.encodeStateAsUpdate(d));d.destroy();
        const hist=list.filter(v=>done.get(v.id)).map(v=>[v.id,done.get(v.id)]);
        try{s=await put({op:'rekey',auth:await sha(next.auth),view:await sha(next.viewAuth),admin:await sha(admin),seq,known:list.map(v=>v.id),cur:cur.byteLength,hist:hist.map(([id,b])=>[id,b.byteLength])},[cur,...hist.map(h=>h[1])])}
        catch(e){await new Promise(r=>setTimeout(r,1500));if(!this.moved)throw Object.assign(e,{unsure:true});s=204}
        if(s===204||this.moved){this.closed=true;this.moved=true;return}
        if(s!==409)throw Object.assign(new Error('replace '+s),{status:s});
      }
      throw new Error('busy');
    }catch(e){
      if(this.moved)return;
      if(!e.unsure)put({op:'free'}).catch(()=>{});
      this.moving=false;if(!this.ws&&!this.closed)this._retry();
      throw e;
    }
  }
  static async end(relay,room,admin){const r=await fetch(relay+'/v1/room/'+room,{method:'DELETE',credentials:'omit',referrerPolicy:'no-referrer',headers:{'X-Live-Admin':admin}});return r.status}
  connect(){
    if(this.closed)return;
    const g=++this.gen;clearTimeout(this._rt);
    this.setState(this.everSynced?'reconnecting':'connecting');
    let ws;try{ws=new WebSocket(LiveLink.url(this.relay,this.c.room),['tls-live.v1','a.'+this.c.auth,...(this.who.admin?['o.'+this.who.admin]:[])])}catch(e){this._retry();return}
    ws.binaryType='arraybuffer';this.ws=ws;this._pinged=0;this.inq=Promise.resolve();
    /* What the relay holds, rebuilt on every connect, to work out what it is missing */
    const srv=new Y.Doc();let synced=false;
    const slow=setTimeout(()=>{if(g===this.gen&&!synced)try{ws.close()}catch(e){}},25000);
    ws.onmessage=ev=>{
      if(typeof ev.data==='string'){this._pinged=0;return}
      const u=new Uint8Array(ev.data);
      this.inq=this.inq.then(()=>g===this.gen&&this._in(u,srv,()=>{synced=true;clearTimeout(slow)})).catch(e=>{
        /* one unreadable message must not stop the rest */
        this.bad++;if(this.bad===1)console.warn('Live: skipped a message that could not be read');
        if(u[0]===2&&!this.everSynced){this.closed=true;try{ws.close()}catch(x){}this.on.broken('unreadable')}
      });
    };
    ws.onclose=ev=>{
      clearTimeout(slow);if(g!==this.gen)return;
      this.ws=null;this.waiting.clear();
      if(this.moving&&ev.code===4003){this.moved=this.closed=true;return}
      if(FINAL[ev.code]){this.closed=true;this.setState('closed');this.on.broken(ev.reason==='replaced'?'replaced':FINAL[ev.code]);return}
      if(ev.code===4031)this.paused=ev.reason||'trouble';
      if(ev.code===4013){this.closed=true;this.setState('closed');this.on.broken('toobig');return}
      this.lastCode=ev.code;this._retry();
    };
    ws.onerror=()=>{};
  }
  _drop(){const w=this.ws;this.gen++;this.ws=null;this.waiting.clear();try{w&&w.close()}catch(e){}this._retry()}
  _retry(){
    if(this.closed)return;this.tries++;
    this.setState(this.tries>1||this.everSynced||this.lastCode===4031?'offline':'connecting');
    /* Paused for the day or switched off: once a minute is enough. Otherwise quickly at first, then every 15 seconds, and once a minute after about five. */
    const base=this.lastCode===4031&&this.paused!=='trouble'?60000:this.lastCode===4031||this.lastCode===4029||this.lastCode===4008?8000:Math.min(this.tries>25?60000:15000,500*Math.pow(1.8,this.tries-1));
    this._rt=setTimeout(()=>this.connect(),base*(.7+Math.random()*.6));
  }
  async _in(u,srv,done){
    const t=u[0];
    if(t===1){const h=JSON.parse(td.decode(u.subarray(1)));this.conn=h.conn;this.peers=new Set(h.peers);this.rows=0;this.snapAt=h.snapAt||0;this.on.hello&&this.on.hello(h)}
    else if(t===2){const b=await this.c.unseal('snap',u.subarray(5));Y.applyUpdate(srv,b);this.seq=u32(u,1)}
    else if(t===3){
      const b=await this.c.unseal('edit',u.subarray(9));this.seq=u32(u,1);this.rows=(this.rows||0)+1;
      if(srv&&!srv._done)Y.applyUpdate(srv,b);else{Y.applyUpdate(this.m.doc,b,'net');this.on.changed()}
    }
    else if(t===4){const b=await this.c.unseal('edit',u.subarray(5));if(!srv._done)return;Y.applyUpdate(this.m.doc,b,'net');this.on.changed()}
    else if(t===5){const o=JSON.parse(td.decode(await this.c.unseal('here',u.subarray(5))));if(o&&typeof o==='object')this.on.presence(u32(u,1),o)}
    else if(t===6){
      Y.applyUpdate(this.m.doc,Y.encodeStateAsUpdate(srv),'net');
      const first=!this.everSynced;
      this.left=this.who.view?[]:(await Store.list(this.c.room)).filter(([k])=>!k.endsWith('/'+Store.tab));
      for(const[,kept]of this.left)try{Y.applyUpdate(this.m.doc,kept,'net')}catch(e){}
      /* Anything here the relay lacks (offline edits, or edits it never confirmed) goes up now */
      this.stored=[];this.out=[];
      if(this.who.view){/* nothing of ours can be missing there */}
      else if(!Y.equalSnapshots(Y.snapshot(this.m.doc),Y.snapshot(srv))){this.stored.push(Y.encodeStateAsUpdate(this.m.doc,Y.encodeStateVector(srv)));if(first&&this.left.length)this.recovered=true}
      else this._clean();
      srv._done=true;srv.destroy();
      this.everSynced=true;this.tries=0;this.lastCode=0;done();
      this.setState('live');this.on.synced(first);this._pump(true);
      /* The state at the start of a visit is worth keeping as a version */
      if(this.rows>0&&(this.rows>=100||Date.now()-this.snapAt>36e5))this.compact();
    }
    else if(t===7){this.waiting.delete(u32(u,1));const s=u32(u,5);if(s===this.seq+1)this.seq=s;else if(s>this.seq)this.seq=s;this.rows=u32(u,9);if(!this.pending)this._clean();this._tidySoon();this.on.state(this.state);if(this.rows>=150||(this.rows>=5&&Date.now()-this.snapAt>36e5))this.compact()}
    else if(t===8)this.on.join(u32(u,1));
    else if(t===9)this.on.left(u32(u,1));
    else if(t===10&&this._list){const f=this._list;this._list=null;f(JSON.parse(td.decode(u.subarray(1))))}
    else if(t===13&&this.moving)this.moved=true;   // our own doing
    else if(t===12||t===13){this.closed=true;this.gen++;try{this.ws&&this.ws.close()}catch(e){}this.ws=null;this.waiting.clear();this.setState('closed');this.on.broken(t===13?'replaced':'ended')}
    else if(t===11){const id=u32(u,1),w=this._want.get(id);this._want.delete(id);if(w)try{w.ok(await this.c.unseal('snap',u.subarray(5)))}catch(e){w.no(e)}}
  }
  get live(){return this.state==='live'&&this.ws&&this.ws.readyState===1}
  _send(make){this.outq=this.outq.then(async()=>{const g=this.gen;const f=await make();if(f&&g===this.gen&&this.ws&&this.ws.readyState===1)this.ws.send(f)}).catch(()=>{});return this.outq}
  /* Others see a change within a moment; the stored copy is written in slightly larger batches */
  _pump(now){
    if(!this.live)return;
    if(this.out.length&&!this._lt)this._lt=setTimeout(()=>{this._lt=null;if(!this.live||!this.out.length)return;const u=Y.mergeUpdates(this.out);this.out=[];if(this.peers&&this.peers.size)this._send(async()=>head(4,[],await this.c.seal('edit',u)))},50);
    if(this.stored.length&&!this._st)this._st=setTimeout(()=>{this._st=null;if(!this.live||!this.stored.length)return;const u=Y.mergeUpdates(this.stored),id=this.nextId++;this.stored=[];this.waiting.set(id,u);this._send(async()=>head(3,[id],await this.c.seal('edit',u)))},now?0:700);
    this.on.state(this.state);
  }
  /* Everything is confirmed: nothing needs keeping on this computer */
  _clean(){Store.del(this.c.room);for(const[k,v]of this.left||[])Store.drop(k,v);this.left=[]}
  /* A minute after the last change, store a full copy in place of the separate changes. Those can still hold
     text that was typed and deleted again, and people with the view-only link are sent them too. */
  _tidySoon(){clearTimeout(this._td);this._td=setTimeout(()=>{if(this.rows>0)this.compact()},60000+Math.random()*5000)}
  _persist(){clearTimeout(this._pt);this._pt=setTimeout(()=>{if(this.pending)Store.put(this.c.room,Y.encodeStateAsUpdate(this.m.doc))},300)}
  sendPresence(o){if(this.live)this._send(async()=>head(5,[],await this.c.seal('here',te.encode(JSON.stringify(o)))))}
  compact(){
    if(!this.live||this.pending||this._cp||this.who.view||this.moving)return;this._cp=true;const seq=this.seq;
    const u=this.m.export();
    this._send(async()=>head(2,[seq],await this.c.seal('snap',u))).then(()=>{this._cp=false;this.rows=0;this.snapAt=Date.now()});
  }
  versions(){return new Promise((ok,no)=>{if(!this.live){no(new Error('offline'));return}this._list=l=>ok((Array.isArray(l)?l:[]).filter(v=>v&&Number.isSafeInteger(v.id)&&Number.isFinite(v.at)));setTimeout(()=>no(new Error('timeout')),15000);this._send(async()=>new Uint8Array([10]))})}
  getVersion(id){return new Promise((ok,no)=>{if(!this.live){no(new Error('offline'));return}this._want.set(id,{ok,no});setTimeout(()=>no(new Error('timeout')),15000);this._send(async()=>head(11,[id],new Uint8Array(0)))})}
  /* The tab is going away or into the background: don't wait for the next batch */
  flush(){for(const k of['_lt','_st']){clearTimeout(this[k]);this[k]=null}if(this.pending){clearTimeout(this._pt);Store.put(this.c.room,Y.encodeStateAsUpdate(this.m.doc))}if(this.live&&this.stored.length){const u=Y.mergeUpdates(this.stored),id=this.nextId++;this.stored=[];this.out=[];this.waiting.set(id,u);this._send(async()=>head(3,[id],await this.c.seal('edit',u)))}}
  destroy(){this.closed=true;this.gen++;clearInterval(this._ping);clearTimeout(this._rt);clearTimeout(this._td);removeEventListener('online',this._online);try{this.ws&&this.ws.close()}catch(e){}this.ws=null}
}

root.TLSLiveCore={BUILD:'2026-12-30d',LiveModel,LiveFeed,describe,cleanEntry,LiveCrypto,LiveLink,Store,orderKeys,mergeDialog,proofOfWork,sha256words,PERSONAL,LIVE_FORMAT,Y,clean:{ID,HEX,TEXT,URLX}};
if(typeof module!=='undefined'&&module.exports)module.exports=root.TLSLiveCore;
})(typeof window!=='undefined'?window:globalThis);
