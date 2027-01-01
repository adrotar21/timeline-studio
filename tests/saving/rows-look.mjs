// Not about saving, but this set runs in Safari's engine on a real Mac: the color each dropdown is really drawn in, against its text.
import {wait,start,add} from './lib.mjs';
const THEMES=['','theme-warm','theme-light','theme-midnight'];
/* in the page: the most common color of a picture of the dropdown, and its contrast with the text color */
const look=async(e,b64)=>{
  const g=new Image();g.src='data:image/png;base64,'+b64;await g.decode();
  const c=document.createElement('canvas');c.width=g.width;c.height=g.height;const x=c.getContext('2d');x.drawImage(g,0,0);
  const d=x.getImageData(0,0,c.width,c.height).data,n={};
  for(let i=0;i<d.length;i+=4){const k=d[i]+','+d[i+1]+','+d[i+2];n[k]=(n[k]||0)+1}
  const bg=Object.keys(n).sort((a,b)=>n[b]-n[a])[0].split(',').map(Number),tx=getComputedStyle(e).color.match(/\d+/g).slice(0,3).map(Number);
  const lin=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)},L=c=>.2126*lin(c[0])+.7152*lin(c[1])+.0722*lin(c[2]),a=L(bg),z=L(tx);
  return[(Math.max(a,z)+.05)/(Math.min(a,z)+.05),document.body.className.trim()+' '+e.id+', text '+tx.join(' ')+' on '+bg.join(' ')];
};
/* in the page: take our Safari style out, to see what Safari does by itself */
const without=()=>{
  if(!CSS.supports('background:-webkit-named-image(i)'))return false;
  for(const s of document.styleSheets){let l;try{l=s.cssRules}catch(e){continue}
    for(let i=l.length-1;i>=0;i--)if(l[i] instanceof CSSSupportsRule&&l[i].conditionText.includes('named-image')){s.deleteRule(i);return true}}
  return false;
};
export const rows={
  async 'D50 dropdowns can be read'(w,t){
    const p=await w.tab(await w.ctx());await start(p,'A');await add(p,'a1');await p.evaluate(()=>{App.openPanel(App.proj.items[0])});await wait(400);
    const worst=async()=>{const l=[];
      for(const th of THEMES){
        await p.evaluate(c=>{document.body.className=document.body.className.replace(/theme-\w+/g,'').trim()+' '+c},th);await wait(300);
        for(const e of await p.$$('#props-panel select, #ts-sel'))if(await e.isVisible())l.push(await e.evaluate(look,(await e.screenshot()).toString('base64')));
      }
      l.sort((a,b)=>a[0]-b[0]);return{c:Math.round(l[0][0]*10)/10,where:l[0][1],n:l.length}};
    const r=await worst();t('contrast of at least 4.5 ('+r.n+' looked at, worst: '+r.where+')',r.c>=4.5||r.c);
    if(await p.evaluate(without)){const o=await worst();console.log('  (Safari without our style: contrast '+o.c+', '+o.where+')')}
  },
};
