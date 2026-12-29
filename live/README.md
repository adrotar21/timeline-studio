# Live co-editing ("Edit together")

Optional fourth part of the app. `index.html`, `styles.css` and `app.js` work without this
folder. Nothing in here is downloaded until someone starts or opens a live timeline.

| File | What it is |
|---|---|
| `live-core.js` | Data sync, clean-up of incoming data, encryption, connection. Does not touch the page. |
| `live-ui.js` | Live top bar, links, name chip, people, cursors, lane owners, changes and earlier versions. Wraps a handful of `App` functions, only in a live timeline. |
| `live.css` | Styles for the above. |
| `yjs.min.js` | [Yjs](https://github.com/yjs/yjs) 13.6.33 with lib0 0.2.121, bundled once with esbuild as the global `TLSYjs`. Licenses in `LICENSES.txt`. |

## Two kinds of link

| | Send a copy (`#p=`) | Live timeline (`#live=`, `#view=`) |
|---|---|---|
| Holds | The whole timeline, inside the link | A room number and a key |
| Later changes | Stay with whoever makes them | Reach everyone |
| Server | None | `worker-live/`, encrypted data only |
| Lasts | As long as the link | A year after anyone last opened it (90 days if it was only ever open on the day it was made) |

A live timeline is a separate copy: the sharer's own autosave and file are never touched, and a
visitor's own timeline in that browser isn't either. "Save a copy" turns a live timeline back
into an ordinary `.tlproj` file. Links made by older versions open unchanged, and copies made
here open in older versions.

## Three links to one live timeline

| Link | Holds | Can |
|---|---|---|
| `#live=<room>,<E>` | the edit key E | open, change, see what changed and earlier versions |
| `#view=<room>,<C>` | the content key C, one-way from E | look, as it changes. The server refuses everything else from it |
| `#own=<room>,<E>.<A>` | E and the owner's secret A | also replace the links and end the timeline |

- C is derived from E, never the other way round. E also gives the edit token and the key for the
  list of changes; C gives only the view token. The server stores a hash of each token and of A.
- There are no accounts: being the owner means having A, which the browser that made the timeline
  keeps in `tls3_live_rooms`. The owner link is the backup. Lost both: everyone can go on, but
  nobody can replace the links or end it. Leaked: that person is an owner too, until the links are
  replaced.
- **Replace links** makes a new E and A, encrypts the current copy and all earlier versions again
  and swaps them in one step; every connection made with an old link is dropped. Only the owner can
  write while that is prepared. The new keys are saved in the browser first (`next`), so a lost
  answer can't lock the owner out.
- What a view-only link can't be denied: whatever it shows can be copied. It also receives the
  separate changes made since the last full copy, which can hold text that was typed and deleted
  again; an editor's browser folds those into a full copy about a minute after the last change.
- Timelines made with v0.50.0 have no view-only link until their owner's browser opens them again,
  which switches it on. Their edit links stay the same.

## Changes and earlier versions

- `_last` in the shared settings: who changed something last, and when. Shown in the top bar.
- `feed`: up to about 120 records of who changed what (`describe()` puts a change into words, and
  is also what "What changed since" uses). Each is sealed with a key only editors can derive.
- Earlier versions are full copies kept by the server. Looking at one swaps `App.proj` for a
  separate read-only copy (`L.look`); nothing is written until someone goes back to it.

## How it works

- `App.proj` stays the plain object the app edits. After an edit, `LiveModel.push()` compares it
  with what it held before and writes only the changed fields to a Yjs document; `pull()` patches
  other people's changes back in place. Different fields of one item merge; for the same field the
  last change wins, the same way everywhere.
- Undo and redo take back only your own changes.
- Zoom, scale, collapsed lanes, locks and similar view settings are personal (`PERSONAL`).
- `proj.people` and `ownerId` (on lanes and sub-lanes) are the only additions to the file format.
  Older versions ignore them.
- Browsers never send the part after `#`. Everything is encrypted with C (AES-256-GCM); a one-way
  token proves to the server which link you have.
- Unsent changes are kept in this browser (IndexedDB `tls3_live`, one record per open tab) until the server confirms them.

Browser storage used: `tls3_live_me` (name and color), `tls3_live_rooms` (links made or
opened here, shown in the File menu; for your own also the owner's secret), `tls3_live_view`,
`tls3_live_prefs`, `tls3_live_fresh`, `tls3_live_warned`.

## Safety of incoming data

Everything from a room passes through the field list at the top of `live-core.js`: unknown fields
are dropped, and ids, colors, dates, numbers and links must have the right shape. A new item, lane
or project field **must be added there** or it won't be shared. Text is escaped where it is drawn.
While a live timeline is open, a Content-Security-Policy also stops inline scripts and unknown
servers.

`App._cleanProj()` in `app.js` applies the same idea to files and copy links.

## Where it is switched on

`app.timelinestudio.io`, Cloudflare preview addresses and localhost. For another copy, add its host
to `LiveLoader.HOSTS_LIVE` in `app.js` **and** to `ALLOWED_ORIGINS` in `worker-live/live-worker.js`.

The GitHub Pages copy (`adrotar21.github.io`) has a switch of its own, because people were told that
nothing is stored on a server there: the variable `GITHUB_COPY` = `1` on the Worker
`timeline-studio-live`. Without it the server refuses that copy. "Edit together" there first says
that a live timeline is stored on a server. `tests/live/e2e/e_github.mjs` checks it.

To switch live editing off quickly, see "Off switch" in `worker-live/README.md`.

## Rebuilding yjs.min.js

```
npm install yjs@13.6.33 esbuild
echo "export { Doc, Map, UndoManager, applyUpdate, encodeStateAsUpdate, encodeStateVector, mergeUpdates, snapshot, equalSnapshots } from 'yjs'" > entry.js
npx esbuild entry.js --bundle --minify --format=iife --global-name=TLSYjs --outfile=yjs.min.js
```
Put the header comment back afterwards.
