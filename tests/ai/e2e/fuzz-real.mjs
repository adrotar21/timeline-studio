// Draws the panel for random lists while the timeline changes underneath. node fuzz.mjs [port]
import * as H from '../../live/e2e/h.mjs'; import {plan} from './plan.mjs';
const P=+(process.argv[2]||8300),b=await H.browser(),p=await H.person(b,'http://localhost:'+P+'/',{solo:plan,vp:{width:1440,height:760}});await H.shareLive(p);await H.live(p);await p.waitForTimeout(400);
const r=await p.evaluate(()=>{
 let s=+(window.__seed||7);const R=()=>(s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff,pick=a=>a[Math.floor(R()*a.length)],A=TLSAI,T=TLSLiveAI._t,D=()=>'2027-0'+pick([1,2,3])+'-'+String(1+Math.floor(R()*27)).padStart(2,'0'),err={},base=JSON.stringify(App.proj);let drawn=0,kept=0;
 const val=f=>{const j=f.t.js;return Array.isArray(j)?pick(j):j==='boolean'?R()<.5:j==='number'?Math.floor(R()*14)+1:/#rrggbb/.test(f.t.d)?pick(['#118844','#aa2200','']):/YYYY/.test(f.t.d)?pick([D(),'']):/id of/.test(f.t.d)?pick(App.proj.items.map(i=>i.id)):'text'};
 for(let n=0;n<1500;n++){
  if(n%30===0){App.proj=JSON.parse(base);if(n%60===0)App.proj.schedulingMode='scheduled'}
  const I=App.proj.items,L=App.proj.swimlanes,q={items:[],lanes:[],holidays:[],settings:[],views:[]},w={why:'x',source:'y'};
  for(let k=0;k<4;k++){const i=pick(I);if(!i)continue;const t=i.type==='task',e={action:pick(['edit','edit','edit','add','remove']),id:i.id,...w};
   if(e.action==='add'){e.id='z'+n+k;e.type=pick(['task','milestone']);e.name='N'+k;e.lane=pick(L).name;if(e.type==='task'){e.start='2027-01-05';e.end=D();if(e.end<e.start)e.end=e.start}else e.date=D()}
   else if(e.action==='edit'){if(R()<.5){if(t)e[pick(['start','end'])]=D();else e.date=D()}if(R()<.4)e.lane=pick(L).name;if(R()<.4)e.add_dependencies=[{id:pick(I).id,type:pick(['FS','SS','FF','SF']),lag_days:pick([0,3,-2])}];if(R()<.3&&(i.deps||[]).length)e.remove_dependencies=[App.depId(i.deps[0])];if(R()<.4){const f=pick(Object.keys(A.LOOK));if(!A.LOOK[f].only||A.LOOK[f].only===i.type)e.look={[f]:val(A.LOOK[f])}}if(R()<.3)e.add_note='note';if(R()<.2)e.progress=50;if(R()<.2)e.status=pick(App.proj.statusDefs).name;if(R()<.2&&t)e.days_counted=pick(['all days','work days only'])}
   q.items.push(e)}
  if(R()<.6){const a=pick(['add','edit','remove']);q.lanes.push({action:a,lane:a==='add'?'New '+n:pick(L).name,...(a==='edit'?{new_name:'Ren '+n,color:'#118844',owner:'Priya'}:{}),...w})}
  if(R()<.4)q.lanes.push({action:'add',lane:pick(L).name,sub_lane:'Sub '+n,...w});
  if(R()<.5)q.holidays.push({action:'add',name:'H'+n,start:D(),...w});const hs=App.proj.holidays||[];if(hs.length&&R()<.5)q.holidays.push({action:pick(['edit','remove']),id:A.holId(pick(hs)),end:D(),...w});
  if(R()<.6){const k=pick(Object.keys(A.SET));q.settings.push({setting:k,value:val(A.SET[k]),...w})}
  if(R()<.4)q.views.push({action:'add',view:'V'+n,hide_lanes:[pick(L).name],...w});if((App.proj.views||[]).length&&R()<.5)q.views.push({action:pick(['edit','remove']),view:pick(App.proj.views).name,shrink_lanes:[pick(L).name],...w});
  let o={out:[]};for(const k in q)for(const c of q[k]){let x;try{x=A.normalize(App.proj,{[k]:[c]})}catch(e){const z='NORM '+e.message+(e.stack||'').split('\n')[2];err[z]=(err[z]||0)+1;continue}if(!x.bad.length)o.out.push(...x.out)}
  if(!o.out.length)continue;const c=A.clean({t:Date.now(),by:'Claude',who:'Adam',sum:'s',ch:o.out});if(!c)continue;c.k='s'+String(n).padStart(12,'0');c.done=[];const S=T.sets();S.length=0;S.push(c);
  /* what others do meanwhile */
  const m=pick(['','','del','dellane','hol','accept','view']);
  try{if(m==='del')App.proj.items=App.proj.items.filter(()=>R()>.3);if(m==='dellane'&&L.length>1){const x=App.proj.swimlanes.pop();App.proj.items=App.proj.items.filter(i=>i.swimlaneId!==x.id)}if(m==='type'&&I[0]){const i=pick(I);if(i.type==='task'){i.type='milestone';i.date=i.startDate;delete i.startDate;delete i.endDate}else{i.type='task';i.startDate=i.date;i.endDate=i.date;delete i.date}}if(m==='hol')App.proj.holidays=[];if(m==='view')App.proj.views=[];if(m==='nodate'&&I[0]){const i=pick(I);delete i.startDate;delete i.date}}catch(e){}
  try{T.open(true);drawn++;const card=document.querySelectorAll('#lv-ai .lv-ai-c').length;if(card!==c.ch.filter(Boolean).length)throw new Error('cards '+card+' of '+c.ch.length)}catch(e){const k=m+': '+e.message+' @ '+(e.stack||'').split('\n').slice(1,4).map(x=>x.trim().replace(/http.*\//,'')).join(' < ');err[k]=(err[k]||0)+1}
  try{if(m==='accept'||R()<.3){T.run(c.ch.filter((x,i)=>x&&!(T.check(x,c)||{}).stop));kept++}}catch(e){const k='RUN '+m+': '+e.message+' @ '+(e.stack||'').split('\n').slice(1,3).join('<').replace(/http\S*\//g,'');err[k]=(err[k]||0)+1}
 }
 return{drawn,kept,err}});
console.log(JSON.stringify(r,null,1));console.log(p.errs.filter(e=>!/ERR_/.test(e)).slice(0,5));await b.close();
