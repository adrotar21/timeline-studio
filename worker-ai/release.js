/**
 * Timeline Studio — AI connector, as a Worker of its own (ai.timelinestudio.io).
 *
 * The tools are the same as in the trial (ai-worker.js). Different here:
 *   - It opens timelines through the relay's private door (binding LIVE, entry "Connector" in ../worker-live).
 *   - Each timeline is read in a small object of its own (Reader). It gets 30 s of computing time instead of 10 ms,
 *     so large timelines are safe, and its calls are counted exactly. It stores nothing.
 *   - PAUSED = 1 (Settings > Variables) switches it off. The app and live editing go on as usual.
 */
import { DurableObject } from 'cloudflare:workers';
import { mcp, run } from './ai-worker.js';

export class Reader extends DurableObject {
  run(what, a) { return run({ LIVE: this.env.LIVE, APP_ORIGIN: this.env.APP_ORIGIN }, what, a); }
}

const HOME = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Timeline Studio for AI tools</title>
<style>body{font:16px/1.55 system-ui,sans-serif;max-width:640px;margin:48px auto;padding:0 20px;color:#1a2332}code{background:#f1f3f6;padding:3px 7px;border-radius:5px}</style>
<h1>Timeline Studio for AI tools</h1><p>Add this address to Claude, Codex, ChatGPT or Grok: <code>https://ai.timelinestudio.io/mcp</code></p>
<p>The AI can then read a live timeline you give it the link of, and suggest changes to it. Nothing changes until you accept it in <a href="https://app.timelinestudio.io">Timeline Studio</a>, unless you switch on there that an AI can make small changes to that timeline by itself.</p>
<p>It reads the timeline while it answers and keeps no copy. The company that runs your AI tool can read it too. <a href="https://timelinestudio.io/privacy">Privacy policy</a></p></html>`;

export default {
  async fetch(request, env) {
    const at = new URL(request.url).pathname;
    if (at === '/mcp') return mcp(request, env);
    if (request.method !== 'GET') return new Response(null, { status: 404 });
    if (at === '/') return new Response(HOME, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" } });
    return new Response(null, { status: 404 });
  },
};
