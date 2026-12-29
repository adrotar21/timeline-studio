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
  the timeline in the clear, which the relay in `../worker-live` never does. `docs/PRIVACY.md` has to say so before
  any release.
- It has no storage. Suggestions are saved with the timeline itself, encrypted, by the relay that live timelines use.
- It has no tool that changes a timeline.
- It refuses private owner links. With a view-only link an AI can read and not suggest.

## Limits

30 calls a minute per timeline, 240 a minute per calling address (AI companies call for many people from the same few
addresses), 200 KB per call, 40 changes per suggestion. These counts are per server instance. The relay counts all of
the connector's visits together, as one address: 120 a minute. Cloudflare's free plan allows 100,000 requests a day for
the whole account, and nothing is charged when they run out. It also gives a request 10 ms of processor time, with some
room for the odd longer one. A timeline of 300 items takes about 12 ms, one of 1,000 about 50. A release would do the
reading in a Durable Object, which gets 30 s.

A timeline whose text is longer than 70,000 characters (about 400 items) comes in a short form, in pages. `lane` and
`find` give single items in full.

## Build label

`BUILD` in app.js, live/ and ai/ must be the same everywhere and change with every release that touches one of those
files (`node tests/live/test_live_build.js` checks that they match). A page left open during an update then asks for a
reload, instead of mixing old and new parts.

## Taking it down

Delete the branch `feature/ai-connector` on GitHub, then delete its deployments in the Cloudflare dashboard (Workers &
Pages > timeline-studio > Deployments > Preview). The app, the relay and everyone's timelines stay as they are. A live
timeline that was made in the trial copy also opens in the public app; end it there with Share > End sharing.
