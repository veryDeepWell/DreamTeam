'use strict';

const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx=vm.createContext({structuredClone});
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../sync.js'),'utf8'),ctx);
const base={projects:[{id:'p',title:'Team',questions:[]}],tasks:[{id:'a',title:'A',no:1},{id:'b',title:'B',no:2}],documents:[{id:'d',body:'base'}]};
test('two additions survive and offline task numbers remain unique',()=>{
 const l=structuredClone(base),r=structuredClone(base);
 l.tasks.push({id:'c',no:3});r.tasks.push({id:'d',no:3});
 l.projects[0].questions.push({id:'q'});r.projects[0].title='Renamed';
 const {model,conflicts}=ctx.syncMerge(base,l,r);
 assert.equal(conflicts.length,0);assert.equal(model.projects[0].questions[0].id,'q');
 assert.equal(model.projects[0].title,'Renamed');
 assert.equal(model.tasks.find(x=>x.id==='c').no,4);assert.equal(model.tasks.find(x=>x.id==='d').no,3);
});
test('edit against deletion requires explicit choice and preserves unrelated changes',()=>{
 const l=structuredClone(base),r=structuredClone(base);
 l.tasks[0].title='New';r.tasks.shift();r.documents[0].body='Saved';
 const {conflicts}=ctx.syncMerge(base,l,r);assert.equal(conflicts.length,1);
 const result=ctx.syncMerge(base,l,r,{[conflicts[0].key]:'remote'});
 assert.equal(result.conflicts.length,0);assert.equal(result.model.tasks.length,1);
 assert.equal(result.model.documents[0].body,'Saved');
});
test('a concurrent reorder never discards edits on separate cards',()=>{
 const b=structuredClone(base);b.tasks.push({id:'c',no:3});
 const l=structuredClone(b),r=structuredClone(b);
 l.tasks.reverse();r.tasks.push(r.tasks.shift());l.tasks[0].title='left';r.tasks[0].title='right';
 const {conflicts}=ctx.syncMerge(b,l,r);assert.equal(conflicts.length,1);
 const {model}=ctx.syncMerge(b,l,r,{[conflicts[0].key]:'remote'});
 assert.deepEqual(model.tasks.map(x=>x.id),['b','c','a']);
 assert.equal(model.tasks[0].title,'right');assert.equal(model.tasks[1].title,'left');
});

