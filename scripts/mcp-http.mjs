// HTTP transport appended to the shared query functions by build-mcp-edge.cjs.
// Cache only the most recent projected index. Every call must pass a fresh SQL check.
let recent;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const fail=status=>new Response(null,{status,headers:{...headers,...(status===401?{'WWW-Authenticate':'Bearer'}:{}),...(status===405?{Allow:'POST'}:{})}});
async function readIndex(head,call){
 const chunks=[];
 let size=0;
 check(Array.isArray(head.parts)&&head.parts.length>0&&head.parts.length<=512,'Нет доступной копии.');
 for(let i=0;i<head.parts.length;i+=3){
  const keys=head.parts.slice(i,i+3);
  const parts=await call({expected:head.revision,keys});
  for(const key of keys){
   const text=parts?.[key];
   check(typeof text==='string'&&createHash('sha256').update(text).digest('hex')===key,'Повторите запрос.');
   const bytes=gunzipSync(Buffer.from(text,'base64'),{maxOutputLength:393216});
   size+=bytes.length;
   check(size<=40*1024*1024,'Размер пространства превышает лимит удалённого MCP. Используйте локальный сервер.');
   chunks.push(bytes);
  }
 }
 const db=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 return {revision:head.revision,workspaceUpdated:head.updated,updated:head.updated,projects:indexProjects(db)};
}
async function serveMcp(req){
 if(req.method!=='POST')return fail(405);
 // This is a server-to-server endpoint. Do not serve cross-origin browser clients.
 if(req.headers.has('origin'))return fail(403);
 const token=/^Bearer (dt_(?:ro|pr)_[a-f0-9]{64})$/i.exec(req.headers.get('authorization')||'')?.[1];
 if(!token)return fail(401);
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return fail(415);
 let message;
 try{
  let size=0;const chunks=[];
  for await(const part of req.body){
   size+=part.length;
   if(size>98304)return fail(413);
   chunks.push(part);
  }
  message=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(message?.jsonrpc!=='2.0'||typeof message.method!=='string')return fail(400);
 }catch{return fail(400);}
 try{
  const url=Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/dt_mcp_read';
  const apikey=Deno.env.get('SUPABASE_ANON_KEY');
  if(token.startsWith('dt_pr_')){
   const name=message.params?.name;
   const catalog=message.method==='tools/call'&&name==='project_items';
   const batch=name==='propose_batch'||name==='propose_edits';
   const propose=message.method==='tools/call'&&(batch||message.params?.name==='propose_change');
   if(propose&&(message.id===undefined||!message.params.arguments))return fail(400);
   const res=await fetch(Deno.env.get('SUPABASE_URL')+'/functions/v1/dreamteam-access',{
    method:'POST',redirect:'error',headers:{apikey,authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(catalog?{catalog:message.params.arguments||{}}:propose?{change:batch?{...message.params.arguments,kind:'batch'}:message.params.arguments}:{}),signal:AbortSignal.timeout(60000)});
   if(res.status===401)return fail(401);
   if(message.id===undefined)return new Response(null,{status:202,headers});
   const reply=result=>Response.json({jsonrpc:'2.0',id:message.id,result},{headers});
   if(!res.ok){
    if(message.method!=='tools/call')return fail(403);
    return reply({isError:true,content:[{type:'text',text:res.status===409?'Данные изменились. Прочитайте объект заново.':'Проверьте доступ, объект и параметры предложения.'}]});
   }
   const data=await res.json();
   if(catalog){
    if(!Number.isInteger(data.revision)||data.model)return fail(403);
    return reply({content:[{type:'text',text:JSON.stringify(data)}]});
   }
   if(propose)return reply({content:[{type:'text',text:JSON.stringify(data)}]});
   if(message.method==='tools/list'){
    const items=tool('project_items','Все разделы проекта. Начните без kind, чтобы получить типы, поля и операции. С kind доступны поиск query и список. С kind и id возвращается JSON записи по частям. Для продолжения передайте next как offset.',{project:str,kind:str,id:str,folder:str,query:str,...page},['project']);
    if(!data.suggest)return reply({tools:[...tools,items]});
    const change=tool('propose_change','Предложить одну правку на проверку человеку. Не применяет изменения. Передайте revision из чтения. Для document_block укажите индекс блока от нуля.',{
     project:str,id:str,revision:{type:'integer',minimum:1},kind:{type:'string',enum:['task_title','task_body','document_block','answer']},
     block:{type:'integer',minimum:0},text:{type:'string',minLength:1,maxLength:8000}
    },['project','id','revision','kind','text']);
    change.annotations.readOnlyHint=false;change.annotations.idempotentHint=false;
    const {id,kind,block,text,project,revision}=change.inputSchema.properties;
    const bundle=tool('propose_batch','Предложить пакет связанных правок одного проекта на общее согласование. Укажите цель и последствия в summary. Все правки относятся к одной revision. Для document_block нужен block от нуля.',{
     project,revision,title:{type:'string',minLength:1,maxLength:140},summary:{type:'string',minLength:1,maxLength:3000},
     changes:{type:'array',minItems:1,maxItems:50,items:{type:'object',additionalProperties:false,properties:{id,kind,block,text},required:['id','kind','text']}}
    },['project','revision','title','summary','changes']);
    bundle.annotations={...change.annotations};
    const edits=tool('propose_edits','Предложить 1–50 изменений разных инструментов на проверку. Сначала project_items без kind для схемы, затем прочитайте записи. op=create без id, с folder для разделов папки. Для остальных нужен id. Одна операция на запись. fields содержит только меняемые поля. Списки заменяются целиком. Нельзя менять доступ или подтверждать правки.',{
     project,revision,title:bundle.inputSchema.properties.title,summary:bundle.inputSchema.properties.summary,
     edits:{type:'array',minItems:1,maxItems:50,items:{type:'object',additionalProperties:false,properties:{kind:str,op:{type:'string',enum:['create','update','archive','comment','append','reply','choose','transition','trial','start','record','finish','cancel','add_stage','add_field']},id:str,folder:str,ref:str,fields:{type:'object',additionalProperties:true}},required:['kind','op']}}
    },['project','revision','title','summary','edits']);
    edits.annotations={...change.annotations};
    return reply({tools:[...tools,items,edits,bundle,change]});
   }
   const response=await handle(message,async()=>({...data,projects:indexProjects(data.model)}));
   if(message.method==='initialize'&&response?.result)response.result.instructions+=' Для всех разделов используйте project_items с project без kind, затем с kind и id. Не выдавайте предложения за применённые изменения.';
   return Response.json(response,{headers});
  }
  const call=async args=>{
   const r=await fetch(url,{method:'POST',redirect:'error',headers:{apikey,'Content-Type':'application/json'},
    body:JSON.stringify({token,...args}),signal:AbortSignal.timeout(15000)});
   const value=await r.json();
   if(!r.ok)throw Error(value.message==='DT_DENIED'?'denied':'Повторите запрос к облаку.');
   return value;
  };
  const fingerprint=createHash('sha256').update(token).digest('hex');
  const cached=recent?.fingerprint===fingerprint?recent.data:null;
  let head;
  try{head=await call({expected:cached?.revision||0});}
  catch(error){
   if(error.message!=='denied')throw error;
   const scoped=await fetch(Deno.env.get('SUPABASE_URL')+'/functions/v1/dreamteam-access',{
    method:'POST',redirect:'error',headers:{apikey,authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:'{}',signal:AbortSignal.timeout(45000)});
   if(!scoped.ok)return fail(scoped.status===401?401:403);
   if(message.id===undefined)return new Response(null,{status:202,headers});
   const data=await scoped.json();
   return Response.json(await handle(message,async()=>({...data,projects:indexProjects(data.model)})),{headers});
  }
  if(!head?.revision)return fail(401);
  if(message.id===undefined)return new Response(null,{status:202,headers});
  const result=await handle(message,async()=>{
   if(cached?.revision===head.revision)return cached;
   const data=await readIndex(head,call);
   recent={fingerprint,data};
   return data;
  });
  return Response.json(result,{headers});
 }catch(err){return fail(err.message==='denied'?401:502);}
}
