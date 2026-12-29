import {strict as assert} from 'node:assert';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
let handler;
Deno.serve=fn=>{handler=fn;};
const keys=['a','b'].map(x=>'dt_ro_'+x.repeat(64));
let revoked=false,reads=0,revision=1;
globalThis.fetch=async (url,options)=>{
 if(url.endsWith('/functions/v1/dreamteam-access')){
  if(options.headers.authorization==='Bearer dt_pr_'+'d'.repeat(64)){
   const input=JSON.parse(options.body);
   if(input.catalog)return Response.json({revision:7,types:{note:{count:1}}});
   if(input.change)return Response.json({status:'pending',kind:input.change.kind});
   return Response.json({suggest:true,revision:7,model:{projects:[{id:'one',title:'One'}],folders:[],tasks:[],documents:[]}});
  }
  if(revoked||options.headers.authorization!=='Bearer dt_ro_'+'c'.repeat(64))return Response.json({},{status:401});
  return Response.json({revision:2,model:{projects:[{id:'scoped',title:'Scoped'}],folders:[],tasks:[],documents:[]}});
 }
 assert.equal(url,'https://test.invalid/rest/v1/rpc/dt_mcp_read');
 const body=JSON.parse(options.body),i=keys.indexOf(body.token);
 if(revoked||i<0)return Response.json({message:'DT_DENIED'},{status:400});
 const data=gzipSync(JSON.stringify({projects:[{id:'p',title:'Проект '+i,questions:[{title:'Вопрос '+revision,id:'q',answers:[],history:[]}]}],folders:[],tasks:[],documents:[]})).toString('base64');
 const hash=createHash('sha256').update(data).digest('hex');
 if(!body.keys)return Response.json({revision,parts:body.expected===revision?null:[hash]});
 reads++;
 return Response.json({[hash]:data});
};
Deno.env.set('SUPABASE_URL','https://test.invalid');
Deno.env.set('SUPABASE_ANON_KEY','fixture');
await import('../supabase/functions/dreamteam-mcp/index.ts');
function send(key,method='tools/call',params={name:'list_projects'},id=1){
 return handler(new Request('https://test.invalid/functions/v1/dreamteam-mcp',{method:'POST',
  headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',method,params,...(id?{id}:{})})}));
}
async function project(key){
 const response=await send(key);
 assert.equal(response.status,200);
 return JSON.parse((await response.json()).result.content[0].text);
}
assert.equal((await send('bad')).status,401);
assert.equal((await send(keys[0],'initialize')).status,200);
assert.equal((await send(keys[0],'notifications/initialized',{},0)).status,202);
assert.equal((await (await send(keys[0],'tools/list')).json()).result.tools.length,5);
assert.equal((await project(keys[0])).items[0].title,'Проект 0');
await project(keys[0]);assert.equal(reads,1);
assert.equal((await project(keys[1])).items[0].title,'Проект 1');
assert.equal(reads,2);
revision++;
assert.equal((await project(keys[1])).revision,2);
assert.equal(reads,3);
assert.equal((await (await send(keys[1],'tools/call',{name:'delete'})).json()).result.isError,true);
const limited='dt_ro_'+'c'.repeat(64);
assert.equal((await project(limited)).items[0].title,'Scoped');
const projectKey='dt_pr_'+'d'.repeat(64);
assert.equal((await project(projectKey)).items[0].id,'one');
const spec=(await (await send(projectKey,'tools/list')).json()).result.tools.at(-1);
const bundle=(await (await send(projectKey,'tools/list')).json()).result.tools.find(t=>t.name==='propose_batch');
assert.equal(bundle.annotations.readOnlyHint,false);
assert.equal(bundle.inputSchema.properties.changes.maxItems,50);
const batchResponse=await send(projectKey,'tools/call',{name:'propose_batch',arguments:{project:'one',revision:7,title:'Batch',summary:'Test',changes:[{id:'task',kind:'task_title',text:'Title'}]}});
assert.equal(JSON.parse((await batchResponse.json()).result.content[0].text).kind,'batch');
const extended=(await (await send(projectKey,'tools/list')).json()).result.tools;
assert.ok(extended.some(t=>t.name==='project_items'));
assert.ok(extended.some(t=>t.name==='propose_edits'&&!t.annotations.readOnlyHint));
const catalog=await send(projectKey,'tools/call',{name:'project_items',arguments:{project:'one'}});
assert.equal(JSON.parse((await catalog.json()).result.content[0].text).types.note.count,1);
const edits=await send(projectKey,'tools/call',{name:'propose_edits',arguments:{project:'one',revision:7,title:'Move',summary:'Test',edits:[{kind:'note',op:'update',id:'n',fields:{x:12}}]}});
assert.equal(JSON.parse((await edits.json()).result.content[0].text).kind,'batch');
assert.equal(spec.name,'propose_change');assert.equal(spec.annotations.readOnlyHint,false);
const response=await send(projectKey,'tools/call',{name:'propose_change',arguments:{project:'one',revision:7,id:'task',kind:'task_title',text:'Title'}});
assert.equal(JSON.parse((await response.json()).result.content[0].text).status,'pending');
revoked=true;
assert.equal((await send(limited)).status,401);
assert.equal((await send(keys[1])).status,401);
console.log('PASS Edge MCP: auth, isolation, cache, revision, revocation');
