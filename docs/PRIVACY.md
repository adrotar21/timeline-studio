# Your Data Stays on Your Device

**Timeline Studio** is designed so that your project files never leave your computer. This isn't a policy decision — it's how the app is built.

There is one exception, and only if you choose it: **File > Edit together** on [app.timelinestudio.io](https://app.timelinestudio.io) puts an encrypted copy of that one timeline on a server, so that a team can work on it together. The server can't read it. See [Editing together](#editing-together-live-timelines). If you then give that timeline's link to an AI, the AI and its company can read it: see [Working with an AI](#working-with-an-ai). The GitHub Pages copy (`adrotar21.github.io`) and downloaded copies don't have this option at all: there, no server ever receives a timeline in any form.

Everywhere else, no server receives your projects, and there is no mechanism for your project data to be collected, even accidentally. The hosted app does send one anonymous random ID and its version number once a day so we can count how many people use it — see [Anonymous usage count](#anonymous-usage-count) below.

**App links:** [https://app.timelinestudio.io](https://app.timelinestudio.io) (hosted on Cloudflare Pages, with Edit together) and [https://adrotar21.github.io/timeline-studio/](https://adrotar21.github.io/timeline-studio/) (hosted on GitHub Pages, without it)

![Privacy Architecture](screenshots/privacy-architecture.png)

---

## How It Works

### 1. You open the link

When you visit the app URL, your browser downloads three files, `index.html`, `app.js`, and `styles.css`, from a static hosting service: **GitHub Pages** (run by GitHub/Microsoft) or **Cloudflare Pages**, depending on the link. That's it. These only serve files — the app has no code there that accepts uploads or stores anything you send. (Edit together downloads four more files from the same place, when you choose it.)

### 2. The app runs in your browser

Once those three files download, the app is running entirely on your machine. Think of it like downloading a calculator — after that point, the server has no involvement. Everything you see and do happens inside your browser.

### 3. You open a project file

When you click **File > Open** and select a `.tlproj` file, your browser reads it directly from your hard drive using its built-in [File API](https://developer.mozilla.org/en-US/docs/Web/API/File_API). The file goes from your disk into browser memory — no upload, no network request, nothing leaves your machine. You can verify this yourself by watching the Network tab in Developer Tools (F12) while you work.

### 4. Auto-save stays local too

Timeline Studio saves your work automatically to your browser's **Local Storage** — a private storage area on your device that browsers provide to websites. If you close the tab or your browser crashes, your work is waiting for you when you come back. Each tab has its own backup, kept in your browser's own database (IndexedDB), so several open timelines don't get in each other's way. The backup of a closed tab is removed after 30 days.

Local Storage is managed entirely by your browser. Your project data in it never gets sent to any server (the only Local Storage value ever sent is the random usage ID described below), other websites can't access it, and you can clear it anytime through your browser settings. When you use **File > Save**, the app writes a `.tlproj` file to whatever location you choose on disk.

---

## Why Your Data Can't Leak

This isn't about trust — unless you choose Edit together, the architecture makes collecting your project data structurally impossible:

| | |
|---|---|
| **No backend for your projects** | The app itself is static files. Unless you choose [Edit together](#editing-together-live-timelines), the only server-side code involved is the tiny usage counter below, which accepts nothing but a random ID. |
| **No project database** | Unless you choose Edit together, there is nowhere to store your project data, even if it were somehow sent. The usage counter's database holds only random IDs and dates. |
| **No project uploads** | Unless you choose Edit together, the app never sends your file contents over the network. The only outgoing requests are Google Fonts (for the typeface), the check of a license key if you entered one (only the key is sent) and the anonymous daily usage count described below — none contain project data. |
| **Browser sandboxing** | Your browser only allows the app to read files you explicitly select. The File API is read-only and user-initiated. |
| **Local Storage is local** | Auto-saved session data lives on your device, scoped to your browser. No server can access it. |
| **No tracking of you** | No cookies, no third-party analytics scripts, no names, no IP addresses stored. Just one random ID per browser, per day, with the app version and which copy you used, for a user count. |

---

## License keys

If you buy a license, our license service stores your email address, the key, and the status and dates of your subscription. Stripe (through its company Link) sells the subscription and takes the payment; we never receive card details. Resend delivers the email with your key. When you enter a key, the app sends the key, and nothing else, to `license.timelinestudio.io` when you enter it and then about every three days. Without a key, nothing is sent there. Source: `worker-license/`.

## Editing together (live timelines)

Everything above is about working on your own, which is how the app always starts. **File > Edit together** is different, and only happens if you choose it. It is offered on **app.timelinestudio.io** only. The GitHub Pages copy and downloaded copies don't show it, don't load its files and can't open a live link:

- **What leaves your computer:** an encrypted copy of that one timeline, and while it is open, encrypted changes, names and cursor positions. Your own version and your file stay where they are.
- **Who can read it:** anyone you give the link to. The key is in the last part of the link, which browsers never send to a server, so the server that passes messages along cannot read them. Treat a link like the file itself: whoever has the edit link can open **and change** the timeline, and whoever has the view-only link can open it and see changes as they happen. The person who made it can replace the links if one reaches the wrong person.
- **What the server keeps:** the encrypted timeline, a few earlier encrypted versions, scrambled check values for the links, and the times it was changed. A list of recent changes (who changed what, by the names people chose) is part of the encrypted data; only people who can edit can open it. It does not store IP addresses; to stop bulk misuse it keeps a scrambled form of the address that started a timeline until the end of that day.
- **For how long:** until the person who started it chooses **End sharing**, or a year after anyone last opened it (90 days if it was only ever open on the day it was made). The date is shown under **Share**, and the File menu warns in the last month.
- **On your computer:** the name you chose, the links you made or opened (they are listed in the File menu, where you can remove them) and any changes not yet sent are kept in the browser.
- **Where:** a small Cloudflare Worker ([source](../worker-live/live-worker.js)), separate from the usage counter. Like any web server, it sees your IP address for the moment of a connection; it uses it to limit misuse and doesn't store it.

**File > Send a copy** still puts the whole timeline inside the link itself and involves no server.

---

## Working with an AI

**✨ AI** in the top bar is also something you choose, and only works on a live timeline. Nothing goes to an AI unless you paste the link of that timeline into its chat.

- **Who can read it then:** the AI, and the company that runs it (Anthropic, OpenAI or xAI, for example). They get the whole timeline, not just one lane. What they keep is up to their own privacy policy and your settings there.
- **The Timeline Studio connector** fetches the timeline for the AI. The key is in the link you gave the AI, so the connector can read the timeline while it answers, usually for less than a second. It keeps no copy, no link and no log. This is the one place where a Timeline Studio server sees a timeline it can read.
- **What an AI can do:** read, and leave suggestions. A suggestion changes nothing until someone who can edit accepts it.
- **If you let it change things by itself:** a switch in the ✨ AI panel, off for every timeline until someone with the edit link turns it on there, lets an AI set a status, progress or owner and add a note or a link without waiting. It then applies to every AI that has the edit link. Each change is listed under the AI's name and can be undone. Dates, names, lanes, new items and removals still wait for a person.
- **Treat the chat like the link:** the edit link in it allows editing.
- **How to stop:** choose **Share > Replace links**. The link in the AI's chat no longer opens the timeline, and the switch goes back to off. What the AI has already read stays with the company that runs it.
- **At work:** check that you may give the timeline to that AI before you paste the link.

The connector ([source](../worker-ai/release.js)) runs on Cloudflare at `ai.timelinestudio.io`. Like any web server it sees the address of whoever calls it, which here is the AI company's. It uses it to limit misuse and doesn't store it.

---

## Anonymous usage count

To know whether people are actually using Timeline Studio, and which copy and version they use, the **hosted** app (app.timelinestudio.io and the GitHub Pages link) sends a tiny request once per day per browser, the first time you actually click, tap, scroll or type in the app (simply opening the page sends nothing):

- **What is sent:** a random 32-character ID that your browser makes up the first time and keeps in Local Storage (`tls3_anonId`). It is not derived from you, your device or your files. The request body is only that ID and the app's version number (for example `0.51.0`) — no project data, no file names, no cookies, no referrer. Like any web request, your IP address and browser type reach Cloudflare's network, but the counter does not store them.
- **What is stored:** that ID, the date, the hour of that first use (Detroit time), the version number, and which copy of the app sent it (`app.timelinestudio.io` or `adrotar21.github.io`; test previews are not counted), worked out from the site address your browser includes with every such request. That's it — no IP address, no browser details, no location, no page path. (Your IP is used for a moment to rate-limit abuse, then discarded.) It lets us count daily and weekly active users per copy and version, and see what time of day people use it, and nothing more.
- **Where:** a small Cloudflare Worker with a Cloudflare D1 database ([source](../worker/usage-worker.js)). Browsers can only send to it from the app's own sites, and it accepts nothing but a well-formed ID and version number.
- **Published totals:** the counter also offers a public summary of the totals (how many people per day, per copy, per version and per hour), which never includes any ID.
- **When it never runs:** downloaded copies opened from disk, and any browser with **Do Not Track** or **Global Privacy Control** turned on. On networks that block it, the request simply fails and the app works exactly the same.
- **To reset or stop it:** turn on Do Not Track / Global Privacy Control in your browser, or delete just `tls3_anonId` in DevTools → Application → Local Storage (a new random ID is made next time). Don't clear all of the site's Local Storage unless you mean to, since that also removes your auto-saved work.

---

## Verify It Yourself

1. Open the app in Chrome or Edge
2. Press **F12** to open Developer Tools
3. Go to the **Network** tab
4. Open a `.tlproj` file and make some edits
5. Watch the network activity — you'll see none of your project data sent out (on the hosted app you may see one small request to `timeline-studio-usage…workers.dev` carrying only a random ID — see below)

To inspect auto-saved data: **F12 > Application tab > Local Storage** > `https://adrotar21.github.io`. Your session data is right there on your machine.

The full source code is also public in the [GitHub repository](https://github.com/adrotar21/timeline-studio).

---

## A Simple Analogy

Think of a PDF reader. When you open a PDF, the reader displays it on your screen — the file doesn't get sent to Adobe. If the reader has crash recovery, it saves a temp copy to your hard drive, but that stays local too.

Timeline Studio works the same way. Instead of installing software, your browser becomes the app the moment you visit the link. Your `.tlproj` files are like those PDFs — opened locally, rendered locally, saved locally, and never uploaded. Edit together is the one thing that works differently, and it always asks first.

---

## References

**GitHub Pages (static hosting only)**
- [What is GitHub Pages?](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) — GitHub Docs
  > "GitHub Pages is a static site hosting service that takes HTML, CSS, and JavaScript files straight from a repository on GitHub, optionally runs the files through a build process, and publishes a website."
- [Creating a GitHub Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) — GitHub Docs
  > "GitHub Pages does not support server-side languages such as PHP, Ruby, or Python."

**Browser File API (local file reading)**
- [File API](https://developer.mozilla.org/en-US/docs/Web/API/File_API) — MDN Web Docs
  > "The File API enables web applications to access files and their contents."

**Local Storage (device-only persistence)**
- [Web Storage API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API) — MDN Web Docs
- [Window: localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) — MDN Web Docs
  > "localStorage is similar to sessionStorage, except that while localStorage data has no expiration time, sessionStorage data gets cleared when the page session ends — that is, when the page is closed."
