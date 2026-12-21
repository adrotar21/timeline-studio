/**
 * Timeline Studio — anonymous active-user counter (Cloudflare Worker)
 *
 * Deployed as the Worker "timeline-studio-usage" with a D1 binding named DB
 * (database "timeline-studio-usage"). NOT part of the app: the app is still
 * the three static files. This file is kept here as the record of what runs.
 *
 * Also serves GET /v1/stats: public, read-only, aggregate counts only (never
 * IDs), for the phone widget. Any origin, no cookies, cached ~60 s.
 *
 * Accepts: POST /v1/active from the app's own origins only. Body is either
 * JSON {"id":"<32 hex>","v":"<x.y.z>"} (v0.49.2+) or the bare 32-hex ID
 * (v0.49.1, still accepted so cached copies keep counting).
 * Stores: (day in America/Detroit, id, site = which copy, version or NULL,
 * hour 0-23 in America/Detroit of the first ping that day).
 * site is one of the fixed hosts below (all preview deploys collapse to the
 * one pages.dev name), never text taken from the request. Nothing else — no IP, no user agent, no cookies, no
 * project data. Duplicate pings on the
 * same day are ignored by the primary key. A per-IP rate limit (LIMITER,
 * IP used transiently, never stored) and a daily row cap limit abuse.
 * Keep Workers Logs / Logpush OFF for this Worker so request metadata
 * (IP, user agent) is not retained.
 */
const ALLOWED_ORIGINS = new Set([
  'https://app.timelinestudio.io',
  'https://adrotar21.github.io',
  'https://timeline-studio-c9l.pages.dev',
]);
const PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]{1,63}\.timeline-studio-c9l\.pages\.dev$/;
const ID_RE = /^[0-9a-f]{32}$/;
const PATH = '/v1/active';
const STATS_PATH = '/v1/stats';
const STATS_TTL_MS = 60 * 1000;
export const SITES = {
  github: 'adrotar21.github.io',
  cloudflare: 'app.timelinestudio.io',
  preview: 'timeline-studio-c9l.pages.dev',
};
const MAX_BODY = 128;
const VER_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const DAILY_ROW_CAP = 2000; // bounds writes and stats scan size even under abuse

/* Read at most `max` bytes of the body; returns null if it is longer. */
export async function readCapped(request, max) {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { try { await reader.cancel(); } catch (e) {} return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.byteLength; }
  return new TextDecoder().decode(all);
}

/* Parse the body; returns {id, version} or null if malformed. */
export function parseBody(text) {
  const t = String(text || '').trim();
  if (ID_RE.test(t)) return { id: t, version: null };
  if (t[0] !== '{') return null;
  let o;
  try { o = JSON.parse(t); } catch (e) { return null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const keys = Object.keys(o);
  if (keys.some(k => k !== 'id' && k !== 'v')) return null;
  if (typeof o.id !== 'string' || !ID_RE.test(o.id)) return null;
  let version = null;
  if ('v' in o) {
    if (typeof o.v !== 'string' || !VER_RE.test(o.v)) return null;
    version = o.v;
  }
  return { id: o.id, version };
}

/* Which copy of the app, as one of the fixed SITES hosts (origin is already
   allow-listed). Previews of any branch collapse to the one pages.dev name. */
export function siteFromOrigin(origin) {
  if (origin === 'https://' + SITES.github) return SITES.github;
  if (origin === 'https://' + SITES.cloudflare) return SITES.cloudflare;
  return SITES.preview;
}

export function originAllowed(origin) {
  return !!origin && (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN_RE.test(origin));
}

export function hourInDetroit(date) {
  const h = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Detroit', hour: '2-digit', hourCycle: 'h23',
  }).format(date || new Date());
  return Number(h) % 24;
}

export function dayInDetroit(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date || new Date());
}

/* YYYY-MM-DD minus n days (calendar arithmetic, no time zone involved). */
export function minusDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d - n));
  return t.toISOString().slice(0, 10);
}

/* Aggregate counts only — no IDs ever leave the database. */
export async function buildStats(db, now) {
  const today = dayInDetroit(now);
  const d7 = minusDays(today, 6), d14 = minusDays(today, 13), d30 = minusDays(today, 29);
  const [daily, perSite, totals, versions, hours] = await db.batch([
    db.prepare('SELECT day, site, COUNT(*) AS n FROM active_days WHERE day >= ?1 GROUP BY day, site').bind(d14),
    db.prepare('SELECT site, COUNT(DISTINCT CASE WHEN day = ?1 THEN uid END) AS today, COUNT(DISTINCT CASE WHEN day >= ?2 THEN uid END) AS last7, COUNT(DISTINCT uid) AS last30 FROM active_days WHERE day >= ?3 GROUP BY site').bind(today, d7, d30),
    db.prepare('SELECT COUNT(DISTINCT CASE WHEN day = ?1 THEN uid END) AS today, COUNT(DISTINCT CASE WHEN day >= ?2 THEN uid END) AS last7, COUNT(DISTINCT uid) AS last30 FROM active_days WHERE day >= ?3').bind(today, d7, d30),
    db.prepare('SELECT version, COUNT(DISTINCT uid) AS users FROM active_days WHERE day >= ?1 GROUP BY version ORDER BY users DESC LIMIT 10').bind(d7),
    db.prepare('SELECT hour, SUM(CASE WHEN day >= ?1 THEN 1 ELSE 0 END) AS last7, COUNT(*) AS last30 FROM active_days WHERE day >= ?2 AND hour IS NOT NULL GROUP BY hour').bind(d7, d30),
  ]);
  const hours7d = new Array(24).fill(0), hours30d = new Array(24).fill(0);
  for (const row of hours.results || []) {
    if (Number.isInteger(row.hour) && row.hour >= 0 && row.hour < 24) {
      hours7d[row.hour] = row.last7; hours30d[row.hour] = row.last30;
    }
  }
  const keyOf = (site) => {
    for (const [k, h] of Object.entries(SITES)) if (site === h) return k;
    return 'unknown'; // rows written before site was recorded
  };
  const keys = [...Object.keys(SITES), 'unknown'];
  const sites = {};
  for (const k of keys) sites[k] = { host: SITES[k] || null, today: 0, last7: 0, last30: 0 };
  for (const row of perSite.results || []) {
    const s = sites[keyOf(row.site)];
    s.today += row.today; s.last7 += row.last7; s.last30 += row.last30;
  }
  const series = [];
  for (let i = 13; i >= 0; i--) {
    const e = { day: minusDays(today, i), total: 0 };
    for (const k of keys) e[k] = 0;
    series.push(e);
  }
  const byDay = Object.fromEntries(series.map(e => [e.day, e]));
  for (const row of daily.results || []) {
    const e = byDay[row.day];
    if (!e) continue;
    e[keyOf(row.site)] += row.n; e.total += row.n;
  }
  const t = (totals.results || [])[0] || {};
  return {
    generated: now.toISOString(),
    timezone: 'America/Detroit',
    today,
    total: { today: t.today || 0, last7: t.last7 || 0, last30: t.last30 || 0 },
    sites,
    daily: series,
    versions7d: (versions.results || []).map(v => ({ version: v.version || '0.49.1 or older', users: v.users })),
    // Index = hour of day (0-23, Detroit time) of each user's first use that day
    hours7d,
    hours30d,
  };
}

let statsCache = { at: 0, body: null };
let statsInFlight = null;
export function _resetStatsCache() { statsCache = { at: 0, body: null }; statsInFlight = null; }
export function _ageStatsCache(ms) { statsCache.at -= ms; }

async function serveStats(request, env) {
  const base = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Max-Age': '86400',
  };
  const fail = (status) => new Response(null, { status, headers: { ...base, 'Cache-Control': 'no-store' } });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: base });
  if (request.method !== 'GET' && request.method !== 'HEAD') return fail(405);
  if (env.LIMITER) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env.LIMITER.limit({ key: 'stats:' + ip });
    if (!success) return fail(429);
  }
  const nowMs = Date.now();
  if (!statsCache.body || nowMs - statsCache.at > STATS_TTL_MS) {
    // One rebuild at a time per isolate; on error keep serving the last good body.
    if (!statsInFlight) {
      statsInFlight = buildStats(env.DB, new Date(nowMs))
        .then(stats => { statsCache = { at: Date.now(), body: JSON.stringify(stats) }; })
        .finally(() => { statsInFlight = null; });
    }
    try { await statsInFlight; } catch (e) { if (!statsCache.body) return fail(500); }
  }
  const headers = { ...base, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' };
  return new Response(request.method === 'HEAD' ? null : statsCache.body, { status: 200, headers });
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === STATS_PATH) return serveStats(request, env);
    if (url.pathname !== PATH) return new Response(null, { status: 404 });
    const origin = request.headers.get('Origin');
    if (!originAllowed(origin)) return new Response(null, { status: 403 });
    const headers = corsHeaders(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers });
    const declared = Number(request.headers.get('Content-Length') || 0);
    if (declared > MAX_BODY) return new Response(null, { status: 413, headers });
    const body = await readCapped(request, MAX_BODY);
    if (body === null) return new Response(null, { status: 413, headers });
    const parsed = parseBody(body);
    if (!parsed) return new Response(null, { status: 400, headers });
    // Per-IP rate limit: the IP is only used for this check and is never stored.
    if (env.LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return new Response(null, { status: 429, headers });
    }
    try {
      const now = new Date();
      const day = dayInDetroit(now);
      const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM active_days WHERE day = ?1')
        .bind(day).first();
      if (row && row.n >= DAILY_ROW_CAP) return new Response(null, { status: 429, headers });
      await env.DB.prepare('INSERT OR IGNORE INTO active_days (day, uid, site, version, hour) VALUES (?1, ?2, ?3, ?4, ?5)')
        .bind(day, parsed.id, siteFromOrigin(origin), parsed.version, hourInDetroit(now)).run();
    } catch (e) {
      return new Response(null, { status: 500, headers });
    }
    return new Response(null, { status: 204, headers });
  },
};
