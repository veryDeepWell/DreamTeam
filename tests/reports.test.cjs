'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Project '+id,description:''});for(const [id,project,parentId] of [['a','p',''],['x','p','a'],['b','p',''],['other','q',''],['y','p','a'],['z','p','']])d.folders.push({id,project,...(parentId?{parentId}:{}),title:'Folder '+id,sprint:'',modules:['canvas'],canvasViewport:{x:10,y:20,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20,canvasLocked:true});assert.ok(c.validModel(d));return d;}

const dest=d=>c.makeFolderTargetPlan(d,'p','a');

test('batch validates the entire selection, tracks closure, reopen, tags and restore',()=>{
 const {d,report}=reports(),target=dest(d);
 const list=['a1','a2'].map(id=>c.reportCommit(d,target,{...report,id},0,'self','Created'));
 const refs=()=>d.folders[0].reports.map(({id,rev})=>({id,rev}));
 const apply=(op,data={})=>c.reportBatch(d,target,refs(),'self',op,data);
 const stale=refs();stale[1].rev=0;
 assert.throws(()=>c.reportBatch(d,target,stale,'self','archive',{}));
 assert.equal(list[0].rev,1);
 assert.throws(()=>apply('status',{status:'Закрыт'}));
 apply('status',{status:'Закрыт',outcome:'Исправлен'});
 assert.throws(()=>apply('status',{status:'В работе'}));
 apply('status',{status:'В работе',comment:'Regression'});
 apply('tags',{tags:'UI, UI, Core'});apply('tags',{tags:'UI',mode:'remove'});
 apply('owner',{owner:'self'});apply('archive');apply('restore');
 for(const r of d.folders[0].reports){
  assert.equal(r.status,'В работе');assert.equal(r.tags,'Core');assert.equal(r.owner,'self');
  assert.equal(r.history.length,7);assert.equal(r.archivedAt,undefined);
 }
 assert.ok(c.validModel(d));
});
test('folder views, rich text and embedded references survive round trip and project copy',()=>{
 const {d,schema,report}=reports(),target=dest(d);
 schema.fields=[{...schema.fields[0],kind:'rich',id:'details'}];
 c.reportSaveForm(d,target,'form',1,schema,true);
 const blocks=[{id:'p',kind:'paragraph',text:'[[note-a]]'},{id:'code',kind:'code',text:'[[note-a]]'}];
 const values={details:blocks};
 assert.equal(c.reportErrors(schema,{details:[{kind:'paragraph',text:' '}]}).size,1);
 assert.equal(c.reportBlocksValid([...blocks,blocks[0]]),false);
 assert.equal(c.reportBlocksValid([{id:'b',kind:'check',text:'Check'}]),false);
 c.reportCommit(d,target,{...report,version:2,context:'',values},0,'self','Created');
 const view={id:'v',name:'Open',columns:['owner','tags'],filter:{linked:'note-a',author:'self',sort:'title'},rev:0};
 c.reportSaveView(d,target,view);
 assert.throws(()=>c.reportSaveView(d,target,view));
 assert.throws(()=>c.reportSaveView(d,target,{...view,id:'another'}));
 assert.ok(c.validModel(c.packWorkspace(d)));
 const partial=c.selectWorkspace(d,{sections:['reports'],includeLinked:true}).model;
 assert.ok(partial.notes.some(n=>n.id==='note-a'));
 const imported=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,partial)).model;
 const folder=imported.folders.find(f=>f.project===imported.projects[3].id&&f.reports);
 const linked=folder.reportViews[0].filter.linked;
 assert.ok(linked&&linked!=='note-a');
 const copied=folder.reports[0].values.details;
 assert.ok(copied[0].text.includes(linked));assert.equal(copied[1].text,'[[note-a]]');
 const excluded=c.selectWorkspace(d,{sections:['reports'],includeLinked:false}).model.folders[0];
 assert.equal(excluded.reportViews[0].filter.linked,'');
 assert.ok(!excluded.reports[0].values.details[0].text.includes('[['));
 c.reportSaveView(d,target,{...view,rev:1},true);
 assert.equal(d.folders[0].reportViews.length,0);assert.equal(d.folders[0].reports.length,1);
});

function reports(){
 const d=fixture();d.folders[0].modules.push('reports');
 const field={id:'toggle',label:'Enabled',kind:'boolean',hint:'',initial:'',example:'',min:'',max:'',half:false,when:'',equals:'',required:true,options:[]};
 const schema={title:'Review',icon:'',description:'',fields:[field,{...field,id:'score',kind:'number',label:'Score',when:'toggle',equals:'true',min:'0',max:'10'}]};
 c.reportSaveForm(d,dest(d),'form',0,schema,true);
 const report={id:'entry',form:'form',version:1,draft:false,title:'QA',tags:'',task:'',context:'note-a',test:'',status:'Новый',outcome:'',owner:'',values:{toggle:'false',score:'-1'}};
 return {d,schema,report};
}
test('visible conditions, 0, false, mandatory checks and bounds',()=>{
 const {schema,report}=reports();
 assert.equal(c.reportErrors(schema,report.values).size,0);
 assert.equal(c.reportErrors(schema,{toggle:'true',score:'0'}).size,0);
 assert.equal(c.reportErrors(schema,{toggle:'true',score:'-1'}).size,1);
 assert.equal(c.reportErrors(schema,{toggle:'true',score:''}).size,1);
 schema.fields[0].kind='check';
 assert.equal(c.reportErrors(schema,{toggle:'na'}).size,1);
 assert.equal(c.reportErrors(schema,{toggle:'na','toggle:reason':'Skipped'}).size,0);
 schema.fields.reverse();assert.equal(c.reportSchemaOK(schema),false);
});
test('published forms are frozen, stale edits rejected, history survives copy and export',()=>{
 const {d,schema,report}=reports();
 const saved=c.reportCommit(d,dest(d),report,0,'self','Created');
 schema.fields[0].label='New label';
 c.reportSaveForm(d,dest(d),'form',1,schema,true);
 assert.equal(saved.schema.fields[0].label,'Enabled');
 assert.throws(()=>c.reportSaveForm(d,dest(d),'form',1,schema,true));
 assert.throws(()=>c.reportCommit(d,dest(d),report,0,'self',''));
 c.reportCommit(d,dest(d),{...saved,title:'Edited'},1,'self','Edit');
 assert.ok(c.validModel(d));assert.ok(c.validModel(c.packWorkspace(d)));
 const imported=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,d)).model;
 const row=imported.folders.find(f=>f.project===imported.projects[3].id&&f.reports).reports[0];
 assert.notEqual(row.context,'note-a');assert.ok(imported.notes.find(x=>x.id===row.context));
 assert.equal(row.history[0].title,'QA');
 assert.equal(c.selectWorkspace(d,{sections:['reports'],includeLinked:false}).model.folders[0].reports[0].context,'');
 assert.equal(c.selectWorkspace(d,{sections:['canvas']}).model.folders[0].reports,undefined);
});

