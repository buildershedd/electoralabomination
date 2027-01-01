// the native engine in Node
const fs=require('fs'),vm=require('vm'),path=require('path');const D=__dirname+'/../../native/linux/build/resources';
const kv={};globalThis.__native={read:p=>{for(const q of [path.join(D,'data',p),path.join(D,p),path.join(__dirname+'/../../public',p)])try{return fs.readFileSync(q,'utf8')}catch{}return null},get:k=>kv[k]??null,set:(k,v)=>{kv[k]=v},log:m=>{if(process.env.V)console.log('[ea]',m)}};
vm.runInThisContext(fs.readFileSync(D+'/core.js','utf8'));module.exports=globalThis.EA;
