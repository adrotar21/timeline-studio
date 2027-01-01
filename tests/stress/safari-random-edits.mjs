export default async({go,js,shot,fs})=>{
 await go('http://127.0.0.1:8120/');await new Promise(r=>setTimeout(r,1500));
 console.log(await js(`()=>navigator.userAgent+' | app '+App._version+' | items drawn '+document.querySelectorAll('[data-iid]').length`));
 await js('()=>{'+fs.readFileSync(new URL('random-edits-page.js',import.meta.url),'utf8')+';return 1}');
 const older=JSON.parse(fs.readFileSync(new URL('../core/older-plans.json',import.meta.url)));const all={};let ops=0;
 for(let k=0;k<12;k++){const r=await js(`(k,old)=>{App.toast=()=>{};App.proj=old||newProj();if(!old)App.proj.autoNew=k%2===0;App._LICENSING_ENABLED=false;App.undoStack=[];App.redoStack=[];App.sel=[];App.migrate();App.runSchedule();App.renderTL();return fz(k+1,50)}`,k,k%3===2?older[k].plan:null);ops+=r.steps;for(const x in r.bad){(all[x]||(all[x]={n:0,first:r.bad[x].first})).n+=r.bad[x].n}}
 console.log('random edits',ops,JSON.stringify(all).slice(0,900));
};
