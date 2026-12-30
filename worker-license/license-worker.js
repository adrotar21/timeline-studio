/**
 * Timeline Studio — license keys and checkout (Cloudflare Worker)
 *
 * Makes, checks and emails license keys, and opens the Stripe checkout. Stripe is the authority on who
 * has paid: whenever something happens there (or may have), the subscription is read again from Stripe and
 * the license is set from that. So it doesn't matter if messages arrive twice, late or in the wrong order.
 *
 * Runs twice, with separate databases: "timeline-studio-license" (real sales, license.timelinestudio.io)
 * and "timeline-studio-license-test" (Stripe test mode). See README.md for settings.
 *
 * It answers "valid: false" only when it knows. If the database or Stripe can't be reached it answers 503,
 * and the app then leaves the customer's plan as it is.
 *
 * Never receives timelines. Keep Workers Logs and Logpush OFF: requests hold keys and addresses.
 */
const STRIPE_VERSION = '2026-12-16.endive';
const DAY = 86400;
/* What is sold. To change a price, change `lookup` too: Stripe prices can't be edited, a new one is made. */
export const PLAN = {
  tier: 'boardroom', product: 'tls_boardroom', name: 'Timeline Studio Boardroom',
  about: 'Unlimited swimlanes, unlimited items and priority support for Timeline Studio.',
  taxCode: 'txcd_10103001', // software as a service, business use
  lookup: 'tls_boardroom_year_14900', cents: 14900, trialDays: 30,
  founder: { coupon: 'tls_founder100', name: 'Founder price, first year', off: 5000, max: 100 },
};
const EVENTS = [
  'checkout.session.completed', 'checkout.session.expired',
  'customer.subscription.updated', 'customer.subscription.deleted', 'customer.subscription.paused', 'customer.subscription.resumed',
  'invoice.paid', 'invoice.payment_failed', 'charge.refunded', 'charge.dispute.closed',
];
/* Bump when setup() makes something new in Stripe */
const SETUP = '1:' + PLAN.lookup + ':' + PLAN.founder.coupon;
const RENEW_GRACE = 3 * DAY;   // Stripe charges a little after a period ends
const UNPAID_GRACE = 14 * DAY; // while Stripe retries a card that failed
const REFUND_SHARE = 0.85;      // this much of a payment back counts as all of it: the policy allows keeping the processing fees
const THANKS_DAYS = 2;         // how long the thank-you page shows the key

const now = () => Math.floor(Date.now() / 1000);
const iso = (s) => (s ? new Date(s * 1000).toISOString() : null);
const idOf = (x) => (x && typeof x === 'object' ? x.id : x) || null;

/* ── Keys ────────────────────────────────────────────────────────────── */
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O, U: 20 of these are 100 random bits
export function newKey(prefix) {
  const b = crypto.getRandomValues(new Uint8Array(20));
  return prefix + '-' + Array.from(b, (x) => ABC[x & 31]).join('').match(/.{5}/g).join('-');
}
/* As typed or pasted by a person, to the stored form; null if it can't be a key */
export function readKey(text, prefix) {
  if (typeof text !== 'string' || text.length > 100) return null;
  let s = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.startsWith(prefix) && s.length === prefix.length + 20) s = s.slice(prefix.length);
  s = s.replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 20 || [...s].some((c) => !ABC.includes(c))) return null;
  return prefix + '-' + s.match(/.{5}/g).join('-');
}
const prefixOf = (env) => (env.MODE === 'live' ? 'TLS' : 'TST');
export function maskEmail(e) {
  const m = /^([^@]+)@(.+)$/.exec(e || '');
  return m ? m[1][0] + '•••@' + m[2] : '';
}

/* ── Stripe ──────────────────────────────────────────────────────────── */
export class StripeError extends Error {
  constructor(status, body) {
    const e = (body && body.error) || {};
    super('Stripe ' + status + ' ' + (e.code || e.type || '') + ' ' + (e.message || ''));
    this.status = status; this.code = e.code; this.param = e.param;
  }
}
function form(o, at, out) {
  out = out || new URLSearchParams();
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    const name = at ? at + '[' + k + ']' : k;
    if (typeof v === 'object') form(v, name, out); else out.append(name, String(v));
  }
  return out;
}
/* A live key in the test copy, or the other way round, must never be used */
const keyFits = (env) => new RegExp('^(sk|rk)_' + (env.MODE === 'live' ? 'live' : 'test') + '_').test(env.STRIPE_KEY || '');
async function stripe(env, method, path, params, idem) {
  if (!keyFits(env)) throw new StripeError(0, { error: { code: env.STRIPE_KEY ? 'wrong_mode_key' : 'not_connected' } });
  const q = params ? form(params) : null;
  const headers = { Authorization: 'Bearer ' + env.STRIPE_KEY, 'Stripe-Version': STRIPE_VERSION };
  if (idem) headers['Idempotency-Key'] = idem;
  if (method === 'POST') headers['Content-Type'] = 'application/x-www-form-urlencoded';
  const r = await (env.FETCH || fetch)('https://api.stripe.com/v1/' + path + (method !== 'POST' && q ? '?' + q : ''), {
    method, headers, body: method === 'POST' ? String(q || '') : undefined, signal: AbortSignal.timeout(12000),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok || !body) throw new StripeError(r.status, body);
  return body;
}
const seg = (id) => encodeURIComponent(id);

/* ── Settings kept in the database ───────────────────────────────────── */
const getConf = async (env, name) => { const r = await env.DB.prepare('SELECT value FROM config WHERE name = ?1').bind(name).first(); return r ? r.value : null; };
const setConf = (env, name, value) => env.DB.prepare('INSERT INTO config (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2').bind(name, value).run();

/* Makes the product, price, founder coupon and webhook in Stripe, once. Safe to run again at any time. */
export async function setup(env) {
  const want = SETUP + ':' + env.BASE;
  if (await getConf(env, 'setup') === want) return;
  /* One at a time, or two webhooks would be made */
  const lock = await env.DB.prepare("INSERT INTO config (name, value) VALUES ('setup_lock', ?1) ON CONFLICT (name) DO UPDATE SET value = ?1 WHERE CAST(value AS INTEGER) < ?1 - 60").bind(now()).run();
  if (!lock.meta.changes) throw new Error('setup is already running');
  const exists = async (p) => { try { return await p; } catch (e) { if (e.code === 'resource_already_exists') return null; throw e; } };
  await exists(stripe(env, 'POST', 'products', { id: PLAN.product, name: PLAN.name, description: PLAN.about, tax_code: PLAN.taxCode }));
  let price = (await stripe(env, 'GET', 'prices', { lookup_keys: [PLAN.lookup], active: true, limit: 1 })).data[0];
  if (!price) {
    price = await stripe(env, 'POST', 'prices', {
      product: PLAN.product, currency: 'usd', unit_amount: PLAN.cents, recurring: { interval: 'year' }, lookup_key: PLAN.lookup, tax_behavior: 'exclusive',
    }, 'price-' + PLAN.lookup);
  }
  const f = PLAN.founder;
  /* 12 months and not "once": a coupon for one invoice could be used up by the $0 invoice of the trial.
     The first charge is on day 30, the second on day 395, so this covers the first year only. */
  await exists(stripe(env, 'POST', 'coupons', {
    id: f.coupon, name: f.name, amount_off: f.off, currency: 'usd', duration: 'repeating', duration_in_months: 12,
    max_redemptions: f.max, applies_to: { products: [PLAN.product] },
  }));
  /* Stripe shows a webhook's secret only when it is made, so one whose secret isn't here is replaced */
  const url = env.BASE + '/stripe';
  let hook = null;
  try { hook = JSON.parse(await getConf(env, 'webhook')); } catch (e) { /* none yet */ }
  const hooks = (await stripe(env, 'GET', 'webhook_endpoints', { limit: 100 })).data.filter((h) => h.url === url);
  if (!hook || !hooks.some((h) => h.id === hook.id && h.status === 'enabled')) {
    const h = await stripe(env, 'POST', 'webhook_endpoints', { url, enabled_events: EVENTS, api_version: STRIPE_VERSION, description: 'Timeline Studio license keys' });
    await setConf(env, 'webhook', JSON.stringify({ id: h.id, secret: h.secret }));
    for (const old of hooks) await stripe(env, 'DELETE', 'webhook_endpoints/' + seg(old.id));
  }
  await setConf(env, 'price', price.id);
  await setConf(env, 'setup', want);
  await env.DB.prepare("DELETE FROM config WHERE name = 'setup_lock'").run();
}
/* The last thing that went wrong, for whoever looks after this (logs are off). Stripe's and our own words only. */
const note = (env, where, e) => setConf(env, 'last_error', iso(now()) + ' ' + where + ': ' + String((e && e.message) || e).slice(0, 400)).catch(() => {});

/* ── From a Stripe subscription to a license ─────────────────────────── */
export function accessFrom(sub, refundedUntil) {
  const it = (sub.items && sub.items.data && sub.items.data[0]) || {};
  const start = it.current_period_start || sub.start_date || 0, end = it.current_period_end || null;
  const stops = sub.cancel_at || (sub.cancel_at_period_end ? end : null);
  const a = { status: 'active', reason: null, period_end: stops || end, renews: stops ? 0 : 1, trial: sub.status === 'trialing' ? 1 : 0, access_until: null };
  if (refundedUntil && end && end <= refundedUntil) return { ...a, status: 'ended', reason: 'refunded', renews: 0, trial: 0, access_until: now() };
  if (sub.status === 'active' || sub.status === 'trialing') a.access_until = stops || (end ? end + RENEW_GRACE : null);
  else if (sub.status === 'past_due') a.access_until = Math.min(start + UNPAID_GRACE, stops || Infinity);
  else return { ...a, status: 'ended', renews: 0, trial: 0, reason: sub.status === 'canceled' ? 'canceled' : 'unpaid', access_until: sub.ended_at || now() };
  return a;
}
/* Reads the subscription and updates its license, if there is one */
export async function sync(env, subId, extra) {
  const row = await env.DB.prepare('SELECT key, refunded_until FROM licenses WHERE subscription = ?1').bind(subId).first();
  if (!row) return null;
  const refunded = Math.max(row.refunded_until || 0, (extra && extra.refundedUntil) || 0) || null;
  const asked = now();
  const sub = await stripe(env, 'GET', 'subscriptions/' + seg(subId));
  const a = accessFrom(sub, refunded);
  /* An older answer that comes in late doesn't overwrite a newer one */
  await env.DB.prepare(`UPDATE licenses SET status = ?2, reason = ?3, access_until = ?4, period_end = ?5, renews = ?6, trial = ?7, synced_at = ?8,
    refunded_until = MAX(COALESCE(refunded_until, 0), ?9) WHERE key = ?1 AND synced_at <= ?8`)
    .bind(row.key, a.status, a.reason, a.access_until, a.period_end, a.renews, a.trial, asked, refunded || 0).run();
  /* A cancellation the customer asked for gets one email. cancel_mail: NULL = nothing to tell, below 0 = to be sent
     (minus the time of the request), above 0 = sent. Going on with the plan clears it, for the next time. */
  const why = sub.cancellation_details && sub.cancellation_details.reason;
  if (a.renews) await env.DB.prepare('UPDATE licenses SET cancel_mail = NULL WHERE key = ?1').bind(row.key).run();
  else if (a.reason === null || (a.reason === 'canceled' && why !== 'payment_failed' && why !== 'payment_disputed')) await env.DB.prepare('UPDATE licenses SET cancel_mail = ?2 WHERE key = ?1 AND cancel_mail IS NULL').bind(row.key, -(sub.canceled_at || asked)).run();
  /* Whoever got their money back must never be charged again. If this fails, Stripe's message comes again and the
     hourly run looks at it too. Canceling takes no money and gives none back. */
  if (a.reason === 'refunded' && sub.status !== 'canceled' && sub.status !== 'incomplete_expired') await stripe(env, 'DELETE', 'subscriptions/' + seg(subId));
  return env.DB.prepare('SELECT * FROM licenses WHERE key = ?1').bind(row.key).first();
}
/* Gives a finished checkout its license. Called by Stripe's message and by the thank-you page, whichever is first. */
export async function fulfil(env, sessionId) {
  const s = await stripe(env, 'GET', 'checkout/sessions/' + seg(sessionId), { expand: ['subscription'] });
  if (!s.metadata || s.metadata.app !== 'timeline-studio' || s.status !== 'complete' || !s.subscription) return { session: s, license: null };
  const sub = s.subscription, a = accessFrom(sub, null), t = now();
  const email = ((s.customer_details && s.customer_details.email) || s.customer_email || '').trim().toLowerCase() || null;
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO licenses (key, tier, email, source, status, reason, access_until, period_end, renews, trial, customer, subscription, created_at, synced_at, founder)
      VALUES (?1, ?2, ?3, 'stripe', ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12, ?13) ON CONFLICT (subscription) DO NOTHING`)
      .bind(newKey(prefixOf(env)), s.metadata.tier || PLAN.tier, email, a.status, a.reason, a.access_until, a.period_end, a.renews, a.trial, idOf(s.customer), sub.id, t, s.metadata.founder === '1' ? 1 : 0),
    env.DB.prepare(`INSERT INTO checkouts (session, state, founder, started_at, finished_at) VALUES (?1, 'completed', ?2, ?3, ?4)
      ON CONFLICT (session) DO UPDATE SET state = 'completed', finished_at = COALESCE(finished_at, ?4)`)
      .bind(s.id, s.metadata.founder === '1' ? 1 : 0, s.created || t, t),
  ]);
  const license = await env.DB.prepare('SELECT * FROM licenses WHERE subscription = ?1').bind(sub.id).first();
  return { session: s, license };
}
/* A payment that was paid back in full (or lost in a dispute) ends the period it paid for, and the subscription */
async function refunded(env, paymentIntent, charge) {
  if (!paymentIntent) return null;
  const r = await stripe(env, 'GET', 'invoice_payments', { payment: { type: 'payment_intent', payment_intent: paymentIntent }, expand: ['data.invoice'], limit: 1 });
  const inv = r.data[0] && r.data[0].invoice;
  const sub = subOfInvoice(inv);
  if (!sub) return null;
  const until = Math.max(0, ...((inv.lines && inv.lines.data) || []).map((l) => (l.period && l.period.end) || 0));
  const l = until ? await sync(env, sub, { refundedUntil: until }) : null;
  if (!charge || !l || l.reason !== 'refunded') return null; // a lost dispute, or an earlier year: nothing to tell
  await env.DB.prepare('UPDATE licenses SET refund_cents = ?2, refund_of = ?3 WHERE key = ?1 AND refund_cents IS NULL').bind(l.key, charge.currency === 'usd' ? charge.amount_refunded || 0 : 0, charge.amount || 0).run();
  return env.DB.prepare('SELECT * FROM licenses WHERE key = ?1').bind(l.key).first();
}
const subOfInvoice = (inv) => idOf(inv && inv.parent && inv.parent.subscription_details && inv.parent.subscription_details.subscription);

/* What this customer pays, in the words of the pricing page. Stripe's own email only names the first year's price. */
const usd = (cents) => '$' + (cents % 100 ? (cents / 100).toFixed(2) : cents / 100);
export const priceLine = (founder) => (founder ? usd(PLAN.cents - PLAN.founder.off) + ' for the first year and ' + usd(PLAN.cents) + ' a year after that' : usd(PLAN.cents) + ' a year') + ', plus tax where it applies. Cancel anytime.';
const trialLine = (l) => 'Your free trial runs until ' + day(l.period_end) + '. If you cancel before then, you pay nothing. After the trial, it’s ' + priceLine(l.founder);

/* ── Email (Resend) ──────────────────────────────────────────────────── */
const canMail = (env) => !!(env.RESEND_KEY && env.MAIL_FROM);
export function keyMail(env, rows, again) {
  const l = rows[0], many = rows.length > 1, link = (k) => env.APP_ORIGIN + '/#license=' + k;
  const text = [
    again ? 'Here ' + (many ? 'are your Timeline Studio license keys:' : 'is your Timeline Studio license key:') : 'Thanks for choosing Timeline Studio Boardroom. Here is your license key:', '',
    ...rows.map((r) => r.key + '\nTurn it on: ' + link(r.key) + '\n'),
    'Or open Timeline Studio, go to Settings > License & Upgrades and paste the key there. It works in every browser and computer you use.', '',
    ...(!again && l.trial && l.period_end ? [trialLine(l), ''] : []),
    ...(again ? [] : ['To cancel or change your card, go to app.link.com, choose Timeline Studio and click “Manage subscription”.', '']),
    'Keep this email. If you lose the key, get it again at ' + env.BASE + '/recover', '', 'Questions? Just reply to this email.',
  ].join('\n');
  const html = '<div style="font:16px/1.5 -apple-system,Segoe UI,Arial,sans-serif;color:#1f2937;max-width:520px">'
    + '<p>' + esc(text.split('\n')[0]) + '</p>'
    + rows.map((r) => '<p style="font:600 18px/1.4 Consolas,Menlo,monospace;background:#f3f4f6;border-radius:8px;padding:14px 16px;margin:16px 0 12px">' + esc(r.key) + '</p>'
      + '<p style="margin:0 0 20px"><a href="' + esc(link(r.key)) + '" style="background:#2C5F7C;color:#fff;text-decoration:none;border-radius:8px;padding:10px 18px;display:inline-block">Open Timeline Studio with this key</a></p>').join('')
    + text.split('\n').slice(2).filter((x) => /^(Or open|Your free|To cancel|Keep|Questions)/.test(x)).map((x) => '<p>' + esc(x) + '</p>').join('') + '</div>';
  return { subject: again ? 'Your Timeline Studio license key' + (many ? 's' : '') : 'Welcome to Timeline Studio Boardroom: your license key', text, html };
}
const day = (s) => new Date(s * 1000).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
async function mail(env, to, msg, idem) {
  const r = await (env.FETCH || fetch)('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(12000),
    headers: { Authorization: 'Bearer ' + env.RESEND_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': idem },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], reply_to: env.SUPPORT || undefined, ...msg }),
  });
  if (!r.ok) throw new Error('mail ' + r.status);
}
/* Sends a new key once. If it fails, the hourly run tries again, up to 8 times. */
export async function mailNew(env, l) {
  if (!canMail(env) || !l || !l.email || l.emailed_at || l.source !== 'stripe' || l.email_tries >= 8) return;
  await env.DB.prepare('UPDATE licenses SET email_tries = email_tries + 1 WHERE key = ?1').bind(l.key).run();
  await mail(env, l.email, keyMail(env, [l], false), 'new-' + l.key); // the same id each time: Resend won't send it twice
  await env.DB.prepare('UPDATE licenses SET emailed_at = ?2 WHERE key = ?1').bind(l.key, now()).run();
}

const plain = (lines) => ({ text: lines.join('\n\n'),
  html: '<div style="font:16px/1.5 -apple-system,Segoe UI,Arial,sans-serif;color:#1f2937;max-width:520px">' + lines.map((x) => '<p>' + esc(x) + '</p>').join('') + '</div>' });
const exact = (cents) => '$' + (cents / 100).toFixed(2);
export function refundMail(env, l) {
  const lines = [
    (!l.refund_cents ? 'Your payment for Timeline Studio Boardroom has been refunded.'
      : l.refund_of > l.refund_cents ? 'We’ve refunded ' + exact(l.refund_cents) + ' of your ' + exact(l.refund_of) + ' payment for Timeline Studio Boardroom. The ' + exact(l.refund_of - l.refund_cents) + ' difference is the payment processing fee, which our refund policy doesn’t cover: ' + env.SITE + '/refund'
        : 'We’ve refunded your full ' + exact(l.refund_cents) + ' payment for Timeline Studio Boardroom.'),
    'The money usually takes 5 to 10 business days to show up on your card or account.',
    'Your subscription is canceled, so you won’t be charged again. There is nothing else you need to do.',
    'Your license key ending in ' + l.key.slice(-5) + ' no longer works, and the app goes back to the Free plan. Your timelines are not affected.',
    'Questions, or not what you wanted? Just reply to this email.',
  ];
  return { subject: 'Your refund is on its way and your subscription is canceled', ...plain(lines) };
}
/* Once per license; the hourly run tries again for a week */
async function mailRefund(env, l) {
  if (!canMail(env) || !l.email || l.refund_cents === null || l.refund_mailed_at) return;
  await mail(env, l.email, refundMail(env, l), 'refund-' + l.key);
  await env.DB.prepare('UPDATE licenses SET refund_mailed_at = ?2 WHERE key = ?1').bind(l.key, now()).run();
}

export function cancelMail(env, l) {
  const ended = l.status !== 'active', plan = 'Timeline Studio Boardroom ';
  const lines = [
    l.trial ? 'Your ' + plan + 'free trial is canceled. You won’t be charged.' : 'Your ' + plan + 'subscription is canceled. You won’t be charged again.',
    (ended ? 'Your access has ended, and the app goes back to the Free plan.' : 'You keep Boardroom until ' + day(l.period_end) + '. After that, the app goes back to the Free plan.') + ' Your timelines are not affected.',
    ...(ended ? [] : ['Link (app.link.com), which handles our payments, may keep listing the plan until that date. That’s normal. To check, click “Manage subscription” there: it says “Cancellation scheduled”.']),
    ...(l.trial ? [] : ['Canceling doesn’t refund earlier payments. You can ask for a refund, minus processing fees, within 30 days of your first payment: ' + env.SITE + '/refund']),
    'Changed your mind, or didn’t cancel this yourself? Just reply to this email.',
  ];
  return { subject: 'Your Timeline Studio ' + (l.trial ? 'free trial' : 'subscription') + ' is canceled', ...plain(lines) };
}
async function mailCancel(env, l) {
  if (!canMail(env) || !l || !l.email || !(l.cancel_mail < 0) || l.reason === 'refunded') return;
  await mail(env, l.email, cancelMail(env, l), 'cancel-' + l.key + l.cancel_mail);
  await env.DB.prepare('UPDATE licenses SET cancel_mail = ?2 WHERE key = ?1 AND cancel_mail = ?3').bind(l.key, now(), l.cancel_mail).run();
}

/* ── Is this key good? ───────────────────────────────────────────────── */
const WHY = {
  unknown: 'This license key wasn’t found. Check it for typos.',
  canceled: 'This subscription has ended.',
  unpaid: 'The last payment didn’t go through, so this license has ended.',
  refunded: 'This license was refunded and its subscription is canceled. You won’t be charged again.',
  expired: 'This license has expired.',
};
const no = (code) => ({ valid: false, code, message: WHY[code] || WHY.expired });
const good = (l) => l.status === 'active' && (!l.access_until || now() < l.access_until);
export async function check(env, text) {
  const key = readKey(text, prefixOf(env));
  if (!key) return no('unknown');
  let l = await env.DB.prepare('SELECT * FROM licenses WHERE key = ?1').bind(key).first();
  if (!l) return no('unknown');
  /* Before saying no, ask Stripe itself: a message about a renewal may have been missed */
  if (!good(l) && l.source === 'stripe' && l.synced_at < now() - 60) l = await sync(env, l.subscription);
  if (!good(l)) return no(l.reason || 'expired');
  return {
    valid: true, key, tier: l.tier, product: l.tier === PLAN.tier ? PLAN.name : 'Timeline Studio', email: maskEmail(l.email),
    createdAt: iso(l.created_at), expiresAt: iso(l.period_end), renews: !!l.renews, trial: !!l.trial,
  };
}

/* ── Stripe's messages ───────────────────────────────────────────────── */
export async function signedBy(secret, header, body, at) {
  const parts = String(header || '').split(',').map((p) => p.split('='));
  const t = (parts.find((p) => p[0].trim() === 't') || [])[1];
  if (!t || !/^\d+$/.test(t) || Math.abs((at || now()) - Number(t)) > 300) return false;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  for (const [n, v] of parts) {
    if (n.trim() !== 'v1' || !/^[0-9a-f]{64}$/.test(v || '')) continue;
    const sig = Uint8Array.from(v.match(/../g), (h) => parseInt(h, 16));
    if (await crypto.subtle.verify('HMAC', k, sig, new TextEncoder().encode(t + '.' + body))) return true;
  }
  return false;
}
async function onStripe(request, env, ctx) {
  const body = await readCapped(request, 1024 * 1024);
  if (body === null) return new Response(null, { status: 413 });
  let hook = null;
  try { hook = JSON.parse(await getConf(env, 'webhook')); } catch (e) { /* not set up */ }
  if (!hook || !await signedBy(hook.secret, request.headers.get('Stripe-Signature'), body)) return new Response('bad signature', { status: 400 });
  const ev = JSON.parse(body), o = ev.data.object;
  if (ev.livemode !== (env.MODE === 'live')) return new Response('wrong mode', { status: 400 });
  /* An error here becomes a 500, and Stripe sends the message again for up to three days */
  try { await onEvent(ev, o, env, ctx); } catch (e) { await note(env, ev.type, e); return new Response('try again', { status: 500 }); }
  return new Response('ok');
}
async function onEvent(ev, o, env, ctx) {
  if (ev.type === 'checkout.session.completed') {
    const { license } = await fulfil(env, o.id);
    if (license) ctx.waitUntil(mailNew(env, license).catch((e) => note(env, 'email', e)));
  } else if (ev.type === 'checkout.session.expired') {
    await env.DB.prepare("UPDATE checkouts SET state = 'expired', finished_at = ?2 WHERE session = ?1 AND state = 'started'").bind(o.id, now()).run();
  } else if (ev.type.startsWith('customer.subscription.')) {
    const l = await sync(env, o.id);
    ctx.waitUntil(mailCancel(env, l).catch((e) => note(env, 'cancel email', e)));
  }
  else if (ev.type === 'charge.refunded') {
    if (!o.refunded && !(o.amount_refunded >= o.amount * REFUND_SHARE)) return;
    const l = await refunded(env, idOf(o.payment_intent), o); // the subscription is canceled by now, so the email is true
    if (l) ctx.waitUntil(mailRefund(env, l).catch((e) => note(env, 'refund email', e)));
  }
  else if (ev.type === 'charge.dispute.closed') { if (o.status === 'lost') await refunded(env, idOf(o.payment_intent)); }
  else if (ev.type.startsWith('invoice.')) { const s = subOfInvoice(o); if (s) await sync(env, s); }
}

/* ── Checkout ────────────────────────────────────────────────────────── */
async function founderLeft(env) {
  try { return (await stripe(env, 'GET', 'coupons/' + PLAN.founder.coupon)).valid === true; }
  catch (e) { if (e.status === 404) return false; throw e; }
}
async function buy(env) {
  if (env.SALES === 'off') throw new StripeError(0, { error: { code: 'sales_off' } });
  await setup(env);
  const price = await getConf(env, 'price');
  const open = (founder) => stripe(env, 'POST', 'checkout/sessions', {
    mode: 'subscription', line_items: [{ price, quantity: 1 }], payment_method_collection: 'always',
    managed_payments: env.MANAGED === 'off' ? undefined : { enabled: true },
    subscription_data: { trial_period_days: PLAN.trialDays, metadata: { app: 'timeline-studio', tier: PLAN.tier } },
    metadata: { app: 'timeline-studio', tier: PLAN.tier, founder: founder ? '1' : '0' },
    discounts: founder ? [{ coupon: PLAN.founder.coupon }] : undefined,
    success_url: env.BASE + '/thanks?session_id={CHECKOUT_SESSION_ID}', cancel_url: env.SITE + '/#pricing',
  });
  let founder = await founderLeft(env), s;
  try { s = await open(founder); } catch (e) {
    if (!founder || await founderLeft(env)) throw e; // someone else just took the last one
    founder = false; s = await open(false);
  }
  await env.DB.prepare("INSERT INTO checkouts (session, state, founder, started_at) VALUES (?1, 'started', ?2, ?3) ON CONFLICT DO NOTHING").bind(s.id, founder ? 1 : 0, now()).run();
  return s.url;
}

/* ── Pages ───────────────────────────────────────────────────────────── */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function page(env, title, body, status, script) {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0')).join('');
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · Timeline Studio</title><style nonce="${nonce}">
:root{color-scheme:light dark;--bg:#f4f6f8;--card:#fff;--tx:#17212b;--dim:#566472;--line:#d9e0e6;--acc:#2C5F7C;--on:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#11171d;--card:#1a222b;--tx:#e8eef3;--dim:#9fb0be;--line:#2f3b47;--acc:#8cc3e0;--on:#0f1a22}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:var(--bg);color:var(--tx);font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
main{width:100%;max-width:520px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:32px}h1{font-size:24px;line-height:1.25;margin:0 0 10px}p{margin:0 0 16px}.dim{color:var(--dim);font-size:14px;margin-bottom:0}
.key{font:600 17px/1.4 ui-monospace,Consolas,Menlo,monospace;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:14px;margin:0 0 14px;overflow-wrap:anywhere;user-select:all}
.row{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px}a{color:var(--acc)}.btn{font-family:inherit;font-size:15px;font-weight:600;line-height:1;padding:13px 18px;border-radius:8px;border:1px solid var(--acc);background:var(--acc);color:var(--on);text-decoration:none;cursor:pointer}.btn.alt{background:none;color:var(--acc)}
.btn:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid var(--acc);outline-offset:2px}label{display:block;font-weight:600;margin-bottom:6px}input{width:100%;font:inherit;padding:11px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--tx);margin-bottom:14px}
.test{background:#8a5a00;color:#fff;font-size:13px;font-weight:600;border-radius:6px;padding:6px 10px;margin-bottom:18px}</style></head><body><main>${env.MODE === 'live' ? '' : '<div class="test">Test copy. No real payments or licenses.</div>'}${body}</main>${script ? `<script nonce="${nonce}">${script}</script>` : ''}</body></html>`;
  return new Response(html, { status: status || 200, headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  } });
}
const help = (env) => (env.SUPPORT ? `<a href="mailto:${esc(env.SUPPORT)}">${esc(env.SUPPORT)}</a>` : `<a href="${esc(env.SITE)}">timelinestudio.io</a>`);
const oops = (env) => page(env, 'Something went wrong', `<h1>That didn’t work</h1><p>We couldn’t reach our payment provider. You haven’t been charged. Please try again in a minute.</p><p class="dim">Still stuck? ${help(env)}</p>`, 503);

async function thanks(url, env, ctx) {
  const id = url.searchParams.get('session_id') || '';
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return page(env, 'Not found', `<h1>Nothing here</h1><p>Looking for your license key? <a href="/recover">Get it by email</a>.</p>`, 404);
  let r;
  try { r = await fulfil(env, id); } catch (e) {
    if (e.status === 404) return page(env, 'Not found', `<h1>Nothing here</h1><p>Looking for your license key? <a href="/recover">Get it by email</a>.</p>`, 404);
    return page(env, 'Almost there', `<h1>Your key is on its way</h1><p>Your order went through, but we can’t show the key right now. Reload this page in a minute.</p><p class="dim">Still nothing? ${help(env)}</p>`, 503);
  }
  const l = r.license;
  if (!l) return page(env, 'Not finished', `<h1>This checkout isn’t finished</h1><p>You haven’t been charged. <a href="${esc(env.SITE)}/#pricing">Back to pricing</a></p>`, 409);
  ctx.waitUntil(mailNew(env, l).catch((e) => note(env, 'email', e)));
  if (l.created_at < now() - THANKS_DAYS * DAY) return page(env, 'Your license', `<h1>You’re all set</h1><p>This page no longer shows the key. <a href="/recover">Get it by email</a>.</p>`);
  const until = l.trial && l.period_end ? `<p>${esc(trialLine(l))}</p>` : '';
  return page(env, 'Your license key', `<h1>Welcome to Boardroom</h1>${until}<p>This is your license key. It works in every browser and computer you use.</p><div class="key" id="key">${esc(l.key)}</div>
<div class="row"><a class="btn" href="${esc(env.APP_ORIGIN)}/#license=${esc(l.key)}">Open Timeline Studio with this key</a><button class="btn alt" id="copy" type="button">Copy key</button></div>
<p class="dim">${canMail(env) && l.email ? 'We’re also sending it to ' + esc(l.email) + '.' : 'Please save this key somewhere safe.'} You can also paste it in Settings &gt; License &amp; Upgrades. Questions? ${help(env)}</p>`, 200,
  "document.getElementById('copy').onclick=async function(){try{await navigator.clipboard.writeText(document.getElementById('key').textContent);this.textContent='Copied'}catch(e){getSelection().selectAllChildren(document.getElementById('key'));this.textContent='Press Ctrl+C'}}");
}
async function recover(request, env, ctx) {
  const ask = `<h1>Lost your license key?</h1><p>Enter the email address you bought it with. We’ll send the key there.</p><form method="post" action="/recover"><label for="e">Email</label><input id="e" name="email" type="email" autocomplete="email" required maxlength="200"><button class="btn">Send my key</button></form>`;
  if (!canMail(env)) return page(env, 'Get your key', `<h1>Lost your license key?</h1><p>Write to ${help(env)} from the address you bought it with, and we’ll send it to you.</p>`);
  if (request.method === 'GET') return page(env, 'Get your key', ask);
  const f = new URLSearchParams(await readCapped(request, 2000) || ''), email = (f.get('email') || '').trim().toLowerCase();
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}$/.test(email)) return page(env, 'Get your key', ask, 400);
  /* The answer is the same either way, and comes before the look-up: it doesn't tell whether someone is a customer */
  ctx.waitUntil((async () => {
    const t = now(), rows = (await env.DB.prepare("SELECT * FROM licenses WHERE email = ?1 AND status = 'active' ORDER BY created_at DESC LIMIT 10").bind(email).all()).results.filter(good);
    if (!rows.length) return;
    const claim = await env.DB.prepare('UPDATE licenses SET recovered_at = ?2 WHERE key = ?1 AND COALESCE(recovered_at, 0) < ?2 - 600').bind(rows[0].key, t).run();
    if (claim.meta.changes) await mail(env, email, keyMail(env, rows, true), 'again-' + rows[0].key + '-' + t);
  })().catch((e) => note(env, 'recover', e)));
  return page(env, 'Check your email', `<h1>Check your email</h1><p>If ${esc(email)} has an active license, the key is on its way. It can take a few minutes, and it may land in spam.</p><p class="dim">Nothing there? ${help(env)}</p>`);
}

/* ── Requests ────────────────────────────────────────────────────────── */
/* At most `max` bytes of the body; null if it is longer */
async function readCapped(request, max) {
  if (!request.body) return '';
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { try { await reader.cancel(); } catch (e) { /* gone */ } return null; }
    chunks.push(value);
  }
  return new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
}
/* Any origin: downloaded copies of the app run from a file. No cookies are involved. */
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, status, cache) => new Response(JSON.stringify(o), { status: status || 200, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache || 'no-store' } });
const limited = async (env, name, request) => {
  if (!env[name]) return false;
  return !(await env[name].limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' })).success;
};

export async function handle(request, env, ctx) {
  const url = new URL(request.url), at = request.method + ' ' + url.pathname;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (at === 'POST /v1/check') {
    if (await limited(env, 'CHECK_LIMITER', request)) return json({ error: 'busy' }, 429);
    let key;
    try { key = JSON.parse(await readCapped(request, 500)).key; } catch (e) { return json({ error: 'bad request' }, 400); }
    try { return json(await check(env, key)); } catch (e) { return json({ error: 'unavailable' }, 503); }
  }
  if (at === 'GET /v1/offer') {
    /* For the pricing page: is the founder price still on? */
    if (await limited(env, 'CHECK_LIMITER', request)) return json({ error: 'busy' }, 429);
    try { return json({ open: env.SALES !== 'off', founder: await founderLeft(env), first: PLAN.cents - PLAN.founder.off, then: PLAN.cents, trialDays: PLAN.trialDays }, 200, 'public, max-age=300'); }
    catch (e) { return json({ error: 'unavailable' }, 503); }
  }
  if (at === 'GET /v1/status') {
    /* Tells whether it is ready to sell, never why in detail or how much */
    if (await limited(env, 'CHECK_LIMITER', request)) return json({ error: 'busy' }, 429);
    try {
      const ready = await getConf(env, 'setup');
      return json({ ok: true, mode: env.MODE, stripe: !env.STRIPE_KEY ? 'no key' : !keyFits(env) ? 'wrong kind of key' : ready ? 'ready' : 'not set up yet', email: canMail(env), sales: env.SALES !== 'off' });
    } catch (e) { return json({ ok: false }, 503); }
  }
  if (at === 'POST /stripe') return onStripe(request, env, ctx);
  if (at === 'POST /buy') {
    if (await limited(env, 'BUY_LIMITER', request)) return page(env, 'One moment', '<h1>One moment</h1><p>That was a lot of tries. Please wait a minute, then try again.</p>', 429);
    try { return new Response(null, { status: 303, headers: { Location: await buy(env), 'Cache-Control': 'no-store' } }); } catch (e) { await note(env, 'buy', e); return oops(env); }
  }
  if (at === 'GET /buy' || at === 'GET /') return new Response(null, { status: 302, headers: { Location: env.SITE + '/#pricing' } });
  if (at === 'GET /thanks') {
    if (await limited(env, 'CHECK_LIMITER', request)) return page(env, 'One moment', '<h1>One moment</h1><p>Please reload this page in a minute.</p>', 429);
    return thanks(url, env, ctx);
  }
  if (at === 'GET /recover' || at === 'POST /recover') {
    if (request.method === 'POST' && await limited(env, 'BUY_LIMITER', request)) return page(env, 'One moment', '<h1>One moment</h1><p>Please wait a minute, then try again.</p>', 429);
    return recover(request, env, ctx);
  }
  if (at === 'GET /robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } });
  return page(env, 'Not found', '<h1>Nothing here</h1>', 404);
}

/* Every hour: finish the set-up, send keys that couldn't be sent, and ask Stripe again about licenses that
   haven't been looked at for a day, in case a message got lost. Free plan: at most 50 calls out per run. */
export async function hourly(env) {
  if (!keyFits(env)) return;
  await setup(env);
  const t = now();
  const mails = (await env.DB.prepare("SELECT * FROM licenses WHERE source = 'stripe' AND emailed_at IS NULL AND email IS NOT NULL AND email_tries < 8 AND created_at > ?1 LIMIT 5").bind(t - 7 * DAY).all()).results;
  for (const l of mails) await mailNew(env, l).catch(() => {});
  const refunds = (await env.DB.prepare("SELECT * FROM licenses WHERE reason = 'refunded' AND refund_cents IS NOT NULL AND refund_mailed_at IS NULL AND access_until > ?1 LIMIT 5").bind(t - 7 * DAY).all()).results;
  for (const l of refunds) await mailRefund(env, l).catch(() => {});
  const old = (await env.DB.prepare("SELECT subscription FROM licenses WHERE source = 'stripe' AND synced_at < ?1 AND (status = 'active' OR access_until > ?2) ORDER BY synced_at LIMIT 25").bind(t - DAY, t - 30 * DAY).all()).results;
  for (const l of old) await sync(env, l.subscription).catch(() => {});
  const cancels = (await env.DB.prepare("SELECT * FROM licenses WHERE cancel_mail < 0 AND (reason IS NULL OR reason = 'canceled') ORDER BY RANDOM() LIMIT 5").all()).results;
  for (const l of cancels) await mailCancel(env, l).catch(() => {});
}

export default {
  fetch: (request, env, ctx) => handle(request, env, ctx).catch(() => new Response('error', { status: 500 })),
  scheduled: (event, env, ctx) => { ctx.waitUntil(hourly(env).catch((e) => note(env, 'hourly', e))); },
};
