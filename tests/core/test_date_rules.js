#!/usr/bin/env node
/**
 * Timeline Studio — how dates, slack and the critical path are worked out (v0.55.0), with the real app.js.
 *  1. New timelines: 43 shared cases and 80 random plans against an independent calculation. The cases were also
 *     checked with two scheduling engines that follow Microsoft Project and Primavera P6 (date-rules-cases.json).
 *  2. Older timelines: 40 plans must give exactly what v0.54.2 gave (older-plans.json), until someone updates them.
 *  3. The update itself: what stays, the preview, undo. 4. Auto and Pinned. 5. Links and files, also in the version before.
 *  6. Import and export. 7. People with both versions in one live timeline.
 */
const fs=require('fs'),path=require('path'),vm=require('vm');
const{assert,assertT,section,summary}=require('../helpers/assert');const{load,ROOT}=require('../helpers/real-app');
const J=f=>JSON.parse(fs.readFileSync(path.join(__dirname,f),'utf8')),clone=o=>JSON.parse(JSON.stringify(o)),S=JSON.stringify;
const{App,U,newProj,_skEnc,_skDec}=load();
const lane=[{id:'a',name:'A',color:'#2E86AB',height:300,subSwimlanes:[],collapsed:'expanded'}];
const open=p=>{App.proj=clone(p);App.sel=[];App.undoStack=[];App.redoStack=[];App.said.length=0;App.migrate();App.runSchedule();return App.proj};
const dates=p=>p.items.map(i=>i.type==='task'?[i.startDate,i.endDate,i.duration]:[i.date]);
const where=p=>S(p.items.map(i=>[i.id,i.startDate||i.date,i.type==='task'?i.endDate:'']));
const T=(id,dur,start,preds=[],o={})=>{const it={id,name:id,type:dur?'task':'milestone',swimlaneId:'a',subRow:0,color:'#2E86AB',deps:preds.map(([id,type='FS',lag=0])=>({id,type,lag})),pinned:false,durMode:'work',...o};if(dur){it.duration=dur;it.startDate=start}else it.date=start;return it};
const plan=(items,o={})=>{const p={...newProj(),swimlanes:clone(lane),holidays:[],autoNew:true,...o};App.proj=p;for(const i of items)if(i.type==='task'&&!i.endDate)i.endDate=App._calcEndDate(i);p.items=items;return open(p)};
const at=id=>{const i=App.gi(id);return i.type==='task'?i.startDate+' '+i.endDate:i.date};

section('New timelines: shared cases and random plans');
{let wrong=0,slack=0,crit=0,n=0;
for(const c of J('date-rules-cases.json')){
  plan(c.tasks.map(([id,dur,start,kind,preds])=>T(id,dur,start||'2027-06-01',preds,{pinned:kind==='mso',...(start&&preds.length&&kind!=='mso'?{noEarlier:start}:{})})),
    {scheduleAroundNonWorking:c.cal!=='7day',holidays:(c.hol||[]).map(h=>({name:h,start:h,end:h,schedAround:true}))});
  const cp=App.getCriticalPath()||new Set();
  for(const id in c.want){n++;const i=App.gi(id),[s,e,f]=c.want[id];if((i.startDate||i.date)!==s||(i.type==='task'?i.endDate:i.date)!==e)wrong++;if(i._float!==f)slack++;if(cp.has(id)!==(f<=0))crit++}
}
assertT('enough of them',n>700);assert('dates that differ',wrong,0);assert('slack that differs',slack,0);assert('critical or not: differ',crit,0)}

section('Older timelines keep their dates, red links, slack and critical path');
const older=J('older-plans.json');
{let bad=0;for(const o of older){const p=open(o.plan);if(p.schedRules!==undefined||S(dates(p))!==S(o.dates)||S([...App.getViolatedDepIds()].sort())!==S(o.red)||S([...(App.getCriticalPath()||[])].sort())!==S(o.crit)||S(p.items.map(i=>i._float))!==S(o.slack))bad++}
assert('older plans that differ from v0.54.2',bad,0)}

section('Updating an older timeline');
{let moved=0,held=0,back=0,said=0,twice=0,looked=0;
for(const o of older){
  const before=S(open(o.plan)),was=where(App.proj),auto=App.proj.schedulingMode==='scheduled';
  const r=App._rulesPreview(false);if(S(App.proj)!==before)looked++;
  App.snap();App._toNewRules(false);if(!auto&&where(App.proj)!==was)moved++;
  const now=App.proj.items.filter((i,k)=>S([i.startDate||i.date,i.endDate])!==S([JSON.parse(before).items[k].startDate||JSON.parse(before).items[k].date,JSON.parse(before).items[k].endDate])).length;if(now!==r.dates.length)said++;
  if(App._applyNet())twice++;App.undo();if(S(App.proj)!==before)back++;
  App._toNewRules(true);if(where(App.proj)!==was)held++;
}
assert('looking at the preview changes nothing',looked,0);assert('Manual timelines: a date moved',moved,0);assert('with "keep every date": a date moved',held,0);
assert('the preview named other dates than the update changed',said,0);assert('a second pass changes nothing more',twice,0);assert('undo did not give the same timeline back',back,0);
open({version:3,schedulingMode:'manual',swimlanes:lane,items:[T('x',14,'2027-03-01',[],{durMode:'cal',endDate:'2027-03-14'}),T('m',0,'2027-03-15',[['x']]),T('y',5,'2027-03-20',[['m','FS',4]],{durMode:'cal',endDate:'2027-03-24'})]});App._toNewRules();
assert('14 calendar days are 10 working days on the same dates',App.gi('x').duration+' '+at('x'),'10 2027-03-01 2027-03-14');assert('a lag in calendar days becomes the working days it spans',App.gi('y').deps[0].lag,4-0);assertT('all pinned',App.proj.items.every(i=>i.pinned));assert('new ones too',App.proj.autoNew,false)}

section('Auto and Pinned');
plan([T('a',3,'2027-03-01'),T('b',3,'2027-03-04',[['a']]),T('c',2,'2027-03-09',[['b']])]);
App.gi('b').startDate='2027-03-10';App._follow(['b']);App.runSchedule();assert('dragged later: no earlier than that day, still Auto',[at('b'),App.gi('b').noEarlier,App.gi('b').pinned].join(),'2027-03-10 2027-03-12,2027-03-10,false');assert('what follows moves too',at('c'),'2027-03-15 2027-03-16');
App.gi('a').startDate='2027-03-15';App._follow(['a']);App.runSchedule();assert('and it is pushed on by its link',at('b'),'2027-03-18 2027-03-22');
App.gi('b').startDate='2027-03-16';App._follow(['b']);App.runSchedule();assert('dragged before its link: back, and nothing held',[at('b'),App.gi('b').noEarlier].join(),'2027-03-18 2027-03-22,');
App._setPin([App.gi('b')],true);App.gi('a').startDate='2027-04-01';App.runSchedule();assert('pinned: stays',at('b'),'2027-03-18 2027-03-22');assert('and is red',[...App.getViolatedDepIds()].join(),'b');
App.snap();App._respectLinks(['a']);App.runSchedule();assert('moved to fit its link, still pinned',at('b')+App.gi('b').pinned,'2027-04-06 2027-04-08true');
plan([T('s',2,'2027-03-06')]);assert('Auto on a Saturday goes to Monday',at('s'),'2027-03-08 2027-03-09');plan([T('s',2,'2027-03-06',[],{pinned:true,endDate:'2027-03-08'})]);assert('pinned on a Saturday stays',at('s'),'2027-03-06 2027-03-08');
plan([T('a',5,'2027-03-01'),T('m',0,'2027-03-05',[['a']]),T('b',5,'2027-03-08',[['m']])]);assert('milestone on the day the work ends, next task the day after',at('m')+' '+at('b'),'2027-03-05 2027-03-08 2027-03-12');
plan([T('a',5,'2027-03-01'),T('m',0,'2027-03-05',[['a']],{pinned:true}),T('b',5,'2027-03-08',[['m']],{pinned:true})]);assert('the same dates, pinned: nothing is red',App.getViolatedDepIds().size,0);
App.proj.items=[];App.proj.autoNew=false;App.addItem('task','2027-03-01','a','',0);{const i=App.proj.items[0];assert('a new task: pinned, two weeks',[i.pinned,i.duration,i.endDate].join(),'true,10,2027-03-12')}

section('Setting everything to Auto');
{const mk=()=>plan([T('a',3,'2027-03-01',[],{pinned:true}),T('b',3,'2027-03-15',[['a']],{pinned:true}),T('c',3,'2027-03-16',[['b']],{pinned:true})]);mk();
App._schedConvertToWork=true;App.applyScheduleTransition();assert('gaps stay, a red one moves on',at('b')+' '+at('c'),'2027-03-15 2027-03-17 2027-03-18 2027-03-22');assert('only what needs it is held',App.proj.items.map(i=>i.noEarlier||'-').join(),'-,2027-03-15,-');
mk();App._schedConvertToWork=false;App.applyScheduleTransition();assert('or everything as early as it can be',at('b')+' '+at('c'),'2027-03-04 2027-03-08 2027-03-09 2027-03-11')}
open({version:3,schedulingMode:'manual',swimlanes:lane,items:[T('x',14,'2027-03-01',[],{durMode:'cal',endDate:'2027-03-14'}),T('y',5,'2027-03-15',[['x']],{durMode:'cal',endDate:'2027-03-19'})]});
assert('older timeline to Auto: a bar keeps its dates when it is counted in working days',App.previewScheduleTransition(true).filter(c=>c.oldStart!==c.newStart).length,0);

section('Copy links and files');
{plan([T('a',3,'2027-03-01'),T('b',3,'2027-03-10',[['a']],{noEarlier:'2027-03-10'}),T('c',3,'2027-03-22',[['b']],{pinned:true})]);const was=where(App.proj),packed=clone(_skEnc(App._packProj(App.proj)));
open(_skDec(packed));assert('a link keeps dates, rules and choices',[where(App.proj)===was,App.proj.schedRules,App.proj.autoNew,App.gi('b').noEarlier,App.gi('c').pinned].join(),'true,2,true,2027-03-10,true');
App.proj.schedulingMode='scheduled';App.proj.autoNew=false;App.migrate();assert('set to Auto-Scheduled by a version before: new items start as Auto',App.proj.schedulingMode+App.proj.autoNew,'manualtrue');
let same=0;for(const o of older){const a=S(dates(open(o.plan)));open(_skDec(clone(_skEnc(App._packProj(App.proj)))));if(S(dates(App.proj))===a&&App.proj.schedRules===undefined)same++}assert('links to older timelines stay older ones',same,older.length)}
for(const v of['x','1',null,0,-3,{}]){open({version:3,schedRules:v,autoNew:v,swimlanes:lane,items:[T('a',3,'2027-03-01')]});assertT('odd rules value '+S(v)+' = an older timeline',App.proj.schedRules===undefined)}
plan([T('a',3,'2027-03-01'),T('b',3,'2027-03-04',[['a']],{noEarlier:'"><img>'})]);assertT('odd "no earlier than" is dropped',App.gi('b').noEarlier===undefined);

section('Import and export');
const imp=(csv,o={})=>{const rows=App.parseCSV(csv),keep=rows.slice(1).map((r,i)=>[r,i+1]).filter(([r])=>r.some(c=>c));App.proj={...newProj(),swimlanes:clone(lane),items:[],holidays:[],autoRange:false,...o};if(o.old){delete App.proj.schedRules;delete App.proj.autoNew;delete App.proj.old}App.migrate();
  App._impData={headers:rows[0],rows:keep.map(k=>k[0]),nums:keep.map(k=>k[1])};App._impMappings=App.autoDetectMappings(rows[0]);App._impOverloads=[];App._impStatusMap={};App._impPreset=o.preset||null;App._impDurMode='work';App._impDefDur=10;App._impDateFmt='auto';App._impSnapWork=false;App.$.paste_sw.value='a';App.said.length=0;App.doAdvancedImport();App.runSchedule();return App.proj.items};
const line=l=>l.map(i=>[i.name,i.type[0],i.startDate||i.date,i.endDate||'',i.duration||''].join(' ')).join('|'),links=l=>l.map(i=>i.deps.map(d=>(l.findIndex(x=>x.id===d.id)+1)+d.type+d.lag).join('+')).join('|');
for(const old of[false,true]){const w=old?'older: ':'';
  let l=imp('Task Name,Duration,Start,Finish,Predecessors\nOne day,1d,03/01/2027,03/01/2027,\nGate,0d,03/02/2027,03/02/2027,1\nTwo weeks,10 days?,03/03/2027,03/16/2027,2\nOnly a length,1.5 wks,03/03/2027,,\nHalf,4 hrs,03/03/2027,,\n',{old,pinned:true});
  assert(w+'one-day tasks stay tasks, a length of 0 is a milestone',line(l),'One day t 2027-03-01 2027-03-01 1|Gate m 2027-03-02  |Two weeks t 2027-03-03 2027-03-16 10|Only a length t 2027-03-03 2027-03-12 8|Half t 2027-03-03 2027-03-03 1');
  l=imp('Name,Start,End,Predecessors\nA,2027-03-01,2027-03-03,\n,,,\nB,2027-03-08,2027-03-09,1FS +2 days\nC,2027-03-10,2027-03-11,"3SS+1w, 1FF-50%"\nD,2027-03-10,2027-03-11,"9, 1FS+2x"\n',{old});
  assert(w+'an empty row keeps its number, and every way to write a lag is read',links(l),'|1FS2|2SS5+1FF-2|');assertT(w+'what cannot be read is said',/2 links could not be read: 1FS\+2x, 9|2 links could not be read: 9, 1FS\+2x/.test(App.said.join()));
  l=imp('Name,Start,End,Predecessors\n"Build, phase 1",2027-03-01,2027-03-03,\nBuild,2027-03-01,2027-03-03,\nTest,2027-03-08,2027-03-09,"Build, phase 1 (SS+2d), Build"\n',{old});assert(w+'files from before name the items',links(l),'||1SS2+2FS0');
  l=imp('Task Name,Start Date,End Date,Predecessors\nA,03/01/2027,03/03/2027,\nB,03/04/2027,03/05/2027,1\n',{old,preset:'smartsheet'});assert(w+'row 1 is the first row where a file points at it',links(l),'|1FS0');
}
{const l=imp('Name,Start,End,Duration,Pinned\nA,2027-03-01,2027-03-14,14,N\nB,2027-03-01,2027-03-14,10,N\n',{old:true});assert('older: a length that fits only one way of counting settles it',l.map(i=>i.durMode).join(),'cal,work')}
{const l=imp('Name,Start,End,Predecessors\nA,2027-03-01,2027-03-03,\nB,2027-03-15,2027-03-17,1\n',{autoNew:true});assert('on Auto, a date later than the link stays as in the file',line(l)+l[1].noEarlier+l[1].pinned,'A t 2027-03-01 2027-03-03 3|B t 2027-03-15 2027-03-17 32027-03-15false')}
{plan([T('a',5,'2027-03-01'),T('m',0,'2027-03-05',[['a']]),T('b',5,'2027-03-10',[['m'],['a','SS',2]],{noEarlier:'2027-03-10'})]);const was=S(App.proj.items.map(i=>[i.name,i.startDate||i.date,i.endDate,i.deps.length,i.pinned,i.noEarlier]));const rows=new Map(App.proj.items.map((i,k)=>[i.id,k+1]));
const csv='Name,Type,Start,End,Duration,Pinned,Predecessors\n'+App.proj.items.map(i=>[i.name,i.type,i.startDate||i.date,i.endDate||'',i.duration||'',i.pinned?'Y':'N','"'+App._fmtPredRows(i,rows)+'"'].join()).join('\n')+'\n';
const l=imp(csv,{autoNew:true});assert('there and back',S(l.map(i=>[i.name,i.startDate||i.date,i.endDate,i.deps.length,i.pinned,i.noEarlier])),was)}
for(const[s,d]of[['5',5],['5d',5],['5 days?',5],['5 day',5],['2w',10],['1.5 wks',8],['1 mon',20],['3d 4h',4],['16 hrs',2],['30 min',1],['PT40H0M0S',5],['P1DT0H',1],['5ed',5],['0',0],['0 days',0],['1,5 d',2],['',null],['soon',null],['5 x',null],['3 4',null]])assert('length "'+s+'"',App.parseDuration(s),d);

section('Live: people in one timeline');
(()=>{
  if(typeof globalThis.addEventListener!=='function')globalThis.addEventListener=()=>{};
  globalThis.TLSYjs=vm.runInThisContext('('+'()=>{'+fs.readFileSync(path.join(ROOT,'live/yjs.min.js'),'utf8')+';return TLSYjs})()');const C=require('../../live/live-core.js'),Y=C.Y;
  const join=from=>{const a=load(),m=new C.LiveModel(),P={A:a.App,m};if(from.m){Y.applyUpdate(m.doc,Y.encodeStateAsUpdate(from.m.doc),'net');P.A.proj=m.build(a.newProj());P.A.migrate();P.A.runSchedule()}else{P.A.proj=clone(from);P.A.migrate();P.A.runSchedule();m.seed(P.A.proj,{})}m.startUndo();return P};
  const pass=(a,b)=>{Y.applyUpdate(b.m.doc,Y.encodeStateAsUpdate(a.m.doc),'net');b.m.pull();b.A.migrate();b.A.runSchedule();return b.m.push('auto')};
  const o=older.find(x=>x.plan.schedulingMode==='manual'&&x.plan.items.some(i=>i.deps)&&x.plan.items.length>8),a=join({...o.plan,bgColor:'#FAF7F2',headerColor:'#292524'}),b=join(a),was=where(b.A.proj);
  assertT('an older timeline stays one for whoever joins',b.A.proj.schedRules===undefined&&S(dates(b.A.proj))===S(o.dates));assertT('and joining writes nothing',b.m.push('auto')===false);
  a.A._toNewRules();a.m.push('me');a.m.um.stopCapturing();assertT('no second change comes back',pass(a,b)===false);assert('an update reaches everyone, with the same dates',b.A.proj.schedRules+' '+(where(b.A.proj)===was),'2 true');assert('shared as Manual, so a version before leaves the dates alone',a.m.maps.meta.get('schedulingMode'),'manual');
  a.m.um.undo();a.m.pull();a.A.migrate();pass(a,b);assertT('so does taking it back',b.A.proj.schedRules===undefined&&S(dates(b.A.proj))===S(o.dates));
})();

section('What an AI is told');
{globalThis.TLSAI=undefined;require('../../ai/ai-core.js');const A=globalThis.TLSAI;
plan([T('a',3,'2027-03-01'),T('b',3,'2027-03-10',[['a']],{noEarlier:'2027-03-10'}),T('c',3,'2027-03-04',[['a']],{pinned:true})]);const o=A.outline(App.proj,'2027-01-01'),g=id=>o.items.find(i=>i.id===id);
assert('who follows links and who does not',[o.dependent_items_move_by_themselves,g('b').no_earlier_than,g('b').pinned,g('c').pinned,g('b').days_counted].join('/'),'yes, except the pinned ones/2027-03-10//true/');
assert('the setting says what new items start as',A.SET.scheduling.get(App.proj),'scheduled');A.SET.scheduling.put(App.proj,'manual');assert('and sets it',App.proj.autoNew+App.proj.schedulingMode,'falsemanual');
const old=open({version:3,schedulingMode:'scheduled',swimlanes:lane,items:[T('a',3,'2027-03-01')]});assert('older timelines as before',A.outline(old,'2027-01-01').dependent_items_move_by_themselves+A.SET.scheduling.get(old)+A.outline(old,'2027-01-01').items[0].days_counted,'truescheduledwork days only')
/* start alone moves a task: the end an AI is shown is the one the app would give */
let seed=7,bad=[];const R=n=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed%n};
for(let k=0;k<1500;k++){const neu=k%3>0,skip=k%11>0,work=k%2>0,p=App.proj={...newProj(),items:[],scheduleAroundNonWorking:skip,holidays:[0,1,2].map(()=>{const h=U.addDays('2027-01-01',R(120));return{id:h,name:'H',start:h,end:U.addDays(h,R(4)),schedAround:R(4)>0}})};if(!neu)delete p.schedRules;
  let a=U.addDays('2027-01-01',R(120));const it={id:'x',type:'task',startDate:a,duration:1+R(30),durMode:neu||work?'work':'cal'};it.startDate=App._addWorkingDays(a,1);it.endDate=App._calcEndDate(it);
  const to=U.addDays('2027-01-01',R(150)),want=App._calcEndDate({...it,startDate:to}),got=A.endAfter(p,it,to);if(want!==got)bad.push([neu,skip,work,it.startDate,it.endDate,it.duration,to,want,got].join(' '))}
assert('a task that an AI moves keeps its length the way the app counts it, 1,500 times',bad.slice(0,3).join(' | '),'');
}
summary();
