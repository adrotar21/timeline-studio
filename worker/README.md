# Active-user counter

Small Cloudflare Worker + D1 database that counts daily/weekly active users of the
hosted app without collecting anything personal. See `docs/PRIVACY.md` for the
user-facing explanation.

- Worker: `timeline-studio-usage` → `https://timeline-studio-usage.adamjdrotar.workers.dev/v1/active`
- D1 database: `timeline-studio-usage`, binding `DB`, schema in `schema.sql`
- Client: `UsagePing` at the end of `app.js` — sends on the first trusted click/tap/wheel/key press of a page, never on load
- Public stats (aggregates only, no IDs): `GET https://timeline-studio-usage.adamjdrotar.workers.dev/v1/stats`, any origin, cached 60 s, same per-IP rate limit
- Abuse limits: per-IP rate limit binding `LIMITER` (10 requests/minute, IP never stored) and a 2,000-row daily cap
- Keep Workers Logs and Logpush **off** for this Worker, so request metadata is not retained

## Reading the numbers

Cloudflare dashboard → Storage & Databases → D1 → `timeline-studio-usage` → Console:

```sql
-- Daily active users, last 14 days
SELECT day, COUNT(*) AS dau FROM active_days
WHERE day >= date('now','-13 days') GROUP BY day ORDER BY day DESC;

-- Weekly active users (last 7 days, each browser counted once)
SELECT COUNT(DISTINCT uid) AS wau FROM active_days WHERE day >= date('now','-6 days');

-- Monthly active users (last 30 days)
SELECT COUNT(DISTINCT uid) AS mau FROM active_days WHERE day >= date('now','-29 days');

-- Weekly active users by copy (GitHub Pages = adrotar21.github.io, Cloudflare = app.timelinestudio.io)
SELECT COALESCE(site,'(before 2026-12-21 update)') AS site, COUNT(DISTINCT uid) AS wau
FROM active_days WHERE day >= date('now','-6 days') GROUP BY site ORDER BY wau DESC;

-- Daily active users by copy, last 14 days
SELECT day, COALESCE(site,'(before 2026-12-21 update)') AS site, COUNT(*) AS dau
FROM active_days WHERE day >= date('now','-13 days') GROUP BY day, site ORDER BY day DESC, dau DESC;

-- Which versions people ran in the last 7 days (NULL = a v0.49.1 copy still cached)
SELECT COALESCE(version,'0.49.1 or older') AS version, COUNT(DISTINCT uid) AS users
FROM active_days WHERE day >= date('now','-6 days') GROUP BY version ORDER BY users DESC;

-- What time of day people start using it (Detroit time), last 30 days
SELECT hour, COUNT(*) AS user_days FROM active_days
WHERE day >= date('now','-29 days') AND hour IS NOT NULL GROUP BY hour ORDER BY hour;
```

Columns: `day`, `uid` (random ID), `site` (one of `adrotar21.github.io`, `app.timelinestudio.io`,
`timeline-studio-c9l.pages.dev` for any preview; NULL for rows from before the Worker update on
2026-12-21), `version` (app version, NULL from v0.49.1 copies), `hour` (0-23 Detroit time of the
first ping that day, NULL before the update).

Each browser gets one row per day (`INSERT OR IGNORE`), so `site`, `version` and `hour` are from
its first ping that day; a browser that ran two versions in a week counts under each.

Days are stored in Detroit time; `date('now')` is UTC, so the windows can be off by a few hours at the edges.
