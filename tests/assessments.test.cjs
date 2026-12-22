'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Project '+id,description:''});for(const [id,project,parentId] of [['a','p',''],['x','p','a'],['b','p',''],['other','q',''],['y','p','a'],['z','p','']])d.folders.push({id,project,...(parentId?{parentId}:{}),title:'Folder '+id,sprint:'',modules:['canvas'],canvasViewport:{x:10,y:20,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20,canvasLocked:true});assert.ok(c.validModel(d));return d;}
const target=d=>c.makeFolderTargetPlan(d,'p');
const base={kind:'assumption',title:'Sight',body:'Test',method:'Run',owner:'self',condition:'',due:'',evidence:'',source:'',result:'',state:'open',rating:null,pin:null,links:[]};
const final={state:'confirmed',evidence:'Test passed',source:'Report 1',result:'OK'};
const risk=d=>({kind:'risk',rating:{scales:c.riskScales(d.projects[0]),probability:1,impact:1}});
const save=(d,data={},old)=>c.saveAssessment(d,target(d),'self',{...base,...data},old?.id,old?.history.length);
const trial={build:'Control',variant:'Alternative',metric:'Latency',unit:'ms',environment:'Test',a:[0,0],b:[2,4,1],limit:2,direction:'max',comment:''};

test('catalog cycles rejected, bug and pinned evidence survive copy and selective export',()=>{
 const d=fixture(),p=d.projects[0];
 p.qaCatalog=[{id:'a',parent:'',title:'Root'},{id:'b',parent:'a',title:'Child'}];
 assert.equal(c.validModel(d),true);p.qaCatalog[0].parent='b';assert.equal(c.validModel(d),false);
 p.qaCatalog[0].parent='';
 d.files.push({id:'doc',folder:'a',title:'evidence.txt',mime:'text/plain',base64:'YQ==',size:1,links:[],versionId:'v1',versionOwner:'self',versionAt:1,versions:[],fileRevision:1,versionReason:'Upload'});
 const files=[{fileId:'doc',versionId:'v1'}],r=save(d,{spec:{catalog:'b',data:'',priority:'High',environment:'Lobby',files,steps:[]}});
 const run={id:'batch',revision:0,actor:'self',owner:'self',at:10,title:'Smoke',build:'v1',environment:'Test',state:'running',due:'',reason:'',cases:[c.qaSnapshot(r)]};
 p.testRuns=[run];
 c.qaChange(p,'batch',0,'self','record',{index:0,step:0,status:'fail',comment:'oops',evidence:'',files});
 const create=fields=>c.qaLinkBug(d,'p','batch',run.revision,[0,0,0],{title:'Bug',body:'Steps',links:['doc'],files,folder:'a',actor:'self',owner:'',...fields});
 assert.throws(()=>create({folder:'other'}));
 const task=create();assert.throws(()=>create({existing:task.id}));
 c.qaChange(p,'batch',run.revision,'self','record',{index:0,step:0,status:'pass',comment:'fixed',evidence:''});
 assert.throws(()=>c.qaLinkBug(d,'p','batch',run.revision,[0,0,1],{existing:task.id}));
 assert.ok(c.validModel(d));
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,d)).model;
 const cloned=copy.projects[3],a=cloned.testRuns[0].cases[0].steps[0].attempts[0];
 assert.equal(a.reports[0].task,a.bugs[0]);assert.equal(a.reports[0].files[0].versionId,a.files[0].versionId);
 assert.notEqual(a.files[0].fileId,'doc');assert.notEqual(a.bugs[0],task.id);
 assert.ok(c.fileVersion(copy.files.find(f=>f.id===a.files[0].fileId),a.files[0].versionId));
 assert.equal(cloned.assessments[0].spec.files[0].fileId,a.files[0].fileId);
 assert.ok(copy.tasks.find(t=>t.id===a.bugs[0]).links.includes(a.files[0].fileId));
 const partial=c.selectWorkspace(d,{sections:['assessments'],includeLinked:false}).model.projects[0];
 assert.equal(partial.assessments[0].spec.files.length,0);
 assert.equal(partial.testRuns[0].cases[0].steps[0].attempts[0].bugs.length,0);
});


test('batch snapshots survive edits, retries, overrides and project copies',()=>{
 const d=fixture(),p=d.projects[0],r=save(d,{spec:{data:'a',priority:'High',environment:'Lobby',steps:[{id:'one',action:'Walk',expected:'Seen',note:'',attachment:''}]}}),second=save(d);
 const run={id:'batch',revision:0,actor:'self',owner:'self',at:10,title:'Smoke',build:'v1',environment:'Test',state:'draft',due:'',reason:'',cases:[r,second].map(c.qaSnapshot)};
 p.testRuns=[run];
 const change=(action,fields)=>c.qaChange(p,'batch',run.revision,'self',action,fields);
 change('start');
 save(d,{title:'Changed'},r);assert.equal(run.cases[0].title,'Sight');
 assert.throws(()=>c.qaChange(p,'batch',0,'self','cancel'));
 const record=status=>change('record',{index:0,step:0,status,comment:'',evidence:'issue'});
 assert.throws(()=>record('blocked'));record('fail');
 assert.throws(()=>change('override',{index:0,status:'pass',comment:'manual'}));
 record('pass');change('override',{index:0,status:'blocked',comment:'review'});
 assert.equal(c.qaOutcome(run.cases[0]),'blocked');
 record('pass');assert.equal(c.qaOutcome(run.cases[0]),'pass');
 assert.throws(()=>change('finish'));change('finish',{reason:'Timeout'});
 assert.throws(()=>record('pass'));assert.ok(c.validModel(d));
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,d)).model;
 assert.ok(c.validModel(copy));assert.equal(copy.projects[3].testRuns[0].cases[0].steps[0].attempts.length,3);
 assert.equal(c.selectWorkspace(d,{sections:[]}).model.projects[0].testRuns,undefined);
 run.cases[0].steps[0].attempts[0].status='oops';assert.equal(c.validModel(d),false);
});
test('metric CSV and JSON preserve decimal values, reject partial datasets',()=>{
 const env=vm.createContext({document:{addEventListener(){}}});
 for(const name of ['model.js','trials.js','qa.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8'),env);
 const csv='build;metric;unit;environment;a\nv1;FPS;fps;"room;1";30,5 40';
 assert.equal(env.qaParse(csv,false)[0].a[0],30.5);
 assert.equal(env.qaParse(JSON.stringify([trial]),true)[0].b[1],4);
 assert.throws(()=>env.qaParse(csv,true));
 assert.throws(()=>env.qaParse(csv+'\nv2;FPS;fps;room;bad',false));
});

test('A/B run freezes scenario and values, zero baseline has no relative delta',()=>{
 const d=fixture(),r=save(d,{mode:'ab'}),run=c.appendTrial(d,target(d),'self',r.id,0,trial);
 const analysis=c.testAnalysis(run);
 assert.equal(analysis.percent,null);assert.equal(analysis.passA,true);assert.equal(analysis.passB,false);
 assert.equal(analysis.b.median,2);assert.equal(analysis.b.p95,4);assert.equal(analysis.delta,7/3);
 const next=save(d,{mode:'stress',method:'Updated'},r);
 assert.equal(next.trials[0].method,'Run');assert.equal(next.trials[0].mode,'ab');
 assert.throws(()=>c.appendTrial(d,target(d),'self',r.id,0,trial));
 assert.ok(c.validModel(c.packWorkspace(d)));
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,d)).model.projects[3];
 assert.equal(copy.assessments[0].trials[0].id,run.id);
});
test('invalid samples and incomplete A/B variants never append; single series handles negative values',()=>{
 const d=fixture(),r=save(d,{mode:'ab'});
 for(const change of [{b:[]},{a:[Infinity]},{a:[null]},{variant:trial.build},{limit:NaN}]){
  assert.throws(()=>c.appendTrial(d,target(d),'self',r.id,0,{...trial,...change}));
 }
 assert.equal(r.trials,undefined);
 const stress=save(d,{mode:'stress'}),run=c.appendTrial(d,target(d),'self',stress.id,0,{...trial,variant:'',a:[-3,1],b:[]});
 assert.equal(c.testAnalysis(run).a.median,-1);assert.equal(c.testAnalysis(run).b,null);
 run.a=[];assert.equal(c.validModel(d),false);
});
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
