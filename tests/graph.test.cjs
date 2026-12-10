'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ctx=vm.createContext({structuredClone,URL});
for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx);
function fixture(){const d=ctx.seed();d.projects.push({id:'project',title:'Project',description:''});d.folders.push({id:'folder',project:'project',title:'Folder',sprint:'Sprint',modules:['kanban','graph']});return d;}
test('old workspaces and optional graph survive JSON round trip and disabled module',()=>{
 const d=fixture();assert.ok(ctx.validModel(d));d.folders[0].graph=ctx.graphExample();assert.ok(ctx.validModel(d));
 const copy=JSON.parse(JSON.stringify(d));assert.ok(ctx.validModel(copy));assert.deepEqual(copy.folders[0].graph,JSON.parse(JSON.stringify(d.folders[0].graph)));
 copy.folders[0].modules=['kanban'];assert.ok(ctx.validModel(copy));
});
test('graph rejects broken edges, duplicates, unsafe coordinates and missing objects',()=>{
 for(const change of [
  g=>g.edges[0].to='missing',g=>g.edges[0].kind='unknown',g=>g.edges[0].from=g.edges[0].to,
  g=>g.edges.push({...g.edges[0],id:'duplicate'}),g=>g.nodes[0].x=Infinity,
  g=>g.nodes[0].links=['missing'],g=>g.nodes[0].tags=['tag','tag'],g=>g.nodes[0].id='folder',
  g=>g.nodes[1].id=g.nodes[0].id,g=>g.nodes[0].title=' ',g=>g.edges[0].id=g.nodes[0].id
 ]){const d=fixture();d.folders[0].graph=ctx.graphExample();change(d.folders[0].graph);assert.equal(ctx.validModel(d),false);}
});
test('graph supports typed parallel edges, cycles and object links',()=>{
 const d=fixture(),g=d.folders[0].graph=ctx.graphExample(),edge=g.edges[0];
 g.edges.push({...edge,id:'parallel',kind:'dependency'},{...edge,id:'cycle',from:edge.to,to:edge.from});
 d.notes.push({id:'note',folder:'folder',title:'Spec',body:'text',x:0,y:0,color:'mint',links:[]});g.nodes[0].links.push('note');
 assert.ok(ctx.validModel(d));
});
