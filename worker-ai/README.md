# AI connector

A small remote MCP server that lets an AI tool read a live timeline and leave suggestions on it. A person accepts or
skips each one in the app. Where people have switched it on for a timeline, an AI can also make small changes itself.

- Address for AI tools: `https://ai.timelinestudio.io/mcp`
- Worker: `timeline-studio-ai` (`release.js`, which uses the tools in `ai-worker.js`)

## In step with the app

The connector and the app are one product: what an AI is told and may do must match what the app does, in every way. When a
release of the app changes how dates, items, settings or live timelines work, update this folder in the same release, build it,
run `tests/ai/e2e` with it, and deploy it right after the app. The parts to look at: `ai/ai-core.js` (shared: it is built into the
connector), the texts and checks in `ai-worker.js` (`DATES` says how dates work, with the current and with the earlier rules).

## What it can see and do

- It gets the link from the AI tool, opens that timeline for one request, and forgets it. While it answers, it sees
  the timeline in the clear, which the relay in `../worker-live` never does. `docs/PRIVACY.md` says so.
- It has no storage. Suggestions are saved with the timeline itself, encrypted, by the relay that live timelines use.
- `suggest_changes` changes nothing on the timeline.
- `make_changes` does, and only where someone has ticked "Let an AI make small changes by itself" under AI in the app.
  See "Changes without anyone there" below.
- It refuses private owner links. With a view-only link an AI can read, not suggest or change.

## Changes without anyone there

- Off for every timeline until a person who can edit switches it on. The switch is a sealed record (`on`, in the `ai`
  map), written by the app only. No tool sets it. A timeline that has never heard of it, a record that can't be read,
  new links after "Replace links" and a copy of a timeline all mean off.
- Only the status, progress or owner of an item that exists, a note added below the others, and a link added.
  `small()` in `ai/ai-core.js` decides. None of these moves a date or touches another item. Everything else is a suggestion.
- While it is off, `make_changes` leaves the same thing as a suggestion.
- The AI says what it saw. If someone has changed that since, nothing is written. The same call twice changes nothing twice.
- Each change is written with an entry under Changes, named "<AI> (AI)", and with a record of what was there before.
  Undo in the app puts back what is still as the AI left it. After an undo the same change is refused, so that an AI
  on a schedule doesn't put it back.
- At most 20 changes per call and 60 an hour per timeline. 60 lists of suggestions and changes are kept per timeline:
  finished ones go first. When the record of an undo is gone, the same change can be made again.
- App versions from before this show the changes and the history entries, without the undo button.

## Limits

30 calls a minute per timeline, 240 a minute per calling address (AI companies call for many people from the same few
addresses), 200 KB per call, 40 changes per suggestion. These counts are per server instance. The relay counts all of
the connector's visits together: 600 a minute (`AI_LIMITER`). Cloudflare's free plan allows 100,000 requests a day for
the whole account, and nothing is charged when they run out. It also gives a request 10 ms of processor time, with some
room for the odd longer one. A timeline of 300 items takes about 12 ms, one of 1,000 about 50. That is why the
reading happens in a Durable Object, which gets 30 s.

A timeline whose text is longer than 70,000 characters (about 400 items) comes in a short form, in pages. `lane` and
`find` give single items in full.

## Build label

`BUILD` in app.js, live/ and ai/ and the two `?v=` in index.html must be the same everywhere and change with every release
of the app (`node tests/live/test_live_build.js` checks that they match). A page left open during an update then asks for a
reload, instead of mixing old and new parts.

## The Worker

- Worker `timeline-studio-ai`, custom domain `ai.timelinestudio.io`, address for AI tools `https://ai.timelinestudio.io/mcp`
- Durable Object class `Reader` (binding `READER`): opens one timeline, with 30 s of computing time. It stores nothing
- Service binding `LIVE` to `timeline-studio-live`, entry `Connector` (see `../worker-live`)
- Keep Workers Logs and Logpush **off**, and `workers_dev` off, so that the domain's own protection can't be bypassed

```toml
name = "timeline-studio-ai"
main = "ai-release.mjs"            # node worker-ai/build.mjs release ai-release.mjs
compatibility_date = "2026-06-01"
compatibility_flags = ["nodejs_compat"]
workers_dev = false
preview_urls = false
routes = [{ pattern = "ai.timelinestudio.io", custom_domain = true }]
[vars]
APP_ORIGIN = "https://app.timelinestudio.io"
[observability]
enabled = false
[[services]]
binding = "LIVE"
service = "timeline-studio-live"
entrypoint = "Connector"
[[durable_objects.bindings]]
name = "READER"
class_name = "Reader"
[[migrations]]
tag = "v1"
new_sqlite_classes = ["Reader"]
```

Settings of the domain that it needs, because AI tools are programs and not browsers:

- **Bot Fight Mode off** (since 2026-12-29). It covers the whole domain and can't be skipped for one address on the free plan.
  Changing it through the API: send all bot settings in one call, fields left out go back to their defaults.
- Browser Integrity Check is still on. Should it ever block an AI tool, turn it off for `ai.timelinestudio.io` only, with a configuration rule.
- The one free rate limiting rule: `ai.timelinestudio.io`, more than 60 requests in 10 seconds from one address, block for
  10 seconds. Refused requests don't reach the Worker, so they don't use up the daily limit.

What a flood could still do: use up the account's 100,000 free requests of that day. Live editing and the connector then
pause until 00:00 UTC. Nothing is charged and nothing is lost.

### Deploying a change

1. If the relay changes too, deploy `../worker-live/live-worker.js` first.
2. `node worker-ai/build.mjs release ai-release.mjs`, then upload that file with the settings above.
3. Undo: Workers & Pages > `timeline-studio-ai` > Deployments > Rollback.

### Off switch

- At once: Worker `timeline-studio-ai` > Settings > Variables: `PAUSED` = `1`. AI tools are told that it is switched off. Editing goes on.
- Take the button out of the app: empty `AI_HOSTS` in `app.js` and push. Live editing stays.

### The GM copy

`adrotar21.github.io` is not in `HOSTS_LIVE`: no AI button, no Share button, no live timelines, nothing loaded or sent. It does get the slimmer top bar.

## The trial copy

The branch `feature/ai-connector` still runs an older way in, as a Cloudflare preview: the app with `/mcp` beside it. Its
`_worker.js` and `_routes.json` must not get into master. To take it down, delete the branch on GitHub, then its deployments
in the Cloudflare dashboard (Workers & Pages > timeline-studio > Deployments > Preview). Whoever added the trial's address to
an AI tool has to add the new one. Timelines stay as they are.
