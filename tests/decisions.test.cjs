'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Project '+id,description:''});for(const [id,project,parentId] of [['a','p',''],['x','p','a'],['b','p',''],['other','q',''],['y','p','a'],['z','p','']])d.folders.push({id,project,...(parentId?{parentId}:{}),title:'Folder '+id,sprint:'',modules:['canvas'],canvasViewport:{x:10,y:20,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20,canvasLocked:true});assert.ok(c.validModel(d));return d;}
function ask(d){return c.changeQuestion(d,'p','self','create',{title:'Question',body:'',to:'',audience:'team',links:['note-a'],due:''});}
const target=d=>c.makeFolderTargetPlan(d,'p');
const fields={title:'Route?',body:'North',reason:'Reason',options:'West',revisit:'Next test',members:[],links:[]};
function create(d,prior,source){return c.proposeDecision(d,target(d),'self',fields,source,prior?.id);}
function accept(d,r){c.transitionDecision(d,target(d),'self',r.id,'proposed','accepted');}
test('import marks empty decision reasons without changing the source or relaxing validation',()=>{
 const d=fixture(),decision=create(d);accept(d,decision);
 const raw=c.packWorkspace(d),original=raw.workspace.projects[0].decisions[0];
 original.reason='';
 assert.equal(c.validModel(raw),false);
 const {model,missingReasons}=c.prepareWorkspaceFile(raw);
 assert.equal(missingReasons,1);assert.equal(original.reason,'');
 assert.equal(c.validModel(model),true);
 assert.equal(model.projects[0].decisions[0].id,decision.id);
 original.body='';
 assert.throws(()=>c.prepareWorkspaceFile(raw));
});
test('replacement only takes effect on acceptance, concurrent proposals cannot supersede twice',()=>{
 const d=fixture(),a=create(d);accept(d,a);
 const b=create(d,a),other=create(d,a);assert.equal(c.decisionState(a),'accepted');
 accept(d,b);assert.equal(c.decisionState(a),'replaced');assert.equal(c.decisionState(b),'accepted');
 const before=JSON.stringify(d);assert.throws(()=>accept(d,other));assert.throws(()=>accept(d,b));assert.equal(JSON.stringify(d),before);
 c.transitionDecision(d,target(d),'self',other.id,'proposed','cancelled','No longer needed');
 assert.ok(c.validModel(c.packWorkspace(d)));
});
test('no silent cancellation, no reopening, no editing old history',()=>{
 const d=fixture(),r=create(d);accept(d,r);
 const cancel=note=>c.transitionDecision(d,target(d),'self',r.id,'accepted','cancelled',note);
 assert.throws(()=>cancel(' '));cancel('Test failed');assert.throws(()=>cancel('Repeat'));
 assert.throws(()=>create(d,r));assert.equal(r.history.length,3);assert.ok(c.validModel(d));
});
test('source excerpt stays fixed, stale object and foreign links rejected',()=>{
 const d=fixture(),s=c.decisionSource(d,'p','note-a'),r=create(d,null,s);
 d.notes[0].body='Changed';assert.match(r.context,/Content/);assert.throws(()=>create(d,null,s));
 assert.throws(()=>c.proposeDecision(d,target(d),'self',{...fields,links:['note-other']}));
 assert.equal(d.projects[0].decisions.length,1);
});
test('question choice, links and chain survive project copy and selective export',()=>{
 const d=fixture(),q=ask(d),id=q.id;
 c.changeQuestion(d,'p','self','reply',{id,text:'North'});
 c.changeQuestion(d,'p','self','choose',{id,revision:0,answer:q.answers[0].id});
 const source=c.decisionSource(d,'p','',id);
 const r=c.proposeDecision(d,target(d),'self',{...fields,links:['note-a']},source);
 accept(d,r);const next=create(d,r);accept(d,next);
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,d)).model.projects[3];
 assert.equal(copy.decisions[0].question,copy.questions[0].id);assert.equal(copy.decisions[0].answer,copy.questions[0].answers[0].id);
 assert.notEqual(copy.decisions[0].links[0],'note-a');assert.equal(copy.decisions[1].previous,copy.decisions[0].id);
 const only=c.selectWorkspace(d,{sections:['decisions'],includeLinked:false}).model.projects[0].decisions[0];
 assert.equal(only.links.length,0);assert.equal(only.question,'');assert.equal(only.answer,'');assert.match(only.context,/North/);
 assert.equal(c.selectWorkspace(d,{folderIds:['a']}).model.projects[0].decisions,undefined);
 c.changeQuestion(d,'p','self','choose',{id,revision:1,answer:''});assert.throws(()=>create(d,null,source));
});
test('reject orphaned replacement, bad actor, cycles and invalid states',()=>{
 const d=fixture(),a=create(d);accept(d,a);const b=create(d,a);accept(d,b);
 for(const change of [x=>x.pop(),x=>x[1].previous=x[1].id,x=>x[0].history[1].actor='unknown',x=>x[0].history[2].state='accepted',x=>x[0].history[2].at++]){
  const copy=structuredClone(d);change(copy.projects[0].decisions);assert.ok(!c.validModel(copy));
 }
});
test('conflicting import leaves local chain intact and warns',()=>{
 const d=fixture(),a=create(d);accept(d,a);const incoming=structuredClone(d);
 const b=create(incoming,a);accept(incoming,b);
 const result=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,incoming,'update'));
 assert.equal(result.model.projects[0].decisions.length,1);assert.ok(result.warnings.some(x=>x.includes('Журнал решений')));
});
