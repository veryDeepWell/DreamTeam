'use strict';
// Loaded by both the browser and the trusted access gateway.
const DTAccess=(()=>{
 const rights={
  'project.read':'Открывать проект','project.edit':'Менять название, описание и состав',
  'folder.read':'Видеть папки и их содержимое','task.read':'Читать задачи','file.read':'Читать файлы и версии',
  'message.read':'Читать чат','canvas.read':'Видеть объекты доски','event.read':'Читать события',
  'questions.read':'Читать вопросы и ответы','decisions.read':'Читать журнал решений',
  'glossary.read':'Читать терминологию','assessments.read':'Читать тесты и риски',
  'folder.edit':'Настраивать папки, поля и модули','graph.edit':'Изменять граф',
  'task.edit':'Редактировать задачи','task.move':'Перемещать задачи между колонками',
  'document.read':'Читать документы','document.edit':'Редактировать документы и их версии',
  'canvas.edit':'Править содержимое доски','canvas.transform':'Менять положение и размер','canvas.group':'Группировать и компоновать',
  'message.edit':'Изменять сообщения чата','event.edit':'Редактировать календарь','file.edit':'Изменять файлы',
  'questions.edit':'Изменять вопросы и ответы','decisions.edit':'Изменять журнал решений','glossary.edit':'Изменять терминологию','assessments.edit':'Изменять тесты и риски',
  'item.create':'Создавать материалы','item.archive':'Архивировать и возвращать','item.delete':'Удалять и восстанавливать материалы'
 };
 const types={tasks:'task',documents:'document',notes:'canvas',messages:'message',events:'event',files:'file'};
 const projectTools=['questions','decisions','assessments','glossary'];
 const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
 const requireRule=(ok,why='Недостаточно прав для этого изменения.')=>{if(!ok)throw Error(why);};
 const unique=list=>new Set(list).size===list.length;
 function defaults(pid){
  const all=Object.keys(rights);
  return {id:pid,roles:[
   {id:'everyone',name:'Все участники',description:'Базовая роль',admin:false,allow:[]},
   {id:'guest',name:'Гость',description:'Чтение',admin:false,allow:all.filter(k=>k.endsWith('.read'))},
   {id:'member',name:'Участник',description:'Работа с материалами',admin:false,allow:all.filter(k=>!['project.edit','folder.edit','item.delete'].includes(k))},
   {id:'lead',name:'Руководитель',description:'Все текущие действия',admin:false,allow:all}
  ],people:[]};
 }
 function validate(policy){
  requireRule(Array.isArray(policy)&&unique(policy.map(p=>p.id)));
  for(const p of policy){
   requireRule(id(p.id)&&Array.isArray(p.roles)&&p.roles[0]?.id==='everyone'&&p.roles.length<=100&&unique(p.roles.map(r=>r.id)));
   requireRule(Array.isArray(p.people)&&unique(p.people.map(m=>m.id)));
   for(const r of p.roles){
    requireRule(id(r.id)&&typeof r.name==='string'&&r.name.trim()&&r.name.length<=80&&typeof r.description==='string'&&r.description.length<=300);
    requireRule(typeof r.admin==='boolean'&&!(r.admin&&r.id==='everyone')&&Array.isArray(r.allow)&&r.allow.every(k=>Object.hasOwn(rights,k)));
   }
   for(const m of p.people)requireRule(/^[a-f0-9-]{36}$/.test(m.id)&&Array.isArray(m.roles)&&unique(m.roles)&&m.roles.every(k=>k!=='everyone'&&p.roles.some(r=>r.id===k)));
   for(const s of [...p.roles,...p.people]){
    requireRule(!s.rules||Array.isArray(s.rules)&&unique(s.rules.map(r=>r.scope)));
    for(const r of s.rules||[]){
     requireRule(typeof r.scope==='string'&&/^(project|(folder|tool|item):[a-zA-Z0-9_-]{1,100}(:[a-z]+)?)$/.test(r.scope));
     for(const [k,v] of Object.entries(r.values))requireRule(Object.hasOwn(rights,k)&&(v===1||v===-1));
    }
   }
  }
  return policy;
 }
 function can(p,account,key,path=[]){
  if(!p||!Object.hasOwn(rights,key))return false;
  const person=p.people.find(m=>m.id===account);
  const roles=p.roles.filter(r=>person?.roles.includes(r.id));
  if(roles.some(r=>r.admin))return true;
  function override(s){
   if(!s?.rules)return 0;
   for(const scope of [...path].reverse().concat('project')){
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
 function projectView(db,policy,account){
  const visible=new Map(policy.filter(p=>can(p,account,'project.read')).map(p=>[p.id,p]));
  const projects=db.projects.filter(p=>visible.has(p.id)).map(p=>{
   const result={...p};
   for(const tool of projectTools)if(!can(visible.get(p.id),account,tool+'.read'))delete result[tool];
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
 function check(before,after,policy,account,profile){
  const get=pid=>policy.find(p=>p.id===pid);
  const need=(p,key,path=[])=>requireRule(can(p,account,'project.read')&&can(p,account,key,path),'Нет разрешения: '+rights[key]);
  requireRule(changed(before,after).every(k=>['people','projects','folders',...Object.keys(types)].includes(k)));
  const pairs=k=>{
   const map=new Map(after[k].map(x=>[x.id,x]));
   requireRule(map.size===after[k].length&&map.size===before[k].length);
   requireRule(before[k].every((x,i)=>x.id===after[k][i].id),'Порядок проектов, папок и участников меняет владелец.');
   return before[k].map(x=>{requireRule(map.has(x.id));return [x,map.get(x.id)];});
  };
  for(const [x,y] of pairs('people'))if(!equal(x,y))requireRule(x.id===profile&&changed(x,y).every(k=>['name','initials'].includes(k))&&y.name.trim()&&y.name.length<=100);
  for(const [x,y] of pairs('projects')){
   for(const k of changed(x,y)){
    requireRule(!['id','ownerId','createdBy','deletedAt','archivedAt'].includes(k));
    if(projectTools.includes(k)){
     need(get(x.id),k+'.read');
     need(get(x.id),k+'.edit');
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
    requireRule(!x||!y||x.folder===y.folder,'Перенос между папками доступен владельцу.');
    const ask=k=>need(p,k,path);
    ask(type+'.read');
    if(!x||!y){ask(type+'.edit');ask(!x?'item.create':'item.delete');continue;}
    for(const k of changed(x,y)){
     if(k==='archivedAt')ask('item.archive');
     else if(k==='deletedAt')ask('item.delete');
     else if(k==='lifecycleRev'&&(x.deletedAt!==y.deletedAt||x.archivedAt!==y.archivedAt))continue;
     else if(type==='task'&&['stage','posRev'].includes(k))ask('task.move');
     else if(type==='canvas'&&['x','y','width','height','rotation','posRev'].includes(k))ask('canvas.transform');
     else if(type==='canvas'&&['canvasGroup','canvasLayout','canvasFrame'].includes(k))ask('canvas.group');
     else ask(type+'.edit');
    }
   }
   const shared=before[key].filter(x=>next.has(x.id)).map(x=>x.id);
   after[key].filter(x=>old.has(x.id)).forEach((x,i)=>{
    if(x.id!==shared[i])need(get(folders.get(x.folder)),type==='task'?'task.move':type+'.edit',scope(before,x.folder,type,x.id));
   });
  }
 }
 function merge(db,view,next){
  const full={...db};
  for(const k of ['projects','folders','people',...Object.keys(types)]){
   const visible=new Set(view[k].map(x=>x.id)),original=new Map(db[k].map(x=>[x.id,x]));
   const byId=new Map(view[k].map(x=>[x.id,x]));
   const rows=next[k].map(x=>{
    const prior=byId.get(x.id),source=original.get(x.id);
    requireRule(!source||prior);
    if(!prior)return x;
    if(equal(prior,x))return source;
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
 function admin(p,user){
  const roles=p?.people.find(m=>m.id===user)?.roles;
  return p?.roles.some(r=>r.admin&&roles?.includes(r.id))||false;
 }
 // The complete protected suffix, including order, must survive a delegated edit.
 function delegated(old,next,user){
  requireRule(admin(old,user)&&old.id===next.id);
  const ceiling=rank(old,user),pivot=old.roles[ceiling].id;
  const after=next.roles.findIndex(r=>r.id===pivot);
  requireRule(after>0&&equal(old.roles[0],next.roles[0])&&equal(old.roles.slice(ceiling),next.roles.slice(after)));
  for(const id of new Set([...old.people,...next.people].map(m=>m.id))){
   const a=old.people.find(m=>m.id===id),b=next.people.find(m=>m.id===id);
   if(equal(a,b))continue;
   requireRule(id!==user&&rank(old,id)<ceiling&&rank(next,id)<after);
  }
  return next;
 }
 return {rights,types,projectTools,defaults,validate,can,scope,personal,projectView,check,merge,equal,rank,admin,delegated};
})();
