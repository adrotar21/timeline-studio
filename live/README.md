# Live co-editing ("Edit together")

Optional fourth part of the app. `index.html`, `styles.css` and `app.js` work without this
folder. Nothing in here is downloaded until someone starts or opens a live timeline.

| File | What it is |
|---|---|
| `live-core.js` | Data sync, clean-up of incoming data, encryption, connection. Does not touch the page. |
| `live-ui.js` | Name chip, people, cursors, lane owners, dialogs. Wraps a handful of `App` functions, only in a live timeline. |
| `live.css` | Styles for the above. |
| `yjs.min.js` | [Yjs](https://github.com/yjs/yjs) 13.6.33 with lib0 0.2.121, bundled once with esbuild as the global `TLSYjs`. Licenses in `LICENSES.txt`. |

## Two kinds of link

| | Send a copy (`#p=`) | Edit together (`#live=`) |
|---|---|---|
| Holds | The whole timeline, inside the link | A room number and a key |
| Later changes | Stay with whoever makes them | Reach everyone |
| Server | None | `worker-live/`, encrypted data only |
| Lasts | As long as the link | 90 days after anyone last opened it |

A live timeline is a separate copy: the sharer's own autosave and file are never touched, and a
visitor's own timeline in that browser isn't either. "Save a copy" turns a live timeline back
into an ordinary `.tlproj` file. Links made by older versions open unchanged, and copies made
here open in older versions.

## How it works

- `App.proj` stays the plain object the app edits. After an edit, `LiveModel.push()` compares it
  with what it held before and writes only the changed fields to a Yjs document; `pull()` patches
  other people's changes back in place. Different fields of one item merge; for the same field the
  last change wins, the same way everywhere.
- Undo and redo take back only your own changes.
- Zoom, scale, collapsed lanes, locks and similar view settings are personal (`PERSONAL`).
- `proj.people` and `ownerId` (on lanes and sub-lanes) are the only additions to the file format.
  Older versions ignore them.
- The link ends in `#live=<room>,<key>`. Browsers never send the part after `#`. The key encrypts
  everything (AES-256-GCM); a one-way value derived from it proves to the server that you have
  the link.
- Unsent changes are kept in this browser (IndexedDB `tls3_live`) until the server confirms them.

Browser storage used: `tls3_live_me` (name and color), `tls3_live_rooms` (links opened here),
`tls3_live_view`, `tls3_live_prefs`.

## Safety of incoming data

Everything from a room passes through the field list at the top of `live-core.js`: unknown fields
are dropped, and ids, colors, dates, numbers and links must have the right shape. A new item, lane
or project field **must be added there** or it won't be shared. Text is escaped where it is drawn.
While a live timeline is open, a Content-Security-Policy also stops inline scripts and unknown
servers.

`App._cleanProj()` in `app.js` applies the same idea to files and copy links.

## Where it is switched on

Only Cloudflare preview addresses and localhost for now. For a public copy, add its host to
`LiveLoader.HOSTS_LIVE` in `app.js` **and** to `ALLOWED_ORIGINS` in `worker-live/live-worker.js`.

## Rebuilding yjs.min.js

```
npm install yjs@13.6.33 esbuild
echo "export { Doc, Map, UndoManager, applyUpdate, encodeStateAsUpdate, encodeStateVector, mergeUpdates, snapshot, equalSnapshots } from 'yjs'" > entry.js
npx esbuild entry.js --bundle --minify --format=iife --global-name=TLSYjs --outfile=yjs.min.js
```
Put the header comment back afterwards.
