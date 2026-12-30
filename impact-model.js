'use strict';

// Keep direct backlinks and transitive analysis on the same set of editable fields.
function variableReferences(type,t,lookup){
 const refs=new Map();
 if(!lookup.ids.size)return refs;
 function scan(text){
  if(typeof text!=='string')return;
  variableText(text,lookup,(v,rev)=>{
   if(rev&&(!v.history[Number(rev)-1]&&Number(rev)!==v.history.length+1))return;
   refs.set(v.id+':'+(rev||''),{v,rev,text});
  });
 }
 if(type==='term'){scan(t.definition);scan(t.body);}
 if(type==='question'){scan(t.title);scan(t.body);for(const a of t.answers||[])scan(a.text);}
 if(['task','note','event'].includes(type)){scan(t.title);scan(t.body);}
 if(type==='message')scan(t.body?.replace(/@\[[^\]\n]+\]\([-\w]+\)/g,' '));
 if(type==='document'){
  scan(t.title);
  for(const block of t.blocks||[])if(block.kind!=='code')
   scan(block.text?.replace(/!?\[\[[^\]\n]+\]\]|\[[^\]\n]+\]\([^\s)]+\)/g,' '));
 }
 return refs;
}

// Edges point from the changed object to the object that needs review.
// Plain links are kept outside the traversable graph.
function impactIndex(d,pid){
 const records=new Map(),edges=new Map(),references=new Map(),plain=new Map();
 const folders=d.folders.filter(f=>f.project===pid);
 const nodeKey=id=>reviewKey('node',id,pid);
 function add(record){
  if(record.pid!==pid||!isActive(record.item))return;
  const {key,item,type}=record;
  records.set(key,{...record,title:item.title||item.body?.slice(0,90)||'Без названия',
   version:item.revision||item.fileRevision||item.contentRevision||item.rev||
    (['question','decision','risk','assumption','term'].includes(type)?item.history?.length:0)||null});
  if(Object.hasOwn(collections,type))plain.set(item.id,key);
 }
 const vars=variableLookup(d.projects.find(p=>p.id===pid));
 for(const item of vars.ids.values())if(!item.removed){
  const key=reviewKey('variable',item.id,pid);
  records.set(key,{type:'variable',key,item,pid,title:'$'+item.key,version:item.history.length+1});
 }
 for(const r of reviewObjects(d).values())add(r);
 for(const f of folders){
  for(const item of f.graph?.nodes||[])add({type:'node',item,key:nodeKey(item.id),pid});
  for(const item of f.reports||[])add({type:'report',item,key:reviewKey('report',item.id,pid),pid});
 }
 function connect(map,from,to,reason,anchor=''){
  if(!records.has(from)||!records.has(to)||from===to)return;
  if(!map.has(from))map.set(from,[]);
  map.get(from).push({from,to,reason,anchor});
 }
 function relate(a,b,reason){
  connect(references,a,b,reason);connect(references,b,a,reason);
 }
 const depends=(a,b,reason,anchor)=>connect(edges,a,b,reason,anchor);
 for(const f of folders){
  const ids=new Set(f.graph?.nodes.map(n=>n.id));
  for(const edge of f.graph?.edges||[]){
   if(!ids.has(edge.from)||!ids.has(edge.to))continue;
   const a=nodeKey(edge.from),b=nodeKey(edge.to);
   if(edge.kind==='dependency')depends(b,a,'зависит от источника');
   else if(edge.kind==='data')depends(a,b,'получает данные');
   else relate(a,b,edge.kind==='idea'?'связь идей':'ссылка графа');
  }
 }
 for(const {key,item:t,type} of records.values()){
  for(const {v,rev} of variableReferences(type,t,vars).values()){
   if(!rev)depends(reviewKey('variable',v.id,pid),key,'использует $'+v.key);
  }
  for(const id of t.links||[])relate(key,plain.get(id),'связанные объекты');
  if(type==='decision'){
   if(t.question)depends(reviewKey('question',t.question,pid),key,'основано на вопросе');
   if(t.previous)depends(reviewKey('decision',t.previous,pid),key,'заменяет решение');
  }
  if(type==='assumption'||type==='risk')depends(plain.get(t.pin?.id),key,'зафиксирован источник');
  if(type==='report'){
   depends(key,plain.get(t.task),'задача из отчёта');
   relate(plain.get(t.context),key,'контекст отчёта');
  }
  if(type==='note'){
   depends(plain.get(t.imageFile),key,'использует изображение');
   depends(plain.get(t.canvasFrame),key,'находится во фрейме');
   for(const a of [t.arrowFrom,t.arrowTo])depends(plain.get(a?.id),key,'привязана стрелка');
  }
  if(type==='message'){
   for(const a of t.attachments||[])depends(plain.get(a.fileId),key,'вложена версия файла');
   relate(plain.get(t.threadId),key,'ветка обсуждения');
  }
  if(type!=='document'&&type!=='note')continue;
  for(const block of t.blocks||[{text:t.body}]){
   if(block.kind==='code'||!block.text)continue;
   const visible=block.text.replace(/\x60[^\x60\n]*\x60|(?:https?:\/\/|mailto:|www\.)\S+/gi,'');
   for(const match of visible.matchAll(/\{\{term:([\w-]+)\}\}/gi)){
    depends(reviewKey('term',match[1],pid),key,'использует термин');
   }
   if(type!=='document')continue;
   for(const m of visible.matchAll(/(!?)\[\[([^\]\n]+)\]\]/g)){
    const ref=resolveWiki(d,m[2].split('|')[0],t.folder);
    if(!ref||ref.missingAnchor)continue;
    const target=plain.get(ref.item.id);
    if(m[1])depends(target,key,'встраивает содержимое',ref.anchor);
    else{
     connect(references,target,key,'ссылается на источник',ref.anchor);
     connect(references,key,target,'ссылка из документа');
    }
   }
  }
 }
 return {records,edges,references};
}

function impactTrace(index,start,depth=3,anchor=''){
 const {records,edges,references}=index,paths=new Map(),related=new Map();
 const source=records.get(start);
 if(!source||anchor&&!source.item.blocks?.some(b=>b.id===anchor))return null;
 const matches=edge=>!anchor||!edge.anchor||edge.anchor===anchor;
 const queue=[start],seen=new Set(queue);
 const limit=Math.min(5,Math.max(1,Number(depth)||1));
 for(let i=0;i<queue.length;i++){
  const key=queue[i],path=paths.get(key)||[];
  if(path.length>=limit)continue;
  for(const edge of edges.get(key)||[]){
   if(seen.has(edge.to)||key===start&&!matches(edge))continue;
   seen.add(edge.to);queue.push(edge.to);
   paths.set(edge.to,[...path,edge]);
  }
 }
 for(const edge of references.get(start)||[]){
  if(!seen.has(edge.to)&&matches(edge))related.set(edge.to,[edge]);
 }
 return {source,paths,related};
}
