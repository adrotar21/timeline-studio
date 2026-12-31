// The connector and the app say and do the same about dates: a timeline with the current date rules, and one that keeps the earlier ones
import * as H from '../../live/e2e/h.mjs'; import {mcp} from './ai-lib.mjs';
let ok=0,bad=0;const is=(c,m,x)=>{c?ok++:bad++;console.log(c?'✓':'✗',m,c||x===undefined?'':'\n     got: '+JSON.stringify(x).slice(0,600))};
const b=await H.browser(),U='http://localhost:8300/',ai=await mcp(),ev=(p,f,a)=>p.evaluate(f,a);
const T=(id,name,s,e,deps,o={})=>({id,type:'task',name,swimlaneId:'l',subRow:0,startDate:s,endDate:e,durMode:'work',deps,color:'#2E86AB',progress:0,...o});
// Friday Jan 15, a milestone the same day, Monday Jan 18, a pinned one on Jan 25
const items=[T('a','Design','2027-01-11','2027-01-15',[],{duration:5}),{id:'m',type:'milestone',name:'Review',swimlaneId:'l',subRow:1,date:'2027-01-15',deps:[{id:'a',type:'FS',lag:0}],color:'#C0392B'},T('b','Build','2027-01-18','2027-01-22',[{id:'m',type:'FS',lag:0}],{duration:5,subRow:2}),T('c','Test bench booked','2027-01-25','2027-01-27',[{id:'b',type:'FS',lag:0}],{duration:3,subRow:3,pinned:true})];
const plan={version:3,name:'Rules',timescale:'weeks',timelineStart:'2027-01-04',timelineEnd:'2027-03-01',showDeps:true,schedulingMode:'manual',schedRules:2,autoNew:true,scheduleAroundNonWorking:true,holidays:[],swimlanes:[{id:'l',name:'Work',color:'#2C5F7C',height:200,subSwimlanes:[]}],items};
const share=async solo=>{const p=await H.person(b,U,{solo});const u=await H.shareLive(p);await ev(p,()=>document.getElementById('lv-modal').remove());await H.live(p);return[p,u]};
const read=async u=>{const r=await ai.call('read_timeline',{link:u});return r.err?r:JSON.parse(r.text)},one=(t,id)=>t.items.find(i=>i.id===id);
const suggest=(u,x,more={})=>ai.call('suggest_changes',{link:u,summary:'Test',assistant:'Claude',...(x?{items:x}:{}),...more});
const accept=async p=>{await H.until(()=>ev(p,()=>/Review/.test(document.getElementById('btn-ai').innerText)),6000,'arrives');await p.click('#btn-ai');await p.locator('#lv-ai .btn',{hasText:'Accept'}).first().click();await H.wait(900);await H.live(p);await ev(p,()=>TLSLiveAI._t.open(false))};
const dates=p=>ev(p,()=>Object.fromEntries(App.proj.items.map(i=>[i.id,(i.startDate||i.date)+(i.endDate?' '+i.endDate:'')])));
{
 const[p,u]=await share(plan);let t=await read(u),d0=await dates(p);
 is(/pinned/.test(t.how_dates_work)&&/working days/.test(t.how_dates_work)&&/^yes/.test(t.dependent_items_move_by_themselves),'current rules: the AI is told how dates work',t);
 is(one(t,'c').pinned===true&&!one(t,'a').pinned&&!t.items.some(i=>i.days_counted),'which items are pinned, and nothing about counting days',t.items);
 is(t.settings.scheduling==='automatic','new items start on Auto',t.settings);
 let r=await suggest(u,[{action:'edit',id:'a',days_counted:'all days',why:'w'}]);is(r.err&&/always count working days/.test(r.text),'counting all days is refused, with the reason',r.text);
 r=await suggest(u,[{action:'edit',id:'a',start:'2027-01-13',why:'Starts Wednesday'}]);is(!r.err&&/2027-01-13 to 2027-01-19/.test(r.text),'a later start keeps its 5 working days',r.text);await accept(p);
 let d=await dates(p);is(d.a==='2027-01-13 2027-01-19'&&d.m==='2027-01-19'&&d.b==='2027-01-20 2027-01-26'&&d.c===d0.c,'accepted: what follows moves by itself, the pinned one stays',d);
 t=await read(u);is(one(t,'a').start==='2027-01-13'&&one(t,'b').start==='2027-01-20'&&one(t,'m').date==='2027-01-19'&&one(t,'c').start==='2027-01-25','and the AI reads the same dates as the app shows',t.items);
 r=await suggest(u,[{action:'edit',id:'c',pinned:false,why:'Booking dropped'}]);await accept(p);d=await dates(p);is(d.c==='2027-01-27 2027-01-29'&&await ev(p,()=>!App.gi('c').pinned),'unpinned: it follows its links',d);
 r=await suggest(u,[{action:'edit',id:'b',start:'2027-01-21',why:'Not before Thursday'}]);await accept(p);d=await dates(p);t=await read(u);is(d.b==='2027-01-21 2027-01-27'&&one(t,'b').no_earlier_than==='2027-01-21'&&d.c==='2027-01-28 2027-02-01','a later start on one that follows its links: no earlier than that day',[d,one(t,'b')]);
 r=await suggest(u,[{action:'edit',id:'b',start:'2027-01-14',why:'As early as it can'}]);await accept(p);d=await dates(p);is(d.b==='2027-01-20 2027-01-26','an earlier day than its links allow: it starts as soon as they do',d);
 r=await suggest(u,[{action:'edit',id:'b',pinned:true,why:'Fixed date'}]);await accept(p);await ev(p,()=>{const i=App.gi('a');App.sel=[i.id];App.openPanel(i)});await p.fill('#pp-start','2027-01-25');await p.dispatchEvent('#pp-start','change');await H.wait(900);d=await dates(p);is(d.b==='2027-01-20 2027-01-26'&&d.a==='2027-01-25 2027-01-29','pinned by an AI: it holds its date when what it follows moves',d);
 r=await suggest(u,[{action:'edit',id:'a',start:'2027-02-01',why:'w'}]);is(/"Build"/.test(r.text)&&!/"Test bench booked"/.test(r.text),'the AI is told about the pinned one that would then start too early, and only that one',r.text);await accept(p);
 r=await suggest(u,null,{settings:[{setting:'scheduling',value:'manual',why:'w'}]});await accept(p);d=await dates(p);is(await ev(p,()=>App.proj.autoNew===false&&App.proj.schedRules===2&&!App.gi('a').pinned)&&(await read(u)).settings.scheduling==='manual','the setting only changes what new items start as',d);
 r=await suggest(u,[{action:'add',id:'n',type:'task',name:'New one',lane:'Work',start:'2027-02-15',end:'2027-02-19',why:'w'}]);await accept(p);is(await ev(p,()=>{const i=App.proj.items.find(x=>x.name==='New one');return i.pinned===true&&i.duration===5}),'a new item starts pinned then, with its length in working days');
 const e=p.errs.filter(x=>!/ERR_FAILED|429/.test(x));is(!e.length,'no page errors',e);await p.context().close();
}
{
 const old={...plan,name:'Older',items:plan.items.map(i=>({...i,...(i.id==='c'?{durMode:'cal'}:{})}))};delete old.schedRules;delete old.autoNew;
 const[p,u]=await share(old);let t=await read(u);
 is(/keeps the date rules it was made with/.test(t.how_dates_work)&&t.dependent_items_move_by_themselves===false,'an older timeline: the AI is told that it keeps the earlier rules',t);
 is(one(t,'a').days_counted==='work days only'&&!one(t,'c').days_counted,'and which days each task counts',t.items);const d0=await dates(p);
 let r=await suggest(u,[{action:'edit',id:'a',days_counted:'all days',why:'w'}]);is(!r.err,'days counted can still be changed there',r.text);await accept(p);is(await ev(p,()=>App.gi('a').durMode==='cal'),'and is');
 r=await suggest(u,[{action:'edit',id:'a',start:'2027-01-13',why:'w'}]);is(/left alone/.test(r.text)||!r.err,'moving one there',r.text);await accept(p);const d=await dates(p);is(d.b===d0.b&&d.m===d0.m&&await ev(p,()=>App.proj.schedRules===undefined),'leaves the others where they are, and the timeline on its rules',d);
 await p.context().close();
}
console.log(ok+' passed, '+bad+' failed');await b.close();await ai.close();process.exit(bad?1:0);
