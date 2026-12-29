import {Buffer as accessBuffer} from 'node:buffer';
import {gzipSync as zipPart,gunzipSync as unzipPart} from 'node:zlib';
import {createHash as accessHash} from 'node:crypto';
const accessDigest=s=>accessHash('sha256').update(s).digest('hex');
async function accessLoad(rpc,revision){
 const head=await rpc('head');
 if(head.revision!==revision)throw Error('DT_CONFLICT');
 const bytes=[];
 let size=0;
 for(let i=0;i<head.parts.length;i+=3){
  const keys=head.parts.slice(i,i+3),parts=await rpc('read',{keys});
  for(const key of keys){
   const text=parts[key];
   if(!text||accessDigest(text)!==key)throw Error('DT_CONFLICT');
   const part=unzipPart(accessBuffer.from(text,'base64'),{maxOutputLength:393216});
   size+=part.length;
   if(size>40*1024*1024)throw Error('DT_SIZE');
   bytes.push(part);
  }
 }
 return {head,db:JSON.parse(accessBuffer.concat(bytes).toString('utf8'))};
}
async function accessPublish(db,head,rpc){
 const keys=[],known=new Set(head.parts);
 let pending={},size=0;
 for(const [k,v] of [...Object.entries(db),[null,null]]){
  const bytes=accessBuffer.from(k===null?'}':(keys.length?',':'{')+JSON.stringify(k)+':'+JSON.stringify(v));
  size+=bytes.length;
  if(size>40*1024*1024)throw Error('DT_SIZE');
  for(let offset=0;offset<bytes.length;offset+=393216){
   const text=zipPart(bytes.subarray(offset,offset+393216)).toString('base64'),key=accessDigest(text);
   keys.push(key);
   if(!known.has(key))pending[key]=text;
   if(Object.keys(pending).length===3){await rpc('put',{expected:head.revision,chunks:pending});pending={};}
  }
 }
 if(Object.keys(pending).length)await rpc('put',{expected:head.revision,chunks:pending});
 return rpc('publish',{expected:head.revision,keys});
}
async function accessAction(actor,input,call){
 const {space,action,version,revision}=input;
 const ctx=await call('context');
 if(action==='settings'){
  if(actor===space)return ctx;
  const policy=ctx.policy.filter(p=>DTAccess.admin(p,actor));
  if(!policy.length)throw Error('DT_DENIED');
  return {...ctx,policy};
 }
 if(ctx.version!==version)throw Error('DT_CONFLICT');
 const rpc=(action,args={})=>call(action,{epoch:version,...args});
 if(action==='save'){
  let policy=DTAccess.validate(input.policy);
  if(actor!==space){
   if(!policy.length||policy.some(p=>!ctx.policy.some(old=>old.id===p.id&&DTAccess.admin(old,actor))))throw Error('DT_DENIED');
   policy=ctx.policy.map(old=>{
    const next=policy.find(p=>p.id===old.id);
    return next?DTAccess.delegated(old,next,actor):old;
   });
  }
  for(const p of policy)for(const m of p.people)if(!Object.hasOwn(ctx.accounts,m.id))throw Error('DT_DENIED');
  return rpc('save',{policy});
 }
 if(version&&action==='mine'&&actor!==space)return DTAccess.personal(ctx.policy,actor);
 if(!version||actor===space||!['view','write'].includes(action))throw Error('DT_DENIED');
 const {db,head}=await accessLoad(rpc,revision);
 const policy=DTAccess.personal(ctx.policy,actor);
 const view=DTAccess.projectView(db,policy,actor);
 if(action==='view')return {model:view,policy};
 const next=input.model;
 if(!validModel(next)||next.version!==2)throw Error('DT_INVALID');
 DTAccess.check(view,next,policy,actor,ctx.profile);
 const merged=DTAccess.merge(db,view,next);
 if(!validModel(merged))throw Error('DT_INVALID');
 return accessPublish(merged,head,rpc);
}
async function accessRequest(req){
 const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
 const reply=(value,status=200)=>Response.json(value,{status,headers:cors});
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({},405);
 const url=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 const authorization=req.headers.get('authorization');
 if(!authorization?.startsWith('Bearer '))return reply({},401);
 try{
  const auth=await fetch(url+'/auth/v1/user',{headers:{authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')},redirect:'error'});
  if(!auth.ok)return reply({},401);
  const {id:actor}=await auth.json();
  const input=await req.json(),space=input.space;
  if(!actor||!/^[-a-f0-9]{36}$/.test(space))return reply({},400);
  const call=async(action,args={})=>{
   const res=await fetch(url+'/rest/v1/rpc/dt_access_gateway',{method:'POST',redirect:'error',
    headers:{apikey:service,authorization:'Bearer '+service,'Content-Type':'application/json'},
    body:JSON.stringify({actor,space,action,...args})});
   const data=await res.json();
   if(!res.ok)throw Error(data.message==='DT_CONFLICT'?'DT_CONFLICT':'DT_DENIED');
   return data;
  };
  return reply(await accessAction(actor,input,call));
 }catch(err){
  const code=['DT_CONFLICT','DT_SIZE','DT_INVALID'].includes(err.message)?err.message:'DT_DENIED';
  return reply({code},code==='DT_CONFLICT'?409:403);
 }
}
Deno.serve(accessRequest);
