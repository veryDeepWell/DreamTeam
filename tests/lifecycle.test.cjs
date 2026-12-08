'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const file of ['model.js','fields.js','workspace.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();d.projects.push({id:'p',title:'Project',description:''},{id:'q',title:'Other project',description:''});d.folders.push({id:'source',project:'p',title:'Source',sprint:'Sprint',modules:['kanban','documents','graph']},{id:'target',project:'q',title:'Target',sprint:'Sprint',modules:['kanban']});d.tasks.push({id:'task',folder:'source',title:'Task',no:1,owner:'self',stage:'backlog',tag:'',due:'',body:'Body',cover:'image',links:['image'],checks:[{text:'Check',done:false}],comments:[]});d.files.push({id:'image',folder:'source',title:'image.png',mime:'image/png',size:3,base64:'AQID',links:[]});c.commitDocument(d,{id:'doc',folder:'source',title:'Spec',owner:'self',tags:[],links:[],blocks:[{id:'heading',kind:'h2',text:'Heading'},{id:'text',kind:'paragraph',text:'![[task|Task]] and [[image|Image]]'}]},0);d.folders[0].graph=c.graphExample();d.folders[0].graph.nodes[0].links=['task','doc'];assert.ok(c.validModel(d));return d;}
test('archive, trash and restore preserve IDs, payloads, references and previous archived state',()=>{
 const d=fixture(),task=d.tasks[0],before=JSON.stringify({...task});c.changeObjectState(d,'task','archive',0);assert.equal(c.isActive(task),false);c.changeObjectState(d,'task','trash',1);c.changeObjectState(d,'task','restore',2);assert.ok(task.archivedAt);assert.equal(task.deletedAt,undefined);c.changeObjectState(d,'task','unarchive',3);const {lifecycleRev,...restored}=task;assert.equal(JSON.stringify(restored),before);assert.equal(c.objectLinks(d,d.documents[0])[0],'task');assert.ok(c.validModel(d));
});
test('graph vertices retain incident edges while hidden and restore the same scene',()=>{
 const d=fixture(),f=d.folders[0],node=f.graph.nodes[0],total=f.graph.edges.length;c.changeObjectState(d,node.id,'trash',0);assert.equal(c.activeGraph(f).nodes.length,12);assert.ok(c.activeGraph(f).edges.length<total);assert.equal(f.graph.edges.length,total);c.changeObjectState(d,node.id,'restore',1);assert.equal(c.activeGraph(f).edges.length,total);assert.ok(c.validModel(d));
});
test('moves retain task identity and losslessly remap incompatible custom field definitions',()=>{
 const d=fixture(),source=d.folders[0],target=d.folders[1];source.fields={task:[{id:'prop_est',name:'Estimate',kind:'number',active:true,visible:true}]};target.fields={task:[{id:'prop_est',name:'Category',kind:'choice',options:['A','B'],active:true,visible:true}]};d.tasks[0].prop_est='7';const stage=c.addStage(d,'target','Queue').id;
 c.moveWorkspaceObject(d,'task','target',stage,0);const task=d.tasks[0],key=Object.keys(task).find(k=>k.startsWith('prop_'));assert.notEqual(key,'prop_est');assert.equal(task[key],'7');assert.equal(task.id,'task');assert.equal(task.folder,'target');assert.equal(task.stage,stage);assert.equal(task.cover,'image');assert.equal(target.fields.task.find(f=>f.id===key).visible,false);assert.equal(c.resolveWiki(d,'task').item.id,'task');assert.ok(c.validModel(d));
});
test('invalid move destination, stale state and inactive edits do not mutate data',()=>{
 const d=fixture(),before=JSON.stringify(d);assert.throws(()=>c.moveWorkspaceObject(d,'task','target','unknown',0));assert.equal(JSON.stringify(d),before);assert.throws(()=>c.changeObjectState(d,'task','trash',100));assert.equal(JSON.stringify(d),before);
 c.changeObjectState(d,'task','archive',0);const archived=JSON.stringify(d);assert.throws(()=>c.moveTask(d,'task','active'));assert.equal(JSON.stringify(d),archived);c.changeObjectState(d,'doc','trash',0);assert.throws(()=>c.commitDocument(d,{...d.documents[0],title:'Overwrite'},1));
});
test('moving documents freezes title-based references and preserves block IDs',()=>{
 const d=fixture();d.documents[0].blocks[1].text='[[Task|Related]]';c.commitDocument(d,{id:'reader',folder:'source',title:'Reader',owner:'self',tags:[],links:[],blocks:[{id:'reader-text',kind:'paragraph',text:'[[Spec#heading|Requirement]]'}]},0);d.tasks.push({...d.tasks[0],id:'other-task',folder:'target'});
 c.moveWorkspaceObject(d,'doc','target','',0);assert.equal(d.documents[0].blocks[1].text,'[[task|Related]]');assert.equal(d.documents[1].blocks[0].text,'[[doc#heading|Requirement]]');assert.equal(d.documents[0].blocks[0].id,'heading');assert.equal(d.documents[0].revision,2);assert.ok(c.validModel(d));
 const draft=structuredClone(d.documents[0]);c.moveWorkspaceObject(d,'doc','source','',1);assert.throws(()=>c.commitDocument(d,draft,3));assert.equal(d.documents[0].folder,'source','stale editor cannot move a document back by overwriting its payload');
});
test('JSON backups retain archived/deleted payloads, graph edges and retention settings; selections can omit them',()=>{
 const d=fixture();d.settings={trashRetentionDays:0};c.changeObjectState(d,'task','archive',0);c.changeObjectState(d,'image','trash',0);c.changeObjectState(d,d.folders[0].graph.nodes[0].id,'trash',0);
 const full=c.upgradeWorkspace(c.packWorkspace(c.selectWorkspace(d).model));assert.ok(full.tasks[0].archivedAt);assert.equal(full.files[0].base64,'AQID');assert.equal(full.settings.trashRetentionDays,0);assert.equal(full.folders[0].graph.edges.length,18);
 const selected=c.selectWorkspace(d,{includeArchived:false,includeDeleted:false}).model;assert.equal(selected.tasks.length,0);assert.equal(selected.files.length,0);assert.equal(selected.folders[0].graph.nodes.length,12);assert.equal(selected.documents[0].blocks[1].text,'Task and Image');assert.ok(c.validModel(selected));
});
test('retention purge removes only expired trash and cleans object links, covers and graph edges',()=>{
 const d=fixture(),now=Date.now();d.settings={trashRetentionDays:30};c.changeObjectState(d,'image','trash',0,now-30*86400000);c.changeObjectState(d,'task','trash',0,now-86400000);const node=d.folders[0].graph.nodes[0];c.changeObjectState(d,node.id,'trash',0,now-31*86400000);
 const expired=Array.from(c.expiredObjectIds(d,now));assert.deepEqual(expired.sort(),['image',node.id].sort());assert.equal(c.purgeObjects(d,expired),2);assert.equal(d.files.length,0);assert.equal(d.tasks[0].cover,'');assert.equal(d.tasks[0].links.length,0);assert.equal(c.lookup(d,'doc').item.id,'doc');assert.ok(c.validModel(d));d.settings.trashRetentionDays=0;assert.equal(c.expiredObjectIds(d,now+365*86400000).length,0);
});
test('malformed lifecycle timestamps, revisions and retention settings are rejected',()=>{
 for(const change of [d=>d.tasks[0].deletedAt=-1,d=>d.tasks[0].archivedAt='yesterday',d=>d.tasks[0].lifecycleRev=1.5,d=>d.settings={trashRetentionDays:-1},d=>d.settings={trashRetentionDays:Infinity},d=>d.folders[0].graph.nodes[0].deletedAt=NaN]){const d=fixture();change(d);assert.equal(c.validModel(d),false);}
});
