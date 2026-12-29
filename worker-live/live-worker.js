/**
 * Timeline Studio — live co-editing relay (Cloudflare Worker + Durable Object)
 *
 * Deployed as the Worker "timeline-studio-live". It is separate from the usage
 * counter in ../worker and shares nothing with it.
 *
 * What it does: one small room per shared timeline. A room passes encrypted
 * messages between the browsers that have the link open, and keeps the latest
 * encrypted copy so people can come and go at different times.
 *
 * What it can NOT do: read anything. Timelines, names and cursor positions are
 * encrypted in the browser (AES-256-GCM) with a key that lives only in the part
 * of the link after "#", which browsers never send to a server. This Worker
 * sees: a random room number, message sizes and times, and — like any web
 * server, for the moment of the request — the caller's IP address (used for
 * rate limiting, never stored). Keep Workers Logs / Logpush OFF for it.
 *
 * Access check: each browser proves which link it has with a token derived from
 * the key in it (one-way, so the token does not reveal the key). Only hashes of
 * the tokens are stored. There are three:
 *   edit   the ordinary link: read and write
 *   view   the view-only link: read. What it sends is never stored or passed on,
 *          apart from its name for the editors' list of who is here. Enforced
 *          here, not in the page: the view-only link does not contain the edit token.
 *   owner  end the timeline, or replace its links (new keys, same room). While links are
 *          being replaced only the owner's browser can write (HOLD_SECONDS at most), so
 *          someone with a leaked link can't get in the way by editing without a pause.
 *
 * Wire format (binary frames, first byte = type). Server → browser:
 *   1 HELLO   json {conn, seq, peers, role, own, view, until, snapAt}
 *             conn: odd = has the view-only link. until: when it is removed if nobody returns
 *   2 SNAP    u32 seq, ciphertext
 *   3 UPDATE  u32 seq, u32 conn, ciphertext     (stored)
 *   4 LIVE    u32 conn, ciphertext              (passed on, not stored)
 *   5 PRES    u32 conn, ciphertext              (passed on, not stored)
 *   6 SYNCED  u32 seq
 *   7 ACK     u32 clientId, u32 seq, u32 rows since the last snapshot
 *   8 JOIN    u32 conn       9 LEAVE  u32 conn
 *  10 LIST    json [{id, at, size}]         earlier copies that can be restored
 *  11 COPY    u32 id, ciphertext
 *  12 ENDED   the timeline was deleted (sent before closing: a close can take seconds to arrive)
 *  13 MOVED   the owner replaced the links
 * Browser → server:
 *   2 SNAP    u32 seq, ciphertext   replaces the stored copy and rows ≤ seq
 *   3 UPDATE  u32 clientId, ciphertext
 *   4 LIVE    ciphertext            5 PRES  ciphertext
 *  10 LIST                          11 COPY u32 id
 * From a view-only connection only 5 is accepted; earlier versions are for editors.
 *
 * Because it can't read what it stores, it can't check that a room holds a
 * timeline. It is made useless as free storage instead: rooms are small, slow to
 * create in bulk, limited in number, removed when unused, and served only to the
 * app's own addresses. See LIMITS below and README.md.
 */
import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';

export const LIMITS = {
  // Size. A 50-item timeline is about 10 KB here, 300 items about 60 KB, 1,000 items about 190 KB.
  MAX_FIRST: 260_000,          // first copy of a new timeline
  MAX_MSG: 520_000,            // any one stored message
  MAX_PRES: 4_096,             // name + cursor
  MAX_LOG_BYTES: 1_500_000,    // changes since the last full copy
  MAX_ROWS: 2_000,
  MAX_HIST_BYTES: 1_500_000,   // earlier versions
  // Rate, per connection
  MSGS_PER_SEC: 40, MSG_BURST: 240,
  BYTES_PER_SEC: 60_000, BYTE_BURST: 1_600_000,
  MAX_CONNS: 30,               // people who can edit, at once
  MAX_VIEWERS: 100,            // people with the view-only link, at once
  VIEW_PER_SEC: 2, VIEW_BURST: 40,
  HOLD_SECONDS: 90,
  // New timelines
  POW_BITS: 18,                // about half a second of maths in the browser per timeline
  NEW_PER_ADDRESS_DAY: 40,     // an office can share one address, so not too tight
  NEW_PER_DAY: 200,            // whole service
  MAX_ROOMS: 1_500,            // whole service
  // Clean-up
  UNOPENED_HOURS: 24,          // created by a direct call but never opened in the app
  KEEP_DAYS: 365,              // since the last time anyone had it open
  KEEP_DAYS_NEW: 90,           // the same, while it has only been open on the day it was made
};
const DAY = 86_400_000;
const PROTO = 'tls-live.v1';
const ROOM_RE = /^[A-Za-z0-9_-]{22}$/;
const GATE = '__gate'; // not a possible room name
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const PREVIEW_RE = /^https:\/\/[a-z0-9-]{1,63}\.timeline-studio-c9l\.pages\.dev$/;
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

/* The addresses that offer live editing: the public app, and Cloudflare preview copies for
   testing. Keep in step with LiveLoader.HOSTS_LIVE in app.js. The GitHub Pages copy only counts
   while this Worker has the variable GITHUB_COPY = 1, so it can be switched on and off by itself. */
const ALLOWED_ORIGINS = new Set(['https://app.timelinestudio.io']);
const GITHUB_COPY = 'https://adrotar21.github.io';

export function originAllowed(origin, env) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin) || PREVIEW_RE.test(origin)) return true;
  if (origin === GITHUB_COPY) return !!(env && env.GITHUB_COPY === '1');
  return !!(env && env.ALLOW_LOCAL === '1') && LOCAL_RE.test(origin);
}

const b64url = (buf) => {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const sha256 = async (text) => b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
/* Proof of work: SHA-256("room.auth.nonce") must start with POW_BITS zero bits */
export async function powOk(room, auth, nonce, bits) {
  if (!Number.isSafeInteger(nonce) || nonce < 0) return false;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(room + '.' + auth + '.' + nonce)));
  for (let i = 0; i < bits; i++) if (h[i >> 3] & (0x80 >> (i & 7))) return false;
  return true;
}
/* constant-time string compare (both are fixed-length hashes) */
const same = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const cors = (origin) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Live-Admin',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
  'Cache-Control': 'no-store',
});

/* A WebSocket the browser can read a reason from (a refused upgrade gives page code no detail) */
function refuseSocket(code, reason) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.close(code, reason);
  return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': PROTO } });
}

/* Why live editing can't be used at the moment, told to the browser so that it can say so and
   try again less often: 'limit' = a daily limit of Cloudflare's free plan is used up (back at
   00:00 UTC, nothing is charged), 'off' = switched off with the variable PAUSED, 'trouble' = anything else.
   When the limit on requests to Workers is used up, this code doesn't run at all: the browser
   then only sees that it can't connect. */
const PAUSE = { limit: 507, off: 423, trouble: 502 };
export const pauseReason = (e) => (/free tier|free plan|spending cap|daily limit|exceeded allowed/i.test(String((e && e.message) || e)) ? 'limit' : 'trouble');
const paused = (why, isSocket, headers) => (isSocket ? refuseSocket(4031, why) : new Response(null, { status: PAUSE[why], headers }));

async function readCapped(request, max) {
  if (Number(request.headers.get('Content-Length') || 0) > max) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { try { await reader.cancel(); } catch (e) { /* already closed */ } return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.byteLength; }
  return all;
}

/* u16 header length, JSON header, then bytes (as .snap) */
function unpack(body) {
  try {
    const n = (body[0] << 8) | body[1];
    const h = JSON.parse(new TextDecoder().decode(body.subarray(2, 2 + n)));
    if (!h || typeof h !== 'object') return null;
    h.snap = body.slice(2 + n);
    return h;
  } catch (e) { return null; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/v1\/room\/([^/]+)$/);
    if (!m || !ROOM_RE.test(m[1])) return new Response(null, { status: 404 });
    const origin = request.headers.get('Origin');
    if (!originAllowed(origin, env)) return new Response(null, { status: 403 });
    const headers = cors(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const isSocket = request.headers.get('Upgrade') === 'websocket';
    // Off switch: Cloudflare dashboard > this Worker > Settings > Variables: PAUSED = 1. Nothing is deleted.
    if (env.PAUSED === '1') return paused('off', isSocket, headers);
    try { return await route(request, env, m[1], headers, isSocket); } catch (e) { return paused(pauseReason(e), isSocket, headers); }
  },
};

/* The door for the AI connector (../worker-ai). Only another Worker of the same Cloudflare account that is bound to
   this entry can call it; it has no public address, so nobody else can use it or pretend to be the connector.
   It does one thing: open a timeline with the key of its link, like a browser. It can't make, end or rekey one.
   The connector serves many people from one place, so it gets a limit of its own instead of sharing the one for a
   single address, and people who edit in a browser never run into it. */
export class Connector extends WorkerEntrypoint {
  async fetch(request) {
    const m = new URL(request.url).pathname.match(/^\/v1\/room\/([^/]+)$/);
    if (!m || !ROOM_RE.test(m[1])) return new Response(null, { status: 404 });
    if (request.method !== 'GET' || request.headers.get('Upgrade') !== 'websocket') return new Response(null, { status: 405 });
    if (this.env.PAUSED === '1') return refuseSocket(4031, 'off');
    try {
      if (this.env.AI_LIMITER && !(await this.env.AI_LIMITER.limit({ key: 'ai' })).success) return refuseSocket(4029, 'busy');
      return await openRoom(request, this.env, m[1]);
    } catch (e) { return refuseSocket(4031, pauseReason(e)); }
  }
}

async function openRoom(request, env, room) {
  const protos = (request.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((s) => s.trim());
  const token = (protos.find((p) => p.startsWith('a.')) || '').slice(2);
  const owner = (protos.find((p) => p.startsWith('o.')) || '').slice(2);
  if (!protos.includes(PROTO) || !TOKEN_RE.test(token)) return refuseSocket(4003, 'bad link');
  const pass = { Upgrade: 'websocket', 'X-Auth': await sha256(token) };
  if (TOKEN_RE.test(owner)) pass['X-Owner'] = await sha256(owner);
  return await env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(new Request('https://room/ws', { headers: pass }));
}

async function route(request, env, room, headers, isSocket) {
  // Per-IP limits. The IP is used for this check only and is never stored.
  // Generous on purpose: a whole office can share one address.
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const limiter = request.method === 'POST' ? env.CREATE_LIMITER : env.JOIN_LIMITER;
  if (limiter) {
    const { success } = await limiter.limit({ key: ip });
    if (!success) return isSocket ? refuseSocket(4029, 'busy') : new Response(null, { status: 429, headers });
  }
  if (isSocket) return await openRoom(request, env, room);
  const stub = env.ROOMS.get(env.ROOMS.idFromName(room));
  if (request.method === 'POST') {
    // Body: u16 header length, JSON header {auth, admin, view} (all hashes), then the encrypted first copy
    const body = await readCapped(request, LIMITS.MAX_FIRST + 1024);
    if (!body) return new Response(null, { status: 413, headers });
    const h = unpack(body);
    if (!h || !TOKEN_RE.test(h.auth || '') || !TOKEN_RE.test(h.admin || '') || h.snap.byteLength < 30) return new Response(null, { status: 400, headers });
    if (h.view != null && (!TOKEN_RE.test(h.view) || h.view === h.auth)) return new Response(null, { status: 400, headers });
    if (h.snap.byteLength > LIMITS.MAX_FIRST) return new Response(null, { status: 413, headers });
    if (!(await powOk(room, h.auth, h.pow, LIMITS.POW_BITS))) return new Response(null, { status: 400, headers });
    const gate = env.ROOMS.get(env.ROOMS.idFromName(GATE));
    const why = await gate.countNew(ip);
    if (why) return new Response(null, { status: why === 'address' ? 429 : 503, headers });
    let r = 0;
    try { r = await stub.create(h.auth, h.admin, h.snap, h.view || null); } finally { if (r !== 201) await gate.countGone().catch(() => {}); }
    return new Response(null, { status: r, headers });
  }
  if (request.method === 'PUT') {
    // Owner only. {op:'view', view}: switch on the view-only link of a timeline made before it existed.
    // {op:'hold'} / {op:'free'}: only the owner can write, while the next step is prepared.
    // {op:'rekey', auth, view, admin, seq, known:[ids], cur, hist:[[id, bytes]…]} + the current copy and the
    // earlier versions, all encrypted again under a new key: every link handed out before stops working.
    const admin = request.headers.get('X-Live-Admin') || '';
    if (!TOKEN_RE.test(admin)) return new Response(null, { status: 400, headers });
    const body = await readCapped(request, LIMITS.MAX_MSG + LIMITS.MAX_HIST_BYTES + 8192);
    if (!body) return new Response(null, { status: 413, headers });
    const h = unpack(body);
    const by = await sha256(admin);
    if (h && (h.op === 'hold' || h.op === 'free')) return new Response(null, { status: await stub.setHold(by, h.op === 'hold'), headers });
    if (!h || !TOKEN_RE.test(h.view || '')) return new Response(null, { status: 400, headers });
    if (h.op === 'view') return new Response(null, { status: await stub.setView(by, h.view), headers });
    if (h.op !== 'rekey' || !TOKEN_RE.test(h.auth || '') || !TOKEN_RE.test(h.admin || '') || h.view === h.auth || !Number.isSafeInteger(h.seq)) return new Response(null, { status: 400, headers });
    const parts = Array.isArray(h.hist) && h.hist.length <= 100 ? h.hist : null;
    const good = parts && [h.cur, ...parts.map((x) => Array.isArray(x) && Number.isSafeInteger(x[0]) && x[0] > 0 && x[1])].every((n) => Number.isSafeInteger(n) && n >= 30 && n <= LIMITS.MAX_MSG);
    const known = Array.isArray(h.known) && h.known.length <= 100 && h.known.every(Number.isSafeInteger);
    if (!good || !known || h.cur + parts.reduce((a, x) => a + x[1], 0) !== h.snap.byteLength) return new Response(null, { status: 400, headers });
    let off = h.cur;
    const hist = parts.map(([id, n]) => { const d = h.snap.slice(off, off + n); off += n; return [id, d]; });
    return new Response(null, { status: await stub.rekey(by, { auth: h.auth, view: h.view, admin: h.admin, seq: h.seq, known: h.known, snap: h.snap.slice(0, h.cur), hist }), headers });
  }
  if (request.method === 'DELETE') {
    const admin = request.headers.get('X-Live-Admin') || '';
    if (!TOKEN_RE.test(admin)) return new Response(null, { status: 400, headers });
    return new Response(null, { status: await stub.destroy(await sha256(admin)), headers });
  }
  return new Response(null, { status: 405, headers });
}

const frame = (type, nums, body) => {
  const b = body ? new Uint8Array(body) : new Uint8Array(0);
  const out = new Uint8Array(1 + nums.length * 4 + b.byteLength);
  const dv = new DataView(out.buffer);
  out[0] = type;
  nums.forEach((n, i) => dv.setUint32(1 + i * 4, n >>> 0));
  out.set(b, 1 + nums.length * 4);
  return out;
};

const isView = (ws) => !!((ws.deserializeAttachment() || {}).conn & 1);

export class LiveRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.buckets = new Map();
    // Keep-alive pings are answered without waking the room, so an idle room costs nothing
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.ready = [...this.sql.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='meta'")].length > 0;
    this.gen = this.ready ? this.meta('gen') || 0 : 0; // goes up when the links are replaced
    this.hold = this.ready ? this.meta('hold') || 0 : 0;
  }
  meta(k) { const r = [...this.sql.exec('SELECT v FROM meta WHERE k=?', k)][0]; return r ? r.v : null; }
  setMeta(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta (k,v) VALUES (?,?)', k, v); }

  /* Only the one object named GATE uses these two. Addresses are kept as hashes with a
     random salt, and both are thrown away when the day changes. */
  async countNew(ip) {
    const day = new Date().toISOString().slice(0, 10);
    let g = await this.ctx.storage.get('gate');
    if (!g) g = { rooms: 0 };
    if (g.day !== day) { g.day = day; g.n = 0; g.salt = crypto.randomUUID(); g.by = {}; }
    const who = (await sha256(g.salt + ip)).slice(0, 12);
    if ((g.by[who] || 0) >= LIMITS.NEW_PER_ADDRESS_DAY) return 'address';
    if (g.n >= LIMITS.NEW_PER_DAY || g.rooms >= LIMITS.MAX_ROOMS) return 'service';
    g.by[who] = (g.by[who] || 0) + 1; g.n++; g.rooms++;
    await this.ctx.storage.put('gate', g);
    if ((await this.ctx.storage.getAlarm()) == null) await this.ctx.storage.setAlarm(Date.parse(day) + DAY + 60_000);
    return '';
  }
  async countGone() {
    const g = await this.ctx.storage.get('gate');
    if (g && g.rooms > 0) { g.rooms--; await this.ctx.storage.put('gate', g); }
  }

  async create(auth, admin, snap, view) {
    if (this.ready) return 409;
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('CREATE TABLE meta (k TEXT PRIMARY KEY, v)');
      this.sql.exec('CREATE TABLE snap (id INTEGER PRIMARY KEY, at INTEGER, seq INTEGER, data BLOB)'); // id 0 = current, others = earlier versions
      this.sql.exec('CREATE TABLE log (seq INTEGER PRIMARY KEY, data BLOB)');
      this.setMeta('auth', auth); this.setMeta('admin', admin); this.setMeta('created', Date.now());
      if (view) this.setMeta('view', view);
      this.sql.exec('INSERT INTO snap (id,at,seq,data) VALUES (0,?,0,?)', Date.now(), snap);
    });
    this.ready = true;
    await this.ctx.storage.setAlarm(Date.now() + LIMITS.UNOPENED_HOURS * 3_600_000);
    return 201;
  }
  async destroy(adminHash) {
    if (!this.ready) return 404;
    if (!same(this.meta('admin'), adminHash)) return 403;
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(frame(12, [])); ws.close(4010, 'ended'); } catch (e) { /* gone */ } }
    await this.wipe();
    return 204;
  }
  setView(adminHash, view) {
    if (!this.ready) return 404;
    if (!same(this.meta('admin'), adminHash)) return 403;
    if (this.meta('view')) return same(this.meta('view'), view) ? 204 : 409;
    this.setMeta('view', view);
    return 204;
  }
  setHold(adminHash, on) {
    if (!this.ready) return 404;
    if (!same(this.meta('admin'), adminHash)) return 403;
    this.hold = on ? Date.now() + LIMITS.HOLD_SECONDS * 1000 : 0;
    this.setMeta('hold', this.hold);
    return 204;
  }
  /* New keys, same room. All or nothing, and only if nothing changed since the owner's copy. */
  rekey(adminHash, n) {
    if (!this.ready) return 404;
    if (!same(this.meta('admin'), adminHash)) return 403;
    const ids = [...this.sql.exec('SELECT id FROM snap WHERE id>0')].map((r) => r.id);
    if (n.seq !== this.lastSeq() || ids.some((id) => !n.known.includes(id))) return 409;
    this.ctx.storage.transactionSync(() => {
      const old = [this.meta('auth'), this.meta('view'), ...String(this.meta('old') || '').split(' ')].filter(Boolean).slice(0, 20);
      this.setMeta('old', old.join(' ')); // only to tell people "replaced" instead of "wrong link"
      this.setMeta('auth', n.auth); this.setMeta('view', n.view); this.setMeta('admin', n.admin);
      this.sql.exec('UPDATE snap SET data=?, seq=? WHERE id=0', n.snap, n.seq);
      this.sql.exec('DELETE FROM log');
      const kept = new Set(n.hist.map((h) => h[0])); // what the owner could not read is dropped
      for (const id of ids) if (!kept.has(id)) this.sql.exec('DELETE FROM snap WHERE id=?', id);
      for (const [id, data] of n.hist) this.sql.exec('UPDATE snap SET data=? WHERE id=?', data, id);
      this.setMeta('gen', this.gen + 1); this.setMeta('hold', 0);
    });
    this.gen++; this.hold = 0; // a connection that ignores the close below is not listened to any more
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(frame(13, [])); ws.close(4003, 'replaced'); } catch (e) { /* gone */ } }
    return 204;
  }
  async wipe() {
    this.ready = false;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    try { await this.env.ROOMS.get(this.env.ROOMS.idFromName(GATE)).countGone(); } catch (e) { /* only a counter */ }
  }
  /* Deletion clock: restarts on every visit, written at most once a day */
  keepUntil() {
    const now = Date.now();
    return now + (now - (this.meta('created') || 0) > 20 * 3_600_000 ? LIMITS.KEEP_DAYS : LIMITS.KEEP_DAYS_NEW) * DAY;
  }
  async touch() {
    const due = this.keepUntil();
    const cur = await this.ctx.storage.getAlarm();
    if (cur == null || Math.abs(due - cur) > DAY) await this.ctx.storage.setAlarm(due);
  }
  async alarm() {
    if (!this.ready) { // GATE only: forget yesterday's hashed addresses even if nobody starts a timeline today
      const g = await this.ctx.storage.get('gate');
      if (g) await this.ctx.storage.put('gate', { rooms: g.rooms });
      return;
    }
    if (this.ctx.getWebSockets().length) { await this.ctx.storage.setAlarm(this.keepUntil()); return; }
    await this.wipe();
  }

  lastSeq() {
    const a = [...this.sql.exec('SELECT MAX(seq) AS s FROM log')][0].s;
    return a == null ? [...this.sql.exec('SELECT seq FROM snap WHERE id=0')][0].seq : a;
  }

  async fetch(request) {
    if (!this.ready) return refuseSocket(4004, 'not found');
    const auth = request.headers.get('X-Auth');
    const role = same(this.meta('auth'), auth) ? 'edit' : same(this.meta('view'), auth) ? 'view' : '';
    if (!role) return refuseSocket(4003, String(this.meta('old') || '').split(' ').includes(auth) ? 'replaced' : 'bad link');
    const own = role === 'edit' && same(this.meta('admin'), request.headers.get('X-Owner'));
    this.dropStale();
    const all = this.ctx.getWebSockets().filter((w) => w.readyState === 1);
    const others = all.filter((w) => !isView(w)); // people with the view-only link are not told who else is looking
    if (role === 'edit' ? others.length >= LIMITS.MAX_CONNS : all.length - others.length >= LIMITS.MAX_VIEWERS) return refuseSocket(4008, 'full');
    const [client, server] = Object.values(new WebSocketPair());
    const conn = ((crypto.getRandomValues(new Uint32Array(1))[0] & ~1) | (role === 'view' ? 1 : 0)) >>> 0;
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ conn, at: Date.now(), gen: this.gen, own });
    const seq = this.lastSeq();
    const s = [...this.sql.exec('SELECT at,seq,data FROM snap WHERE id=0')][0];
    const peers = (role === 'edit' ? all : others).map((w) => w.deserializeAttachment().conn);
    // Everything below runs without a pause, so no update can slip in between
    server.send(frame(1, [], new TextEncoder().encode(JSON.stringify({ conn, seq, peers, role, own, view: !!this.meta('view'), until: this.keepUntil(), snapAt: s.at }))));
    server.send(frame(2, [s.seq], s.data));
    for (const r of this.sql.exec('SELECT seq,data FROM log ORDER BY seq')) server.send(frame(3, [r.seq, 0], r.data));
    server.send(frame(6, [seq]));
    this.cast(server, frame(8, [conn]));
    this.ctx.waitUntil(this.touch());
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': PROTO } });
  }

  cast(from, data) {
    const quiet = isView(from); // from a view-only connection: only the editors hear of it
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === from || ws.readyState !== 1 || (quiet && isView(ws))) continue;
      try { ws.send(data); } catch (e) { /* closing */ }
    }
  }
  /* A sleeping laptop can leave a dead connection behind: its pings stop */
  dropStale() {
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() || {};
      const last = Math.max(a.at || 0, +(this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0));
      if (now - last > 150_000) { try { ws.close(4000, 'idle'); } catch (e) { /* gone */ } this.cast(ws, frame(9, [a.conn || 0])); }
    }
  }
  allow(ws, size) {
    const now = Date.now();
    const [burst, rate] = isView(ws) ? [LIMITS.VIEW_BURST, LIMITS.VIEW_PER_SEC] : [LIMITS.MSG_BURST, LIMITS.MSGS_PER_SEC];
    let b = this.buckets.get(ws);
    if (!b) this.buckets.set(ws, (b = { t: now, n: burst, b: LIMITS.BYTE_BURST }));
    const dt = (now - b.t) / 1000;
    b.n = Math.min(burst, b.n + dt * rate) - 1;
    b.b = Math.min(LIMITS.BYTE_BURST, b.b + dt * LIMITS.BYTES_PER_SEC) - size;
    b.t = now;
    return b.n >= 0 && b.b >= 0;
  }

  async webSocketMessage(ws, msg) {
    // When storing fails (a daily limit is used up), say so. The sender still has the change and sends it again later.
    try { await this.onMessage(ws, msg); } catch (e) { try { ws.close(4031, pauseReason(e)); } catch (x) { /* gone */ } }
  }
  async onMessage(ws, msg) {
    if (this.env.PAUSED === '1') { ws.close(4031, 'off'); return; } // connections from before the switch
    if (!this.ready) { ws.close(4010, 'ended'); return; }
    if (!this.allow(ws, typeof msg === 'string' ? msg.length : msg.byteLength)) { ws.close(4029, 'too fast'); return; }
    if (typeof msg === 'string') return;
    const { conn, gen, own } = ws.deserializeAttachment();
    if ((gen || 0) !== this.gen) { ws.close(4003, 'replaced'); return; }
    const u8 = new Uint8Array(msg);
    const type = u8[0];
    if (type === 5) { if (u8.byteLength <= LIMITS.MAX_PRES) this.cast(ws, frame(5, [conn], u8.subarray(1))); return; }
    if (isView(ws)) { ws.close(4003, 'view only'); return; } // everything below changes something or reads earlier versions
    if ((type === 2 || type === 3 || type === 4) && !own && this.hold > Date.now()) { ws.close(4029, 'busy'); return; } // it comes back and sends again
    if (type === 4) { if (u8.byteLength <= LIMITS.MAX_MSG) this.cast(ws, frame(4, [conn], u8.subarray(1))); return; }
    if (type === 10) {
      const list = [...this.sql.exec('SELECT id,at,LENGTH(data) AS size FROM snap WHERE id>0 ORDER BY at DESC')];
      ws.send(frame(10, [], new TextEncoder().encode(JSON.stringify(list))));
      return;
    }
    if (type === 11 && u8.byteLength === 5) {
      const id = new DataView(msg).getUint32(1);
      const r = [...this.sql.exec('SELECT data FROM snap WHERE id=?', id)][0];
      if (r) { if (!own) this.allow(ws, r.data.byteLength); ws.send(frame(11, [id], r.data)); }
      return;
    }
    if (u8.byteLength < 6) return;
    const n = new DataView(msg).getUint32(1);
    const body = u8.slice(5);
    if (body.byteLength > LIMITS.MAX_MSG) { ws.close(4013, 'too big'); return; }
    if (type === 3) {
      const { c, b } = [...this.sql.exec('SELECT COUNT(*) AS c, COALESCE(SUM(LENGTH(data)),0) AS b FROM log')][0];
      if (c >= LIMITS.MAX_ROWS || b + body.byteLength > LIMITS.MAX_LOG_BYTES) { ws.close(4013, 'too big'); return; }
      const seq = this.lastSeq() + 1;
      this.sql.exec('INSERT INTO log (seq,data) VALUES (?,?)', seq, body);
      this.cast(ws, frame(3, [seq, conn], body));
      ws.send(frame(7, [n, seq, c + 1]));
    } else if (type === 2) {
      // A full copy from someone who has everything up to n: rows up to n are no longer
      // needed. The copy it replaces becomes an earlier version, at most one an hour.
      const cur = [...this.sql.exec('SELECT at,seq FROM snap WHERE id=0')][0];
      if (n <= cur.seq || n > this.lastSeq()) return;
      const now = Date.now();
      const newest = [...this.sql.exec('SELECT MAX(at) AS at, MAX(id) AS id FROM snap WHERE id>0')][0];
      this.ctx.storage.transactionSync(() => {
        if (newest.at == null || cur.at - newest.at >= 3_600_000) this.sql.exec('UPDATE snap SET id=? WHERE id=0', (newest.id || 0) + 1);
        else this.sql.exec('DELETE FROM snap WHERE id=0');
        this.sql.exec('INSERT INTO snap (id,at,seq,data) VALUES (0,?,?,?)', now, n, body);
        this.sql.exec('DELETE FROM log WHERE seq<=?', n);
        this.prune(now);
      });
    }
  }
  /* Earlier versions kept: the last 8, one a day for two weeks, one a week for half a year, within the size limit */
  prune(now) {
    const rows = [...this.sql.exec('SELECT id,at,LENGTH(data) AS size FROM snap WHERE id>0 ORDER BY at DESC')];
    const days = new Set();
    const weeks = new Set();
    let bytes = 0;
    rows.forEach((r, i) => {
      const day = Math.floor(r.at / DAY);
      const week = Math.floor(day / 7);
      const keep = (i < 8 || (!days.has(day) && now - r.at < 14 * DAY) || (!weeks.has(week) && now - r.at < 182 * DAY)) && bytes + r.size <= LIMITS.MAX_HIST_BYTES;
      if (keep) { days.add(day); weeks.add(week); bytes += r.size; } else this.sql.exec('DELETE FROM snap WHERE id=?', r.id);
    });
  }
  gone(ws) {
    this.buckets.delete(ws);
    const a = ws.deserializeAttachment();
    if (a) this.cast(ws, frame(9, [a.conn]));
  }
  async webSocketClose(ws, code) {
    this.gone(ws);
    try { ws.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000, ''); } catch (e) { /* closed */ }
  }
  async webSocketError(ws) { this.gone(ws); }
}
