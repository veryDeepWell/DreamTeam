'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Project '+id,description:''});for(const [id,project,parentId] of [['a','p',''],['x','p','a'],['b','p',''],['other','q',''],['y','p','a'],['z','p','']])d.folders.push({id,project,...(parentId?{parentId}:{}),title:'Folder '+id,sprint:'',modules:['canvas'],canvasViewport:{x:10,y:20,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20,canvasLocked:true});assert.ok(c.validModel(d));return d;}
function ask(d){return c.changeQuestion(d,'p','self','create',{title:'Question',body:'',to:'',audience:'team',links:['note-a'],due:''});}
test('author can choose, replace and reopen, stale decisions refused',()=>{
 const d=fixture(),q=ask(d),id=q.id;
 d.people.push({id:'alex',name:'Alex',initials:'A',tone:'blue'});
 assert.equal(c.questionStatus(q),'Открыт');
 for(const text of ['A','B'])c.changeQuestion(d,'p','alex','reply',{id,text});
 const pick=(revision,answer,actor='self')=>c.changeQuestion(d,'p',actor,'choose',{id,revision,answer});
 const [a,b]=q.answers;
 assert.throws(()=>pick(0,a.id,'alex'));pick(0,a.id);assert.equal(c.questionStatus(q),'Решён');
 assert.throws(()=>pick(0,b.id));pick(1,b.id);pick(2,'');assert.equal(c.questionStatus(q),'Есть ответ');
 assert.ok(c.validModel(c.packWorkspace(d)));q.history[0].answer='unknown';assert.ok(!c.validModel(d));
});
test('copy remaps answers and object links, partial export omits questions',()=>{
 const d=fixture(),q=ask(d),id=q.id;
 c.changeQuestion(d,'p','self','reply',{id,text:'A'});
 c.changeQuestion(d,'p','self','choose',{id,revision:0,answer:q.answers[0].id});
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,d)).model;
 const next=copy.projects[3].questions[0];assert.notEqual(next.id,id);assert.notEqual(next.links[0],'note-a');
 assert.equal(c.questionChoice(next),next.answers[0].id);assert.notEqual(c.questionChoice(next),c.questionChoice(q));
 assert.ok(!c.selectWorkspace(d,{folderIds:['a']}).model.projects[0].questions);
 assert.equal(c.selectWorkspace(d).model.projects[0].questions.length,1);
 const only=c.selectWorkspace(d,{sections:['questions'],includeLinked:false}).model;
 assert.equal(only.projects[0].questions.length,1);assert.equal(only.notes.length,0);
});
test('reject invalid targets, audience and empty replies',()=>{
 const d=fixture(),q=ask(d);
 assert.throws(()=>c.changeQuestion(d,'p','self','create',{...q,links:['note-other']}));
 assert.throws(()=>c.changeQuestion(d,'p','self','reply',{id:q.id,text:' '}));
 q.audience='person';assert.ok(!c.validModel(d));
});
