import {relay,site} from './relay.mjs'; import * as H from './h.mjs';
export async function run(name,port,tests,opts={}){
  const mf=opts.noRelay?null:await relay({port:port+665,...opts}),s=await site(port),b=await H.browser();let ok=0,bad=0;const only=process.argv[2];
  const X={b,mf,url:`http://localhost:${port}/`,relayUrl:`http://localhost:${port+665}`,assert(c,m){if(c){ok++}else{bad++;console.log('   ✗ '+m)}},...opts.ctx};
  for(const [n,f] of Object.entries(tests)){if(only&&!n.includes(only))continue;const before=bad;const ctxs=b.contexts().length;try{await f(X)}catch(e){bad++;console.log('   ✗ threw: '+String(e.stack||e).split('\n').slice(0,4).join('\n     '))}
    console.log((bad===before?'✓ ':'✗ ')+name+': '+n);
    for(const c of b.contexts()){for(const p of c.pages())for(const e of p.errs||[])if(!/ERR_FAILED|ERR_INTERNET|ERR_CONNECTION|WebSocket connection|404|403|429|503|507|423|413|400/.test(e)){bad++;console.log('   ✗ page error',e)}await c.close()}}
  console.log(`${name}: ${ok} checks passed, ${bad} failed`);await b.close();if(X.mf)await X.mf.dispose();s.close();process.exit(bad?1:0);
}
