'use strict';
// Loaded by both the browser and the trusted access gateway.
const DTAccess=(()=>{
 const rights={
  'project.propose':'Только через предложения (ограничение правок)','project.review':'Принимать и отклонять предложения',
  'project.manage_roles':'Управлять младшими ролями','project.export':'Экспортировать проект и материалы','project.mcp':'Читать через Codex',
  'file.download':'Получать оригиналы и версии файлов','document.history':'Читать историю документа','document.restore':'Восстанавливать версии документов',
  'canvas.layout':'Изменять автокомпоновку','task.comment':'Комментировать задачи','tag.access':'Допуск по защищённому тегу',
  'project.read':'Открывать проект','project.edit':'Менять название, описание и состав',
  'folder.read':'Видеть папки и их содержимое','task.read':'Читать задачи','file.read':'Читать файлы и версии',
  'message.read':'Читать чат','canvas.read':'Видеть объекты доски','event.read':'Читать события',
  'questions.read':'Читать вопросы и ответы','decisions.read':'Читать журнал решений',
  'variables.read':'Читать переменные проекта','variables.edit':'Изменять переменные проекта',
  'glossary.read':'Читать терминологию','assessments.read':'Читать тесты и риски',
  'folder.edit':'Настраивать папки, поля и модули','graph.edit':'Изменять граф',
  'task.edit':'Редактировать задачи','task.move':'Перемещать задачи между колонками',
  'document.read':'Читать документы','document.edit':'Редактировать документы и их версии',
  'canvas.edit':'Править содержимое доски','canvas.transform':'Менять положение и размер','canvas.group':'Группировать и компоновать',
  'message.edit':'Изменять сообщения чата','event.edit':'Редактировать календарь','file.edit':'Изменять файлы',
  'questions.edit':'Изменять вопросы и ответы','decisions.edit':'Изменять журнал решений','glossary.edit':'Изменять терминологию','assessments.edit':'Изменять тесты и риски',
  'item.create':'Создавать материалы','item.move':'Переносить между папками проекта','item.archive':'Архивировать и возвращать','item.delete':'Удалять и восстанавливать материалы'
 };
 const types={tasks:'task',documents:'document',notes:'canvas',messages:'message',events:'event',files:'file'};
 const projectTools=['questions','decisions','assessments','glossary','variables','qaCatalog','testRuns'];
 const toolRight=tool=>['qaCatalog','testRuns'].includes(tool)?'assessments':tool;
 const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
 const requireRule=(ok,why='Недостаточно прав для этого изменения.')=>{if(!ok)throw Error(why);};
 const unique=list=>new Set(list).size===list.length;
 function defaults(pid){
  const all=Object.keys(rights).filter(k=>!['project.propose','project.review'].includes(k));
  return {id:pid,roles:[
   {id:'everyone',name:'Все участники',description:'Базовая роль',admin:false,allow:[]},
   {id:'guest',name:'Гость',description:'Чтение',admin:false,allow:all.filter(k=>k.endsWith('.read'))},
   {id:'member',name:'Участник',description:'Работа с материалами',admin:false,allow:all.filter(k=>!['project.edit','folder.edit','item.delete','tag.access','project.manage_roles','project.mcp','project.export'].includes(k))},
   {id:'lead',name:'Руководитель',description:'Управление и работа с материалами',admin:false,allow:all.filter(k=>k!=='tag.access')}
  ],people:[]};
 }
 function validate(policy){
  requireRule(Array.isArray(policy)&&unique(policy.map(p=>p.id)));
  for(const p of policy){
   requireRule(id(p.id)&&Array.isArray(p.roles)&&p.roles[0]?.id==='everyone'&&p.roles.length<=100&&unique(p.roles.map(r=>r.id)));
   requireRule(Array.isArray(p.people)&&unique(p.people.map(m=>m.id)));
   requireRule(!p.closed||Array.isArray(p.closed)&&p.closed.every(k=>/^(folder|item):[\w-]+$/.test(k)));
   requireRule(!p.tags||Array.isArray(p.tags)&&unique(p.tags.map(t=>t.id))&&p.tags.every(t=>id(t.id)&&typeof t.name==='string'&&t.name.trim()&&t.name.length<=100&&Array.isArray(t.items)&&t.items.every(id)));
   for(const r of p.roles){
    requireRule(id(r.id)&&typeof r.name==='string'&&r.name.trim()&&r.name.length<=80&&typeof r.description==='string'&&r.description.length<=300);
    requireRule(typeof r.admin==='boolean'&&!(r.admin&&r.id==='everyone')&&Array.isArray(r.allow)&&r.allow.every(k=>Object.hasOwn(rights,k)));
   }
   for(const m of p.people)requireRule(/^[a-f0-9-]{36}$/.test(m.id)&&Array.isArray(m.roles)&&unique(m.roles)&&m.roles.every(k=>k!=='everyone'&&p.roles.some(r=>r.id===k)));
   for(const s of [...p.roles,...p.people]){
    requireRule(!s.rules||Array.isArray(s.rules)&&unique(s.rules.map(r=>r.scope)));
    for(const r of s.rules||[]){
     requireRule(typeof r.scope==='string'&&/^(project|block:[\w-]{1,100}:[\w-]{1,100}|(tag|folder|tool|item):[a-zA-Z0-9_-]{1,100}(:[a-z]+)?)$/.test(r.scope));
     for(const [k,v] of Object.entries(r.values))requireRule(Object.hasOwn(rights,k)&&(v===1||v===-1));
    }
   }
  }
  return policy;
 }
 function can(p,account,key,path=[]){
  if(!p||!Object.hasOwn(rights,key))return false;
  if(key==='project.propose'&&admin(p,account))return false;
  if(['project.review','project.manage_roles'].includes(key)&&can(p,account,'project.propose'))return false;
  if(p.ownerId&&p.ownerId===account)return true;
  const person=p.people.find(m=>m.id===account);
  const roles=p.roles.filter(r=>person?.roles.includes(r.id));
  if(roles.some(r=>r.admin))return true;
  const item=path.find(x=>x.startsWith('item:'))?.slice(5);
  if(item&&p.tags?.some(t=>t.items.includes(item)&&!can(p,account,'tag.access',['tag:'+t.id])))return false;
  const boundary=path.findLastIndex(x=>p.closed?.includes(x));
  const scopes=boundary<0?[...path].reverse().concat('project'):path.slice(boundary).reverse();
  function override(s){
   if(!s?.rules)return 0;
   for(const scope of scopes){
    const value=s.rules.find(r=>r.scope===scope)?.values[key];
    if(value)return value;
   }
   return 0;
  }
  const personal=override(person);
  if(personal)return personal===1;
  const values=roles.map(override);
  if(values.includes(1))return true;
  if(values.includes(-1))return false;
  const base=override(p.roles[0]);
  if(boundary>=0&&!base)return false;
  return base?base===1:[p.roles[0],...roles].some(r=>r.allow.includes(key));
 }
 function scope(db,fid,type,item){
  const result=[];
  let f=db.folders.find(f=>f.id===fid);
  while(f){
   if(result.length>db.folders.length)throw Error('Цикл папок');
   result.unshift('folder:'+f.id);
   f=f.parentId?db.folders.find(x=>x.id===f.parentId):null;
  }
  if(type)result.push('tool:'+fid+':'+type);
  if(item)result.push('item:'+item);
  return result;
 }
 function personal(policy,account){
  return policy.filter(p=>can(p,account,'project.read')).map(p=>{
  const people=p.people.filter(m=>m.id===account);
   return {...p,people,roles:p.roles.filter(r=>r.id==='everyone'||people[0]?.roles.includes(r.id))};
  });
 }
 function guestDocs(db,policy,account,only){
  const normal=new Set(projectView(db,policy,account).documents.map(d=>d.id));
  const result=[];
  for(const d of db.documents){
   if(only&&only!==d.id||normal.has(d.id)||d.archivedAt||d.deletedAt)continue;
   const folder=db.folders.find(f=>f.id===d.folder);
   const p=policy.find(p=>p.id===folder?.project);
   if(!p||folder.archivedAt||folder.deletedAt)continue;
   const member=p.people.find(m=>m.id===account);
   const direct=[member,...p.roles.filter(r=>r.id==='everyone'||member?.roles.includes(r.id))].some(s=>s?.rules?.some(r=>r.scope==='item:'+d.id&&r.values['document.read']===1));
   if(direct&&can(p,account,'document.read',scope(db,d.folder,'document',d.id)))
    result.push({title:d.title,blocks:visibleDocument(db,p,account,d).blocks.map(b=>({kind:b.kind,text:b.text,checked:b.checked}))});
  }
  return result;
 }
 function visibleDocument(db,p,account,d){
  const path=scope(db,d.folder,'document',d.id);
  const allowed=b=>can(p,account,'document.read',[...path,'block:'+d.id+':'+b.id]);
  const blocks=(d.blocks||[]).filter(allowed);
  const partial=blocks.length!==(d.blocks||[]).length;
  const hiddenHistory=partial||!can(p,account,'document.history',path)||d.history?.some(v=>v.blocks?.some(b=>!allowed(b)));
  return {...d,...(partial?{blocks,partialView:true}:{}),...(d.history&&hiddenHistory?{history:[]}:{})};
 }
 function projectView(db,policy,account){
  const visible=new Map(policy.filter(p=>can(p,account,'project.read')).map(p=>[p.id,p]));
  const projects=db.projects.filter(p=>visible.has(p.id)).map(p=>{
   const result={...p};
   for(const tool of projectTools)if(!can(visible.get(p.id),account,toolRight(tool)+'.read'))delete result[tool];
   return result;
  });
  const folders=db.folders.filter(f=>{
   if(!visible.has(f.project))return false;
   const path=scope(db,f.id);
   return path.every((_,i)=>can(visible.get(f.project),account,'folder.read',path.slice(0,i+1)));
  });
  const map=new Map(folders.map(f=>[f.id,visible.get(f.project)]));
  const out={...db,projects,folders};
  for(const [key,type] of Object.entries(types)){
  out[key]=db[key].filter(x=>map.has(x.folder)&&can(map.get(x.folder),account,type+'.read',scope(db,x.folder,type,x.id)));
  }
  out.files=out.files.map(f=>can(map.get(f.folder),account,'file.download',scope(db,f.folder,'file',f.id))?f:
   {id:f.id,title:f.title,folder:f.folder,mime:'application/octet-stream',size:0,base64:'',links:[],restricted:true});
  out.documents=out.documents.map(d=>visibleDocument(db,map.get(d.folder),account,d));
  const ids=new Set(Object.keys(types).flatMap(k=>out[k].map(x=>x.id)));
  const clean=links=>links.filter(id=>ids.has(id));
  out.folders=folders.map(f=>{
   const result={...f};
   if(f.graph)result.graph={...f.graph,nodes:f.graph.nodes.map(n=>({...n,links:clean(n.links)}))};
   if(!can(map.get(f.id),account,'message.read',scope(db,f.id,'message')))delete result.chat;
   return result;
  });
  for(const key of Object.keys(types))out[key]=out[key].map(x=>({...x,links:clean(x.links)}));
  return out;
 }
 function equal(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
 }
 const changed=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!equal(a[k],b[k]));
 function check(before,after,policy,account,profile,workspaceOwner=false){
  const get=pid=>policy.find(p=>p.id===pid);
  const touched=new Set();
  const need=(p,key,path=[])=>{touched.add(p?.id);requireRule(can(p,account,'project.read')&&can(p,account,key,path),'Нет разрешения: '+rights[key]);};
  requireRule(changed(before,after).every(k=>(workspaceOwner&&k==='teamName')||['people','projects','folders',...Object.keys(types)].includes(k)));
  const pairs=k=>{
   const map=new Map(after[k].map(x=>[x.id,x]));
   const append=workspaceOwner&&k==='people';
   requireRule(map.size===after[k].length&&(append?map.size>=before[k].length:map.size===before[k].length));
   requireRule(before[k].every((x,i)=>x.id===after[k][i].id),'Порядок проектов, папок и участников меняет владелец.');
   return before[k].map(x=>{requireRule(map.has(x.id));return [x,map.get(x.id)];});
  };
  for(const [x,y] of pairs('people'))if(!equal(x,y))requireRule(x.id===profile&&changed(x,y).every(k=>['name','initials'].includes(k))&&y.name.trim()&&y.name.length<=100);
  for(const [x,y] of pairs('projects')){
   for(const k of changed(x,y)){
    requireRule(!['id','ownerId','createdBy','deletedAt','archivedAt'].includes(k));
    if(projectTools.includes(k)){
     need(get(x.id),toolRight(k)+'.read');
     need(get(x.id),toolRight(k)+'.edit');
     if(k==='variables'){
      const prior=new Map((x.variables||[]).map(v=>[v.id,v]));
      if((y.variables||[]).some(v=>Boolean(prior.get(v.id)?.removed)!==Boolean(v.removed)))need(get(x.id),'item.delete');
     }
     if(k==='questions'){
      const prior=new Map((x.questions||[]).map(q=>[q.id,q]));
      for(const q of y.questions||[]){
       const prev=prior.get(q.id);
       if(prev?.archivedAt!==q.archivedAt)need(get(x.id),'item.archive');
       if(prev?.archivedAt&&q.archivedAt)requireRule(equal(prev,q),'Сначала верните вопрос из архива.');
      }
     }
     const old=new Set((x[k]||[]).map(t=>t.id)),next=new Set((y[k]||[]).map(t=>t.id));
     if([...old].some(id=>!next.has(id)))need(get(x.id),'item.delete');
     if([...next].some(id=>!old.has(id)))need(get(x.id),'item.create');
    }else{
     requireRule(['title','description','participantIds','tone'].includes(k));
     need(get(x.id),'project.edit');
    }
   }
  }
  const folders=new Map(before.folders.map(f=>[f.id,f.project]));
  for(const [x,y] of pairs('folders')){
   for(const k of changed(x,y)){
    requireRule(!['project','parentId','deletedAt','archivedAt'].includes(k));
    const type=k==='chat'?'message':k==='canvasViewport'?'canvas':null;
    const path=scope(before,x.id,type);
    if(type)need(get(x.project),type+'.read',path);
    need(get(x.project),k==='graph'?'graph.edit':k==='chat'?'message.edit':k==='canvasViewport'?'canvas.transform':'folder.edit',path);
   }
  }
  for(const [key,type] of Object.entries(types)){
   const old=new Map(before[key].map(x=>[x.id,x])),next=new Map(after[key].map(x=>[x.id,x]));
   requireRule(next.size===after[key].length);
   for(const id of new Set([...old.keys(),...next.keys()])){
    const x=old.get(id),y=next.get(id);
    if(equal(x,y))continue;
    const fid=(x||y).folder,p=get(folders.get(fid)),path=scope(before,fid,type,id);
    if(x&&y&&x.folder!==y.folder){
     requireRule(folders.get(y.folder)===folders.get(x.folder),'Перенос между проектами запрещён.');
     need(p,'item.move',path);
     const to=scope(before,y.folder,type,id);
     for(const k of ['item.move','item.create',type+'.read',type+'.edit'])need(p,k,to);
    }
    const ask=k=>need(p,k,path);
    ask(type+'.read');
    if(type==='file')ask('file.download');
    if(type==='document'&&x){
     requireRule(!x.partialView,'Для изменения документа нужен доступ ко всем его блокам.');
     const records=new Map((y?.blocks||[]).map((b,i)=>[b.id,{b,i}]));
     for(const [i,b] of (x.blocks||[]).entries()){
      const current=records.get(b.id);
      if(!current||i!==current.i||!equal(b,current.b))need(p,'document.edit',[...path,'block:'+id+':'+b.id]);
     }
    }
    if(x&&y&&type==='document'&&!equal(x.history,y.history)){
     const prior=x.history||[],history=y.history||[];
     requireRule(history.length===prior.length+1&&equal(history.slice(0,-1),prior),'Историю редакций нельзя переписать.');
     if(y.versionReason?.startsWith('Восстанов')||prior.some(v=>v.title===y.title&&equal(v.blocks,y.blocks)))ask('document.restore');
    }
    if(!y&&p.tags?.some(t=>t.items.includes(id)))requireRule(false,'Сначала снимите защиту объекта в настройках прав.');
    if(!x||!y){ask(type+'.edit');ask(!x?'item.create':'item.delete');continue;}
    for(const k of changed(x,y)){
     if(k==='archivedAt')ask('item.archive');
     else if(k==='deletedAt')ask('item.delete');
     else if(k==='lifecycleRev'&&(x.deletedAt!==y.deletedAt||x.archivedAt!==y.archivedAt))continue;
     else if(type==='task'&&['stage','posRev'].includes(k))ask('task.move');
     else if(type==='canvas'&&['x','y','width','height','rotation','posRev'].includes(k))ask('canvas.transform');
     else if(type==='task'&&k==='comments')ask('task.comment');
     else if(type==='canvas'&&k==='canvasLayout'){ask('canvas.group');ask('canvas.layout');}
     else if(type==='canvas'&&['canvasGroup','canvasFrame'].includes(k))ask('canvas.group');
     else ask(type+'.edit');
    }
   }
   const shared=before[key].filter(x=>next.has(x.id)).map(x=>x.id);
   after[key].filter(x=>old.has(x.id)).forEach((x,i)=>{
    if(x.id!==shared[i])need(get(folders.get(x.folder)),type==='task'?'task.move':type+'.edit',scope(before,x.folder,type,x.id));
   });
  }
  return [...touched].filter(pid=>can(get(pid),account,'project.propose'));
 }
 // Project tools live inside the project. Compare their entries individually.
 function collections(db,pid){
  const project=db.projects.find(x=>x.id===pid);
  requireRule(project);
  const folders=db.folders.filter(f=>f.project===pid),ids=new Set(folders.map(f=>f.id));
  const result={projects:[Object.fromEntries(Object.entries(project).filter(([k])=>!projectTools.includes(k)))],folders};
  for(const k of projectTools)result[k]=project[k]||[];
  for(const k of Object.keys(types))result[k]=db[k].filter(x=>ids.has(x.folder));
  return result;
 }
 function delta(before,after,pid){
  const a=collections(before,pid),b=collections(after,pid),patch=[];
  for(const [key,rows] of Object.entries(a)){
   const old=new Map(rows.map(x=>[x.id,x])),next=new Map(b[key].map(x=>[x.id,x]));
   const order=[];
   for(const id of new Set([...old.keys(),...next.keys()])){
    const x=old.get(id)||null,y=next.get(id)||null;
    if(y)order.push(id);
    if(!equal(x,y))patch.push({key,id,before:x,after:y});
   }
   if(!equal(order,[...next.keys()]))patch.push({key,order:[...next.keys()],prior:[...old.keys()]});
  }
  return patch;
 }
 function replay(view,pid,patch,unordered=false){
  const result={...view},byKey=collections(view,pid);
  let project=byKey.projects[0];
  const nested={};
  for(const [key,rows] of Object.entries(byKey)){
   const edits=patch.filter(c=>c.key===key);
   if(!edits.length)continue;
   const map=new Map(rows.map(x=>[x.id,x]));
   for(const c of edits){
    if(c.order)continue;
    if(!equal(map.get(c.id)||null,c.before))throw Error('DT_CONFLICT');
    if(c.after){requireRule(c.id===c.after.id);map.set(c.id,c.after);}
    else map.delete(c.id);
   }
   const order=edits.find(c=>c.order)?.order||[...map.keys()];
   requireRule(order.length===map.size&&unique(order)&&order.every(id=>map.has(id)));
   const values=order.map(id=>map.get(id));
   if(key==='projects'){requireRule(values.length===1&&values[0].id===pid);project=values[0];}
   else if(projectTools.includes(key))nested[key]=values;
   else{
    const ids=new Set(rows.map(x=>x.id));
    let i=0;
    result[key]=view[key].flatMap(x=>!ids.has(x.id)?[x]:i<values.length?[values[i++]]:[]).concat(values.slice(i));
   }
  }
  result.projects=view.projects.map(x=>x.id!==pid?x:{...project,...Object.fromEntries(projectTools.filter(k=>Object.hasOwn(x,k)).map(k=>[k,x[k]])),...nested});
  const actual=delta(view,result,pid);
  if(unordered){
   const sortKey=c=>JSON.stringify([c.key,c.id]);
   const byKey=(a,b)=>sortKey(a)<sortKey(b)?-1:sortKey(a)>sortKey(b)?1:0;
   actual.sort(byKey);patch=patch.slice().sort(byKey);
  }
  if(!equal(actual,patch))throw Error('DT_CONFLICT');
  return result;
 }
 function merge(db,view,next){
  const full={...db,teamName:next.teamName};
  for(const k of ['projects','folders','people',...Object.keys(types)]){
   const visible=new Set(view[k].map(x=>x.id)),original=new Map(db[k].map(x=>[x.id,x]));
   const byId=new Map(view[k].map(x=>[x.id,x]));
   const rows=next[k].map(x=>{
    const prior=byId.get(x.id),source=original.get(x.id);
    requireRule(!source||prior);
    if(!prior)return x;
    if(equal(prior,x))return source;
    if(k==='documents'&&source.history?.length&&!prior.history?.length){
     const appended=x.history||[];
     requireRule(appended.length<=1);
     requireRule(source.history.length+appended.length<=100,'Достигнут предел истории.');
     x={...x,history:[...source.history,...appended]};
    }
    if(k==='projects'){
     const restored={...x};
     for(const tool of projectTools)if(Object.hasOwn(source,tool)&&!Object.hasOwn(prior,tool))restored[tool]=source[tool];
     return restored;
    }
    if(k==='folders'&&source.chat&&!prior.chat)x={...x,chat:source.chat};
    if(k==='folders'&&!equal(source.graph,prior.graph)){
     requireRule(equal(prior.graph,x.graph),'Граф содержит скрытые связи.');
     return {...x,graph:source.graph};
    }
    if(x.links&&!equal(source.links,prior.links)){
     requireRule(equal(x.links,prior.links),'Объект содержит скрытые связи.');
     return {...x,links:source.links};
    }
    return x;
   });
   let index=0;
   full[k]=[];
   for(const x of db[k])if(!visible.has(x.id))full[k].push(x);else if(index<rows.length)full[k].push(rows[index++]);
   full[k].push(...rows.slice(index));
  }
  return full;
 }
 function rank(p,user){
  const member=p.people.find(m=>m.id===user);
  return p.roles.reduce((max,r,i)=>member?.roles.includes(r.id)?i:max,0);
 }
 function checkMoves(before,after,policy,accounts){
  for(const [key,type] of Object.entries(types)){
   const old=new Map(before[key].map(x=>[x.id,x]));
   for(const y of after[key]){
    const x=old.get(y.id);
    if(!x||x.folder===y.folder)continue;
    const project=before.folders.find(f=>f.id===x.folder)?.project;
    const p=policy.find(p=>p.id===project);
    const source=scope(before,x.folder,type,x.id),dest=scope(after,y.folder,type,y.id);
    for(const user of [...accounts,'@everyone']){
     if(!can(p,user,'project.read'))continue;
     const readable=path=>path.every((s,i)=>!s.startsWith('folder:')||can(p,user,'folder.read',path.slice(0,i+1)))&&can(p,user,type+'.read',path);
     if(!readable(dest))continue;
     const same=k=>!can(p,user,k,dest)||can(p,user,k,source);
     requireRule(readable(source)&&same(type+'.edit')&&(type!=='file'||same('file.download'))&&(type!=='document'||same('document.history')),
      'Перенос расширяет доступ к материалу.');
     if(type==='document')for(const b of y.blocks){
      const part='block:'+y.id+':'+b.id;
      requireRule(!can(p,user,'document.read',[...dest,part])||can(p,user,'document.read',[...source,part]));
     }
    }
   }
  }
 }
 function admin(p,user){
  if(p?.ownerId===user&&user)return true;
  const roles=p?.people.find(m=>m.id===user)?.roles;
  return p?.roles.some(r=>r.admin&&roles?.includes(r.id))||false;
 }
 // The complete protected suffix, including order, must survive a delegated edit.
 function delegated(old,next,user){
  requireRule(can(old,user,'project.manage_roles')&&old.id===next.id);
  requireRule(equal(old.closed,next.closed)&&equal(old.tags,next.tags)&&old.ownerId===next.ownerId&&old.createdBy===next.createdBy);
  const ceiling=rank(old,user),pivot=old.roles[ceiling].id;
  const after=next.roles.findIndex(r=>r.id===pivot);
  requireRule(after>0&&equal(old.roles[0],next.roles[0])&&equal(old.roles.slice(ceiling),next.roles.slice(after)));
  for(const id of new Set([...old.people,...next.people].map(m=>m.id))){
   const a=old.people.find(m=>m.id===id),b=next.people.find(m=>m.id===id);
   if(equal(a,b))continue;
   requireRule(id!==user&&id!==old.ownerId&&rank(old,id)<ceiling&&rank(next,id)<after);
  }
  if(!admin(old,user)){
   const assigned=old.roles.filter(r=>r.id==='everyone'||old.people.find(m=>m.id===user)?.roles.includes(r.id));
   const delegatedKey=k=>can(old,user,k)&&!assigned.concat(old.people.filter(m=>m.id===user)).some(s=>s.rules?.some(r=>r.values[k]===-1));
   for(const r of next.roles.slice(1,after)){
    if(equal(r,old.roles.find(o=>o.id===r.id)))continue;
    const previous=old.roles.find(o=>o.id===r.id);
    requireRule(!previous?.admin&&!previous?.rules?.length&&!r.admin&&r.allow.every(delegatedKey)&&!r.rules?.length);
   }
   for(const m of next.people){
    const prev=old.people.find(x=>x.id===m.id);
    if(equal(m,prev))continue;
    requireRule(equal(prev?.rules,m.rules));
    for(const r of old.roles.filter(r=>prev?.roles.includes(r.id)))requireRule(!r.admin&&!r.rules?.length&&r.allow.every(delegatedKey));
    for(const r of next.roles.filter(r=>m.roles.includes(r.id)))requireRule(!r.admin&&!r.rules?.length&&r.allow.every(delegatedKey));
   }
   for(const r of old.roles)if(!next.roles.some(x=>x.id===r.id))requireRule(!r.admin&&!r.rules?.length&&r.allow.every(delegatedKey));
   for(const m of old.people)if(!next.people.some(x=>x.id===m.id))requireRule(!m.rules?.length&&!m.roles.length);
  }
  return next;
 }
 return {rights,types,projectTools,defaults,validate,can,scope,personal,guestDocs,projectView,delta,replay,check,checkMoves,merge,equal,rank,admin,delegated};
})();
