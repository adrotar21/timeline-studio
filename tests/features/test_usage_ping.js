#!/usr/bin/env node
/**
 * Timeline Studio — Anonymous active-user ping (UsagePing) + Worker + /v1/stats tests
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
const UsagePing=vm.runInNewContext(block+';UsagePing',{Uint8Array,Array,String,Date,JSON});

function memStore(init){const m=Object.assign({},init);return{getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{m[k]=String(v)},_m:m}}
const fakeCrypto={getRandomValues:b=>{for(let i=0;i<b.length;i++)b[i]=(i*37+11)&255;return b}};
const loc=h=>({protocol:'https:',hostname:h});
const env=(o)=>Object.assign({loc:loc('app.timelinestudio.io'),nav:{},win:{},store:memStore(),cryptoObj:fakeCrypto,now:new Date(2026,11,21,10)},o);

section('UsagePing — block present');
assertT('UsagePing block found in app.js',start>0&&block.length>200);
assertIncludes('armed at startup, sends only on interaction',appSrc,"UsagePing.arm(document);");
assertNotIncludes('never sends on page load',appSrc,"addEventListener('load',()=>setTimeout(()=>UsagePing.send()");
assertIncludes('send() swallows errors',block,'.catch(()=>this._retry())');
assertIncludes('send() wrapped in try/catch',block,'}catch(e){}');
assertIncludes('no cookies sent',block,"credentials:'omit'");
assertIncludes('no referrer sent',block,"referrerPolicy:'no-referrer'");
assert('only App field read is the version number',[...new Set(block.match(/App\.[A-Za-z_]+/g)||[])].join(','),'App._version');
assertIncludes('re-arms when a tab becomes visible',appSrc,"document.visibilityState==='visible')UsagePing.arm(document)");

section('UsagePing — host gating');
assertT('app.timelinestudio.io allowed',UsagePing.hostAllowed(loc('app.timelinestudio.io')));
assertT('GitHub Pages allowed',UsagePing.hostAllowed(loc('adrotar21.github.io')));
assertT('pages.dev allowed',UsagePing.hostAllowed(loc('timeline-studio-c9l.pages.dev')));
assertF('preview (test copy) not counted',UsagePing.hostAllowed(loc('abc123.timeline-studio-c9l.pages.dev')));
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
  const ctx={Uint8Array,Array,String,Date,JSON,window:win,navigator:o.nav||{},fetch:o.noFetch?undefined:fetchFn,setTimeout,App:o.noApp?undefined:{_version:o.ver||'0.49.2'}};
  const UP=vm.runInNewContext(block+';UsagePing',ctx);
  let threw=false;try{UP.send()}catch(e){threw=true}
  await new Promise(r=>setTimeout(r,5));
  return{calls,store,threw};
}

/* D1 stand-in backed by real SQLite (node:sqlite), so SQL actually runs */
function realD1(){
  const {DatabaseSync}=require('node:sqlite');
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(__dirname,'../../worker/schema.sql'),'utf8'));
  const stmt=(sql,params=[])=>({
    bind:(...p)=>stmt(sql,p),
    run:async()=>{db.prepare(sql).run(...params);return{success:true}},
    first:async()=>db.prepare(sql).get(...params)||null,
    all:async()=>({results:db.prepare(sql).all(...params)}),
  });
  return{_db:db,prepare:sql=>stmt(sql),batch:async list=>Promise.all(list.map(x=>x.all()))};
}

async function statsTests(mod){
  section('Worker — migration and real SQL');
  const W=mod.default;
  const {DatabaseSync}=require('node:sqlite');
  const old=new DatabaseSync(':memory:');
  old.exec('CREATE TABLE active_days (day TEXT NOT NULL, uid TEXT NOT NULL, PRIMARY KEY (day, uid)) WITHOUT ROWID;');
  old.prepare('INSERT INTO active_days VALUES (?1,?2)').run('2026-12-21','f'.repeat(32));
  old.exec('ALTER TABLE active_days ADD COLUMN site TEXT; ALTER TABLE active_days ADD COLUMN version TEXT; ALTER TABLE active_days ADD COLUMN hour INTEGER;');
  const kept=old.prepare('SELECT * FROM active_days').all();
  assert('migration keeps existing row',kept.length,1);
  assert('existing row gets NULL site',kept[0].site,null);
  assert('existing row gets NULL hour',kept[0].hour,null);

  const D=realD1();
  const envR={DB:D};
  const today=mod.dayInDetroit(new Date());
  const post=(origin,body)=>W.fetch(new Request('https://x/v1/active',{method:'POST',headers:{Origin:origin,'Content-Type':'text/plain'},body}),envR);
  const id=n=>n.toString(16).padStart(32,'0');
  assert('real insert (GitHub, v0.49.2) → 204',(await post('https://adrotar21.github.io',JSON.stringify({id:id(1),v:'0.49.2'}))).status,204);
  await post('https://adrotar21.github.io',JSON.stringify({id:id(2),v:'0.49.2'}));
  await post('https://app.timelinestudio.io',id(3));
  assert('duplicate same-day ping ignored',(await post('https://adrotar21.github.io',JSON.stringify({id:id(1),v:'0.49.2'}))).status,204);
  const ins=D._db.prepare('SELECT * FROM active_days ORDER BY uid').all();
  assert('3 rows stored',ins.length,3);
  assert('stored columns are exactly day,uid,site,version,hour',Object.keys(ins[0]).join(','),'day,uid,site,version,hour');
  assert('stored hour is the Detroit hour',ins[0].hour,mod.hourInDetroit(new Date()));
  assert('legacy ping stored with NULL version',ins[2].version,null);
  /* history: an older day for id 1, a NULL-site row, and a 40-day-old row (outside 30 days) */
  const add=D._db.prepare('INSERT INTO active_days VALUES (?1,?2,?3,?4,?5)');
  add.run(mod.minusDays(today,3),id(1),'adrotar21.github.io','0.49.1',9);
  add.run(today,id(9),null,null,null);
  add.run(mod.minusDays(today,40),id(7),'app.timelinestudio.io','0.48.0',9);
  add.run(mod.minusDays(today,10),id(8),'app.timelinestudio.io','0.49.0',14);

  section('Worker — /v1/stats');
  mod._resetStatsCache();
  const res=await W.fetch(new Request('https://x/v1/stats',{headers:{Origin:'https://anything.example'}}),envR);
  assert('stats → 200',res.status,200);
  assert('stats open to any origin',res.headers.get('Access-Control-Allow-Origin'),'*');
  assert('stats cache header',res.headers.get('Cache-Control'),'public, max-age=60');
  assert('stats sets no cookie',res.headers.get('Set-Cookie'),null);
  const raw=await res.text();const S=JSON.parse(raw);
  for(let n=1;n<=9;n++)assertNotIncludes('no ID in stats output (#'+n+')',raw,id(n));
  assert('today is Detroit day',S.today,today);
  assert('github today',S.sites.github.today,2);
  assert('cloudflare today',S.sites.cloudflare.today,1);
  assert('unknown today (pre-update row)',S.sites.unknown.today,1);
  assert('preview today',S.sites.preview.today,0);
  assert('github last7 (id1 counted once)',S.sites.github.last7,2);
  assert('cloudflare last30 includes 10-day-old, not 40-day-old',S.sites.cloudflare.last30,2);
  assert('cloudflare last7 excludes 10-day-old',S.sites.cloudflare.last7,1);
  assert('total today',S.total.today,4);
  assert('total last30',S.total.last30,5);
  assert('daily series has 14 days',S.daily.length,14);
  assert('series ends today',S.daily[13].day,today);
  assert('series starts 13 days back',S.daily[0].day,mod.minusDays(today,13));
  assert('today total in series',S.daily[13].total,4);
  assert('3-days-ago github in series',S.daily[10].github,1);
  assert('10-days-ago cloudflare in series',S.daily[3].cloudflare,1);
  const v=Object.fromEntries(S.versions7d.map(x=>[x.version,x.users]));
  assert('versions: 0.49.2 users',v['0.49.2'],2);
  assert('versions: NULL labeled as old',v['0.49.1 or older'],2);
  assert('versions: 0.49.1 (id1 three days ago)',v['0.49.1'],1);
  assertF('versions: 40-day-old excluded','0.48.0' in v);
  const hNow=mod.hourInDetroit(new Date());
  assert('hours arrays have 24 slots',S.hours7d.length+','+S.hours30d.length,'24,24');
  assert('hours7d: 3 user-days now (NULL hour excluded)',S.hours7d[hNow]+(hNow===9?-1:0),3);
  assert('hours7d: 9am from 3 days ago',S.hours7d[9]-(hNow===9?3:0),1);
  assert('hours7d: 2pm 10-day-old excluded',S.hours7d[14]-(hNow===14?3:0),0);
  assert('hours30d: 2pm 10-day-old included',S.hours30d[14]-(hNow===14?3:0),1);
  assert('hours30d: 40-day-old excluded (9am only 3-days-ago)',S.hours30d[9]-(hNow===9?3:0),1);
  assert('hourInDetroit midnight edge',mod.hourInDetroit(new Date('2026-12-21T05:00:00Z')),0);
  assert('hourInDetroit evening',mod.hourInDetroit(new Date('2026-12-22T03:30:00Z')),22);
  assert('hourInDetroit summer (EDT)',mod.hourInDetroit(new Date('2026-07-01T13:00:00Z')),9);
  assert('site hosts reported',S.sites.github.host+'|'+S.sites.cloudflare.host,'adrotar21.github.io|app.timelinestudio.io');
  /* cache: a new ping within 60 s is not reflected */
  await post('https://adrotar21.github.io',JSON.stringify({id:id(5),v:'0.49.2'}));
  const S2=JSON.parse(await (await W.fetch(new Request('https://x/v1/stats'),envR)).text());
  assert('cached for 60 s',S2.sites.github.today,2);
  mod._resetStatsCache();
  const S3=JSON.parse(await (await W.fetch(new Request('https://x/v1/stats'),envR)).text());
  assert('fresh after cache reset',S3.sites.github.today,3);
  assert('stats POST → 405',(await W.fetch(new Request('https://x/v1/stats',{method:'POST',body:'x'}),envR)).status,405);
  const limited={DB:D,LIMITER:{limit:async()=>({success:false})}};
  assert('stats rate-limited → 429',(await W.fetch(new Request('https://x/v1/stats'),limited)).status,429);
  const r429=await W.fetch(new Request('https://x/v1/stats'),limited);
  assert('429 not cacheable',r429.headers.get('Cache-Control'),'no-store');
  const r405=await W.fetch(new Request('https://x/v1/stats',{method:'POST',body:'x'}),envR);
  assert('405 not cacheable',r405.headers.get('Cache-Control'),'no-store');
  const head=await W.fetch(new Request('https://x/v1/stats',{method:'HEAD'}),envR);
  assert('HEAD → 200',head.status,200);
  const broken={DB:{batch:async()=>{throw new Error('db down')},prepare:()=>({bind:()=>({})})}};
  /* stale body served if a rebuild fails */
  mod._ageStatsCache(120000);
  const stale=await W.fetch(new Request('https://x/v1/stats'),broken);
  assert('DB error with cached body → stale 200',stale.status,200);
  assert('stale body is the last good one',JSON.parse(await stale.text()).sites.github.today,3);
  /* TTL expiry picks up new data */
  mod._resetStatsCache();
  await W.fetch(new Request('https://x/v1/stats'),envR);
  await post('https://adrotar21.github.io',JSON.stringify({id:id(6),v:'0.49.2'}));
  assert('within TTL: still old',JSON.parse(await (await W.fetch(new Request('https://x/v1/stats'),envR)).text()).sites.github.today,3);
  mod._ageStatsCache(61000);
  assert('after TTL: refreshed',JSON.parse(await (await W.fetch(new Request('https://x/v1/stats'),envR)).text()).sites.github.today,4);
  mod._resetStatsCache();
  const r500=await W.fetch(new Request('https://x/v1/stats'),broken);
  assert('stats DB error, nothing cached → 500, no detail',r500.status,500);
  assert('500 not cacheable',r500.headers.get('Cache-Control'),'no-store');
  /* versions list capped */
  for(let n=100;n<115;n++)D._db.prepare('INSERT INTO active_days VALUES (?1,?2,?3,?4,?5)').run(today,id(n),'app.timelinestudio.io','9.9.'+n,1);
  mod._resetStatsCache();
  assert('versions7d capped at 10',JSON.parse(await (await W.fetch(new Request('https://x/v1/stats'),envR)).text()).versions7d.length,10);
  assert('minusDays across month',mod.minusDays('2026-03-01',1),'2026-02-28');
  assert('minusDays across year',mod.minusDays('2027-01-05',13),'2026-12-23');
}

(async()=>{
  let r=await runSend();
  assert('one request sent',r.calls.length,1);
  assert('sent to the Worker endpoint',r.calls[0].url,'https://timeline-studio-usage.adamjdrotar.workers.dev/v1/active');
  assert('method POST',r.calls[0].opts.method,'POST');
  const sent=JSON.parse(r.calls[0].opts.body);
  assert('body holds only id + version',Object.keys(sent).sort().join(','),'id,v');
  assertT('body id is the 32-hex ID',/^[0-9a-f]{32}$/.test(sent.id));
  assert('body id equals stored ID',sent.id,r.store._m.tls3_anonId);
  assert('body version is the app version',sent.v,'0.49.2');
  assertNotIncludes('body has no site field (server reads Origin)',r.calls[0].opts.body,'site');
  assert('content type text/plain',r.calls[0].opts.headers['Content-Type'],'text/plain');
  assert('credentials omitted',r.calls[0].opts.credentials,'omit');
  assert('no referrer',r.calls[0].opts.referrerPolicy,'no-referrer');
  assertT('day marked after OK response',/^\d{4}-\d{2}-\d{2}$/.test(r.store._m.tls3_anonDay||''));
  r=await runSend({noApp:true});
  assert('no App → id only, still sent',Object.keys(JSON.parse(r.calls[0].opts.body)).join(','),'id');
  r=await runSend({ver:'0.49.2<script>'});
  assert('malformed version dropped',Object.keys(JSON.parse(r.calls[0].opts.body)).join(','),'id');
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

section('UsagePing — only real interaction sends');
  {
    const listeners={};
    const doc={addEventListener:(t,f,o)=>{(listeners[t]=listeners[t]||[]).push({f,o})},
      removeEventListener:(t,f)=>{listeners[t]=(listeners[t]||[]).filter(x=>x.f!==f)}};
    const store=memStore();const calls=[];
    const win={location:loc('app.timelinestudio.io'),localStorage:store,crypto:fakeCrypto};
    const ctx={Uint8Array,Array,String,Date,JSON,window:win,navigator:{},document:doc,setTimeout,App:{_version:'0.49.2'},
      fetch:(u,o)=>{calls.push(o);return Promise.resolve({ok:true})}};
    const UP=vm.runInNewContext(block+';UsagePing',ctx);
    UP.arm(doc);
    const fire=(t,trusted)=>(listeners[t]||[]).slice().forEach(x=>x.f({isTrusted:trusted}));
    await new Promise(r=>setTimeout(r,5));
    assert('page load alone: nothing sent',calls.length,0);
    assertT('listens for click/tap/wheel/key',['pointerdown','touchstart','wheel','keydown'].every(t=>(listeners[t]||[]).length===1));
    assertT('listeners are passive capture',listeners.pointerdown[0].o.passive===true&&listeners.pointerdown[0].o.capture===true);
    fire('pointerdown',false);fire('keydown',false);
    await new Promise(r=>setTimeout(r,5));
    assert('scripted (untrusted) events: nothing sent',calls.length,0);
    fire('pointerdown',true);
    await new Promise(r=>setTimeout(r,5));
    assert('first real click sends once',calls.length,1);
    assertT('listeners removed after first send',['pointerdown','touchstart','wheel','keydown'].every(t=>(listeners[t]||[]).length===0));
    UP.arm(doc);fire('keydown',true);
    await new Promise(r=>setTimeout(r,5));
    assert('re-armed same day: no second ping',calls.length,1);
    UP.arm(doc);UP.arm(doc);
    assert('arming twice adds no duplicate listeners',(listeners.keydown||[]).length,1);
  }
  {
    /* failed ping re-arms for the next interaction, at most twice per page */
    const listeners={};
    const doc={addEventListener:(t,f)=>{(listeners[t]=listeners[t]||[]).push({f})},
      removeEventListener:(t,f)=>{listeners[t]=(listeners[t]||[]).filter(x=>x.f!==f)}};
    const store=memStore();const calls=[];
    const ctx={Uint8Array,Array,String,Date,JSON,navigator:{},document:doc,setTimeout,App:{_version:'0.49.2'},
      window:{location:loc('adrotar21.github.io'),localStorage:store,crypto:fakeCrypto},
      fetch:()=>{calls.push(1);return Promise.reject(new Error('blocked'))}};
    const UP=vm.runInNewContext(block+';UsagePing',ctx);
    UP.arm(doc);
    const click=async()=>{(listeners.pointerdown||[]).slice().forEach(x=>x.f({isTrusted:true}));await new Promise(r=>setTimeout(r,5))};
    await click();assert('failed ping: sent once',calls.length,1);
    assertT('failed ping: re-armed',(listeners.pointerdown||[]).length===1);
    await click();await click();await click();
    assert('retries stop after 2',calls.length,3);
    assertF('day not marked after failures','tls3_anonDay' in store._m);
  }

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
  assert('row holds day, id, site, version, hour',rows[0].a.length,5);
  assertT('hour is 0-23',Number.isInteger(rows[0].a[4])&&rows[0].a[4]>=0&&rows[0].a[4]<24);
  assert('legacy bare-ID ping: version NULL',rows[0].a[3],null);
  assert('site is the Origin host',rows[0].a[2],'app.timelinestudio.io');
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
  assert('JSON with id only → 204',await st({body:'{"id":"0123456789abcdef0123456789abcdef"}'}),204);
  assert('JSON with id + version → 204',await st({body:'{"id":"0123456789abcdef0123456789abcdef","v":"0.49.2"}'}),204);
  const lastRow=rows[rows.length-1].a;
  assert('version stored',lastRow[3],'0.49.2');
  assert('JSON extra field → 400',await st({body:'{"id":"0123456789abcdef0123456789abcdef","v":"0.49.2","name":"x"}'}),400);
  assert('JSON bad version → 400',await st({body:'{"id":"0123456789abcdef0123456789abcdef","v":"1.2"}'}),400);
  assert('JSON version not a string → 400',await st({body:'{"id":"0123456789abcdef0123456789abcdef","v":1}'}),400);
  assert('JSON version with junk → 400',await st({body:'{"id":"0123456789abcdef0123456789abcdef","v":"0.49.2 OR 1=1"}'}),400);
  assert('JSON bad id → 400',await st({body:'{"id":"zz","v":"0.49.2"}'}),400);
  assert('JSON array → 400',await st({body:'["0123456789abcdef0123456789abcdef"]'}),400);
  assert('broken JSON → 400',await st({body:'{"id":'}),400);
  const ghBefore=rows.length;
  await st({origin:'https://adrotar21.github.io',body:'{"id":"0123456789abcdef0123456789abcdef","v":"0.49.2"}'});
  assert('GitHub copy recorded as its host',rows[ghBefore].a[2],'adrotar21.github.io');
  assertIncludes('INSERT names all five columns',rows[ghBefore].sql,'(day, uid, site, version, hour)');
  assert('whitespace-padded bare ID accepted',await st({body:'  0123456789abcdef0123456789abcdef\n'}),204);
  const pvBefore=rows.length;
  await st({origin:'https://some-branch-name.timeline-studio-c9l.pages.dev'});
  assert('preview branch host collapsed to fixed name',rows[pvBefore].a[2],'timeline-studio-c9l.pages.dev');
  assert('63-char preview label allowed',await st({origin:'https://'+'a'.repeat(63)+'.timeline-studio-c9l.pages.dev'}),204);
  assert('64-char preview label → 403',await st({origin:'https://'+'a'.repeat(64)+'.timeline-studio-c9l.pages.dev'}),403);
  assert('20k-char origin → 403',await st({origin:'https://'+'a'.repeat(20000)+'.timeline-studio-c9l.pages.dev'}),403);
  assert('__proto__ key → 400',await st({body:'{"id":"0123456789abcdef0123456789abcdef","__proto__":{"v":"1.2.3"}}'}),400);
  assert('oversized body → 413',await st({body:'a'.repeat(5000)}),413);
  const resp=await W.fetch(req({}),envW);
  assert('CORS echoes allowed origin only',resp.headers.get('Access-Control-Allow-Origin'),'https://app.timelinestudio.io');
  assert('no cookies set',resp.headers.get('Set-Cookie'),null);
  assert('rows written for allowed pings only',rows.length,10);
  /* Declared Content-Length over the cap */
  const clReq=new Request('https://x.workers.dev/v1/active',{method:'POST',headers:{Origin:'https://app.timelinestudio.io','Content-Length':'9999'},body:'0123456789abcdef0123456789abcdef'});
  assert('declared Content-Length > 128 → 413',(await W.fetch(clReq,envW)).status,413);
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
  dayCount=2000;
  assert('daily cap reached → 429',await st({}),429);
  assert('daily cap: no row written',rows.length,before);
  dayCount=0;
  assert('works again under cap',await st({}),204);
  await statsTests(mod);
  const{failed}=summary();
  process.exit(failed?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
