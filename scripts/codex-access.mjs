// A project key is a separate principal. Always intersect its role with the issuer's current view.
async function codexAction(actor,input,ctx,all,call,credential,review=null){
 const {space,action,project,role,ticket}=input,epoch=ctx.version;
 const broker=(op,opts={})=>call('codex',{op,opts:{project,role,epoch,...opts}});
 const requireAccess=condition=>{if(!condition)throw Error('DT_DENIED');};
 const allowed=p=>p&&DTAccess.can(p,actor,'project.read')&&DTAccess.can(p,actor,'project.mcp');
 const asRole=(p,id)=>({...p,people:[{id:'codex',roles:[id]}]});
 function roles(p){
  return p.roles.filter(r=>!r.admin&&r.id!=='everyone'&&DTAccess.can(asRole(p,r.id),'codex','project.read'));
 }
 if(action==='codex-list'){
  const status=await broker('list');
  return {...status,projects:all.filter(allowed).map(p=>({id:p.id,roles:roles(p).map(({id,name})=>({id,name}))}))};
 }
 if(action==='codex-revoke')return broker('revoke');

 const p=all.find(p=>p.id===project);
 requireAccess(epoch&&allowed(p)&&roles(p).some(r=>r.id===role));
 const bot=asRole(p,role);
 if(action==='codex-issue')return broker('issue',{suggest:input.suggest===true});
 const rpc=(action,args={})=>call(action,{epoch,...args});
 const {head,db}=review||await accessLoad(rpc,(await rpc('head')).revision,null,space);
 const mine=DTAccess.projectView(db,[p],actor);
 const view=DTAccess.projectView(mine,[bot],'codex');
 const visible=view.projects.find(x=>x.id===project&&isActive(x));
 requireAccess(visible);
 const folders=view.folders.filter(f=>isActive(f)&&f.project===project).map(({id,title,project})=>({id,title,project}));
 const inFolder=x=>isActive(x)&&folders.some(f=>f.id===x.folder);
 const tasks=view.tasks.filter(inFolder),documents=view.documents.filter(inFolder);
 const ids=new Set([...tasks,...documents].map(x=>x.id));
 const links=x=>(x.links||[]).filter(id=>ids.has(id));
 const suggest=credential?.suggest===true;
 if(action==='codex-read'){
  requireAccess(credential&&credential.version===epoch);
  if(input.catalog)return {revision:head.revision,...projectCatalog(view,visible,input.catalog)};
  const {id,title,description,questions,decisions}=visible;
  const items=xs=>xs?.filter(isActive).map(x=>({...x,links:links(x)}));
  return {suggest,revision:head.revision,updated:head.updated,model:{
   projects:[{id,title,description,questions:items(questions),decisions:items(decisions)}],folders,
   tasks:tasks.map(({id,title,folder,stage,no,body,checks,comments,owner,due,links:refs})=>({id,title,folder,stage,no,body,checks,comments,owner,due,links:links({links:refs})})),
   documents:documents.map(({id,title,folder,owner,blocks,updatedAt,links:refs})=>({id,title,folder,owner,blocks,updatedAt,links:links({links:refs})}))
  }};
 }
 const check=(key,path=[])=>requireAccess(DTAccess.can(p,actor,key,path)&&DTAccess.can(bot,'codex',key,path));
 function prepare(change){
  if(change.kind!=='batch')return single(change);
  if(change.edits)return projectEditPlan({db,mine,view,actor,p,bot,profile:ctx.profile,change,stored:review?.change});
  const {title,summary,changes}=change;
  requireAccess(typeof title==='string'&&title.trim()&&title.length<=140&&typeof summary==='string'&&summary.trim()&&summary.length<=3000);
  requireAccess(Array.isArray(changes)&&changes.length>0&&changes.length<=50);
  const seen=new Set(),drafts=new Map();
  const parts=changes.map(item=>{
   requireAccess(!Object.hasOwn(item,'project')&&!Object.hasOwn(item,'revision'));
   const key=JSON.stringify([item.id,item.kind,item.kind==='document_block'?item.block:null]);
   requireAccess(!seen.has(key));seen.add(key);
   return single(item,drafts);
  });
  const record={kind:'batch',title,summary,changes:parts.map(x=>x.record)};
  return {record,apply(){
   for(const part of parts)part.apply();
   for(const finish of drafts.values())finish.commit();
  }};
 }
 function single(change,drafts){
  const {kind,id,text,block}=change;
  requireAccess(typeof text==='string'&&text.trim()&&text.length<=8000&&typeof id==='string');
  let target,before,apply;
  if(kind==='answer'){
   target=visible.questions?.find(x=>x.id===id&&isActive(x));
   requireAccess(target);check('questions.edit');
   before=target.body;
   apply=()=>changeQuestion(db,project,ctx.profile,'reply',{id,text});
  }else if(kind==='task_body'||kind==='task_title'){
   target=tasks.find(x=>x.id===id);
   requireAccess(target);
   const path=DTAccess.scope(db,target.folder,'task',id);
   check('task.edit',path);
   const field=kind==='task_body'?'body':'title';
   before=target[field]||'';
   apply=()=>{db.tasks.find(x=>x.id===id)[field]=text;};
  }else if(kind==='document_block'){
   target=documents.find(x=>x.id===id);
   const source=db.documents.find(x=>x.id===id);
   requireAccess(target&&Number.isInteger(block)&&block>=0&&target.blocks[block]&&DTAccess.equal(target.blocks,source.blocks));
   const path=DTAccess.scope(db,target.folder,'document',id);
   check('document.edit',path);
   check('document.edit',[...path,'block:'+id+':'+target.blocks[block].id]);
   before=target.blocks[block].text;
   apply=()=>{
    const draft=drafts?.get(id)?.draft||structuredClone(source);
    draft.blocks[block].text=text;
    const commit=()=>{
     const updated=commitDocument(db,draft,source.revision,{actor:ctx.profile,reason:'Предложение Codex'});
     if(source.history?.some(v=>DTAccess.equal(v.blocks,updated.blocks)))check('document.restore',path);
    };
    if(drafts)drafts.set(id,{draft,commit});else commit();
   };
  }else throw Error('DT_INVALID');
  requireAccess(kind==='answer'||before!==text);
  const stamp=accessDigest(JSON.stringify(target));
  return {apply,record:{id,kind,text,title:target.title,before,stamp,...(kind==='document_block'?{block}:{})}};
 }
 if(review){
  const prepared=prepare(review.change);
  if(!DTAccess.equal(prepared.record,review.change))throw Error('DT_CONFLICT');
  return prepared;
 }
 if(action==='codex-propose'){
  requireAccess(suggest&&credential.version===epoch&&input.change?.project===project);
  if(input.change.revision!==head.revision)throw Error('DT_CONFLICT');
  const {record,apply}=prepare(input.change);
  apply();if(!validModel(db))throw Error('DT_INVALID');
  return broker('propose',{token:credential.token,revision:head.revision,change:record});
 }
 const queue=await broker('queue');
 if(action==='codex-queue')return queue.map(q=>{
  try{
   if(q.change&&DTAccess.equal(prepare(q.change).record,q.change))return q;
  }catch{}
  return {id:q.id,created:q.created,stale:true};
 });
 throw Error('DT_DENIED');
}
