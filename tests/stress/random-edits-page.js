// Runs inside the page: random edits through the app's own functions, with checks after each one.
window.fz=function(seed,steps,opt={}){
  let s=seed*7919+17;const R=n=>{s=(s*1103515245+12345)&0x7fffffff;return Math.floor(s/65536)%n};
  const A=App,J=JSON.stringify,out={seed,steps:0,bad:{},ops:{}};window.confirm=()=>true;window.alert=()=>{};
  const note=(k,d)=>{const b=out.bad[k]||(out.bad[k]={n:0,first:null});b.n++;if(!b.first)b.first=d};
  const sort=o=>Array.isArray(o)?o.map(sort):o&&typeof o==='object'?Object.fromEntries(Object.keys(o).sort().map(k=>[k,sort(o[k])])):o;
  const core=p=>J({i:p.items.map(i=>[i.id,i.name,i.type,i.swimlaneId,i.subSwimId||(((p.swimlanes.find(l=>l.id===i.swimlaneId)||{}).subSwimlanes||[])[0]||{}).id||'',i.startDate||'',i.endDate||'',i.type==='task'?'':i.date||'',i.type==='task'?i.duration:'',!!i.pinned,i.noEarlier||'',(i.deps||[]).map(d=>[d.id,d.type,d.lag]),i.status||'',i.color,i.type==='task'?i.durMode:'']),l:p.swimlanes.map(l=>[l.id,l.name,l.color,(l.subSwimlanes||[]).map(x=>[x.id,x.name])]),r:p.schedRules,a:p.autoNew,w:p.scheduleAroundNonWorking,h:p.holidays});
  const dif=(a,b)=>{a=JSON.parse(a);b=JSON.parse(b);const o=[];for(const k in a)if(k!=='i'&&J(a[k])!==J(b[k]))o.push(k+':'+J(a[k]).slice(0,80)+'→'+J(b[k]).slice(0,80));const m=new Map(b.i.map(x=>[x[0],x]));for(const x of a.i){const y=m.get(x[0]);if(!y)o.push('gone '+x[1]);else if(J(x)!==J(y))o.push(x.slice(1).map((v,n)=>J(v)===J(y[n+1])?null:'#'+(n+1)+' '+J(v)+'→'+J(y[n+1])).filter(Boolean).join(' ')+' ['+x[1]+' '+x[2]+' '+x.slice(5,11).join(',')+' links '+J(x[11])+']')}if(a.i.length<b.i.length)o.push('more items');return ' :: '+o.slice(0,3).join(' ; ').slice(0,500)};const D=/^\d{4}-\d{2}-\d{2}$/;
  const check=op=>{const p=A.proj,ids=new Set(p.items.map(i=>i.id)),L=new Set(p.swimlanes.map(l=>l.id));
    if(ids.size!==p.items.length)note('two items with one id',op);
    for(const i of p.items){
      if(!L.has(i.swimlaneId))note('item in no swimlane',op);
      const sl=p.swimlanes.find(l=>l.id===i.swimlaneId);if(!sl&&!out.sl)out.sl=[op,i.swimlaneId,J(p.swimlanes.map(l=>[l.id,l.height,l.collapsed]))];if(sl&&i.subSwimId&&!sl.subSwimlanes.some(x=>x.id===i.subSwimId))note('item in a sub-lane that is gone',op);
      if(i.type==='task'){if(!D.test(i.startDate)||!D.test(i.endDate))note('bad date',op+' '+i.startDate+' '+i.endDate);else{if(i.endDate<i.startDate)note('ends before it starts',op);if(!(i.duration>=1))note('length under 1',op+' '+i.duration);else if(p.schedRules>=2&&A._calcEndDate(i)!==i.endDate&&!(i.pinned))note('length and dates differ',op+' '+J([i.name,i.startDate,i.endDate,i.duration,i.durMode,i.pinned,i.noEarlier,i.deps,p.scheduleAroundNonWorking,p.holidays,'calc',A._calcEndDate(i)]))}}
      else if(!D.test(i.date))note('bad date',op+' '+i.date);
      for(const d of i.deps||[]){if(!ids.has(d.id))note('link to an item that is gone',op);if(d.id===i.id)note('link to itself',op)}
      if(new Set((i.deps||[]).map(d=>d.id)).size!==(i.deps||[]).length)note('the same link twice',op);
    }
    A.runSchedule();const b=core(A.proj);A.runSchedule();if(core(A.proj)!==b)note('dates change when nothing was done',op+dif(b,core(A.proj)));
  };
  const pick=()=>A.proj.items[R(A.proj.items.length)],some=k=>{const r=new Set();for(let i=0;i<k;i++){const x=pick();if(x)r.add(x.id)}return[...r]};
  const drag=(fn,arg,days,vert)=>{const on={},add=document.addEventListener,rem=document.removeEventListener;document.addEventListener=function(k,f){on[k]=f};document.removeEventListener=()=>{};
    try{const tl=A.met(),px=days*tl.tw/Math.max(1,U.days(tl.start,tl.end)),ev=(x,y)=>({clientX:x,clientY:y,target:document.body,button:0,shiftKey:false,ctrlKey:false,metaKey:false,altKey:false,stopPropagation(){},preventDefault(){}});
      fn.call(A,ev(500,300),arg);for(let k=1;k<=4;k++)on.mousemove&&on.mousemove(ev(500+px*k/4,300+(vert||0)*k/4));on.mouseup&&on.mouseup(ev(500+px,300+(vert||0)))}
    finally{document.addEventListener=add;document.removeEventListener=rem}};
  const ops={
    addTask:()=>A.addItem('task',U.addDays('2027-01-04',R(200)),A.proj.swimlanes[R(A.proj.swimlanes.length)].id,'',R(3)),
    addMs:()=>A.addItem('milestone',U.addDays('2027-01-04',R(200)),A.proj.swimlanes[R(A.proj.swimlanes.length)].id,'',R(3)),
    del:()=>{if(A.proj.items.length<4)return false;A.sel=some(1+R(3));A.deleteSel()},
    dup:()=>{A.sel=some(1+R(2));A.dupSel()},
    link:()=>{A.sel=some(2+R(3));A.linkDepFromSel()},
    unlink:()=>{A.sel=some(1+R(2));A.clearSelDeps()},
    nudge:()=>{A.sel=some(1+R(3));A._nudgeSnapped=false;A.nudge(R(2)?'ArrowLeft':'ArrowRight',!!R(2))},
    pin:()=>{const l=some(1+R(3)).map(i=>A.gi(i));A.snap();A._setPin(l,!!R(2),!!R(2));A.sched()},
    dragBar:()=>{const i=pick();if(!i||!A.startDrag)return false;A.sel=[i.id];A.renderTL();const el=document.querySelector('[data-iid="'+i.id+'"]')||document.createElement('div');drag((e)=>A.startDrag(e,i,el),i,R(40)-20,0)},
    resize:()=>{const l=A.proj.items.filter(i=>i.type==='task');const i=l[R(l.length)];if(!i)return false;drag(A.startTR,{dataset:{iid:i.id,side:R(2)?'left':'right'}},R(20)-10)},
    lane:()=>{A._esl=null;A._tmpSubs=R(2)?[{id:U.id(),name:'S1',height:0},{id:U.id(),name:'S2',height:0}]:[];A._tmpSlLinks=[];A._tmpDefSubId=null;A.$.sw_name.value='Lane '+R(99);A.$.sw_color.value='#336699';A.saveSwM()},
    delLane:()=>{if(A.proj.swimlanes.length<3)return false;A._esl=A.proj.swimlanes[R(A.proj.swimlanes.length)];A.delSwM()},
    arrange:()=>{A.sel=some(1);A.autoArrange(['all','selection','swimlane'][R(3)])},
    fit:()=>{A.autoFitHeights()},
    weekends:()=>{A.snap();A.proj.scheduleAroundNonWorking=!A.proj.scheduleAroundNonWorking;A._recalcNonWorkingDays();A.sched()},
    holiday:()=>{A.snap();const d=U.addDays('2027-01-04',R(200));A.proj.holidays.push({id:U.id(),name:'H',start:d,end:U.addDays(d,R(3)),schedAround:true});A._recalcNonWorkingDays();A.sched()},
    fitLinks:()=>{if(!(A.proj.schedRules>=2))return false;A._respectLinks(some(2))},
    status:()=>{A.snap();const i=pick();if(i){const d=A.proj.statusDefs;i.status=d[R(d.length)].id}A.sched()},
  };
  if(opt.ops)for(const k in ops)if(!opt.ops.includes(k))delete ops[k];
  const names=Object.keys(ops);
  for(let n=0;n<steps;n++){
    const op=names[R(names.length)];const before=core(A.proj),u=A.undoStack.length,full=J(sort(A.proj));let r;
    try{r=ops[op]();out.ops[op]=(out.ops[op]||0)+1}catch(e){note('error in '+op,String(e&&e.message).slice(0,120)+' '+String(e&&e.stack).split('\n')[1]);continue}
    if(r===false)continue;out.steps++;
    try{check(op)}catch(e){note('error in check after '+op,String(e.message).slice(0,120))}
    const after=core(A.proj);
    try{
      if(after!==before&&A.undoStack.length===u&&u<40)note('changed without an undo step',op+dif(before,after));
      if(A.undoStack.length>u||(u>=40&&after!==before)){A.undo();if(core(A.proj)!==before)note('undo does not give it back',op+dif(before,core(A.proj)));check('undo '+op);A.redo();if(core(A.proj)!==after)note('redo does not give it again',op+dif(after,core(A.proj)))}
      if(n%5===0){const q=JSON.parse(J(A.proj)),keep=A.proj;A.proj=q;A.migrate();A.runSchedule();if(core(A.proj)!==after)note('saved and opened: differs',op+dif(after,core(A.proj)));A.proj=keep}
      if(n%5===2&&A._packProj){const keep=A.proj;A.proj=_skDec(JSON.parse(J(_skEnc(A._packProj(JSON.parse(J(keep)))))));A.migrate();A.runSchedule();const c=p=>J(p.items.map(i=>[i.name,i.startDate||'',i.endDate||'',i.type==='task'?'':i.date||'',i.type==='task'?i.duration:'',!!i.pinned,i.noEarlier||'',(i.deps||[]).length]));if(c(A.proj)!==c(keep))note('copy link: differs',op);A.proj=keep}
      if(R(6)===0){const k=1+R(8);const a=core(A.proj);let d=0;for(let i=0;i<k&&A.undoStack.length;i++){A.undo();d++}for(let i=0;i<d;i++)A.redo();if(core(A.proj)!==a)note('many undos and redos: differs',op)}
      if(n%10===0){A.renderTL();A.getCriticalPath&&A.getCriticalPath();const vis=A.proj.items.filter(i=>!i.hidden).length,seen=new Set([...document.querySelectorAll('#tl-body [data-iid],[data-iid]')].map(e=>e.dataset.iid)).size;if(seen<vis&&!A.proj.swimlanes.some(l=>l.collapsed!=='expanded'))note('an item is not drawn',op+' '+seen+' of '+vis)}
    }catch(e){note('error around '+op,String(e.message).slice(0,140)+' '+String(e&&e.stack).split('\n')[1])}
  }
  return out;
};
