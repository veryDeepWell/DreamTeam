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
test('variables are filtered with their history and require explicit edit rights',()=>{
 const p=fixture(),v={id:'v',value:'secret',history:[{value:'old'}]};
 const db={projects:[{id:'game',variables:[v]}],folders:[],people:[],tasks:[],documents:[],messages:[],events:[],notes:[],files:[]};
 p.people[0].rules=[rule('project','variables.read',-1)];
 assert.equal(A.projectView(db,[p],user).projects[0].variables,undefined);
 p.people[0].rules=[{scope:'project',values:{'variables.read':1,'variables.edit':-1}}];
 const view=A.projectView(db,[p],user),edited=structuredClone(view);
 edited.projects[0].variables[0].value='new';
 assert.throws(()=>A.check(view,edited,[p],user,'profile'));
 p.people[0].rules[0].values['variables.edit']=1;
 A.check(view,edited,[p],user,'profile');
 p.people[0].rules[0].values['item.delete']=-1;
 edited.projects[0].variables[0].removed=true;
 assert.throws(()=>A.check(view,edited,[p],user,'profile'));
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
test('two independent protected tags narrow access and cannot be stripped by editing ordinary tags',()=>{
 const p=fixture(),path=['folder:f','tool:f:document','item:d'];
 p.tags=[{id:'a',name:'A',items:['d']},{id:'b',name:'B',items:['d']}];
 p.people[0].rules=[rule('tag:a','tag.access',1)];
 assert.equal(A.can(p,user,'document.read',path),false);
 p.people[0].rules.push(rule('tag:b','tag.access',1));
 assert.equal(A.can(p,user,'document.read',path),true);
 p.people[0].rules.push(rule('item:d','document.read',-1));
 assert.equal(A.can(p,user,'document.read',path),false);
 p.roles[2].admin=true;
 assert.equal(A.can(p,user,'document.read',path),true);
});
test('closed folder grants only an isolated document, without neighbours or path',()=>{
 const p=fixture();
 p.closed=['folder:f'];
 p.people[0].rules=[rule('item:d','document.read',1)];
 const db={projects:[{id:'game',title:'Game'}],folders:[{id:'f',project:'game',title:'Private'}],people:[],tasks:[],notes:[],files:[],messages:[],events:[],
  documents:['d','hidden'].map(id=>({id,folder:'f',title:id,blocks:[{kind:'text',text:'Hi',id:'secret'}],links:['other']}))};
 assert.equal(A.projectView(db,[p],user).folders.length,0);
 assert.equal(JSON.stringify(A.guestDocs(db,[p],user)),'[{"title":"d","blocks":[{"kind":"text","text":"Hi"}]}]');
});
test('file payload and document history stay on server without explicit rights',()=>{
 const p=fixture(),db={projects:[{id:'game'}],folders:[{id:'f',project:'game'}],tasks:[],notes:[],events:[],messages:[],people:[],
  documents:[{id:'d',folder:'f',title:'D',links:[],history:[{title:'Secret'}]}],
  files:[{id:'file',title:'File',folder:'f',links:[],base64:'Secret',versions:[{base64:'Secret'}]}]};
 const view=A.projectView(db,[p],other);
 assert.ok(!JSON.stringify(view).includes('Secret'));
 assert.ok(view.files[0].restricted);
 const saved=A.merge(db,view,structuredClone(view));
 assert.equal(saved.files[0].base64,'Secret');
 assert.equal(saved.documents[0].history.length,1);
});
test('ordinary role manager cannot delegate an absent or locally denied permission',()=>{
 const p=fixture();
 p.roles[2].allow.push('project.manage_roles');
 const update=()=>{const next=structuredClone(p);next.roles[1].allow.push('document.edit');return next;};
 A.delegated(p,update(),user);
 p.people[0].rules=[rule('item:d','document.edit',-1)];
 assert.throws(()=>A.delegated(p,update(),user));
 const admin=update();admin.roles[1].admin=true;
 assert.throws(()=>A.delegated(p,admin,user));
});
test('private block is removed with history and cannot be overwritten from a partial copy',()=>{
 const p=fixture();
 p.people[0].rules=[rule('block:d:hidden','document.read',-1)];
 const db={projects:[{id:'game'}],folders:[{id:'f',project:'game'}],tasks:[],notes:[],events:[],messages:[],people:[],files:[],
  documents:[{id:'d',folder:'f',title:'D',links:[],blocks:[{id:'one',text:'Hi'},{id:'hidden',text:'Secret'}],history:[{blocks:[{id:'hidden',text:'Secret'}]}]}]};
 const view=A.projectView(db,[p],user);
 assert.ok(!JSON.stringify(view).includes('Secret'));
 assert.equal(view.documents[0].blocks.length,1);
 const next=structuredClone(view);next.documents[0].title='other';
 assert.throws(()=>A.check(view,next,[p],user,'profile'));
});
test('moving an item may not grant a neighbour access through the destination',()=>{
 const p=fixture();
 p.people[1].rules=[rule('folder:a','task.read',-1)];
 const before={folders:[{id:'a',project:'game'},{id:'b',project:'game'}],tasks:[{id:'t',folder:'a'}],documents:[],messages:[],notes:[],events:[],files:[]};
 const after=structuredClone(before);after.tasks[0].folder='b';
 assert.throws(()=>A.checkMoves(before,after,[p],[user,other]));
 p.people[1].rules=[];
 A.checkMoves(before,after,[p],[user,other]);
});

test('guarded workspace owner can still invite a new profile and rename the team',()=>{
 const db={teamName:'A',people:[{id:'self'}],projects:[],folders:[]};
 for(const k of Object.keys(A.types))db[k]=[];
 const next={...db,teamName:'B',people:[...db.people,{id:'new'}]};
 assert.throws(()=>A.check(db,next,[],other,'self'));
 assert.throws(()=>A.check(db,{...next,teamName:'A'},[],other,'self'));
 A.check(db,next,[],user,'self',true);
 assert.equal(A.merge(db,db,next).teamName,'B');
 assert.throws(()=>A.check(next,db,[],user,'self',true));
});

test('test catalogs and runs inherit assessment visibility and survive unrelated edits',()=>{
 const p=fixture();
 p.people[0].rules=[rule('project','assessments.read',-1)];
 const db={projects:[{id:'game',qaCatalog:[{id:'c',title:'secret'}],testRuns:[{id:'r',title:'secret'}]}],
  folders:[{id:'f',project:'game'}],people:[],tasks:[{id:'t',folder:'f',links:[]}],documents:[],messages:[],events:[],notes:[],files:[]};
 const view=A.projectView(db,[p],user);
 assert.ok(!JSON.stringify(view).includes('secret'));
 const edited=structuredClone(view);
 edited.tasks[0].title='OK';
 A.check(view,edited,[p],user,'profile');
 assert.deepEqual(A.merge(db,view,edited).projects[0],db.projects[0]);
 edited.projects[0].testRuns=[{id:'r'}];
 assert.throws(()=>A.check(view,edited,[p],user,'profile'));
});
