import {Miniflare} from 'miniflare'; import fs from 'fs'; import http from 'http'; import path from 'path'; import {fileURLToPath} from 'url';
export const R=fileURLToPath(new URL('../../../',import.meta.url));
/* a copy of the version to compare with: git archive v0.49.2 | tar x -C <folder> */
export const OLD=process.env.TLS_OLD||'';
export async function relay(opts={}){
  let code=fs.readFileSync(R+'worker-live/live-worker.js','utf8');
  for(const [k,v] of Object.entries(opts.limits||{})) {const re=new RegExp(k+': [\\d_]+');if(!re.test(code))throw k;code=code.replace(re,k+': '+v)}
  if(opts.patch)code=opts.patch(code);
  const mf=new Miniflare({modules:true,script:code,scriptPath:'live.mjs',host:'127.0.0.1',port:opts.port||8788,compatibilityDate:'2026-06-01',
    durableObjects:{ROOMS:{className:'LiveRoom',useSQLite:true}},bindings:{ALLOW_LOCAL:'1',...(opts.bindings||{})},...(opts.persist?{durableObjectsPersist:opts.persist}:{})});
  await mf.ready; return mf;
}
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
export function site(port=8123,root=R){return new Promise(r=>{const s=http.createServer((q,p)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(root,u==='/'?'index.html':u);if(!f.startsWith(root)||!fs.existsSync(f)){p.writeHead(404);return p.end()}p.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(p)});s.listen(port,'127.0.0.1',()=>r(s))})}
