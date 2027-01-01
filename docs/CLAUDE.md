# Timeline Studio

## Why This Project Exists
Timeline Studio is a cross-platform, zero-dependency replacement for Office Timeline Pro. The creator needed a tool that works on both Windows and Mac, launches instantly from a single folder, and can be easily shared with others — no installs, no plugins, no licenses. The goal is a lightweight Gantt chart tool for making clean, readable timelines with 30–50 items for leadership reviews.

**Competitive positioning:** Lives as an Office Timeline Pro alternative that punches above its weight. Comparable tools are either locked to PowerPoint (Office Timeline Pro ~$149/yr), library-only with fewer features (Frappe Gantt), commercially licensed and heavy (DHTMLX Gantt), or heavyweight SaaS overkill for simple timeline needs (MS Project, Smartsheet, Monday).

## Support and Billing
Before handling a refund, cancellation, dispute, customer email or a change to prices or refund terms, read the owner's SOP (private, opens with the Claude Docs tools): https://claude.ai/artifact/XUQ35yDjsKhgXd6KTnnvzz. Keep it up to date in the same task.

## Project Roadmap
1. Complete remaining updates and thorough testing
2. Collect real-world feedback from early users; stabilize and release V1
3. Iterate toward V2+ based on user feedback
4. Publish documentation and usage guidance
5. Share through professional channels for broader adoption

## Versioning
- **Scheme:** `0.x.0` = mini-major (feature batches), `0.x.y` = patch/bugfix. Pre-1.0 = beta.
- **The AI connector goes along with every release** that changes how the app works (`worker-ai/README.md`, "In step with the app").
- **Current:** `v0.56.0` — Unsaved work is never dropped without asking, and every failed save says why: `Docs.keep()`/`unsaved()` with File > Unsaved timelines, `_mayLeave()` before another timeline takes the tab, `_put()` the one place that writes and checks a file, `_fresh()` for a file changed elsewhere. Save As moves to the new file (B34 had it stay), Save a Copy stays.
- **Previous:** `v0.55.2` — A timeline is only ever saved to its own file: each tab keeps one record with the timeline, its file, what the file held and the unsaved mark (`Docs` in `app.js`).
- **Earlier:** `v0.55.1` — Suggestions from an AI count dates the way the app does (`endAfter()` and `knockOn()` in `ai/ai-core.js`).
- **Earlier:** `v0.55.0` — One set of date rules, like the well-known planning tools: each item is Auto (follows its links) or Pinned (holds its date), everything counts working days, milestones take no time, and slack and the critical path are right for every link type. **They apply only where `proj.schedRules` is 2**, which only `newProj()` and the owner's own update (`_toNewRules()`) set. A project without the field keeps the earlier functions unchanged: never add the field in `migrate()`, and never change those functions' results (`tests/core/older-plans.json` holds what v0.54.2 gave). The engine is `_net()` in app.js. Such projects are stored with `schedulingMode:'manual'` so that a version before, or an open older page in a live timeline, leaves their dates alone; `autoNew` holds the switch.
- **Earlier:** `v0.54.2` — Refund terms name the processing fees, as on the website and in the license emails. When they change, change every place the support SOP lists (refund, pricing, terms and privacy pages, Settings in the app, `worker-license/`).
- **Earlier:** `v0.54.1` — One contact address everywhere: `support@timelinestudio.io` (app, site, license emails). It and `adam@` forward through Cloudflare Email Routing. The old support Gmail is still written into older downloaded copies.
- **Earlier:** `v0.54.0` — Direct AI changes on live timelines: a switch per timeline in the ✨ AI panel, off by default, lets an AI set a status, progress or owner and add a note or link by itself (connector tool `make_changes`). Everything else stays a suggestion. The app checks each change again before it draws it (`ai/ai-core.js`), lists it under the AI's name and offers an undo. Only the app can write the switch. The GitHub Pages copy never falls back to a plan (`_loadLicense()`), and still has no live timelines or AI.
- **Earlier:** `v0.53.0` — License keys from our own service (`worker-license/`, Stripe) instead of Lemon Squeezy. Keys made by Lemon Squeezy don't work any more (none were sold). Only a clear "no" from the service takes a plan away. Saved files no longer carry the license key.
- **Earlier:** `v0.52.1` — Sharp logo: drawn as SVG by `logoSrc()` in app.js, with each theme's two logo colors in `THEMES[..].logo`. The top bar and the browser tab icon both use it; there are no image files or CSS filters behind it.
- **Earlier:** `v0.52.0` — AI suggestions on live timelines (`ai/`, `live/live-ai.js`, connector in `worker-ai/`), Share button and slimmer top bar, copy links keep saved views and status descriptions. A person accepts suggestions in the app. AI is offered where `LiveLoader.AI_HOSTS` says, live timelines where `HOSTS_LIVE` says. `BUILD` in app.js, live/ and ai/ and the two `?v=` in index.html must be the same and change with **every release of the app** (`tests/live/test_live_build.js`): browsers keep files for up to four hours, and only a new address makes them fetch the new ones. When live/ or ai/ change, check whether the connector has to be built and deployed again (`worker-ai/README.md`).
- **Earlier:** `v0.51.1` — Diamond milestones stay diamonds in copy links, and links made before this are repaired when opened. A default may only be left out of a link in `_packProj()` if `migrate()` or the drawing code fills in that same value.
- **Earlier:** `v0.51.0` — Live co-editing: "Edit together" makes a live timeline with an edit link, a view-only link and a private owner link, next to today's snapshot links (called "Send a copy" where both exist). End-to-end encrypted, no accounts, names and cursors, lane owners, changes and earlier versions, live section in the File menu. Lives in the optional `live/` folder, loaded only for a live timeline, plus the relay in `worker-live/`. Offered on `app.timelinestudio.io` (and Cloudflare preview copies) only; **never switch it on for `adrotar21.github.io` without the owner's say-so**, that copy was cleared as browser-only. See `live/README.md`.
- **Earlier:** `v0.49.3` — Safe loading: projects from files, share links and imports are checked before anything is drawn (`_cleanProj()`, first step of `migrate()`), all free text is escaped where it is written, and hosted copies set a page policy so only the site's own script files run. See "Safe Loading" below.
- **Earlier:** `v0.49.2` — Usage ping now sends only on the first real click/tap/key press, and the counter records which copy, app version and hour; public aggregate stats at `/v1/stats` for the phone widget. Old bare-ID pings still accepted.
- **Earlier:** `v0.49.1` — Anonymous active-user count: `UsagePing` at the end of `app.js` sends one random ID per browser per day from hosted origins to the Cloudflare Worker in `worker/` (stores only day + ID in D1). See `docs/PRIVACY.md` and `worker/README.md`.
- **Earlier:** `v0.49.0` — F67 Stepped dependency lines: opt-in Office-Timeline-style orthogonal elbow routing for dependency arrows (View → Dependencies → Lines: Curved/Stepped). Shared `_depRoute()`/`_orthoPath()` builders drive both on-screen `rDeps()` and `buildExportSVG()`; tight/backward links double back through the inter-row channel at ±rH/2 (density-aware). Curved remains the default and renders byte-identically.
- **Earlier:** `v0.48.0` — F52 Compact timeline view: "Row Density" selector (Normal/Compact) in the View dropdown under Scale. Compact tightens row pitch 38→26px and bars 22→15px and shrink-wraps every lane to content on entry, while lanes stay fully resizable: each density stores its own lane heights (`height` vs `heightC` via the preset's `hKey`), so resizes in one mode never disturb the other and switching always restores that mode's exact layout. Flows through right-click/drag row math and export SVG (WYSIWYG). Geometry lives in the extensible `DENSITY_PRESETS` table read via `_rGeom()`; bar height flows through the `--bar-h` CSS var. `toggleDensity` customizable shortcut. Live at `https://adrotar21.github.io/timeline-studio/`.
- **Beta feedback (Feb 2026):** Two PgM beta testers validated the core product. Discoverability is the #1 gap — see BACKLOG.md for F48 (P1) and related items.
- Version history tracked in `docs/BACKLOG.md` (recent) and `docs/VERSION_HISTORY.md` (archive), plus **git tags** (`git tag v0.23.1`)
- Git repo at project root; versions marked with git tags instead of folder names

## Critical Architecture Rule
> **The application MUST remain exactly three core files: `index.html`, `styles.css`, and `app.js`.**

This is a non-negotiable design constraint. The three-file architecture is what makes Timeline Studio trivially portable:
- Download three files → open `index.html` → it works
- No build step, no `npm install`, no server, no dependencies
- Works on any system with a modern browser, even locked-down corporate machines without admin rights
- Easy to share via email, USB drive, or file share

**One optional exception (v0.50.0): `live/`.** Live co-editing needs a sync library and a server, so it sits in its own folder. The three files must keep working without it: never reference `live/` outside `LiveLoader`, and never load it before someone starts or opens a live timeline. New item, lane or project fields must also be listed at the top of `live/live-core.js`, or they won't be shared live.

**Do not** introduce frameworks, bundlers, package managers, transpilers, or additional JS/CSS files. All application logic stays in `app.js`, all styles in `styles.css`, all markup in `index.html`. Test files and docs live alongside but are not required to run the app.

## Project Structure
```
TimelineProject/
├── index.html                      # Complete DOM structure, modals, inline styles
├── app.js                          # All application logic (~7,860 lines)
├── styles.css                      # Theming via CSS custom properties, layout
├── Showcase.tlproj                 # Example project file (JSON)
├── README.md                       # Project README (stays at root for GitHub)
├── live/                           # Optional: live co-editing, loaded on demand (see live/README.md)
├── ai/                             # Optional: how an AI reads a timeline and how its suggestions are checked (app and connector)
├── worker-ai/                      # AI connector (Cloudflare Worker at ai.timelinestudio.io)
├── worker-live/                    # Relay for live co-editing (Cloudflare Worker + Durable Object)
├── worker-license/                 # License keys and Stripe checkout (Cloudflare Worker + D1)
├── docs/                           # All documentation
│   ├── CLAUDE.md                   # This file — project context for AI assistants
│   ├── BACKLOG.md                  # Prioritized bugs/features with recent version history
│   ├── COMPLETED.md                # Completed items archive (moved from BACKLOG appendix)
│   ├── VERSION_HISTORY.md          # Version history archive (pre-0.40.0)
│   ├── PRIVACY.md                  # Privacy architecture document
│   ├── dependency-prd.md           # Dependency engine PRD (Phase 1 + Phase 2)
│   ├── autofit-analysis.md         # Auto-fit analysis document
│   └── timeline-studio-layout-engine-analysis.md  # Layout engine analysis
├── screenshots/                    # README screenshots (5 PNGs)
└── tests/                         # 4,153 tests across 32 files
    ├── helpers/                    # Shared assert lib, mock engine, builder factories
    ├── core/                       # Scheduling engine, dependency type tests
    ├── features/                   # Per-feature: status, shortcuts, swimlane, fit, data table, CSV, SVG
    ├── release/                    # Migration compatibility, e2e integration flows
    ├── regression/                 # Targeted bug regression tests
    ├── visual/                     # Playwright-based screenshot regression (separate npm)
    ├── test_comprehensive.js       # 115 tests covering core engine
    ├── test_expanded.js            # 464 tests targeting real bug patterns + watermarks
    └── run-all.js                  # Aggregate runner for all Node.js tests
```

## Tech Stack
- **Vanilla JavaScript (ES6+)** — no frameworks, no transpilation, no bundler
- **SVG** for dependency arrow rendering and export
- **Canvas API** for PNG export/screenshot (with DPI scaling)
- **CSS custom properties** for theme system
- **IndexedDB** (`tls3_docs` v1, store `docs`) for auto-save: one record per tab with the timeline, its file handle, a hash of what the file held (`base`) and the unsaved mark. They are written and restored together; never pair a timeline with a handle from anywhere else. `_show()` is the one way to put another timeline in a tab, `_saveNow()` the one way to write a file (it compares the file with `base` first). Each tab holds the Web Lock `tls3-tab-<id>`, so a duplicated tab gets its own id
- **localStorage** for the timeline that changed last in any tab (key: `tls3`; for older versions and browsers without a database), keyboard shortcut overrides (key: `tls3_shortcuts`), and MRU cache (key: `tls3_recentNames`)
- **IndexedDB** (`tls3_handles` v2) for MRU entries (`recentFiles` store); its `handles` store is only read once, to carry the link of a version before 0.55.2 over
- **File System Access API** for native save/open dialogs and MRU handle reconnection
- `.tlproj` files are JSON with a version field for migration

## Architecture

### State Management
- Single global `App` object holds all state
- `App.proj` is the project data (swimlanes, items, settings, holidays)
- `App.sel` tracks selected item IDs
- Undo/Redo via snapshot-based `undoStack`/`redoStack` (40 items)

### Utilities
- `U` object provides date arithmetic, ID generation, formatting helpers

### Constants
- `COLORS` (20 colors), `TEXT_COLORS`, `ICONS`, `THEMES`
- `SHORTCUT_ACTIONS` — registry of all keyboard shortcuts with `{id, cat, label, defaults, ctx, global, special, reserved}`
- `MOUSE_REFS` — read-only reference list of mouse+modifier interactions
- `RESERVED_COMBOS` / `BROWSER_RESERVED` — sets of key combos blocked or warned during binding

### Keyboard Shortcut Engine
- **Three-tier system**: Reserved (non-editable: Save, Undo, etc.), Customizable (user-rebindable), Mouse Reference (informational)
- **Storage**: `localStorage['tls3_shortcuts']` stores user overrides as `{actionId: [combo1, combo2]}`. Missing keys fall back to `SHORTCUT_ACTIONS[].defaults`.
- **Dispatch**: `_buildShortcutMap()` builds `_scMap: {comboString → actionId}`. The keydown handler normalizes the event via `_normalizeKey(e)`, looks up in `_scMap`, checks context guards (global, tl, sel, sel-manual), then dispatches via `_scDispatch[actionId]`.
- **Special handlers**: Escape → `_handleEscape()` (multi-step: clear sel, close panel/menus/modals, exit lasso). Nudge → `_handleNudgeKey()` (preserves arrow acceleration system via `_nudgeSpeed`/`_nudgeSnapped`).
- **Key recorder**: Capture-phase listener absorbs keydown during recording in Settings → Shortcuts. Conflict detection prevents duplicate bindings. **Critical (B54):** `preventDefault()`/`stopPropagation()` must be called AFTER `_normalizeKey()`, not before — Safari suppresses subsequent Cmd+letter keydown events if the initial Meta keydown is prevented.
- **Ctrl+Shift+K** opens Settings scrolled to the Shortcuts section (reserved shortcut).
- **Help modal** dynamically generates shortcut table from `SHORTCUT_ACTIONS` + overrides. Customized bindings marked with accent `*`.

### Cross-Platform Keyboard Behavior (B54)

**Detection flags:**
- `_hasFS` (`!!window.showSaveFilePicker`) — Chromium (Chrome/Edge/Opera) vs Safari/Firefox
- `navigator.platform.includes('Mac')` — Mac vs Windows/Linux

**Modifier key normalization (`_normalizeKey`):**
- Both `e.metaKey` (Cmd ⌘) and `e.ctrlKey` (Ctrl ⌃) → internal `"Ctrl+"` for cross-platform portability
- Both physical keys dispatch to the same action — no need for separate bindings

**Shortcut recorder (`_startScRecord`):**
- `preventDefault()`/`stopPropagation()` called AFTER `_normalizeKey()`, never before
- Safari suppresses subsequent Cmd+letter keydown events if the initial Meta keydown is prevented

**Display mapping (`_displayCombo`):**

| Scenario | Display | Reason |
|----------|---------|--------|
| Chromium Mac, any `Ctrl+` combo | ⌘ | Cmd+key works (capture phase fires, `preventDefault` blocks browser) |
| Safari/Firefox Mac, `Ctrl+letter` | ⌘ | Cmd+letter reaches JS and works |
| Safari/Firefox Mac, `Ctrl+digit` | ⌃ | Cmd+0–9 reserved for tab switching; must use physical Ctrl |
| Windows/Linux, any `Ctrl+` combo | Ctrl | No Cmd key exists |

**Browser-reserved Cmd combos on Mac:**
- Tab switching: Cmd+1–9 — Chrome: JS capture phase fires first, `preventDefault()` blocks. Safari/Firefox: intercepted before JS, events never reach page
- Browser actions: Cmd+T/W/N/R/L/Q — same pattern (Chrome: blockable, Safari: not)

**Key implementation detail:** `_hasFS` is the proxy for Chromium — never use `navigator.userAgent` sniffing

### MRU (Most Recently Used) File System (F55)
- **Storage**: IndexedDB `tls3_handles` v2 with `recentFiles` object store (keyPath: `id`). Each entry: `{id, name, projectName, handle, lastOpened}`. Max 8 entries (`_MRU_MAX`).
- **Cache**: `localStorage['tls3_recentNames']` mirrors IDB entries (minus handles) for synchronous menu rendering. Kept in sync via `_syncMRUCache()` after every IDB write.
- **Five handle states** (computed, not stored): READY (green ✓), STALE (amber ⦿, needs re-grant), DENIED (amber ⦿), ORPHANED (red ⚠, file moved/deleted), NAME_ONLY (no handle, Firefox/Safari fallback).
- **Validation**: Lazy on menu open — `_validateMRU()` runs `queryPermission()` + `getFile()` in parallel via `Promise.allSettled`, progressively updates badges via `_renderMRUBadges()`.
- **IDB transaction safety**: `_storeMRUEntry()` uses 3-phase pattern (read tx → async `isSameEntry()` comparison → write tx) to avoid transaction auto-close from async gaps.
- **UI**: Collapsible "Open & Recent ▸" row in File dropdown. `_mruExpanded` state persists within session. Per-entry × remove buttons. Browse link always at top of expansion.
- **Hooks**: `_updateMRU()` called from `openFile()`, `handleOpen()`, and all 3 `saveFile()` paths.
- **Fallback**: Firefox/Safari get NAME_ONLY entries (filename + projectName from localStorage, no handle). Clicking opens standard file picker.

### My Views — Saved Swimlane Configs (F61, v0.47.0)
- **Data**: `proj.views[]` — array of `{id, name, created, modified?, slStates:{<slId>:{c?, subs?:{<ssId>:state}}}}`. Schema bumped v2→v3. Max 20 views (`_MAX_VIEWS`).
- **Key-tracking semantics**: Every swimlane ID that existed at save time gets a key in `slStates` (even when expanded — value is `{}`). On apply: known IDs restored (empty entry → expanded default), truly-new IDs untouched. Distinguishes "known-expanded" vs "added-since-save" without requiring a separate ID list.
- **Dense vs sparse capture**: `_captureSlSnapshot({dense:true})` stores explicit `'expanded'` values — used for `_prevView` so Return-to-previous fully restores after mutation. Default sparse capture drops expanded defaults (compact on disk) but still records all known IDs.
- **Transient state** (not persisted, session-only): `_prevView` (pre-action snapshot for Return-to-previous, dense), `_lastAppliedViewId` (powers ● last-applied indicator + `updateLastAppliedView` shortcut). Cleared if the referenced view is deleted.
- **Instrumentation**: `expandAll()` and `collapseAll()` at both dispatch ([app.js:489–490](app.js)) and inline click-handler paths capture dense `_prevView` before mutation. `applyView()` captures dense `_prevView` then applies saved state.
- **Drift toast**: apply surfaces `added` (new swimlanes unchanged) and `missing` (saved IDs not in current proj) counts in the success toast — low-ceremony, no blocking dialog.
- **UI architecture — side-cascade flyout**: `#myviews-panel` lives as a sibling of `#view-dropdown` (not inside), styled `position:fixed`. `_positionMyViewsFlyout()` anchors to the right of the parent dropdown, falls back to left when viewport-constrained. Reposition on dropdown-internal scroll + window resize. Keeps the View dropdown compact regardless of view count (0–20).
- **View dropdown safety cap**: `#view-dropdown` has `max-height: calc(100vh - 80px); overflow-y: auto` so the dropdown itself never extends off-screen on short viewports.
- **Close paths**: Flyout closes when (1) toggle row clicked again, (2) any non-toggle row in View dropdown clicked, (3) outside-save-btn-group click via `closeAllDD()`, (4) apply-view / save / manage actions. Single-cascade OS-menu behavior.
- **Shortcuts**: 4 new customizable actions in `SHORTCUT_ACTIONS` (cat:View, defaults:[]): `returnToPrevView`, `saveCurrentView`, `updateLastAppliedView`, `openManageViews`. Auto-surface in Settings → Shortcuts + help modal.
- **`_packProj`**: strips empty `views:[]` for share-links; sparse encoding keeps saved views tiny. Full-fidelity preserved in `saveFile()`.
- **Migration**: idempotent — normalizes missing `id`/`name`/`created`/`slStates`, bumps `proj.version` to 3 only after v1→v2 endDate block (avoids reordering with existing migrations).
- **Undo coverage**: `captureCurrentView`, `overwriteView`, `applyView`, `deleteView`, `renameView`, `clearAllViews` all `snap()` before mutating. Ctrl+Z recovers from accidental delete/overwrite.

### Browser Compatibility — File System Access (v0.44.8)
- **Feature flag**: `_hasFS: !!window.showSaveFilePicker` — evaluated once at parse time, used for all conditional logic
- **Chromium (Chrome, Edge, Opera)**: Full File System Access API — Save, Save As, Recent Files, handle reconnection all work
- **Non-FS browsers (Safari, Firefox)**: `saveFile()` falls through to blob download (path 3), `openFile()` uses `<input type="file">` fallback
- **UI adaptation** (runs once in `bind()`): Hide Save As + MRU section, relabel Save→"Download", relabel Open & Recent→"Open" (direct picker), set subtitle cursor to `default`
- **File subtitle**: Shows filename only (no "click to reconnect"), "Ctrl+S to download" for new projects, `fi-dirty` class when unsaved
- **Guarded paths**: `_updateMRU()`, `_toggleMRU()`, startup reconnect (MRU link file, handle reconnect, MRU cache warm) — all early-return when `!_hasFS`
- **Keyboard shortcuts**: Ctrl+S and Ctrl+Shift+S both fall through to blob download on non-FS browsers (no changes needed)

### Rendering Pipeline
```
User action → snap() [undo] → modify App.proj → sched(tl, dt) [dirty flags]
→ requestAnimationFrame → runSchedule() → renderTL() / renderDT()
→ updateStatus() → autoSave() [500ms debounced]
```

### Dependency Engine
- Supports FS (Finish-Start), SS (Start-Start), FF (Finish-Finish), SF (Start-Finish) link types
- **Two line styles (F67):** `proj.depLineStyle` — 'curved' (default bezier) or 'stepped' (orthogonal elbows). Stepped paths come from `_depRoute()` (waypoints per link type, 10px stubs, channel doubling-back at ±`_rGeom().rH/2`) + `_orthoPath()` (rounded corners, 0.1px coords). Any change to dep rendering must touch BOTH `rDeps()` and the `buildExportSVG()` dep section, and preserve the curved template byte-for-byte (tests assert it)
- Lag support (positive/negative, calendar or working days)
- Topological sort for scheduling order
- Cycle detection and violation highlighting
- Two-pass float (slack) calculation
- Critical path analysis

### Scheduling Modes
- **Manual mode**: user controls all dates
- **Auto-Scheduled mode**: dates computed from dependencies + durations (5-pass iterative)
- Working day support skips weekends and configurable holidays

### Key Design Decisions
- **Inclusive end dates**: task end date is the last active day, not exclusive
- **v1→v2 migration**: changed from exclusive to inclusive end dates
- **Calendar vs. working day** durations handled consistently across all operations
- **Pinned items** are protected from auto-scheduling and propagation
- **Single-editor model (validated)**: The PgM owns the timeline — concurrent multi-editor is not needed. Both beta testers (Feb 2026) explicitly confirmed this. One noted Smartsheet's concurrent editing was "not useful." This validates deferring F27 (multi-instance sync) to V3+.
- **`proj.labelWidth`**: swimlane header column width in px (default 160, range 80–400). Stored in project, flows through CSS `--sl-w`, on-screen rendering, export SVG, and watermark positioning

### Header/Body Scroll Architecture (B53)
The timeline uses two scroll containers that must stay in perfect sync:
- **Header** (`#tl-hdr-scroll`, `overflow:hidden`): scroll driven by JS, synced from body
- **Body** (`#tl-body-scroll`, `overflow:auto`): scroll driven by user, has vertical scrollbar

**Three constraints maintain alignment:**
1. **Integer pixel coordinates**: `met()` rounds `cw` (column width) to integer. `dX()`/`dXMid()` return `Math.round()` values. This prevents subpixel rounding divergence between containers.
2. **Matching content width**: Header `#tl-hdr` width = `tw + panelPad + scrollbarWidth`. Body `#tl-body` width = `tw + panelPad`. The extra `scrollbarWidth` on the header compensates for the body's vertical scrollbar, ensuring both containers have the same `maxScrollLeft`.
3. **`box-sizing:border-box`** on `#tl-hdr-corner`: ensures the header corner (with `border-right:1px`) occupies the same total width as `#tl-sl-labels` (no border), so both scroll containers start at the same horizontal origin.

**Scrollbar width** is measured dynamically via `offsetWidth - clientWidth` on the body scroll container — adapts to any browser, OS, or scrollbar style.

## Export & Rendering Quirks

> **Important context for anyone modifying export or fit-to-content logic.**

### `buildExportSVG(viewportOnly)` — The Export Pipeline
- Single function generates all SVG for export (PNG, SVG, clipboard screenshot)
- Pipeline: `buildExportSVG()` → SVG blob → `Image` → `Canvas` → PNG blob
- `viewportOnly=true` for viewport screenshot, `false` for full export (fit-to-content)
- **DPI scaling**: `copyScreenshot` uses `Math.max(2, devicePixelRatio)`, `exportPNG` uses `Math.max(3, devicePixelRatio)`, both via `ctx.scale(dpr, dpr)` on canvas
- **Two-pass swimlane labels**: Pass 1 renders all background rects and structural lines; Pass 2 renders all label text. This ensures label text overflow is visible in both directions (not masked by adjacent swimlane rects)
- **Vertical label wrapping**: When swimlanes have sub-swimlanes, the main name is rendered via `<g transform="rotate(-90,cx,cy)">` containing `_wrapText()`-generated `<tspan>` elements — matches on-screen CSS `word-wrap` behavior

### Coordinate System
- `dX(date, tl)` returns pixel position from left edge of timeline grid (0 = start of first column)
- Positions scale linearly with zoom: `dX_at_z(date) = z × dX_at_z1(date)`
- `dXEnd(date)` = pixel position at END of a day (for task bar right edges)
- `dXMid(date)` = pixel position at CENTER of a day (for milestone icons)
- In export SVG, all positions are offset by `-vpX` (scroll position) and shifted right by `lw` (`proj.labelWidth`, default 160px)

### Fit-to-Content — Two Separate Implementations
1. **Export fit** (`buildExportSVG` with `viewportOnly=false`): Uses `_itemExtents(items, tl)` to find min/max pixel extents including text labels, then crops SVG to that range. Straightforward — all at current zoom.
2. **On-screen fit** (`fitToContent()`): More complex because zoom and text interact differently:
   - Bar positions scale with zoom, but text label widths are fixed pixels
   - Uses per-item geometry: `{bL, bR}` (bar at z=1) + `{tL, tR}` (fixed-px text offsets)
   - Iterative solver (4 rounds): at each candidate zoom, computes absolute extents `z×barPos ± textOffset`, adjusts zoom to fit viewport
   - **Must be idempotent** — clicking Fit repeatedly should not change the result
3. **Collapsed swimlane exclusion**: Both implementations build a `Set` of collapsed swimlane IDs (`sl.collapsed !== 'expanded'`) and a `Set` of collapsed sub-swimlane IDs (`ss.collapsed === 'minimized'`), then filter items by both `swimlaneId` and `subSwimId` before computing extents. Items in minimized/hidden swimlanes or minimized sub-swimlanes are excluded from fit without modifying actual properties.

### Text Measurement
- `_mt(text, fontSize, fontWeight)` — uses a shared offscreen `<canvas>` context for pixel-accurate text width
- `_itemLabelWidths(it)` — returns `{labelW, edgeLW, edgeRW}` for any item (primary label, secondary label, edge date labels)
- `_itemExtents(items, tl)` — returns `{minPx, maxPx}` combining bar positions + text widths at the given zoom
- `_wrapText(text, maxW, fontSize, fontWeight)` — word-wraps text into lines fitting within `maxW` pixels, using `_mt()` for measurement
- `_svgText(text, x, y, maxW, boxH, fontSize, fontWeight, attrs)` — renders wrapped text as SVG `<text>` with `<tspan>` elements, vertically centered in `boxH` using `dominant-baseline="central"` for pixel-perfect centering. Used for swimlane labels in export.
- **SVG text centering**: Always use `dominant-baseline="central"` on `<tspan>` elements. The y-coordinate marks the geometric center of the text line. Never use manual baseline correction factors — they're font-dependent and fragile.
- **Never use character-count estimation** (`charCount × fontSize × 0.6`) — it's unreliable and causes fit instability

### Weekend/Holiday Opacity Stacking
- DOM renders weekends via CSS class `rgba(0,0,0,0.15)` with inline `opacity` style on top
- Export must multiply: `0.15 × (userOpacity/100)` to match the visual stacking
- Holiday shading uses its own color channel with opacity directly

### Hidden Item Handling in Export
- `hideMode ON + item.hidden` → skip entirely (not rendered, not in fit calculation)
- `hideMode OFF + item.hidden` → render with `opacity: 0.3` (greyed out, included in fit)
- **Collapsed swimlane items** → excluded from fit extents (both on-screen and export), swimlane renders at 0px (hidden) or 28px (minimized) with no item content
- Hidden swimlanes (`sl.collapsed === 'collapsed'`) contribute 0px in export — no rects, no visual trace

## Popover Dismiss Pattern (Critical)

> **Any new popover MUST follow this two-layer pattern. Ad-hoc `document.addEventListener('click', close)` listeners DO NOT WORK reliably because `onTlMD()` and other handlers call `stopPropagation()`, preventing clicks from reaching `document`.**

### The Problem
Clicking on the timeline body area does not always bubble `click` events to `document`. The `onTlMD()` handler (mousedown on timeline) calls `e.stopPropagation()` in multiple branches (lasso mode, format painter, item drag). Any popover relying solely on a `document`-level click listener will fail to dismiss when the user clicks on the timeline.

### The Two-Layer Solution
Every popover in this app uses the same proven pattern:

1. **Layer 1 — `onTlMD()` (mousedown):** Explicitly call `_hideMyPopover()` at the top of `onTlMD()` alongside the other popover dismissals. This fires **before** any `stopPropagation()` branch, so it always runs when clicking the timeline.

2. **Layer 2 — Global `document` click handler (safety net):** Add a `closest()` check in the global `document.addEventListener('click', ...)` block (around line 1755). This catches clicks on the toolbar, sidebar, panels, and other areas outside the timeline.

### Current Popovers Using This Pattern
- **Header format popover** (`#hdr-fmt-popover`): `_hideHdrFmtPopover()` in `onTlMD()` + `closest()` check in global click
- **Swimlane format popover** (`#sl-fmt-popover`): `_hideSlFmtPopover()` in `_clearSlSel()` (called from `onTlMD()`) + `closest()` check in global click
- **Format Painter popover** (`#fp-popover`): handled via global click `closest()` check
- **MRU external popover** (`.mru-ext-pop`): `_hideExtPopover()` in `onTlMD()` + `closest()` check in global click

### Checklist for New Popovers
1. Add `this._hideMyPopover()` call to `onTlMD()` (line ~4709)
2. Add `if(!e.target.closest('#my-popover'))this._hideMyPopover()` to the global `document` click handler (line ~1755)
3. Do NOT rely on ad-hoc `document.addEventListener('click', fn, {once:true})` — it will miss timeline clicks

## Running Tests

### Test Structure
Tests live in `tests/` organized by category:
```
tests/
├── helpers/               # Shared assert lib, mock engine, builder factories
├── core/                  # Scheduling engine, dependency type tests
├── features/              # Per-feature: status, shortcuts, swimlane, fit, data table, CSV, SVG export
├── release/               # Migration compatibility, e2e integration flows
├── regression/            # Targeted bug regression tests
├── visual/                # Playwright-based screenshot regression (separate npm install)
├── test_comprehensive.js  # Original 115 engine tests
├── test_expanded.js       # Original 464 bug pattern tests
└── run-all.js             # Aggregate runner for all Node.js tests
```

### Running Tests
```bash
# Run ALL tests (always do this after any app.js change)
node tests/run-all.js

# Run a specific feature suite (fast feedback during development)
node tests/features/test_status.js
node tests/features/test_shortcuts.js
node tests/features/test_data_table.js
# ... etc

# Visual regression tests (before releases or after CSS/theme changes)
cd tests/visual && npm install   # first time only
npm test                          # compare against baselines
npm run update                    # capture new baselines after intentional changes
```

### When to Run What
- **Any `app.js` change** → `node tests/run-all.js` (all Node.js tests, ~5s)
- **Targeted development** → run the relevant `tests/features/test_*.js` first for fast feedback, then full suite
- **Before tagging a release** → full `run-all.js` + visual tests
- **After CSS/theme changes** → update visual baselines and review diffs
- **Original test files** (`test_comprehensive.js`, `test_expanded.js`) are included in `run-all.js` — run them separately only when debugging specific failures

Output is color-coded (green pass / red fail) with summary stats. Tests mock engine functions from app.js internally.

## Key Features
- Milestones and tasks on a timeline with swimlanes (including sub-swimlanes)
- Swimlane collapse: 3-state (expanded → minimized → hidden) with dual expand/hide buttons, curved tab indicators, and Expand All / Collapse All controls (includes sub-swimlanes). Sub-swimlane collapse: 2-state (expanded/minimized) with per-sub toggle buttons, auto-minimize parent when all subs minimized, auto-expand parent when expanding a sub. Dynamic vertical text scaling (min 8px) when swimlane height is short
- Dependency arrows with violation/critical-path highlighting
- Drag-and-drop editing with auto-snap in scheduled mode
- Holiday management with per-holiday scheduling control
- Data table view with filtering, searching, sorting
- Paste import from Excel (tab-separated)
- Export: SVG, PNG, CSV, JSON (with fit-to-content and viewport modes)
- Screenshots: clipboard copy (viewport or full)
- Themes: Default, Claude, Light, Midnight
- Lasso selection for bulk operations
- Project templates (Product Launch, Software Development)
- Format Painter: two-step popover wizard (select properties → Apply Once / Apply to Many) with F4 keyboard shortcut (double-tap for multi mode)
- Customizable keyboard shortcuts with 3-tier manager (Reserved / Customizable / Mouse Reference) in Settings → Shortcuts (Ctrl+Shift+K). Per-user overrides stored in localStorage.
- **My Views (v0.47.0):** per-timeline saved swimlane-collapse configurations. Save named views, swap between them from View → Swimlanes → My Views ▸, and use "Return to previous view" to toggle back after any Expand/Collapse All. Side-cascade flyout keeps the dropdown compact.
- **Row Density (v0.48.0):** Normal/Compact selector in View → Row Density. Compact tightens row pitch 38→26px, bars 22→15px, and shrink-wraps lanes to content on entry. Lanes stay resizable in both modes — each density stores its own lane heights (`height` vs `heightC` via `DENSITY_PRESETS[].hKey`), so layouts never cross-contaminate. Exports are WYSIWYG per density. `toggleDensity` customizable shortcut.

## Known Issues & Backlog
See `docs/BACKLOG.md` for the prioritized and sized bug/feature backlog with version history. Completed items are archived in `docs/COMPLETED.md`. Older version history is in `docs/VERSION_HISTORY.md`.

**Backlog management rule:** On each edit to `docs/BACKLOG.md`, all **Done** items must be moved from the Open tables to `docs/COMPLETED.md`. Open tables should only contain active work (Open, Plan, Blocked, Published & Testing).

## Safe Loading (v0.49.3)

Files and share links can come from anyone, so treat every loaded value as untrusted:
- **`_cleanProj()`** runs first in `migrate()` and on imported rows. `_CLEAN` lists which fields are free text, ids, colors and numbers. Free text is kept exactly as typed; everything else is held to its kind. A new project field that holds free text must be added to `_CLEAN.text`, or it loses `< > " ' & \``.
- **Escape at the point of writing.** Anything from `_CLEAN.text` (and any date made with `U.fmt()`, since custom formats are free text) goes through `U.esc()` when it is put into HTML or SVG. `showTT()` writes HTML, so text in a `data-tooltip` is escaped twice.
- **Open links with `U.openUrl()`**, never `window.open()` directly.
- **Page policy:** hosted copies add a Content-Security-Policy (`script-src 'self'`) at the top of `app.js`. Don't use inline `<script>`, `onclick="…"` attributes or scripts from other sites; they won't run there. Downloaded copies (`file://`) don't have it.
- **Opening your own recent file in a new tab** uses a one-time ticket in `localStorage` (`tls3_open_…`). A link without one always opens as a shared copy.
- Tests: `tests/regression/test_safe_loading.js`.

## Common Patterns
- Event handlers are wired in `bind()` method
- `snap()` before mutations to capture undo state
- `sched(tl, dt)` marks timeline/datatable as dirty for next render frame
- `met()` recalculates layout metrics (columns, cell widths, pixel positions)
- `migrate()` handles backward-compatible loading of older project files

## Licensing & Tier System

### Architecture Overview
- **Kill switch**: `App._LICENSING_ENABLED` (default `true`) — when OFF, all gates and visual indicators are no-ops
- **Tier config**: `_TIER_CONFIG_DEFAULTS` constant merged with `localStorage['tls3_tierConfig']` at runtime into `App._tierConfig`
- **Tiers**: `free` (rank 0), `boardroom` (rank 1), `execution` (rank 2)
- **`_resolvedTier`**: authoritative runtime tier; resolved from: (1) dev override `tls3_devTier`, (2) cached license `tls3_license`, (3) fallback `'free'`
- **Free limits**: 5 swimlanes, 25 items (inclusive — `<=`); Boardroom/Execution: unlimited
- **All features unlocked**: all 9 feature ranks set to `0` — free tier passes all `_checkTier()` gates. Hooks preserved at all 18 enforcement points; bump ranks to `1` to re-gate
- **All themes free**: `freeThemes` includes warm, cool, light, midnight

### License API & Storage
- **Service**: `worker-license/` (see its README). `_licenseHost()` picks the real one, or the test copy on Cloudflare preview copies
- **`_checkLicenseKey(key)`** returns `{lic}`, `{no:reason}`, or `null` when it couldn't be asked. **`null` must never take a plan away**
- **`_activateLicense(key)`**: from Settings, or from `#license=KEY` links (thank-you page, email) via `_licenseFromLink()`
- **`_revalidateLicense(key)`**: in the background when older than 3 days or past its date
- **Offline**: a license that renews goes on for 30 days past its date (`_LICENSE_GRACE_MS`), one that was going to end just ends. The key is kept either way
- **Storage**: localStorage, with a copy in IndexedDB (`_recoverLicenseAsync()`) and `navigator.storage.persist()`
- **Keys stay out of files**: since v0.53.0 `saveFile()` doesn't write the key, `migrate()` drops one from older files, `_packProj()` strips it from links
- **`_deactivateLicense()`**: local only

### GitHub Pages Bypass
- `App._isGitHubPages` = `true` when `location.origin === 'https://adrotar21.github.io'`
- Sets `_resolvedTier = 'boardroom'` (rank 1) — unlimited swimlanes/items
- Hides License & Upgrades section in Settings nav + content
- Settings nav reset logic skips hidden links for first-visible active state

### Feature Gates (9 features, currently all at rank 0 = free)
`_checkTier(feature)` returns `true` when kill switch is OFF, or tier rank >= required rank. With all features at rank 0, free tier passes all gates. To re-gate a feature, bump its rank to `1` in `_TIER_CONFIG_DEFAULTS.features`.

| Feature | Gate Location(s) | Notes |
|---------|-----------------|-------|
| `themes_all` | Theme card click + `applySettings()` | Currently all themes free |
| `export_clean` | `exportSVG()`, `exportPNG()` | Would force watermark temporarily for export when gated |
| `csv_export` | `exportDataCSV()`, `doDataExport()` | |
| `csv_import` | `toggleAdvImport()`, `handleImportFile()` | JSON import always free |
| `critical_path` | `toggleCritPath()` | |
| `auto_scheduling` | `toggleSchedulingMode()`, `applySettings()` | |
| `dependencies` | `linkDepFromSel()`, panel dep add | When gated, existing deps render read-only |
| `presenter_mode` | `togglePresMode()` | Exit is always allowed |
| `show_float` | `_scDispatch.showFloat.call(this)` | Note `.call(this)` for proper binding |

### Limit Gates (2 limits)
`_checkLimit(type)` returns `true` when kill switch is OFF or count <= tier limit (inclusive).

| Limit | Gate Location(s) |
|-------|-----------------|
| `swimlanes` | `showSwM()`, `_resolveSwimlaneName()` (import) |
| `items` | `addItem()`, `doPaste()`, `dupSel()`, `doAdvancedImport()` |

### Visual Gating & Upgrade UX

#### PRO Badges
- **CSS class**: `.pro-badge` — gold badge (`background:rgba(210,153,34,.15); color:#d29922`), 8px uppercase
- **Theme cards**: `showSettings()` adds `.theme-locked` class (opacity .55) + `.pro-badge` span to locked themes. Reads `_tierConfig.freeThemes` to determine which are locked
- **Menu items**: `_applyMenuGating()` adds `.dd-gated` class (opacity .5) + `.pro-badge` to gated dropdown items
- **Scheduling card**: `showSettings()` dims Auto-Scheduled card + adds `.pro-badge` when `auto_scheduling` is gated
- **Advanced Import**: `_applyMenuGating()` adds `.pro-badge` to `#imp-adv-toggle`

#### `_applyMenuGating()` Helper
- Called from: `init()` (after `_loadLicense`), `_populateLicenseSection()`, `_recoverLicenseAsync()`
- Iterates a mapping array of `{id, feature}` pairs for menu items
- Toggles `.dd-gated` class and adds/removes `.pro-badge` spans
- **To add a new gated menu item**: add `{id:'btn-id', feature:'feature_name'}` to the `map` array inside `_applyMenuGating()`

#### Gate Toast → Settings Navigation
- `_gateToast(label)` calls `toast()` with "Upgrade" action label + `_openUpgradeSettings()` callback
- `_limitToast(type)` same pattern
- `_openUpgradeSettings()`: closes all dropdowns, opens Settings modal (if not already open), scrolls to `#sect-license` with 100ms delay for modal animation
- **Gotcha: Settings already open** — `_openUpgradeSettings()` checks if modal is hidden before calling `showSettings()`, otherwise just scrolls

#### "License & Upgrades" Section (Settings)
- Nav link text: "License & Upgrades" (renamed from "License")
- Section title: "LICENSE & UPGRADES"
- `#lic-free-info` contains upgrade info box (`.lic-upgrade-box`) with upgrade summary (unlimited swimlanes/items + priority support), 4-step upgrade process, and purchase link
- Auto-hidden when licensed via `_populateLicenseSection()`: `lic_free_info.classList.toggle('hidden', isLicensed)`
- Buying starts on the pricing page (timelinestudio.io), which posts to `/buy` of the license service

#### CSS Classes Reference
| Class | Purpose |
|-------|---------|
| `.pro-badge` | Gold "PRO" badge (inline-block, 8px) |
| `.theme-locked` | Dimmed theme card (opacity .55, .7 on hover) |
| `.dd-gated` | Dimmed dropdown menu item (opacity .5, .65 on hover) |
| `.lic-upgrade-box` | Upgrade info container (bg2, border, rounded) |
| `.lic-upgrade-list` | Feature checklist (green checkmarks via ::before) |
| `.lic-upgrade-steps` | "How to upgrade" ordered list |
| `.lic-upgrade-link` | "Purchase a license" blue link |

### Dev Panel
- **Shortcut**: `Ctrl+Shift+L` — hidden admin modal
- **Kill switch toggle**: enables/disables `_LICENSING_ENABLED`
- **Tier simulation**: `tls3_devTier` in localStorage overrides `_resolvedTier`
- **Feature gate dropdowns**: per-feature rank overrides
- **Limit editing**: custom swimlane/item limits
- **Copy Config**: exports current `_tierConfig` to clipboard
- Changing tier via Dev Panel: call `_applyMenuGating()` after changing `_resolvedTier` for immediate menu badge updates; re-open Settings for theme/sched card badge updates

### localStorage Keys
| Key | Contents |
|-----|----------|
| `tls3_license` | Cached license JSON (key, tier, valid, expiresAt, renews, trial, customerEmail (masked), lastChecked, etc.) |
| `tls3_tierConfig` | Dev config override (merged with defaults) |
| `tls3_devTier` | Dev tier simulation string (e.g. 'free', 'boardroom') — persists across reloads |

### Gotchas
- `_scDispatch.showFloat()` must use `.call(this)` — `_scDispatch` is a plain object, `this` defaults to `_scDispatch` not `App`
- `_applyMenuGating()` is called inside `_populateLicenseSection()` — no need for separate calls after license changes
- Theme card + scheduling card badges are rendered in `showSettings()` (open-time), not dynamically — must close/reopen Settings to see badge changes after tier change
- IDB transaction gotcha: Never `await` non-IDB async calls inside an IDB transaction — use read tx -> async work -> write tx pattern
- Export watermark gate: `exportSVG()`/`exportPNG()` force watermark temporarily during export only — does NOT affect live view checkbox state
