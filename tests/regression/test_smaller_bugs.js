#!/usr/bin/env node
/**
 * Timeline Studio — the smaller bugs the December 2026 stress tests turned up, each with the real app.js.
 * (Two tabs sharing one backup, and a full browser storage, are in tests/saving, in real browsers.)
 * All of them fail on v0.55.2. To see that: git show 9fff546:app.js > /tmp/a.js; TLS_APP=/tmp/a.js node tests/regression/test_smaller_bugs.js
 */
const{assert,assertT,section,summary}=require('../helpers/assert');
let file='',pasted='';const Real=Blob;global.Blob=class extends Real{constructor(p,o){super(p,o);file=p.join('')}};
const{load}=require('../helpers/real-app');
const R=load(),{App,newProj}=R,clone=o=>JSON.parse(JSON.stringify(o));
R.ctx.navigator.clipboard={writeText:async t=>{pasted=t}};
const lanes=[{id:'a',name:'Camera',color:'#2E86AB',height:300,subSwimlanes:[{id:'s1',name:'Lens',height:60},{id:'s2',name:'Mount',height:60}],collapsed:'expanded'},{id:'b',name:'Software',color:'#2E86AB',height:300,subSwimlanes:[],collapsed:'expanded'}];
const T=(id,o={})=>({id,name:id,type:'task',swimlaneId:'a',subSwimId:'',subRow:0,color:'#2E86AB',deps:[],pinned:false,hidden:false,links:[],progress:0,notes:'',owner:'',durMode:'work',duration:5,startDate:'2027-03-01',endDate:'2027-03-05',...o});
const plan=(items,o={})=>{App.proj={...newProj(),swimlanes:clone(lanes),holidays:[],schedulingMode:'scheduled',autoNew:true,scheduleAroundNonWorking:true,...o};App.proj.items=items;App.sel=[];App.editItem=null;App.runSchedule()};
const bug=(n,what,f)=>{section('Bug '+n+': '+what);try{f()}catch(e){assert('bug '+n+' ran',String(e.stack).slice(0,300),'')}};
/* the way a file goes in: read, columns matched by their names, imported into an empty timeline with the same lanes */
const read=text=>{const rows=App.parseCSV(text),headers=rows.shift();App._impPreset='generic';App._impData={headers,rows};App._impOverloads=[];App._impMappings=App.autoDetectMappings(headers);
  App.proj={...newProj(),swimlanes:clone(lanes),holidays:[],schedulingMode:'scheduled',autoNew:true,scheduleAroundNonWorking:true};App.$.paste_sw.value='a';App._impDurMode='work';App.doAdvancedImport();return App.proj.items};
const dataExport=()=>{R.els['de-mode']&&(R.els['de-mode'].value='all');R.ctx.document.getElementById('de-mode').value='all';App.doDataExport('file');return file};

bug('D','sub-lanes and web links are lost through a file',()=>{
  const items=()=>[T('Lens calibration',{subSwimId:'s1',links:[{name:'Spec',url:'https://example.com/spec?a=1;b=2'},{name:'',url:'https://example.com/two'}]}),T('Bracket',{subSwimId:'s2'}),T('Driver',{swimlaneId:'b'})];
  for(const[what,out]of[['Tools, CSV',()=>{App.exportDataCSV();return file}],['Data view',dataExport]]){
    plan(items());const back=read(out()),sub=i=>{const s=App.gs(i.swimlaneId);return s.name+'/'+((s.subSwimlanes||[]).find(x=>x.id===i.subSwimId)||{name:'-'}).name};
    assert(what+': lanes and sub-lanes come back',back.map(sub).join(', '),'Camera/Lens, Camera/Mount, Software/-');
    assert(what+': a link keeps its name where the file has it',back[0].links[0]&&back[0].links[0].name,what==='Data view'?'Spec':'example.com');
    assert(what+': web links come back',back.map(i=>(i.links||[]).map(k=>k.url).join(' ')).join(' | '),'https://example.com/spec?a=1;b=2 https://example.com/two |  | ')}
  read('Name,Start,End,URL Links\nA,03/01/2027,03/05/2027,javascript:alert(1)\n');
  assert('a link that runs code is not taken',(App.proj.items[0].links||[]).filter(k=>/^javascript/i.test(k.url)).length,0);
  plan([T('x')]);App.exportDataCSV();assert('the columns that were there stay in place',file.split('\n')[0].startsWith('"Name","Owner","Type","Start","End","Duration","Swimlane","Row","Color"'),true);
});

bug('E','deleting a lane leaves links to what was in it',()=>{
  plan([T('a1'),T('b1',{swimlaneId:'b',deps:[{id:'a1',type:'FS',lag:0},{id:'b0',type:'FS',lag:0}]}),T('b0',{swimlaneId:'b'}),T('b2',{swimlaneId:'b',deps:['a1']})]);
  const before=App.proj.items.filter(i=>i.swimlaneId==='b').map(i=>i.id+i.startDate+i.endDate).join();
  R.ctx.confirm=global.confirm=()=>true;App._esl=App.gs('a');App.sel=['a1','b1'];App.delSwM();
  assert('only links to items that exist are left',App.proj.items.map(i=>i.id+':'+(i.deps||[]).map(d=>d.id||d)).join(' '),'b1:b0 b0: b2:');
  assert('nothing that is gone stays selected',App.sel.join(),'b1');
  assert('no date changed',App.proj.items.map(i=>i.id+i.startDate+i.endDate).join(),before);
  App.undo();assert('undo brings the lane, its item and the links back',App.proj.items.length+' '+App.gi('b1').deps.length,'4 2');
});

bug('F','on Auto, a right edge dragged onto a weekend is there for a moment, and can be saved like that',()=>{
  const drag=(id,days)=>{const on={},D=R.ctx.document;D.addEventListener=(k,f)=>{on[k]=f};D.removeEventListener=()=>{};App.met=()=>({start:'2027-01-01',end:'2027-12-31',tw:3640});App.renderTL=()=>{};
    /* as it stands when the button is let go, before the next frame runs the schedule */
    App.startTR({clientX:500,clientY:10,stopPropagation(){},preventDefault(){}},{dataset:{iid:id,side:'right'}});
    for(let k=1;k<=4;k++)on.mousemove({clientX:500+days*10*k/4,clientY:10});on.mouseup({clientX:500+days*10,clientY:10});const i=App.gi(id);return i.startDate+' to '+i.endDate+', '+i.duration};
  for(const[what,id]of[['a linked task','n'],['the first task','f']])for(const[days,want]of[[1,'12'],[2,'12'],[3,'15']]){
    plan([T('f',{startDate:'2027-03-08',endDate:'2027-03-12'}),T('p',{swimlaneId:'b'}),T('n',{deps:[{id:'p',type:'FS',lag:0}]})]);
    const got=drag(id,days);assert(what+', '+days+' later',got,'2027-03-08 to 2027-03-'+want+', '+(want==='12'?5:6));
    App.runSchedule();const i=App.gi(id);assert('  and it is the same after the next edit',i.endDate,'2027-03-'+want)}
  plan([T('n',{pinned:true,startDate:'2027-03-08',endDate:'2027-03-12'})]);assert('a pinned one may end on a Saturday, as before',drag('n',1).slice(14,24),'2027-03-13');
});

bug('G','tabs, and text that a spreadsheet runs as a formula',()=>{
  const odd=['=HYPERLINK("https://example.com","x")','+1 day buffer','-5 C soak','@review',"'=quoted",'-5','Tilt: "A", then B'];
  for(const[what,out]of[['Tools, CSV',()=>{App.exportDataCSV();return file}],['Data view',dataExport]]){
    plan(odd.map(n=>T(n,{id:'i'+odd.indexOf(n),notes:'left\tright'})));const text=out(),cells=App.parseCSV(text).slice(1);
    assert(what+': no cell starts a formula',cells.flat().filter(c=>/^[=+\-@]/.test(c)&&!/^-?\d+$/.test(c)).length,0);
    assert(what+': a tab in a note stays a tab',cells[0].some(c=>c==='left\tright'),true);
    assert(what+': the names come back as they were',read(text).map(i=>i.name).join('|'),odd.join('|'))}
  plan([T('=1+1',{notes:'a\tb'})]);R.ctx.document.getElementById('de-mode').value='all';App.doDataExport('clipboard');
  assertT('copied to the clipboard: columns are tabs, and the name is text',pasted.includes('"Name"\t"Owner"')&&pasted.includes('"\'=1+1"\t'));
});
summary();
