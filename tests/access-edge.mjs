import {strict as assert} from 'node:assert';
let handler;
Deno.serve=f=>{handler=f;};
await import('../supabase/functions/dreamteam-access/index.ts');
Deno.env.set('SUPABASE_URL','https://fixture.invalid');
Deno.env.set('SUPABASE_ANON_KEY','anon-test');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','server-test');
const owner='11111111-1111-1111-1111-111111111111',member='22222222-2222-2222-2222-222222222222';
let calls=0;
globalThis.fetch=async (url,options)=>{
 if(url.endsWith('/user')){
  assert.equal(options.headers.apikey,'anon-test');
  return options.headers.authorization==='Bearer fixture'?Response.json({id:member}):Response.json({},{status:401});
 }
 assert.equal(url,'https://fixture.invalid/rest/v1/rpc/dt_access_gateway');
 assert.equal(options.headers.apikey,'server-test');
 const body=JSON.parse(options.body);
 assert.equal(body.actor,member);
 assert.equal(body.action,'context');
 calls++;
 return Response.json({policy:[],version:7,accounts:{[member]:'m'}});
};
const send=(token,action,version=7)=>handler(new Request('https://fixture.invalid',{method:'POST',
 headers:{Authorization:'Bearer '+token},body:JSON.stringify({space:owner,actor:owner,action,version,policy:[]})}));
assert.equal((await send('invalid','mine')).status,401);
assert.equal(calls,0);
assert.deepEqual(await (await send('fixture','mine')).json(),[]);
assert.equal((await send('fixture','settings')).status,403);
assert.equal((await send('fixture','save')).status,403);
assert.equal((await send('fixture','mine',6)).status,409);
assert.equal(calls,4);
console.log('PASS access HTTP: independent identity, rejected forgery, policy epoch');
