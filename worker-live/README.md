# Live co-editing relay

Cloudflare Worker + SQLite Durable Object that connects people editing one timeline and keeps the
latest encrypted copy. It is separate from the usage counter in `../worker` and shares no data
with it. It cannot read timelines, names or cursors: see the comment at the top of
`live-worker.js`.

- Worker: `timeline-studio-live` → `https://timeline-studio-live.adamjdrotar.workers.dev`
- Durable Object class `LiveRoom` (SQLite storage), binding `ROOMS`, migration tag `v1`
- Rate limit bindings: `CREATE_LIMITER` (10 a minute per address), `JOIN_LIMITER` (120 a minute per address)
- Keep Workers Logs and Logpush **off**

## What stops it being used as free storage

It can't look inside what it stores, so it is made useless for anything else:

| Limit | Value |
|---|---|
| Only the app's own addresses may call it | preview copies, for now |
| Work the browser must do per new timeline | about half a second |
| New timelines | 40 a day per address, 200 a day in total, 1,500 at once |
| First copy / one change / changes since the last full copy | 260 KB / 520 KB / 1.5 MB |
| Earlier versions | last 8 (at most one an hour), then one a day for 14 days, 1.5 MB |
| People at once | 30 |
| Messages | 40 a second and 60 KB a second per person, with room for bursts |
| Created but never opened | removed after 24 hours |
| Not opened by anyone | removed after 90 days |

All are in `LIMITS`. What remains possible: a script can fake the address check and use up a day's
200 new timelines (existing ones keep working), and anyone holding a link can edit or wreck that
one timeline, which is what earlier versions are for. If it is ever abused, add Cloudflare
Turnstile to the create step.

## Deleting one or all

The person who started a live timeline can delete it with "End sharing". To switch the whole
thing off, delete the Worker in the Cloudflare dashboard; the app then works as before, without
live editing.

## Settings for a manual deploy

```toml
name = "timeline-studio-live"
main = "live-worker.js"
compatibility_date = "2026-06-01"
workers_dev = true
[observability]
enabled = false
[[durable_objects.bindings]]
name = "ROOMS"
class_name = "LiveRoom"
[[migrations]]
tag = "v1"
new_sqlite_classes = ["LiveRoom"]
[[ratelimits]]
name = "CREATE_LIMITER"
namespace_id = "7301"
simple = { limit = 10, period = 60 }
[[ratelimits]]
name = "JOIN_LIMITER"
namespace_id = "7302"
simple = { limit = 120, period = 60 }
```
Tests: `node tests/live/test_live_core.js`, and `tests/live/e2e/` for whole-browser runs.
