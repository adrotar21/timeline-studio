/* Where "Work with an AI" is offered, which connector it points to, and that taking it out leaves live editing alone */
const fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../../app.js'),'utf8'),i=src.indexOf('const LiveLoader={'),j=src.indexOf('\n};\n',i);
const make=()=>new Function(src.slice(i,j+3)+';return LiveLoader')();
let bad=0;const is=(a,b,l)=>{const k=JSON.stringify(a)===JSON.stringify(b);if(!k)bad++;console.log((k?'✓ ':'✗ ')+l+(k?'':': '+JSON.stringify(a)))};
const at=u=>new URL(u),L=make(),app=at('https://app.timelinestudio.io/'),pre=at('https://feature-ai-connector.timeline-studio-c9l.pages.dev/'),gm=at('https://adrotar21.github.io/timeline-studio/'),local=at('http://localhost:8300/'),file=at('file:///C:/x/index.html');
for(const[u,on]of[[app,true],[pre,true],[local,true],[gm,true],[file,false],[at('https://example.com/'),false],[at('http://app.timelinestudio.io/'),false]])is(L.aiOn(u),on,(on?'offered at ':'not offered at ')+u.href);
is(L.aiAddress(app),'https://ai.timelinestudio.io/mcp','the public app points to the connector\'s own address');
is(L.aiAddress(pre),'https://feature-ai-connector.timeline-studio-c9l.pages.dev/mcp','a preview copy points to its own');
is(L.aiAddress(local),'http://localhost:9200/mcp','a local copy points to the local one');
L.AI_HOSTS=['app.timelinestudio.io'];is([L.aiOn(gm),L.available(gm),L.aiOn(app)],[false,true,true],'taken out of the GitHub Pages copy only: live editing stays there');
L.HOSTS_LIVE=['app.timelinestudio.io'];is([L.aiOn(gm),L.available(gm),L.aiOn(app)],[false,false,true],'and live editing taken out there too');
L.AI_HOSTS=[];is([L.aiOn(app),L.available(app),L.aiOn(pre)],[false,true,true],'taken out of the public app: live editing stays');
/* The trial's own server files must never reach the public app */
const root=path.join(__dirname,'../..'),v=(/_version:'([\d.]+)'/.exec(src)||[])[1],trial=fs.existsSync(path.join(root,'_worker.js'));
if(trial){const w=fs.readFileSync(path.join(root,'_worker.js'),'utf8');is(/timeline-studio-c9l\\\.pages\\\.dev\|localhost/.test(w),true,'_worker.js only acts on preview copies (v'+v+')')}
console.log(bad?bad+' failed':'All passed');process.exit(bad?1:0);
