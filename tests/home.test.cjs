'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
test('explicit project roster is optional, unique and restricted to workspace profiles',()=>{
 const d=c.seed(),p={id:'p',title:'Project',description:''};d.projects.push(p);
 assert.ok(c.validModel(d));
 for(const roster of [[],['self']]){
  p.participantIds=roster;assert.ok(c.validModel(d));
  assert.deepEqual(Array.from(c.unpackWorkspace(c.packWorkspace(d)).projects[0].participantIds),roster);
 }
 for(const invalid of [['self','self'],['unknown'],null,'self']){
  p.participantIds=invalid;assert.equal(c.validModel(d),false);
 }
});
test('copy remaps a colliding profile, update preserves local team',()=>{
 const d=c.seed();d.projects.push({id:'p',title:'Project',description:'',participantIds:[]});
 const incoming=structuredClone(d);incoming.people[0].name='Other';incoming.projects[0].participantIds=['self'];
 const built=mode=>c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,incoming,mode)).model;
 const copy=built('copy'),id=copy.projects[1].participantIds[0];
 assert.notEqual(id,'self');assert.equal(copy.people.find(x=>x.id===id).name,'Other');
 assert.equal(built('update').projects[0].participantIds.length,0);
});
