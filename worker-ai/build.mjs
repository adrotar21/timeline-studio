/* node worker-ai/build.mjs              the trial: ../_worker.js, which Cloudflare Pages runs beside the trial copy of the app
   node worker-ai/build.mjs release FILE  the connector as a Worker of its own (release.js), written to FILE
   First: npm install --no-save esbuild yjs@13.6.33 zod @modelcontextprotocol/server */
import { build } from 'esbuild';
import { fileURLToPath } from 'url';
const [mode, out] = process.argv.slice(2), release = mode === 'release';
if (release && !out) throw new Error('Say where to write it: node worker-ai/build.mjs release FILE');
const at = (f) => fileURLToPath(new URL(f, import.meta.url));
await build({
  entryPoints: [at(release ? 'release.js' : 'ai-worker.js')], outfile: release ? out : at('../_worker.js'), external: ['cloudflare:*'], bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'eof',
  conditions: ['workerd', 'worker', 'import'], nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean),
  banner: { js: '/* Built from worker-ai/ by worker-ai/build.mjs. Do not edit. Contains Yjs, zod and the MCP server library (MIT, see their projects). */' },
});
