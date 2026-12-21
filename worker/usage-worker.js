/**
 * Timeline Studio — anonymous active-user counter (Cloudflare Worker)
 *
 * Deployed as the Worker "timeline-studio-usage" with a D1 binding named DB
 * (database "timeline-studio-usage"). NOT part of the app: the app is still
 * the three static files. This file is kept here as the record of what runs.
 *
 * Accepts: POST /v1/active, body = a 32-char lowercase hex ID, from the app's
 * own origins only. Stores: (day in America/Detroit, id). Nothing else —
 * no IP, no user agent, no cookies, no project data. Duplicate pings on the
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
const PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.timeline-studio-c9l\.pages\.dev$/;
const ID_RE = /^[0-9a-f]{32}$/;
const PATH = '/v1/active';
const MAX_BODY = 64;
const DAILY_ROW_CAP = 50000; // stays well under D1's free daily write limit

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

export function originAllowed(origin) {
  return !!origin && (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN_RE.test(origin));
}

export function dayInDetroit(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date || new Date());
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
    const id = body.trim();
    if (!ID_RE.test(id)) return new Response(null, { status: 400, headers });
    // Per-IP rate limit: the IP is only used for this check and is never stored.
    if (env.LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return new Response(null, { status: 429, headers });
    }
    try {
      const day = dayInDetroit(new Date());
      const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM active_days WHERE day = ?1')
        .bind(day).first();
      if (row && row.n >= DAILY_ROW_CAP) return new Response(null, { status: 429, headers });
      await env.DB.prepare('INSERT OR IGNORE INTO active_days (day, uid) VALUES (?1, ?2)')
        .bind(day, id).run();
    } catch (e) {
      return new Response(null, { status: 500, headers });
    }
    return new Response(null, { status: 204, headers });
  },
};
