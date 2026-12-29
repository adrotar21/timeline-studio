/* The release set-up: the relay with its door for the connector, and the connector as a Worker of its own */
import {Miniflare} from 'miniflare'; import fs from 'fs'; import http from 'http'; import path from 'path'; import {fileURLToPath} from 'url';
const R=fileURLToPath(new URL('../../../',import.meta.url)),P=+(process.argv[2]||8500),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'};
const relayCode=fs.readFileSync(R+'worker-live/live-worker.js','utf8');
export async function start(o={}){
  const common={modules:true,compatibilityDate:'2026-06-01'};
  const mf=new Miniflare({host:'127.0.0.1',port:P+900,workers:[
    {name:'ai',...common,compatibilityFlags:['nodejs_compat'],script:fs.readFileSync('dist/ai-release.mjs','utf8'),scriptPath:'ai.mjs',serviceBindings:{LIVE:{name:'live',entrypoint:'Connector'}},durableObjects:{READER:{className:'Reader',useSQLite:true}},bindings:{APP_ORIGIN:'https://app.timelinestudio.io',...(o.ai||{})}},
    {name:'live',...common,script:o.relay?o.relay(relayCode):relayCode,scriptPath:'live.mjs',durableObjects:{ROOMS:{className:'LiveRoom',useSQLite:true}},bindings:{ALLOW_LOCAL:'1',...(o.live||{})},ratelimits:{AI_LIMITER:{namespace_id:'7303',simple:{limit:o.most||600,period:60}},JOIN_LIMITER:{namespace_id:'7302',simple:{limit:120,period:60}},CREATE_LIMITER:{namespace_id:'7301',simple:{limit:10,period:60}}},unsafeDirectSockets:[{host:'127.0.0.1',port:P+665}]}]});
  await mf.ready;
  const s=http.createServer((q,p)=>{const u=decodeURIComponent(q.url.split('?')[0]),f=path.join(R,u==='/'?'index.html':u);if(!f.startsWith(R)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){p.writeHead(404);return p.end()}p.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(p)});
  await new Promise(r=>s.listen(P,'127.0.0.1',r));
  return{mf,app:`http://localhost:${P}/`,ai:`http://127.0.0.1:${P+900}`,relay:`http://127.0.0.1:${P+665}`,stop:async()=>{s.close();await mf.dispose()}};
}
