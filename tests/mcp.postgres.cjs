'use strict';
const {PGlite}=require('@electric-sql/pglite'),assert=require('node:assert/strict'),fs=require('node:fs');
const {reader,handle}=require('../scripts/dreamteam-mcp.cjs');
const {createHash}=require('node:crypto'),{gzipSync}=require('node:zlib');
(async()=>{
 const db=new PGlite(),owner='11111111-1111-1111-1111-111111111111',peer='22222222-2222-2222-2222-222222222222';
 try{
 await db.exec(`create role anon; create role authenticated; create schema auth;create table auth.users(id uuid primary key);
 insert into auth.users values ('${owner}'),('${peer}');
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub')::uuid$$;
 grant usage on schema auth to authenticated;`);
 for(const f of ['setup','team','mcp','mcp'])await db.exec(fs.readFileSync('supabase/'+f+'.sql','utf8'));
 const questions=Array.from({length:1049},(_,i)=>({id:'q'+i,title:'Вопрос '+i,answers:[],history:[],at:100+i}));
 questions[1048].answers.push({id:'a',text:'Зелёный',owner:'self',at:4000});
 questions[1048].history.push({answer:'a',at:5000});
 const model={projects:[{id:'p',title:'Rune',questions}],folders:[{id:'f',project:'p'}],tasks:[],documents:[{id:'d',title:'Doc',folder:'f',blocks:[{text:'x'.repeat(8100)}]}]};
 const data=gzipSync(JSON.stringify(model)).toString('base64'),hash=createHash('sha256').update(data).digest('hex');
 await db.query('insert into dt_private.heads(owner,revision,parts) values($1,1,$2)',[owner,[hash]]);
 await db.query('insert into dt_private.parts values($1,$2,$3)',[owner,hash,data]);
 const as=(role,sql,args)=>db.transaction(async tx=>{
  await tx.exec(`set local role ${role};set local request.jwt.claim.sub='${peer}'`);
  return (await tx.query(sql,args)).rows[0].v;
 });
 const issue=()=>as('authenticated',"select public.dt_mcp_key($1,'issue') v",[owner]);
 await assert.rejects(issue,/DT_DENIED/);
 await db.query("insert into dt_private.members values($1,$2,'peer','Team')",[owner,peer]);
 const {token}=await issue();
 assert.equal(token.length,70);
 await assert.rejects(as('anon',"select public.dt_mcp_key($1,'issue') v",[owner]),/permission denied/);
 let reads=0;
 const read=reader(({expected,keys=[]})=>{
  if(keys.length)reads++;
  return as('anon','select public.dt_mcp_read($1,$2,$3) v',[token,expected,keys]);
 });
 const call=async(name,args)=>{
  const {result}=await handle({method:'tools/call',id:1,params:{name,arguments:{project:'p',...args}}},read);
  assert.ok(!result.isError,result.content[0].text.slice(0,100));
  return JSON.parse(result.content[0].text);
 };
 assert.equal((await call('search',{state:'unresolved',offset:1040})).items.length,8);
 assert.equal((await call('search',{query:'зеленый'})).items[0].id,'q1048');
 assert.match((await call('read_item',{kind:'question',id:'q1048'})).text,/Выбран/);
 assert.equal((await call('read_item',{kind:'document',id:'d',offset:8000})).text.length,100);
 assert.equal((await call('recent_changes',{})).items[0].id,'q1048');
 assert.equal(reads,1);
 await db.exec('delete from dt_private.members');
 await assert.rejects(read,/DT_DENIED/);
 assert.equal((await db.query('select * from dt_private.mcp_keys')).rows.length,0);
 console.log('PASS MCP, 1049 questions, pagination, search, cache, revocation');
 }finally{await db.close();}
})().catch(err=>{console.error(err.message);process.exitCode=1;});
