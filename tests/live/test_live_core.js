#!/usr/bin/env node
/**
 * Timeline Studio — live co-editing: data sync, clean-up, encryption, limits, and that solo use loads none of it.
 * Uses the real live/live-core.js, the real loader and _cleanProj from app.js, and the real relay rules.
 * Whole-browser runs are in tests/live/e2e/.
 */
const fs=require('fs'),path=require('path'),vm=require('vm');
const{assert,assertT,assertF,assertIncludes,assertNotIncludes,section,summary}=require('../helpers/assert');
const R=path.join(__dirname,'../..'),read=f=>fs.readFileSync(path.join(R,f),'utf8');
const app=read('app.js'),html=read('index.html'),worker=read('worker-live/live-worker.js'),ui=read('live/live-ui.js');
if(typeof globalThis.addEventListener!=='function')globalThis.addEventListener=()=>{};
globalThis.TLSYjs=vm.runInThisContext('('+'()=>{'+read('live/yjs.min.js')+';return TLSYjs})()');
const C=require('../../live/live-core.js'),Y=C.Y;
/* with the defaults the app's own load step (migrate) fills in */
const show=()=>{const p=JSON.parse(read('Showcase.tlproj'));p.people={};for(const l of p.swimlanes){l.fontSize=l.fontSize||0;l.links=l.links||[];for(const x of l.subSwimlanes||[]){x.fontSize=x.fontSize||0;x.links=x.links||[];x.height=x.height||0}}for(const i of p.items)i.links=i.links||[];return p};
const clone=o=>JSON.parse(JSON.stringify(o));
const blank=()=>({name:'',swimlanes:[],items:[],views:[],people:{}});
/* people joined by an in-memory relay */
function room(n,proj){
  const a=new C.LiveModel();a.seed(proj,{});a.startUndo();const all=[a];
  for(let i=1;i<n;i++){const m=new C.LiveModel();Y.applyUpdate(m.doc,Y.encodeStateAsUpdate(a.doc),'net');m.build(blank());m.startUndo();all.push(m)}
  const q=all.map(()=>[]);all.forEach((m,i)=>m.doc.on('update',(u,o)=>{if(o!=='net')all.forEach((x,j)=>{if(j!==i)q[j].push(u)})}));
  all.sync=()=>{all.forEach((m,i)=>{for(const u of q[i].splice(0))Y.applyUpdate(m.doc,u,'net');m.pull()})};
  return all;
}
const flat=m=>{const s=o=>Array.isArray(o)?o.map(s):o&&typeof o==='object'?Object.fromEntries(Object.keys(o).sort().map(k=>[k,s(o[k])])):o;return JSON.stringify(s(new C.LiveModel().flatten.call(Object.assign(Object.create(C.LiveModel.prototype),{shadow:{meta:{},lanes:{},subs:{},items:{},views:{},people:{}}}),m.proj)))};
const it=(m,id)=>m.proj.items.find(i=>i.id===id);

(async()=>{
section('Solo use loads nothing');
assertNotIncludes('index.html does not load live files',html,'live/');
assertIncludes('menu item starts hidden',html,'class="save-dd-item hidden" id="btn-share-live"');
const lb=app.slice(app.indexOf('const LiveLoader={'),app.indexOf('/* ── Anonymous active-user count'));
const LL=vm.runInNewContext(lb+';LiveLoader',{location:undefined});
const loc=(h,p='https:')=>({hostname:h,protocol:p});
assertT('offered on the public app',LL.available(loc('app.timelinestudio.io')));assertF('not on the public app without https',LL.available(loc('app.timelinestudio.io','http:')));
assertT('offered on the GitHub Pages copy',LL.available(loc('adrotar21.github.io')));
for(const h of['adrotar21.github.io.evil.com','x.github.io','timelinestudio.io','app.timelinestudio.io.evil.com','xapp.timelinestudio.io','timeline-studio-c9l.pages.dev','x.pages.dev','timeline-studio-c9l.pages.dev.evil.com'])assertF('not offered on '+h,LL.available(loc(h)));
assertT('offered on a preview copy',LL.available(loc('feature-live-coedit.timeline-studio-c9l.pages.dev')));
assertF('not offered from a downloaded file',LL.available(loc('','file:')));

section('Two people');
let[a,b]=room(2,show());assertT('same timeline on arrival',flat(b)===flat(a));
const ids=a.proj.items.map(i=>i.id);
let r=room(2,show());[a,b]=r;it(a,ids[0]).name='A';it(b,ids[1]).name='B';it(b,ids[0]).color='#123456';a.push();b.push();r.sync();
assert('different items and fields all kept',[it(b,ids[0]).name,it(a,ids[1]).name,it(a,ids[0]).color].join(),'A,B,#123456');assertT('equal',flat(a)===flat(b));
it(a,ids[2]).name='one';it(b,ids[2]).name='two';a.push();b.push();r.sync();r.sync();assert('same field: one winner for both',it(a,ids[2]).name,it(b,ids[2]).name);
const mine=it(a,ids[3]).name;it(a,ids[3]).name='mine';a.push('me');a.um.stopCapturing();it(b,ids[4]).name='theirs';b.push('me');r.sync();a.um.undo();a.pull();r.sync();
assert('undo takes back mine',it(b,ids[3]).name,mine);assert('and leaves theirs',it(a,ids[4]).name,'theirs');
b.proj.swimlanes.reverse();b.push();a.proj.items.splice(5,1);a.push();r.sync();assertT('reorder + delete equal',flat(a)===flat(b));
const lane=a.proj.swimlanes[0].id;a.proj.items.push({id:'new1',type:'task',name:'n',startDate:'2026-01-01',endDate:'2026-01-02',swimlaneId:lane,deps:[]});a.push();b.proj.swimlanes=b.proj.swimlanes.filter(l=>l.id!==lane);b.proj.items=b.proj.items.filter(i=>i.swimlaneId!==lane);b.push();r.sync();r.sync();
assertT('item added to a lane someone deleted survives',it(b,'new1')&&b.proj.swimlanes.some(l=>l.id===it(b,'new1').swimlaneId));

section('Random edits by five people');
{let s=7;const rnd=n=>(s=(s*1103515245+12345)&0x7fffffff)%n;const g=room(5,show());
for(let k=0;k<400;k++){const m=g[rnd(5)],p=m.proj;const x=p.items[rnd(p.items.length)];switch(rnd(7)){case 0:x.name='n'+k;break;case 1:x.startDate='2026-0'+(1+rnd(9))+'-11';break;case 2:p.items.splice(rnd(p.items.length),1);break;case 3:p.items.push({id:'r'+k,type:'task',name:'r'+k,startDate:'2026-02-01',endDate:'2026-03-01',swimlaneId:p.swimlanes[0].id,deps:[]});break;case 4:x.deps=[...(x.deps||[]),{id:p.items[rnd(p.items.length)].id,type:'FS',lag:0}].filter(d=>d.id!==x.id);break;case 5:p.swimlanes.push(p.swimlanes.shift());break;case 6:m.um.undo();m.pull();break}m.push('me');m.um.stopCapturing();if(rnd(3)===0)g.sync()}
for(let i=0;i<6;i++){g.sync();g.forEach(m=>m.push('auto'))}
assertT('everyone ends with the same timeline',g.every(m=>flat(m)===flat(g[0])));assertT('no double items',new Set(g[0].proj.items.map(i=>i.id)).size===g[0].proj.items.length)}

section('Hostile data from a room');
{const m=new C.LiveModel();m.seed(show(),{});const X='"><img src=x onerror=1>';
m.doc.transact(()=>{const y=m.maps.items.get(ids[0]);for(const k of['id','swimlaneId','color','date','startDate','status','dateFormat','iconType','type'])y.set(k,X);y.set('links',[{name:X,url:' JavaScript:alert(1)'},{name:'ok',url:'https://a.b/'}]);y.set('fontSize',1e99);y.set('__proto__',{bad:1});y.set('unknown',X);m.maps.items.set(X,new Y.Map());m.maps.items.set('constructor',new Y.Map());m.maps.items.set('n',5);m.maps.meta.set('theme',X);m.maps.meta.set('zoom',X);m.maps.meta.set('bgColor','red;}')});
const n=new C.LiveModel();Y.applyUpdate(n.doc,Y.encodeStateAsUpdate(m.doc),'net');n.build(blank());const x=it(n,ids[0]);
assertNotIncludes('no markup outside text fields',JSON.stringify({...x,links:0}),'<img');assert('code link emptied',x.links[0].url,'');assert('good link kept',x.links[1].url,'https://a.b/');assertT('number clamped',x.fontSize<=200);assertT('unknown field dropped',!('unknown'in x));assertT('bad ids dropped',n.proj.items.every(i=>/^[\w-]+$/.test(i.id)&&i.id!=='constructor'));assertT('prototype untouched',({}).bad===undefined);assertT('theme cleaned',n.proj.theme!==X);assertT('zoom is personal, not taken from others',n.proj.zoom===undefined)}

section('Files and copy links: _cleanProj');
{const st=app.indexOf('  _CLEAN:{'),bad=/badUrl\(u\)\{[^\n]*\}/.exec(app)[0],cl=vm.runInNewContext('const U={'+bad+'},COLORS=["#111111"];({'+app.slice(st,app.indexOf('\n    migrate(){',st)>0?app.indexOf('\n    migrate(){',st):app.indexOf('migrate(){',st))+'})');
const p=show(),q=clone(p);cl._cleanProj(q);assertT('an ordinary project is unchanged',JSON.stringify(q)===JSON.stringify(p));
const h={name:"R&D <x> \"it's\"",defaultFolder:"C:\\O'Brien & Co",dateFormat:"MMM 'YY",items:[{id:'a"><b>',color:'"x',notes:'<i>',url:1,links:[{name:'<b>',url:'javascript:x'},{name:'k',url:"https://a.b/?q='1'&r=2"}]}]};cl._cleanProj(h);
assert('text kept as typed',h.name+h.items[0].notes+h.defaultFolder+h.dateFormat,"R&D <x> \"it's\"<i>C:\\O'Brien & CoMMM 'YY");assertT('id cleaned',/^[\w]+$/.test(h.items[0].id));
const pe={people:{'u_1':{name:'A & <b>',color:'#123456'},'"><i>':{name:'x',color:'red;}'}},swimlanes:[{id:'l',ownerId:'"><i>',subSwimlanes:[{id:'s',ownerId:{}}]}]};cl._cleanProj(pe);assert('people and owners kept, name as typed',pe.people.u_1.name+pe.people.u_1.color,'A & <b>#123456');assertT('ids and colors of people cleaned, owner still matches',Object.keys(pe.people).every(k=>!/[<>"]/.test(k))&&pe.people[pe.swimlanes[0].ownerId]&&!/[;}]/.test(pe.people[pe.swimlanes[0].ownerId].color)&&pe.swimlanes[0].subSwimlanes[0].ownerId===undefined);
assertT('live links refuse what the app refuses',[' java\u200bscript:x','data:x','filesystem:x','\u00a0vbscript:x'].every(u=>C.clean.URLX(u)==='')&&C.clean.URLX('https://a.b')==='https://a.b');assert('code link removed',h.items[0].links[0].url,'');assert('web link kept',h.items[0].links[1].url,"https://a.b/?q='1'&r=2");
assertIncludes('runs on every load',app,'migrate(){\n    this._cleanProj(this.proj);');
assertNotIncludes('lane names escaped in lists',app,"'selected':''}>${s.name}</option>");assertNotIncludes('sub-lane names escaped in lists',app,"'selected':''}>${ss.name}</option>")}

section('Links and encryption');
{const room=C.LiveCrypto.token(16),key=C.LiveCrypto.token(32),L='#live='+room+','+key;assertT('good link',C.LiveCrypto.parse(L).ok);assertF('cut link',C.LiveCrypto.parse(L.slice(0,-3)).ok);assertF('no key',C.LiveCrypto.parse('#live='+room).ok);assertT('trailing full stop ignored',C.LiveCrypto.parse(L+'.').ok);
const c=await C.LiveCrypto.open(room,key),d=await C.LiveCrypto.open(room,C.LiveCrypto.token(32)),t=new TextEncoder().encode('Launch plan '.repeat(60));const s=await c.seal('edit',t);
assertF('sealed text not readable',Buffer.from(s).toString('latin1').includes('Launch'));assertT('opens with the key',new TextDecoder().decode(await c.unseal('edit',s))===new TextDecoder().decode(t));
const fails=async f=>{try{await f();return false}catch(e){return true}};assertT('not with another key',await fails(()=>d.unseal('edit',s)));assertT('not as another kind',await fails(()=>c.unseal('snap',s)));s[40]^=1;assertT('not when altered',await fails(()=>c.unseal('edit',s)));
assertT('a small message cannot unpack into gigabytes',await fails(async()=>c.unseal('edit',await c.seal('edit',new Uint8Array(20e6)))));
assertNotIncludes('key is never what the server gets',c.auth,key);const w=C.sha256words('abc').map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');assert('SHA-256',w,require('crypto').createHash('sha256').update('abc').digest('hex'))}

section('Three links');
{const room=C.LiveCrypto.token(16),E=C.LiveCrypto.token(32),A=C.LiveCrypto.token(32),P=h=>C.LiveCrypto.parse(h),ed=await C.LiveCrypto.open(room,E),vw=await C.LiveCrypto.open(room,ed.viewKey,true),t=new TextEncoder().encode('hello');
assert('kinds',[P('#live='+room+','+E).kind,P('#view='+room+','+ed.viewKey).kind,P('#own='+room+','+E+'.'+A).kind].join(),'edit,view,own');assertT('owner link carries both',P('#own='+room+','+E+'.'+A).ok&&P('#own='+room+','+E+'.'+A).admin===A);assertF('owner link cut short',P('#own='+room+','+E+'.'+A.slice(0,-1)).ok);assertF('an edit link with extras is only an edit link',P('#live='+room+','+E+'.'+A).kind!=='edit'||P('#live='+room+','+E+'.'+A).admin!==undefined);assertT('other links ignored',P('#p=abc')===null);
assertT('view-only key opens the timeline',new TextDecoder().decode(await vw.unseal('snap',await ed.seal('snap',t)))==='hello');assertT('but its token is not the edit token',vw.auth!==ed.auth&&vw.auth===ed.viewAuth);assertT('and it has no key for the list of changes',vw.hist===undefined&&new TextDecoder().decode(await ed.unsealHist(await ed.sealHist(t)))==='hello');
const old=await crypto.subtle.importKey('raw',Buffer.from(E,'base64url'),'HKDF',false,['deriveBits']),b=await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:new TextEncoder().encode('timeline-studio-live/'+room),info:new TextEncoder().encode('content')},old,256);assert('same content key as v0.50.0 used',Buffer.from(b).toString('base64url'),ed.viewKey)}

section('What changed, in words');
{const mk=()=>{const m=new C.LiveModel();m.seed(show(),{});return m},A=mk(),B=mk(),id=ids[0],p=B.proj;const X=o=>{const s=o.list.find(e=>e.id===id);return s&&s.f.map(q=>q.join('|')).join(' ')};
assert('nothing',C.describe(A.shadow,B.shadow).list.length+C.describe(A.shadow,B.shadow).look,0);
it(B,id).name='New';it(B,id).swimlaneId=p.swimlanes[1].id;it(B,id).notes='secret text';it(B,ids[1]).color='#010101';p.name='Plan B';p.items.splice(5,1);p.swimlanes[2].name='Lane X';B.push();const d=C.describe(A.shadow,B.shadow);
assertT('name and lane by name',X(d).includes('name|')&&X(d).includes('|New')&&X(d).includes('lane|'+p.swimlanes[0].name+'|'+p.swimlanes[1].name));assertT('notes: that, not what',X(d).includes('notes')&&!JSON.stringify(d).includes('secret text'));assert('colors are only counted',d.look,1);assertT('deleted, renamed lane, renamed timeline',d.list.some(e=>e.a==='del'&&e.c==='items')&&d.list.some(e=>e.c==='lanes'&&e.x==='Lane X')&&d.list.some(e=>e.c==='meta'&&e.f[0][2]==='Plan B'));
const c=await C.LiveCrypto.open(C.LiveCrypto.token(16),C.LiveCrypto.token(32)),m=mk(),F=new C.LiveFeed(m,c,()=>({id:'u_1',name:'Ann'}));m.onWrite=(b,a,ch)=>F.add(b,a,ch);
it(m,id).name='x1';m.push();it(m,id).name='x2';m.push();let l=await F.read();assertT('two edits of one thing are one record',l.length===1&&l[0].n==='Ann'&&l[0].f[0][2]==='x2');it(m,id).name=l[0].f[0][1];m.push();assert('put back: the record goes',(await F.read()).length,0);
for(const i of m.proj.items)i.owner='Z';m.push();l=await F.read();assertT('many at once are one line',l.length===1&&l[0].a==='many'&&l[0].k===m.proj.items.length-1);
for(let k=0;k<200;k++)F.note({a:'back',c:'meta',id:'',x:'1',f:[]});await F.flush();F.note({a:'back',c:'meta',id:'',x:'2',f:[]});await F.flush();assertT('the list stays short',m.feed.size<=C.LiveFeed.MAX+20);
m.feed.set('zz',new Uint8Array(50));m.feed.set('zy','text');assertT('junk in the list is skipped',(await F.read()).length>=100);
assert('odd records are tamed',JSON.stringify(C.cleanEntry({t:1,a:'x',c:'y',n:5,x:{},f:[1,['a'],['b',{},'q'.repeat(500)]]})).length<400,true);assertT('and dropped without a time',C.cleanEntry({a:'add'})===null)}

section('Someone who can only look');
{const m=new C.LiveModel();m.seed(show(),{});const v=new C.LiveModel();Y.applyUpdate(v.doc,Y.encodeStateAsUpdate(m.doc),'net');v.readOnly=true;v.build(blank());const base=v.flatten(v.proj);let out=0;v.doc.on('update',(u,o)=>{if(o!=='net')out++});assertF('untouched: no drift',v.drifted(base));it(v,ids[0]).name='HACK';assertT('a stray edit is noticed',v.drifted(base));assertF('and never written',v.push('me'));v.stamp({u:'a',n:'b',t:1});assert('nothing left this browser',out,0);
const u=m.export(),z=new Y.Doc();Y.applyUpdate(z,u);assert('a full copy is complete',z.getMap('items').size,m.maps.items.size)}

section('File menu list');
{const store={},LS={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}},L2=vm.runInNewContext(lb+';LiveLoader',{location:{origin:'https://x',pathname:'/',hostname:'localhost',protocol:'http:'},localStorage:LS,Date}),R1='r'.repeat(22),K='k'.repeat(43);
store.tls3_live_rooms=JSON.stringify([{room:R1,key:K},{room:R1.replace('r','s'),vkey:K},{room:'short',key:K},{room:R1},null,5]);assert('only well-formed entries',L2.rooms().length,2);assert('edit and view links',L2.rooms().map(r=>L2.link(r).slice(10,16)).join(),'#live=,#view=');store.tls3_live_rooms='{broken';assert('broken list is empty',L2.rooms().length,0);assertT('warns in the last month only',L2.soon({until:Date.now()+10*864e5})&&!L2.soon({until:Date.now()+60*864e5})&&!L2.soon({}))}

section('Relay rules');
{const src=worker.replace("import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';",'class DurableObject{} class WorkerEntrypoint{}').replace(/export default \{/,'const handler={').replace(/export (const|class|async function|function)/g,'$1');
const W=vm.runInNewContext(src+';({LIMITS,originAllowed,powOk})',{crypto:globalThis.crypto,TextEncoder,TextDecoder,URL,Response:class{},btoa,Uint8Array,Map,Set});
assertT('preview copy allowed',W.originAllowed('https://feature-live-coedit.timeline-studio-c9l.pages.dev',{}));for(const o of['https://evil.example','http://feature.timeline-studio-c9l.pages.dev','https://a.b.timeline-studio-c9l.pages.dev','https://x.timeline-studio-c9l.pages.dev.evil.com','null','','http://localhost:8000'])assertF('refused: '+(o||'(none)'),W.originAllowed(o,{}));
{const g='https://adrotar21.github.io';assertT('GitHub Pages copy only while its own switch is on',W.originAllowed(g,{GITHUB_COPY:'1'})&&!W.originAllowed(g,{})&&!W.originAllowed(g,undefined)&&!W.originAllowed(g,{GITHUB_COPY:'0'})&&!W.originAllowed(g,{ALLOW_LOCAL:'1'})&&!W.originAllowed('http://adrotar21.github.io',{GITHUB_COPY:'1'})&&!W.originAllowed('https://x.adrotar21.github.io',{GITHUB_COPY:'1'})&&W.originAllowed('https://app.timelinestudio.io',{}))}
const n=await C.proofOfWork('room','auth',10);assertT('browser maths accepted',await W.powOk('room','auth',n,10));assertF('for another room refused',await W.powOk('room2','auth',n,18));assertF('made up refused',await W.powOk('room','auth','1',10));
assertIncludes('relay asks as much work as the browser does',ui+read('live/live-core.js'),'bits||'+W.LIMITS.POW_BITS);assertT('small rooms',W.LIMITS.MAX_FIRST<=300000&&W.LIMITS.MAX_LOG_BYTES+W.LIMITS.MAX_HIST_BYTES<=3e6);assertT('unused rooms go',W.LIMITS.KEEP_DAYS===365&&W.LIMITS.KEEP_DAYS_NEW===90&&W.LIMITS.UNOPENED_HOURS===24);assertIncludes('the app says a year too',ui,'for a year after anyone last opened it (90 days if nobody');assertT('room for the free plan',W.LIMITS.MAX_ROOMS*1e6<5e9)}
summary();
})().catch(e=>{console.error(e);process.exit(1)});
