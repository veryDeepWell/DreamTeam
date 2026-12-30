import {Buffer as accessBuffer} from 'node:buffer';
import {gzipSync as zipPart,gunzipSync as unzipPart} from 'node:zlib';
import {createHash as accessHash} from 'node:crypto';
const accessDigest=s=>accessHash('sha256').update(s).digest('hex');
// Only compressed, verified storage parts are reused. The gateway must
// authorize a fresh head before any cache lookup, never a client manifest.
const accessPartCache=new Map();
// One revision only. Keep the original gzip representation when another
// implementation compressed identical bytes (e.g. pako on the owner's device).
const accessRawKeys=new WeakMap();
let accessPartBytes=0;
function accessRemember(key,text){
 if(accessPartCache.has(key))return;
 accessPartCache.set(key,text);accessPartBytes+=text.length;
 while(accessPartBytes>8*1024*1024){
  const first=accessPartCache.keys().next().value;
  accessPartBytes-=accessPartCache.get(first).length;accessPartCache.delete(first);
 }
}
async function accessLoad(rpc,revision,current,space){
 const head=current||await rpc('head');
 if(head.revision!==revision)throw Error('DT_CONFLICT');
 const bytes=[],original=new Map();
 let size=0;
 const cached=new Map(),missing=[];
 for(const key of new Set(head.parts)){
  if(space&&accessPartCache.has(space+':'+key))cached.set(key,accessPartCache.get(space+':'+key));
  else missing.push(key);
 }
 for(let i=0;i<missing.length;i+=6){
  const keys=missing.slice(i,i+6),parts=await rpc('read',{keys});
  for(const key of keys){
   const text=parts[key];
   if(!text||accessDigest(text)!==key)throw Error('DT_CONFLICT');
   if(space)accessRemember(space+':'+key,text);
   cached.set(key,text);
  }
 }
 for(const key of head.parts){
   const part=unzipPart(accessBuffer.from(cached.get(key),'base64'),{maxOutputLength:393216});
   size+=part.length;
   if(size>40*1024*1024)throw Error('DT_SIZE');
   original.set(accessDigest(part),key);
   bytes.push(part);
 }
 accessRawKeys.set(head,original);
 return {head,db:JSON.parse(accessBuffer.concat(bytes).toString('utf8'))};
}
async function accessPublish(db,head,rpc,space){
 const keys=[],known=new Set(head.parts),original=accessRawKeys.get(head);
 let pending={},size=0;
 for(const [k,v] of [...Object.entries(db),[null,null]]){
  const bytes=accessBuffer.from(k===null?'}':(keys.length?',':'{')+JSON.stringify(k)+':'+JSON.stringify(v));
  size+=bytes.length;
  if(size>40*1024*1024)throw Error('DT_SIZE');
  for(const piece of syncParts.storage(bytes,k)){
   const prior=original?.get(accessDigest(piece));
   if(prior&&known.has(prior)){keys.push(prior);continue;}
   const text=zipPart(piece).toString('base64'),key=accessDigest(text);
   if(space)accessRemember(space+':'+key,text);
   keys.push(key);
   if(!known.has(key))pending[key]=text;
   if(Object.keys(pending).length===3){await rpc('put',{expected:head.revision,chunks:pending});pending={};}
  }
 }
 if(Object.keys(pending).length)await rpc('put',{expected:head.revision,chunks:pending});
 return rpc('publish',{expected:head.revision,keys});
}
async function accessAction(actor,input,call,fresh=false,credential=null){
 const {space,action,version,revision}=input;
 const ctx=await call('context');
 const all=(ctx.policy||[]).map(p=>({...p,ownerId:p.ownerId||space,createdBy:p.createdBy||space}));
 const manager=p=>DTAccess.can(p,actor,'project.manage_roles')&&DTAccess.can(p,actor,'project.read');
 const accounts={...ctx.accounts,[space]:'self'};
 if(action?.startsWith('proposal-')||['codex-approve','codex-reject'].includes(action)){
  if(credential||!ctx.version)throw Error('DT_DENIED');
  if(actor===space&&!all.some(r=>r.id===input.project))all.push({...DTAccess.defaults(input.project),ownerId:space});
  return proposalAction(actor,input,ctx,all,accounts,call);
 }
 if(action?.startsWith('codex-')){
  if(credential&&!['codex-read','codex-propose'].includes(action))throw Error('DT_DENIED');
  if(actor===space&&ctx.version&&['codex-list','codex-issue'].includes(action)){
   const rpc=(op,args={})=>call(op,{epoch:ctx.version,...args});
   const head=await rpc('head');
   const {db}=await accessLoad(rpc,head.revision,head,space);
   for(const p of db.projects.filter(isActive))if(!all.some(r=>r.id===p.id))all.push({...DTAccess.defaults(p.id),ownerId:space});
  }else if(actor===space&&ctx.version&&!all.some(r=>r.id===input.project)){
   all.push({...DTAccess.defaults(input.project),ownerId:space});
  }
  return codexAction(actor,input,ctx,all,call,credential);
 }
 let loaded;
 if(actor===space&&ctx.guarded&&['settings','mine','view','write','mcp','save'].includes(action)){
  const rpc=(op,args={})=>call(op,{epoch:ctx.version,...args});
  const head=await rpc('head');
  loaded=await accessLoad(rpc,head.revision,head,space);const {db}=loaded;
  for(const p of db.projects)if(!all.some(r=>r.id===p.id))all.push({...DTAccess.defaults(p.id),ownerId:space,createdBy:space});
 }
 if(action==='settings'){
  const policy=all.filter(manager);
  if(!policy.length&&actor!==space)throw Error('DT_DENIED');
  return {...ctx,policy,accounts};
 }
 if(action==='shared'&&ctx.version){
  const read=(op,args={})=>call(op,{epoch:ctx.version,...args});
  const head=await read('head');
  const {db}=await accessLoad(read,head.revision,head,space);
  const doc=db.documents.find(d=>d.id===input.id&&!d.deletedAt&&!d.archivedAt);
  if(!doc)throw Error('DT_DENIED');
  const view=DTAccess.projectView(db,all,actor);
  const visible=view.documents.find(d=>d.id===doc.id)||DTAccess.guestDocs(db,all,actor,doc.id)[0];
  if(!visible)throw Error('DT_DENIED');
  return {title:visible.title,blocks:visible.blocks.map(b=>({kind:b.kind,text:b.text,checked:b.checked}))};
 }
 if(ctx.version!==version)throw Error('DT_CONFLICT');
 const rpc=(action,args={})=>call(action,{epoch:version,...args});
 if(action==='audit'){
  if(!all.some(p=>p.id===input.project&&p.ownerId===actor))throw Error('DT_DENIED');
  return rpc('audit',{policy:{project:input.project}});
 }
 if(action==='create'&&ctx.guarded&&actor===space){
  const {db,head}=await accessLoad(rpc,revision,null,space);
  const {title,description,firstFolder,tone}=input;
  if(typeof title!=='string'||!title.trim()||title.length>200||typeof firstFolder!=='string'||!firstFolder.trim()||firstFolder.length>200||typeof description!=='string'||description.length>10000)throw Error('DT_INVALID');
  const id=crypto.randomUUID();
  db.projects.push({id,title,description,tone:tone==='lime'?'lime':'violet',participantIds:[...new Set(['self',...(input.participants||[]).filter(id=>db.people.some(p=>p.id===id))])]});
  db.folders.push({id:crypto.randomUUID(),title:firstFolder,project:id,sprint:'Канбан'});
  const normalized=unpackWorkspace(packWorkspace(db));
  if(!validModel(normalized))throw Error('DT_INVALID');
  await accessPublish(normalized,head,rpc,space);
  return {id};
 }
 if(['offer','accept','cancel'].includes(action)){
  const p=all.find(p=>p.id===input.project);
  if(!p||action!=='cancel'&&!fresh)throw Error('DT_DENIED');
  if(action==='offer'&&(actor!==p.ownerId||!Object.hasOwn(accounts,input.recipient)||!DTAccess.can(p,input.recipient,'project.read')))throw Error('DT_DENIED');
  return rpc(action,{policy:{project:p.id,recipient:input.recipient,ticket:input.ticket}});
 }
 if(action==='offers')return ctx.offers||[];
 if(action==='save'){
  const updates=DTAccess.validate(input.policy);
  if(!updates.length)throw Error('DT_DENIED');
  const policy=all.slice();
  for(const next of updates){
   const index=policy.findIndex(old=>old.id===next.id),old=policy[index];
   if(!old&&(actor!==space||ctx.guarded))throw Error('DT_DENIED');
   const ownerId=old?.ownerId||space;
   if(next.ownerId&&next.ownerId!==ownerId||next.createdBy&&next.createdBy!==space)throw Error('DT_DENIED');
   next.ownerId=ownerId;next.createdBy=space;
   for(const m of next.people)if(m.id===ownerId||!Object.hasOwn(accounts,m.id))throw Error('DT_DENIED');
   if(actor!==ownerId){
    if(!manager(old))throw Error('DT_DENIED');
    DTAccess.delegated(old,next,actor);
   }
   if(index<0)policy.push(next);else policy[index]=next;
  }
  return rpc('save',{policy});
 }
 const policy=DTAccess.personal(all,actor);
 if(version&&action==='mine'){
  const mine=policy.map(p=>({...p,tags:p.tags?.filter(t=>DTAccess.can(p,actor,'tag.access',['tag:'+t.id]))}));
  return input.transfer===1?{transfer:1,policy:mine}:mine;
 }
 if(!version||!['view','write','guest','mcp'].includes(action))throw Error('DT_DENIED');
 const {db,head}=loaded||await accessLoad(rpc,revision,null,space);
 if(head.revision!==revision)throw Error('DT_CONFLICT');
 if(action==='guest')return DTAccess.guestDocs(db,all,actor);
 const view=DTAccess.projectView(db,action==='mcp'?policy.filter(p=>DTAccess.can(p,actor,'project.mcp')):policy,actor);
 if(action==='mcp'){
  const projects=view.projects.filter(isActive).map(({id,title,description,questions,decisions})=>({id,title,description,questions,decisions}));
  const folders=view.folders.filter(f=>isActive(f)&&projects.some(p=>p.id===f.project)).map(({id,title,project})=>({id,title,project}));
  const allowed=new Set(folders.map(f=>f.id)),visible=x=>allowed.has(x.folder)&&isActive(x);
  return {revision:head.revision,updated:head.updated,model:{projects,folders,tasks:view.tasks.filter(visible),documents:view.documents.filter(visible)}};
 }
 if(!view.projects.length&&actor!==space){
  view.people=view.people.filter(person=>person.id===ctx.profile);
  view.teamName='Общие документы';
  delete view.settings;
 }
 // Never diff, or resolve client-provided hashes, against the unfiltered DB.
 if(action==='view'){
  if(input.transfer===1&&Array.isArray(input.known)){
   const current=await syncParts.index(view,accessDigest);
   return {transfer:1,patch:syncParts.compact(current,input.known)};
  }
  return {model:view};
 }
 let next=input.model;
 if(input.transfer===1){
  const base=await syncParts.index(view,accessDigest);
  try{next=await syncParts.apply(base,input.patch,accessDigest);}
  catch(err){
   if(err.message!=='DT_BASE_MISS')throw err;
   const supplied=new Set(input.patch.parts.map(([key])=>key));
   return {missing:[...new Set(input.patch.keys)].filter(key=>!supplied.has(key)&&!base.chunks.has(key))};
  }
 }
 if(!validModel(next)||next.version!==2)throw Error('DT_INVALID');
 if(DTAccess.check(view,next,policy,actor,ctx.profile,actor===space).length)throw Error('DT_DENIED');
 DTAccess.checkMoves(view,next,all,Object.keys(accounts));
 const merged=DTAccess.merge(db,view,next);
 if(!validModel(merged))throw Error('DT_INVALID');
 return accessPublish(merged,head,rpc,space);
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
  const headers={apikey:service,authorization:'Bearer '+service,'Content-Type':'application/json'};
  let input,actor,fresh=false,credential=null;
  if(/^Bearer dt_pr_[a-f0-9]{64}$/.test(authorization)){
   const token=authorization.slice(7);
   const r=await fetch(url+'/rest/v1/rpc/dt_codex',{method:'POST',headers,body:JSON.stringify({actor:null,space:null,op:'lookup',opts:{token}}),redirect:'error'});
   if(!r.ok)return reply({},401);
   credential={...await r.json(),token};
   actor=credential.actor;
   const {change,catalog}=await req.json();
   input={action:change?'codex-propose':'codex-read',space:credential.space,project:credential.project,role:credential.role,change,catalog};
  }else if(/^Bearer dt_ro_[a-f0-9]{64}$/.test(authorization)){
   const r=await fetch(url+'/rest/v1/rpc/dt_access_token',{method:'POST',headers,body:JSON.stringify({token:authorization.slice(7)}),redirect:'error'});
   if(!r.ok)return reply({},401);
   const grant=await r.json();actor=grant.actor;
   input={action:'mcp',version:grant.version,space:grant.space,revision:grant.revision};
  }else{
   const auth=await fetch(url+'/auth/v1/user',{headers:{authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')},redirect:'error'});
   if(!auth.ok)return reply({},401);
   actor=(await auth.json()).id;
   input=await req.json();
   if(input.action==='mcp')return reply({},403);
   if(['offer','accept'].includes(input.action)){
    const claims=JSON.parse(accessBuffer.from(authorization.split('.')[1],'base64url').toString('utf8'));
    fresh=claims.sub===actor&&claims.amr?.some(a=>a.method==='password'&&Math.abs(Date.now()/1000-a.timestamp)<120);
   }
  }
  const space=input.space;
  if(!actor||!/^[-a-f0-9]{36}$/.test(space))return reply({},400);
  const call=async(action,args={})=>{
   const res=await fetch(url+'/rest/v1/rpc/'+(action==='codex'?'dt_codex':action==='proposals'?'dt_proposals':'dt_access_gateway'),{method:'POST',redirect:'error',
    headers:{apikey:service,authorization:'Bearer '+service,'Content-Type':'application/json'},
    body:JSON.stringify(action==='codex'||action==='proposals'?{actor,space,...args}:{actor,space,action,...args})});
   const data=await res.json();
   if(!res.ok)throw Error(data.message==='DT_CONFLICT'?'DT_CONFLICT':'DT_DENIED');
   return data;
  };
  return reply(await accessAction(actor,input,call,fresh,credential));
 }catch(err){
  const code=['DT_CONFLICT','DT_SIZE','DT_INVALID','DT_BASE_MISS'].includes(err.message)?err.message:'DT_DENIED';
  return reply({code},code==='DT_CONFLICT'?409:403);
 }
}
Deno.serve(accessRequest);
