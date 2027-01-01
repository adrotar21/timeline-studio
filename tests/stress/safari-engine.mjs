// Safari's engine (WebKitGTK) through its own driver
import {spawn} from 'child_process';import fs from 'fs';import {serve} from './serve.mjs';
const X=spawn('Xvfb',[':77','-screen','0','1440x900x24'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,800));
const env={...process.env,DISPLAY:':77',WEBKIT_DISABLE_COMPOSITING_MODE:'1',WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS:'1',LIBGL_ALWAYS_SOFTWARE:'1',NO_AT_BRIDGE:'1',http_proxy:'',https_proxy:'',HTTP_PROXY:'',HTTPS_PROXY:''};
const D=spawn('WebKitWebDriver',['--port=4477'],{env,stdio:'ignore'});await new Promise(r=>setTimeout(r,1200));
const s=await serve(process.argv[3]||new URL('../../',import.meta.url).pathname,8120);const W=async(m,u,b)=>{const r=await fetch('http://127.0.0.1:4477'+u,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined});const j=await r.json();if(j.value&&j.value.error)throw Error(j.value.error+': '+String(j.value.message).slice(0,300));return j.value};
let id;const end=async()=>{try{await W('DELETE','/session/'+id)}catch(e){}D.kill();X.kill();s.close()};
try{const v=await W('POST','/session',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary:'/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser',args:['--automation']}}}});id=v.sessionId;console.log(v.capabilities.browserName,v.capabilities.browserVersion);
const S='/session/'+id;await W('POST',S+'/timeouts',{script:170000});await W('POST',S+'/window/rect',{width:1400,height:900});
const go=u=>W('POST',S+'/url',{url:u}),js=(f,...a)=>W('POST',S+'/execute/async',{script:'const cb=arguments[arguments.length-1],a=[...arguments].slice(0,-1);Promise.resolve().then(()=>('+f+')(...a)).then(v=>cb({v}),e=>cb({e:String(e)+" "+String(e.stack).slice(0,300)}))',args:a}).then(r=>{if(r.e)throw Error(r.e);return r.v}),shot=async f=>fs.writeFileSync(f,Buffer.from(await W('GET',S+'/screenshot'),'base64'));
await (await import(process.argv[2])).default({go,js,shot,W,S,fs});
}catch(e){console.log('stopped:',e.message)}finally{await end()}
