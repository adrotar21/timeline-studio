#!/usr/bin/env node
/**
 * Timeline Studio — one test per bug from the December 2026 benchmark, each with the real app.js.
 * Every one of the nine fails on the version that had the bug and passes from v0.55.1 on. To see that:
 *   git show e9b3b09:app.js > /tmp/a.js; git show e9b3b09:ai/ai-core.js > /tmp/ai.js
 *   TLS_APP=/tmp/a.js TLS_AI=/tmp/ai.js node tests/regression/test_retro_bugs.js
 */
const path=require('path');
const{assert,assertT,section,summary}=require('../helpers/assert');const{load,ROOT}=require('../helpers/real-app');
const R=load(),{App,U,newProj}=R,clone=o=>JSON.parse(JSON.stringify(o));
const lane=[{id:'a',name:'A',color:'#2E86AB',height:300,subSwimlanes:[],collapsed:'expanded'}];
const T=(id,dur,start,preds=[],o={})=>({id,name:id,type:dur?'task':'milestone',swimlaneId:'a',subSwimId:'',subRow:0,color:'#2E86AB',deps:preds.map(([id,type='FS',lag=0])=>({id,type,lag})),pinned:false,durMode:'work',...(dur?{startDate:start,duration:dur}:{date:start}),...o});
/* on Auto, in this version and in the ones before it */
const plan=(items,o={})=>{App.proj={...newProj(),swimlanes:clone(lane),holidays:[],schedulingMode:'scheduled',autoNew:true,scheduleAroundNonWorking:true,...o};for(const i of items)if(i.type==='task'&&!i.endDate)i.endDate=App._calcEndDate(i);App.proj.items=items;App.sel=[];App.undoStack=[];App.redoStack=[];App.migrate();App.runSchedule()};
const at=id=>{const i=App.gi(id);return i.type==='task'?i.startDate+' to '+i.endDate:i.date};
/* one bad case must not hide the others */
const bug=(n,what,f)=>{section('Bug '+n+': '+what);try{f()}catch(e){assert('bug '+n+' ran',String(e.message),'')}};

bug(1,'dragging the left edge of a linked task shrinks it',()=>{
  const drag=(side,days,steps)=>{
    const on={},D=R.ctx.document;D.addEventListener=(k,f)=>{on[k]=f};D.removeEventListener=()=>{};
    App.met=()=>({start:'2027-01-01',end:'2027-12-31',tw:3640});App.renderTL=()=>{};App.refreshPanel=()=>{};
    const was=App.sched;App.sched=()=>App.runSchedule(); // what the screen does after every mouse move
    App.startTR({clientX:500,clientY:10,stopPropagation(){},preventDefault(){}},{dataset:{iid:'b',side}});
    for(let k=1;k<=steps;k++)on.mousemove({clientX:500+days*10*k/steps,clientY:10});
    on.mouseup({clientX:500+days*10,clientY:10});App.sched=was};
  plan([T('a',5,'2027-03-01'),T('b',10,'2027-03-08',[['a']])]);const before=at('b');
  assert('starts as',before+', '+App.gi('b').duration+' days','2027-03-08 to 2027-03-19, 10 days');
  drag('left',1,9);assertT('pulled in by 1 day, in 9 mouse moves: 9 days are left, or the link puts it back at 10',[9,10].includes(App.gi('b').duration));assert('the end is where it was',App.gi('b').endDate,'2027-03-19');
});

bug(2,'imported tasks get longer when the timeline goes to Auto',()=>{
  imp('Task Name,Start,Finish\nA,03/01/2027,03/12/2027\nB,03/15/2027,03/26/2027\n',{schedulingMode:'manual',autoNew:false},'cal');const was=App.proj.items.map(i=>at(i.id)).join();
  assert('read as',was,'2027-03-01 to 2027-03-12,2027-03-15 to 2027-03-26');
  App._schedConvertToWork=true;App.applyScheduleTransition();App.runSchedule();
  assert('on Auto the same two weeks each',App.proj.items.map(i=>at(i.id)).join(),was);
  imp('Task Name,Start,Finish\nA,03/01/2027,03/12/2027\n',{schedulingMode:'manual',autoNew:false},'work');
  assert('two weeks are 10 working days',App.proj.items[0].duration,10);
});

bug(3,'critical path marks the wrong tasks',()=>{
  /* a: 5 days, then c. b: 2 days, then c. x ends long before the finish, and only its own follower has slack */
  plan([T('a',5,'2027-03-01'),T('b',2,'2027-03-01'),T('c',5,'2027-03-08',[['a'],['b']]),T('d',1,'2027-03-08',[['a','SS',0]])]);
  const cp=[...(App.getCriticalPath()||[])].sort().join();assert('only the chain that sets the finish',cp,'a,c');
  let wrong=0;const cases=require('../core/date-rules-cases.json');
  for(const c of cases){plan(c.tasks.map(([id,dur,start,kind,preds])=>T(id,dur,start||'2027-06-01',preds,{pinned:kind==='mso',...(start&&preds.length&&kind!=='mso'?{noEarlier:start}:{})})),{scheduleAroundNonWorking:c.cal!=='7day',holidays:(c.hol||[]).map(h=>({name:h,start:h,end:h,schedAround:true}))});
    const s=App.getCriticalPath()||new Set();for(const id in c.want)if(s.has(id)!==(c.want[id][2]<=0))wrong++}
  assert('43 shared cases: tasks marked wrong',wrong,0);
});

bug(4,'every milestone takes a day',()=>{
  plan([T('a',5,'2027-03-01'),T('m',0,'2027-03-05',[['a']]),T('n',0,'2027-03-05',[['m']]),T('b',5,'2027-03-08',[['n']])]);
  assert('work ends Friday, both milestones are that Friday, the next task starts Monday',[at('m'),at('n'),at('b')].join(' / '),'2027-03-05 / 2027-03-05 / 2027-03-08 to 2027-03-12');
});

bug(5,'links are lost between export and import',()=>{
  plan([T('Design',5,'2027-03-01'),T('Build, phase 1',5,'2027-03-08',[['Design']]),T('Test',3,'2027-03-15',[['Build, phase 1','SS',2],['Design']])]);
  const row=new Map(App.proj.items.map((i,k)=>[i.id,k+1])),q=s=>'"'+s+'"';
  const preds=i=>App._fmtPredRows?App._fmtPredRows(i,row):App._fmtPreds(i);
  imp('Name,Start,End,Predecessors\n'+App.proj.items.map(i=>[q(i.name),i.startDate,i.endDate,q(preds(i))].join()).join('\n')+'\n');
  const l=App.proj.items;assert('all three links are back',l.map(i=>i.deps.map(d=>l.findIndex(x=>x.id===App.depId(d))+1+App.depType(d)+App.depLag(d)).join('+')).join(' / ').trim(),'/ 1FS0 / 2SS2+1FS0');
  imp('Name,Start,End,Predecessors\nA,2027-03-01,2027-03-03,\n,,,\nB,2027-03-08,2027-03-09,1\nC,2027-03-10,2027-03-11,3\n');
  assert('an empty row does not shift the links',App.proj.items.map(i=>i.deps.map(d=>App.gi(App.depId(d)).name).join()).join('/'),'/A/B');
  imp('Name,Start,End,Predecessors\nA,2027-03-01,2027-03-03,\nB,2027-03-08,2027-03-09,99\n');assertT('a link that cannot be read is said',App.said.join().includes('could not be read'));
});

bug(6,'one-day tasks turn into milestones on import',()=>{
  imp('Task Name,Duration,Start,Finish\nOne day,1d,03/01/2027,03/01/2027\nOnly a length,3d,03/02/2027,\nGate,0d,03/05/2027,03/05/2027\n');
  assert('two tasks and one milestone',App.proj.items.map(i=>i.type+(i.type==='task'?' '+i.duration:'')).join(),'task 1,task 3,milestone');
});

bug(7,'a Microsoft Project .xml file is offered, then "coming soon"',()=>{
  const html=require('fs').readFileSync(process.env.TLS_HTML||path.join(ROOT,'index.html'),'utf8'),src=require('fs').readFileSync(process.env.TLS_APP||path.join(ROOT,'app.js'),'utf8');
  assertT('nothing says "coming soon" about a file',!/xml[^\n]{0,200}coming soon/i.test(src));
  assertT('the file window does not offer .xml',!/accept="[^"]*\.xml/i.test(html));
});

/* The two in what an AI may change */
{delete globalThis.TLSAI;require(process.env.TLS_AI||path.join(ROOT,'ai/ai-core.js'));const A=globalThis.TLSAI;
const ask=(id,start)=>{const r=A.normalize(App.proj,{changes:[{action:'edit',id,start,why:'It slipped'}]});if(r.bad.length)throw Error(r.bad.join());return r.out};
bug(8,'a task that an AI moves loses working days over a weekend',()=>{
  plan([T('a',3,'2027-03-01',[],{pinned:true})],{schedulingMode:'manual',autoNew:false});
  assert('3 working days from Thursday end on Monday, not on Saturday',ask('a','2027-03-04')[0].set.endDate,'2027-03-08');
});
bug(9,'an AI is not told about every pinned item that stays behind',()=>{
  plan([T('a',3,'2027-03-01'),T('b',3,'2027-03-04',[['a']]),T('gate',0,'2027-03-09',[['b']],{pinned:true})]);
  assert('the gate, two steps on, is named',A.knockOn(App.proj,ask('a','2027-03-15')).map(x=>x.name).join(),'gate');
});}
summary();

function imp(csv,o={},mode='work'){
  App.proj={...newProj(),swimlanes:clone(lane),items:[],holidays:[],autoRange:false,...o};App.migrate();App.said.length=0;
  const rows=App.parseCSV(csv),keep=rows.slice(1).map((r,i)=>[r,i+1]).filter(([r])=>r.some(c=>c));
  App._impData={headers:rows[0],rows:keep.map(k=>k[0]),nums:keep.map(k=>k[1])};App._impMappings=App.autoDetectMappings(rows[0]);App._impOverloads=[];App._impStatusMap={};App._impPreset=null;App._impDurMode=mode;App._impDefDur=10;App._impDateFmt='auto';App._impSnapWork=false;App.$.paste_sw.value='a';
  App.doAdvancedImport();App.runSchedule();
}
