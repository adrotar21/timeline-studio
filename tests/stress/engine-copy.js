// functions in the tests' copy of the engine compared with the app's own
const {load}=require('../helpers/real-app');const M=require('../helpers/mock-engine');
const R=load();const n=f=>String(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm,'').replace(/\s+/g,'');
let same=[],diff=[],gone=[];for(const k of Object.keys(M.App)){if(typeof M.App[k]!=='function')continue;if(typeof R.App[k]!=='function')gone.push(k);else(n(M.App[k])===n(R.App[k])?same:diff).push(k)}
console.log('same',same.length,same.join(' '));console.log('different',diff.length,diff.join(' '));console.log('not in app',gone.join(' '));
