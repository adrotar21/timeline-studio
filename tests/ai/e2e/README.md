# Browser checks for the AI suggestions

- `direct.mjs`, `direct-hard.mjs`: changes an AI makes by itself: the switch, a change with the app closed, history, undo, what is refused, junk, limits, offline
- `typing.mjs`: an AI adds a note in the moment someone types in the same box: both stay
- `direct-old.mjs`: the same with 0.52.0 (in /tmp/v520) and 0.51.1 (in /tmp/v511) open beside it
- `button.mjs`: the AI button always opens the list: tab hidden, connection lost, double click, other views
- `header.mjs`: the top bar and the strip at the bottom: alone, on a copy without live editing, live, view only, offline
- `copy-views.mjs`: copy links made by the version before and by this one keep saved views and status descriptions
- `phone.mjs`: the Properties panel starts closed on phones and as before elsewhere (needs the version before on 8400)
- `phone-bar.mjs`: every button of the top bar can be pressed and every menu stays on the screen, from 360 to 1366 pixels
- `release.mjs`: the release set-up: the relay's private door, the connector as a Worker of its own, limits, off switches (first: `node worker-ai/build.mjs release dist/ai-release.mjs`)
- `person.mjs`: what a person sees when something fails while going through suggestions
- `errors.mjs`: what an AI is told, for every way a call can fail
- `cached.mjs`: a browser that visited just before a release and keeps files for hours gets all new parts (needs v0.51.1 in /tmp/v511/)
- `mix.mjs`: a page left open during an update
- `fuzz-real.mjs`: draws the list 1,500 times while the timeline changes underneath
- `big.mjs`: large timelines in parts

They expect the app, the relay (`worker-live/`) and the connector (`_worker.js`) running locally in miniflare on ports
8300, 8965 and 9200 (`mix.mjs` also an older copy on 8400), and playwright and miniflare installed beside them.
