# AI connector (trial)

A small remote MCP server that lets an AI tool read a live timeline and leave suggestions on it. A person accepts or
skips each one in the app. It is a trial, not part of a release: the public app does not load or mention it.

It runs only in the Cloudflare preview of the branch `feature/ai-connector`:

- Trial copy of the app: `https://feature-ai-connector.timeline-studio-c9l.pages.dev/`
- Connector, for AI tools: the same address with `/mcp`
- A made-up plan to try it with: the same address with `/sample`
- A page that checks the connector without an AI tool: the same address with `/connector`

`_worker.js` and `_routes.json` in the main folder make the preview run it. **Don't merge them into master**: the
public app would then offer the connector too.

## What it can see and do

- It gets the link from the AI tool, opens that timeline for one request, and forgets it. While it answers, it sees
  the timeline in the clear, which the relay in `../worker-live` never does. `docs/PRIVACY.md` says so.
- It has no storage. Suggestions are saved with the timeline itself, encrypted, by the relay that live timelines use.
- It has no tool that changes a timeline.
- It refuses private owner links. With a view-only link an AI can read and not suggest.

## Limits

30 calls a minute per timeline, 240 a minute per calling address (AI companies call for many people from the same few
addresses), 200 KB per call, 40 changes per suggestion. These counts are per server instance. The relay counts all of
the connector's visits together, as one address: 120 a minute. Cloudflare's free plan allows 100,000 requests a day for
the whole account, and nothing is charged when they run out. It also gives a request 10 ms of processor time, with some
room for the odd longer one. A timeline of 300 items takes about 12 ms, one of 1,000 about 50. The release does the
reading in a Durable Object, which gets 30 s.

A timeline whose text is longer than 70,000 characters (about 400 items) comes in a short form, in pages. `lane` and
`find` give single items in full.

## Build label

`BUILD` in app.js, live/ and ai/ must be the same everywhere and change with every release that touches one of those
files (`node tests/live/test_live_build.js` checks that they match). A page left open during an update then asks for a
reload, instead of mixing old and new parts.

## The release

In a release the connector is a Worker of its own, not part of the app's hosting. `release.js` has the differences.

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

- **Bot Fight Mode off.** It is on today, covers the whole domain and can't be skipped for one address on the free plan.
- A configuration rule that turns Browser Integrity Check off for `ai.timelinestudio.io` only.
- The one free rate limiting rule: `ai.timelinestudio.io`, more than 60 requests in 10 seconds from one address, block for
  10 seconds. Refused requests don't reach the Worker, so they don't use up the daily limit.

What a flood could still do: use up the account's 100,000 free requests of that day. Live editing and the connector then
pause until 00:00 UTC. Nothing is charged and nothing is lost.

### Order

1. Relay first: deploy `../worker-live/live-worker.js` with the binding `AI_LIMITER`. It only adds a door. Undo: roll back to the version before (Deployments > Rollback).
2. Connector: create the Worker, its domain and the settings above. Nothing in the app points to it yet. Try it with real AI tools.
3. App: make a branch from this one **without** `_worker.js`, `_routes.json`, `worker-ai/big.html`, merge it into master.
   `_worker.js` also checks the address it runs at and does nothing outside preview copies, should it slip through.
4. Take this trial down (below). Whoever added the trial's address has to add the new one.

### Off switch

- At once: Worker `timeline-studio-ai` > Settings > Variables: `PAUSED` = `1`. AI tools are told that it is switched off. Editing goes on.
- Take the button out of the app: empty `AI_HOSTS` in `app.js` and push. Live editing stays.

### The GM copy

`adrotar21.github.io` is not in `HOSTS_LIVE`: no AI button, no Share button, no live timelines, nothing loaded or sent. It does get the slimmer top bar.

## Taking it down

Delete the branch `feature/ai-connector` on GitHub, then delete its deployments in the Cloudflare dashboard (Workers &
Pages > timeline-studio > Deployments > Preview). The app, the relay and everyone's timelines stay as they are. A live
timeline that was made in the trial copy also opens in the public app; end it there with Share > End sharing.
