# Whole-browser runs for live co-editing

Real Chromium windows against a local copy of the relay. Not part of `run-all.js`, because they
need packages. Install these outside the repo or leave them uncommitted:

```
npm install playwright @sparticuz/chromium miniflare@4 ws
mkdir /tmp/old /tmp/r1 && git archive origin/master | tar x -C /tmp/old && git archive ccb37c7 | tar x -C /tmp/r1
export TLS_OLD=/tmp/old/ TLS_R1=/tmp/r1 LC_ALL=C.UTF-8
node e_edit.mjs      # several people editing at once
node e_people.mjs    # names, cursors, owners
node e_conn.mjs      # offline, reconnect, coming back later, bad links, what the server holds, versions
node e_roles.mjs     # edit, view-only and owner links, replacing links, changes, versions, File menu
node e_compat.mjs    # timelines made with v0.50.0, and old and new pages at once
node e_down.mjs      # daily limit reached, switched off, unreachable; which copies offer it
node e_abuse.mjs     # calls that skip the app: floods, oversize, bulk creation, clean-up
node e_hostile.mjs   # attacks inside timelines, live and in copy links
node e_solo.mjs      # old version against new, on five kinds of timeline
node e_own.mjs       # your own timeline and its file, while one is live
node e_file.mjs      # a downloaded copy opened from disk
node e_github.mjs    # the GitHub Pages copy and the public app at their real addresses: plans, payments, live editing (needs openssl)
```
Each takes under two minutes and can run beside the others (own ports); run e_solo.mjs by itself,
because it compares timing-sensitive drawing. Add a word to run only the
scenarios whose name contains it.

`side-by-side.html` shows one live timeline as two people on one screen, on the deployed preview
copies: `…/tests/live/e2e/side-by-side?b=<another preview's first address part>#live=…`
