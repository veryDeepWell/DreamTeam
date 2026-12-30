'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{PGlite}=require('@electric-sql/pglite');
const source=require('../scripts/build-access.cjs');
(async()=>{
 assert.equal(fs.readFileSync('supabase/functions/dreamteam-access/index.ts','utf8').replaceAll('\r\n','\n'),source);
 const script=source.replace('Deno.serve(accessRequest);','export {DTAccess,accessAction,accessLoad,seed,validModel,syncParts,accessDigest};');
 const {DTAccess:A,accessAction,accessLoad,seed,validModel,syncParts:S,accessDigest:hashPart}=await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'));
 const db=new PGlite(),owner='11111111-1111-1111-1111-111111111111',peer='22222222-2222-2222-2222-222222222222';
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 insert into auth.users(id) values ('${owner}'),('${peer}');
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated;`);
 for(const f of ['setup','team','mcp','invites','access','access','access-v2','access-v2','sync-head','sync-head','codex','codex','proposals','proposals'])await db.exec(fs.readFileSync('supabase/'+f+'.sql','utf8'));
 const model=seed();
 model.people.push({id:'m',name:'Max',initials:'M',tone:'blue'});
 for(const id of ['a','b']){
  model.projects.push({id,title:'Project '+id,description:''});
  model.projects.at(-1).questions=[{id:'q'+id,title:'Question '+id,body:'Context',owner:'self',at:10,due:'',audience:'project',to:'',answers:[],history:[],links:[]}];
  model.folders.push({id:'f'+id,title:'Folder',project:id,sprint:''});
  model.tasks.push({id:'t'+id,title:'Task',no:id==='a'?1:2,folder:'f'+id,stage:'backlog',owner:'self',body:'Initial',tag:'',due:'',cover:'',links:[],checks:[],comments:[]});
  model.documents.push({id:'d'+id,title:'Doc',folder:'f'+id,owner:'self',blocks:[{id:'block',kind:'paragraph',text:'Old'}],createdAt:1,updatedAt:1,revision:1,links:[],tags:[]});
  model.files.push({id:'file'+id,title:'File',folder:'f'+id,links:[],size:3,mime:'text/plain',base64:'YWJj'});
  model.notes.push({id:'n'+id,title:'Note',folder:'f'+id,body:'Content '+id,links:[],color:'mint',x:10,y:20});
 }
 assert.ok(validModel(model));
 const chunk=require('node:zlib').gzipSync(JSON.stringify(model)).toString('base64'),hash=require('node:crypto').createHash('sha256').update(chunk).digest('hex');
 await db.query('insert into dt_private.heads(owner,revision,parts) values($1,1,$2)',[owner,[hash]]);
 await db.query('insert into dt_private.parts values($1,$2,$3)',[owner,hash,chunk]);
 await db.query("insert into dt_private.members values($1,$2,'m','Team')",[owner,peer]);
 const as=(role,sql,args,uid=peer)=>db.transaction(async tx=>{
  await tx.exec(`set local role ${role};set local request.jwt.claim.sub='${uid}'`);
  return (await tx.query(sql,args)).rows[0].v;
 });
 const rpc=actor=>(action,a={})=>as('service_role','select public.dt_access_gateway($1,$2,$3,$4,$5,$6,$7,$8) v',[actor,owner,action,a.epoch||0,a.expected||0,a.keys||[],JSON.stringify(a.chunks||{}),JSON.stringify(a.policy||null)]);
 const ownerHead=revision=>as('authenticated',"select public.dt_workspace('head',$1) v",[revision],owner);
 assert.deepEqual(await ownerHead(1),{revision:1});
 assert.deepEqual((await ownerHead(0)).parts,[hash]);
 assert.deepEqual((await ownerHead(2)).parts,[hash]);
 const run=(actor,args)=>accessAction(actor,{space:owner,...args},rpc(actor));
 const team=action=>as('authenticated','select public.dt_team($1,$2) v',[action,owner]);
 const {token}=await as('authenticated',"select public.dt_mcp_key($1,'issue') v",[owner]);
 assert.equal((await team('head')).parts[0],hash);
 const p=A.defaults('a');p.people.push({id:peer,roles:['member']});
 assert.equal(await run(owner,{action:'save',version:0,policy:[p]}),1);
 await assert.rejects(run(owner,{action:'save',version:0,policy:[p]}),/CONFLICT/);
 assert.equal((await team('head')).access,1);
 for(const action of ['read','put','publish'])await assert.rejects(team(action),/DENIED/);
 await assert.rejects(as('authenticated',"select public.dt_access_gateway($1,$1,'context') v",[owner]),/permission denied/);
 await assert.rejects(as('anon','select public.dt_mcp_read($1) v',[token]),/DENIED/);
 const emptyMcp=await run(peer,{action:'mcp',version:1,revision:1});
 assert.equal(emptyMcp.model.projects.length,0);
 const {model:view}=await run(peer,{action:'view',version:1,revision:1});
 assert.deepEqual(view.projects.map(x=>x.id),['a']);
 // Cache hits still require the current head. Never use another workspace's cached parts.
 const loads=[];
 const counted=(action,a)=>{loads.push(action);return rpc(peer)(action,{...a,epoch:1});};
 await accessLoad(counted,1,null,owner);
 assert.deepEqual(loads,['head']);
 await assert.rejects(accessLoad((action)=>action==='head'?{revision:1,parts:[hash]}:{},1,null,peer),/DT_CONFLICT/);
 await assert.rejects(accessLoad(counted,2,null,owner),/DT_CONFLICT/);
 const write=model=>run(peer,{action:'write',version:1,revision:1,model});
 await assert.rejects(write(model));
 const forged=structuredClone(view);forged.projects[0].title='No';await assert.rejects(write(forged));
 {
 const base=await S.index(view,hashPart),hidden=await S.index(model,hashPart);
 const patchFor=async next=>S.diff(await S.index(next,hashPart),base.keys);
 const send=patch=>run(peer,{action:'write',version:1,revision:1,patch,transfer:1});
 await assert.rejects(send(await patchFor(forged)),/Нет разрешения/);
 const impossible=hidden.keys.find(key=>!base.chunks.has(key));
 assert.deepEqual(await send({keys:[impossible],parts:[]}),{missing:[impossible]});
 const unchanged=await run(peer,{action:'view',version:1,revision:1,transfer:1,known:base.keys});
 assert.deepEqual(S.expand(unchanged.patch,base.keys),{keys:base.keys,parts:[]});
 assert.ok(!JSON.stringify(unchanged).includes(impossible));
 view.notes[0].body='Edited';
 const patch=await patchFor(view);
 assert.equal(patch.parts.length,1);
 assert.equal(await send(patch),2);
 await assert.rejects(send(patch),/CONFLICT/);
 const delta=await run(peer,{action:'view',version:1,revision:2,transfer:1,known:base.keys});
 assert.ok(!JSON.stringify(delta).includes('Content b'));
 assert.deepEqual(await S.apply(base,S.expand(delta.patch,base.keys),hashPart),view);
 }
 const full=await accessLoad((action,a)=>rpc(peer)(action,{...a,epoch:1}),2);
 assert.deepEqual(full.db.notes.map(x=>x.body),['Edited','Content b']);
 const act=(actor,action,version,extra={})=>accessAction(actor,{action,version,project:'a',space:owner,...extra},rpc(actor),true);
 await assert.rejects(run(owner,{action:'offer',version:1,project:'a',recipient:peer}),/DENIED/);
 await act(owner,'offer',1,{recipient:peer});
 const {ticket}=(await act(peer,'offers',1))[0];
 await assert.rejects(act(owner,'accept',1,{ticket}),/DENIED/);
 assert.equal(await act(peer,'accept',1,{ticket}),2);
 assert.equal((await act(peer,'audit',2))[0].after.ownerId,peer);
 await assert.rejects(act(owner,'audit',2),/DENIED/);
 const resolved=await as('service_role','select public.dt_access_token($1) v',[token]);
 assert.equal(resolved.actor,peer);assert.equal(resolved.version,2);
 const mcp=await act(peer,'mcp',2,{revision:2});
 assert.deepEqual(mcp.model.projects.map(p=>p.id),['a']);
 const forgedOwnership=(await act(peer,'settings',2)).policy;
 forgedOwnership[0].ownerId=owner;
 await assert.rejects(act(peer,'save',2,{policy:forgedOwnership}),/DENIED/);
 await assert.rejects(act(peer,'accept',2,{ticket}));
 await assert.rejects(db.exec('delete from dt_private.members'),/DT_OWNER/);
 assert.equal((await act(peer,'settings',2)).policy[0].ownerId,peer);
 assert.equal((await act(peer,'settings',2)).policy[0].createdBy,owner);
 assert.equal((await act(owner,'view',2,{revision:2})).model.projects.some(p=>p.id==='a'),false);
 await assert.rejects(as('authenticated',"select public.dt_workspace('read') v",[],owner),/DENIED/);
 await assert.rejects(as('authenticated',"select public.dt_team('read') v",[],owner),/DENIED/);
 await assert.rejects(as('authenticated','select payload v from dt_private.parts',[],owner),/permission denied/);
 assert.equal((await as('authenticated',"select public.dt_workspace('head') v",[],owner)).access,2);
 const owned=(await act(peer,'settings',2)).policy[0];
 owned.people.push({id:owner,roles:['guest']});
 await act(peer,'save',2,{policy:[owned]});
 await act(peer,'offer',3,{recipient:owner});
 const returned=(await act(owner,'offers',3))[0].ticket;
 await act(owner,'accept',3,{ticket:returned});
 const created=await act(owner,'create',4,{revision:2,title:'Added',description:'',firstFolder:'Start'});
 assert.ok((await act(owner,'view',4,{revision:3})).model.projects.some(p=>p.id===created.id));
 await db.exec('delete from dt_private.members');
 assert.deepEqual((await rpc(owner)('context')).policy[0].people,[]);
 await assert.rejects(run(peer,{action:'view',version:1,revision:2}),/DENIED/);
 const bridge=(action,args)=>['codex','proposals'].includes(action)?as('service_role','select public.dt_'+action+'($1,$2,$3,$4) v',[owner,owner,args.op,JSON.stringify(args.opts)]):rpc(owner)(action,args);
 const codex=(action,params={},credential=null)=>accessAction(owner,{space:owner,action:'codex-'+action,project:'a',role:'member',...params},bridge,false,credential);
 const lookup=async token=>({...await as('service_role',"select public.dt_codex(null,null,'lookup',$1) v",[JSON.stringify({token})]),token});
 await assert.rejects(as('authenticated',"select public.dt_codex($1,$1,'list','{}') v",[owner]),/permission denied/);
 const readOnly=await lookup((await codex('issue',{suggest:false})).token);
 const change={project:'a',kind:'answer',id:'qa',text:'Approved answer',revision:3};
 await assert.rejects(codex('propose',{change},readOnly),/DENIED/);
 const grant=await lookup((await codex('issue',{suggest:true})).token);
 await assert.rejects(lookup(readOnly.token),/DENIED/);
 await assert.rejects(as('anon','select public.dt_mcp_read($1) v',[grant.token]),/DENIED/);
 assert.deepEqual((await codex('read',{},grant)).model.projects.map(x=>x.id),['a']);
 await assert.rejects(codex('propose',{change:{...change,id:'qb'}},grant),/DENIED/);
 await assert.rejects(codex('propose',{change:{...change,kind:'delete'}},grant),/INVALID/);
 const first=await codex('propose',{change},grant);
 assert.equal((await codex('queue'))[0].change.text,change.text);
 assert.equal((await codex('read',{},grant)).model.projects[0].questions[0].answers.length,0);
 await codex('reject',{ticket:first.ticket});
 await assert.rejects(codex('approve',{ticket:first.ticket}),/CONFLICT/);
 const second=await codex('propose',{change},grant);
 const stale=await codex('propose',{change:{...change,text:'Outdated'}},grant);
 await assert.rejects(codex('approve',{ticket:second.ticket},grant),/DENIED/);
 assert.equal(await codex('approve',{ticket:second.ticket}),4);
 await assert.rejects(codex('approve',{ticket:second.ticket}),/CONFLICT/);
 await assert.rejects(codex('approve',{ticket:stale.ticket}),/CONFLICT/);
 assert.equal((await codex('read',{},grant)).model.projects[0].questions[0].answers[0].text,change.text);
 const doc=await codex('propose',{change:{project:'a',kind:'document_block',id:'da',block:0,text:'Text',revision:4}},grant);
 assert.equal(await codex('approve',{ticket:doc.ticket}),5);
 const task=await codex('propose',{change:{project:'a',kind:'task_title',id:'ta',text:'New task',revision:5}},grant);
 assert.equal(await codex('approve',{ticket:task.ticket}),6);
 const after=await codex('read',{},grant);
 assert.equal(after.model.documents[0].blocks[0].text,'Text');
 assert.equal(after.model.tasks[0].title,'New task');
 await codex('revoke');await assert.rejects(lookup(grant.token),/DENIED/);
 await db.query("insert into dt_private.members values($1,$2,'m','Team')",[owner,peer]);
 const context=await rpc(owner)('context'),limited=A.defaults('a');
 limited.people.push({id:peer,roles:['guest'],rules:[{scope:'project',values:{'project.mcp':1,'task.read':-1}}]});
 const epoch=await run(owner,{action:'save',version:context.version,policy:[limited]});
 const peerBridge=(action,args)=>['codex','proposals'].includes(action)?as('service_role','select public.dt_'+action+'($1,$2,$3,$4) v',[peer,owner,args.op,JSON.stringify(args.opts)]):rpc(peer)(action,args);
 const peerKey=(action,params={},credential=null)=>accessAction(peer,{space:owner,action:'codex-'+action,project:'a',role:'member',...params},peerBridge,false,credential);
 const restricted=await lookup((await peerKey('issue',{suggest:true})).token);
 const subset=(await peerKey('read',{},restricted)).model;
 assert.equal(subset.tasks.length,0);
 assert.equal((await peerKey('read',{catalog:{project:'a',kind:'task'}},restricted)).total,0);
 await assert.rejects(peerKey('read',{catalog:{project:'a',kind:'task',id:'ta'}},restricted),/DENIED/);
 assert.equal(subset.projects[0].questions.length,1);
 await assert.rejects(peerKey('propose',{change:{...change,revision:6}},restricted),/DENIED/);
 limited.people[0].rules=[];
 await run(owner,{action:'save',version:epoch,policy:[limited]});
 await assert.rejects(peerKey('read',{},await lookup(restricted.token)),/DENIED/);
 await assert.rejects(as('authenticated',"select public.dt_proposals($1,$1,'list','{}') v",[owner]),/permission denied/);
 limited.people[0].roles=['member'];
 limited.roles.find(r=>r.id==='member').allow.push('project.propose','project.review');
 const version=await run(owner,{action:'save',version:(await rpc(owner)('context')).version,policy:[limited]});
 const request=(user,op,params={})=>accessAction(user,{space:owner,project:'a',action:'proposal-'+op,...params},user===peer?peerBridge:bridge);
 const current=(await run(peer,{action:'view',version,revision:6})).model;
 const next=structuredClone(current);
 next.tasks[0].body='Human review';
 next.projects[0].questions[0].title='Review question';
 const patch=A.delta(current,next,'a');
 assert.deepEqual(A.replay(current,'a',patch),next);
 await assert.rejects(run(peer,{action:'write',version,revision:6,model:next}),/DENIED/);
 await assert.rejects(request(peer,'submit',{project:'b',patch}),/DENIED/);
 const proposal=await request(peer,'submit',{patch});
 const duplicate=await request(peer,'submit',{patch});
 assert.equal((await request(peer,'list')).review,false);
 assert.equal((await request(owner,'list')).rows.length,2);
 assert.deepEqual((await request(owner,'preview',proposal)).patch,patch);
 assert.equal((await run(peer,{action:'view',version,revision:6})).model.tasks[0].body,current.tasks[0].body);
 await assert.rejects(request(peer,'accept',proposal),/DENIED/);
 await assert.rejects(request(peer,'reject',proposal),/DENIED/);
 assert.equal(await request(owner,'accept',proposal),7);
 await assert.rejects(request(owner,'accept',proposal),/CONFLICT/);
 await assert.rejects(request(owner,'accept',duplicate),/CONFLICT/);
 await request(peer,'withdraw',duplicate);
 assert.equal((await request(owner,'list',{status:'accepted'})).rows[0].reviewer,'self');
 assert.equal((await run(peer,{action:'view',version,revision:7})).model.tasks[0].body,'Human review');
 // A separate reviewer can inspect another person's Codex without owning the key.
 limited.roles.find(r=>r.id==='member').allow=limited.roles.find(r=>r.id==='member').allow.filter(k=>k!=='project.propose');
 await run(owner,{action:'save',version,policy:[limited]});
 const bot=await lookup((await codex('issue',{suggest:true})).token);
 const third=await codex('propose',{change:{project:'a',kind:'task_title',id:'ta',text:'Approved by reviewer',revision:7}},bot);
 assert.equal((await request(peer,'list')).rows[0].source,'codex');
 assert.equal((await request(peer,'preview',third)).change.text,'Approved by reviewer');
 assert.equal(await request(peer,'accept',third),8);
 assert.equal((await codex('read',{},bot)).model.tasks[0].title,'Approved by reviewer');
 const batch={kind:'batch',project:'a',title:'GDD',summary:'Align task and document',revision:8,changes:[
  {kind:'task_title',id:'ta',text:'Task 2'},{kind:'task_body',id:'ta',text:'Edited'},
  {kind:'document_block',id:'da',block:0,text:'Text 2'}]};
 await assert.rejects(codex('propose',{change:{...batch,changes:[...batch.changes,batch.changes[0]]}},bot),/DENIED/);
 await assert.rejects(codex('propose',{change:{...batch,changes:[...batch.changes,{kind:'task_body',id:'tb',text:'Hidden'}]}},bot),/DENIED/);
 const combined=await codex('propose',{change:batch},bot);
 const preview=await request(peer,'preview',combined);
 assert.equal(preview.patch.length,2);
 assert.equal(preview.change.summary,batch.summary);
 const conflicting=await codex('propose',{change:{...batch.changes[0],text:'Rival title',project:'a',revision:8}},bot);
 const answer=await codex('propose',{change:{...change,text:'Batch reply',revision:8}},bot);
 await assert.rejects(request(peer,'accept',{tickets:[combined.ticket,conflicting.ticket]}),/CONFLICT/);
 assert.equal((await codex('read',{},bot)).revision,8);
 const set={tickets:[combined.ticket,answer.ticket]};
 assert.equal((await request(peer,'preview',set)).patch.length,3);
 assert.equal(await request(peer,'accept',set),9);
 const final=(await codex('read',{},bot)).model;
 assert.equal(final.tasks[0].title,'Task 2');
 assert.equal(final.tasks[0].body,'Edited');
 assert.equal(final.documents[0].blocks[0].text,'Text 2');
 assert.equal(final.projects[0].questions[0].answers.at(-1).text,'Batch reply');
 await assert.rejects(request(peer,'accept',set),/CONFLICT/);
 await assert.rejects(request(peer,'accept',conflicting),/CONFLICT/);
 const fresh=await codex('propose',{change:{...change,text:'Another reply',revision:9}},bot);
 const pending={tickets:[fresh.ticket,conflicting.ticket]};
 await assert.rejects(request(peer,'accept',pending),/CONFLICT/);
 const currentEpoch=(await rpc(owner)('context')).version;
 // A ticket disappears between preview and publication. Even an already staged decision must roll back.
 await assert.rejects(bridge('proposals',{op:'decide-many',opts:{project:'a',epoch:currentEpoch,status:'rejected',tickets:[fresh.ticket,answer.ticket]}}),/CONFLICT/);
 assert.equal((await request(peer,'list')).rows.length,2);
 await request(peer,'reject',pending);
 assert.equal((await request(peer,'list')).rows.length,0);
 assert.equal((await codex('read',{},bot)).revision,9);
 const items=(kind,params={})=>codex('read',{catalog:{project:'a',kind,...params}},bot);
 const edit=(kind,id,fields,op='update')=>({kind,id,fields,op});
 const create=(kind,fields)=>({kind,op:'create',folder:'fa',fields});
 const propose=(edits,revision=9)=>codex('propose',{change:{kind:'batch',project:'a',title:'Review',summary:'Cross tool edit',edits,revision}},bot);
 assert.equal((await items()).types.note.count,1);
 assert.equal(JSON.parse((await items('note',{id:'na'})).json).x,10);
 await assert.rejects(items('note',{id:'nb'}),/DENIED/);
 await assert.rejects(items('project',{project:'b'}),/DENIED/);
 await assert.rejects(propose([edit('task','ta',{title:'Wrong'}),edit('note','nb',{x:5})]));
 await assert.rejects(propose([edit('task','ta',{ownerId:owner})]));
 await assert.rejects(propose([edit('task','ta',{links:['tb']})]));
 await assert.rejects(propose([edit('project','a',{title:'Forbidden'})]));
 await assert.rejects(propose([edit('note','na',{x:33})],8),/CONFLICT/);
 const mixed=await propose([
  edit('note','na',{x:330,y:60}),edit('task','ta',{due:'2027-01-01',checks:[{text:'Verify',done:false}]}),
  edit('document','da',{blocks:[{kind:'paragraph',text:'Added'}]},'append'),
  edit('question','qa',{title:'Updated question'}),
  create('note',{title:'Frame',canvasKind:'frame'}),create('task',{title:'Task 3'}),
  create('document',{title:'New doc',blocks:[{kind:'h1',text:'Hello'}]}),
  create('event',{title:'Demo',day:'2027-01-02',time:'10:00',timeZone:'UTC'}),
  create('message',{body:'Test message'}),create('question',{title:'New question'}),
  create('decision',{title:'Decision',body:'Propose',reason:'Reason'}),
  create('term',{title:'Term',definition:'Definition'}),
  create('test',{title:'Test',method:'Method'}),create('risk',{title:'Risk',method:'Plan'})
 ]);
 const mixedPreview=await request(peer,'preview',mixed);
 assert.equal(mixedPreview.patch.length,14);
 assert.equal(JSON.parse((await items('note',{id:'na'})).json).x,10);
 assert.equal(await request(peer,'accept',mixed),10);
 assert.equal(JSON.parse((await items('note',{id:'na'})).json).x,330);
 for(const kind of ['message','event','term','test','risk','decision'])assert.equal((await items(kind)).total,1,kind);
 assert.equal((await items('task')).total,2);
 assert.equal(JSON.parse((await items('document',{id:'da'})).json).blocks[1].text,'Added');
 const roleEdit=limited.roles.find(r=>r.id==='member');
 roleEdit.allow.push('project.edit','folder.edit');
 await run(owner,{action:'save',version:currentEpoch,policy:[limited]});
 Object.assign(bot,await lookup(bot.token));
 const ref=name=>({$ref:name}),named=(kind,name,fields)=>({...create(kind,fields),ref:name});
 const schema={title:'Review',description:'',icon:'',fields:[{id:'text',kind:'text',label:'Text',hint:'',example:'',initial:'',min:'',max:'',when:'',equals:'',half:false,required:true,options:[]}]};
 const linked=await propose([
  edit('project','a',{description:'Change A'}),edit('folder','fa',{modules:['kanban','reports','graph']}),
  named('node','one',{title:'One'}),named('node','two',{title:'Two'}),
  create('edge',{from:ref('one'),to:ref('two'),kind:'dependency'}),
  named('form','form',{schema,publish:true}),
  create('report',{form:ref('form'),title:'Report',values:{text:'Yes'},draft:false}),
  named('task','task',{title:'QA'}),create('note',{title:'Linked note',links:[ref('task')]}),
  create('catalog',{title:'Suite'}),create('run',{title:'Run',cases:[(await items('test')).items[0].id]})
 ],10);
 const preview2=await request(owner,'preview',linked);
 const graph=preview2.patch.find(c=>c.key==='folders').after.graph;
 assert.equal(graph.nodes[0].id,graph.edges[0].from);
 assert.equal(await request(owner,'accept',linked),11);
 assert.equal((await items('edge')).total,1);
 assert.equal((await items('report')).total,1);
 const runId=(await items('run')).items[0].id;
 const start=await propose([edit('run',runId,{},'start')],11);
 assert.equal(await request(owner,'accept',start),12);
 assert.equal(JSON.parse((await items('run',{id:runId})).json).state,'running');
 assert.ok(!(await items('file',{id:'filea'})).json.includes('YWJj'));
 await assert.rejects(propose([edit('file','filea',{base64:'dGVzdA=='})],12),/DENIED/);
 const extras=await propose([
  edit('file','filea',{title:'Renamed'}),
  edit('run',runId,{index:0,step:0,status:'pass'},'record'),
  edit('folder','fa',{type:'task',kind:'number',name:'Estimate'},'add_field'),
  edit('task','ta',{text:'Reviewed'},'comment'),
  edit('test',(await items('test')).items[0].id,{metric:'FPS',build:'1',direction:'max',unit:'fps',environment:'dev',a:[60,58]},'trial')
 ],12);
 assert.equal(await request(owner,'accept',extras),13);
 assert.equal((await items('file')).items[0].title,'Renamed');
 const prop=JSON.parse((await items('folder',{id:'fa'})).json).fields.task.at(-1).id;
 const settings=await propose([edit('task','ta',{properties:{[prop]:'2'}}),edit('folder','fa',{name:'Waiting'},'add_stage'),edit('run',runId,{},'finish')],13);
 assert.equal(await request(owner,'accept',settings),14);
 assert.equal(JSON.parse((await items('task',{id:'ta'})).json).properties[prop],'2');
 assert.equal(JSON.parse((await items('folder',{id:'fa'})).json).stages.at(-1).name,'Waiting');
 assert.equal(JSON.parse((await items('run',{id:runId})).json).state,'done');
 assert.ok((await items()).types.question.actions.includes('archive'));
 const archiveQuestion={kind:'question',op:'archive',id:'qa'};
 const ticketQ=await propose([archiveQuestion],14);
 const questionBefore=JSON.parse((await items('question',{id:'qa'})).json);
 const changeQ=(await request(owner,'preview',ticketQ)).patch[0];
 assert.equal(changeQ.key,'questions');
 assert.ok(changeQ.after.archivedAt);
 assert.deepEqual(changeQ.after.answers,questionBefore.answers);
 assert.equal(await request(owner,'accept',ticketQ),15);
 assert.equal((await items('question')).total,1);
 assert.equal((await codex('read',{},bot)).model.projects[0].questions.some(q=>q.id==='qa'),false);
 await assert.rejects(items('question',{id:'qa'}),/DENIED/);
 await assert.rejects(propose([archiveQuestion],15),/DENIED/);
 await assert.rejects(propose([edit('question','qa',{text:'Late'},'reply')],15),/DENIED/);
 const remaining=(await items('question')).items[0].id;
 roleEdit.allow=roleEdit.allow.filter(key=>key!=='item.archive');
 await run(owner,{action:'save',version:(await rpc(owner)('context')).version,policy:[limited]});
 Object.assign(bot,await lookup(bot.token));
 await assert.rejects(propose([{...archiveQuestion,id:remaining}],15),/Нет разрешения|DENIED/);
 await db.exec('delete from dt_private.members');
 await assert.rejects(lookup(restricted.token),/DENIED/);
 console.log('PASS access gateway, scoped edits, old APIs, cache epoch and revocation');
 }finally{await db.close();}
})().catch(err=>{console.error(err.message,err.detail,err.where);process.exitCode=1;});
