'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({structuredClone,URL});
for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx);
function fixture(){
 const d=ctx.seed();d.projects.push({id:'project',title:'Game',description:''},{id:'other-project',title:'Other',description:''});
 d.folders.push({id:'one',project:'project',title:'Design',sprint:'Sprint',modules:['kanban','graph','canvas'],canvasViewport:{x:-15000,y:12000,zoom:.8}},{id:'two',project:'other-project',title:'Art',sprint:'Sprint',modules:['files','canvas']});
 d.tasks.push({id:'task',folder:'one',title:'Task',no:1,stage:'active',tag:'',owner:'self',due:'',body:'Body',cover:'image',links:['note'],checks:[{text:'Check',done:false}],comments:[]});
 d.notes.push({id:'note',folder:'two',title:'Note',body:'Text',x:-10000,y:15000,color:'mint',links:['image','task']});
 d.files.push({id:'image',folder:'two',title:'test.png',mime:'image/png',size:3,base64:'AQID',links:[]});
 d.folders[0].graph=ctx.graphExample();d.folders[0].graph.nodes[0].links=['task'];
 assert.ok(ctx.validModel(d));return d;
}
test('one v3 schema round-trips every module, attachments, links and negative coordinates',()=>{
 const d=fixture(),snapshot=ctx.packWorkspace(d);assert.equal(snapshot.version,3);assert.ok(ctx.validModel(snapshot));
 assert.equal(snapshot.workspace.projects[0].folders[0].data.kanban.items[0].id,'task');
 assert.equal('folder' in snapshot.workspace.projects[0].folders[0].data.kanban.items[0],false);
 const restored=ctx.upgradeWorkspace(JSON.parse(JSON.stringify(snapshot)));
 for(const key of ['tasks','notes','files','projects','people'])assert.deepEqual(JSON.parse(JSON.stringify(restored[key])),JSON.parse(JSON.stringify(d[key])));
 assert.deepEqual(restored.folders[0].canvasViewport,d.folders[0].canvasViewport);assert.equal(restored.folders[0].graph.edges.length,18);
});
test('partial export follows cross-project object links, cover references and cycles',()=>{
 const d=fixture(),before=JSON.stringify(d),result=ctx.selectWorkspace(d,{folderIds:['one'],sections:['graph'],includeLinked:true});
 assert.equal(result.model.tasks.length,1);assert.equal(result.model.notes.length,1);assert.equal(result.model.files.length,1);assert.equal(result.model.projects.length,2);assert.equal(result.linkedCount,3);
 assert.ok(ctx.validModel(ctx.packWorkspace(result.model)));assert.equal(JSON.stringify(d),before);
});
test('excluding linked content prunes only exported references and covers',()=>{
 const d=fixture(),result=ctx.selectWorkspace(d,{folderIds:['one'],sections:['kanban'],includeLinked:false}).model;
 assert.equal(result.projects.length,1);assert.equal(result.notes.length,0);assert.equal(result.files.length,0);assert.equal(result.tasks[0].links.length,0);assert.equal(result.tasks[0].cover,'');assert.equal(result.folders[0].graph,undefined);assert.ok(ctx.validModel(result));
 const graph=ctx.selectWorkspace(d,{folderIds:['one'],sections:['graph'],includeLinked:false}).model;
 assert.equal(graph.tasks.length,0);assert.equal(graph.folders[0].graph.nodes[0].links.length,0);assert.ok(ctx.validModel(graph));
});
test('full export retains disabled module data and valid empty workspace',()=>{
 const d=fixture();d.folders[0].modules=['kanban'];const result=ctx.selectWorkspace(d).model;
 assert.equal(result.folders[0].graph.nodes.length,13);assert.deepEqual(Array.from(result.folders[0].modules),['kanban']);
 assert.ok(ctx.validModel(ctx.packWorkspace(ctx.selectWorkspace(ctx.seed()).model)));
});
test('legacy v1 and v2 migrate without losing user data',()=>{
 const old=ctx.legacyExample(Date.now()),upgraded=ctx.upgradeWorkspace(old),doc=ctx.packWorkspace(upgraded);
 assert.ok(ctx.validModel(doc));assert.equal(ctx.upgradeWorkspace(doc).tasks.length,old.tasks.length);assert.equal(ctx.upgradeWorkspace(ctx.packWorkspace(fixture())).tasks[0].title,'Task');
});
test('malformed structured documents and nonfinite viewport positions are rejected',()=>{
 for(const mutate of [s=>delete s.workspace.projects[0].folders[0].data.graph,s=>s.workspace.projects[0].folders[0].data.kanban.items=null,s=>s.workspace.projects[0].folders[0].data.newModule={},s=>s.workspace.projects[0].folders[0].data.kanban.items[0].folder='foreign',s=>s.workspace.projects[0].folders[0].data.canvas.viewport.x=Infinity]){
  const s=ctx.packWorkspace(fixture());mutate(s);assert.equal(ctx.validModel(s),false);
 }
});
