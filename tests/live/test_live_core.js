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
for(const h of['adrotar21.github.io','app.timelinestudio.io','timelinestudio.io','timeline-studio-c9l.pages.dev','x.pages.dev','timeline-studio-c9l.pages.dev.evil.com'])assertF('not offered on '+h,LL.available(loc(h)));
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
{const st=app.indexOf('_CLEAN_TEXT:new Set'),cl=vm.runInNewContext('({'+app.slice(st,app.indexOf('\n  migrate(){',st))+'})');
const p=show(),q=clone(p);cl._cleanProj(q);assertT('an ordinary project is unchanged',JSON.stringify(q)===JSON.stringify(p));
const h={name:"R&D <x> \"it's\"",defaultFolder:"C:\\O'Brien & Co",dateFormat:"MMM 'YY",items:[{id:'a"><b>',color:'"x',notes:'<i>',url:1,links:[{name:'<b>',url:'javascript:x'},{name:'k',url:"https://a.b/?q='1'&r=2"}]}]};cl._cleanProj(h);
assert('text kept as typed',h.name+h.items[0].notes+h.defaultFolder+h.dateFormat,"R&D <x> \"it's\"<i>C:\\O'Brien & CoMMM 'YY");assert('id cleaned',h.items[0].id,'ab');assert('code link removed',h.items[0].links[0].url,'');assert('web link kept',h.items[0].links[1].url,"https://a.b/?q='1'&r=2");
assertIncludes('runs on every load',app,'migrate(){\n    this._cleanProj(this.proj);');
assertNotIncludes('lane names escaped in lists',app,"'selected':''}>${s.name}</option>");assertNotIncludes('sub-lane names escaped in lists',app,"'selected':''}>${ss.name}</option>")}

section('Links and encryption');
{const room=C.LiveCrypto.token(16),key=C.LiveCrypto.token(32),L='#live='+room+','+key;assertT('good link',C.LiveCrypto.parse(L).ok);assertF('cut link',C.LiveCrypto.parse(L.slice(0,-3)).ok);assertF('no key',C.LiveCrypto.parse('#live='+room).ok);assertT('trailing full stop ignored',C.LiveCrypto.parse(L+'.').ok);
const c=await C.LiveCrypto.open(room,key),d=await C.LiveCrypto.open(room,C.LiveCrypto.token(32)),t=new TextEncoder().encode('Launch plan '.repeat(60));const s=await c.seal('edit',t);
assertF('sealed text not readable',Buffer.from(s).toString('latin1').includes('Launch'));assertT('opens with the key',new TextDecoder().decode(await c.unseal('edit',s))===new TextDecoder().decode(t));
const fails=async f=>{try{await f();return false}catch(e){return true}};assertT('not with another key',await fails(()=>d.unseal('edit',s)));assertT('not as another kind',await fails(()=>c.unseal('snap',s)));s[40]^=1;assertT('not when altered',await fails(()=>c.unseal('edit',s)));
assertT('a small message cannot unpack into gigabytes',await fails(async()=>c.unseal('edit',await c.seal('edit',new Uint8Array(20e6)))));
assertNotIncludes('key is never what the server gets',c.auth,key);const w=C.sha256words('abc').map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');assert('SHA-256',w,require('crypto').createHash('sha256').update('abc').digest('hex'))}

section('Relay rules');
{const src=worker.replace("import { DurableObject } from 'cloudflare:workers';",'class DurableObject{}').replace(/export default \{/,'const handler={').replace(/export (const|class|async function|function)/g,'$1');
const W=vm.runInNewContext(src+';({LIMITS,originAllowed,powOk})',{crypto:globalThis.crypto,TextEncoder,TextDecoder,URL,Response:class{},btoa,Uint8Array,Map,Set});
assertT('preview copy allowed',W.originAllowed('https://feature-live-coedit.timeline-studio-c9l.pages.dev',{}));for(const o of['https://evil.example','http://feature.timeline-studio-c9l.pages.dev','https://a.b.timeline-studio-c9l.pages.dev','https://x.timeline-studio-c9l.pages.dev.evil.com','null','','http://localhost:8000'])assertF('refused: '+(o||'(none)'),W.originAllowed(o,{}));
const n=await C.proofOfWork('room','auth',10);assertT('browser maths accepted',await W.powOk('room','auth',n,10));assertF('for another room refused',await W.powOk('room2','auth',n,18));assertF('made up refused',await W.powOk('room','auth','1',10));
assertIncludes('relay asks as much work as the browser does',ui+read('live/live-core.js'),'bits||'+W.LIMITS.POW_BITS);assertT('small rooms',W.LIMITS.MAX_FIRST<=300000&&W.LIMITS.MAX_LOG_BYTES+W.LIMITS.MAX_HIST_BYTES<=3e6);assertT('unused rooms go',W.LIMITS.KEEP_DAYS===90&&W.LIMITS.UNOPENED_HOURS===24);assertIncludes('the app says 90 days too',ui,'90 days')}
summary();
})().catch(e=>{console.error(e);process.exit(1)});
