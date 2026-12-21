#!/usr/bin/env node
/**
 * Timeline Studio — Anonymous active-user ping (UsagePing) + Worker tests
 * Loads the real UsagePing block from app.js and the real Worker module,
 * and checks: host gating, opt-out (DNT/GPC), ID format and reuse,
 * once-per-day sending, the payload holds nothing but the ID, and the
 * Worker's origin/ID/size checks.
 */
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const{assert,assertT,assertF,assertIncludes,assertNotIncludes,section,summary}=require('../helpers/assert');

const appSrc=fs.readFileSync(path.join(__dirname,'../../app.js'),'utf8');
const start=appSrc.indexOf('const UsagePing={');
const end=appSrc.indexOf('\n};',start)+3;
const block=appSrc.slice(start,end);
const UsagePing=vm.runInNewContext(block+';UsagePing',{Uint8Array,Array,String,Date});

function memStore(init){const m=Object.assign({},init);return{getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{m[k]=String(v)},_m:m}}
const fakeCrypto={getRandomValues:b=>{for(let i=0;i<b.length;i++)b[i]=(i*37+11)&255;return b}};
const loc=h=>({protocol:'https:',hostname:h});
const env=(o)=>Object.assign({loc:loc('app.timelinestudio.io'),nav:{},win:{},store:memStore(),cryptoObj:fakeCrypto,now:new Date(2026,11,21,10)},o);

section('UsagePing — block present');
assertT('UsagePing block found in app.js',start>0&&block.length>200);
assertIncludes('runs after load, not during init',appSrc,"window.addEventListener('load',()=>setTimeout(()=>UsagePing.send()");
assertIncludes('send() swallows errors',block,'.catch(()=>{})');
assertIncludes('no cookies sent',block,"credentials:'omit'");
assertIncludes('no referrer sent',block,"referrerPolicy:'no-referrer'");
assertNotIncludes('does not reference App state',block,'App.');
assertIncludes('re-checks when a tab becomes visible',appSrc,"document.visibilityState==='visible')UsagePing.send()");

section('UsagePing — host gating');
assertT('app.timelinestudio.io allowed',UsagePing.hostAllowed(loc('app.timelinestudio.io')));
assertT('GitHub Pages allowed',UsagePing.hostAllowed(loc('adrotar21.github.io')));
assertT('pages.dev allowed',UsagePing.hostAllowed(loc('timeline-studio-c9l.pages.dev')));
assertT('preview allowed',UsagePing.hostAllowed(loc('abc123.timeline-studio-c9l.pages.dev')));
assertF('file:// copy never sends',UsagePing.hostAllowed({protocol:'file:',hostname:''}));
assertF('http never sends',UsagePing.hostAllowed({protocol:'http:',hostname:'app.timelinestudio.io'}));
assertF('localhost never sends',UsagePing.hostAllowed(loc('localhost')));
assertF('lookalike host refused',UsagePing.hostAllowed(loc('evil-timeline-studio-c9l.pages.dev')));
assertF('other host refused',UsagePing.hostAllowed(loc('example.com')));

section('UsagePing — opt-out');
assertT('GPC opts out',UsagePing.optedOut({globalPrivacyControl:true},{}));
assertT('DNT=1 opts out',UsagePing.optedOut({doNotTrack:'1'},{}));
assertT('window.doNotTrack opts out',UsagePing.optedOut({},{doNotTrack:'1'}));
assertF('no signal = not opted out',UsagePing.optedOut({doNotTrack:null},{}));
assert('GPC → nothing sent',UsagePing.prepare(env({nav:{globalPrivacyControl:true}})),null);

section('UsagePing — ID and once per day');
const s=memStore();
const p1=UsagePing.prepare(env({store:s}));
assertT('first visit prepares a ping',!!p1);
assertT('ID is 32 lowercase hex',/^[0-9a-f]{32}$/.test(p1.id));
assert('day is local date',p1.today,'2026-12-21');
assert('ID stored in localStorage',s._m.tls3_anonId,p1.id);
assertF('day not marked sent before server confirms','tls3_anonDay' in s._m);
s.setItem('tls3_anonDay','2026-12-21');
assert('same day → no second ping',UsagePing.prepare(env({store:s})),null);
const p2=UsagePing.prepare(env({store:s,now:new Date(2026,11,22,9)}));
assert('next day → same ID reused',p2&&p2.id,p1.id);
const s2=memStore({tls3_anonId:'not-an-id'});
const p3=UsagePing.prepare(env({store:s2}));
assertT('bad stored ID replaced',/^[0-9a-f]{32}$/.test(p3.id));
assert('no crypto → nothing sent',UsagePing.prepare(env({cryptoObj:null})),null);
assert('no storage → nothing sent',UsagePing.prepare(env({store:null})),null);
assert('payload keys are only id+day',Object.keys(p1).sort().join(','),'id,today');

section('UsagePing.send() — real execution with fake browser');
async function runSend(o){
  o=o||{};
  const store=memStore(o.store);const calls=[];
  const win={location:o.loc||loc('app.timelinestudio.io'),localStorage:o.throwStore?{getItem(){throw new Error('denied')},setItem(){throw new Error('denied')}}:store,crypto:fakeCrypto};
  const fetchFn=(url,opts)=>{calls.push({url,opts});return o.fetchFail?Promise.reject(new Error('blocked')):Promise.resolve({ok:o.ok!==false})};
  const ctx={Uint8Array,Array,String,Date,window:win,navigator:o.nav||{},fetch:o.noFetch?undefined:fetchFn,setTimeout};
  const UP=vm.runInNewContext(block+';UsagePing',ctx);
  let threw=false;try{UP.send()}catch(e){threw=true}
  await new Promise(r=>setTimeout(r,5));
  return{calls,store,threw};
}

(async()=>{
  let r=await runSend();
  assert('one request sent',r.calls.length,1);
  assert('sent to the Worker endpoint',r.calls[0].url,'https://timeline-studio-usage.adamjdrotar.workers.dev/v1/active');
  assert('method POST',r.calls[0].opts.method,'POST');
  assertT('body is exactly the 32-hex ID',/^[0-9a-f]{32}$/.test(r.calls[0].opts.body));
  assert('body equals stored ID',r.calls[0].opts.body,r.store._m.tls3_anonId);
  assert('content type text/plain',r.calls[0].opts.headers['Content-Type'],'text/plain');
  assert('credentials omitted',r.calls[0].opts.credentials,'omit');
  assert('no referrer',r.calls[0].opts.referrerPolicy,'no-referrer');
  assertT('day marked after OK response',/^\d{4}-\d{2}-\d{2}$/.test(r.store._m.tls3_anonDay||''));
  r=await runSend({ok:false});
  assertF('day NOT marked when server refuses','tls3_anonDay' in r.store._m);
  r=await runSend({fetchFail:true});
  assertF('blocked fetch: no throw',r.threw);
  assertF('blocked fetch: day not marked','tls3_anonDay' in r.store._m);
  r=await runSend({throwStore:true});
  assertF('storage throws (private mode): no throw',r.threw);
  assert('storage throws: nothing sent',r.calls.length,0);
  r=await runSend({noFetch:true});
  assertF('no fetch API: no throw',r.threw);
  r=await runSend({loc:{protocol:'file:',hostname:''}});
  assert('file:// copy: nothing sent',r.calls.length,0);
  r=await runSend({nav:{doNotTrack:'1'}});
  assert('DNT: nothing sent',r.calls.length,0);
  r=await runSend({store:{tls3_anonDay:UsagePing.localDay(new Date())}});
  assert('already sent today: nothing sent',r.calls.length,0);

section('Worker — origin and input checks');
  const wsrc=fs.readFileSync(path.join(__dirname,'../../worker/usage-worker.js'),'utf8');
  const mod=await import('data:text/javascript;base64,'+Buffer.from(wsrc).toString('base64'));
  const W=mod.default;
  const rows=[];let dayCount=0;let limiterOk=true;const limiterKeys=[];
  const envW={DB:{prepare:sql=>({bind:(...a)=>({run:async()=>{rows.push({sql,a})},first:async()=>({n:dayCount})})})},
    LIMITER:{limit:async({key})=>{limiterKeys.push(key);return{success:limiterOk}}}};
  const req=(o)=>new Request('https://x.workers.dev'+(o.path||'/v1/active'),{method:o.method||'POST',headers:Object.assign({'Content-Type':'text/plain'},o.origin===undefined?{Origin:'https://app.timelinestudio.io'}:(o.origin?{Origin:o.origin}:{})),body:(o.method||'POST')==='POST'?(o.body===undefined?'0123456789abcdef0123456789abcdef':o.body):undefined});
  const st=async o=>(await W.fetch(req(o),envW)).status;
  assert('valid ping → 204',await st({}),204);
  assert('one row written',rows.length,1);
  assert('row holds only day + id',rows[0].a.length,2);
  assert('row id is the ID sent',rows[0].a[1],'0123456789abcdef0123456789abcdef');
  assertT('row day is a date',/^\d{4}-\d{2}-\d{2}$/.test(rows[0].a[0]));
  assertIncludes('duplicates ignored',rows[0].sql,'INSERT OR IGNORE');
  assert('GitHub Pages origin → 204',await st({origin:'https://adrotar21.github.io'}),204);
  assert('preview origin → 204',await st({origin:'https://feature-x.timeline-studio-c9l.pages.dev'}),204);
  assert('missing origin → 403',await st({origin:null}),403);
  assert('other origin → 403',await st({origin:'https://example.com'}),403);
  assert('lookalike origin → 403',await st({origin:'https://app.timelinestudio.io.evil.com'}),403);
  assert('wrong path → 404',await st({path:'/'}),404);
  assert('GET → 405',await st({method:'GET'}),405);
  assert('OPTIONS → 204',await st({method:'OPTIONS'}),204);
  assert('bad ID → 400',await st({body:'hello'}),400);
  assert('uppercase ID → 400',await st({body:'0123456789ABCDEF0123456789ABCDEF'}),400);
  assert('JSON body → 400',await st({body:'{"id":"0123456789abcdef0123456789abcdef"}'}),400);
  assert('oversized body → 413',await st({body:'a'.repeat(5000)}),413);
  const resp=await W.fetch(req({}),envW);
  assert('CORS echoes allowed origin only',resp.headers.get('Access-Control-Allow-Origin'),'https://app.timelinestudio.io');
  assert('no cookies set',resp.headers.get('Set-Cookie'),null);
  assert('rows written for allowed pings only',rows.length,4);
  /* Declared Content-Length over the cap */
  const clReq=new Request('https://x.workers.dev/v1/active',{method:'POST',headers:{Origin:'https://app.timelinestudio.io','Content-Length':'9999'},body:'0123456789abcdef0123456789abcdef'});
  assert('declared Content-Length > 64 → 413',(await W.fetch(clReq,envW)).status,413);
  /* Streamed (chunked, no Content-Length) oversized body */
  const big=new ReadableStream({start(c){for(let i=0;i<100;i++)c.enqueue(new TextEncoder().encode('aaaaaaaaaa'));c.close()}});
  const chReq=new Request('https://x.workers.dev/v1/active',{method:'POST',headers:{Origin:'https://app.timelinestudio.io'},body:big,duplex:'half'});
  assert('streamed oversized body → 413',(await W.fetch(chReq,envW)).status,413);
  /* Rate limit */
  const before=rows.length;
  limiterOk=false;
  assert('rate-limited → 429',await st({}),429);
  assert('rate-limited: no row written',rows.length,before);
  limiterOk=true;
  assertT('limiter keyed by connecting IP (not stored)',limiterKeys.length>0);
  /* Daily cap */
  dayCount=50000;
  assert('daily cap reached → 429',await st({}),429);
  assert('daily cap: no row written',rows.length,before);
  dayCount=0;
  assert('works again under cap',await st({}),204);
  const{failed}=summary();
  process.exit(failed?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
