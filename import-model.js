'use strict';

// Keep validation strict for new decisions. Imported exports may lack a rationale.
function prepareWorkspaceFile(raw){
 const model=upgradeWorkspace(raw);
 let missingReasons=0;
 if(Array.isArray(model?.projects))for(const p of model.projects){
  if(!Array.isArray(p?.decisions))continue;
  for(const decision of p.decisions){
   if(typeof decision?.reason==='string'&&!decision.reason.trim()){
    decision.reason='Обоснование не указано в исходном файле.';
    missingReasons++;
   }
  }
 }
 if(!validModel(model))throw Error('Формат копии DreamTeam не распознан.');
 return {model,missingReasons};
}
function importStable(value){if(Array.isArray(value))return '['+value.map(importStable).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).filter(k=>value[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+importStable(value[k])).join(',')+'}';return JSON.stringify(value);}
function workspaceImportStamp(model){return importStable(packWorkspace(model));}
function importRows(model){const rows=Object.entries(collections).flatMap(([type,key])=>model[key].map(item=>({key:type+':'+item.id,type,item,folder:item.folder})));for(const f of model.folders){for(const item of folderGraph(f).nodes)rows.push({key:'graphNode:'+f.id+':'+item.id,type:'graphNode',item,folder:f.id});for(const item of folderGraph(f).edges)rows.push({key:'graphEdge:'+f.id+':'+item.id,type:'graphEdge',item,folder:f.id});}return rows;}
function makeWorkspaceImportPlan(current,incoming,mode='copy'){
 if(!['copy','update','replace'].includes(mode)||!validModel(current)||!validModel(incoming))throw Error('Импорт требует исправные данные DreamTeam.');
 const source=structuredClone(incoming);source.events=source.events.map(e=>normalizeCalendarEvent(e,calendarDefaultZone(source)));const existing=importRows(current),rows=importRows(source).map(row=>{const target=existing.find(r=>r.type===row.type&&r.item.id===row.item.id&&(row.type!=='graphEdge'||r.folder===row.folder));return {...row,targetId:target?.item.id||'',status:target?importStable(row.item)===importStable(target.item)?'same':'conflict':'new'};});
 return {mode,source,baseStamp:workspaceImportStamp(current),rows,decisions:new Map(),allocated:new Map(),createdAt:Date.now()};
}
function importAllocate(plan,key){if(!plan.allocated.has(key))plan.allocated.set(key,uid());return plan.allocated.get(key);}
function importVersionMap(plan,kind,id,versions,oldVersions,copy){const map=new Map();for(const version of versions){let target;if(copy)target=importAllocate(plan,kind+'/'+id+'/'+version.id);else{const old=oldVersions.find(v=>v.id===version.id),content=v=>kind==='file'?{title:v.title,mime:v.mime,size:v.size,base64:v.base64,asset:v.asset}:{title:v.title,owner:v.owner,tags:v.tags,blocks:v.blocks,links:v.links,props:v.props};if(old&&importStable(content(old))===importStable(content(version)))target=old.id;else if(!old)target=oldVersions.find(v=>importStable(content(v))===importStable(content(version)))?.id||version.id;else target=oldVersions.find(v=>importStable(content(v))===importStable(content(version)))?.id||importAllocate(plan,kind+'/'+id+'/'+version.id);}map.set(version.id,target);}return map;}
function buildWorkspaceImport(current,plan){
 if(workspaceImportStamp(current)!==plan.baseStamp)throw Error('Пространство изменилось после предварительного отчёта. Обновите отчёт перед импортом.');
 if(plan.mode==='replace')return {model:structuredClone(plan.source),counts:{added:plan.rows.length,updated:0,kept:0},warnings:['Текущее пространство будет целиком заменено.'],mappings:[]};
 const source=plan.source,result=structuredClone(current),copy=plan.mode==='copy',warnings=[],mappings=[],ids=new Map(),people=new Map(),folderMaps=new Map(),fileMaps=new Map(),docMaps=new Map(),blockMaps=new Map(),graphMaps=new Map(),counts={added:0,updated:0,kept:0};
 const sourceRecords=[...source.projects.map(item=>({type:'project',item})),...source.folders.map(item=>({type:'folder',item})),...Object.entries(collections).flatMap(([type,key])=>source[key].map(item=>({type,item})))];
 const targetRecord=id=>current.projects.some(p=>p.id===id)?'project':current.folders.some(f=>f.id===id)?'folder':lookup(current,id)?.type||lifeLookup(current,id)?.type;
 for(const {type,item} of sourceRecords){const found=targetRecord(item.id);if(!copy&&found&&found!==type)throw Error('ID '+item.id+' занят объектом другого типа. Используйте импорт отдельной копии.');const id=copy?importAllocate(plan,'object/'+item.id):item.id;ids.set(item.id,id);if(id!==item.id)mappings.push({kind:type,from:item.id,to:id});}
 const mapped=id=>ids.get(id)||id;
 for(const p of source.people){const old=current.people.find(x=>x.id===p.id);let id=p.id;if(old&&copy&&importStable(old)!==importStable(p))id=importAllocate(plan,'person/'+p.id);people.set(p.id,id);if(!result.people.some(x=>x.id===id))result.people.push({...p,id});if(id!==p.id)mappings.push({kind:'person',from:p.id,to:id});}
 for(const p of source.people){const old=current.people.find(x=>x.id===p.id);if(!copy&&old&&importStable(old)!==importStable(p))warnings.push('Участник «'+p.name+'» сопоставлен с местным «'+old.name+'» по ID '+p.id+'. Местный профиль сохранён.');}
 const person=id=>people.get(id)||id;
 const groupMaps=new Map();
 for(const f of source.folders){const from=canvasGroupMap(source,f.id),target=current.folders.find(t=>t.id===mapped(f.id)),existing=target?canvasGroupMap(current,target.id):new Map(),map=new Map();for(const g of [...from.values()].sort((a,b)=>canvasGroupPathFrom(from,a.id).length-canvasGroupPathFrom(from,b.id).length)){let id=copy?importAllocate(plan,'canvas-group/'+f.id+'/'+g.id):g.id;const candidate={...g,id,...(g.parentId?{parentId:map.get(g.parentId)||g.parentId}:{})};if(!copy&&existing.has(id)&&importStable(existing.get(id))!==importStable(candidate)){const match=[...existing.values()].find(t=>importStable({...t,id:'_'})===importStable({...candidate,id:'_'}));id=match?.id||importAllocate(plan,'canvas-group/'+f.id+'/'+g.id);warnings.push('Конфликт настроек группы «'+g.name+'»: входящая группа сохранена отдельно.');}map.set(g.id,id);}groupMaps.set(f.id,map);}
 const group=(folderId,id)=>groupMaps.get(folderId)?.get(id)||id;
 for(const p of source.projects){
  let dest=result.projects.find(x=>x.id===mapped(p.id));
  if(!dest){dest={...structuredClone(p),id:mapped(p.id)};delete dest.questions;delete dest.glossary;delete dest.variables;delete dest.decisions;delete dest.assessments;delete dest.testRuns;if(dest.participantIds)dest.participantIds=dest.participantIds.map(person);result.projects.push(dest);}
  if(p.decisions?.length){
   const incoming=structuredClone(p.decisions),local=new Map((dest.decisions||[]).map(r=>[r.id,r]));
   for(const r of incoming){
    r.owner=person(r.owner);r.members=r.members.map(person);
    for(const h of r.history)h.actor=person(h.actor);
    r.links=r.links.filter(id=>!copy||ids.has(id)).map(mapped);
    if(copy&&r.question){
     r.question=importAllocate(plan,'question/'+p.id+'/'+r.question);
     if(r.answer)r.answer=importAllocate(plan,'question/'+p.id+'/'+r.answer);
    }
   }
   if(incoming.some(r=>local.has(r.id)&&importStable(local.get(r.id))!==importStable(r))){
    warnings.push('Журнал решений проекта «'+p.title+'» отличается. Сохранён весь местный журнал. Для просмотра входящего журнала импортируйте отдельную копию.');
   }else dest.decisions=[...local.values(),...incoming.filter(r=>!local.has(r.id))];
  }
  for(const variable of p.variables||[]){
   const next=structuredClone(variable);
   for(const v of [next,...next.history])v.actor=person(v.actor);
   const local=dest.variables?.find(v=>v.id===next.id);
   if(local&&importStable(local)===importStable(next))continue;
   (dest.variables??=[]).push(next);
   if(!validVariables(dest,()=>true))throw Error('Конфликт переменной $'+next.key+'. Импортируйте проект отдельной копией.');
  }
  for(const term of p.glossary||[]){
   const local=dest.glossary?.find(t=>t.id===term.id);
   if(local){if(importStable(local)!==importStable(term))warnings.push('Сохранена местная версия термина «'+local.title+'».');continue;}
   const next=structuredClone(term);
   for(const v of [next,...next.history]){
    v.owner=person(v.owner);v.actor=person(v.actor);
    v.links=v.links.filter(id=>!copy||ids.has(id)).map(mapped);
   }
   (dest.glossary??=[]).push(next);
  }
  for(const q of p.questions||[]){
   const local=dest.questions?.find(x=>x.id===q.id);
   if(local){if(importStable(local)!==importStable(q))warnings.push('Сохранена местная версия вопроса «'+local.title+'».');continue;}
   const qid=id=>copy&&id?importAllocate(plan,'question/'+p.id+'/'+id):id;
   const next=structuredClone(q);
   next.id=qid(q.id);next.owner=person(q.owner);next.to=person(q.to);
   next.links=q.links.filter(id=>!copy||ids.has(id)).map(mapped);
   for(const a of next.answers){a.id=qid(a.id);a.owner=person(a.owner);}
   for(const h of next.history){h.answer=qid(h.answer);h.owner=person(h.owner);}
   (dest.questions??=[]).push(next);
  }
 }
 for(const f of source.folders)if(!result.folders.some(x=>x.id===mapped(f.id))){const next={...structuredClone(f),id:mapped(f.id),project:mapped(f.project),...(f.parentId?{parentId:mapped(f.parentId)}:{})};delete next.graph;delete next.reportViews;delete next.reportForms;delete next.reports;if(next.canvasGroups)next.canvasGroups=next.canvasGroups.map(g=>({...g,id:group(f.id,g.id),...(g.parentId?{parentId:group(f.id,g.parentId)}:{})}));if(next.chat)next.chat.readStates=next.chat.readStates.map(r=>({...r,personId:person(r.personId),id:mapped(r.id)}));result.folders.push(next);}
 for(const f of source.folders)if(f.canvasGroups){const to=result.folders.find(t=>t.id===mapped(f.id));to.canvasGroups??=[];for(const g of f.canvasGroups){const incoming={...structuredClone(g),id:group(f.id,g.id),...(g.parentId?{parentId:group(f.id,g.parentId)}:{})};if(!to.canvasGroups.some(t=>t.id===incoming.id))to.canvasGroups.push(incoming);}}
 function schemas(sourceId,targetId){const key=sourceId+'/'+targetId;if(folderMaps.has(key))return folderMaps.get(key);const from=source.folders.find(f=>f.id===sourceId),to=result.folders.find(f=>f.id===targetId),map={props:new Map(),stages:new Map(),channels:new Map()};if(!from||!to)throw Error('Не найдена родительская папка импорта.');folderMaps.set(key,map);
  for(const [type,defs] of Object.entries(from.fields||{})){const perType=new Map();map.props.set(type,perType);for(const definition of defs){let target=definitions(to,type).find(d=>d.id===definition.id),compatible=d=>d.kind===definition.kind&&(d.kind!=='choice'||importStable(d.options)===importStable(definition.options));if(target&&!compatible(target)){target=definitions(to,type).find(d=>d.name===definition.name&&compatible(d));if(!target){const id='prop_'+importAllocate(plan,'field/'+key+'/'+type+'/'+definition.id);target={...structuredClone(definition),id,visible:false};to.fields??={};to.fields[type]??=[];to.fields[type].push(target);warnings.push('Несовместимое поле «'+definition.name+'» сохранено отдельно.');}}else if(!target){target={...structuredClone(definition)};to.fields??={};to.fields[type]??=[];to.fields[type].push(target);}perType.set(definition.id,target.id);}}
  for(const stage of boardStages(from)){let target=boardStages(to).find(s=>s.id===stage.id);if(!target)target=boardStages(to).find(s=>s.name===stage.name&&s.icon===stage.icon&&s.tone===stage.tone);if(!target){to.stages??=structuredClone(boardStages(to));target=structuredClone(stage);to.stages.push(target);warnings.push('Добавлен столбец «'+stage.name+'».');}map.stages.set(stage.id,target.id);}
  for(const channel of chatChannels(from)){let target=chatChannels(to).find(c=>c.id===channel.id)||chatChannels(to).find(c=>c.name===channel.name);if(!target){const config=chatConfig(result,to.id);target=structuredClone(channel);config.channels.push(target);config.revision++;warnings.push('Добавлен канал «'+channel.name+'».');}map.channels.set(channel.id,target.id);}return map;
 }
 for(const f of source.folders)schemas(f.id,mapped(f.id));
 for(const f of source.files){const old=copy?null:current.files.find(x=>x.id===f.id),map=importVersionMap(plan,'file',f.id,fileVersions(f),old?fileVersions(old):[],copy);if(copy&&!f.versionId)map.set(fileSnapshot(f).id,'original-'+mapped(f.id));fileMaps.set(f.id,map);}
 for(const doc of source.documents){const old=copy?null:current.documents.find(x=>x.id===doc.id);docMaps.set(doc.id,importVersionMap(plan,'document',doc.id,documentVersions(doc),old?documentVersions(old):[],copy));const blocks=new Map();for(const v of documentVersions(doc))for(const b of v.blocks)if(!blocks.has(b.id))blocks.set(b.id,copy?importAllocate(plan,'block/'+doc.id+'/'+b.id):b.id);blockMaps.set(doc.id,blocks);}
 for(const f of source.folders)if(f.reportForms||f.reports||f.reportViews){
  const to=result.folders.find(x=>x.id===mapped(f.id)),incoming=structuredClone(f);
  reportRemap(incoming,person,id=>copy&&!ids.has(id)?'':mapped(id),(id,v)=>fileMaps.get(id)?.get(v)||v,text=>wiki(text,f.id));
  for(const key of ['reportForms','reports','reportViews'])for(const item of incoming[key]||[]){
   const local=to[key]?.find(x=>x.id===item.id);
   if(local){if(importStable(local)!==importStable(item))warnings.push('Сохранена местная форма или отчёт в папке «'+to.title+'».');continue;}
   if(key==='reports'&&to.reports?.some(x=>x.number===item.number))item.number=1+Math.max(...to.reports.map(x=>x.number));
   (to[key]??=[]).push(item);
  }
 }
 for(const f of source.folders){const nodes=new Map(),edges=new Map();graphMaps.set(f.id,{nodes,edges});for(const n of folderGraph(f).nodes){const old=lifeLookup(current,n.id);if(!copy&&old&&(old.type!=='graphNode'||old.folder!==mapped(f.id)))throw Error('Вершина '+n.id+' находится в другом графе или занята другим объектом. Используйте копию.');nodes.set(n.id,copy?importAllocate(plan,'node/'+f.id+'/'+n.id):n.id);}for(const edge of folderGraph(f).edges)edges.set(edge.id,copy?importAllocate(plan,'edge/'+f.id+'/'+edge.id):edge.id);}
 for(const p of source.projects){
  const dest=result.projects.find(x=>x.id===mapped(p.id));
  if(p.riskScales&&importStable(p.riskScales)!==importStable(dest.riskScales))warnings.push('Сохранены местные шкалы рисков проекта «'+p.title+'».');
  for(const node of p.qaCatalog||[]){
   const local=dest.qaCatalog?.find(x=>x.id===node.id);
   if(!local)(dest.qaCatalog??=[]).push(structuredClone(node));
   else if(importStable(local)!==importStable(node))warnings.push('Сохранён местный каталог «'+local.title+'».');
  }
  const remapQA=part=>qaMapRefs(part,f=>copy&&!ids.has(f.fileId)?null:{fileId:mapped(f.fileId),versionId:fileMaps.get(f.fileId)?.get(f.versionId)||f.versionId},id=>copy&&!ids.has(id)?null:mapped(id));
  for(const src of p.testRuns||[]){
   const run=structuredClone(src);
   remapQA({testRuns:[run]});
   run.actor=person(run.actor);run.owner=person(run.owner);
   for(const c of run.cases){
    for(const o of c.overrides||[])o.actor=person(o.actor);
    for(const step of c.steps)for(const a of step.attempts)a.actor=person(a.actor);
   }
   const local=dest.testRuns?.find(x=>x.id===run.id);
   if(!local)(dest.testRuns??=[]).push(run);
   else if(importStable(local)!==importStable(run))warnings.push('Сохранён местный прогон «'+run.title+'».');
  }
  const existing=new Map((dest.assessments||[]).map(r=>[r.id,r]));
  for(const incoming of p.assessments||[]){
   const local=existing.get(incoming.id);
   if(local){if(importStable(local)!==importStable(incoming))warnings.push('Сохранена местная запись «'+local.title+'».');continue;}
   const next=structuredClone(incoming);
   remapQA({assessments:[next]});
   for(const t of next.trials||[])t.actor=person(t.actor);
   for(const v of [next,...next.history]){
    v.actor=person(v.actor);v.owner=person(v.owner);
    v.links=v.links.filter(id=>!copy||ids.has(id)).map(mapped);
    if(v.pin){
     const {id,version}=v.pin;
     if(copy&&!ids.has(id))v.pin=null;
     else{v.pin.id=mapped(id);v.pin.version=(fileMaps.get(id)||docMaps.get(id))?.get(version)||version;}
    }
   }
   (dest.assessments??=[]).push(next);
  }
 }
 for(const [owner,map] of fileMaps)for(const [from,to] of map)if(from!==to)mappings.push({kind:'fileVersion',owner,from,to});
 for(const [owner,map] of docMaps)for(const [from,to] of map)if(from!==to)mappings.push({kind:'documentVersion',owner,from,to});
 for(const [owner,map] of blockMaps)for(const [from,to] of map)if(from!==to)mappings.push({kind:'documentBlock',owner,from,to});
 for(const [owner,map] of graphMaps)for(const [kind,values] of Object.entries(map))for(const [from,to] of values)if(from!==to)mappings.push({kind:kind==='nodes'?'graphNode':'graphEdge',owner,from,to});
 function wiki(text,folderId){return text.replace(/`[^`]*`|!?\[\[([^\]\n]+)\]\]/g,(token,inside)=>{if(!inside)return token;const [target,...label]=inside.split('|'),ref=resolveWiki(source,target,folderId),[id,anchor='']=target.split('#'),oldId=ref?.item.id||id;if(!ids.has(oldId))return token;const block=anchor?(blockMaps.get(oldId)?.get(anchor)||anchor):'';return (token.startsWith('!')?'!':'')+'[['+mapped(oldId)+(block?'#'+block:'')+(label.length?'|'+label.join('|'):ref?.item.title?'|'+ref.item.title:'')+']]';});}
 function props(value,type,map){const next={};for(const [key,v] of Object.entries(value))if(propertyKey(key))next[map.props.get(type)?.get(key)||key]=v;return next;}
 function transform(row){const input=row.item,old=copy?null:lookup(current,input.id)?.item,targetFolder=old?.folder||mapped(row.folder),map=schemas(row.folder,targetFolder),item=structuredClone(input);item.id=mapped(input.id);item.folder=targetFolder;if(item.canvasDrtm?.missing)item.canvasDrtm.missing=item.canvasDrtm.missing.map(m=>({...m,localId:mapped(m.localId)}));item.links=(item.links||[]).map(mapped);if(item.canvasDrtm?.internalLinks)item.canvasDrtm.internalLinks=item.canvasDrtm.internalLinks.map(l=>({...l,targetId:mapped(l.targetId)}));for(const key of Object.keys(item).filter(propertyKey))delete item[key];Object.assign(item,props(input,row.type,map));
  if('owner' in item&&item.owner)item.owner=person(item.owner);
  if(row.type==='task'){item.stage=map.stages.get(input.stage)||input.stage;if(item.cover&&!Object.hasOwn(assetPaths,item.cover))item.cover=mapped(item.cover);item.comments=item.comments.map(c=>({...c,owner:person(c.owner)}));if(copy)item.posRev=0;}
  if(row.type==='event'){item.participants=item.participants?.map(person);if(copy)item.icalUid=item.id+'@dreamteam.local';else if(item.icalUid&&current.events.some(e=>e.id!==item.id&&(e.icalUid||e.id+'@dreamteam.local')===item.icalUid)){item.icalUid=old?.icalUid||item.id+'@dreamteam.local';warnings.push('UID события «'+item.title+'» отделён от другого события.');}}
  if(row.type==='note'){for(const k of ['arrowFrom','arrowTo'])if(item[k])item[k].id=mapped(item[k].id);if(item.canvasFrame)item.canvasFrame=mapped(item.canvasFrame);if(item.canvasLayout)item.canvasLayout.order=item.canvasLayout.order.map(mapped);if(item.canvasGroup)item.canvasGroup=group(row.folder,item.canvasGroup);}
  if(row.type==='note'&&input.canvasKind==='image'){item.imageFile=mapped(input.imageFile);item.imageVersion=fileMaps.get(input.imageFile)?.get(input.imageVersion)||input.imageVersion;}
  if(row.type==='file'){const map=fileMaps.get(input.id),original=fileSnapshot(input);if(item.canvasDrtm?.assets)item.canvasDrtm.assets=item.canvasDrtm.assets.map(a=>({...a,versionId:map.get(a.versionId)||a.versionId}));if(!item.versionId&&map.get(original.id)!==fileSnapshot(item).id)Object.assign(item,{fileRevision:1,versionId:map.get(original.id),versionAt:original.at,versionOwner:person(original.owner),versionReason:'Импорт оригинала',versions:[]});if(input.versionId)item.versionId=map.get(input.versionId);if(item.versionOwner)item.versionOwner=person(item.versionOwner);if(item.versions)item.versions=item.versions.map(v=>({...v,id:map.get(v.id),owner:person(v.owner)}));}
  if(row.type==='document'){const map=docMaps.get(input.id),blocks=blockMaps.get(input.id);if(!item.history)Object.assign(item,{history:[],versionId:documentVersionSnapshot(input).id,versionAt:input.updatedAt,versionBy:input.owner,versionReason:'Импорт документа'});const convert=(list,context)=>list.map(b=>({...b,id:blocks.get(b.id)||b.id,text:b.kind==='code'?b.text:wiki(b.text,context)}));item.blocks=convert(item.blocks,input.folder);if(item.versionId)item.versionId=map.get(item.versionId);if(item.versionBy)item.versionBy=person(item.versionBy);if(item.history)item.history=item.history.map(v=>({...v,id:map.get(v.id),by:person(v.by),owner:person(v.owner),sourceFolder:mapped(v.sourceFolder),links:v.links.map(mapped),props:props(v.props,'document',schemas(input.folder,targetFolder)),blocks:convert(v.blocks,v.sourceFolder||input.folder)}));}
  if(row.type==='message'){item.body=item.body.replace(/(@\[[^\]\n]{1,100}\]\()([-a-zA-Z0-9_]{1,100})(\))/g,(_,a,id,b)=>a+person(id)+b);if(item.messageVersion===1){item.channelId=map.channels.get(input.channelId)||input.channelId;item.threadId=mapped(item.threadId);item.replyTo=mapped(item.replyTo);item.mentions=chatMentionIds(item.body);item.attachments=item.attachments.map(a=>({fileId:mapped(a.fileId),versionId:fileMaps.get(a.fileId)?.get(a.versionId)||a.versionId}));item.reactions=item.reactions.map(r=>({...r,people:r.people.map(person)}));if(item.pinned)item.pinned.by=person(item.pinned.by);const collision=current.messages.some(m=>m.id!==item.id&&m.operationId===item.operationId);if(copy||collision)item.operationId=old?.operationId||importAllocate(plan,'operation/'+input.id);}}
  return item;
 }
 function mergeFile(old,item){const history=[...(old.versions||[])],oldSnapshot=fileSnapshot(old),incomingSnapshot=fileSnapshot(item),same=importStable({title:old.title,mime:old.mime,size:old.size,base64:old.base64,asset:old.asset})===importStable({title:item.title,mime:item.mime,size:item.size,base64:item.base64,asset:item.asset});if(!same&&!history.some(v=>v.id===oldSnapshot.id))history.push(oldSnapshot);for(const v of item.versions||[])if(!history.some(h=>h.id===v.id)&&v.id!==incomingSnapshot.id)history.push(v);item.versions=history.filter(v=>v.id!==incomingSnapshot.id);item.fileRevision=(old.fileRevision||0)+1;item.versionId=same?oldSnapshot.id:incomingSnapshot.id;item.versionAt=same?oldSnapshot.at:incomingSnapshot.at;item.versionOwner=same?oldSnapshot.owner:incomingSnapshot.owner;item.versionReason='Импорт с обновлением';if(same)item.versions=history.filter(v=>v.id!==item.versionId);if(item.versions.length>FILE_MAX_VERSIONS)throw Error('История файла «'+item.title+'» превышает 100 версий.');return item;}
 function mergeDocument(old,item){const history=[...(old.history||[])],before=documentVersionSnapshot(old),same=importStable(documentContent(old))===importStable(documentContent(item));if(!same&&!history.some(v=>v.id===before.id))history.push(before);for(const v of item.history||[])if(!history.some(h=>h.id===v.id))history.push(v);item.history=history.filter(v=>v.id!==(same?before.id:item.versionId||'original-'+item.id));item.revision=Math.max(old.revision+1,item.revision);item.createdAt=old.createdAt;item.updatedAt=Date.now();item.versionId=same?before.id:item.versionId||'original-'+item.id;item.versionAt=same?before.at:item.versionAt??item.updatedAt;item.versionBy=same?before.by:item.versionBy||item.owner;item.versionReason='Импорт с обновлением';if(item.history.length>DOCUMENT_HISTORY_LIMIT)throw Error('История документа «'+item.title+'» превышает 100 редакций.');return item;}
 for(const row of plan.rows){const chosen=copy||row.status==='new'||row.status==='conflict'&&plan.decisions.get(row.key)==='replace';if(!chosen){counts.kept++;continue;}
  if(row.type==='graphNode'||row.type==='graphEdge'){const f=result.folders.find(f=>f.id===mapped(row.folder));f.graph??={nodes:[],edges:[]};const map=graphMaps.get(row.folder),key=row.type==='graphNode'?'nodes':'edges',item=structuredClone(row.item);item.id=map[key].get(item.id);if(key==='nodes')item.links=item.links.map(mapped);else{item.from=map.nodes.get(item.from);item.to=map.nodes.get(item.to);}const index=f.graph[key].findIndex(x=>x.id===item.id);if(index>=0){f.graph[key][index]=item;counts.updated++;}else{f.graph[key].push(item);counts.added++;}continue;}
  const key=collections[row.type];let item=transform(row),index=result[key].findIndex(x=>x.id===item.id);if(index>=0){const old=result[key][index];if(row.type==='file')item=mergeFile(old,item);if(row.type==='document')item=mergeDocument(old,item);if(row.type==='message'&&item.messageVersion===1)item.contentRevision=Math.max(old.contentRevision||0,item.contentRevision)+1;if(row.type==='event'&&item.calendarVersion===1)item.calendarRevision=Math.max(old.calendarRevision||0,item.calendarRevision)+1;result[key][index]=item;counts.updated++;}else{result[key].push(item);counts.added++;}}
 if(!validModel(result))throw Error('Выбранные замены несовместимы со структурой пространства. Проверьте связанные ветки, графы, столбцы и схемы полей; можно импортировать отдельную копию.');
 for(const m of result.messages)for(const a of m.attachments||[]){const f=result.files.find(f=>f.id===a.fileId);if(!f||!fileVersion(f,a.versionId))warnings.push('У сообщения '+m.id+' отсутствует версия вложения '+a.fileId+'. Проверьте выбор обновления файла.');}
 return {model:result,counts,warnings:[...new Set(warnings)],mappings};
}
function applyWorkspaceImport(model,plan){const result=buildWorkspaceImport(model,plan);for(const key of Object.keys(model))delete model[key];Object.assign(model,result.model);return result;}
