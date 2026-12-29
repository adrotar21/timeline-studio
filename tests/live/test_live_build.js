/* Every file of live editing carries the same build label as the app, so that a page left open during an update
   notices it instead of mixing old and new parts. Run: node tests/live/test_live_build.js */
const fs = require('fs'), path = require('path');
const at = (f) => fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8');
const app = at('app.js'), want = (/BUILD:'([^']+)'/.exec(app) || [])[1];
const files = (/FILES:\[([^\]]+)\]/.exec(app) || [])[1].match(/[\w./-]+\.js/g).filter((f) => !/yjs/.test(f));
let bad = want ? 0 : 1;
for (const f of files) { const has = (/BUILD[:=]\s*'([^']+)'/.exec(at(f)) || [])[1], ok = has === want; if (!ok) bad++; console.log((ok ? '✓ ' : '✗ ') + f + ' ' + has); }
/* index.html asks for the app's own files by this label too, so that browsers don't keep yesterday's */
for (const f of ['styles.css', 'app.js']) { const ok = at('index.html').includes('"' + f + '?v=' + want + '"'); if (!ok) bad++; console.log((ok ? '✓ ' : '✗ ') + 'index.html asks for ' + f + '?v=' + want); }
console.log(bad ? 'FAILED: the labels differ from app.js (' + want + ')' : 'all ' + files.length + ' files match app.js');
process.exit(bad ? 1 : 0);
