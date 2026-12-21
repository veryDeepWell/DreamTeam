'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Project '+id,description:''});for(const [id,project,parentId] of [['a','p',''],['x','p','a'],['b','p',''],['other','q',''],['y','p','a'],['z','p','']])d.folders.push({id,project,...(parentId?{parentId}:{}),title:'Folder '+id,sprint:'',modules:['canvas'],canvasViewport:{x:10,y:20,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20,canvasLocked:true});assert.ok(c.validModel(d));return d;}
const fields={title:'North',domain:'Map',definition:'Hall',body:'',aliases:['NH'],tags:['map'],links:['note-a'],owner:'self'};
function save(d,changes={},id='',revision=0){
 return c.saveTerm(d,c.makeFolderTargetPlan(d,'p'),'self',{...fields,...changes},id,revision);
}
test('stable ID, history, stale edit and ambiguous term handling',()=>{
 const d=fixture(),t=save(d),next=save(d,{title:'Gate'},t.id);
 assert.equal(t.id,next.id);assert.equal(next.history[0].title,'North');
 assert.throws(()=>save(d,{},t.id));assert.throws(()=>save(d,{title:' gate '}));
 save(d,{title:'Gate',domain:'UI'});assert.ok(c.validModel(c.packWorkspace(d)));
});
test('invalid owner, history and foreign target',()=>{
 const d=fixture();assert.throws(()=>save(d,{owner:'bad'}));assert.throws(()=>save(d,{links:['note-other']}));
 const t=save(d);t.history.push({});assert.equal(c.validModel(d),false);
});
test('project-local term ID survives copy, links and history follow copied objects',()=>{
 const d=fixture(),t=save(d);save(d,{title:'Gate'},t.id);
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,d)).model;
 const next=copy.projects[3].glossary[0];assert.equal(next.id,t.id);assert.notEqual(next.links[0],'note-a');
 assert.equal(next.history[0].links[0],next.links[0]);assert.ok(c.validModel(copy));
 assert.equal(c.selectWorkspace(d,{folderIds:['a']}).model.projects[0].glossary,undefined);
 const only=c.selectWorkspace(d,{sections:['glossary'],includeLinked:false}).model.projects[0].glossary[0];
 assert.equal(only.links.length+only.history[0].links.length,0);
});
