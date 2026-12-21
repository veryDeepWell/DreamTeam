'use strict';
const CANVAS_DRTM_PROFILE='dreamteam-whiteboard-v1';
function canvasDrtmExtras(value,known){return Object.fromEntries(Object.entries(value||{}).filter(([key])=>!known.includes(key)));}
function canvasDrtmSelection(model,fid,ids){
 const all=model.notes.filter(n=>n.folder===fid),wanted=new Set(ids||all.map(n=>n.id)),groups=canvasGroupMap(model,fid);let count=-1;
 while(count!==wanted.size){count=wanted.size;const units=new Set(all.filter(n=>wanted.has(n.id)).map(n=>canvasGroupUnitFrom(groups,n,'')).filter(Boolean));for(const n of all){if(units.has(canvasGroupUnitFrom(groups,n,''))||wanted.has(n.canvasFrame))wanted.add(n.id);if(wanted.has(n.id)){if(n.canvasFrame&&!canvasDrtmReferenceMissing(n,'canvasFrame'))wanted.add(n.canvasFrame);for(const key of ['arrowFrom','arrowTo'])if(n[key]&&!canvasDrtmReferenceMissing(n,key))wanted.add(n[key].id);}}}
 return all.filter(n=>wanted.has(n.id));
}
function canvasDrtmExport(model,fid,ids,sourceTeamId){
 if(typeof sourceTeamId!=='string'||!/^[-a-zA-Z0-9_]{1,140}$/.test(sourceTeamId))throw Error('Некорректный ID локального источника .drtm.');
 const folder=model.folders.find(f=>f.id===fid);if(!folder)throw Error('Доска недоступна.');
 const notes=canvasDrtmSelection(model,fid,ids);if(ids&&!notes.length)throw Error('В выбранной области нет объектов.');
 const fileIds=new Set(notes.filter(n=>n.canvasKind==='image'&&!canvasDrtmReferenceMissing(n,'imageFile')).map(n=>n.imageFile)),files=model.files.filter(f=>fileIds.has(f.id)),included=new Set([folder.id,...notes.map(n=>n.id),...files.map(f=>f.id)]),objects=[],assets=[],links=[],warnings=[];
 const meta=folder.canvasDrtm||{},settings=canvasDrtmExtras(structuredClone(folder),['id','project','parentId','title','modules','projectTools','graph','chat','canvasDrtm']);
 if(settings.fields)settings.fields=Object.fromEntries(Object.entries(settings.fields).filter(([type])=>['note','file'].includes(type)));
 const fieldDefinitions=[...(settings.fields?.file||[])],fileFields=new Map();let fieldSerial=0;
 for(const f of files){const fields=new Map();for(const def of definitions(model.folders.find(folder=>folder.id===f.folder),'file')){if(def.kind==='builtin')continue;let match=fieldDefinitions.find(d=>d.id===def.id);if(match&&boardStamp(match)!==boardStamp(def)){match=fieldDefinitions.find(d=>boardStamp({...d,id:def.id})===boardStamp(def));if(!match){do{match={...structuredClone(def),id:'prop_drtm_'+(++fieldSerial)};}while(fieldDefinitions.some(d=>d.id===match.id));fieldDefinitions.push(match);}warnings.push(f.title+': конфликтующее пользовательское поле «'+def.name+'» перенесено отдельно.');}else if(!match){match=structuredClone(def);fieldDefinitions.push(match);}fields.set(def.id,match.id);}fileFields.set(f.id,fields);}
 if(fieldDefinitions.length){settings.fields??={};settings.fields.file=fieldDefinitions;}
 const usedGroups=new Set(notes.flatMap(n=>canvasGroupPath(model,n))),groupMap=canvasGroupMap(model,fid);if(usedGroups.size)settings.canvasGroups=[...usedGroups].map(id=>structuredClone(groupMap.get(id)));else delete settings.canvasGroups;
 const owners=new Set(files.flatMap(f=>[f.versionOwner,...(f.versions||[]).map(v=>v.owner)]).filter(Boolean));if(model.people[0])owners.add(model.people[0].id);
 objects.push({...meta.object,id:folder.id,kind:'whiteboard',parentId:null,title:folder.title,rev:1,data:{...meta.data,profile:CANVAS_DRTM_PROFILE,settings,people:structuredClone(model.people.filter(p=>owners.has(p.id)))}});
 const addLinks=n=>{
  const remaining=[...(n.canvasDrtm?.internalLinks||[])];for(let i=0;i<n.links.length;i++){const id=n.links[i],index=remaining.findIndex(l=>l.targetId===id),extras=index<0?n.canvasDrtm?.linkExtras?.[i]:remaining.splice(index,1)[0].extras;links.push({...extras,fromId:n.id,relation:'references',toTeamId:sourceTeamId,toId:id});if(!included.has(id))warnings.push(n.title+': ссылка вне файла сохранена как внешняя.');}
  for(const link of n.canvasDrtm?.externalLinks||[])links.push({...structuredClone(link),fromId:n.id});
 };
 for(const n of notes){
  const data=canvasDrtmExtras(structuredClone(n),['id','folder','title','links','canvasDrtm']);
  for(const missing of n.canvasDrtm?.missing||[]){const value=data[missing.property],id=typeof value==='object'?value?.id:value;if(id===missing.localId){if(typeof value==='object')value.id=missing.toId;else data[missing.property]=missing.toId;}}
  const external=(n.canvasDrtm?.missing||[]).filter(m=>{const value=n[m.property];return (typeof value==='object'?value?.id:value)===m.localId;}).map(m=>canvasDrtmExtras(m,['localId']));
  objects.push({...canvasDrtmExtras(n.canvasDrtm?.object,['externalReferences']),...(external.length?{externalReferences:external}:{}),id:n.id,kind:'canvas-item',parentId:folder.id,title:n.title,rev:n.lifecycleRev||1,data});addLinks(n);
  for(const key of ['canvasFrame','arrowFrom','arrowTo']){const value=data[key],target=typeof value==='object'?value?.id:value;if(target&&!included.has(target))warnings.push(n.title+': недоступная зависимость '+key+' сохранена без подстановки местного объекта.');}
 }
 let serial=0;
 for(const f of files){
  const data=canvasDrtmExtras(structuredClone(f),['id','folder','title','links','base64','asset','canvasDrtm']);
  for(const key of Object.keys(data).filter(propertyKey))delete data[key];for(const [old,key] of fileFields.get(f.id))if(Object.hasOwn(f,old))data[key]=f[old];
  const payload=(v,slot)=>{if(typeof v.base64!=='string')throw Error('Оригинал «'+f.title+'» недоступен. Полный .drtm не создан.');const id='asset-'+(++serial),versionId=slot===0?(f.versionId||'original-'+f.id):v.id,extras=f.canvasDrtm?.assets?.find(a=>a.versionId===versionId)?.extras||f.canvasDrtm?.assetExtras?.[slot];assets.push({...extras,id,mime:v.mime,size:v.size,encoding:'base64',data:v.base64});return id;};
  data.assetId=payload(f,0);if(data.versions)data.versions=data.versions.map((v,i)=>{const copy=canvasDrtmExtras(v,['base64','asset']);copy.assetId=payload(v,i+1);return copy;});
  objects.push({...f.canvasDrtm?.object,id:f.id,kind:'file',parentId:folder.id,title:f.title,rev:f.fileRevision||1,data});addLinks(f);
 }
 for(const n of notes)if(n.canvasKind==='image'&&!files.some(f=>f.id===n.imageFile))warnings.push(n.title+': источник изображения отсутствует; ссылка сохранена без оригинала.');
 const document={...meta.envelope,format:'drtm',schemaVersion:1,sourceTeamId,rootId:folder.id,objects,links,assets};
 if(objects.length>10000||links.length>30000||assets.length>1000)throw Error('Состав превышает лимит отдельной доски .drtm. Уменьшите выборку.');
 let bytes=0;for(const char of JSON.stringify(document)){const code=char.codePointAt(0);bytes+=code<128?1:code<2048?2:code<65536?3:4;if(bytes>20000000)throw Error('Доска .drtm превышает 20 МБ. Уменьшите выборку или используйте JSON пространства.');}
 return {document,warnings,counts:{notes:notes.length,files:files.length,assets:assets.length}};
}
function canvasDrtmRead(source){
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v),id=v=>typeof v==='string'&&/^[-a-zA-Z0-9_]{1,140}$/.test(v);
 if(!object(source)||source.format!=='drtm'||!Number.isSafeInteger(source.schemaVersion)||source.schemaVersion<1||!id(source.rootId)||!id(source.sourceTeamId)||!Array.isArray(source.objects)||source.objects.length>10000||!Array.isArray(source.links)||source.links.length>30000||!Array.isArray(source.assets)||source.assets.length>1000)throw Error('Некорректный конверт .drtm.');
 const root=source.objects.find(o=>o?.id===source.rootId);
 if(!root||typeof root.title!=='string')throw Error('Корневой объект .drtm не найден.');
 if(source.schemaVersion!==1||root.kind!=='whiteboard'||root.data?.profile!==CANVAS_DRTM_PROFILE)return {supported:false,source:structuredClone(source),title:root.title,version:source.schemaVersion};
 const ids=new Set(),assets=new Map();
 // Parent and identity validation is separate from reconstruction: malformed
 // external records never get a chance to replace native ownership fields.
 ids.clear();for(const o of source.objects){if(!object(o)||!id(o.id)||o.id.length>100||ids.has(o.id)||typeof o.title!=='string'||!o.title.trim()||!object(o.data)||!Number.isSafeInteger(o.rev)||o.rev<1)throw Error('Некорректный или повторяющийся объект .drtm.');ids.add(o.id);if(o.id===root.id){if(o.kind!=='whiteboard'||o.parentId!==null)throw Error('Некорректный корень доски.');}else if(!['canvas-item','file'].includes(o.kind)||o.parentId!==root.id)throw Error('Неподдержанный тип или родитель объекта .drtm.');if(o.externalReferences!==undefined&&(!Array.isArray(o.externalReferences)||o.externalReferences.some(m=>!object(m)||!['canvasFrame','arrowFrom','arrowTo','imageFile'].includes(m.property)||!id(m.toId)||!id(m.toTeamId))))throw Error('Некорректная внешняя зависимость .drtm.');}
 for(const a of source.assets){if(!object(a)||!id(a.id)||assets.has(a.id)||a.encoding!=='base64'||typeof a.mime!=='string'||typeof a.data!=='string'||!Number.isSafeInteger(a.size)||a.size<0||a.size>FILE_MAX_BYTES||!validFilePayload({title:'Asset',mime:a.mime,size:a.size,base64:a.data}))throw Error('Некорректный оригинал .drtm.');assets.set(a.id,a);}
 for(const l of source.links)if(!object(l)||!ids.has(l.fromId)||l.fromId===root.id||!id(l.toId)||!id(l.toTeamId)||l.relation!=='references'||l.fromAnchor!==undefined&&typeof l.fromAnchor!=='string')throw Error('Некорректная или неподдержанная связь .drtm.');
 if(!object(root.data.settings)||!Array.isArray(root.data.people)||!root.data.people.length)throw Error('Нет настроек или профилей доски .drtm.');
 return {supported:true,source:structuredClone(source),root:structuredClone(root),assets};
}
function makeCanvasDrtmImport(model,parsed,projectId,newId=uid,targetSourceTeamId=''){
 if(!parsed.supported)throw Error('Эта версия или профиль .drtm доступен только для просмотра метаданных.');
 const project=model.projects.find(p=>p.id===projectId);requireActive(project);
 const source=parsed.source,root=parsed.root,candidate=structuredClone(model),allocated=new Set([...candidate.projects,...candidate.folders,...candidate.people,...Object.values(collections).flatMap(k=>candidate[k])].map(o=>o.id));
 const fresh=()=>{const id=newId();if(typeof id!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(id)||allocated.has(id))throw Error('Не удалось выделить уникальный ID .drtm.');allocated.add(id);return id;};
 const map=new Map(source.objects.map(o=>[o.id,fresh()])),people=new Map(),newPeople=[];
 const personIds=new Set();for(const p of root.data.people){if(!p||typeof p.id!=='string'||!/^[-a-zA-Z0-9_]+$/.test(p.id)||typeof p.name!=='string'||typeof p.initials!=='string'||!['lime','peach','violet','blue'].includes(p.tone)||personIds.has(p.id))throw Error('Повторяющийся профиль участника.');personIds.add(p.id);const sameSource=source.sourceTeamId===targetSourceTeamId,old=sameSource&&candidate.people.find(t=>t.id===p.id&&boardStamp(t)===boardStamp(p));if(old)people.set(p.id,old.id);else{const copy={...structuredClone(p),id:fresh()};if(!sameSource){copy.name='Импорт · '+p.name;copy.drtmSource={teamId:source.sourceTeamId,personId:p.id,originalName:p.name};}people.set(p.id,copy.id);candidate.people.push(copy);newPeople.push(copy);}}
 const groups=root.data.settings.canvasGroups||[],groupIds=new Map(groups.map(g=>[g.id,fresh()])),fid=map.get(root.id),warnings=[],missing=[];
 const folder={...canvasDrtmExtras(structuredClone(root.data.settings),['parentId','projectTools']),id:fid,project:projectId,title:root.title,modules:['canvas'],canvasDrtm:{envelope:canvasDrtmExtras(source,['format','schemaVersion','sourceTeamId','rootId','objects','links','assets']),object:canvasDrtmExtras(root,['id','kind','parentId','title','rev','data']),data:canvasDrtmExtras(root.data,['profile','settings','people'])}};
 if(groups.length)folder.canvasGroups=groups.map(g=>({...g,id:groupIds.get(g.id),...(g.parentId?{parentId:groupIds.get(g.parentId)||g.parentId}:{})}));
  const notes=[],files=[];
 for(const o of source.objects){if(o.id===root.id)continue;
  const n={...structuredClone(o.data),id:map.get(o.id),folder:fid,title:o.title,links:[],canvasDrtm:{object:canvasDrtmExtras(o,['id','kind','parentId','title','rev','data']),externalLinks:[],internalLinks:[]}};
  if(o.kind==='canvas-item'){
   if(n.canvasGroup)n.canvasGroup=groupIds.get(n.canvasGroup)||n.canvasGroup;
   const resolve=(property,target)=>{const external=o.externalReferences?.find(m=>m.property===property&&m.toId===target);if(!external&&map.has(target)){const object=source.objects.find(o=>o.id===target);if(property==='imageFile'?object.kind!=='file':object.kind!=='canvas-item'||property==='canvasFrame'&&object.data.canvasKind!=='frame'||property!=='canvasFrame'&&object.data.canvasKind==='arrow')throw Error('Неверный тип цели '+property+' в .drtm.');return map.get(target);}const localId=fresh();n.canvasDrtm.missing??=[];n.canvasDrtm.missing.push({...external,property,localId,toId:target,toTeamId:external?.toTeamId||source.sourceTeamId});missing.push(localId);warnings.push(n.title+': отсутствующая цель '+property+' сохранена как недоступная внешняя ссылка.');return localId;};
   if(n.canvasFrame)n.canvasFrame=resolve('canvasFrame',n.canvasFrame);for(const key of ['arrowFrom','arrowTo'])if(n[key])n[key].id=resolve(key,n[key].id);
   if(n.canvasKind==='image'){n.imageFile=resolve('imageFile',n.imageFile);if(map.has(o.data.imageFile)){const original=source.objects.find(f=>f.id===o.data.imageFile&&f.kind==='file');if(!original)throw Error('Источник изображения имеет другой тип.');n.imageVersion='pending:'+o.data.imageVersion;}}
   if(n.canvasLayout)n.canvasLayout.order=n.canvasLayout.order.map(id=>map.get(id)||id);notes.push(n);
  }else{
   const extras=[],payload=(v,index)=>{const a=parsed.assets.get(v.assetId);if(!a||a.mime!==v.mime||a.size!==v.size)throw Error('Не найден заявленный оригинал .drtm.');extras[index]=canvasDrtmExtras(a,['id','mime','size','encoding','data']);const copy={...v,base64:a.data};delete copy.assetId;delete copy.asset;return copy;};
   Object.assign(n,payload(n,0));delete n.assetId;delete n.asset;if(n.versions)n.versions=n.versions.map((v,i)=>payload(v,i+1));n.canvasDrtm.assetExtras=extras;files.push(n);
  }
 }
 const fileVersionMaps=new Map();for(const f of files){const original=source.objects.find(o=>map.get(o.id)===f.id),versions=new Map(),sourceId=original.id;if(f.versionId){versions.set(f.versionId,fresh());f.versionId=versions.get(f.versionId);}else versions.set('original-'+sourceId,'original-'+f.id);for(const v of f.versions||[]){const old=v.id;if(versions.has(old))throw Error('Повторяющаяся версия файла.');versions.set(old,fresh());v.id=versions.get(old);v.owner=people.get(v.owner)||v.owner;}if(f.versionOwner)f.versionOwner=people.get(f.versionOwner)||f.versionOwner;f.canvasDrtm.assets=(f.canvasDrtm.assetExtras||[]).map((extras,i)=>({versionId:i===0?(f.versionId||'original-'+f.id):f.versions[i-1].id,extras}));delete f.canvasDrtm.assetExtras;fileVersionMaps.set(sourceId,versions);}
 for(const n of notes)if(n.canvasKind==='image'&&n.imageVersion.startsWith('pending:')){const original=source.objects.find(o=>map.get(o.id)===n.id);n.imageVersion=fileVersionMaps.get(original.data.imageFile)?.get(n.imageVersion.slice(8))||n.imageVersion.slice(8);}
 for(const l of source.links){const n=[...notes,...files].find(n=>n.id===map.get(l.fromId));if(l.toTeamId===source.sourceTeamId&&map.has(l.toId)){n.links.push(map.get(l.toId));n.canvasDrtm.internalLinks.push({targetId:map.get(l.toId),extras:canvasDrtmExtras(l,['fromId','relation','toTeamId','toId'])});}else{n.canvasDrtm.externalLinks.push(structuredClone(l));warnings.push(n.title+': внешняя ссылка '+l.toId+' не сопоставлена с местными объектами.');}}
 candidate.folders.push(folder);candidate.notes.push(...notes);candidate.files.push(...files);if(!validModel(candidate))throw Error('Доска .drtm несовместима с моделью: проверьте настройки, фреймы, группы и версии.');
 return {projectId,projectStamp:boardStamp(project),folder,notes,files,people:newPeople,missing,warnings,sourceTeamId:source.sourceTeamId};
}
function applyCanvasDrtmImport(model,plan){
 const project=model.projects.find(p=>p.id===plan.projectId);if(!project||boardStamp(project)!==plan.projectStamp||!isActive(project))throw Error('Проект изменился. Обновите отчёт .drtm.');
 const next=structuredClone(model),ids=new Set([...next.projects,...next.folders,...next.people,...Object.values(collections).flatMap(k=>next[k])].map(n=>n.id));
 for(const n of [plan.folder,...plan.notes,...plan.files,...plan.people]){if(ids.has(n.id))throw Error('ID .drtm уже занят. Обновите отчёт.');ids.add(n.id);}if(plan.missing.some(id=>ids.has(id)))throw Error('ID внешней ссылки уже занят. Обновите отчёт.');
 next.folders.push(structuredClone(plan.folder));next.notes.push(...structuredClone(plan.notes));next.files.push(...structuredClone(plan.files));next.people.push(...structuredClone(plan.people));if(!validModel(next))throw Error('Импорт .drtm несовместим с текущими данными.');Object.assign(model,next);
}
