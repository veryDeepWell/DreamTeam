'use strict';
// The same versioned document is used by IndexedDB and every JSON export.
// Flat arrays in the UI are an in-memory projection of this document.
const workspaceSections={kanban:'tasks',canvas:'notes',calendar:'events',chat:'messages',files:'files',documents:'documents'};
function packWorkspace(model){
 const d=structuredClone(model);
 d.events=d.events.map(event=>event.calendarVersion===undefined?normalizeCalendarEvent(event,calendarDefaultZone(d)):event);
 const projects=d.projects.map(project=>{
  const folders=d.folders.filter(f=>f.project===project.id).map(folder=>{
   const {project:projectId,graph,canvasViewport,chat,...settings}=folder;
   const data={};
   for(const [section,key] of Object.entries(workspaceSections))data[section]={items:d[key].filter(t=>t.folder===folder.id).map(({folder,...item})=>item)};
   data.graph=graph||{nodes:[],edges:[]};
   if(canvasViewport)data.canvas.viewport=canvasViewport;
   if(chat)Object.assign(data.chat,structuredClone(chat));
   return {...settings,modules:[...activeModules(folder)],data};
  });
  return {...project,folders};
 });
 return {format:'dreamteam-local',version:3,workspace:{teamName:d.teamName,people:d.people,...(d.settings?{settings:d.settings}:{}),projects}};
}
function unpackWorkspace(document){
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v),w=document.workspace;
 const error=()=>{throw Error('Некорректная структура JSON DreamTeam версии 3.');};
 if(!object(w)||!Array.isArray(w.projects)||!Array.isArray(w.people))error();
 const d={format:'dreamteam-local',version:2,teamName:w.teamName,people:structuredClone(w.people),projects:[],folders:[],tasks:[],notes:[],events:[],messages:[],files:[],documents:[]};
 if(w.settings!==undefined)d.settings=structuredClone(w.settings);
 for(const project of w.projects){
  if(!object(project)||!Array.isArray(project.folders))error();
  const {folders,...settings}=structuredClone(project);d.projects.push(settings);
  for(const f of folders){
   if(!object(f)||!object(f.data)||Object.keys(f.data).some(k=>!Object.hasOwn(workspaceSections,k)&&k!=='graph'))error();
   const {data,...config}=f;
   if(!object(data.graph))error();
   const chat=data.chat?.channels===undefined?null:{channels:data.chat.channels,readStates:data.chat.readStates,revision:data.chat.revision};
   d.folders.push({...config,project:project.id,graph:data.graph,...(data.canvas.viewport?{canvasViewport:data.canvas.viewport}:{}),...(chat?{chat}:{})});
   for(const [section,key] of Object.entries(workspaceSections)){
    if(section==='documents'&&data[section]===undefined)continue;
    if(!object(data[section])||!Array.isArray(data[section].items))error();
    for(const item of data[section].items){if(!object(item)||Object.hasOwn(item,'folder'))error();const record={...item,folder:f.id};d[key].push(section==='calendar'&&record.calendarVersion===undefined?normalizeCalendarEvent(record,calendarDefaultZone(d)):record);}
   }
  }
 }
 return d;
}
function selectWorkspace(model,{folderIds=model.folders.map(f=>f.id),projectIds,sections=[...Object.keys(workspaceSections),'graph','questions','glossary','variables','decisions','assessments','reports'],includeLinked=true,includeArchived=true,includeDeleted=true}={}){
 const selectedProjects=new Set(projectIds??(folderIds.length===model.folders.length&&model.folders.every(f=>folderIds.includes(f.id))?model.projects.map(p=>p.id):[]));
 const selectedFolders=new Set(folderIds),selectedSections=new Set(sections),included=new Set(),records=new Map();
 for(const key of Object.values(collections))for(const item of model[key])records.set(item.id,{key,item});
 const eligible=item=>item.deletedAt?includeDeleted:item.archivedAt?includeArchived:true;
 for(const [section,key] of Object.entries(workspaceSections))if(selectedSections.has(section))for(const t of model[key])if(selectedFolders.has(t.folder)&&eligible(t))included.add(t.id);
 const reportWiki=(folderId,include)=>text=>text.replace(/`[^`]*`|!?\[\[([^\]\n]+)\]\]/g,(token,inside)=>{
  if(!inside)return token;
  const [target,label]=inside.split('|'),ref=resolveWiki(model,target,folderId);
  if(!ref)return token;
  if(include&&eligible(ref.item))included.add(ref.item.id);
  return included.has(ref.item.id)?token:label||ref.item.title||target;
 });
 const withReports=f=>selectedSections.has('reports')&&selectedFolders.has(f.id);
 if(includeLinked)for(const f of model.folders.filter(withReports))reportRemap({reports:structuredClone((f.reports||[]).filter(eligible))},x=>x,id=>{if(records.has(id)&&eligible(records.get(id).item))included.add(id);return id;},(_,v)=>v,reportWiki(f.id,true));
 const graphFolders=new Set(selectedSections.has('graph')?folderIds.filter(id=>model.folders.some(f=>f.id===id)):[]);
 const withAssessments=p=>selectedSections.has('assessments')&&selectedProjects.has(p.id);
 const withDecisions=p=>selectedSections.has('decisions')&&selectedProjects.has(p.id);
 const withGlossary=p=>selectedSections.has('glossary')&&selectedProjects.has(p.id);
 const withQuestions=p=>selectedSections.has('questions')&&selectedProjects.has(p.id);
 const primaryCount=included.size;
 if(includeLinked)for(const p of model.projects.filter(withAssessments)){
  const include=id=>{if(records.has(id)&&eligible(records.get(id).item))included.add(id);return id;};
  qaMapRefs(structuredClone(p),f=>{include(f.fileId);return f;},include);
 }
 if(includeLinked)for(const p of model.projects.filter(withAssessments))for(const r of p.assessments||[])for(const id of r.links)if(records.has(id)&&eligible(records.get(id).item))included.add(id);
 if(includeLinked)for(const p of model.projects.filter(withDecisions))for(const r of p.decisions||[])for(const id of r.links)if(records.has(id)&&eligible(records.get(id).item))included.add(id);
 if(includeLinked)for(const p of model.projects.filter(withGlossary))for(const t of p.glossary||[])for(const id of t.links)if(records.has(id)&&eligible(records.get(id).item))included.add(id);
 if(includeLinked)for(const p of model.projects.filter(withQuestions))for(const q of p.questions||[])for(const id of q.links)if(records.has(id)&&eligible(records.get(id).item))included.add(id);
 if(includeLinked){
  for(const f of model.folders.filter(f=>graphFolders.has(f.id)))for(const n of folderGraph(f).nodes.filter(eligible))for(const id of n.links)if(records.has(id)&&eligible(records.get(id).item))included.add(id);
  // Iterating a Set visits entries appended during traversal, including cycles.
  for(const id of included){const item=records.get(id)?.item;if(!item)continue;for(const target of [...objectLinks(model,item),item.cover])if(records.has(target)&&eligible(records.get(target).item))included.add(target);}
 }
 const d=structuredClone(model);
 for(const key of Object.values(collections))d[key]=d[key].filter(t=>included.has(t.id));
 const usedFolders=new Set([...selectedFolders,...Object.values(collections).flatMap(k=>d[k].map(t=>t.folder))]);
 for(const id of [...usedFolders])for(const f of folderTreePath(model,id))usedFolders.add(f.id);
 d.folders=d.folders.filter(f=>usedFolders.has(f.id));
 for(const f of d.folders){
  if(!graphFolders.has(f.id))delete f.graph;
  if(!withReports(f)){delete f.reportViews;delete f.reportForms;delete f.reports;}
  else {if(f.reports)f.reports=f.reports.filter(eligible);reportRemap(f,x=>x,id=>included.has(id)?id:'',(_,v)=>v,reportWiki(f.id,false));}
  if(f.graph){f.graph.nodes=f.graph.nodes.filter(eligible);const ids=new Set(f.graph.nodes.map(n=>n.id));f.graph.edges=f.graph.edges.filter(e=>ids.has(e.from)&&ids.has(e.to));}
  if(f.graph)for(const n of f.graph.nodes)n.links=n.links.filter(id=>included.has(id));
  const available=new Set([...(selectedFolders.has(f.id)?selectedSections:[]),...Object.entries(workspaceSections).filter(([,key])=>d[key].some(t=>t.folder===f.id)).map(([section])=>section)]);
  const modules=activeModules(f).filter(k=>available.has(k));f.modules=modules.length?modules:[...available].filter(k=>moduleKeys.includes(k)).slice(0,1);if(!f.modules.length)f.modules=['kanban'];
  if(!available.has('chat'))delete f.chat;
  if(f.canvasGroups){const map=canvasGroupMap(model,f.id),used=new Set(d.notes.filter(n=>n.folder===f.id).flatMap(n=>canvasGroupPathFrom(map,n.canvasGroup)));f.canvasGroups=[...used].map(id=>structuredClone(map.get(id)));if(!f.canvasGroups.length)delete f.canvasGroups;}
 }
 for(const key of Object.values(collections))for(const item of d[key]){
  item.links=item.links.filter(id=>included.has(id));
  if(key==='documents')for(const block of item.blocks)if(block.kind!=='code')block.text=block.text.replace(/`[^`]*`|!?\[\[([^\]\n]+)\]\]/g,(token,inside)=>{if(!inside)return token;const [target,label]=inside.split('|'),ref=resolveWiki(model,target,item.folder);return ref&&!included.has(ref.item.id)?label||ref.item.title||target:token;});
  if(key==='documents')for(const v of item.history||[]){v.links=v.links.filter(id=>included.has(id));for(const b of v.blocks)if(b.kind!=='code')b.text=b.text.replace(/`[^`]*`|!?\[\[([^\]\n]+)\]\]/g,(token,inside)=>{if(!inside)return token;const [target,label]=inside.split('|'),ref=resolveWiki(model,target,v.sourceFolder||item.folder);return ref&&!included.has(ref.item.id)?label||ref.item.title||target:token;});}
  if(key==='tasks'&&item.cover&&!Object.hasOwn(assetPaths,item.cover)&&!included.has(item.cover))item.cover='';
  if(key==='messages'&&item.attachments){const previous=item.attachments.length;item.attachments=item.attachments.filter(a=>included.has(a.fileId));if(previous&&!item.attachments.length&&!item.body.trim())item.body='[Вложение не включено в экспорт]';}
 }
 for(const p of d.projects)if(!withAssessments(p)){delete p.assessments;delete p.testRuns;delete p.qaCatalog;delete p.riskScales;}else for(const r of p.assessments||[])for(const v of [r,...r.history]){
  v.links=v.links.filter(id=>included.has(id));
  if(v.pin&&!included.has(v.pin.id))v.pin=null;
 }
 for(const p of d.projects)if(withAssessments(p))qaMapRefs(p,f=>included.has(f.fileId)?f:null,id=>included.has(id)?id:null);
 for(const p of d.projects)if(!withDecisions(p))delete p.decisions;else for(const r of p.decisions||[]){
  r.links=r.links.filter(id=>included.has(id));
  if(!withQuestions(p)){r.question='';r.answer='';}
 }
 for(const p of d.projects)if(!selectedSections.has('variables')||!selectedProjects.has(p.id))delete p.variables;
 for(const p of d.projects)if(!withGlossary(p))delete p.glossary;else for(const t of p.glossary||[])for(const v of [t,...t.history])v.links=v.links.filter(id=>included.has(id));
 for(const p of d.projects)if(!withQuestions(p))delete p.questions;else for(const q of p.questions||[])q.links=q.links.filter(id=>included.has(id));
 const projects=new Set(d.folders.map(f=>f.project));d.projects=d.projects.filter(p=>projects.has(p.id)||selectedProjects.has(p.id)&&!model.folders.some(f=>f.project===p.id));
 if(!validModel(d))throw Error('Не удалось собрать выбранные данные для экспорта.');
 return {model:d,linkedCount:included.size-primaryCount};
}
