# Stress tests

Not part of `node tests/run-all.js`. Run them before a release that touches dates, imports, saving or live timelines. All of them use a local copy; never point them at the live servers.

| Test | What it does | Needs |
|---|---|---|
| `node sabotage.js 160 3` | Breaks 160 app functions one at a time and counts how many the test files notice (31 on Dec 31, 2026). 4 to 6 minutes | Node |
| `node engine-copy.js` | Lists where the tests' copy of the engine differs from the app | Node |
| `node old-versions.js` | Opens plans saved by every past version (84 so far) | Node, full git history |
| `node random-edits.mjs 100 60` | 100 plans, 60 random edits each; after every edit checks dates, undo, redo, save and copy link | Playwright, Chromium |
| `node round-trip.mjs` | Exports and re-imports 200 random plans through both CSV exports | Playwright, Chromium |
| `node large-plans.mjs` | Times plans of 250 to 5,000 items | Playwright, Chromium |
| `node many-people.mjs 6 60` | Four people (one goes offline) and an AI in one live timeline, six at once | the local relay and connector from `tests/ai/e2e/README.md` |
| `node safari-engine.mjs ./safari-random-edits.mjs` | The random edits in Safari's engine | Ubuntu packages `webkit2gtk-driver`, `epiphany-browser`, `xvfb` |

A line such as `17 x link to an item that is gone | first: delLane | seeds 7` is one kind of problem, how often it came up, the edit that caused it first, and the plans it came up in. The same seed gives the same edits.
