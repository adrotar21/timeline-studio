/* Bundles the connector into ../_worker.js, which Cloudflare Pages runs beside the trial copy of the app.
   npm install --no-save esbuild yjs@13.6.33 zod @modelcontextprotocol/server, then: node worker-ai/build.mjs */
import { build } from 'esbuild';
import { fileURLToPath } from 'url';
const at = (f) => fileURLToPath(new URL(f, import.meta.url));
await build({
  entryPoints: [at('ai-worker.js')], outfile: at('../_worker.js'), bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'eof',
  conditions: ['workerd', 'worker', 'import'], nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean),
  banner: { js: '/* Built from worker-ai/ by worker-ai/build.mjs. Do not edit. Contains Yjs, zod and the MCP server library (MIT, see their projects). */' },
});
