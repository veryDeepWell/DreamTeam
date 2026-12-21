'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Project '+id,description:''});for(const [id,project,parentId] of [['a','p',''],['x','p','a'],['b','p',''],['other','q',''],['y','p','a'],['z','p','']])d.folders.push({id,project,...(parentId?{parentId}:{}),title:'Folder '+id,sprint:'',modules:['canvas'],canvasViewport:{x:10,y:20,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20,canvasLocked:true});assert.ok(c.validModel(d));return d;}
const target=d=>c.makeFolderTargetPlan(d,'p');
const base={kind:'assumption',title:'Sight',body:'Test',method:'Run',owner:'self',condition:'',due:'',evidence:'',source:'',result:'',state:'open',rating:null,pin:null,links:[]};
const final={state:'confirmed',evidence:'Test passed',source:'Report 1',result:'OK'};
const risk=d=>({kind:'risk',rating:{scales:c.riskScales(d.projects[0]),probability:1,impact:1}});
const save=(d,data={},old)=>c.saveAssessment(d,target(d),'self',{...base,...data},old?.id,old?.history.length);
test('requires method, evidence and source, validates the correct outcomes and owner',()=>{
 const d=fixture();
 for(const fields of [{method:' '},{owner:'unknown'},{due:'2026-02-31'},{...final,result:''},{...final,source:' '},{...final,evidence:''},{...final,state:'occurred'},{...final,...risk(d)},{links:['note-other']}]){
  assert.throws(()=>save(d,fields));assert.equal(d.projects[0].assessments,undefined);
 }
 save(d,final);save(d,{...final,...risk(d),state:'mitigated'});assert.ok(c.validModel(c.packWorkspace(d)));
});
test('recheck retains old results, rejects stale edits and changed workspace',()=>{
 const d=fixture(),r=save(d,final),next=save(d,{state:'checking'},r);
 assert.equal(next.history[0].result,'OK');assert.throws(()=>save(d,{},r));
 const old=target(d);d.settings={navigationScopeId:'new'};assert.throws(()=>c.saveAssessment(d,old,'self',base));
 assert.equal(d.projects[0].assessments.length,1);
});
test('scale snapshots stay stable and rescore explicitly',()=>{
 const d=fixture(),old=risk(d),r=save(d,old);
 const change=(a,b)=>c.setRiskScales(d,target(d),0,a,b);
 assert.throws(()=>change(['A','a'],['C','D']));assert.throws(()=>change(['A'],['C','D']));
 change(['Rare','Often'],['Low','High']);assert.throws(()=>change(['A','B'],['C','D']));
 assert.throws(()=>save(d,old));const kept=save(d,old,r);const updated=save(d,risk(d),kept);
 assert.equal(updated.rating.scales.impact[1],'High');assert.equal(updated.history[1].rating.scales.impact[1],old.rating.scales.impact[1]);
 updated.history[0].rating.impact=77;assert.ok(!c.validModel(d));
});
test('source snapshot retained after edits and stale evidence rejected',()=>{
 const d=fixture(),pin=c.assessmentPin(d,'p','note-a'),r=save(d,{pin});
 d.notes[0].body='Changed';assert.throws(()=>save(d,{pin}));const updated=save(d,{pin,...final},r);
 assert.match(updated.pin.context,/Content/);assert.equal(updated.links[0],'note-a');
});
test('pinned original file and historical document versions open in the copied project',()=>{
 const d=fixture();d.files.push({id:'f',folder:'a',title:'a.md',mime:'text/markdown',size:3,base64:'YWJj',links:[]});
 c.commitDocument(d,{id:'doc',folder:'a',title:'Report',owner:'self',tags:[],links:[],blocks:[{id:'p1',kind:'paragraph',text:'Original'}]},0);
 for(const id of ['f','doc'])save(d,{pin:c.assessmentPin(d,'p',id)});
 const next=structuredClone(d.documents[0]);next.blocks[0].text='Changed';c.commitDocument(d,next,1);
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,d)).model;
 const [file,doc]=copy.projects[3].assessments.map(x=>x.pin);
 assert.equal(c.fileVersion(c.lookup(copy,file.id).item,file.version).base64,'YWJj');
 assert.equal(c.documentVersion(c.lookup(copy,doc.id).item,doc.version).blocks[0].text,'Original');
});
test('copy and selective export remap or strip links across revisions; merge keeps local',()=>{
 const d=fixture(),pin=c.assessmentPin(d,'p','note-a'),r=save(d,{pin});save(d,{pin,...final},r);
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,d)).model.projects[3].assessments[0];
 for(const v of [copy,...copy.history]){assert.notEqual(v.pin.id,pin.id);assert.equal(v.pin.id,v.links[0]);}
 const only=c.selectWorkspace(d,{sections:['assessments'],includeLinked:false}).model.projects[0].assessments[0];
 for(const v of [only,...only.history]){assert.equal(v.pin,null);assert.equal(v.links.length,0);}
 assert.ok(!c.selectWorkspace(d,{folderIds:['a']}).model.projects[0].assessments);
 const incoming=structuredClone(d);incoming.projects[0].assessments[0].body='Conflict';
 const update=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,incoming,'update'));
 assert.ok(update.warnings.some(x=>x.includes('Sight')));assert.equal(update.model.projects[0].assessments[0].body,'Test');
});
