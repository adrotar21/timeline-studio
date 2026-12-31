/* A browser that visited just before a release and keeps files for hours, like Cloudflare tells it to */
import http from 'http'; import fs from 'fs'; import path from 'path'; import * as H from '../../live/e2e/h.mjs';
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css'},NEW=new URL('../../../',import.meta.url).pathname,OLD='/tmp/v511/';const NOW=/_version:'([\d.]+)'/.exec(fs.readFileSync(NEW+'app.js','utf8'))[1];let R=OLD;
const s=http.createServer((q,p)=>{const u=q.url.split('?')[0],f=path.join(R,u==='/'?'index.html':u);if(!fs.existsSync(f)){p.writeHead(404);return p.end()}const x=path.extname(f);p.writeHead(200,{'content-type':T[x]||'application/octet-stream','cache-control':x==='.html'?'max-age=0, must-revalidate':'public, max-age=14400'});p.end(fs.readFileSync(f))}).listen(8300+77);
const b=await H.browser();let bad=0;const ok=(c,l)=>{if(!c)bad++;console.log(c?'✓':'✗',l)};const x=await b.newContext({viewport:{width:1300,height:700}});await x.route(/fonts\./,r=>r.abort());
const p=await x.newPage();const U='http://localhost:8377/';const live=()=>p.evaluate(async()=>{await LiveLoader.load();return[...document.scripts].map(s=>s.src).filter(s=>/live|ai-/.test(s)).length});
await p.goto(U);ok(await p.evaluate(()=>App._version)==='0.51.1','visited 0.51.1');await live();
R=NEW;await p.goto('about:blank');await p.goto(U);ok(await p.evaluate(()=>App._version)===NOW,'next visit gets '+NOW+': '+await p.evaluate(()=>App._version));ok(await p.locator('.view-btn svg:visible').count()===0,'with its own styles');
ok(await live().then(n=>n>=5,e=>console.log(e.message)),'and its own live and AI files');console.log(bad?bad+' failed':'all passed');await b.close();s.close();process.exit(bad);
