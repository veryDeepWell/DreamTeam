'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const source=fs.readFileSync('sync-parts.js','utf8');
const parts=vm.runInNewContext(source+';syncParts',{TextEncoder,TextDecoder});
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
async function browserHash(s){
 return Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
}
test('one answer in a large workspace resynchronizes after the insertion, both directions',async()=>{
 const workspace={projects:[{id:'p',questions:Array.from({length:1200},(_,i)=>({
  id:'q'+i,title:'Вопрос '+i,answers:[{text:'🦊 Сколько стоит изменение? '+hash('q'+i).repeat(4)}]
 }))}],documents:Array.from({length:250},(_,i)=>({id:i,body:hash('d'+i).repeat(80)}))};
 const initial=await parts.index(workspace,browserHash);
 workspace.projects[0].questions[21].answers.push({text:'Совсем немного 🤝'});
 const after=await parts.index(workspace,hash),patch=parts.diff(after,initial.keys);
 assert.ok(patch.parts.length>0&&patch.parts.length<6);
 assert.ok(JSON.stringify(patch).length<JSON.stringify(workspace).length/5);
 assert.equal(JSON.stringify(await parts.apply(initial,patch,browserHash)),JSON.stringify(workspace));
 assert.equal(parts.diff(after,after.keys).parts.length,0);
 const keys=parts.diff(initial,after.keys);
 assert.equal((await parts.apply(after,keys,hash)).projects[0].questions[21].answers.length,1);
});
test('duplicate chunks, empty collections, Unicode at storage boundaries and removed fields',async()=>{
 const text='Я'.repeat(32767)+'😀'+'\uFEFF'.repeat(500000);
 const bytes=Buffer.from(text),split=[...parts.split(bytes,true)];
 assert.ok(split.every(x=>x.length<=393216));
 assert.equal(split.map(x=>Buffer.from(x).toString()).join(''),text);
 const base=await parts.index({notes:[1],other:true},hash);
 const model={notes:[],body:text},now=await parts.index(model,hash);
 const patch=parts.diff(now,base.keys);
 assert.ok(patch.parts.length<patch.keys.length);
 assert.equal(JSON.stringify(await parts.apply(base,patch,hash)),JSON.stringify(model));
});
test('unknown parts, corruption, duplicated payloads and excessive expansion fail closed',async()=>{
 const base=await parts.index({a:true},hash);
 const patch=parts.diff(await parts.index({a:false},hash),base.keys);
 await assert.rejects(parts.apply(base,{...patch,parts:[]},hash),/DT_BASE_MISS/);
 await assert.rejects(parts.apply(base,{...patch,parts:[[patch.keys[0],'wrong']]},hash),/DT_INVALID/);
 await assert.rejects(parts.apply(base,{...patch,parts:patch.parts.concat(patch.parts)},hash),/DT_INVALID/);
 const text='a'.repeat(65536),key=hash(text);
 await assert.rejects(parts.apply(base,{keys:Array(641).fill(key),parts:[[key,text]]},hash),/DT_SIZE/);
});
