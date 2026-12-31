/* Timeline Studio — live timelines, part 3: suggestions from an AI.
 *
 * An AI leaves a suggestion, and a person accepts or skips each change here.
 * Accepting is an ordinary edit by that person: one undo step, listed in "Changes" as theirs, "suggested by …".
 *
 * People can also let AIs make small changes by themselves (TLSAI.small): off unless someone here switches it on, for
 * this timeline only. The connector then writes the change, the entry in "Changes" and a record of what was before.
 * That record is a set like the others, marked now:1 and already decided, so older versions list it as accepted.
 *
 * Stored in the shared document under 'ai', sealed so that only people with the edit link can read it:
 *   s<time><id>          one set of suggested changes
 *   d<time><id>:<n>      what was decided about change n, and by whom (one record each, so two people can
 *                        go through the same list at once). For a change an AI made itself, y:0 means undone.
 *   on                   whether AIs may make small changes themselves: {y, n: who switched it, t, tz}
 * Everything read from there goes through TLSAI.clean() and onto the page as text only.
 */
(function(){
'use strict';
const A=window.TLSAI,C=window.TLSLiveCore,te=new TextEncoder(),td=new TextDecoder();
const CONNECTOR=LiveLoader.aiAddress();
let L,H,map,sets=[],open=false,hover='',may=null,switching=false;
let over=false;   // the timeline is no longer live, or this link no longer opens it
const waiting=()=>over?0:sets.reduce((n,s)=>n+s.ch.filter((c,i)=>c&&!s.done[i]).length,0);

function start(l,h){
  L=l;H=h;if(L.view)return;map=L.model.doc.getMap('ai');L.ai={draw,connect,toggle,undoRow,end(){over=true;open=false;panel()}};
  document.addEventListener('input',e=>{const it=App.editItem;if(e.target.id!=='pp-notes'||!it)return;typed=typed.filter(x=>x.id===it.id&&Date.now()-x.t<4000).slice(-200);typed.push({id:it.id,was:it.notes||'',v:e.target.value,t:Date.now()})},true);
  map.observe(()=>{clearTimeout(L.ait);L.ait=setTimeout(read,60)});read();
  if(L.aiFirst){L.aiFirst=false;open=true;panel();connect(true)}
}
const unseal=async v=>{if(!(v instanceof Uint8Array)||v.byteLength>80000)return null;try{return JSON.parse(td.decode(await L.crypt.unsealHist(v)))}catch(e){return null}};
async function read(){
  const keys=[...map.keys()],out=[];
  for(const k of keys.filter(k=>/^s[\w-]{10,30}$/.test(k)).sort().reverse().slice(0,60)){
    const s=A.clean(await unseal(map.get(k)));if(!s)continue;s.k=k;s.done=[];
    for(let i=0;i<s.ch.length;i++){const d=map.get('d'+k.slice(1)+':'+i),o=d&&await unseal(d);if(o)s.done[i]={y:!!o.y,n:A.text(o.n,40)||'Someone',t:+o.t||0}}
    out.push(s);
  }
  const o=map.get('on')&&await unseal(map.get('on'));may=o?{y:o.y===1,n:A.text(o.n,40)||'Someone',t:+o.t||0}:null;
  const had=waiting(),knew=new Set(sets.map(s=>s.k));sets=out;const n=waiting(),news=L.aiSeen?out.filter(s=>s.now&&!knew.has(s.k)):[];
  if(news.length){const s=news[0];App.toast(s.by+' (AI) changed '+(s.ch.length===1&&news.length===1?'“'+s.ch[0].x+'”':news.reduce((q,x)=>q+x.ch.length,0)+' things'),'info',6000,'See',()=>{open=true;panel()})}
  if(n>had&&L.aiSeen)App.toast((sets[0].by)+' suggests '+(n-had)+(n-had===1?' change':' changes'),'info',6000,'Review',()=>{open=true;panel()});
  L.aiSeen=true;for(const s of news)keepBoth(s);pill();panel();draw();
}
/* Notes are one text, and the last one to write it wins. When an AI adds a note in the very moment someone here is typing in
 * the same box, one of the two would be lost. Whoever is typing puts both back: what they typed, then the AI's note. */
let typed=[];
function keepBoth(s){
  if(over||H.ro())return;
  s.ch.forEach((c,i)=>{
    const add=c&&c.set.addNote,it=add&&s.done[i]&&s.done[i].y&&App.gi(c.id);if(!it)return;
    const mine=typed.filter(x=>x.id===c.id&&Date.now()-x.t<4000);if(!mine.length)return;
    const now=it.notes||'',had=new Set(mine.flatMap(x=>[x.was,x.v]).map(x=>x.replace(/\s+$/,'')));let want=null;
    const at=('\n'+now).indexOf('\n'+add);
    if(at<0)want=!now.includes(add)&&had.has(now.replace(/\s+$/,''))?A.put({notes:now},{addNote:add}).notes:null;          // theirs won
    else{const own=mine.filter(x=>!x.v.includes(add)).pop(),was=now.slice(0,Math.max(0,at-1)),rest=now.slice(at+add.length);   // the AI won
      if(own&&own.v.trim()&&own.v.replace(/\s+$/,'')!==was&&had.has(was))want=A.put({notes:own.v},{addNote:add}).notes+rest}
    if(want===null||want===now||want.length>20000)return;
    it.notes=want;H.pushNow('me');H.softPanel();
  });
}
const decide=(s,list,y)=>Promise.all(list.map(async i=>['d'+s.k.slice(1)+':'+i,await L.crypt.sealHist(te.encode(JSON.stringify({y:y?1:0,n:L.me.name,u:H.myId(),t:Date.now()})))])).then(r=>L.model.doc.transact(()=>{for(const[k,v]of r)if(!map.has(k))map.set(k,v)},'stamp'));
/* The AI button in the top bar says when something waits */
function pill(){const b=document.getElementById('btn-ai'),n=waiting();if(!b)return;b.classList.toggle('wait',!!n);b.classList.toggle('on',open);b.setAttribute('aria-expanded',open);b.textContent='';b.append(H.el('span','tg-ic','✨'),H.el('span','tg-tx',n?'Review':'AI'));if(n)b.append(H.el('span','tg-n',String(n)));
  b.dataset.tooltip=n?n+(n===1?' change':' changes')+' suggested by an AI. '+(n===1?'It waits':'They wait')+' until you accept or skip '+(n===1?'it.':'them.'):'Suggestions from an AI, and how to connect one'}

/* ── Small changes an AI makes by itself ─────────────────────────────── */
/* Only from here can this be switched: the connector has no tool for it. The time zone is for the date an AI's status change gets. */
async function allow(y){
  if(over||switching)return;switching=true;
  try{
    let tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}
    const v=await L.crypt.sealHist(te.encode(JSON.stringify({y:y?1:0,n:L.me.name,u:H.myId(),t:Date.now(),tz})));
    L.model.doc.transact(()=>map.set('on',v),'stamp');may={y,n:L.me.name,t:Date.now()};
    L.feed.note({a:'edit',c:'meta',id:'meta',x:'',f:[['AI makes small changes itself',y?'off':'on',y?'on':'off']]});L.feed.flush();
    App.toast(y?'An AI with the edit link can now make small changes itself.':'From now on an AI can only suggest.','success',4000);
  }finally{switching=false}
}
const WATCH=()=>'Set up a scheduled check that runs every [hour]. Each time, look at [ticket, page or Slack thread]. When [it is closed], use the Timeline Studio connector to set the status of [item] to [status] directly and add a short note that says where you saw it. If anything is unclear, leave a suggestion instead. Stop the check once that is done. Timeline: '+H.editLink();
function switchBox(){
  const{el,btn}=H,on=!!(may&&may.y),d=el('div','lv-ai-may'+(on?' on':'')),l=el('label'),c=el('input');c.type='checkbox';c.checked=on;c.id='lv-ai-may';c.disabled=over;
  c.onchange=async()=>{const y=c.checked;c.disabled=true;await allow(y);d.replaceWith(switchBox())};
  l.append(c,el('b','','Let an AI make small changes by itself'));d.append(l);
  d.append(el('p','','It can then set a status, progress or owner, add a note and add a link without waiting for you. Dates, removals and everything else still wait. This goes for every AI that has the edit link of this timeline. Each change is listed here and under Changes, with an undo.'));
  if(may)d.append(el('div','lv-note','Switched '+(on?'on':'off')+' by '+may.n+', '+H.ago(may.t)+'.'));
  if(on){const k=btn('lv-text','Copy a request that watches something',()=>copy(k,WATCH()));d.append(k)}
  return d;
}
const byAI=()=>sets.filter(s=>s.now);
/* One press takes an AI's own change back, now or weeks later, by anyone who can edit. What people changed after it stays. It is an edit like any other. */
async function takeBack(s,list){
  if(over||H.ro())return;
  const go=list.filter(i=>s.ch[i]&&s.done[i]&&s.done[i].y),did=[],left=new Set();if(!go.length)return;
  H.pushNow('me');
  const plan=[];for(const i of go){const c=s.ch[i],it=App.gi(c.id);if(!it){App.toast('“'+c.x+'” is not on the timeline any more, so there is nothing to undo.','info',5000);continue}
    const r=A.back(it,c);for(const k of r.left)left.add(k);if(Object.keys(r.put).length)plan.push([i,c])}
  const kept=[...left].join(' and ');
  if(!plan.length){if(kept)App.toast('Nothing was undone: the '+kept+(left.size>1?' have':' has')+' been changed again since.','info',6000);return}
  App.snap();for(const[i,c]of plan){const it=App.gi(c.id);Object.assign(it,A.back(it,c).put);did.push(i)}
  H.pushNow('me');App.refreshPanel();App.sched();
  const r=await Promise.all(did.map(async i=>['d'+s.k.slice(1)+':'+i,await L.crypt.sealHist(te.encode(JSON.stringify({y:0,n:L.me.name,u:H.myId(),t:Date.now()})))]));
  L.model.doc.transact(()=>{for(const[k,v]of r)map.set(k,v)},'stamp');
  App.toast('Undone: '+(did.length===1?'“'+s.ch[did[0]].x+'” is as it was before '+s.by+' changed it.':did.length+' changes by '+s.by+'.')+(kept?' The '+kept+(left.size>1?' have':' has')+' been changed again since, so that stays.':''),'success',5000);
}
/* The same, from the list under "Changes" */
function undoRow(row,e){
  const s=sets.find(x=>x.k===e.r&&x.now);if(!s)return;const list=s.ch.map((c,i)=>i).filter(i=>s.ch[i]&&s.ch[i].id===e.id),d=s.done[list[0]];if(!d)return;
  if(!d.y){row.append(H.el('span','lv-note','Undone by '+d.n));return}
  const b=H.btn('lv-text','Undo',async()=>{b.disabled=true;await takeBack(s,list);await read();H.closeDialog();H.histDialog()});b.setAttribute('aria-label','Undo the change of '+(e.x||'this item'));row.append(b);
}
function madeCard(s){
  const{el,btn}=H,b=el('section','lv-ai-set'),h=el('div','lv-ai-who');h.append(el('i','','✨'),el('b','',s.by+' (AI)'),el('span','',(s.who?'for '+s.who+', ':'')+H.ago(s.t)));b.append(h);if(s.sum)b.append(el('p','',s.sum));
  s.ch.forEach((c,i)=>{if(!c)return;const d=s.done[i]||{},x=el('div','lv-ai-c made'+(d.y?'':' done')),t=el('div','lv-ai-t');t.append(el('em','',d.y?'Changed':'Undone'),el('b','',c.x));x.append(t);lay(x,c,s);
    const y=el('div','lv-ai-why',c.why);if(c.src)y.append(el('small','',c.src));x.append(y);
    const q=el('div','lv-ai-b');q.append(d.y?btn('btn btn-secondary','Undo',e=>{e.stopPropagation();takeBack(s,[i])}):el('span','lv-note','Undone by '+(d.n||'someone')));x.append(q);
    x.onclick=()=>{const it=App.gi(c.id);if(it)App._scrollItemClear(it)};b.append(x)});
  return b;
}
/* What a change sets, a line for each */
function lay(x,c,s){
  const el=H.el;for(const[l,a,v,col,url]of rows(c,s)){const r=el('div','lv-ai-v'),val=(tag,q)=>{const n=el(tag);if(col&&/^#[0-9a-f]{6}$/i.test(q)){const k=el('i','lv-ai-sw');k.style.background=q;n.append(k)}n.append(q);return n};
    if(l)r.append(el('span','',l));if(a!==undefined)r.append(val('s',a),' → ');r.append(val('strong',v));if(url)r.append(el('code','',url));x.append(r)}
}

/* ── In plain words ──────────────────────────────────────────────────── */
const KINDS={lane:'lane',sub:'sub-lane',hol:'holiday',set:'setting',view:'saved view'};
const LABEL={name:'Name',startDate:'Start',endDate:'End',date:'Date',owner:'Owner',status:'Status',progress:'Progress',swimlaneId:'Lane',subSwimId:'Sub-lane'};
const LOOK=Object.fromEntries(A.LOOKS.map(f=>[f.k,f]));
const subOf=id=>{for(const l of App.proj.swimlanes)for(const x of l.subSwimlanes||[])if(x.id===id)return{l,x}};
/* Anything a change can point to: on the timeline, or new in the same set of suggestions */
const there=id=>{const l=App.gs(id)||(subOf(id)||{}).x||App.gi(id);return l?l.name||'an unnamed one':''};
const coming=(s,id)=>s?s.ch.findIndex(c=>c&&c.a==='add'&&c.id===id):-1;
const nameOf=(s,id)=>there(id)||(coming(s,id)>=0?s.ch[coming(s,id)].x:'one that is gone');
const listOf=(s,v)=>v.length?v.map(id=>nameOf(s,id)).join(', '):'nothing';
const depSay=(s,d)=>nameOf(s,d.id)+({FS:'',SS:', starting together',FF:', ending together',SF:', ending when it starts'}[d.type])+(d.lag?', '+Math.abs(d.lag)+(Math.abs(d.lag)===1?' day ':' days ')+(d.lag>0?'later':'earlier'):'');
const say=(k,v,s)=>{
  if(k==='swimlaneId'||k==='subSwimId'||k==='laneId')return v?nameOf(s,v):'none';
  if(k==='status')return((App.proj.statusDefs||[]).find(x=>x.id===v)||{}).name||'none';
  if(k==='progress')return(v||0)+'%';
  if(LOOK[k])return plain(LOOK[k],v);
  return H.niceVal(v==null?'':String(v));
};
const plain=(f,v,s)=>{if(f.item)return v?nameOf(s,v):'off';if(typeof v==='boolean')return v?'yes':'no';if(f.k==='fontSize'&&!v)return'usual';if(v===''||v==null)return f.k==='vLine'?'none':f.k==='wmDate'?'today':'usual';return f.t===undefined?String(v):f.k&&/^(timelineStart|timelineEnd|wmDate)$/.test(f.k)?H.niceVal(v):String(f.t.out(v))};
/* One change as rows: [label, old value (undefined for something new), new value, is it a color?] */
function rows(c,s){
  const r=[],w=c.was,v=c.set,old=c.a!=='add',row=(l,a,b,col)=>r.push([l,old?a:undefined,b,col]),after=x=>x?'below '+nameOf(s,x):'first';
  if(c.k==='set'){const f=A.SET[c.id];row('',plain(f,w.v===undefined?f.def:w.v,s),plain(f,v.v,s),f.t.color);return r}
  if(c.k==='hol'){if(v.name!==undefined&&old)row('Name',w.name,v.name);if(v.start)row('Start',H.niceVal(w.start||''),H.niceVal(v.start));if(v.end&&(old||v.end!==v.start))row('End',H.niceVal(w.end||''),H.niceVal(v.end));if(v.skip!==undefined)row('Work days',w.skip?'skip it':'don\'t skip it',v.skip?'skip it':'don\'t skip it');return r}
  if(c.k==='view'){if(v.name!==undefined&&old)row('Name',w.name,v.name);if(v.hide&&(old||v.hide.length))row('Hides',listOf(s,w.hide||[]),listOf(s,v.hide));if(v.shrink&&(old||v.shrink.length))row('Shrinks',listOf(s,w.shrink||[]),listOf(s,v.shrink));return r}
  if(c.k){if(v.name!==undefined&&old)row('Name',w.name,v.name);if(v.laneId)row('In lane','',nameOf(s,v.laneId));if(v.color)row('Color',w.color,v.color,true);if(v.owner!==undefined&&(old||v.owner))row('Owner',w.owner||'none',v.owner||'none');if(v.after!==undefined)row('Position',after(w.after),after(v.after));return r}
  for(const k in LABEL)if(v[k]!==undefined&&(old||k!=='name'))row(LABEL[k],say(k,w[k],s),say(k,v[k],s));
  for(const d of v.addDeps||[]){const o=(w.addDeps||[]).find(x=>x.id===d.id);r.push(['Comes after',o?depSay(s,o):undefined,depSay(s,d)])}
  for(const d of v.delDeps||[])r.push(['Comes after',nameOf(s,d),'no longer']);
  if(v.notes!==undefined)row('Notes',w.notes||'none',v.notes||'none');
  if(v.addNote)r.push(['Note',undefined,v.addNote]);
  if(v.delLink)r.push(['Link',v.delLink.name,'taken off']);
  if(v.addLink)r.push(['Link',undefined,v.addLink.name,false,v.addLink.url]);
  for(const f of A.LOOKS)if(v[f.k]!==undefined)row(f.l,plain(f,w[f.k]===undefined?f.def:w[f.k]),plain(f,v[f.k]),f.t.color);
  return r;
}

/* What stands in the way, or what the person should know first. stop: it can't be done as written.
 * going: ids of new things that are being accepted in the same go. */
const same=(a,b)=>String(a==null?'':a).toLowerCase()===String(b==null?'':b).toLowerCase();
const holAt=c=>(App.proj.holidays||[]).find(h=>h.name===c.was.name&&h.start===c.was.start);
const viewAt=id=>(App.proj.views||[]).find(v=>v.id===id);
const ownerName=o=>o.ownerId?((App.proj.people||{})[o.ownerId]||{}).name||'':'';
function check(c,s,going){
  const v=c.set,w=c.was,stop=m=>({stop:true,m});
  /* anything it points to that isn't there (yet) */
  for(const id of[v.swimlaneId,v.subSwimId,v.laneId,c.k==='set'&&A.SET[c.id].item&&v.v,...(v.addDeps||[]).map(d=>d.id)])if(id&&!there(id)&&!(going&&going.has(id))){
    const i=coming(s,id);if(i<0||s.done[i]&&s.done[i].y)return stop(id===v.swimlaneId?'Its lane has been deleted.':id===v.subSwimId||id===v.laneId?'The lane it belongs in is gone.':'The item it points to is gone.');
    return stop(s.done[i]?'It needs “'+s.ch[i].x+'”, which was skipped.':'Accept “'+s.ch[i].x+'” first.')}
  const moved=(l,now,k)=>l+' is now '+k(now),out=[];
  if(c.k==='set'){const f=A.SET[c.id],now=A.at(App.proj,f);if(!same(now,w.v)&&!same(now,v.v))out.push('it is now '+plain(f,now,s))}
  else if(c.k==='hol'){
    if(c.a==='add')return(App.proj.holidays||[]).some(h=>h.name===v.name&&h.start===v.start)?stop('This holiday is already on the timeline.'):null;
    const h=holAt(c);if(!h)return stop('This holiday is not on the timeline any more.');
    if(!same(h.end||h.start,w.end))out.push('it now ends '+H.niceVal(h.end||h.start));
  }else if(c.k==='view'){
    const x=viewAt(c.id);if(c.a==='add')return x||(App.proj.views||[]).some(q=>same(q.name,v.name))?stop('There already is a view with this name.'):(App.proj.views||[]).length>=App._MAX_VIEWS?stop('A timeline can have '+App._MAX_VIEWS+' saved views at most.'):null;
    if(!x)return stop('This view is gone.');
    if(w.name!==undefined&&!same(x.name,w.name))out.push(moved('name',x.name,String));
    const l=A.viewLists(x);for(const k of['hide','shrink'])if(w[k]&&[...w[k]].sort().join()!==[...l[k]].sort().join()&&k in v){out.push('the view has been saved again');break}
  }else if(c.k){
    const o=c.k==='lane'?App.gs(c.id):(subOf(c.id)||{}).x;if(c.a==='add')return o?stop('It is already on the timeline.'):null;
    if(!o)return stop('It is not on the timeline any more.');if(c.a==='del'&&c.k==='lane'&&App.proj.swimlanes.length<2)return stop('A timeline needs at least one lane.');
    if(w.name!==undefined&&!same(o.name,w.name)&&!same(o.name,v.name))out.push(moved('name',o.name,String));
    if(w.color!==undefined&&!same(o.color,w.color)&&!same(o.color,v.color))out.push(moved('color',o.color,String));
    if(w.owner!==undefined&&!same(ownerName(o),w.owner)&&!same(ownerName(o),v.owner))out.push(moved('owner',ownerName(o)||'none',String));
  }else{
    const it=App.gi(c.id);if(c.a==='add')return it?stop('It is already on the timeline.'):null;
    if(!it)return stop('This item is not on the timeline any more.');
    for(const k in w){
      if(k==='addDeps'){for(const d of w.addDeps){const n=(it.deps||[]).map(A.dep).find(x=>x.id===d.id);if(!n||n.type!==d.type||n.lag!==d.lag){out.push('what it comes after has changed');break}}continue}
      const f=LOOK[k],now=f?A.at(it,f):it[k];if(!f&&!LABEL[k]&&k!=='notes'||same(now,w[k])||same(now,v[k]))continue;
      out.push(k==='notes'?'the notes have been edited':moved((f?f.l:LABEL[k]).toLowerCase(),now,x=>say(k,x,s)));
    }
    if((v.delDeps||[]).some(d=>!(it.deps||[]).some(x=>App.depId(x)===d)))out.push('it no longer comes after all of these');
    if((v.addDeps||[]).some(d=>App.hasCycle(it.id,d.id)))return stop('It would come after itself, in a circle.');
  }
  return out.length?{m:'Changed since the AI read it: '+out.join(', ')+'.'}:null;
}

/* ── Putting a suggestion into the timeline ──────────────────────────── */
const dropItems=ids=>{const P=App.proj;P.items=P.items.filter(i=>!ids.has(i.id));for(const i of P.items)if((i.deps||[]).some(d=>ids.has(App.depId(d))))i.deps=i.deps.filter(d=>!ids.has(App.depId(d)))};
const place=(arr,o,after)=>{const i=arr.indexOf(o);if(i>=0)arr.splice(i,1);const j=after?arr.findIndex(x=>x.id===after):-1;arr.splice(after===''?0:j<0?arr.length:j+1,0,o)};
/* dry: only working out what would happen, on a copy */
const DO={
  lane(c,dry){
    const P=App.proj,s=c.set;let l=App.gs(c.id);
    if(c.a==='del'){dropItems(new Set(P.items.filter(i=>i.swimlaneId===c.id).map(i=>i.id)));P.swimlanes=P.swimlanes.filter(x=>x.id!==c.id);return}
    if(c.a==='add'){l={id:c.id,name:s.name,color:s.color||'#2C5F7C',height:120,subSwimlanes:[],collapsed:'expanded',fontSize:0,links:[]};P.swimlanes.push(l)}
    if(s.name)l.name=s.name;if(s.color)l.color=s.color;own(l,s,dry);if(s.after!==undefined)place(P.swimlanes,l,s.after);
  },
  sub(c,dry){
    const P=App.proj,s=c.set;let q=subOf(c.id),l=q?q.l:App.gs(s.laneId);
    if(c.a==='del'){l.subSwimlanes=l.subSwimlanes.filter(x=>x.id!==c.id);const to=l.subSwimlanes[0];P.items.forEach(i=>{if(i.subSwimId===c.id)i.subSwimId=to?to.id:''});return}
    const subs=l.subSwimlanes||(l.subSwimlanes=[]);let x=q&&q.x;
    if(c.a==='add'){
      /* the first sub-lane of a lane: what is in the lane already gets one of its own, as when adding one by hand */
      const loose=P.items.filter(i=>i.swimlaneId===l.id&&!i.subSwimId);
      if(!subs.length&&loose.length){const d={id:'d'+c.id,name:l.name+' (Default)',height:0,collapsed:'expanded',spare:true};subs.push(d);loose.forEach(i=>i.subSwimId=d.id)}
      x={id:c.id,name:s.name,height:0,collapsed:'expanded',fontSize:0,links:[]};subs.push(x);
    }
    if(s.name)x.name=s.name;own(x,s,dry);if(s.after!==undefined)place(subs,x,s.after);
  },
  hol(c){
    const P=App.proj,s=c.set;let h=c.a==='add'?null:holAt(c);if(!P.holidays)P.holidays=[];
    if(c.a==='del')P.holidays=P.holidays.filter(x=>x!==h);
    else{if(!h){h={};P.holidays.push(h)}if(s.name)h.name=s.name;if(s.start)h.start=s.start;if(s.end)h.end=s.end;if(!h.end||h.end<h.start)h.end=h.start;if(s.skip!==undefined)h.schedAround=s.skip;
      P.holidays.sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)}
    App._recalcNonWorkingDays();
  },
  set(c,dry){const f=A.SET[c.id],P=App.proj;if(f.put)f.put(P,c.set.v);else P[f.k]=c.set.v;if(c.id==='skip_weekends_and_holidays')App._recalcNonWorkingDays();if(c.id==='scheduling')App.runSchedule();if(c.id==='theme'&&!dry)App.applyTheme()},
  view(c){
    const P=App.proj,s=c.set,vs=P.views||(P.views=[]);let v=viewAt(c.id);
    if(c.a==='del'){P.views=vs.filter(x=>x!==v);return}
    if(!v){v={id:c.id,name:s.name,created:Date.now(),slStates:{}};vs.push(v)}else v.modified=Date.now();
    if(s.name)v.name=s.name;
    if(s.hide||s.shrink){const w=A.viewLists(v),hide=s.hide||w.hide,shrink=s.shrink||w.shrink;v.slStates={};
      for(const l of P.swimlanes){const e=v.slStates[l.id]={};if(hide.includes(l.id))e.c='collapsed';else if(shrink.includes(l.id))e.c='minimized';for(const x of l.subSwimlanes||[])if(shrink.includes(x.id))(e.subs||(e.subs={}))[x.id]='minimized'}}
  },
  item(c){
    const s=c.set,P=App.proj,isNew=App._new(),work=it=>P.scheduleAroundNonWorking&&(isNew||(it.durMode||'cal')==='work');
    const len=it=>{it.duration=Math.max(1,work(it)?App._countWorkingDays(it.startDate,U.addDays(it.endDate,1)):U.days(it.startDate,it.endDate)+1)};
    if(c.a==='del'){dropItems(new Set([c.id]));return}
    let it;
    if(c.a==='add'){
      const from=s.startDate||s.date,to=s.endDate||s.date,far=U.addDays(to,21),near=U.addDays(from,-21);let row=0;
      const busy=r=>P.items.some(i=>i.swimlaneId===s.swimlaneId&&(i.subSwimId||'')===(s.subSwimId||'')&&(i.subRow||0)===r&&(i.startDate||i.date)<=far&&(i.endDate||i.date)>=near);
      while(row<30&&busy(row))row++;
      it={id:c.id||U.id(),type:s.type,name:s.name,swimlaneId:s.swimlaneId,subSwimId:s.subSwimId||'',subRow:row,color:COLORS[P.items.length%COLORS.length],iconType:'triangle',labelPosition:'right',showDate:true,showDuration:false,showOwner:false,durationFmt:'days',showStartDate:false,showEndDate:false,textColor:'',edgeTextColor:'',dateFormat:'',deps:[],progress:0,pinned:App._startPinned(),hidden:false,duration:null,fontSize:0,owner:'',notes:'',status:'',statusDate:'',vLine:{enabled:false,style:'dashed',color:'#999999',direction:'both',extent:'swim'},links:[]};
      if(s.type==='task'){it.startDate=s.startDate;it.endDate=s.endDate;it.durMode=isNew?'work':s.durMode||'cal';len(it)}else it.date=s.date;
      P.items.push(it);
    }else{it=App.gi(c.id);if(!it)return}
    for(const k of['name','owner','progress','swimlaneId','subSwimId','notes'])if(s[k]!==undefined)it[k]=s[k];
    const subs=(App.gs(it.swimlaneId)||{}).subSwimlanes||[];if(it.subSwimId&&!subs.some(x=>x.id===it.subSwimId))it.subSwimId='';if(!it.subSwimId&&subs.length)it.subSwimId=subs[0].id;
    for(const f of A.LOOKS)if(s[f.k]!==undefined&&(!f.only||f.only===it.type)){
      if(f.k==='vLine')it.vLine={style:'dashed',color:'#999999',direction:'both',...(it.vLine||{}),enabled:!!s.vLine,extent:s.vLine||(it.vLine||{}).extent||'swim'};
      else if(f.k==='durMode'){if(c.a==='edit'&&!isNew){it.durMode=s.durMode;it.endDate=App._calcEndDate(it)}}
      else if(f.k==='pinned')App._setPin([it],s.pinned);
      else it[f.k]=s[f.k]}
    if(s.status!==undefined){it.status=s.status;it.statusDate=s.status?U.iso(new Date()):''}
    if(it.type==='task'){if(s.startDate||s.endDate){if(s.startDate)it.startDate=s.startDate;if(s.endDate)it.endDate=s.endDate;if(it.endDate<it.startDate)it.endDate=it.startDate;len(it)}}else if(s.date)it.date=s.date;
    if(s.addNote)it.notes=(it.notes?it.notes.replace(/\s+$/,'')+'\n':'')+s.addNote;
    if(s.delLink)it.links=(it.links||[]).filter(k=>k.url!==s.delLink.url);
    if(s.addLink&&(it.links||(it.links=[])).length<A.MAX.links&&!it.links.some(k=>k.url===s.addLink.url))it.links.push({...s.addLink});
    if(s.delDeps)it.deps=(it.deps||[]).filter(d=>!s.delDeps.includes(App.depId(d)));
    for(const d of s.addDeps||[])if(App.gi(d.id)&&!App.hasCycle(it.id,d.id)){const l=it.deps||(it.deps=[]),i=l.findIndex(x=>App.depId(x)===d.id);if(i>=0)l[i]={...d};else l.push({...d})}
    /* a date it was given and an item that follows its links: it starts no earlier than that day */
    if(s.startDate||s.endDate||s.date){if(!s.startDate&&s.endDate&&App._follows(it))it.startDate=App._net().get(it.id)?.a||it.startDate;App._follow([it.id],true)}
  },
};
function own(o,s,dry){if(s.owner===undefined||dry)return;if(s.owner)o.ownerId=H.personFor(s.owner);else delete o.ownerId}
/* New things first, so that the rest can use them; what is taken away last */
const ORDER=c=>c.a==='del'?(c.k?c.k==='view'?9:8:7):{lane:0,sub:1,hol:2,set:3,view:6}[c.k]??(c.a==='add'?4:5);
function run(list,dry){
  [...list].sort((a,b)=>ORDER(a)-ORDER(b)).forEach(c=>DO[c.k||'item'](c,dry));
  for(const l of App.proj.swimlanes)for(const x of[...l.subSwimlanes||[]])if(x.spare){delete x.spare;if(!App.proj.items.some(i=>i.subSwimId===x.id))l.subSwimlanes=l.subSwimlanes.filter(q=>q!==x)}
}
/* What else would change: the list is carried out on a copy with the app's own rules, and compared */
const MOVES=['startDate','endDate','date','addDeps','delDeps','durMode','pinned','swimlaneId'];
const canMove=c=>c.k?c.k==='hol'||c.k==='set'&&A.SET[c.id].heavy||c.k==='sub'&&c.a!=='edit'||c.k==='lane'&&c.a==='del':c.a==='del'||MOVES.some(k=>k in c.set);
function effects(list){
  const none={moved:[],lost:[],cut:[],late:[],sub:[]};if(!list.some(canMove))return none;
  const was=App.proj,old=new Map(was.items.map(i=>[i.id,i])),mine=new Map(),before=App.getViolatedDepIds();
  for(const c of list)if(!c.k&&c.id){const m=mine.get(c.id);mine.set(c.id,m?{a:c.a==='del'?'del':m.a,set:{...m.set,...c.set}}:c)}
  try{
    App.proj=U.deep(was);run(list,true);App.runSchedule();
    const r=none,now=new Map(App.proj.items.map(i=>[i.id,i]));
    for(const[id,o]of old){
      const n=now.get(id),c=mine.get(id);if(!n){if(!c||c.a!=='del')r.lost.push({id,name:o.name});continue}
      const want=k=>c&&c.set[k]||o[k];
      if(o.type==='task'?n.startDate!==want('startDate')||n.endDate!==want('endDate'):n.date!==want('date'))r.moved.push({id,name:o.name,self:!!c,s:n.startDate||n.date,e:n.endDate||n.date,from:want(o.type==='task'?'startDate':'date'),to:want(o.type==='task'?'endDate':'date')});
      const gone=(o.deps||[]).map(App.depId).filter(d=>old.has(d)&&!now.has(d));if(gone.length)r.cut.push({id,name:o.name});
      if((o.subSwimId||'')!==(n.subSwimId||'')&&!(c&&(c.set.subSwimId!==undefined||c.set.swimlaneId)))r.sub.push({id,name:o.name,to:(subOf(n.subSwimId)||{x:{}}).x.name||''});
    }
    for(const c of list)if(!c.k&&c.a==='add'&&c.id){const n=now.get(c.id);if(n&&((n.startDate||n.date)!==(c.set.startDate||c.set.date)||(n.endDate||n.date)!==(c.set.endDate||c.set.date)))r.moved.push({id:c.id,name:n.name,self:true,s:n.startDate||n.date,e:n.endDate||n.date,from:c.set.startDate||c.set.date,to:c.set.endDate||c.set.date})}
    if(!App._auto()||App._new())for(const id of App.getViolatedDepIds())if(!before.has(id)&&now.has(id))r.late.push({id,name:now.get(id).name});
    return r;
  }catch(e){return none}finally{App.proj=was}
}
const cutList=(a,f)=>a.slice(0,5).map(f).join(', ')+(a.length>5?' and '+(a.length-5)+' more':'');
const n1=(n,w)=>n+' '+w+(n===1?'':'s');
/* The same in words. Red lines are losses. */
function effectSay(x){
  const r=[],q=i=>'“'+i.name+'”',when=i=>i.s!==i.from?H.niceVal(i.from)+' → '+H.niceVal(i.s):'ends '+H.niceVal(i.to)+' → '+H.niceVal(i.e),self=x.moved.filter(i=>i.self),rest=x.moved.filter(i=>!i.self);
  if(x.lost.length)r.push(['Also removes '+n1(x.lost.length,'item')+': '+cutList(x.lost,q)+'.',true]);
  if(x.cut.length)r.push([cutList(x.cut,q)+(x.cut.length===1?' loses':' lose')+' what '+(x.cut.length===1?'it comes':'they come')+' after.',true]);
  if(rest.length)r.push(['Also moves '+n1(rest.length,'item')+': '+cutList(rest,i=>q(i)+' ('+when(i)+')')+'.']);
  for(const i of self.slice(0,5))r.push([(self.length>1||x.many?q(i):'It')+' would run '+(i.s===i.e?'on '+H.niceVal(i.s):H.niceVal(i.s)+' to '+H.niceVal(i.e))+', because of '+(App._auto()||x.auto?'what it comes after':'how its days are counted')+'.']);
  if(x.sub.length)r.push([cutList(x.sub,q)+(x.sub.length===1?' goes':' go')+(x.sub[0].to?' into the sub-lane “'+x.sub[0].to+'”.':' into the lane itself.')]);
  if(x.late.length)r.push([cutList(x.late,q)+' would start too early: what '+(x.late.length===1?'it comes':'they come')+' after is not done by then.']);
  return r;
}
/* Accept these. Each one is looked at again first; what can't be done any more is left waiting. */
function ready(s,list){
  const going=new Set(list.map(i=>s.ch[i]).filter(c=>c&&c.a==='add').map(c=>c.id));let go=list.filter(i=>s.ch[i]&&!s.done[i]);
  for(let n=-1;n!==go.length;){n=go.length;go=go.filter(i=>{const c=s.ch[i],ok=!(check(c,s,going)||{}).stop;if(!ok)going.delete(c.id);return ok})}
  return go;
}
async function accept(s,list){
  if(over)return;
  const go=ready(s,list);if(!go.length)return;
  for(const[k,what]of[[undefined,'items'],['lane','swimlanes']])if(App._LICENSING_ENABLED&&go.some(i=>s.ch[i].a==='add'&&s.ch[i].k===k)&&!App._checkLimit(what)){App._limitToast(what);return}
  App.snap();run(go.map(i=>s.ch[i]));
  if(App.proj.autoRange)App.autoRange();
  L.feed.via=s.by;try{H.pushNow('me')}finally{L.feed.via=''}
  App.sel=[];App.closePanel();App.sched();await decide(s,go,true);
  App.toast(go.length===1?'Accepted: '+s.ch[go[0]].x:'Accepted '+go.length+' changes. Undo takes them all back.','success',3500);
}

/* ── Panel ───────────────────────────────────────────────────────────── */
/* The button goes by what is on the screen, so it can't end up doing nothing. A double click opens, it doesn't open and close. */
let opened=0;
function toggle(){
  if(over){App.toast('This timeline isn\'t live here any more, so an AI can\'t suggest changes to it.','info',5000);return}
  const there=!!document.getElementById('lv-ai');if(there&&Date.now()-opened<500)return;open=!there;if(open)opened=Date.now();panel()}
let sig={};  // what each open change looked like when it was drawn, to see when that is no longer right
let fx={};   // what each open change would also do, for the marks on the timeline
function panel(){
  let p=document.getElementById('lv-ai');pill();
  document.documentElement.classList.toggle('lv-ai-on',open);
  if(!open){if(p)p.remove();draw();return}
  const top=p?p.scrollTop:0,was=p;fx={};sig={};
  const{el,btn}=H;p=el('aside','lv-ai');p.id='lv-ai';p.setAttribute('aria-label','Suggestions from an AI');
  const h=el('div','lv-ai-h');h.append(el('b','','Suggestions'),btn('modal-close','×',()=>{open=false;panel()}));p.append(h);
  const cur=sets.filter(s=>s.ch.some((c,i)=>c&&!s.done[i])),old=sets.filter(s=>!cur.includes(s)&&!s.now),made=byAI();
  if(!cur.length)p.append(el('p','lv-ai-none',sets.some(s=>!s.now)?'All done. Nothing is waiting.':'Nothing here yet. When an AI suggests changes, you accept or skip them here.'));
  if(!cur.length)p.append(asking());
  for(const s of cur)p.append(safeCard(s));
  p.append(switchBox());
  if(made.length){p.append(el('div','lv-h lv-h2','Changed by an AI'));for(const s of made.slice(0,6))p.append(madeCard(s));if(made.length>6)p.append(el('div','lv-note','Older ones are under Changes.'))}
  if(old.length){p.append(el('div','lv-h lv-h2','Earlier'));for(const s of old.slice(0,8)){const y=s.done.filter(d=>d&&d.y).length,n=s.done.filter(d=>d&&!d.y).length;const r=el('div','lv-note');r.append(el('b','',s.by),': '+(s.sum||'')+' ('+y+' accepted, '+n+' skipped)');p.append(r)}}
  if(cur.length){const f=el('div','lv-ai-f');f.append(btn('lv-text','Ask for more, or connect another AI',()=>connect()));p.append(f)}
  if(was)was.remove();document.body.append(p);p.scrollTop=top;draw();
}
/* A list that can't be drawn in full still shows, with what it is about and a way on. Never a button that does nothing. */
function safeCard(s){
  try{return card(s)}catch(e){
    console.error('Suggestions could not be shown in full',e);
    const{el,btn}=H,b=el('section','lv-ai-set'),h=el('div','lv-ai-who'),left=s.ch.map((c,i)=>i).filter(i=>s.ch[i]&&!s.done[i]),u=el('ul','lv-ai-plain'),r=el('div','lv-ai-b');
    h.append(el('i','','✨'),el('b','',s.by),el('span','',H.ago(s.t)));b.append(h);if(s.sum)b.append(el('p','',s.sum));
    b.append(el('div','lv-ai-w','These suggestions can\'t be shown in full. Reload the page. If that doesn\'t help, skip them and ask your AI again.'));
    for(const i of left){const c=s.ch[i];u.append(el('li','',({edit:'Change ',add:'Add ',del:'Remove '}[c.a])+(c.k?KINDS[c.k]+' ':'')+(c.x||'')+(c.why?': '+c.why:'')))}
    r.append(btn('btn btn-secondary','Reload',()=>location.reload()),btn('lv-text','Skip these',()=>decide(s,left,false)));b.append(u,r);return b;
  }
}
/* Taking something away, changing how dates are worked out, or changing what someone else has changed since is never part of "accept all" */
function together(s,left){const go=ready(s,left.filter(i=>!A.alone(s.ch[i]))),going=new Set(go.map(i=>s.ch[i]).filter(c=>c.a==='add').map(c=>c.id));return go.filter(i=>!check(s.ch[i],s,going))}
const lines=(b,a)=>{for(const red of[true,false]){const q=a.filter(x=>!!x[1]===red);if(q.length){const d=H.el('div','lv-ai-x'+(red?' red':''));for(const[t]of q)d.append(H.el('div','',t));b.append(d)}}};
function card(s){
  const{el,btn}=H,b=el('section','lv-ai-set'),left=s.ch.map((c,i)=>i).filter(i=>s.ch[i]&&!s.done[i]);
  const h=el('div','lv-ai-who');h.append(el('i','','✨'),el('b','',s.by),el('span','',(s.who?'for '+s.who+', ':'')+H.ago(s.t)));b.append(h);
  if(s.sum)b.append(el('p','',s.sum));
  const all=together(s,left),row=el('div','lv-ai-all');
  if(left.length>1){
    if(all.length)row.append(btn('btn btn-primary','Accept '+(all.length===left.length?'all '+all.length:all.length),()=>accept(s,all)));row.append(btn('btn btn-secondary','Skip all',()=>decide(s,left,false)));b.append(row);
    if(all.length>1)lines(b,effectSay({...effects(all.map(i=>s.ch[i])),many:true}));
    if(all.length<left.length)b.append(el('div','lv-note',left.length-all.length+(left.length-all.length===1?' needs':' need')+' a look of its own.'));
  }
  for(let i=0;i<s.ch.length;i++){
    const c=s.ch[i];if(!c)continue;const d=s.done[i],x=el('div','lv-ai-c '+c.a+(d?' done':'')),w=d?null:check(c,s),t=el('div','lv-ai-t');
    t.append(el('em','',{edit:'Change',add:'Add',del:'Remove'}[c.a]+(c.k?' '+KINDS[c.k]:'')),el('b','',(c.k==='sub'?(subOf(c.id)||{x:{}}).x.name:c.k==='lane'?(App.gs(c.id)||{}).name:'')||(c.k==='sub'&&c.set.name)||c.x||c.set.name||''));x.append(t);
    if(!d){
      lay(x,c,s);
      const y=el('div','lv-ai-why',c.why);if(c.src)y.append(el('small','',c.src));x.append(y);
      if(w)x.append(el('div','lv-ai-w',w.m));
      sig[s.k+':'+i]=JSON.stringify([w]);
      if(!w||!w.stop){const e=fx[s.k+':'+i]=effects([c]);sig[s.k+':'+i]=JSON.stringify([w,e]);lines(x,effectSay({...e,auto:c.k==='set'&&c.set.v==='scheduled'}))}
      const q=el('div','lv-ai-b'),ok=btn('btn '+(c.a==='del'?'btn-danger':'btn-secondary'),c.a==='del'?'Remove it':'Accept',e=>{e.stopPropagation();accept(s,[i])});ok.disabled=!!(w&&w.stop);
      q.append(ok,btn('lv-text','Skip',e=>{e.stopPropagation();decide(s,[i],false)}));x.append(q);
      x.onmouseenter=()=>{hover=s.k+':'+i;draw()};x.onmouseleave=()=>{hover='';draw()};
      x.onclick=()=>{const it=!c.k&&c.id&&App.gi(c.id);if(it)App._scrollItemClear(it)};
    }else x.append(el('div','lv-note',(d.y?'Accepted by ':'Skipped by ')+d.n));
    b.append(x);
  }
  return b;
}

/* ── On the timeline: where things would go ──────────────────────────── */
let wt;
/* Someone may change the timeline while the list is open: keep the warnings and the effects right */
function recheck(){
  clearTimeout(wt);wt=setTimeout(()=>{if(!open)return;
    for(const s of sets)for(let i=0;i<s.ch.length;i++){const c=s.ch[i];if(!c||s.done[i])continue;const w=check(c,s),now=JSON.stringify(w&&w.stop?[w]:[w,effects([c])]);if(sig[s.k+':'+i]!==undefined&&now!==sig[s.k+':'+i]){panel();return}}},250);
}
function draw(){try{marks()}catch(e){console.error('Suggestions could not be marked on the timeline',e)}}   // it runs inside the app's own drawing, which must go on
function marks(){
  if(open)recheck();
  const body=App.$.tl_body;body.querySelectorAll('.lv-gh,.lv-gm').forEach(n=>n.remove());
  if(!open||L.look||App._presMode||App.view==='data')return;
  const day=v=>Date.UTC(+v.slice(0,4),+v.slice(5,7)-1,+v.slice(8,10))/864e5,X=v=>H.dayToX(day(v)),node=id=>body.querySelector('.tl-item[data-iid="'+CSS.escape(id)+'"]');
  const mark=(n,on,del)=>n.append(H.el('div','lv-gm'+(on?' on':'')+(del?' del':'')));
  const ghost=(n,it,from,to,on)=>{const g=H.el('div','lv-gh'+(on?' on':'')+(it.type==='task'?'':' ms')),x0=it.type==='task'?X(it.startDate):X(it.date);
    g.style.left=(X(from)-x0)+'px';if(it.type==='task')g.style.width=Math.max(8,X(U.addDays(to,1))-X(from))+'px';g.append(H.el('span','',H.niceVal(it.type==='task'?to:from)));n.append(g)};
  for(const s of sets)s.ch.forEach((c,i)=>{
    if(!c||s.done[i])return;const on=hover===s.k+':'+i;
    if(on&&fx[hover]){for(const x of fx[hover].lost){const n=node(x.id);if(n)mark(n,true,true)}for(const x of fx[hover].moved)if(!x.self){const n=node(x.id),it=App.gi(x.id);if(n&&it){mark(n,true);ghost(n,it,x.s,x.e,true)}}}
    if(c.k||c.a==='add')return;const n=node(c.id),it=App.gi(c.id);if(!n||!it)return;   // someone may just have deleted it
    mark(n,on,c.a==='del');
    const from=c.set.startDate||(c.set.endDate&&it.startDate)||c.set.date,to=c.set.endDate||(c.set.startDate&&it.endDate)||c.set.date;if(from)ghost(n,it,from,to,on);
  });
}

/* ── Setting it up ───────────────────────────────────────────────────── */
const enc=encodeURIComponent;
/* Codex has no link that adds a connector, only one that starts a chat with text in it. So Codex is asked to add it,
   and asks the person before it changes its own settings. */
const codex=t=>'codex://new?prompt='+enc(t);
const setup=()=>'Add the Timeline Studio connector to my Codex settings. Run this command:\n\ncodex mcp add timeline-studio --url '+CONNECTOR+'\n\nIf that command is not available, add these two lines to config.toml in my Codex home folder (usually ~/.codex) and leave everything else in it as it is:\n\n[mcp_servers.timeline-studio]\nurl = "'+CONNECTOR+'"\n\nIf timeline-studio is already there, only correct its address. Then tell me to restart the app.';
/* A link to an app, not a page: without leaving this one */
const launch=(u,app)=>{if(/^https:/.test(u)){window.open(u,'_blank','noopener');return}
  const a=H.el('a');a.href=u;a.style.display='none';document.body.append(a);a.click();a.remove();
  /* The browser doesn't say when no app answers, so a page that is still in front says what to do */
  setTimeout(()=>{if(document.visibilityState==='visible'&&document.hasFocus())App.toast('Did '+app+' not open? It has to be installed on this computer. Otherwise use Copy and paste it there.','info',9000)},2500)};
/* Copy, or where the browser doesn't allow it, show the text ready to copy */
async function copy(b,text,box){
  const t=b.textContent;try{await navigator.clipboard.writeText(text);b.textContent='Copied';setTimeout(()=>{b.textContent=t},1800);return}catch(e){}
  if(box){box.select();App.toast('Your browser didn\'t allow copying. Press Ctrl+C to copy the marked text.','info',5000);return}
  const{b:d,f}=H.dialog('Copy this'),a=H.el('textarea','form-input lv-ai-ask');a.rows=8;a.readOnly=true;a.value=text;d.append(H.el('p','','Your browser didn\'t allow copying. The text is marked: press Ctrl+C.'),a);f.append(H.btn('btn btn-secondary','Done',H.closeDialog));a.focus();a.select();
}
const request=()=>'Update my live timeline from the latest messages in [Slack channel, document or email]. Use the Timeline Studio connector, don\'t open the link in a browser. Timeline: '+H.editLink();
/* In the panel when nothing waits: the next request */
function asking(){
  const{el,btn}=H,d=el('div','lv-ai-next'),c=btn('btn btn-secondary','Copy the request',()=>copy(c,request())),r=el('div','lv-ai-b');
  r.append(c,btn('btn btn-secondary','Open in Codex',()=>launch(codex(request()),'Codex')));
  d.append(el('b','','Ask for changes'),el('p','','Paste the request into your AI\'s chat and say where the news is: a Slack channel, a document, an email.'),r,btn('lv-text','Connect an AI',()=>connect()));return d;
}
const TOOLS=[
  ['Claude','Web, desktop and phone. Opens Claude with the address filled in; press Add.',()=>'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName='+enc('Timeline Studio')+'&connectorUrl='+enc(CONNECTOR),'Add to Claude'],
  ['Codex and the ChatGPT desktop app','Opens a new Codex chat with the request filled in. Send it, approve the change, then restart the app.',()=>codex(setup()),'Set up in Codex',['Copy command',()=>'codex mcp add timeline-studio --url '+CONNECTOR]],
  ['Grok Build (was Cursor)','Opens the app and asks to install; press Install.',()=>'cursor://anysphere.cursor-deeplink/mcp/install?name='+enc('Timeline Studio')+'&config='+enc(btoa(JSON.stringify({url:CONNECTOR}))),'Add to Grok Build'],
  ['ChatGPT on the web',' Plugins, +, Add custom MCP server, then paste this address.',null,'Copy address'],
  ['Grok','grok.com/connectors, New Connector, Custom, then paste this address.',null,'Copy address'],
];
function connect(fresh){
  const{el,btn}=H,{b,f}=H.dialog('Work with an AI');b.parentNode.style.width='600px';
  if(fresh)b.append(el('div','lv-ai-ok','Your timeline is live. Its links are under Share.'));
  b.append(el('p','','Your AI can read this timeline and suggest changes from a Slack thread, a document or your mail. '+(may&&may.y?'It can make small changes itself. Everything else waits until someone here accepts it.':'Nothing changes until someone here accepts it.')));
  b.append(el('div','lv-h lv-h3','1. Once: add Timeline Studio to your AI'));
  const l=el('div','lv-ai-tools');for(const[n,t,url,label,also]of TOOLS){const r=el('div','lv-ai-tool'),x=el('div');x.append(el('b','',n),el('span','',t));const q=btn('btn btn-secondary',label,()=>url?launch(url(),/Codex/.test(n)?'Codex':'Grok Build'):copy(q,CONNECTOR));r.append(x);if(also){const k=btn('lv-text',also[0],()=>copy(k,also[1]()));r.append(k)}r.append(q);l.append(r)}b.append(l);
  const h=el('p','lv-ai-hand'),k=btn('lv-text','Copy address',()=>copy(k,CONNECTOR));h.append('To add it by hand, look for MCP servers or connectors in your AI tool\'s settings, pick Streamable HTTP if it asks, and paste the connector\'s address. ',k);b.append(h);
  b.append(el('div','lv-h lv-h3','2. Each time: paste this into the chat'));
  const t=el('textarea','form-input lv-ai-ask');t.readOnly=true;t.rows=3;t.value=request();t.onfocus=()=>t.select();
  const c=btn('btn btn-primary','Copy',()=>copy(c,t.value,t)),q2=el('div','lv-ai-b');q2.append(c,btn('btn btn-secondary','Open in Codex',()=>launch(codex(t.value),'Codex')));b.append(t,q2);
  b.append(el('div','lv-note','What this shares: the link lets your AI, and the company that runs it, read this timeline. The Timeline Studio connector also reads it while it answers, and keeps nothing.'));
  b.append(switchBox());
  const m=el('details','lv-ai-paste');m.append(el('summary','','No connector? Copy and paste instead'));
  const c2=btn('btn btn-secondary','Copy timeline for an AI',()=>copy(c2,prompt()));
  const a=el('textarea','form-input lv-ai-ask');a.rows=3;a.placeholder='Paste the AI\'s answer here';const err=el('div','lv-err');
  const go=btn('btn btn-secondary','Review the answer',async()=>{const r=take(a.value);if(r.bad){err.textContent=r.bad;return}H.closeDialog();open=true;await leave(r.set)});
  m.append(el('p','','Works with any AI, also where connectors aren\'t allowed. Copy the timeline, paste it into the chat with your messages or document, then paste the answer back here.'),c2,a,go,err);b.append(m);
  f.append(btn('btn btn-secondary','Done',H.closeDialog));
}
function prompt(){
  const why='"why":"one short sentence","source":"who, where, when"';
  return'Below is a project timeline. Suggest updates to it from the messages or document I give you.\n\nRules:\n- '+A.RULES.join('\n- ')+'\n\nAnswer with one JSON code block in the shape below, then in plain words what you left out and anything I should know. Leave out every list and every field that is not needed. If something would start before what it now comes after, suggest a new date too, or tell me:\n{"assistant":"your name","summary":"what this update is about",\n'
   +'"items":[{"action":"edit|add|remove","id":"item id (for a new item: any short label, so other changes can refer to it)","type":"task|milestone (add)","name":"","lane":"lane name","sub_lane":"","start":"YYYY-MM-DD (task)","end":"YYYY-MM-DD (task, last day)","date":"YYYY-MM-DD (milestone)","owner":"","status":"one of the statuses","progress":0,"days_counted":"all days|work days only","pinned":false,"add_note":"","replace_notes":"","add_link":{"name":"","url":""},"remove_link":"address","add_dependencies":[{"id":"the item it comes after","type":"FS|SS|FF|SF","lag_days":0}],"remove_dependencies":["id"],"look":{},'+why+'}],\n'
   +'"lanes":[{"action":"edit|add|remove","lane":"lane name","sub_lane":"only when it is about a sub-lane","new_name":"","color":"#rrggbb","owner":"","after":"lane it goes below, or \\"\\" for first",'+why+'}],\n'
   +'"holidays":[{"action":"edit|add|remove","id":"holiday id (edit, remove)","name":"","start":"YYYY-MM-DD","end":"YYYY-MM-DD","skip_work_days":true,'+why+'}],\n'
   +'"settings":[{"setting":"name","value":"text, number or true/false",'+why+'}],\n'
   +'"views":[{"action":"edit|add|remove","view":"view name","new_name":"","hide_lanes":["lane"],"shrink_lanes":["lane"],'+why+'}]}\n\nWhat can go in look: '+A.HELP.look+'.\n\nSettings: '+A.HELP.settings+'.\n\nTimeline:\n'+JSON.stringify(A.outline(App.proj,U.iso(new Date())))+'\n\nMy messages or document:\n';
}
function take(t){
  const s=t.indexOf('{'),e=t.lastIndexOf('}');let o;try{o=JSON.parse(t.slice(s,e+1))}catch(x){return{bad:'This doesn\'t contain a complete answer. Copy the whole code block from the AI.'}}
  const{out,bad}=A.normalize(App.proj,o);if(bad.length)return{bad:bad.slice(0,4).join(' ')};
  return{set:{t:Date.now(),by:A.text(o.assistant,40)||'An AI',who:L.me.name,sum:A.text(o.summary,400),ch:out}};
}
async function leave(rec){const v=await L.crypt.sealHist(te.encode(JSON.stringify(A.clean(rec))));L.model.doc.transact(()=>map.set('s'+Date.now().toString(36).padStart(9,'0')+C.LiveCrypto.token(4),v),'stamp')}

window.TLSLiveAI={BUILD:'2026-12-30d',start,_t:{prompt,take,leave,accept,run,decide,check,effects,effectSay,rows,together,allow,takeBack,may:()=>may,sets:()=>sets,open:v=>{open=v;panel()}}};
})();
