# Active-user counter

Small Cloudflare Worker + D1 database that counts daily/weekly active users of the
hosted app without collecting anything personal. See `docs/PRIVACY.md` for the
user-facing explanation.

- Worker: `timeline-studio-usage` → `https://timeline-studio-usage.adamjdrotar.workers.dev/v1/active`
- D1 database: `timeline-studio-usage`, binding `DB`, schema in `schema.sql`
- Client: `UsagePing` at the end of `app.js`
- Abuse limits: per-IP rate limit binding `LIMITER` (10 requests/minute, IP never stored) and a 50,000-row daily cap
- Keep Workers Logs and Logpush **off** for this Worker, so request metadata is not retained

## Reading the numbers

Cloudflare dashboard → Storage & Databases → D1 → `timeline-studio-usage` → Console:

```sql
-- Daily active users, last 14 days
SELECT day, COUNT(*) AS dau FROM active_days
WHERE day >= date('now','-14 days') GROUP BY day ORDER BY day DESC;

-- Weekly active users (last 7 days, each browser counted once)
SELECT COUNT(DISTINCT uid) AS wau FROM active_days WHERE day >= date('now','-6 days');

-- Monthly active users (last 30 days)
SELECT COUNT(DISTINCT uid) AS mau FROM active_days WHERE day >= date('now','-29 days');
```

Days are stored in Detroit time; `date('now')` is UTC, so the windows can be off by a few hours at the edges.
