'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({structuredClone});
for(const f of ['model','review-model','impact-model']){
 vm.runInContext(fs.readFileSync(path.resolve(__dirname,'..',f+'.js'),'utf8'),ctx);
}
test('variables propagate through terms and documents but skip pins, code and other projects',()=>{
 const d=example(),p=d.projects[0];
 p.variables=[{id:'v',key:'price',value:'20',history:[{key:'old',value:'10'}]}];
 p.glossary=[{id:'t',title:'Цена',definition:'$old ${price} {{var:v}}'}];
 p.questions=[{id:'q',answers:[{text:'$price'}]}];
 d.messages.push({id:'m',folder:'f',body:'$price'});
 d.notes.push({id:'pinned',folder:'f',body:'{{var:v:1}}'},{id:'private',folder:'hidden',body:'$price'});
 d.documents.push({id:'doc',folder:'f',blocks:[{text:'{{term:t}}'},{kind:'code',text:'$price'},{text:'`$price` \\$price [link](https://site/$price)'}]});
 const index=ctx.impactIndex(d,'p'),trace=ctx.impactTrace(index,'variable:p:v');
 assert.equal(index.edges.get('variable:p:v').length,3);
 assert.equal(trace.paths.size,4);
 assert.equal(trace.paths.get('document::doc').length,2);
 assert.equal(trace.paths.get('term:p:t').length,1);
 assert.equal(trace.paths.get('question:p:q').length,1);
 assert.equal(trace.paths.get('message::m').length,1);
 p.variables[0].removed=true;
 assert.equal(ctx.impactTrace(ctx.impactIndex(d,'p'),'variable:p:v'),null);
 delete p.variables;
 assert.ok(!ctx.impactIndex(d,'p').records.has('variable:p:v'));
});
function example(){
 const d=ctx.seed();
 d.projects.push({id:'p',title:'A'},{id:'other',title:'B'});
 d.folders.push({id:'f',project:'p'},{id:'hidden',project:'other'});
 return d;
}
test('graph propagates data forward and dependencies backward, separates references and stops at cycles',()=>{
 const d=example();
 d.folders[0].graph={nodes:['a','b','c','d','e','f','g','h'].map(id=>({id,title:id})),
  edges:[['a','b','data'],['c','b','dependency'],['c','a','data'],['a','d','reference'],['d','e','data'],['a','f','dependency'],['a','g','data'],['g','h','data']].map(([from,to,kind])=>({from,to,kind}))};
 d.folders[0].graph.nodes[6].archivedAt=1;
 const index=ctx.impactIndex(d,'p'),trace=ctx.impactTrace(index,'node:p:a');
 assert.deepEqual([...trace.paths.keys()],['node:p:b','node:p:c']);
 assert.equal(trace.paths.get('node:p:c').length,2);
 assert.deepEqual([...trace.related.keys()],['node:p:d']);
 assert.equal(ctx.impactTrace(index,'node:p:a',1).paths.size,1);
});
test('only active, available current embeds and explicit terms propagate, with block scope',()=>{
 const d=example();
 d.projects[0].glossary=[{id:'term',title:'Цена'}];
 function doc(id,text,opts={}){
  d.documents.push({id,folder:'f',title:id,blocks:[{id:'first',kind:'paragraph',text},{id:'second',kind:'code',text:'![[source]]'}],...opts});
 }
 doc('source','{{term:term}}');
 doc('one','![[source#first|выдержка]]');
 doc('two','![[source#second]]');
 doc('ref','[[source]]');
 doc('cross','![[source]]',{folder:'hidden'});
 doc('removed','![[source]]',{deletedAt:1});
 doc('old','',{history:[{blocks:[{text:'![[source]]'}]}]});
 doc('inline','`![[source]]`');
 const index=ctx.impactIndex(d,'p');
 const scope=ctx.impactTrace(index,'document::source',3,'first');
 assert.deepEqual([...scope.paths.keys()],['document::one']);
 assert.deepEqual([...scope.related.keys()],['document::ref']);
 assert.equal(ctx.impactTrace(index,'term:p:term').paths.size,3);
 assert.equal(ctx.impactTrace(index,'document::source',3,'missing'),null);
});
test('questions lead to decisions and replacements, tags alone do not propagate',()=>{
 const d=example();
 d.projects[0].questions=[{id:'q',title:'Почему?',tags:['abc']}];
 d.projects[0].decisions=[{id:'a',question:'q'},{id:'b',previous:'a'},{id:'c',tags:['abc']}];
 const trace=ctx.impactTrace(ctx.impactIndex(d,'p'),'question:p:q');
 assert.deepEqual([...trace.paths.keys()],['decision:p:a','decision:p:b']);
});
