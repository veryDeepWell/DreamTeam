'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});
for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();d.projects.push({id:'p',title:'Project',description:''});d.folders.push({id:'f',project:'p',title:'Folder',sprint:'Sprint',modules:['documents','kanban']});d.tasks.push({id:'task',folder:'f',no:1,title:'Task',stage:'backlog',owner:'self',tag:'',due:'',body:'Task body',links:[],checks:[],comments:[]});return d;}
function draft(){return {id:'doc',folder:'f',title:'Spec',owner:'self',tags:['design'],links:[],blocks:[{id:'heading',kind:'h2',text:'Monetization',checked:false},{id:'paragraph',kind:'paragraph',text:'See [[task|Task]].',checked:false}]};}
test('block identities, author, timestamps and references survive updates and JSON',()=>{
 const d=fixture(),doc=c.commitDocument(d,draft(),0),created=doc.createdAt;
 assert.ok(c.validModel(d));const next=structuredClone(doc);next.blocks.reverse();next.blocks[1].text='Renamed';c.commitDocument(d,next,1);
 assert.equal(doc.revision,2);assert.equal(doc.createdAt,created);assert.equal(doc.blocks[1].id,'heading');
 const restored=c.upgradeWorkspace(JSON.parse(JSON.stringify(c.packWorkspace(d))));assert.ok(c.validModel(restored));assert.equal(restored.documents[0].blocks[1].id,'heading');
});
test('editing conflicts and deletion never overwrite the current version',()=>{
 const d=fixture(),doc=c.commitDocument(d,draft(),0);doc.revision=2;
 assert.throws(()=>c.commitDocument(d,{...draft(),title:'Old draft'},1));assert.equal(doc.title,'Spec');
 d.documents=[];assert.throws(()=>c.commitDocument(d,draft(),2));
});
test('wiki links resolve IDs, scoped names and block anchors; ambiguous and missing targets stay unresolved',()=>{
 const d=fixture();c.commitDocument(d,draft(),0);assert.equal(c.resolveWiki(d,'doc#heading').anchor,'heading');assert.equal(c.resolveWiki(d,'Spec#missing').missingAnchor,true);
 assert.equal(c.resolveWiki(d,'Task').item.id,'task');d.tasks.push({...d.tasks[0],id:'duplicate'});assert.equal(c.resolveWiki(d,'Task'),null);assert.equal(c.resolveWiki(d,'unknown'),null);
});
test('document export follows inline references and embeds, leaves code literal and prunes excluded references only in the copy',()=>{
 const d=fixture(),source=draft();source.blocks[1].text='![[task|Preview]] and `[[task|literal]]`';source.blocks.push({id:'code',kind:'code',text:'[[task|code]]'});c.commitDocument(d,source,0);
 assert.deepEqual(Array.from(c.objectLinks(d,d.documents[0])),['task']);
 const linked=c.selectWorkspace(d,{folderIds:['f'],sections:['documents'],includeLinked:true});assert.equal(linked.model.tasks.length,1);
 const plain=c.selectWorkspace(d,{folderIds:['f'],sections:['documents'],includeLinked:false}).model;
 assert.equal(plain.tasks.length,0);assert.equal(plain.documents[0].blocks[1].text,'Preview and `[[task|literal]]`');assert.equal(plain.documents[0].blocks[2].text,'[[task|code]]');assert.ok(d.documents[0].blocks[1].text.startsWith('![['));
});
test('Markdown preserves headings, fenced code, lists, checks, quotes and tables',()=>{
 const input='# Title\n\n## Heading\n\n- item\n\n2. numbered\n\n- [x] done\n\n> quote\n> second\n\n| A | B |\n| --- | --- |\n| 0 | 1 |\n\n````\n```\n[[literal]]\n````\n\n---';
 const blocks=c.markdownBlocks(input);assert.deepEqual(Array.from(blocks,b=>b.kind),['h1','h2','bullet','number','check','quote','table','code','divider']);assert.equal(blocks[4].checked,true);assert.equal(blocks[7].text,'```\n[[literal]]');
 const output=c.documentMarkdown({title:'Document',blocks}),roundTrip=c.markdownBlocks(output);assert.equal(roundTrip.find(b=>b.kind==='code').text,blocks[7].text);assert.equal(roundTrip.find(b=>b.kind==='check').checked,true);
});
test('old v2 and v3 snapshots without document collections remain readable',()=>{
 const old=fixture();delete old.documents;assert.ok(c.validModel(c.upgradeWorkspace(old)));
 const v3=c.packWorkspace(fixture());delete v3.workspace.projects[0].folders[0].data.documents;assert.ok(c.validModel(v3));assert.equal(c.upgradeWorkspace(v3).documents.length,0);
});
test('graph references include documents and their embedded dependencies in one export',()=>{
 const d=fixture();c.commitDocument(d,draft(),0);d.folders[0].graph=c.graphExample();d.folders[0].graph.nodes[0].links=['doc'];
 const result=c.selectWorkspace(d,{folderIds:['f'],sections:['graph'],includeLinked:true});assert.equal(result.model.documents.length,1);assert.equal(result.model.tasks.length,1);assert.ok(c.validModel(c.packWorkspace(result.model)));
});
test('malformed blocks, duplicate anchors and unknown authors are rejected',()=>{
 for(const change of [d=>d.blocks[0].kind='script',d=>d.blocks[0].id='bad"id',d=>d.blocks[1].id=d.blocks[0].id,d=>d.owner='missing',d=>d.tags=['tag','tag'],d=>d.blocks[0].text=null,d=>d.revision=0]){const data=fixture();c.commitDocument(data,draft(),0);change(data.documents[0]);assert.equal(c.validModel(data),false);}
});
