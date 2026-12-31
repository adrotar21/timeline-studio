// Break one app function at a time (it returns at once) and see whether any test file notices.
const {execFile}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os');
const SRC=path.join(__dirname,'../..'),N=+process.argv[2]||160,W=+process.argv[3]||6;
const good=fs.readFileSync(path.join(__dirname,'../../app.js'),'utf8');
const tests=['core/test_date_rules','regression/test_safe_loading','regression/test_link_icons','features/test_usage_ping','live/test_ai_switch','live/test_live_core','features/test_licensing','features/test_multi_drag','features/test_auto_fit_heights','features/test_dep_routing','features/test_row_density','features/test_zoom_fit_selection','live/test_live_build'].map(t=>'tests/'+t+'.js');
const re=/^  (async )?([A-Za-z_$][\w$]*)\(([^()]*|[^()]*\([^()]*\)[^()]*)\)\{/gm;let m,L=[];while(m=re.exec(good)){if(!['if','for','while','switch','constructor'].includes(m[2]))L.push({name:m[2],at:m.index+m[0].length,line:good.slice(0,m.index).split('\n').length})}
let s=20261231;const rnd=()=>(s=(s*1103515245+12345)%2147483648)/2147483648;
const all=L.length;const pick=[];const c=[...L];while(pick.length<N&&c.length)pick.push(c.splice(Math.floor(rnd()*c.length),1)[0]);
const must=['runSchedule','_net','calculateFloat','_slack','_countWorkingDays','_fmtPreds','parsePredString','doAdvancedImport','handleImportFile','migrate','undo','redo','saveProject','exportCSV','exportMSProject','render','getCriticalPath','_follow','_respectLinks','_applyNet','_doExportCSV'];for(const n of must){const x=L.find(l=>l.name===n);if(x&&!pick.includes(x))pick.push(Object.assign({must:1},x))}
const out=[];let q=0;
const one=(f,dir)=>new Promise(r=>execFile('node',[f],{cwd:dir,timeout:40000,maxBuffer:5e7},e=>r(!e)));
(async()=>{await Promise.all([...Array(W).keys()].map(async w=>{const dir=path.join(os.tmpdir(),'tls-sabotage-'+w);fs.cpSync(SRC,dir,{recursive:true});
 while(q<pick.length){const p=pick[q++];fs.writeFileSync(dir+'/app.js',good.slice(0,p.at)+'if(1)return;'+good.slice(p.at));const by=[];for(const t of tests){if(!await one(t,dir))by.push(path.basename(t,'.js'));if(by.length)break}out.push({name:p.name,line:p.line,must:p.must,by})}
}));
const r=out.filter(o=>!o.must);console.log(JSON.stringify({functions:all,broken:r.length,noticed:r.filter(o=>o.by.length).length}));
console.log('not noticed:',r.filter(o=>!o.by.length).map(o=>o.name).join(' '));
const b={};for(const o of r)for(const t of o.by)b[t]=(b[t]||0)+1;console.log(b);console.log('key ones:',out.filter(o=>o.must).map(o=>o.name+':'+(o.by[0]||'NOBODY')).join(', '));
})();
