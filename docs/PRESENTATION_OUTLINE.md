# Timeline Studio — Presentation Prep Pack

> Working document for the 30-minute "How to use Timeline Studio" talk and the companion Confluence page.
> Built from the full codebase, `BACKLOG.md`, `COMPLETED.md`, `VERSION_HISTORY.md`, `CLAUDE.md`, `PRIVACY.md`, the in-app Help text, and `Showcase.tlproj` at **v0.49.0**.

Contents

1. Product analysis — what it is, who it's for, why it exists
2. Feature inventory — every feature grouped by area, with the nuances worth teaching
3. The "nobody finds this on their own" list — nuances beta testers missed
4. The two demo timelines
5. 30-minute presentation outline with timings and click paths
6. Rehearsal checklist and fallback plan
7. Confluence page skeleton and screenshot shot list
8. Open questions to settle before the talk

---

## 1. Product analysis

### One-liner
A cross-platform, zero-install Gantt/timeline tool for program managers who own a timeline and need leadership-quality output. Three files, no server, no account. Open `index.html` or visit the hosted link.

### Who it is for
- The **PgM who owns the timeline** for a program of roughly 30 to 50 items and presents it to leadership.
- People on **Mac or locked-down corporate machines** who cannot install Office Timeline Pro (Windows + PowerPoint only).
- Two audiences inside one tool, which map to the two license tier names in the code:
  - **Boardroom**: clean exec roadmap, milestones, statuses, exported PNG in a slide.
  - **Execution**: dependencies, working-day scheduling, critical path, tracking against "today".

### Why it exists (the story to open with)
The author needed something that works on Windows and Mac, launches from a folder, and can be shared by email. The two beta testers (both PgMs at GM, both on Mac) came to it for the same reason: Office Timeline Pro was unavailable to them. Their independent reads of the alternatives matched the product's positioning:

| Alternative | Why it falls short for this job |
|---|---|
| Office Timeline Pro (~$149/yr) | Windows + PowerPoint only; plugin install |
| MS Project (web) | Far too detailed for exec presentations |
| Smartsheet | License friction; concurrent editing "not useful" for a single-owner timeline |
| Jira planner | No better than the sprint board |
| Excel | Cannot surface dependencies |
| Google Slides / PowerPoint shapes | Ugly, hand-maintained timelines |
| Confluence timeline macro | Crude, no specific dates |
| Frappe Gantt and similar libraries | Library, not a tool; no swimlanes or scheduling engine |

### Design principles visible in the code
- **Three files, forever.** `index.html`, `styles.css`, `app.js`. No framework, no build step, no npm. This is a hard rule in the architecture doc and is the reason it runs on machines without admin rights and can be shared by USB or email.
- **Privacy by construction.** Static hosting on GitHub Pages, File API for opening, localStorage for auto-save. The app makes no network calls with project data. `PRIVACY.md` walks a skeptic through verifying this in DevTools.
- **Single-editor model.** One PgM owns the file. Multi-user sync was researched in depth and deliberately deferred; both beta testers confirmed they did not want it.
- **Manual first, structure later.** You lay items out by hand, then optionally switch on Auto-Scheduling and the engine takes over dates. The conversion shows a preview of every item that would move.
- **WYSIWYG exports.** The SVG/PNG export pipeline renders from the same geometry as the screen: density, dependency style, filters, watermark, critical path all carry through.
- **Everything is undoable.** 40 snapshots. Even view management and the auto-pin-on-drag toast have undo paths.
- **Power-user layer on top, not instead.** Every tool has a rebindable shortcut, right-click menus everywhere, but the toolbar path always exists.

### Maturity and evidence
| Signal | Value |
|---|---|
| Version | 0.49.0 (pre-1.0 beta) |
| Release cadence | ~35 tagged mini-versions Feb to Jun 2026; patch releases within hours of beta feedback |
| Automated tests | 4,153 tests across 32 files, all passing at HEAD |
| Beta validation | Two PgMs used it for real leadership reviews; core feature set praised |
| Known gap | Discoverability. Both testers needed a walkthrough. This talk *is* the mitigation. |

### Licensing state (matters for which URL you demo from)
- Free tier: **5 swimlanes and 25 items** (inclusive). Boardroom/Execution: unlimited.
- All nine feature gates are currently at "free", so no feature is locked; only the limits apply.
- The **GitHub Pages build** (`adrotar21.github.io/timeline-studio`) bypasses licensing entirely and hides the License section.
- `Showcase.tlproj` has 4 swimlanes and 30 items, so it exceeds the free item limit. Demo from GitHub Pages or a licensed build, and tell the audience which one they will be using.

### Honest caveats to state up front
- Chrome/Edge recommended. Safari/Firefox work, but Save becomes Download, and there is no Recent Files or reconnect.
- Share links work in Slack/Teams but can be truncated by Office apps. Copy-paste the URL.
- One editor per file. Two people editing the same `.tlproj` on OneDrive is not supported.
- MS Project XML is detected as a source; the deeper parser is on the roadmap (F64).

---

## 2. Feature inventory (grouped, with nuances)

### 2.1 Files, persistence, sharing
| Feature | Nuance worth saying out loud |
|---|---|
| New (Blank, Product Launch, Software Development, Duplicate Current) | Templates seed 3 lanes and 9 items dated in the current year. Duplicate is how you fork a timeline for a what-if. |
| Open & Recent (MRU, up to 8) | Each entry shows a handle state: ready, stale (needs re-grant), orphaned (moved/deleted). Chromium only. |
| Save / Save As | Chromium saves in place; Save As keeps future Ctrl+S pointed at the original. Safari/Firefox download a new file each time. |
| Auto-save to browser storage | Debounced ~0.5 s. Survives tab close and crash. Not a substitute for Save. |
| File indicator under the project name | Green = saved, amber = unsaved, click to reconnect a lost handle. Title bar shows a dot when dirty. |
| `.tlproj` format | Human-readable JSON, schema v3, migrated on load. Diffable, version-controllable, scriptable. |
| Share via Link | Whole project compressed into the URL hash (~3 to 4 KB). No server. Recipient gets a local copy; a banner says it will not sync back. |
| Open in new tab / window (⧉ on MRU entries) | Reads fresh from disk and re-links to the file. |
| Help (File menu) and Contact Support form | Support form pre-fills a categorized email and copies it to clipboard. |

### 2.2 Canvas, zoom, header
| Feature | Nuance |
|---|---|
| Scale: Days / Weeks / Months / Quarters / Years | Changing scale runs a smart zoom to a target column count and anchors on today or the content centroid. |
| Header rows 1 to 3 | Year / quarter / month stacking. |
| Header format | Day labels (M T W, 1 2 3, hybrid), day width (compact/normal/wide), month (Jan / J), quarter (Q1 2025 / Q1). Right-click the header for a popover with font size 7 to 16 px and shading quick controls. |
| Zoom 10% to 300% | `+`/`-`, Ctrl+Scroll ±5%, Ctrl+Shift+Scroll ±1%, trackpad pinch. Zoom anchors on the selection so what you are looking at stays put. |
| Fit to Content (Ctrl+Shift+F) and Fit to Selection (Ctrl+Shift+G) | Fit runs automatically when a file opens. Collapsed swimlanes are excluded. |
| Row Density: Normal / Compact | Compact shrinks row pitch 38→26 px and bars 22→15 px and shrink-wraps lanes. Each density remembers its own lane heights, so toggling never wrecks the other layout. Exports follow. |
| Weekend and holiday shading | Per-feature opacity slider, lighter/darker; weekends auto-hide at Year scale; holiday names can print on the shading. |
| Today marker, Scroll to Today, Fullscreen | |
| Pan Mode (Tools → ✋) or middle-mouse drag | Pan and Lasso modes are mutually exclusive. |

### 2.3 Swimlanes
| Feature | Nuance |
|---|---|
| Add / edit (double-click label) | Name, color, label font size, order, sub-swimlanes, up to 3 URL links. |
| Sub-swimlanes | Two-state collapse (expanded/minimized). Minimizing all subs auto-minimizes the parent; expanding one auto-expands it. |
| 3-state swimlane collapse | Expanded → minimized (thin bar) → hidden (gone). The 👁 icon on a minimized lane **hides**, it does not delete. Both beta testers thought it deleted. |
| Expand All / Collapse All / Auto Fit ↕ | Auto Fit shrink-wraps heights to content. |
| Resizable heights and label column (80 to 400 px) | Drag the divider. |
| Label font size popover (right-click a lane label) | Live preview; scope to selected lanes, all lanes, or all sub-lanes. |
| **My Views** (View → Swimlanes → My Views ▸) | Save up to 20 named collapse configurations per timeline. "Return to previous view" undoes an Expand/Collapse All. Built for the "exec view vs working view" swap. |
| Sort swimlanes by date gravity (Settings → Layout) | Reorders lanes chronologically by weighted average date. |

### 2.4 Items and their properties
| Property | Nuance |
|---|---|
| Type: milestone or task | Milestones have 8 icon shapes: triangle, diamond, circle, flag, star, arrow, square, pin. |
| Name, owner, notes | Owner and duration render as a secondary label line. |
| Color (20 presets), text color, date text color, font size | Font size 0 means "use the global default". |
| Label position L / R / T / B / M | Also in the right-click menu. Auto-Arrange respects it during collision detection. |
| Date display: show date, start, end, duration; duration format; per-item date format | Per-item date format overrides the project format. |
| Progress % | Renders as a fill bar inside the task. |
| Status and status date | See 2.7. |
| Swimlane, sub-swimlane, row | Row is the stacking slot inside a lane. |
| Duration and mode: **Cal** vs **Work** | Work skips weekends and "Sched" holidays. Cal counts every day. Most "why did my date move" questions are this. End dates are inclusive. |
| 📌 Pin | Protects the item from Propagate and Auto-Schedule. Dragging an item in Auto mode pins it automatically and shows an undo toast. |
| Hidden | Hidden items show at 30% opacity until Hide Mode is turned on, then they vanish (and are excluded from export). |
| Vertical line | Style, direction, extent. Great for "Launch Day" or "Code Freeze" cut lines. |
| URL links (up to 5) | 🌐 badge on the item; open primary / open all from the right-click menu; bulk paste with Ctrl+Shift+V. |
| Predecessors | See 2.6. |

### 2.5 Editing interactions
| Interaction | Nuance |
|---|---|
| Drag | Dashed ghost shows the snap target; a delta badge (+3d, +2w 1d) follows the cursor; the header highlights the target columns; the bottom strip shows old → new dates. Shift locks to vertical-only. Escape cancels. |
| Resize task edges | Same feedback set: tooltip delta, bottom strip, header highlight, duration change. |
| Bulk drag | Ctrl+click several items, drag them as a group across lanes. |
| Arrow-key nudge | One day; Ctrl for 7 days. Locked timeline gives a toast instead. |
| Multi-select | Ctrl+click, Alt+drag lasso, Lasso Mode toggle, Ctrl+A, Invert Selection (Data view). |
| Format Painter (🖌 toolbar, F4) | Pick a source item, tick the properties to copy, "Apply Once" or "Apply to Many". Double-tap F4 for many. |
| Right-click item menu | Edit, Duplicate, Delete, Link Dependency, URL Links, Propagate, Set Status, Toggle Hidden, Toggle Pin, Auto-Arrange, Clear Dependencies, Label Position. |
| Right-click background | + Milestone Here / + Task Here at that date. |
| Auto-Arrange | Applies to the **selected** items. Simple slider Compact ↔ Waterfall, or advanced Row Spread / Label Padding / Date Weight / Consider label width. Live preview makes Settings draggable so you can watch. |
| Lock (Tools) | Blocks all movement. Tip in the tooltip: Shift+drag to move rows without changing dates. |
| Undo / Redo | 40 levels, single split button. |
| Mode pills in the toolbar | Locked, Hidden (n), Auto, Paint, Selected (n), Crit Path. Each has an ✕ to exit. |

### 2.6 Dependencies and scheduling (the deep end)
| Feature | Nuance |
|---|---|
| Link types FS, SS, FF, SF with ± lag | Lag is in days and honors Cal/Work mode. Lag prints on the arrow. |
| Create links | Multi-select then right-click → Link Dependency, or add predecessors in the Properties panel. |
| Cycle detection | Refuses links that would create a loop, including during import. |
| Violations | Dashed red arrow when a successor sits earlier than its links allow. |
| Line style: Curved / Stepped (View → Dependencies → Lines) | Stepped is the Office-Timeline-style elbow routing added in 0.49.0. Exports match. |
| Display filter: Off / All / Within Swimlane | Display only; the engine still respects cross-lane links. Built for exec reviews cluttered by cross-lane arrows. |
| **Manual mode** (default) | You own every date. Dependencies are drawn, not enforced. Push changes downstream on demand with Propagate to Successors (Ctrl+Shift+P). |
| **Auto-Scheduled mode** | Dates are computed from predecessors, lag, and duration. Successor dates render in blue as calculated fields. Move a predecessor and successors follow. Dragging a successor pins it. |
| Mode-switch preview | Lists every item that would move, offers "Convert durations to working days", and "Pin All & Stay Manual" as an escape hatch. |
| Schedule around weekends & holidays | Two switches must both be on: the project toggle in Settings → Scheduling and the per-holiday "Sched" checkbox. Only Work-mode items are affected. |
| Critical Path (🔥) | Highlights zero-float items on screen and in exports. |
| Show Float (View) | Prints each item's slack in days; 0d = critical. |
| Pin | The universal "do not touch this date" flag. |

### 2.7 Status system
| Feature | Nuance |
|---|---|
| Seven defaults | TBD ❓, On Track 🟢, At Risk 🟡, Off Track 🔴, Complete 🔵, Not Started ⚪, and blank. |
| Custom definitions (Settings → Status) | Name, short name, emoji, color. Deleting a status in use opens an impact modal to reassign. |
| Display mode: Emoji / Short Name badge / Full text | Badge position: inline, bottom-right, top-left. |
| Color override | Optionally recolor items by status (visual only; item colors are preserved). Optional uniform color for unset items. |
| Status date | Auto-set to today when a status is assigned. Exported to CSV. |
| Where it shows | Timeline badge, Properties panel, Data view column with dropdown, filters, right-click Set Status, exports. |

### 2.8 Data view and Split view
| Feature | Nuance |
|---|---|
| Spreadsheet of every item | Columns: Name, Owner, Type, Start, End, Dur, Lane, Sub, color, Row, Dep count, %, pin, hidden, Notes. Grouped by swimlane. Inline editing everywhere. |
| Filters | Type, Lane, Sub, Status, plus text filters for name/owner/notes and date ranges. Active filters get a highlighted border and a count badge. |
| Advanced Search (⚙) | Regex, choose fields, "Make Selection" or "Add to Selection". |
| Selection | Click, Ctrl+click, Shift+click range, select all, Invert. |
| Right-click bulk edit | Column-aware: text columns get apply/prepend/append/clear; enum columns get set-to; toggles get toggle; works on a multi-selection. |
| Toolbar | + Row, Delete, Dup, ✕ Sel Deps, ✕ All Deps, Paste & Import, Export (CSV file or clipboard; all or custom columns). |
| Split view | Timeline on top, table below. Selection is shared. |

### 2.9 Import
| Feature | Nuance |
|---|---|
| Simple paste | `Name ⇥ Date` for milestones, `Name ⇥ Start ⇥ End` for tasks, into a chosen target swimlane. Also on Add → Import… |
| Advanced Import (CSV / TSV / JSON file) | Source auto-detection with confidence badge for Smartsheet, Jira, Asana, Monday.com, MS Project, Generic. Click-to-link column mapping with drag reorder; auto-detects date/number/status/color columns. |
| Prefix delimiter extraction | Splits "PROJ-001: Task Name" into swimlane + name. |
| Overload modes | Append, replace, or skip duplicates on re-import. |
| Status matching | Auto-maps imported statuses to your definitions with manual override. |
| Import options | Duration mode Cal/Work, default duration, date format Auto / US / EU / ISO, snap start dates to working days. |
| Re-import of a Timeline Studio CSV | Recognized and fully auto-mapped. |
| Auto-arrange on import | Applied when no Row column is mapped. |
| Holiday paste import (Settings → Holidays) | `Name ⇥ Date` or `Name ⇥ Start ⇥ End`. |

### 2.10 Export and presenting
| Feature | Nuance |
|---|---|
| Screenshot (Viewport) / Screenshot (Full) | Straight to clipboard, 2× DPI. Viewport = what you see; Full = the whole timeline. |
| Export SVG (Full) | Vector, text stays text. Best for large prints. |
| Export PNG (HD) | 3× pixel density. Best for slides. |
| Export CSV / JSON | CSV includes status, status date, predecessors like `Task A (FS+2d)`, and links. |
| Fit-to-content cropping | Exports crop to content; collapsed lanes excluded; hidden items follow Hide Mode. |
| Watermark | "Last Updated" stamp, 6 positions, optional owner. Shows on screen and in every export. |
| Time-to-Target labels | Weeks from each item to a reference milestone ("-12" = 12 weeks before launch). Green on/ahead, red behind. |
| **Presenter mode** (Tools → 🎯 Present) | Laser (L), pen (D, fades in 3 s), highlighter (H, fades in 5 s), pan (P), clear (C), F fullscreen, Esc exit. Draggable toolbar. Marks stay anchored to content while scrolling. |
| Fullscreen | View menu. |

### 2.11 Appearance and settings
- **Themes**: Warm, Cool, Light, Midnight. Instant switch with live preview cards.
- **Date formats**: 7 presets plus a custom pattern (`DD`, `D`, `MMM`, `MMMM`, `MM`, `M`, `YYYY`, `YY`).
- **Settings sections**: License & Upgrades, Project (name, owner, range), Appearance (theme, visibility, shading, date & text, watermark, time-to-target), Scheduling, Holidays, Status, Layout (auto-arrange), Export, Shortcuts, Links, Advanced (default folder).

### 2.12 Keyboard and power-user layer
- Three-tier shortcut manager (Ctrl+Shift+K): reserved, customizable, mouse reference. Overrides live in the browser, not the file.
- Cmd and Ctrl are treated as the same modifier, so bindings port between Mac and Windows.
- Roughly 50 bindable actions; many ship unbound so users can pick keys (toggle density, cycle scale, cycle header rows, save view, etc.).
- The Help modal regenerates the shortcut table from live bindings and marks customized ones with `*`.

---

## 3. The "nobody finds this on their own" list

These are the nuances the beta feedback and backlog say people miss. Each is a candidate for an explicit "watch this" moment in the talk and a call-out box in Confluence.

1. **Manual vs Auto-Scheduled is a mode, and Manual is the default.** Neither beta tester discovered it. In Manual, arrows are drawings. In Auto, arrows are rules.
2. **Cal vs Work duration is per item.** New tasks default to Cal. Work mode plus the schedule-around toggle plus the per-holiday Sched box is the full chain.
3. **Dragging in Auto mode pins the item.** The toast explains it and offers undo. Otherwise people later wonder why one item "refuses to schedule".
4. **The 👁 on a minimized swimlane hides, it does not delete.**
5. **Hide Mode vs hidden items.** Hidden items are 30% ghosts until Hide Mode is on. "My items are missing" usually means Hide Mode is on.
6. **Lock blocks nudge too.** The toast says so.
7. **Auto-Arrange works on the selection**, not the whole timeline. Select the lane's items first.
8. **Save vs Download depends on the browser.** Chrome/Edge save in place and remember recent files. Safari/Firefox download a copy each time.
9. **Share links are the whole project.** Anyone with the link has a copy. Office apps may truncate them.
10. **Exports capture the full timeline** regardless of scroll position; only "Screenshot (Viewport)" is what-you-see.
11. **"Within Swimlane" dependency display is cosmetic.** The scheduler still honors every link.
12. **Row Density keeps two sets of lane heights.** Resizing in Compact does not disturb Normal.
13. **End dates are inclusive.** A 1-day task starts and ends on the same date.
14. **Free tier limits** (5 lanes / 25 items) apply on the licensed site, not on GitHub Pages.
15. **Shortcuts live in the browser**, not in the `.tlproj`, so they do not travel with the file.

---

## 4. The two demo timelines

Recommendation: make the two timelines represent the two audiences. Timeline A is the exec roadmap; Timeline B is the execution plan. This also mirrors the Boardroom / Execution tier naming, which gives the talk a clean narrative spine.

### Timeline A — "Boardroom": a leadership roadmap built live
- **Start from** New → Software Development template (3 lanes, 9 items, dated this year), or a pre-built ~12-item roadmap saved as `Demo-A-Roadmap.tlproj` in case the live build stalls.
- **Purpose**: show how fast a presentable timeline appears, and the exec-facing polish features.
- **Features it carries**: templates, add lane and sub-lane, drag with ghost and delta badge, Properties panel, milestone icons and colors, statuses with emoji badges, vertical line on the release milestone, watermark, theme switch, Fit to Content, Export PNG (HD), paste rows from an Excel snippet in Data view.
- **Prep**: an Excel/Sheets snippet with 4 to 5 rows ready to paste (`Name ⇥ Start ⇥ End`). A single slide with the exported PNG dropped in, to close the loop.

### Timeline B — "Execution": `Showcase.tlproj`, Acme Product Launch
- **Already contains**: 4 swimlanes, 7 sub-swimlanes, 30 items (20 tasks, 10 milestones), 27 items with dependencies including all four link types, positive and negative lags (for example `Wireframes FS-5`, `Staging Deploy FF+7 from Code Freeze`, `Launch Day FS+5`), statuses across the spectrum, progress bars, owners, notes, vertical lines on Business Case Review / Code Freeze / Launch Day, six US holidays with Sched on, Auto-Scheduled mode already on, watermark with owner.
- **Purpose**: the dependency and scheduling story, plus view management for long timelines.
- **Features it carries**: dependency arrows and lag labels, Curved vs Stepped, Within Swimlane filter, Propagate (switch to Manual first) vs Auto-Scheduled behavior, mode-switch preview, pin and auto-pin toast, Critical Path, Show Float, holidays and working days, Row Density Compact, My Views, Time-to-Target on Launch Day, Presenter mode, Share via Link, CSV export with predecessors.
- **Prep needed**: the file's dates run Jan to Aug 2026 and today is Sep 19, 2026, so the whole plan sits in the past and the today marker lands at the far right. **Shift every date forward about 7 months** so "today" falls around Sprint 2 / Integration Testing. That makes progress bars, statuses, Time-to-Target, and the today marker all read correctly. Save it as `Demo-B-Execution.tlproj`. Pre-save two My Views: "Exec summary" (all sub-lanes minimized, Go-to-Market collapsed) and "Engineering focus" (only Design & Development expanded).

I can generate both prepared files (date-shifted Showcase with saved views, and a pre-built Timeline A) as the next step.

---

## 5. 30-minute outline

Budget: 24 minutes of content, 4 minutes of Q&A, 2 minutes of buffer. Times are cumulative.

### 0:00 – 2:00 · Hook: the problem
- The slide: a screenshot of a leadership timeline (the hero PNG works).
- Talking points: PMs keep rebuilding timelines by hand in PowerPoint; the good tool is Windows-only; MS Project is overkill; Smartsheet needs licenses.
- One line on origin: built by a PgM for PgMs, validated by PgMs on Mac who had no other option.

### 2:00 – 4:00 · What it is, in one breath
- Three files, no install, no account, no server. Runs from a folder or the hosted link.
- Your data never leaves your machine (one sentence on the privacy architecture; point to `PRIVACY.md` for the skeptics).
- Chrome or Edge recommended; say why in one sentence (Save in place, Recent Files).
- Which URL the audience should use, and the free-tier limits if relevant.

### 4:00 – 12:00 · Demo A: build a leadership roadmap in eight minutes
Click path, in order:
1. File → New → Software Development template. Rename the project (double-click title).
2. Rename a lane (double-click label), add a sub-swimlane, add a lane via Add → Swimlane.
3. Add → Milestone, then right-click background → + Task Here to show date-targeted adding.
4. Drag a task: point out ghost, delta badge, header highlight, bottom strip. Shift-drag to change rows only. Escape to cancel.
5. Click an item → Properties panel: color, icon shape, label position, owner, progress. Pin the panel open.
6. Right-click → Set Status → At Risk. Switch to Data view, show the status column, then Split view.
7. Data view → Paste: paste 4 rows from the prepared Excel snippet into a lane. Back to Timeline.
8. Vertical line on the release milestone. Settings → Appearance: watermark on, theme to Warm.
9. View → Fit. Tools → Screenshot & Export → Export PNG (HD). Drop into the waiting slide.
- Nuances to call out here: 👁 hides not deletes; hidden items ghost at 30%; Lock mode exists; Ctrl+Z is 40 deep.

### 12:00 – 21:00 · Demo B: run an execution plan
Open `Demo-B-Execution.tlproj` (date-shifted Showcase). Click path:
1. Orientation: 4 lanes, sub-lanes, today marker mid-plan, statuses, progress, holidays shaded with names.
2. Dependencies: hover a lag label; View → Dependencies → Lines → Stepped; then Show → Within Swimlane and explain it is display only.
3. Scheduling modes: the toolbar pill shows Auto. Drag `Sprint 1` right: successors follow. Drag a successor: the auto-pin toast appears, click Undo. Explain pin.
4. Switch to Manual (Tools → toggle), drag `Sprint 1` again: nothing follows. Right-click → Propagate to Successors. Switch back to Auto and show the preview dialog and the Pin All escape hatch.
5. Working days: open Properties on a Work-mode task, show Cal/Work; Settings → Holidays, point at the Sched checkbox and the project toggle.
6. Tools → Critical Path (🔥 pill). View → Show Float. Read one 0d item and one slack item.
7. Long-timeline hygiene: View → Row Density → Compact. Collapse All, then Return to previous view. My Views → apply "Exec summary", then "Engineering focus".
8. Time-to-Target on Launch Day (pre-enabled): read a "-12" label.
9. Tools → Present: laser on a milestone, highlighter a critical chain, Esc.
10. File → Share via Link: copy, paste into a browser tab, show the "local copy" banner. Data → Export CSV, open, point at the Predecessors column.
- Nuances to call out here: Manual is the default; Cal vs Work chain; exports capture the full timeline; Within Swimlane is cosmetic.

### 21:00 – 24:00 · Power-user layer and import (lightning round, slides plus one click each)
- Format Painter (F4) on Timeline B: copy one task's color and label position to three others.
- Lasso (Alt+drag) then right-click → Auto-Arrange with the Compact ↔ Waterfall slider.
- Import: Add → Import… → Advanced, drop a Jira or Smartsheet CSV from `tests/import-samples`, show source detection and the column mapping screen. Cancel.
- Ctrl+Shift+K: the shortcut manager. Say that every tool is bindable and bindings are per browser.
- Themes: four, one click.

### 24:00 – 26:00 · Where it is going and how to give feedback
- Onboarding and discoverability are the top open items (F48, F13, F59); this talk and the Confluence page are the interim.
- Import summary card, MS Project XML parser, copy-between-timelines, per-lane Time-to-Target are next in line.
- Deliberately not doing: multi-user editing. One PgM owns the file. Explain why in a sentence.
- File → Contact Support for bugs and requests; attach the `.tlproj`.

### 26:00 – 30:00 · Q&A
Likely questions and one-line answers:
- "Can two of us edit it?" No; share a link or the file, one owner at a time. Version-control the JSON if you want history.
- "Does it work offline?" Yes; fonts fall back to system fonts.
- "Where is my data?" On your disk and in your browser's local storage; nowhere else.
- "Can I import from Jira/Smartsheet/Asana/Monday?" Yes via CSV export with auto-detected presets.
- "Can I get it into PowerPoint?" Export PNG (HD) or SVG and paste.
- "Why did my task land on a Monday?" Work mode plus schedule-around snaps off weekends and holidays.

---

## 6. Rehearsal checklist and fallback plan

Before the talk
- Use Chrome or Edge, on the GitHub Pages build or a licensed build. Confirm Timeline B opens without a limit toast.
- Clear Recent Files of personal timelines, or open a fresh browser profile.
- Set display scaling so item labels are legible at the projector resolution; consider Row Density Normal and zoom 120%+.
- Pre-open tabs: the app, a blank tab for the share link, the slide with the placeholder for the exported PNG.
- Practice the Demo B click path twice; the Manual/Auto switching is the most error-prone moment.
- Keep `Demo-A-Roadmap.tlproj` ready in case the live build runs long; jump to step 5.

Fallbacks
- If the live demo dies, the five README screenshots (hero, data view, dependencies, auto-schedule, themes) cover Demo A and half of Demo B.
- If the projector is dim, switch to Light theme; Midnight is the worst on projectors.
- If Presenter mode misbehaves in fullscreen, run it windowed; the Esc bug was fixed in 0.44.18 but fullscreen in Chrome still varies by OS.

---

## 7. Confluence page skeleton and screenshot shot list

Suggested page structure (each H2 becomes a Confluence section; the "nuance" boxes become Info/Warning panels):

1. What Timeline Studio is and who it is for (2 paragraphs, hero screenshot)
2. Getting started: URL, browser choice, New / Open / Save, auto-save, the file indicator
3. Building a timeline: lanes, sub-lanes, items, drag, Properties panel
4. Making it presentable: statuses, colors, labels, vertical lines, watermark, themes, Fit, export to PNG/SVG
5. Views for long timelines: collapse states, Row Density, My Views
6. Dependencies and scheduling: link types, Manual vs Auto, Propagate, pins, working days and holidays, Critical Path, float
7. Data view and import: table editing, filters, paste from Excel, Advanced Import presets
8. Sharing and presenting: share link (and its Office caveat), Presenter mode, screenshots
9. Keyboard shortcuts (paste the Help modal table)
10. Troubleshooting (lift the Help modal's Notes section: Cal vs Work, schedule-around, lock, hide mode)
11. Privacy and where your data lives (summarize `PRIVACY.md`)
12. Feedback and roadmap (Contact Support, link to `BACKLOG.md`)

Screenshot shot list (numbered so they can be captured in one sitting on Timeline B unless noted)
1. Full app, Timeline view, Timeline B at Fit (hero)
2. Toolbar close-up with mode pills visible (Auto, Selected)
3. File menu open with Open & Recent expanded
4. File indicator: saved (green) and unsaved (amber) states, two crops
5. New Project modal with the template dropdown open (Timeline A)
6. Properties panel on a task showing Cal/Work, Pin, status, predecessors
7. Drag in progress: ghost outline, delta badge, header highlight, bottom strip
8. Right-click item menu
9. Swimlane edit modal with sub-swimlanes
10. Swimlane collapse states: expanded, minimized with 👁, hidden tab (three crops)
11. View menu fully open (Scale, Density, Header, Dependencies, Swimlanes, My Views flyout)
12. My Views flyout with two saved views
13. Row Density Normal vs Compact, same viewport (two crops)
14. Dependencies: Curved vs Stepped (two crops), lag label visible
15. Violated dependency (dashed red) after dragging a successor early in Manual mode
16. Switch to Auto-Scheduled preview dialog
17. Auto-pin toast with Undo
18. Critical Path on, with Show Float labels
19. Settings → Scheduling and Settings → Holidays (Sched checkbox visible)
20. Settings → Status with display mode and badge position controls
21. Status badges in all three display modes (three crops)
22. Data view with filters active and the count badge
23. Data view right-click bulk edit menu
24. Paste & Import modal: Simple Paste tab
25. Advanced Import with a Jira sample loaded: source badge and column mapping
26. Tools menu with Screenshot & Export expanded
27. Exported PNG (HD) placed in a slide
28. Watermark and Time-to-Target labels close-up
29. Presenter mode toolbar with a highlight stroke on screen
30. Share via Link modal
31. Format Painter popover
32. Auto-Arrange live preview with the Compact ↔ Waterfall slider
33. Shortcut manager (Ctrl+Shift+K)
34. Four themes, same viewport (four crops or the existing themes.png)
35. Help modal
36. Contact Support form

---

## 8. Open questions to settle before the talk

1. Which build will the audience use: GitHub Pages (unlimited, no license UI) or the licensed site (5 lanes / 25 items free)? This changes the "what it costs" slide and whether Timeline B opens for them.
2. Are the attendees mostly Mac or Windows? It changes how much time Save vs Download deserves.
3. Should the talk include import from the team's actual tool (Jira? Smartsheet?), using a real anonymized export instead of the test samples?
4. Do you want Demo A fully live, or half pre-built to protect the clock?
5. Will the Confluence page be for the same audience as the talk, or for self-serve onboarding of people who never saw it? That decides how much of section 3 (nuances) becomes warning panels.
