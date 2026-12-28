/* Timeline Studio — live timelines, part 3: suggestions from an AI (TRIAL, not released).
 *
 * An AI never changes the timeline. It leaves a suggestion, and a person accepts or skips each change here.
 * Accepting is an ordinary edit by that person: one undo step, listed in "Changes" as theirs, "suggested by …".
 *
 * Stored in the shared document under 'ai', sealed so that only people with the edit link can read it:
 *   s<time><id>          one set of suggested changes
 *   d<time><id>:<n>      what was decided about change n, and by whom (one record each, so two people can
 *                        go through the same list at once)
 * Everything read from there goes through TLSAI.clean() and onto the page as text only.
 */
(function(){
'use strict';
const A=window.TLSAI,C=window.TLSLiveCore,te=new TextEncoder(),td=new TextDecoder();
const CONNECTOR=location.protocol==='http:'?'http://'+location.hostname+':'+(+location.port+900)+'/mcp':'https://ai.timelinestudio.io/mcp';   // the second address does not exist yet
let L,H,map,sets=[],open=false,hover='';
const waiting=()=>sets.reduce((n,s)=>n+s.ch.filter((c,i)=>c&&!s.done[i]).length,0);

function start(l,h){
  L=l;H=h;if(L.view)return;map=L.model.doc.getMap('ai');L.ai={draw,connect};
  const b=H.btn('lv-ai-pill hidden','',e=>{e.stopPropagation();open=!open;panel()});b.id='lv-ai-pill';document.getElementById('lv-top').prepend(b);
  map.observe(()=>{clearTimeout(L.ait);L.ait=setTimeout(read,60)});read();
}
const unseal=async v=>{if(!(v instanceof Uint8Array)||v.byteLength>80000)return null;try{return JSON.parse(td.decode(await L.crypt.unsealHist(v)))}catch(e){return null}};
async function read(){
  const keys=[...map.keys()],out=[];
  for(const k of keys.filter(k=>/^s[\w-]{10,30}$/.test(k)).sort().reverse().slice(0,60)){
    const s=A.clean(await unseal(map.get(k)));if(!s)continue;s.k=k;s.done=[];
    for(let i=0;i<s.ch.length;i++){const d=map.get('d'+k.slice(1)+':'+i),o=d&&await unseal(d);if(o)s.done[i]={y:!!o.y,n:A.text(o.n,40)||'Someone',t:+o.t||0}}
    out.push(s);
  }
  const had=waiting();sets=out;const n=waiting();
  if(n>had&&L.aiSeen)App.toast((sets[0].by)+' suggests '+(n-had)+(n-had===1?' change':' changes'),'info',6000,'Review',()=>{open=true;panel()});
  L.aiSeen=true;pill();panel();draw();
}
const decide=(s,list,y)=>Promise.all(list.map(async i=>['d'+s.k.slice(1)+':'+i,await L.crypt.sealHist(te.encode(JSON.stringify({y:y?1:0,n:L.me.name,u:H.myId(),t:Date.now()})))])).then(r=>L.model.doc.transact(()=>{for(const[k,v]of r)if(!map.has(k))map.set(k,v)},'stamp'));
function pill(){const b=document.getElementById('lv-ai-pill'),n=waiting();if(!b)return;b.classList.toggle('hidden',!n&&!open);b.textContent='✨ Review '+(n?n+(n===1?' suggestion':' suggestions'):'');b.dataset.tooltip='Changes an AI suggests. Nothing happens until you accept them.'}

/* ── Putting a suggestion into the timeline ──────────────────────────── */
const show={
  swimlaneId:v=>(App.gs(v)||{}).name||'a lane that is gone',
  subSwimId:v=>{for(const l of App.proj.swimlanes)for(const s of l.subSwimlanes||[])if(s.id===v)return s.name;return v?'a sub-lane that is gone':'none'},
  status:v=>((App.proj.statusDefs||[]).find(s=>s.id===v)||{}).name||'none',progress:v=>(v||0)+'%',
};
const say=(k,v)=>show[k]?show[k](v):H.niceVal(v==null?'':String(v));
const LABEL={name:'Name',startDate:'Start',endDate:'End',date:'Date',owner:'Owner',status:'Status',progress:'Progress',swimlaneId:'Lane',subSwimId:'Sub-lane'};
/* What stands in the way, or what the person should know first. stop: it can't be done as written. */
function check(c){
  if(c.a==='add')return App.gs(c.set.swimlaneId)?null:{stop:true,m:'Its lane has been deleted.'};
  const it=App.gi(c.id);if(!it)return{stop:true,m:'This item is not on the timeline any more.'};
  if(c.set.swimlaneId&&!App.gs(c.set.swimlaneId))return{stop:true,m:'The lane it should move to is gone.'};
  const moved=Object.keys(c.was).filter(k=>LABEL[k]&&(it[k]||'')!==(c.was[k]||'')&&(it[k]||'')!==(c.set[k]===undefined?null:c.set[k]));
  return moved.length?{m:'Changed since the AI read it: '+moved.map(k=>LABEL[k].toLowerCase()+' is now '+say(k,it[k])).join(', ')+'.'}:null;
}
function apply(c){
  const s=c.set,work=it=>App.proj.scheduleAroundNonWorking&&(it.durMode||'cal')==='work';
  const len=it=>{it.duration=Math.max(1,work(it)?App._countWorkingDays(it.startDate,U.addDays(it.endDate,1)):U.days(it.startDate,it.endDate)+1)};
  if(c.a==='del'){App.proj.items.forEach(i=>i.deps=(i.deps||[]).filter(d=>App.depId(d)!==c.id));App.proj.items=App.proj.items.filter(i=>i.id!==c.id);return c.id}
  let it;
  if(c.a==='add'){
    const from=s.startDate||s.date,to=s.endDate||s.date,far=U.addDays(to,21),near=U.addDays(from,-21);let row=0;
    const busy=r=>App.proj.items.some(i=>i.swimlaneId===s.swimlaneId&&(i.subSwimId||'')===(s.subSwimId||'')&&(i.subRow||0)===r&&(i.startDate||i.date)<=far&&(i.endDate||i.date)>=near);
    while(row<30&&busy(row))row++;
    it={id:U.id(),type:s.type,name:s.name,swimlaneId:s.swimlaneId,subSwimId:s.subSwimId||'',subRow:row,color:COLORS[App.proj.items.length%COLORS.length],iconType:'triangle',labelPosition:'right',showDate:true,showDuration:false,showOwner:false,durationFmt:'days',showStartDate:false,showEndDate:false,textColor:'',edgeTextColor:'',dateFormat:'',deps:[],progress:0,pinned:false,hidden:false,duration:null,fontSize:0,owner:'',notes:'',status:'',statusDate:'',vLine:{enabled:false,style:'dashed',color:'#999999',direction:'both',extent:'swim'},links:[]};
    if(s.type==='task'){it.startDate=s.startDate;it.endDate=s.endDate;it.durMode='cal';len(it)}else it.date=s.date;
    App.proj.items.push(it);
  }else{it=App.gi(c.id);if(!it)return''}
  for(const k of['name','owner','progress','swimlaneId','subSwimId'])if(s[k]!==undefined)it[k]=s[k];
  if(it.subSwimId&&!((App.gs(it.swimlaneId)||{}).subSwimlanes||[]).some(x=>x.id===it.subSwimId))it.subSwimId='';
  if(s.status!==undefined){it.status=s.status;it.statusDate=s.status?U.iso(new Date()):''}
  if(it.type==='task'){if(s.startDate||s.endDate){if(s.startDate)it.startDate=s.startDate;if(s.endDate)it.endDate=s.endDate;if(it.endDate<it.startDate)it.endDate=it.startDate;len(it)}}else if(s.date)it.date=s.date;
  if(s.addNote)it.notes=(it.notes?it.notes.replace(/\s+$/,'')+'\n':'')+s.addNote;
  if(s.addLink&&(it.links||(it.links=[])).length<3&&!it.links.some(k=>k.url===s.addLink.url))it.links.push({...s.addLink});
  return it.id;
}
async function accept(s,list){
  const go=list.filter(i=>s.ch[i]&&!s.done[i]&&!(check(s.ch[i])||{}).stop);if(!go.length)return;
  const more=go.filter(i=>s.ch[i].a==='add').length;if(more&&App._LICENSING_ENABLED&&!App._checkLimit('items')){App._limitToast('items');return}
  App.snap();const ids=go.map(i=>apply(s.ch[i]));
  if(App.proj.autoRange)App.autoRange();
  L.feed.via=s.by;try{H.pushNow('me')}finally{L.feed.via=''}
  App.sel=[];App.closePanel();App.sched();await decide(s,go,true);
  App.toast(go.length===1?'Accepted: '+s.ch[go[0]].x:'Accepted '+go.length+' changes. Undo takes them all back.','success',3500);
}

/* ── Panel ───────────────────────────────────────────────────────────── */
function panel(){
  let p=document.getElementById('lv-ai');pill();
  document.documentElement.classList.toggle('lv-ai-on',open);
  if(!open){if(p)p.remove();draw();return}
  const top=p?p.scrollTop:0;if(p)p.remove();
  const{el,btn}=H;p=el('aside','lv-ai');p.id='lv-ai';p.setAttribute('aria-label','Suggestions from an AI');
  const h=el('div','lv-ai-h');h.append(el('b','','Suggestions'),btn('modal-close','×',()=>{open=false;panel()}));p.append(h);
  const cur=sets.filter(s=>s.ch.some((c,i)=>c&&!s.done[i])),old=sets.filter(s=>!cur.includes(s));
  if(!cur.length)p.append(el('p','lv-note',sets.length?'All done. Nothing is waiting.':'None yet.'));
  for(const s of cur)p.append(card(s));
  if(old.length){p.append(el('div','lv-h lv-h2','Earlier'));for(const s of old.slice(0,8)){const y=s.done.filter(d=>d&&d.y).length,n=s.done.filter(d=>d&&!d.y).length;const r=el('div','lv-note');r.append(el('b','',s.by),': '+(s.sum||'')+' ('+y+' accepted, '+n+' skipped)');p.append(r)}}
  const f=el('div','lv-ai-f');f.append(btn('lv-text','Work with an AI',connect));p.append(f);
  document.body.append(p);p.scrollTop=top;draw();
}
function card(s){
  const{el,btn}=H,b=el('section','lv-ai-set'),left=s.ch.map((c,i)=>i).filter(i=>s.ch[i]&&!s.done[i]);
  const h=el('div','lv-ai-who');h.append(el('i','','✨'),el('b','',s.by),el('span','',(s.who?'for '+s.who+', ':'')+H.ago(s.t)));b.append(h);
  if(s.sum)b.append(el('p','',s.sum));
  /* Removing something, or changing what someone else has changed since, is never part of "accept all" */
  const all=left.filter(i=>s.ch[i].a!=='del'&&!check(s.ch[i])),row=el('div','lv-ai-all');
  if(left.length>1){if(all.length)row.append(btn('btn btn-primary','Accept '+(all.length===left.length?'all '+all.length:all.length),()=>accept(s,all)),btn('btn btn-secondary','Skip all',()=>decide(s,left,false)));b.append(row);if(all.length<left.length)b.append(el('div','lv-note',left.length-all.length+(left.length-all.length===1?' needs':' need')+' a look of its own.'))}
  for(let i=0;i<s.ch.length;i++){
    const c=s.ch[i];if(!c)continue;const d=s.done[i],x=el('div','lv-ai-c '+c.a+(d?' done':'')),w=d?null:check(c),t=el('div','lv-ai-t');
    t.append(el('em','',{edit:'Change',add:'Add',del:'Remove'}[c.a]),el('b','',c.x||c.set.name||''));x.append(t);
    if(!d){
      for(const k in LABEL)if(c.set[k]!==undefined&&!(c.a==='add'&&k==='name')){const r=el('div','lv-ai-v');r.append(el('span','',LABEL[k]));if(c.a==='edit')r.append(el('s','',say(k,c.was[k])),' → ');r.append(el('strong','',say(k,c.set[k])));x.append(r)}
      if(c.set.addNote){const r=el('div','lv-ai-v');r.append(el('span','','Note'),el('strong','',c.set.addNote));x.append(r)}
      if(c.set.addLink){const r=el('div','lv-ai-v');r.append(el('span','','Link'),el('strong','',c.set.addLink.name),el('code','',c.set.addLink.url));x.append(r)}
      const y=el('div','lv-ai-why',c.why);if(c.src)y.append(el('small','',c.src));x.append(y);
      if(w)x.append(el('div','lv-ai-w',w.m));
      const q=el('div','lv-ai-b'),ok=btn('btn '+(c.a==='del'?'btn-danger':'btn-secondary'),c.a==='del'?'Remove it':'Accept',e=>{e.stopPropagation();accept(s,[i])});ok.disabled=!!(w&&w.stop);
      q.append(ok,btn('lv-text','Skip',e=>{e.stopPropagation();decide(s,[i],false)}));x.append(q);
      x.onmouseenter=()=>{hover=s.k+':'+i;draw()};x.onmouseleave=()=>{hover='';draw()};
      x.onclick=()=>{const it=c.id&&App.gi(c.id);if(it)App._scrollItemClear(it)};
    }else x.append(el('div','lv-note',(d.y?'Accepted by ':'Skipped by ')+d.n));
    b.append(x);
  }
  return b;
}

/* ── On the timeline: where things would go ──────────────────────────── */
let seen='';
function draw(){
  if(open){const w=sets.map(s=>s.ch.map((c,i)=>c&&!s.done[i]?JSON.stringify(check(c)):'').join()).join();if(w!==seen){seen=w;clearTimeout(L.aip);L.aip=setTimeout(panel,0)}}
  const body=App.$.tl_body;body.querySelectorAll('.lv-gh,.lv-gm').forEach(n=>n.remove());
  if(!open||L.look||App._presMode||App.view==='data')return;
  const day=v=>Date.UTC(+v.slice(0,4),+v.slice(5,7)-1,+v.slice(8,10))/864e5,X=v=>H.dayToX(day(v));
  for(const s of sets)s.ch.forEach((c,i)=>{
    if(!c||s.done[i]||c.a==='add')return;const n=body.querySelector('.tl-item[data-iid="'+CSS.escape(c.id)+'"]');if(!n)return;
    const it=App.gi(c.id),on=hover===s.k+':'+i;const mark=H.el('div','lv-gm'+(on?' on':'')+(c.a==='del'?' del':''));n.append(mark);
    const from=c.set.startDate||(c.set.endDate&&it.startDate)||c.set.date,to=c.set.endDate||(c.set.startDate&&it.endDate)||c.set.date;if(!from)return;
    const g=H.el('div','lv-gh'+(on?' on':'')+(it.type==='task'?'':' ms')),x0=it.type==='task'?X(it.startDate):X(it.date);
    g.style.left=(X(from)-x0)+'px';if(it.type==='task')g.style.width=Math.max(8,X(U.addDays(to,1))-X(from))+'px';g.append(H.el('span','',H.niceVal(it.type==='task'?to:from)));n.append(g);
  });
}

/* ── Setting it up ───────────────────────────────────────────────────── */
const enc=encodeURIComponent;
const TOOLS=[
  ['Claude','Web, desktop and phone. Opens Claude with the address filled in; press Add.',()=>'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName='+enc('Timeline Studio')+'&connectorUrl='+enc(CONNECTOR),'Add to Claude'],
  ['Grok Build (was Cursor)','Opens the app and asks to install; press Install.',()=>'cursor://anysphere.cursor-deeplink/mcp/install?name='+enc('Timeline Studio')+'&config='+enc(btoa(JSON.stringify({url:CONNECTOR}))),'Add to Grok Build'],
  ['ChatGPT','On the web: Plugins, +, Add custom MCP server, then paste this address.',null,'Copy address'],
  ['Grok','grok.com/connectors, New Connector, Custom, then paste this address.',null,'Copy address'],
];
function connect(){
  const{el,btn}=H,{b,f}=H.dialog('Work with an AI');b.parentNode.style.width='600px';
  b.append(el('p','','Your AI can read this timeline and suggest changes from a Slack thread, a document or your mail. Nothing changes until someone here accepts it.'));
  b.append(el('div','lv-h lv-h3','1. Once: add Timeline Studio to your AI'));
  const l=el('div','lv-ai-tools');for(const[n,t,url,label]of TOOLS){const r=el('div','lv-ai-tool'),x=el('div');x.append(el('b','',n),el('span','',t));const q=btn('btn btn-secondary',label,()=>url?window.open(url(),'_blank','noopener'):H.copyText(q,CONNECTOR));r.append(x,q);l.append(r)}b.append(l);
  b.append(el('div','lv-h lv-h3','2. Each time: paste this into the chat'));
  const t=el('textarea','form-input lv-ai-ask');t.readOnly=true;t.rows=3;t.value='Update my live timeline from the latest messages in [Slack channel, document or email]. Timeline: '+H.editLink();t.onfocus=()=>t.select();
  const c=btn('btn btn-primary','Copy',()=>H.copyText(c,t.value,t));b.append(t,c);
  b.append(el('div','lv-note','What this shares: the link lets your AI, and the company that runs it, read this timeline. The Timeline Studio connector also reads it while it answers, and keeps nothing.'));
  const m=el('details','lv-ai-paste');m.append(el('summary','','No connector? Copy and paste instead'));
  const c2=btn('btn btn-secondary','Copy timeline for an AI',()=>H.copyText(c2,prompt()));
  const a=el('textarea','form-input lv-ai-ask');a.rows=3;a.placeholder='Paste the AI\'s answer here';const err=el('div','lv-err');
  const go=btn('btn btn-secondary','Review the answer',async()=>{const r=take(a.value);if(r.bad){err.textContent=r.bad;return}H.closeDialog();open=true;await leave(r.set)});
  m.append(el('p','','Works with any AI, also where connectors aren\'t allowed. Copy the timeline, paste it into the chat with your messages or document, then paste the answer back here.'),c2,a,go,err);b.append(m);
  f.append(btn('btn btn-secondary','Done',H.closeDialog));
}
function prompt(){
  return'Below is a project timeline. Suggest updates to it from the messages or document I give you.\n\nRules:\n- '+A.RULES.join('\n- ')+'\n\nAnswer with one JSON code block and nothing else in it:\n{"assistant":"your name","summary":"what this update is about","changes":[{"action":"edit|add|remove","id":"item id (edit, remove)","type":"task|milestone (add)","name":"","lane":"lane name","start":"YYYY-MM-DD (task)","end":"YYYY-MM-DD (task, last day)","date":"YYYY-MM-DD (milestone)","owner":"","status":"one of the statuses","progress":0,"add_note":"","add_link":{"name":"","url":""},"why":"one short sentence","source":"who, where, when"}]}\nLeave out every field that does not change.\n\nTimeline:\n'+JSON.stringify(A.outline(App.proj,U.iso(new Date())))+'\n\nMy messages or document:\n';
}
function take(t){
  const s=t.indexOf('{'),e=t.lastIndexOf('}');let o;try{o=JSON.parse(t.slice(s,e+1))}catch(x){return{bad:'This doesn\'t contain a complete answer. Copy the whole code block from the AI.'}}
  const{out,bad}=A.normalize(App.proj,o.changes);if(bad.length)return{bad:bad.slice(0,4).join(' ')};
  return{set:{t:Date.now(),by:A.text(o.assistant,40)||'An AI',who:L.me.name,sum:A.text(o.summary,400),ch:out}};
}
async function leave(rec){const v=await L.crypt.sealHist(te.encode(JSON.stringify(A.clean(rec))));L.model.doc.transact(()=>map.set('s'+Date.now().toString(36).padStart(9,'0')+C.LiveCrypto.token(4),v),'stamp')}

window.TLSLiveAI={start,_t:{prompt,take,leave,accept,sets:()=>sets,open:v=>{open=v;panel()}}};
})();
