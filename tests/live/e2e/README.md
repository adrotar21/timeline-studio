# Whole-browser runs for live co-editing

Real Chromium windows against a local copy of the relay. Not part of `run-all.js`, because they
need packages. Install these outside the repo or leave them uncommitted:

```
npm install playwright @sparticuz/chromium miniflare@4 ws
mkdir /tmp/old && git archive v0.49.2 | tar x -C /tmp/old
export TLS_OLD=/tmp/old/ LC_ALL=C.UTF-8
node e_edit.mjs      # several people editing at once
node e_people.mjs    # names, cursors, owners
node e_conn.mjs      # offline, reconnect, coming back later, bad links, what the server holds, versions
node e_abuse.mjs     # calls that skip the app: floods, oversize, bulk creation, clean-up
node e_hostile.mjs   # attacks inside timelines, live and in copy links
node e_solo.mjs      # old version against new, on five kinds of timeline
node e_file.mjs      # a downloaded copy opened from disk
```
Each takes under a minute and can run beside the others (own ports). Add a word to run only the
scenarios whose name contains it.

`side-by-side.html` shows one live timeline as two people on one screen, on the deployed preview
copies: `…/tests/live/e2e/side-by-side?b=<another preview's first address part>#live=…`
