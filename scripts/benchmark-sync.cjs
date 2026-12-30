'use strict';
// Synthetic JSON only. No Supabase connection or production data.
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),zlib=require('node:zlib');
const assert=require('node:assert/strict');
const S=vm.runInNewContext(fs.readFileSync(require.resolve('../sync-parts.js'),'utf8')+';syncParts',{TextEncoder,TextDecoder});
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function size(label,obj){
 const bytes=Buffer.from(JSON.stringify(obj));
 console.log(label,bytes.length,'bytes, gzip',zlib.gzipSync(bytes).length,'bytes');
}
(async()=>{
 const questions=Array.from({length:1200},(_,i)=>({id:'q'+i,title:'Вопрос '+i,answers:[{text:hash('q'+i)}]}));
 const documents=Array.from({length:1300},(_,i)=>({id:'d'+i,blocks:Array.from({length:40},(_,j)=>({
  id:'b'+j,kind:'paragraph',text:('Описание механики '+i+' / '+j+' '+hash(i+'/'+j)+' ').repeat(5)
 }))}));
 const model={projects:[{id:'p',questions}],documents};
 const base=await S.index(model,hash),known=[...base.chunks.keys()];
 size('Request manifest',{transfer:1,known});
 async function measure(){
  const current=await S.index(model,hash),patch=S.compact(current,known);
  const reconstructed=await S.apply(base,S.expand(patch,known),hash);
  assert.equal(JSON.stringify(reconstructed),JSON.stringify(model));
  console.log('Changed chunks',patch.parts.length,'/',patch.keys.length);
  size('Full response',{model});
  size('Delta response',{transfer:1,patch});
  size('Delta upload',{transfer:1,patch:S.diff(current,known)});
 }
 questions[60].answers.push({text:'Добавлен ответ'});
 await measure();
 questions[60].answers.pop();
 documents[100].blocks[3].text+=' Дополнение к механике.';
 await measure();
})().catch(err=>{console.error(err);process.exitCode=1;});
