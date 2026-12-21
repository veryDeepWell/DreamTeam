'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js','review-model.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Project '+id,description:''});for(const [id,project,parentId] of [['a','p',''],['x','p','a'],['b','p',''],['other','q',''],['y','p','a'],['z','p','']])d.folders.push({id,project,...(parentId?{parentId}:{}),title:'Folder '+id,sprint:'',modules:['canvas'],canvasViewport:{x:10,y:20,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20,canvasLocked:true});assert.ok(c.validModel(d));return d;}
function ask(d){return c.changeQuestion(d,'p','self','create',{title:'Question',body:'',to:'',audience:'team',links:['note-a'],due:''});}
function record(d,info,fn){
 const prior=c.reviewSnapshot(d);fn();c.reviewCommit(info,prior,d,'self');return info.review;
}
test('read state is per event and profile even with overlapping snapshots',()=>{
 const d=fixture(),info={};
 const log=record(d,info,()=>d.notes[0].body='First');
 const visible=log.events.map(e=>e.id);
 record(d,info,()=>d.notes[0].body='Second');
 c.reviewUpdate(log,'self','read',visible,true);
 const unread=user=>c.reviewFilter(c.reviewRows(d,log,user,'p'),{mode:'unread'});
 assert.equal(unread('self').length,1);assert.equal(unread('alex').length,2);
 c.reviewUpdate(log,'self','later',[log.events[1].id],true);assert.equal(unread('self').length,0);
 assert.equal(c.reviewFilter(c.reviewRows(d,log,'self','p'),{mode:'later'}).length,1);
 assert.equal(c.reviewRows(d,log,'self','q').length,0);
});
test('camera noise ignored and deleted content purged including preferences',()=>{
 const d=fixture(),info={};record(d,info,()=>d.folders[0].canvasViewport.x++);
 assert.equal(info.review,undefined);
 const log=record(d,info,()=>d.notes[0].body='Private');
 assert.ok(!JSON.stringify(log).includes('Private'));
 c.reviewUpdate(log,'self','watch',[log.events[0].key],true);
 record(d,info,()=>d.notes[0].deletedAt=1);
 assert.equal(log.events.length,0);assert.equal(log.profiles[0].watch.length,0);
});
test('area follows direction, depth, cycles and project boundary',()=>{
 const d=fixture(),key=id=>c.reviewKey('note','note-'+id);
 d.notes[0].links=['note-b'];d.notes[2].links=['note-x'];d.notes[1].links=['note-a'];
 const graph=c.reviewGraph(c.reviewObjects(d),'p');
 const area=(direction,depth)=>Array.from(c.reviewArea(graph,{key:key('a'),direction,depth}));
 assert.deepEqual(area('out',1),[key('b')]);
 assert.deepEqual(area('out',3),[key('b'),key('x')]);
 assert.ok(!area('both',3).includes(key('other')));
 const info={};const log=record(d,info,()=>d.notes[1].body='Changed');
 log.profiles.push({...c.reviewProfile(log,'self'),areas:[{key:key('a'),direction:'out',depth:2}]});
 assert.equal(c.reviewFilter(c.reviewRows(d,log,'self','p'),{focus:'watch',change:'Описание'}).length,1);
 d.notes[2].links=[];assert.equal(c.reviewFilter(c.reviewRows(d,log,'self','p'),{focus:'watch'}).length,0);
});
test('team question needs a response until the user answers',()=>{
 const d=fixture(),info={};d.people.push({id:'alex',name:'Alex',initials:'A',tone:'blue'});
 let q;const log=record(d,info,()=>q=ask(d));
 const needs=()=>c.reviewFilter(c.reviewRows(d,log,'alex','p'),{focus:'needs'});
 assert.equal(needs().length,1);
 record(d,info,()=>c.changeQuestion(d,'p','alex','reply',{id:q.id,text:'Yes'}));
 assert.equal(needs().length,0);assert.equal(log.events[1].answer,q.answers[0].id);
});
test('related versions, mentions, filters and source muting',()=>{
 const d=fixture(),info={};d.tasks.push({id:'t',folder:'a',owner:'self',links:['f']});
 const log=record(d,info,()=>{d.files.push({id:'f',folder:'a',versionId:'v1'});d.messages.push({id:'m',folder:'a',mentions:['self']});});
 record(d,info,()=>d.files[0].versionId='v2');
 const rows=()=>c.reviewRows(d,log,'self','p');
 assert.equal(c.reviewFilter(rows(),{focus:'versions'})[0].event.version,'v2');
 assert.equal(c.reviewFilter(rows(),{focus:'important'}).length,1);
 c.reviewUpdate(log,'self','mute',[c.reviewKey('file','f')],true);
 assert.equal(c.reviewFilter(rows(),{mode:'muted'}).length,2);
 assert.equal(c.reviewFilter(rows(),{since:Date.now()+5000}).length,0);
});
