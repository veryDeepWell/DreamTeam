'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=vm.runInNewContext(fs.readFileSync('access.js','utf8')+';DTAccess');
const user='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222';
function fixture(){
 const p=A.defaults('game');
 p.people=[{id:user,roles:['guest','member']},{id:other,roles:['guest']}];
 return p;
}
const rule=(scope,key,v)=>({scope,values:{[key]:v}});
test('personal exceptions, role union, nearest scope and explicit administrator',()=>{
 const p=fixture(),path=['folder:f','tool:f:document','item:d'],key='document.edit';
 const check=()=>A.can(p,user,key,path);
 assert.ok(check());
 p.roles[0].rules=[rule('project',key,-1)];
 assert.ok(!check());
 p.roles[1].rules=[rule('folder:f',key,1)];
 p.roles[2].rules=[rule('item:d',key,-1)];
 assert.ok(check());
 p.roles[1].rules.push(rule('tool:f:document',key,-1));
 assert.ok(!check());
 p.people[0].rules=[rule('project',key,1)];
 assert.ok(check());
 p.people[0].rules.push(rule('item:d',key,-1));
 p.people[0].roles.push('lead');
 assert.ok(!check());
 p.roles[3].admin=true;
 assert.ok(check());
 assert.equal(A.can(p,user,'future.permission'),false);
 p.roles[0].admin=true;assert.throws(()=>A.validate([p]));
});
test('base is mandatory, unknown rights rejected and no access by default',()=>{
 const p=fixture();
 assert.equal(A.can(p,'unknown','project.read'),false);
 p.roles[0].allow.push('project.read');
 assert.equal(A.can(p,'unknown','project.read'),true);
 p.roles[0].allow.push('admin');assert.throws(()=>A.validate([p]));
 p.roles.shift();assert.throws(()=>A.validate([p]));
});
test('delegated administration protects senior, equal and self, including indirect changes',()=>{
 const p=fixture();p.roles[2].admin=true;
 const edit=fn=>{const next=structuredClone(p);fn(next);A.delegated(p,next,user);};
 edit(n=>n.roles[1].name='Junior');
 assert.throws(()=>edit(n=>n.roles[2].name='Equal'));
 assert.throws(()=>edit(n=>n.roles[3].allow=[]));
 assert.throws(()=>edit(n=>n.people[0].roles.push('lead')));
 assert.throws(()=>edit(n=>n.people[1].roles.push('member')));
 assert.throws(()=>edit(n=>n.roles.reverse()));
 assert.throws(()=>edit(n=>n.roles[0].allow.push('project.read')));
 p.people[1].roles=['member'];
 assert.throws(()=>edit(n=>n.people.pop()));
});
test('hidden document, private task and project tools survive permitted writes',()=>{
 const p=fixture();
 p.people[0].rules=[rule('item:secret','document.read',-1),rule('tool:f:task','task.read',-1),rule('project','questions.read',-1)];
 const db={projects:[{id:'game',questions:[{title:'secret question'}]}],folders:[{id:'f',project:'game'}],people:[],tasks:[{id:'t',folder:'f',links:[]}],documents:[{id:'secret',folder:'f',links:[]},{id:'public',folder:'f',links:['secret']}],messages:[],events:[],notes:[],files:[]};
 const view=A.projectView(db,[p],user);
 assert.ok(!JSON.stringify(view).includes('secret'));
 assert.equal(view.tasks.length,0);
 const edited=structuredClone(view);edited.documents[0].title='OK';
 A.check(view,edited,[p],user,'profile');
 const saved=A.merge(db,view,edited);
 assert.equal(saved.documents[0].id,'secret');
 assert.equal(saved.documents[1].links[0],'secret');
 assert.equal(saved.tasks.length,1);
 assert.equal(saved.projects[0].questions.length,1);
 edited.tasks.push({id:'new',folder:'f'});
 assert.throws(()=>A.check(view,edited,[p],user,'profile'));
});
