'use strict';
const reviewLimit=1000;
const reviewTypes={...typeLabel,term:'Термин',question:'Вопрос',decision:'Решение',...assessmentKinds,assumption:'Тест'};
function reviewKey(type,id,pid=''){return [type,pid,id].join(':');}
function reviewObjects(d){
 const result=new Map(),folders=new Map(d.folders.map(f=>[f.id,f.project]));
 function add(type,item,projectId=''){
  if(item.deletedAt)return;
  const key=reviewKey(type,item.id,projectId);
  result.set(key,{key,type,item,pid:projectId||folders.get(item.folder)});
 }
 for(const [type,collection] of Object.entries(collections))for(const item of d[collection])add(type,item);
 for(const p of d.projects){
  for(const t of p.glossary||[])add('term',t,p.id);
  for(const r of p.assessments||[])add(r.kind,r,p.id);
  for(const r of p.decisions||[])add('decision',r,p.id);
  for(const q of p.questions||[])add('question',q,p.id);
 }
 return result;
}
const reviewFields={
 'Название':['title'],'Описание':['body','definition','domain','aliases'],'Исполнитель':['owner','to','audience'],
 'Столбец':['stage'],'Срок':['due'],'Расписание':['day','time','endDay','endTime','timeZone','allDay','recurrence','exceptions'],
 'Теги':['tag','tags'],'Папка':['folder'],'Связи':['links','attachments','cover'],'Архив':['archivedAt'],
 'Комментарии':['comments'],'Чек-лист':['checks'],'Реакции':['reactions','pinned'],
 'Прогон':[],'Проверка':['mode','method','condition','state','evidence','result','source','pin'],'Оценка риска':['rating'],
 'Ответ':['answers'],'Решение':['history'],'Редакция':['versionId','revision','fileRevision'],
 'Оформление':['color','canvasLocked','canvasHidden','canvasKind','canvasLayout','canvasFrame','canvasGroup','rotation','width','height','arrowFrom','arrowTo']
};
function reviewSnapshot(d){
 const state=new Map();
 for(const [key,{item,type,pid}] of reviewObjects(d)){
  const fields={};
  for(const [label,keys] of Object.entries(reviewFields)){
   if(label==='Решение'&&!['question','decision'].includes(type))continue;
   if(keys.some(k=>item[k]!==undefined))fields[label]=JSON.stringify(keys.map(k=>item[k]));
  }
  fields['Проект']=pid;
  if(type==='assumption')fields['Прогон']=item.trials?.length||0;
  if(type==='term')fields['Редакция']=item.history.length;
  state.set(key,fields);
 }
 return state;
}
function reviewProfile(journal,user){
 return journal?.profiles.find(x=>x.user===user)||{user,read:[],later:[],watch:[],mute:[]};
}
function reviewGraph(objects,pid){
 const ids=new Map(),edges=new Map();
 for(const [key,r] of objects)if(r.pid===pid){
  if(!['term','question','decision','risk','assumption'].includes(r.type))ids.set(r.item.id,key);
  edges.set(key,{out:[],in:[]});
 }
 for(const [key,edge] of edges)for(const id of objects.get(key).item.links||[]){
  const target=ids.get(id);if(!target||target===key)continue;
  edge.out.push(target);edges.get(target).in.push(key);
 }
 return edges;
}
function reviewArea(graph,{key,direction,depth}){
 if(!graph.has(key)||!['in','out','both'].includes(direction)||![1,2,3].includes(depth))return [];
 const seen=new Set([key]);let layer=[key];
 for(let i=0;i<depth&&layer.length;i++){
  const next=[];
  for(const id of layer){
   const edge=graph.get(id);
   for(const target of direction==='both'?[...edge.in,...edge.out]:edge[direction]){
    if(!seen.has(target)){seen.add(target);next.push(target);}
   }
  }
  layer=next;
 }
 seen.delete(key);return [...seen].sort();
}
function reviewUpdate(journal,user,field,ids,on){
 if(!['read','later','watch','mute'].includes(field))throw Error('Неизвестное действие обзора.');
 const profile=reviewProfile(journal,user);
 if(!journal.profiles.includes(profile))journal.profiles.push(profile);
 const values=new Set(profile[field]);
 for(const id of ids)on?values.add(id):values.delete(id);
 profile[field]=[...values];
}
function reviewCommit(info,before,d,actor){
 const after=reviewSnapshot(d),objects=reviewObjects(d),at=Date.now();
 const journal=info.review||{events:[],profiles:[]};
 const added=[];
 for(const [key,fields] of after){
  const old=before.get(key),{type,item}=objects.get(key);
  const changes=old?[...new Set([...Object.keys(old),...Object.keys(fields)])].filter(k=>fields[k]!==old[k]):['Создание'];
  if(!changes.length)continue;
  const version=type==='file'||type==='document'?item.versionId||'':'';
  const answer=type==='question'?(changes.includes('Решение')?questionChoice(item):changes.includes('Ответ')?item.answers.at(-1)?.id:''):'';
  added.push({key,changes,actor,at,id:uid(),version,answer});
 }
 if(!added.length&&!info.review)return;
 journal.events=[...journal.events.filter(x=>after.has(x.key)),...added].slice(-reviewLimit);
 const valid=new Set(journal.events.map(x=>x.id));
 for(const profile of journal.profiles){
  for(const field of ['read','later'])profile[field]=profile[field].filter(id=>valid.has(id));
  for(const field of ['watch','mute'])profile[field]=profile[field].filter(key=>after.has(key));
  if(profile.areas)profile.areas=profile.areas.filter(rule=>after.has(rule.key));
 }
 info.review=journal;
}
function reviewRows(d,journal,user,pid){
 if(!journal?.events.length)return [];
 const objects=reviewObjects(d),prefs=reviewProfile(journal,user);
 const read=new Set(prefs.read),later=new Set(prefs.later),watch=new Set(prefs.watch),mute=new Set(prefs.mute);
 const area=new Set();
 if(prefs.areas?.length){
  const graph=reviewGraph(objects,pid);
  for(const rule of prefs.areas)for(const key of reviewArea(graph,rule))area.add(key);
 }
 const tasks=new Set(d.tasks.filter(t=>isActive(t)&&t.owner===user).map(t=>t.id));
 const related=new Set(d.tasks.filter(t=>tasks.has(t.id)).flatMap(t=>t.links));
 const result=[];
 for(const event of [...journal.events].reverse()){
  const ref=objects.get(event.key);if(!ref||ref.pid!==pid)continue;
  const {item,type,key}=ref,reasons=[];
  const mine=item.owner===user||type==='decision'&&item.members.includes(user),mentioned=type==='message'&&item.mentions?.includes(user);
  const needs=type==='question'&&!questionChoice(item)&&!item.answers.some(a=>a.owner===user)&&(item.to===user||item.audience==='team'&&!mine);
  const linked=(item.links||[]).some(id=>tasks.has(id))||(!['term','question','decision','risk','assumption'].includes(type)&&related.has(item.id));
  if(watch.has(key))reasons.push('Вы подписаны');
  if(area.has(key))reasons.push('Подписка на связанные объекты');
  if(needs)reasons.push('Нужен ваш ответ');
  if(mentioned)reasons.push('Вас упомянули');
  if(linked)reasons.push('Связано с вашей задачей');
  if(mine)reasons.push(type==='task'?'Ваша задача':'Ваш материал');
  if(!reasons.length)reasons.push(event.actor===user?'Ваша правка':'Изменения проекта');
  const watched=watch.has(key)||area.has(key);
  result.push({...ref,event,reasons,needs,watched,work:mine||linked||needs||mentioned||watched,
   important:needs||mentioned||watched,linked,read:read.has(event.id),later:later.has(event.id),muted:mute.has(key)});
 }
 return result;
}
function reviewFilter(rows,{mode,kind,since,focus,change}){
 return rows.filter(r=>{
  if(kind&&r.type!==kind||since&&r.event.at<since)return false;
  if(change&&!r.event.changes.includes(change))return false;
  if(mode==='muted'?!r.muted:r.muted)return false;
  if(mode==='later'&&!r.later||mode==='unread'&&(r.read||r.later))return false;
  if(focus==='work')return r.work;
  if(focus==='watch')return r.watched;
  if(focus==='needs')return r.needs;
  if(focus==='important')return r.important;
  if(focus==='requirements')return ['document','term'].includes(r.type);
  if(focus==='versions')return r.linked&&['document','file'].includes(r.type)&&r.event.changes.includes('Редакция');
  return true;
 });
}

