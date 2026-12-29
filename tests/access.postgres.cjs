'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{PGlite}=require('@electric-sql/pglite');
const source=require('../scripts/build-access.cjs');
(async()=>{
 assert.equal(fs.readFileSync('supabase/functions/dreamteam-access/index.ts','utf8').replaceAll('\r\n','\n'),source);
 const script=source.replace('Deno.serve(accessRequest);','export {DTAccess,accessAction,accessLoad,seed,validModel};');
 const {DTAccess:A,accessAction,accessLoad,seed,validModel}=await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'));
 const db=new PGlite(),owner='11111111-1111-1111-1111-111111111111',peer='22222222-2222-2222-2222-222222222222';
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);
 insert into auth.users values ('${owner}'),('${peer}');
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub')::uuid$$;
 grant usage on schema auth to authenticated;`);
 for(const f of ['setup','team','mcp','access','access'])await db.exec(fs.readFileSync('supabase/'+f+'.sql','utf8'));
 const model=seed();
 model.people.push({id:'m',name:'Max',initials:'M',tone:'blue'});
 for(const id of ['a','b']){
  model.projects.push({id,title:'Project '+id,description:''});
  model.folders.push({id:'f'+id,title:'Folder',project:id,sprint:''});
  model.notes.push({id:'n'+id,title:'Note',folder:'f'+id,body:'Content '+id,links:[],color:'mint',x:10,y:20});
 }
 assert.ok(validModel(model));
 const chunk=require('node:zlib').gzipSync(JSON.stringify(model)).toString('base64'),hash=require('node:crypto').createHash('sha256').update(chunk).digest('hex');
 await db.query('insert into dt_private.heads(owner,revision,parts) values($1,1,$2)',[owner,[hash]]);
 await db.query('insert into dt_private.parts values($1,$2,$3)',[owner,hash,chunk]);
 await db.query("insert into dt_private.members values($1,$2,'m','Team')",[owner,peer]);
 const as=(role,sql,args)=>db.transaction(async tx=>{
  await tx.exec(`set local role ${role};set local request.jwt.claim.sub='${peer}'`);
  return (await tx.query(sql,args)).rows[0].v;
 });
 const rpc=actor=>(action,a={})=>as('service_role','select public.dt_access_gateway($1,$2,$3,$4,$5,$6,$7,$8) v',[actor,owner,action,a.epoch||0,a.expected||0,a.keys||[],JSON.stringify(a.chunks||{}),JSON.stringify(a.policy||null)]);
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
 const {model:view}=await run(peer,{action:'view',version:1,revision:1});
 assert.deepEqual(view.projects.map(x=>x.id),['a']);
 const write=model=>run(peer,{action:'write',version:1,revision:1,model});
 await assert.rejects(write(model));
 const forged=structuredClone(view);forged.projects[0].title='No';await assert.rejects(write(forged));
 view.notes[0].body='Edited';
 assert.equal(await write(view),2);
 const full=await accessLoad((action,a)=>rpc(peer)(action,{...a,epoch:1}),2);
 assert.deepEqual(full.db.notes.map(x=>x.body),['Edited','Content b']);
 await db.exec('delete from dt_private.members');
 assert.deepEqual((await rpc(owner)('context')).policy[0].people,[]);
 await assert.rejects(run(peer,{action:'view',version:1,revision:2}),/DENIED/);
 console.log('PASS access gateway, scoped edits, old APIs, cache epoch and revocation');
 }finally{await db.close();}
})().catch(err=>{console.error(err.message,err.detail,err.where);process.exitCode=1;});
