// Scoped project keys only. The client never supplies a workspace or a JSON path.
const projectEditTypes={
 catalog:['title parent','create update'],
 run:['title build environment due owner cases','create start record finish cancel'],
 project:['title description','update'],
 folder:['title sprint modules projectTools','update add_stage add_field'],
 task:['title body stage owner due tag checks links properties','create update comment archive'],
 document:['title owner tags blocks links properties','create update append archive'],
 note:['title body x y width height rotation color stroke canvasKind canvasPoints strokeWidth arrowAxis arrowBack arrowDown arrowFrom arrowTo canvasFrame canvasGroup canvasLayout canvasSizing canvasPadding canvasMargin links properties','create update archive'],
 event:['title body day time endDay endTime allDay timeZone location participants reminders links properties','create update archive'],
 message:['body channelId replyTo','create update'],
 file:['title links properties','update archive'],
 question:['title body audience to due links','create update reply choose archive'],
 decision:['title body reason options revisit members links','create update transition'],
 term:['title definition body domain aliases tags links owner','create update'],
 test:['title body method condition owner due state evidence result source mode spec links','create update trial'],
 risk:['title body method condition owner due state evidence result source probability impact links','create update'],
 node:['title body x y tags links','create update'],
 edge:['from to kind','create update'],
 form:['schema publish','create update'],
 report:['title owner status tags outcome values draft form','create update']
};
const projectEditHints={
 run:'cases — список ID тестов. record = {index,step,status,comment,evidence}, индексы с нуля, status = pass, fail, blocked, skip или na. finish = {reason}.',
 folder:'add_stage = {name}. add_field = {type: task|note|event|message|file|document, name, kind: text|number|choice|date|flag|url, options?:string[]}.',
 task:'stage = id из folder.stages. checks = [{text,done}]. comment = {text}.',
 document:'blocks = [{id,kind,text,checked?}]. Для append id необязателен. update заменяет переданный список целиком.',
 note:'Заметка по умолчанию. canvasKind при создании фигуры: rect, ellipse, diamond, frame, line, draw, arrow. Координаты в единицах доски, color = mint, violet, peach.',
 event:'day и endDay YYYY-MM-DD, time и endTime HH:mm, timeZone IANA. При переносе задайте обе границы.',
 message:'channelId из folder.channels. Правки только своих сообщений.',
 question:'audience = project, team или person. reply = {text}, choose = {answer: id ответа}, только автор вопроса.',
 decision:'При создании нужны title, body и reason. Правки только черновиков. transition = {state: accepted или cancelled, note}.',
 test:'Нужны title и method. trial = {build,metric,unit,environment,direction:min|max,a:number[],variant?,b?:number[]}.',
 risk:'Нужны title и method. probability и impact — индексы с нуля.',
 edge:'from и to — ID узлов в той же папке, kind = idea, data, dependency или reference.',
 form:'schema — схема формы, publish = true для публикации версии.',
 report:'form — ID опубликованной формы, values — значения по ID полей. По умолчанию черновик.',
 term:'Обязательны title и definition.',file:'Только метаданные. Без содержимого файла.'
};
function projectGuard(ok){if(!ok)throw Error('DT_DENIED');}
function projectRows(view,p,kind){
 const folders=view.folders.filter(isActive),fids=new Set(folders.map(f=>f.id));
 if(kind==='project')return [p];
 if(kind==='catalog')return p.qaCatalog||[];
 if(kind==='run')return p.testRuns||[];
 if(kind==='folder')return folders;
 if(Object.hasOwn(collections,kind))return view[collections[kind]].filter(x=>isActive(x)&&fids.has(x.folder));
 if(['test','risk'].includes(kind))return (p.assessments||[]).filter(x=>x.kind===(kind==='risk'?'risk':'assumption'));
 if(kind==='question')return (p.questions||[]).filter(isActive);
 if(['term','decision'].includes(kind))return p[kind==='term'?'glossary':'decisions']||[];
 return folders.flatMap(f=>{
  const rows=kind==='node'?f.graph?.nodes:kind==='edge'?f.graph?.edges:kind==='form'?f.reportForms:f.reports;
  return (rows||[]).filter(isActive).map(x=>({...x,folder:f.id}));
 });
}
function projectCatalog(view,p,args){
 const {kind,id,folder,query='',offset=0,limit=15}=args;
 projectGuard(args.project===p.id&&Number.isSafeInteger(offset)&&offset>=0&&Number.isInteger(limit)&&limit>0&&limit<=30&&typeof query==='string'&&query.length<=300);
 if(!kind)return {types:Object.fromEntries(Object.entries(projectEditTypes).map(([k,[fields,actions]])=>[k,{
  count:projectRows(view,p,k).length,fields:fields.split(' '),actions:actions.split(' '),hint:projectEditHints[k]
 }])),usage:'Передайте kind для списка, kind и id для JSON. Для node, edge, form и report укажите folder. properties — значения существующих полей prop_*. Списки заменяются целиком. Для связи новых объектов задайте ref при create и используйте {"$ref":"имя"} вместо ID в следующих fields.'};
 projectGuard(typeof kind==='string'&&Object.hasOwn(projectEditTypes,kind));
 const rows=projectRows(view,p,kind).filter(x=>!folder||x.folder===folder);
 const linkIds=new Set(Object.keys(collections).flatMap(k=>projectRows(view,p,k).map(x=>x.id)));
 function record(x){
  const pick=keys=>Object.fromEntries(keys.split(' ').filter(k=>Object.hasOwn(x,k)).map(k=>[k,x[k]]));
  const result={...pick('id folder title'),...pick(projectEditTypes[kind][0])};
  if(kind==='run')Object.assign(result,pick('state reason revision'));
  if(kind==='folder')Object.assign(result,{stages:boardStages(x),fields:x.fields,channels:chatChannels(x),parentId:x.parentId});
  if(kind==='project')result.participants=(x.participantIds||[]).map(id=>({id,name:view.people.find(u=>u.id===id)?.name}));
  if(kind==='form')Object.assign(result,{schema:x.draft||x.versions.at(-1),published:x.versions.length,retired:x.retired});
  if(kind==='report')Object.assign(result,pick('number schema version'));
  if(kind==='decision')result.state=decisionState(x);
  if(kind==='question')Object.assign(result,{answers:x.answers,chosen:questionChoice(x)});
  if(kind==='test')result.trials=x.trials;
  if(kind==='risk')result.rating=x.rating;
  if(kind==='message')Object.assign(result,pick('owner at threadId'));
  if(kind==='file')Object.assign(result,pick('mime size restricted'));
  if(kind==='task')Object.assign(result,pick('no comments'));
  if(kind==='note')Object.assign(result,pick('canvasLocked canvasHidden imageFile'));
  if(kind==='document')result.partialView=!!x.partialView;
  if(Object.hasOwn(collections,kind))result.properties=Object.fromEntries(Object.entries(x).filter(([k])=>propertyKey(k)));
  if(result.links)result.links=result.links.filter(link=>linkIds.has(link));
  return result;
 }
 if(id){
  const match=rows.filter(x=>x.id===id);projectGuard(match.length===1);
  const json=JSON.stringify(record(match[0]));
  return {kind,id,json:json.slice(offset,offset+8000),next:offset+8000<json.length?offset+8000:null};
 }
 const selected=query?rows.filter(x=>JSON.stringify(record(x)).toLowerCase().includes(query.toLowerCase())):rows;
 return {total:selected.length,items:selected.slice(offset,offset+limit).map(x=>({kind,id:x.id,folder:x.folder,
  title:String(x.title||x.body||x.draft?.title||x.versions?.at(-1)?.title||x.kind||x.id).slice(0,200)})),next:offset+limit<selected.length?offset+limit:null};
}
function projectEditPlan({db,mine,view,actor,p,bot,profile,change,stored}){
 const {title,summary,edits}=change;
 projectGuard(typeof title==='string'&&title.trim()&&title.length<=140&&typeof summary==='string'&&summary.trim()&&summary.length<=3000&&Array.isArray(edits)&&edits.length>0&&edits.length<=50);
 const next={...view};
 // File payloads and version histories are immutable for the MCP.
 next.files=view.files.map(f=>({...f}));
 for(const k of ['projects','folders','tasks','notes','messages','events','documents'])next[k]=structuredClone(view[k]);
 const project=next.projects[0],pid=project.id,ids=[],seen=new Set();
 const timestamp=stored?.timestamp||Date.now();
 const fresh=()=>{const id=stored?stored.ids[ids.length]:uid();projectGuard(id);ids.push(id);return id;};
 const members=new Set([profile,...(project.participantIds||[])]);
 const allowedLinks=new Set(Object.keys(collections).flatMap(k=>projectRows(view,view.projects[0],k).map(x=>x.id)));
 let number=nextNumber(db);
 const boardFolders=new Set();
 function boardScope(model){
  return {...model,folders:model.folders.filter(f=>boardFolders.has(f.id)),notes:model.notes.filter(n=>boardFolders.has(n.folder))};
 }
 const refs=new Map();
 function resolve(value){
  if(Array.isArray(value))return value.map(resolve);
  if(!value||typeof value!=='object')return value;
  if(Object.hasOwn(value,'$ref')){
   projectGuard(Object.keys(value).length===1&&refs.has(value.$ref));
   return refs.get(value.$ref);
  }
  return Object.fromEntries(Object.entries(value).map(([k,v])=>{
   projectGuard(!['constructor','prototype','__proto__'].includes(k));
   return [k,resolve(v)];
  }));
 }
 for(const edit of edits){
  const {kind,op,id,folder,fields={}}=edit;
  projectGuard(Object.keys(edit).every(k=>['kind','op','id','folder','fields','ref'].includes(k))&&typeof kind==='string'&&Object.hasOwn(projectEditTypes,kind));
  const [keys,ops]=projectEditTypes[kind];
  projectGuard(typeof op==='string'&&ops.split(' ').includes(op)&&fields&&typeof fields==='object'&&!Array.isArray(fields));
  const create=op==='create',nested=['node','edge','report','form'].includes(kind);
  projectGuard(create?id===undefined:typeof id==='string'&&!!id);
  if(edit.ref!==undefined)projectGuard(create&&typeof edit.ref==='string'&&/^[\w-]{1,60}$/.test(edit.ref)&&!refs.has(edit.ref));
  const matches=create?[]:projectRows(next,project,kind).filter(x=>x.id===id&&(!folder||x.folder===folder));
  projectGuard(create||matches.length===1);
  const old=matches[0],fid=folder||old?.folder;
  const f=next.folders.find(x=>x.id===fid&&isActive(x));
  if(nested||Object.hasOwn(collections,kind))projectGuard(f);
  const target=makeFolderTargetPlan(next,pid,fid||'');
  const key=JSON.stringify([kind,fid,id]);
  if(!create){projectGuard(!seen.has(key));seen.add(key);}
  const special={add_stage:'name',add_field:'type name kind options',start:'',cancel:'',finish:'reason',record:'index step status comment evidence',comment:'text',reply:'text',choose:'answer',transition:'state note',append:'blocks',trial:'build metric unit environment direction a variant b limit comment',archive:''};
  const allowed=(special[op]??keys).split(' ');
  projectGuard(Object.keys(fields).every(k=>k&&allowed.includes(k)));
  const v=resolve(fields);
  if(create&&nested){
   const path=DTAccess.scope(next,fid);
   projectGuard(DTAccess.can(p,actor,'item.create',path)&&DTAccess.can(bot,'codex','item.create',path));
  }
  if(v.links!==undefined)projectGuard(Array.isArray(v.links)&&v.links.every(x=>allowedLinks.has(x)));
  if(v.owner!==undefined&&v.owner!=='')projectGuard(members.has(v.owner));
  for(const k of ['members','participants'])if(v[k]!==undefined)projectGuard(Array.isArray(v[k])&&v[k].every(x=>members.has(x)));
  if(v.properties!==undefined){
   projectGuard(Object.keys(v.properties).every(k=>propertyKey(k)&&definitions(f,kind).some(d=>d.id===k&&d.active)));
   Object.assign(v,v.properties);delete v.properties;
  }
  const insert=(list,defaults)=>{const x={...defaults,...v,id:fresh()};list.push(x);return x;};
  if(op==='archive'){
   if(kind==='question'){
    setQuestionArchived(project,id,true,old.lifecycleRev||0,timestamp);
    continue;
   }
   if(kind==='note'){
    projectGuard(!canvasEffectiveFlag(next,old,'locked'));
    boardFolders.add(fid);
   }
   changeObjectState(next,id,'archive',old.lifecycleRev,timestamp);
   continue;
  }
  if(op==='add_stage'){addStage(next,id,v.name).id='stage-'+fresh();continue;}
  if(op==='add_field'){
   projectGuard(Object.hasOwn(builtinFields,v.type)&&Object.hasOwn(fieldTypes,v.kind)&&typeof v.type==='string'&&typeof v.kind==='string');
   const fields=old.fields??={};
   (fields[v.type]??=[]).push({id:'prop_'+fresh(),kind:v.kind,name:v.name,active:true,visible:true,...(v.kind==='choice'?{options:v.options}:{})});
   continue;
  }
  if(kind==='project'||kind==='folder'){Object.assign(old,v);continue;}
  if(kind==='catalog'){
   if(create)insert(project.qaCatalog??=[],{parent:''});else Object.assign(old,v);
  }else if(kind==='run'){
   if(create){
    projectGuard(Array.isArray(v.cases)&&v.cases.length);
    v.cases=v.cases.map(key=>qaSnapshot(project.assessments.find(x=>x.kind==='assumption'&&x.id===key)));
    insert(project.testRuns??=[],{revision:0,owner:profile,actor:profile,at:timestamp,state:'draft',reason:'',build:'',environment:'',due:''});
   }else qaChange(project,id,old.revision,profile,op,{comment:'',evidence:'',...v});
  }else if(kind==='task'){
   if(op==='comment'){
    projectGuard(typeof v.text==='string'&&v.text.trim());
    old.comments.push({owner:profile,text:v.text,at:timestamp});
   }else if(create)insert(next.tasks,{folder:fid,body:'',no:number++,cover:'',links:[],stage:boardStages(f)[0].id,owner:'',due:'',tag:'',checks:[],comments:[]});
   else{
    if(v.stage&&v.stage!==old.stage)old.posRev=(old.posRev||0)+1;
    Object.assign(old,v);
   }
  }else if(kind==='note'){
   boardFolders.add(fid);
   projectGuard(!v.canvasKind||create&&v.canvasKind!=='image');
   for(const anchor of [v.arrowFrom,v.arrowTo])if(anchor)projectGuard(next.notes.some(n=>n.id===anchor.id&&n.folder===fid&&isActive(n)&&n.canvasKind!=='arrow'));
   if(v.canvasFrame)projectGuard(next.notes.some(n=>n.id===v.canvasFrame&&n.folder===fid&&isActive(n)&&n.canvasKind==='frame'));
   if(create)insert(next.notes,{folder:fid,links:[],body:'',color:'mint',x:0,y:0,...(v.canvasKind?{width:200,height:120,stroke:'#94bd6a',arrowBack:false,arrowDown:false}:{})});
   else Object.assign(old,v);
  }else if(kind==='document'){
   projectGuard(!old?.partialView);
   if(v.blocks){
    const blocks=v.blocks.map(b=>{
     projectGuard(Object.keys(b).every(k=>['id','kind','text','checked'].includes(k)));
     return {...b,id:b.id||fresh()};
    });
    v.blocks=op==='append'?[...old.blocks,...blocks]:blocks;
   }
   commitDocument(next,{...(old||{id:fresh(),folder:fid,owner:profile,tags:[],links:[],blocks:[]}),...v},old?.revision,{actor:profile,reason:'Предложение Codex'});
  }else if(kind==='event'){
   if(old&&v.links)old.links=v.links;
   commitCalendarEvent(next,{...(old||{id:fresh(),folder:fid,links:[]}),...v},old?(old.calendarRevision||0):null);
  }else if(kind==='message'){
   if(create){const mid=fresh();createChatMessage(next,{channelId:chatChannels(f)[0].id,...v,id:mid,operationId:mid,folder:fid},profile,timestamp);}
   else{projectGuard(Object.keys(v).every(k=>k==='body'));editChatMessage(next,id,v,chatContentToken(old),profile,timestamp);}
  }else if(kind==='file'){projectGuard(!old.restricted);Object.assign(old,v);}
  else if(kind==='question'){
   if(v.to)projectGuard(members.has(v.to));
   if(create)insert(project.questions??=[],{owner:profile,at:timestamp,answers:[],history:[],body:'',audience:'project',to:'',due:'',links:[]});
   else if(op==='reply'||op==='choose')changeQuestion(next,pid,profile,op,{id,revision:old.history.length,...v});
   else Object.assign(old,v);
  }else if(kind==='decision'){
   if(create)proposeDecision(next,target,profile,{members:[],links:[],options:'',revisit:'',...v}).id=fresh();
   else if(op==='transition')transitionDecision(next,target,profile,id,decisionState(old),v.state,v.note);
   else{projectGuard(decisionState(old)==='proposed');Object.assign(old,v);}
  }else if(kind==='term'){
   const item=saveTerm(next,target,profile,{domain:'',body:'',aliases:[],tags:[],links:[],owner:profile,...old,...v},id,old?.history.length);
   if(create)item.id=fresh();
  }else if(kind==='test'||kind==='risk'){
   if(op==='trial'){appendTrial(next,target,profile,id,old.history.length,{variant:'',b:[],limit:null,comment:'',...v});continue;}
   const data={kind:kind==='risk'?'risk':'assumption',body:'',condition:'',due:'',evidence:'',source:'',result:'',state:'open',owner:profile,links:[],pin:null,rating:null,...old,...v};
   if(kind==='risk')data.rating={scales:riskScales(project),probability:v.probability??old?.rating.probability??0,impact:v.impact??old?.rating.impact??0};
   const item=saveAssessment(next,target,profile,data,id,old?.history.length);
   if(create)item.id=fresh();
  }else if(kind==='node'||kind==='edge'){
   const graph=f.graph??={nodes:[],edges:[]},list=kind==='node'?graph.nodes:graph.edges;
   if(create)insert(list,kind==='node'?{body:'',x:0,y:0,tags:[],links:[]}:{kind:'reference'});
   else Object.assign(list.find(x=>x.id===id),v);
  }else if(kind==='form'){
   reportSaveForm(next,target,id||fresh(),old?.rev||0,v.schema,v.publish===true);
  }else if(kind==='report'){
   projectGuard(create||!Object.hasOwn(v,'form'));
   const form=f.reportForms?.find(x=>x.id===v.form);
   const item=create?{id:fresh(),version:form?.versions.length,owner:profile,status:'',tags:'',task:'',test:'',context:'',draft:true,title:'',outcome:'',values:{}}:f.reports.find(x=>x.id===id);
   reportCommit(next,target,{...item,...v},item.rev||0,profile,'Предложение Codex');
  }
  if(create&&edit.ref){
   const added=projectRows(next,project,kind).filter(x=>!nested||x.folder===fid).at(-1);
   projectGuard(added&&ids.includes(added.id));
   refs.set(edit.ref,added.id);
   if(Object.hasOwn(collections,kind))allowedLinks.add(added.id);
  }
 }
 if(boardFolders.size){
  const board=boardScope(next);
  reflowCanvasLayouts(board);
  const updated=new Map(board.notes.map(x=>[x.id,x]));
  next.notes=next.notes.map(x=>updated.get(x.id)||x);
  canvasAssertLockedGeometry(boardScope(view),board);
 }
 DTAccess.check(view,next,[bot],'codex',profile);
 const authorView=DTAccess.merge(mine,view,next);
 DTAccess.check(mine,authorView,[p],actor,profile);
 const merged=DTAccess.merge(db,mine,authorView);
 if(boardFolders.size){
  const layout=boardScope(merged);
  canvasAssertLockedGeometry(boardScope(db),layout);
  // A change cannot silently reposition hidden members of an auto-layout.
  const expected=layout.notes;
  reflowCanvasLayouts(layout);
  projectGuard(DTAccess.equal(layout.notes,expected));
 }
 const delta=DTAccess.delta(view,next,pid);
 projectGuard(delta.length);
 const stamp=accessDigest(JSON.stringify(delta.map(c=>[c.key,c.id,c.before,c.prior,c.before===null&&c.after?.no])));
 const record={kind:'batch',title,summary,edits,ids,timestamp,stamp};
 return {record,apply(){Object.assign(db,merged);}};
}
