#!/usr/bin/env node
/* Changes an AI makes by itself: what counts as small, what is refused, and the way back (ai/ai-core.js) */
const{assert,assertT,section,summary}=require('../helpers/assert');
const A=require('../../ai/ai-core.js');
section('AI: small changes made directly');
const is=(c,m,x)=>assertT(!!c,m+(c||x===undefined?'':' '+JSON.stringify(x)));
const P={name:'Demo',swimlanes:[{id:'hw',name:'Hardware'}],items:[{id:'h1',type:'task',name:'Mount',swimlaneId:'hw',startDate:'2026-12-14',endDate:'2027-01-08',progress:70,status:'on-track',owner:'P'},{id:'h2',type:'milestone',name:'Cameras',swimlaneId:'hw',date:'2027-01-15',status:'on-track',notes:'Ten units from the supplier'},{id:'v2',type:'task',name:'Labeling',swimlaneId:'hw',startDate:'2027-01-25',endDate:'2027-02-26'}]};P.statusDefs=[{id:'blank',name:''},{id:'on-track',name:'On Track'},{id:'complete',name:'Complete'}];const W={why:'w'},K=c=>A.checkNow(P,[{...W,...c}]),g=id=>P.items.find(i=>i.id===id);
const S=(set,o={})=>A.small({a:'edit',id:'h1',set,...o});
is(S({status:'complete'})&&S({progress:0})&&S({owner:'x',addNote:'n',addLink:{name:'a',url:'https://a.b/'}}),'small ones');
for(const k of['name','startDate','endDate','date','swimlaneId','subSwimId','notes','delLink','addDeps','delDeps','color','hidden','pinned','durMode','type'])is(!S({status:'complete',[k]:'x'}),'not small: '+k);
is(!S({})&&!S({status:''})&&!S({owner:''})&&!S({status:'c'},{a:'del'})&&!S({status:'c'},{a:'add'})&&!S({v:1},{k:'set',id:'theme'})&&!S({owner:'x'},{k:'lane'})&&!A.small(null)&&!S({status:'c'},{id:''}),'emptying, adding, removing, settings, lanes');
let r=K({id:'h1',progress:0,seen:{progress:70}});is(r.go.length===1&&!r.bad.length,'progress back to 0',r);r=K({id:'h1',progress:0,seen:{progress:71}});is(/70/.test(r.bad[0]),'seen something else',r);
r=K({id:'h1',progress:'70',seen:{}});is(r.there.length===1,'already so',r);r=K({id:'h1',status:'ON TRACK'});is(r.there.length===1,'any case',r);r=K({id:'v2',status:'Complete',seen:{status:''}});is(r.go.length===1,'from none',r);r=K({id:'v2',status:'Complete',seen:{status:'On Track'}});is(/is empty now/.test(r.bad[0]),'seen one, none now',r);
is(/nothing to change/.test(K({id:'h1'}).bad[0]),'nothing asked');is(/no item/.test(K({id:'__proto__'}).bad[0])&&/no item/.test(A.checkNow(P,[null]).bad[0])&&!A.checkNow(P,'x').go.length,'junk');
r=K({id:'h2',add_note:'Ten units from the supplier'});is(r.there.length===1,'note already there');r=K({id:'h2',add_note:'Ten units'});is(r.go.length===1,'part of a line is not the same note');
r=A.checkNow({...P,items:[{...g('h2'),notes:'x'.repeat(19990)}]},[{id:'h2',add_note:'y'.repeat(50),...W}]);is(/are full/.test(r.bad[0]),'full notes',r);
// there and back, whatever the item holds
const rnd=n=>Math.floor(Math.random()*n),pick=a=>a[rnd(a.length)],NOTE=['','a','a\nb','a\n','\n\na','n1','x\nn1\ny','n1\nn1',' a '];let odd=0;
for(let i=0;i<4000;i++){
  const it={status:pick(['','on-track','complete']),statusDate:pick(['','2026-01-02']),progress:rnd(101),owner:pick(['','P']),notes:pick(NOTE),links:pick([[],[{name:'l',url:'https://l/'}]])};if(!it.status)it.statusDate='';
  const s={};if(rnd(2))s.status=pick(['on-track','complete']);if(rnd(2))s.progress=rnd(101);if(rnd(2))s.owner='Q';if(rnd(2))s.addNote=pick(['n1','n2\nn3','a']);if(rnd(2))s.addLink={name:'z',url:'https://z/'};
  const c={set:s,was:{status:it.status,statusDate:it.statusDate,progress:it.progress,owner:it.owner}},now={...it,...A.put(it,s,'2027-01-01')},b=A.back(now,c),end={...now,...b.put};
  const n=x=>JSON.stringify({...x,notes:(x.notes||'').replace(/\s+$/,'')});if(b.left.length||n(end)!==n(it)){odd++;if(odd<4)console.log(JSON.stringify([it,s,now,end,b.left]))}
  // changed by a person after: stays
  if(s.owner){const l={...now,owner:'R'},q=A.back(l,c);if(!q.left.includes('owner')||'owner'in q.put)odd++}
}
is(!odd,'4000 changes there and back',odd);
// what is stored is checked again when read
const ch=[{a:'edit',id:'h1',set:{status:'complete'},was:{status:'on-track',statusDate:'2026-01-02'},x:'n',why:'w'}],C=(o,c=ch)=>A.clean({t:1,by:'x',ch:c,...o});
is(C({now:1}).now===1&&C({now:1}).ch[0].was.statusDate==='2026-01-02'&&!C({}).now&&!C({now:true}).now,'marked');is(!C({now:1},[{a:'edit',id:'h1',set:{endDate:'2027-01-01'},was:{},why:'w'}]).now,'one that is not small loses the mark');
is(C({now:1},[{...ch[0],was:{status:'<img src=x>',statusDate:'x'}}]).ch[0].was.statusDate===undefined,'a bad old value');
// undone by a person before
const rec={ch,back:[true]},it={status:'on-track'};is(A.refused(it,{id:'h1',set:{status:'complete'}},[rec])&&!A.refused(it,{id:'h1',set:{status:'on-track'}},[rec])&&!A.refused(it,{id:'h2',set:{status:'complete'}},[rec])&&!A.refused({status:'at-risk'},{id:'h1',set:{status:'complete'}},[rec])&&!A.refused(it,{id:'h1',set:{status:'complete'}},[{ch,back:[false]}]),'not again after an undo, unless things have moved on');
summary();
