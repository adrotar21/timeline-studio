# How many people can work in one live timeline

Measured Dec 28, 2026 on v0.51.0. Nothing in the app or the server was changed for this.

## Short answer

- One timeline takes **30 people with the edit link and 100 with the view-only link** at once. The next person sees "This timeline is full right now" and gets in by themselves when someone leaves.
- 30 people using it in an ordinary way works well on a 300-item plan. Changes reach the others in about a tenth of a second.
- The first thing to slow down is **drawing the plan in each person's browser**, not the server. It gets choppy when more than about 20 people change a 300-item plan nonstop, or about 5 on a 1,000-item plan. The split view (timeline and table together) is much slower.
- The server falls behind when 30 people all move their mouse nonstop and many others watch.
- The free Cloudflare plan covers about **118 hours of ordinary editing a day**, added up over everyone. Watching costs almost nothing.

"Ordinary" below means each person moves the mouse about 30% of the time and changes something every 20 seconds. "Nonstop" means everyone's mouse moves all the time and each person changes something every 4 seconds, which is more than a normal meeting would bring.

## Limits in the code

| Limit | Value | Where |
|---|---|---|
| People with the edit link, per timeline | 30 | `MAX_CONNS` in `worker-live/live-worker.js` |
| People with the view-only link, per timeline | 100 | `MAX_VIEWERS`, same file |
| Messages per person | 40 a second, bursts of 240 | `MSGS_PER_SEC`, `MSG_BURST` |
| Data per person | 60 KB a second, bursts of 1.6 MB | `BYTES_PER_SEC`, `BYTE_BURST` |
| Changes kept before a full copy is needed | 2,000 changes or 1.5 MB | `MAX_ROWS`, `MAX_LOG_BYTES` |
| New timelines, whole service | 200 a day, 1,500 in total | `NEW_PER_DAY`, `MAX_ROOMS` |

A person moving the mouse sends about 14 messages a second, so nobody comes near 40 by hand. In all runs together nobody was disconnected. The most changes waiting for a full copy was 216 of the 2,000 allowed.

Checked: with 30 editors in, the 31st is refused as "full", and let in after one leaves. The same for the 101st viewer.

## Server (measured on a local copy)

300-item plan. Delay is the time from one person's change until another person's browser has it, before drawing. About 50 ms of it is on purpose: changes are collected for that long before they are sent.

| Editing | Watching | Use | Delivered per second | Delay, typical | Delay, slowest 5% |
|---|---|---|---|---|---|
| 2 | 0 | nonstop | 32 | 60 ms | 63 ms |
| 5 | 0 | nonstop | 322 | 57 ms | 62 ms |
| 10 | 0 | nonstop | 1,431 | 57 ms | 62 ms |
| 20 | 0 | nonstop | 6,049 | 58 ms | 65 ms |
| 30 | 0 | nonstop | 13,839 | 64 ms | 90 ms |
| 5 | 100 | nonstop | 8,275 | 65 ms | 79 ms |
| 10 | 100 | nonstop | 17,349 | 77 ms | 116 ms |
| 30 | 30 | nonstop | 26,676 | **1.9 s** | **3.1 s** |
| 30 | 100 | nonstop | 28,417 | **9.8 s, still growing** | **16 s** |
| 10 | 0 | ordinary | 420 | 59 ms | 67 ms |
| 30 | 0 | ordinary | 3,907 | 60 ms | 68 ms |
| 30 | 100 | ordinary | 17,493 | 94 ms | 341 ms |

Each timeline is handled by one single-threaded process. On this machine it is full at roughly 25,000 deliveries a second. Every cursor movement goes to everyone else, so the load grows with editors × (editors + viewers). Cursor messages are about 90% of the traffic.

With a 1,000-item plan and 30 people nonstop, the server was no busier than with 300 items. The typical delay was 112 ms, but the slowest 5% took over 0.8 seconds. The likely cause is the simulated people: ten of them shared one processor core, and each has more to compare on a big plan.

When the server was full, changes arrived late but nobody was disconnected. With 30 watching, everybody still ended up with the same timeline. With 100 watching, it was still catching up when the test ended, so that was not confirmed there. In every other run, everybody ended up with the same timeline.

## Real network (one small check)

One throwaway timeline on the real server, three connections from one cloud browser, 40 changes, then deleted.

- Change to another editor: 109 ms typical, 118 ms at most. Cursor: 59 ms.
- Change to a view-only window: 272 ms typical, 531 ms for the slowest 5%. This was one run, and I did not find out why it was slower.

## Browser (measured in the real app with simulated people)

Chrome in a cloud browser with 2 processor cores, probably without a graphics card, so a normal laptop should do better. 60 frames a second is perfectly smooth. Below about 25 it feels choppy, and below 10 it is hard to use. "On screen" is the time from someone's change until it is drawn, without the network.

| Items | Others editing | Use | View | Frames a second | On screen, typical |
|---|---|---|---|---|---|
| 30 | 30 | nonstop | timeline | 56 | 93 ms |
| 300 | 0 | | timeline | 60 | |
| 300 | 5 | nonstop | timeline | 49 | 125 ms |
| 300 | 10 | nonstop | timeline | 36 | 133 ms |
| 300 | 20 | nonstop | timeline | 29 | 143 ms |
| 300 | 30 | nonstop | timeline | 20 | 172 ms |
| 300 | 30 | ordinary | timeline | 57 | 132 ms |
| 300 | 30 | nonstop | view-only link | 25 | 162 ms |
| 300 | 10 | ordinary | split | 26 | 323 ms (2 changes) |
| 300 | 10 | nonstop | split | 3 | 311 ms |
| 300 | 30 | nonstop | split | 3 | 2.6 s |
| 1,000 | 0 | | timeline | 47 | |
| 1,000 | 5 | nonstop | timeline | 14 | 315 ms |
| 1,000 | 10 | ordinary | timeline | 43 | 196 ms (3 changes) |
| 1,000 | 10 | nonstop | timeline | 4 | 333 ms |
| 1,000 | 30 | ordinary | timeline | 22 | 293 ms |
| 1,000 | 30 | nonstop | timeline | 3 | 415 ms |

The cause: each change by someone else redraws the whole plan. One redraw takes about 9 ms with 30 items, 26 ms with 300 and 75 ms with 1,000, plus the browser's own layout and painting. Memory stayed between 21 and 66 MB.

## Cloudflare

Limits and prices from Cloudflare's own pages, read Dec 28, 2026:
[Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/),
[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).

Use per person editing, measured on a copy of the server that counts database rows:

| | Free, per day | Ordinary, per person-hour | Free plan covers | Nonstop, per person-hour | Free plan covers |
|---|---|---|---|---|---|
| Requests (20 incoming messages count as 1) | 100,000 | 846 | 118 h | 2,850 | 35 h |
| Rows written (deleting counts too) | 100,000 | 840 | 119 h | 3,876 | 26 h |
| Rows read | 5,000,000 | 30,600 | 163 h | 150,480 | 33 h |

Those hours are for the whole service in one day. For ordinary use that is, for example:

- almost three teams of 5 working in their timelines for 8 hours, or
- one timeline with 30 people for about 4 hours.

With 30 people editing nonstop, the day's allowance lasts about 50 minutes.

Outgoing messages are free, so a viewer costs only the connection. Running time (13,000 GB-seconds a day) is not the limit: Cloudflare's own figures for Dec 28 show about 1.9 ms per request.

**When the free allowance runs out**, nothing is charged. People in a live timeline see "Live editing is paused. Today's free limit for live editing has been used up", with the time it comes back (00:00 UTC, 7 PM in Detroit in winter). They can keep working. Their changes stay in their browser and are sent then, but others don't see them until then. Ordinary timelines are not affected.

**Beyond it**, the paid plan is $5 a month with 1 million requests, 50 million rows written and 25 billion rows read included, then $0.15 per million requests. Twenty teams of 5 in their timelines 8 hours a day, 22 days a month, come to about 15 million requests, or **about $7 a month**. That assumes running time stays inside the included 400,000 GB-seconds. At today's measured 1.9 ms per request it would use about a fifth of that. The paid plan charges for use above what is included, so someone should watch it.

## Are 30 and 100 the right limits?

Yes for now. They fit how teams use it, and raising them would only add people to a plan that is already choppy when everyone is busy. If larger groups become common, in this order:

1. **Redraw less for other people's changes**: only what changed, or a few times a second on big plans. This helps everyone, also 5 people on a 1,000-item plan.
2. **Send cursors less often in large groups**, for example 4 times a second instead of 14. Tried on the local copy with 30 editing and 100 watching: in ordinary use the slowest 5% went from 341 to 98 ms. Nonstop, it still fell behind (0.5 s typical, 2 s for the slowest 5%).
3. **Save in larger batches** (now every 0.7 seconds), which uses fewer database rows.

Only after 1 and 2 would it make sense to raise the 30.

## What this can't show

- Cloudflare's machines may be faster or slower than the test machine, so 25,000 deliveries a second is a guide, not a promise.
- No test had 30 real people on real networks, office firewalls included. Simulated people were on the same machine.
- Not tested: Safari, Firefox, phones.

## Run it again

See `tests/live/load/`. In that folder, with Cloudflare's `workerd` installed outside the repo:

```
mkdir -p /tmp/tls-load && npx workerd serve relay.capnp
node load.mjs 30 100 300 ordinary 25      # editors, viewers, items, ordinary|nonstop, seconds
node full.mjs                             # the 31st editor and the 101st viewer
CURSOR_MS=250 node load.mjs 30 100 300 ordinary 25
```

`browser.html` measures the page on any preview copy, with no server involved:
`…/tests/live/load/browser?runs=30.300.nonstop.timeline,10.1000.ordinary.split` (others, items, use, view: `timeline`, `split` or `look`).
`net.html` is the small check on the real server.
