'use strict';
const STORAGE_KEY='dreamteam.local.workbench.v1';
const legacyPeople=[
 {id:'max',name:'Макс Вайт',initials:'МВ',tone:'lime'},
 {id:'anya',name:'Анна Ким',initials:'АК',tone:'peach'},
 {id:'leo',name:'Лев Орлов',initials:'ЛО',tone:'violet'},
 {id:'ira',name:'Ира Соколова',initials:'ИС',tone:'blue'}
];
const stages=[
 {id:'backlog',name:'Очередь',icon:'circle',tone:'gray'},
 {id:'active',name:'В работе',icon:'progress',tone:'amber'},
 {id:'review',name:'На проверке',icon:'review',tone:'violet'},
 {id:'done',name:'Готово',icon:'done',tone:'green'}
];
function boardStages(folder){return folder?.stages ?? stages;}
function addStage(db,folderId,name){
 const folder=db.folders.find(f=>f.id===folderId);
 if(!folder)throw Error('Канбан недоступен.');
 name=name.trim();
 if(!name||name.length>200)throw Error('Введите название столбца длиной до 200 символов.');
 const column={id:'stage-'+uid(),name,icon:'circle',tone:'gray'};
 folder.stages=[...boardStages(folder),column];
 return column;
}
const tags={'Геймдизайн':'violet','Разработка':'blue','Арт':'peach','Звук':'yellow','Интерфейс':'mint','QA':'pink'};
const moduleNames={kanban:'Канбан',canvas:'Доска',calendar:'Календарь',chat:'Чат',files:'Файлы',mine:'Мои задачи',graph:'Граф',documents:'Документы',reports:'Отчёты'};
const viewIcons={kanban:'board',canvas:'canvas',calendar:'calendar',chat:'chat',files:'folder',mine:'mine',graph:'graph',documents:'file',reports:'list'};
const graphRelations={idea:'Идея',data:'Поток данных',dependency:'Зависимость',reference:'Ссылка'};
const collections={task:'tasks',note:'notes',event:'events',message:'messages',file:'files',document:'documents'};
const typeView={task:'kanban',note:'canvas',event:'calendar',message:'chat',file:'files',document:'documents'};
const typeLabel={task:'Задача',note:'Заметка на доске',event:'Событие',message:'Сообщение',file:'Файл',document:'Документ'};
const assetPaths={plan:'./assets/north-gate.png',night:'./assets/night-outpost.png'};
function uid(){return globalThis.crypto?.randomUUID?.()||'o-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
function isoDay(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function nearDay(offset){const d=new Date();d.setDate(d.getDate()+offset);return isoDay(d);}
function nextNumber(db){return Math.max(0,...db.tasks.map(t=>t.no))+1;}
function legacyExample(now){
 const folder='night', rows=[
 [14,'Настроить радиус обзора башни','Геймдизайн','leo','backlog',2],
 [16,'Спроектировать северный вход','Геймдизайн','max','backlog',4,'plan'],
 [19,'Подобрать звуки тревоги','Звук','ira','backlog',6],
 [22,'Настроить освещение форпоста','Арт','anya','active',1,'night'],
 [24,'Починить ворота','Разработка','max','active',2],
 [25,'Сверстать экран наград','Интерфейс','ira','active',3],
 [12,'Проверить баланс первой волны','QA','leo','review',0],
 [18,'Проверить анимацию перезарядки','Арт','anya','review',1],
 [5,'Собрать прототип арены','Разработка','max','done',-2],
 [8,'Нарисовать иконки ресурсов','Интерфейс','ira','done',-1],
 [11,'Добавить звук шагов','Звук','leo','done',-1]];
 const tasks=rows.map(([no,title,tag,owner,stage,offset,cover])=>({id:'task-'+no,folder,no,title,tag,owner,stage,due:relativeDay(now,offset),cover:cover||'',body:'',links:[],checks:[],comments:[]}));
 Object.assign(tasks.find(t=>t.no===24),{body:'Проверить состояние створок после ночной атаки. Схема прохода и утверждённый план доступны в связях.',links:['gate-note'],checks:[{text:'Проверить коллизию прохода',done:true},{text:'Обновить состояние створок',done:false},{text:'Прогнать ночную волну',done:false}]});
 Object.assign(tasks.find(t=>t.no===22),{body:'Сохранить читаемый силуэт башни на фоне ночного неба.',links:['art-file']});
 tasks[0].checks=[{text:'Замерить радиус',done:true},{text:'Сравнить с дальностью атаки',done:false}];
 tasks[6].comments=[{owner:'leo',text:'Проверю на сборке с обновлёнными воротами.',at:now-900000}];
 tasks[1].links=['map-file'];
 return {format:'dreamteam-local',version:1,projects:[{id:'base',title:'Оборона базы',description:'Кооперативная стратегия · Разработка игры',tone:'lime'},{id:'tools',title:'Инструменты студии',description:'Внутренние инструменты команды',tone:'violet'}],
 folders:[{id:folder,project:'base',title:'Ночная волна',sprint:'Спринт 04'},{id:'studio',project:'tools',title:'Общее',sprint:'Спринт 01'}],
 tasks,notes:[{id:'gate-note',folder,title:'Северный вход',body:'Оставляем один проход через ворота. План укреплений и решение команды — в связях.',x:58,y:52,color:'mint',links:['map-file']},{id:'light-note',folder,title:'Свет на башне',body:'Тёплый свет в окнах помогает найти форпост даже в сумерках.',x:375,y:154,color:'violet',links:['art-file']}],
 events:[{id:'playtest',folder,title:'Плейтест ночной волны',day:relativeDay(now,1),time:'19:00',body:'Прогоняем три волны и записываем наблюдения.',remind:10,links:['task-12']},{id:'art-review',folder,title:'Просмотр концепт-арта',day:relativeDay(now,3),time:'16:30',body:'',remind:0,links:['art-file']}],
 messages:[{id:'hello-msg',folder,owner:'max',body:'Собрал задачи на ночную волну. Макеты и план укреплений уже в папке проекта.',at:now-5400000,links:['task-24']},{id:'decision-msg',folder,owner:'anya',body:'Утвердили вариант Б для северного входа. Башня остаётся справа от ворот.',at:now-3600000,links:[]}],
 documents:[],files:[{id:'map-file',folder,title:'План северного входа.png',mime:'image/png',asset:'plan',links:['decision-msg']},{id:'art-file',folder,title:'Форпост в сумерках.png',mime:'image/png',asset:'night',links:['light-note']} ]};
}
function relativeDay(time, offset) {
 const date = new Date(time);
 date.setDate(date.getDate() + offset);
 return isoDay(date);
}
function seed() {
 return {format:'dreamteam-local',version:2,teamName:'Рабочее пространство',
  people:[{id:'self',name:'Я',initials:'Я',tone:'lime'}],
  projects:[],folders:[],tasks:[],notes:[],events:[],messages:[],files:[],documents:[]};
}
function upgradeWorkspace(data, cleanDemo = false) {
 if(data?.format==='dreamteam-local'&&data.version===3)return unpackWorkspace(data);
 if(data?.format==='dreamteam-local'&&data.version===2&&data.documents===undefined)return {...data,documents:[]};
 if (data?.version !== 1 || data.format !== 'dreamteam-local') return data;
 const next = structuredClone(data);
 next.documents??=[];
 const base = seed();
 const originalTime = (next.messages?.find(m => m.id === 'hello-msg')?.at + 5400000)
  || (next.messages?.find(m => m.id === 'decision-msg')?.at + 3600000)
  || (next.tasks?.find(t => t.id === 'task-12')?.comments?.find(c => c.owner === 'leo' && c.text === 'Проверю на сборке с обновлёнными воротами.')?.at + 900000);
 if (cleanDemo && Number.isFinite(originalTime)) {
  const demo = legacyExample(originalTime);
  const identical = (x,y) => JSON.stringify(x) === JSON.stringify(y);
  const demoIds = new Set(), keep = new Set(), items = new Map();
  for (const key of Object.values(collections)) {
   for (const item of next[key]) {
    items.set(item.id,item);
    const original = demo[key].find(x => x.id === item.id);
    if (original && identical(item, original)) demoIds.add(item.id);
    else keep.add(item.id);
   }
  }
  // A user's link keeps its entire chain of targets, even in the old example.
  for (const id of keep) for (const target of items.get(id)?.links || []) keep.add(target);
  for (const key of Object.values(collections)) next[key] = next[key].filter(x => !demoIds.has(x.id) || keep.has(x.id));
  const occupied = new Set(Object.values(collections).flatMap(key => next[key].map(x => x.folder)));
  next.folders = next.folders.filter(f => occupied.has(f.id) || !demo.folders.some(x => identical(x,f)) || !demo.projects.some(x => next.projects.some(p => p.id === f.project && identical(x,p))));
  next.projects = next.projects.filter(p => next.folders.some(f => f.project === p.id) || !demo.projects.some(x => identical(x,p)));
 }
 const owners = new Set([...next.tasks,...next.messages,...next.tasks.flatMap(t=>t.comments)].map(x=>x.owner));
 next.people = [...base.people,...legacyPeople.filter(p=>owners.has(p.id))];
 next.teamName = base.teamName;
 // Existing metadata stays accessible in the object's detail view.
 for(const folder of next.folders){
  folder.fields={};
  folder.modules=[...new Set(["kanban",...Object.entries(collections).filter(([,key])=>next[key].some(x=>x.folder===folder.id)).map(([type])=>typeView[type])])];
  for(const [type,key] of Object.entries(collections)){
   const records=next[key].filter(x=>x.folder===folder.id);
   folder.fields[type]=Object.entries(builtinFields[type]).filter(([id])=>records.some(x=>Array.isArray(x[id])?x[id].length:Boolean(x[id]))).map(([id,name])=>({id,name,kind:'builtin',active:true,visible:false}));
  }
 }
 next.version = 2;
 return next;
}
function lookup(db,id){for(const [type,key] of Object.entries(collections)){const item=db[key].find(x=>x.id===id);if(item)return {type,item};}return null;}
const decisionStates={proposed:'Предложено',accepted:'Принято',replaced:'Заменено',cancelled:'Отменено'};
function decisionState(record){return record.history.at(-1).state;}
function validDecisions(p,owned){
 if(p.decisions===undefined)return true;
 if(!Array.isArray(p.decisions)||p.decisions.length>20000)return false;
 const id=x=>typeof x==='string'&&/^[\w-]{1,100}$/.test(x);
 const text=(x,max=8000)=>typeof x==='string'&&x.length<=max;
 const unique=(list,valid)=>Array.isArray(list)&&new Set(list).size===list.length&&list.every(valid);
 const seen=new Map(),successors=new Map();
 for(const r of p.decisions){
  if(!r||!id(r.id)||seen.has(r.id)||!text(r.title,200)||!r.title.trim()||!text(r.body)||!r.body.trim()||
   !text(r.reason)||!r.reason.trim()||!text(r.options)||!text(r.revisit)||!owned(r.owner)||!unique(r.members,owned)||
   !unique(r.links,id)||!text(r.context,2000)||!(r.question===''||id(r.question))||!(r.answer===''||r.question&&id(r.answer))||
   !Array.isArray(r.history)||!r.history.length||r.history.length>3)return false;
  let state='';
  for(const h of r.history){
   if(!h||!owned(h.actor)||!Number.isSafeInteger(h.at)||h.at<1||h.at>8640000000000000||!text(h.note,1000))return false;
   if(!state){if(h.state!=='proposed'||h.actor!==r.owner)return false;}
   else if(state==='proposed'){if(!['accepted','cancelled'].includes(h.state))return false;}
   else if(state==='accepted'){if(!['replaced','cancelled'].includes(h.state))return false;}
   else return false;
   if(h.state==='cancelled'&&!h.note.trim())return false;
   state=h.state;
  }
  if(r.previous!==''){
   const prior=seen.get(r.previous);
   if(!prior||prior.history[1]?.state!=='accepted')return false;
   if(r.history[1]?.state==='accepted'){
    if(decisionState(prior)!=='replaced'||successors.has(prior.id))return false;
    const change=prior.history.at(-1);
    if(change.at!==r.history[1].at||change.actor!==r.history[1].actor)return false;
    successors.set(prior.id,r.id);
   }
  }
  seen.set(r.id,r);
 }
 return p.decisions.every(r=>decisionState(r)!=='replaced'||successors.has(r.id));
}
function decisionSource(d,pid,object='',question=''){
 const p=d.projects.find(x=>x.id===pid);
 if(question){
  const q=p?.questions?.find(x=>x.id===question);
  if(!q)throw Error('Вопрос недоступен.');
  const answer=questionChoice(q),a=q.answers.find(x=>x.id===answer);
  return {question,answer,context:[q.title,q.body,a?.text].filter(Boolean).join('\n').slice(0,2000),revision:q.history.length};
 }
 if(object){
  const t=requireActive(lookup(d,object)?.item);
  if(!d.folders.some(f=>f.id===t.folder&&f.project===pid))throw Error('Объект перенесён.');
  const excerpt=t.body||t.blocks?.filter(b=>b.kind!=='code').map(b=>b.text).join('\n');
  return {object,context:[t.title,excerpt].filter(Boolean).join('\n').slice(0,2000),revision:t.versionId||t.contentRevision||0};
 }
 return {context:''};
}
function proposeDecision(d,target,actor,fields,source={context:''},previous=''){
 validateFolderTarget(d,target);
 const p=d.projects.find(x=>x.id===target.project),list=p.decisions||[];
 if(previous&&!list.some(r=>r.id===previous&&decisionState(r)==='accepted'))throw Error('Прежнее решение уже не действует.');
 if(JSON.stringify(decisionSource(d,p.id,source.object,source.question))!==JSON.stringify(source))throw Error('Источник изменился. Откройте его заново.');
 const {title,body,reason,options,revisit,members,links}=fields;
 for(const id of links)decisionSource(d,p.id,id);
 const r={id:uid(),title,body,reason,options,revisit,members,links:[...new Set([...links,...(source.object?[source.object]:[])])],
  previous,owner:actor,context:source.context,question:source.question||'',answer:source.answer||'',
  history:[{state:'proposed',actor,at:Date.now(),note:''}]};
 const next=[...list,r];
 if(!validDecisions({decisions:next},id=>d.people.some(x=>x.id===id)))throw Error('Проверьте поля и участников решения.');
 p.decisions=next;return r;
}
function transitionDecision(d,target,actor,id,expected,state,note=''){
 validateFolderTarget(d,target);
 const list=d.projects.find(x=>x.id===target.project).decisions||[],r=list.find(x=>x.id===id);
 if(!r||decisionState(r)!==expected)throw Error('Состояние решения изменилось. Обновите карточку.');
 if(!d.people.some(x=>x.id===actor)||!['proposed','accepted'].includes(expected)||
  !(state==='accepted'&&expected==='proposed'||state==='cancelled'&&typeof note==='string'&&note.trim()&&note.length<=1000))throw Error('Недопустимый переход или отсутствует причина отмены.');
 const at=Date.now();
 if(state==='accepted'&&r.previous){
  const prior=list.find(x=>x.id===r.previous);
  if(!prior||decisionState(prior)!=='accepted')throw Error('Прежнее решение уже не действует.');
  prior.history.push({state:'replaced',actor,at,note:''});
 }
 r.history.push({state,actor,at,note:state==='cancelled'?note.trim():''});
}
const variableFonts=['Inter','Arial','Verdana','Georgia','Tahoma','Roboto','Segoe UI','Courier New','Times New Roman','monospace','sans-serif','serif'];
const variableKinds={text:'Текст',multiline:'Многострочный текст',number:'Число',boolean:'Да / нет',date:'Дата',url:'Ссылка',color:'Цвет',font:'Шрифт'};
function variableValueOK(kind,value){
 if(!Object.hasOwn(variableKinds,kind)||typeof value!=='string'||value.length>8000)return false;
 if(value==='')return true;
 switch(kind){
  case 'number':return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)&&Number.isFinite(Number(value));
  case 'boolean':return ['true','false'].includes(value);
  case 'date':return /^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
  case 'url':try{return ['http:','https:'].includes(new URL(value).protocol);}catch{return false;}
  case 'color':return /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value);
  case 'font':return variableFonts.includes(value);
  default:return kind==='multiline'||!value.includes('\n');
 }
}
function validVariables(p,owned){
 if(p.variables===undefined)return true;
 const ids=new Set(),keys=new Map();
 return Array.isArray(p.variables)&&p.variables.length<=2000&&p.variables.every(v=>{
  if(!v||typeof v.id!=='string'||!/^[-\w]{1,100}$/.test(v.id)||ids.has(v.id)||!Array.isArray(v.history))return false;
  ids.add(v.id);
  for(const entry of [v,...v.history]){
   if(!entry||typeof entry.key!=='string'||!/^[A-Za-z_]\w{0,79}$/.test(entry.key)||keys.has(entry.key)&&keys.get(entry.key)!==v.id)return false;
   if(typeof entry.description!=='string'||entry.description.length>1000||!variableValueOK(entry.kind,entry.value)||typeof entry.removed!=='boolean'||!Number.isFinite(entry.at)||!owned(entry.actor))return false;
   keys.set(entry.key,v.id);
  }
  return true;
 });
}
function changeVariable(d,pid,actor,id,revision,patch){
 const p=d.projects.find(x=>x.id===pid);
 if(!p)throw Error('Проект недоступен.');
 const rows=p.variables||[],old=rows.find(x=>x.id===id);
 if(id&&(!old||old.history.length!==revision))throw Error('Переменная изменилась. Откройте её заново.');
 const {history=[],...previous}=old||{};
 const next={removed:false,...previous,...patch,id:old?.id||uid(),actor,at:Date.now(),history:old?[...history,previous]:[]};
 if(!/^[A-Za-z_]\w{0,79}$/.test(next.key))throw Error('Начните ключ с латинской буквы или _. Допустимы цифры, до 80 символов.');
 if(!variableValueOK(next.kind,next.value))throw Error('Значение не подходит для выбранного типа.');
 if(rows.some(v=>v!==old&&[v,...v.history].some(x=>x.key===next.key)))throw Error('Ключ уже используется или зарезервирован предыдущей редакцией.');
 const variables=old?rows.map(v=>v===old?next:v):[...rows,next];
 if(!validVariables({variables},x=>d.people.some(p=>p.id===x)))throw Error('Не удалось сохранить переменную. Проверьте поля и лимиты.');
 p.variables=variables;return next;
}
function variableLookup(p){
 const keys=new Map(),ids=new Map();
 for(const v of p?.variables||[]){
  ids.set(v.id,v);
  for(const entry of [v,...v.history])keys.set(entry.key,v);
 }
 return {keys,ids};
}
// Single pass: inserted data is always literal. Never feed it into a markup parser.
function variableText(text,lookup,visit){
 if(!text||!text.includes('$')&&!text.includes('{{var:'))return text;
 return text.replace(/\x60[^\x60\n]*\x60|\\\$|\$\{([A-Za-z_]\w{0,79})\}|\$([A-Za-z_]\w{0,79})(?!\w)|\{\{var:([-\w]{1,100})(?::([1-9]\d*))?\}\}/g,
  (raw,braced,key,id,rev)=>{
   if(raw==='\\$')return '$';
   if(!braced&&!key&&!id)return raw;
   const v=id?lookup.ids.get(id):lookup.keys.get(braced||key);
   if(v)visit?.(v,rev);
   const item=rev&&v?(Number(rev)===v.history.length+1?v:v.history[Number(rev)-1]):v;
   return !item||item.removed?'⟦'+raw+'⟧':item.value;
  });
}
function variableCanvasText(model,n,width,measure){
 if(![n.title,n.body].some(x=>x?.includes('$')||x?.includes('{{var:')))return canvasAutoText(n,width,measure);
 const pid=model.folders?.find(f=>f.id===n.folder)?.project;
 const vars=variableLookup(model.projects?.find(p=>p.id===pid));
 return canvasAutoText({...n,title:variableText(n.title,vars),body:variableText(n.body,vars)},width,measure);
}
function validGlossary(p,owned){
 if(p.glossary===undefined)return true;
 const ids=new Set(),names=new Set();
 const text=(x,max)=>typeof x==='string'&&x.length<=max;
 const list=(a,max)=>Array.isArray(a)&&a.every(x=>text(x,max)&&x.trim())&&new Set(a).size===a.length;
 const entry=t=>t&&text(t.title,200)&&t.title.trim()&&text(t.definition,500)&&t.definition.trim()&&
  text(t.body,8000)&&text(t.domain,200)&&list(t.aliases,200)&&list(t.tags,200)&&list(t.links,100)&&
  t.links.every(x=>/^[\w-]+$/.test(x))&&owned(t.owner)&&owned(t.actor)&&Number.isSafeInteger(t.at)&&t.at>0&&t.at<=8640000000000000;
 return Array.isArray(p.glossary)&&p.glossary.every(t=>{
  if(!entry(t)||!text(t.id,100)||!/^[-\w]+$/.test(t.id)||ids.has(t.id)||!Array.isArray(t.history)||!t.history.every(entry))return false;
  const name=JSON.stringify([t.title.trim().toLowerCase(),t.domain.trim().toLowerCase()]);
  if(names.has(name))return false;
  names.add(name);ids.add(t.id);return true;
 });
}
function saveTerm(d,target,actor,fields,id='',revision=0){
 validateFolderTarget(d,target);
 const p=d.projects.find(x=>x.id===target.project),terms=p.glossary||[],old=terms.find(t=>t.id===id);
 if(id&&(!old||old.history.length!==revision))throw Error('Термин изменился. Откройте его заново.');
 const {title,definition,body,domain,aliases,tags,links,owner}=fields;
 for(const link of links){
  if(old?.links.includes(link))continue;
  const item=requireActive(lookup(d,link)?.item);
  if(!d.folders.some(f=>f.id===item.folder&&f.project===p.id))throw Error('Связанный объект перенесён.');
 }
 const next={id:id||uid(),title,definition,body,domain,aliases,tags,links,owner,actor,at:Date.now(),history:[]};
 if(old){
  const {history,id:previousId,...snapshot}=old;
  next.history=[...history,snapshot];
 }
 const result=old?terms.map(t=>t===old?next:t):[...terms,next];
 if(!validGlossary({glossary:result},v=>d.people.some(x=>x.id===v)))throw Error('Проверьте поля и уникальность названия в этой области.');
 p.glossary=result;return next;
}
function validQuestions(p,owned,day){
 if(p.questions===undefined)return true;
 const ids=new Set(),id=x=>typeof x==='string'&&/^[\w-]{1,100}$/.test(x);
 const unique=x=>id(x)&&!ids.has(x)&&ids.add(x);
 const text=(x,max)=>typeof x==='string'&&x.trim()&&x.length<=max;
 const stamp=x=>owned(x.owner)&&Number.isSafeInteger(x.at)&&x.at>0&&x.at<=8640000000000000;
 return Array.isArray(p.questions)&&p.questions.every(q=>{
  if(!q||!validLifeMetadata(q)||!unique(q.id)||!stamp(q)||!text(q.title,200)||typeof q.body!=='string'||q.body.length>8000||
   !['project','team','person'].includes(q.audience)||(q.audience==='person'?!owned(q.to):q.to!=='')||
   !(q.due===''||day(q.due))||!Array.isArray(q.links)||!q.links.every(id)||new Set(q.links).size!==q.links.length)return false;
  const answers=new Set();
  if(!Array.isArray(q.answers)||!q.answers.every(a=>a&&unique(a.id)&&stamp(a)&&text(a.text,8000)&&answers.add(a.id)))return false;
  let chosen='';
  return Array.isArray(q.history)&&q.history.every(h=>{
   if(!h||!stamp(h)||h.owner!==q.owner||h.answer===chosen||h.answer!==''&&!answers.has(h.answer))return false;
   chosen=h.answer;return true;
  });
 });
}
function questionChoice(q){return q.history.at(-1)?.answer||'';}
function questionStatus(q){return q.archivedAt?'Архив':questionChoice(q)?'Решён':q.answers.length?'Есть ответ':'Открыт';}
// Question IDs are scoped to a project, unlike objects handled by lifeLookup.
function setQuestionArchived(p,id,archive,expected,now=Date.now()){
 const q=p.questions?.find(x=>x.id===id);
 if(!q||q.deletedAt||!!q.archivedAt===archive||(q.lifecycleRev||0)!==expected)throw Error('Состояние вопроса изменилось. Откройте его заново.');
 if(archive)q.archivedAt=now;else delete q.archivedAt;
 q.lifecycleRev=expected+1;
 return q;
}
function changeQuestion(d,pid,actor,action,data){
 const p=requireActive(d.projects.find(x=>x.id===pid)),at=Date.now(),owner=actor;
 if(!d.people.some(x=>x.id===actor))throw Error('Профиль недоступен.');
 if(action==='create'){
  const {title,body,due,audience,to,links}=data;
  for(const id of links){
   const item=requireActive(lookup(d,id)?.item);
   if(!d.folders.some(f=>f.id===item.folder&&f.project===pid))throw Error('Объект перенесён в другой проект.');
  }
  const q={id:uid(),title,body,due,audience,to,links,owner,at,answers:[],history:[]};
  if(!validQuestions({questions:[q]},v=>d.people.some(x=>x.id===v),v=>/^\d{4}-\d\d-\d\d$/.test(v)&&isoDay(new Date(v+'T12:00:00'))===v))throw Error('Проверьте вопрос, адресата и срок.');
  (p.questions??=[]).push(q);return q;
 }
 const q=p.questions?.find(x=>x.id===data.id&&isActive(x));
 if(!q)throw Error('Вопрос недоступен.');
 if(action==='reply'){
  if(!data.text?.trim()||data.text.length>8000)throw Error('Введите ответ до 8000 символов.');
  q.answers.push({id:uid(),owner,at,text:data.text.trim()});
 }else if(action==='choose'){
  if(q.owner!==actor)throw Error('Выбрать решение может автор вопроса.');
  if(data.revision!==q.history.length)throw Error('Решение изменилось. Обновите вопрос.');
  if(data.answer===questionChoice(q)||data.answer!==''&&!q.answers.some(a=>a.id===data.answer))throw Error('Проверьте выбранный ответ.');
  q.history.push({answer:data.answer,owner,at});
 }else throw Error('Неизвестное действие.');
 return q;
}
const assessmentKinds={assumption:'Предположение',risk:'Риск'};
const assessmentStates={open:'Открыто',checking:'На проверке',confirmed:'Подтверждено',refuted:'Опровергнуто',occurred:'Риск реализовался',mitigated:'Риск снят'};
function assessmentOptions(kind){return kind==='risk'?['open','checking','occurred','mitigated']:['open','checking','confirmed','refuted'];}
function assessmentActive(r){return ['open','checking'].includes(r.state);}
function riskScales(p){
 return p.riskScales||{probability:['Низкая','Средняя','Высокая'],impact:['Незначительное','Умеренное','Серьёзное'],revision:0};
}
function validRiskScales(scales){
 const valid=a=>Array.isArray(a)&&a.length>=2&&a.length<=10&&a.every(x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=60&&!/[\r\n]/.test(x))&&new Set(a.map(x=>x.toLowerCase())).size===a.length;
 return !!scales&&Number.isSafeInteger(scales.revision)&&scales.revision>=0&&valid(scales.probability)&&valid(scales.impact);
}
function setRiskScales(d,target,revision,probability,impact){
 validateFolderTarget(d,target);
 const p=d.projects.find(x=>x.id===target.project),next={revision:revision+1,probability,impact};
 if(riskScales(p).revision!==revision)throw Error('Шкалы уже изменились. Откройте настройки заново.');
 if(!validRiskScales(next))throw Error('Для каждой шкалы задайте от 2 до 10 разных уровней до 60 знаков каждый.');
 p.riskScales=next;
}
const testModes={functional:'Функциональный',ab:'A/B',stress:'Стресс-тест',mechanic:'Механика',decision:'Решение',hypothesis:'Гипотеза',other:'Другой'};
function testStats(values){
 const sorted=[...values].sort((a,b)=>a-b),n=sorted.length;
 if(!n)return null;
 return {n,min:sorted[0],max:sorted[n-1],mean:sorted.reduce((a,b)=>a+b,0)/n,median:(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2,p95:sorted[Math.ceil(n*.95)-1]};
}
function testAnalysis(run){
 const a=testStats(run.a),b=testStats(run.b);
 const passes=x=>run.limit===null?null:run.direction==='min'?x.mean>=run.limit:x.mean<=run.limit;
 return {a,b,delta:b?b.mean-a.mean:null,percent:b&&a.mean!==0?(b.mean-a.mean)/Math.abs(a.mean)*100:null,passA:passes(a),passB:b?passes(b):null};
}
function validTrial(t,owned){
 const text=(x,n)=>typeof x==='string'&&x.length<=n;
 const number=x=>Number.isFinite(x)&&Math.abs(x)<=1e100;
 const values=x=>Array.isArray(x)&&x.length<=10000&&x.every(number);
 return !!t&&typeof t.id==='string'&&/^[\w-]{1,100}$/.test(t.id)&&owned(t.actor)&&Number.isSafeInteger(t.at)&&t.at>0&&t.at<=8640000000000000&&
  Object.hasOwn(testModes,t.mode)&&typeof t.mode==='string'&&['build','metric','unit','environment'].every(k=>text(t[k],200)&&t[k].trim())&&
  text(t.variant,200)&&text(t.comment,8000)&&text(t.method,8000)&&!!t.method.trim()&&text(t.title,200)&&!!t.title.trim()&&
  ['min','max'].includes(t.direction)&&(t.limit===null||number(t.limit))&&values(t.a)&&t.a.length>0&&values(t.b)&&
  (t.mode==='ab'?t.b.length>0&&!!t.variant.trim()&&t.variant!==t.build:!t.b.length&&!t.variant);
}
function appendTrial(d,target,actor,id,revision,data){
 validateFolderTarget(d,target);
 const r=d.projects.find(p=>p.id===target.project).assessments?.find(x=>x.id===id);
 if(!r||r.kind!=='assumption'||r.history.length!==revision)throw Error('Условия теста изменились. Откройте его заново.');
 const trial={...structuredClone(data),id:uid(),actor,at:Date.now(),mode:r.mode||'hypothesis',title:r.title,method:r.method};
 if(!validTrial(trial,v=>d.people.some(p=>p.id===v)))throw Error('Проверьте сборки и замеры. Для A/B нужны два разных варианта с данными.');
 (r.trials??=[]).push(trial);
 return trial;
}
const qaOutcomes={pending:'Не выполнен',pass:'Пройден',fail:'Не пройден',blocked:'Заблокирован',skip:'Пропущен',na:'Не применимо'};
const qaStates={draft:'Подготовка',running:'Выполняется',done:'Завершён',cancel:'Отменён'};
function qaSteps(r){
 return r.spec?.steps.length?r.spec.steps:[{id:'method',action:r.method,expected:'',note:'',attachment:''}];
}
function qaOutcome(c){
 const o=c.overrides?.at(-1);
 return o&&o.count===c.steps.reduce((n,s)=>n+s.attempts.length,0)?o.status:qaComputed(c);
}
function qaComputed(c){
 const results=c.steps.map(s=>s.attempts.at(-1)?.status||'pending');
 return ['fail','blocked','pending','skip','pass','na'].find(v=>results.includes(v));
}
function qaSnapshot(r){
 return {id:r.id,revision:r.history.length,title:r.title,method:r.method,condition:r.condition,body:r.body,
  data:r.spec?.data||'',environment:r.spec?.environment||'',priority:r.spec?.priority||'Обычный',
  files:structuredClone(r.spec?.files||[]),steps:qaSteps(r).map(s=>({...s,attempts:[]}))};
}
function qaChange(p,id,revision,actor,action,data={}){
 const run=p.testRuns?.find(x=>x.id===id);
 if(!run||run.revision!==revision)throw Error('Прогон изменился. Откройте его заново.');
 if(action==='cancel'&&['draft','running'].includes(run.state))run.state='cancel';
 else if(action==='start'&&run.state==='draft'){
  const cases=run.cases.map(c=>p.assessments.find(r=>r.id===c.id));
  if(cases.some((r,i)=>!r||r.history.length!==run.cases[i].revision))throw Error('Тест изменился. Создайте новый прогон с актуальными шагами.');
  run.state='running';
 }else if(action==='finish'&&run.state==='running'){
  if(run.cases.some(c=>c.steps.some(s=>!s.attempts.length))&&!data.reason?.trim())throw Error('Объясните завершение с непроверенными шагами.');
  run.reason=data.reason||'';run.state='done';
 }else if(action==='override'&&run.state==='running'){
  const c=run.cases[data.index],{status,comment}=data;
  if(!c||!comment.trim()||!Object.hasOwn(qaOutcomes,status)||status==='pending'||status==='pass'&&qaComputed(c)!=='pass')throw Error('Для зачёта пройдите обязательные шаги. Для изменения итога укажите причину.');
  (c.overrides??=[]).push({actor,at:Date.now(),status,comment,count:c.steps.reduce((n,s)=>n+s.attempts.length,0)});
 }else if(action==='record'&&run.state==='running'){
  const step=run.cases[data.index]?.steps[data.step];
  if(!step||!Object.hasOwn(qaOutcomes,data.status)||data.status==='pending'||(['blocked','skip','na'].includes(data.status)&&!data.comment.trim()))throw Error('Укажите результат и причину.');
  const {status,comment,evidence}=data;
  step.attempts.push({status,comment,evidence,files:data.files||[],actor,at:Date.now()});
 }else throw Error('Недоступное действие.');
 run.revision++;run.at=Date.now();run.actor=actor;
}
function qaValidList(list,validate){
 return Array.isArray(list)&&new Set(list.map(x=>x?.id)).size===list.length&&list.every(x=>x&&typeof x.id==='string'&&/^[\w-]{1,100}$/.test(x.id)&&validate(x));
}
function qaStrings(x,fields){
 return fields.every(k=>typeof x[k]==='string'&&x[k].length<=8000);
}

function qaValidCatalog(p){
 const entries=p.qaCatalog;
 if(entries===undefined)return true;
 if(!qaValidList(entries,x=>typeof x.title==='string'&&x.title.trim()&&x.title.length<=200&&typeof x.parent==='string'))return false;
 const index=new Map(entries.map(x=>[x.id,x]));
 return entries.every(x=>{
  let depth=0;
  while(x.parent){
   x=index.get(x.parent);
   if(!x||++depth>32)return false;
  }
  return true;
 });
}
function qaRefsValid(x){
 const key=v=>typeof v==='string'&&/^[-\w]{1,140}$/.test(v);
 return (x.files===undefined||Array.isArray(x.files)&&x.files.length<=10&&x.files.every(f=>f&&key(f.fileId)&&key(f.versionId)))&&
 (x.bugs===undefined||Array.isArray(x.bugs)&&x.bugs.every(key));
}
function qaMapRefs(p,mapFile,mapTask){
 const update=x=>{
  if(x.files)x.files=x.files.map(mapFile).filter(Boolean);
  if(x.bugs)x.bugs=x.bugs.map(mapTask).filter(Boolean);
  if(x.reports)x.reports=x.reports.map(r=>({task:mapTask(r.task),files:r.files.map(mapFile).filter(Boolean)})).filter(r=>r.task);
 };
 for(const r of p.assessments||[])for(const v of [r,...r.history])if(v.spec){update(v.spec);v.spec.steps.forEach(update);}
 for(const run of p.testRuns||[])for(const c of run.cases){update(c);for(const s of c.steps){
  update(s);s.attempts.forEach(update);}
 }
}
function qaLinkBug(d,pid,runId,revision,indices,fields){
 const p=d.projects.find(x=>x.id===pid),run=p?.testRuns?.find(x=>x.id===runId);
 const [i,j,k]=indices,c=run?.cases[i],attempt=c?.steps[j]?.attempts[k];
 if(!run||run.revision!==revision||attempt?.status!=='fail')throw Error('Результат изменился. Откройте прогон заново.');
 let task=d.tasks.find(t=>t.id===fields.existing);
 if(fields.existing){
  if(!task||!isActive(task))throw Error('Задача недоступна.');
  makeFolderTargetPlan(d,pid,task.folder);
 }else{
  const f=d.folders.find(f=>f.id===fields.folder);
  if(!f||!fields.title.trim()||!fields.body.trim())throw Error('Выберите папку, заполните название и описание.');
  makeFolderTargetPlan(d,pid,f.id);
  const links=[...new Set(fields.links)];
  for(const id of links){
   const file=d.files.find(x=>x.id===id);
   if(!file||!isActive(file))throw Error('Вложение недоступно.');
   makeFolderTargetPlan(d,pid,file.folder);
  }
  const stages=boardStages(f);
  task={id:uid(),folder:f.id,title:fields.title.trim(),body:fields.body.trim(),stage:(stages.find(x=>!stageCompleted(x))||stages[0]).id,no:nextNumber(d),links,comments:[],checks:[],cover:'',owner:fields.owner,tag:'Баг',due:''};
  d.tasks.push(task);
 }
 if(attempt.bugs?.includes(task.id))throw Error('Задача уже связана с этой попыткой.');
 (attempt.bugs??=[]).push(task.id);
 if(!fields.existing)(attempt.reports??=[]).push({task:task.id,files:structuredClone(fields.files||[])});
 run.revision++;run.at=Date.now();run.actor=fields.actor;
 return task;
}

function qaValidSpec(x,check=()=>true){
 return x&&qaRefsValid(x)&&(x.catalog===undefined||typeof x.catalog==='string'&&/^[-\w]{0,100}$/.test(x.catalog))&&qaStrings(x,['data','environment','priority'])&&qaValidList(x.steps,s=>qaStrings(s,['action','expected','note','attachment'])&&s.action.trim()&&qaRefsValid(s)&&check(s));
}
function qaValidRuns(p,owned){
 const cases=new Set((Array.isArray(p.assessments)?p.assessments:[]).filter(r=>r?.kind==='assumption').map(r=>r.id));
 const time=x=>Number.isSafeInteger(x.at)&&x.at>0&&x.at<=8640000000000000&&owned(x.actor);
 const rev=x=>Number.isSafeInteger(x.revision)&&x.revision>=0;
 return qaValidList(p.testRuns,r=>time(r)&&rev(r)&&owned(r.owner)&&qaStrings(r,['title','build','environment','due','reason','state'])&&Object.hasOwn(qaStates,r.state)&&
  qaValidList(r.cases,c=>cases.has(c.id)&&rev(c)&&qaStrings(c,['title','method','condition','body'])&&
   (c.overrides===undefined||Array.isArray(c.overrides)&&c.overrides.every(o=>o&&time(o)&&qaStrings(o,['status','comment'])&&o.comment.trim()&&Object.hasOwn(qaOutcomes,o.status)&&o.status!=='pending'&&Number.isSafeInteger(o.count)))&&
   qaValidSpec(c,s=>Array.isArray(s.attempts)&&s.attempts.every(a=>a&&time(a)&&qaRefsValid(a)&&(a.reports===undefined||Array.isArray(a.reports)&&a.reports.every(r=>r&&a.bugs?.includes(r.task)&&Array.isArray(r.files)&&r.files.every(f=>qaRefsValid({files:[f]}))))&&qaStrings(a,['status','comment','evidence'])&&Object.hasOwn(qaOutcomes,a.status)&&a.status!=='pending'&&(!['blocked','skip','na'].includes(a.status)||a.comment.trim())))&&c.steps.length)&&r.cases.length);
}
function validAssessments(p,owned){
 if(!qaValidCatalog(p))return false;
 if(p.testRuns!==undefined&&!qaValidRuns(p,owned))return false;
 if(p.riskScales!==undefined&&!validRiskScales(p.riskScales))return false;
 if(p.assessments===undefined)return true;
 const id=x=>typeof x==='string'&&/^[\w-]{1,100}$/.test(x);
 const text=(x,max=8000)=>typeof x==='string'&&x.length<=max;
 function valid(r,kind){
  if(!r||r.kind!==kind||!Object.hasOwn(assessmentKinds,kind)||!assessmentOptions(kind).includes(r.state)||
   !owned(r.actor)||!owned(r.owner)||!Number.isSafeInteger(r.at)||r.at<=0||r.at>8640000000000000||
   !text(r.title,200)||!r.title.trim()||!['body','method','condition','evidence','result','source'].every(k=>text(r[k]))||!r.method.trim()||
   !Array.isArray(r.links)||!r.links.every(id)||new Set(r.links).size!==r.links.length)return false;
  if(r.due!==''&&!(text(r.due,10)&&/^\d{4}-\d\d-\d\d$/.test(r.due)&&isoDay(new Date(r.due+'T12:00:00'))===r.due))return false;
  if(!assessmentActive(r)&&(!r.evidence.trim()||!r.result.trim()||!r.source.trim()))return false;
  if(r.pin!==null&&(!r.pin||!id(r.pin.id)||!r.links.includes(r.pin.id)||!text(r.pin.version,140)||!/^[-\w]*$/.test(r.pin.version)||!text(r.pin.context,2000)))return false;
  if(r.spec!==undefined&&(kind!=='assumption'||!qaValidSpec(r.spec)))return false;
  if(kind==='assumption')return r.rating===null&&(r.mode===undefined||typeof r.mode==='string'&&Object.hasOwn(testModes,r.mode));
  if(r.mode!==undefined)return false;
  const a=r.rating;
  return !!a&&validRiskScales(a.scales)&&['probability','impact'].every(k=>Number.isInteger(a[k])&&a[k]>=0&&a[k]<a.scales[k].length);
 }
 const seen=new Set();
 return Array.isArray(p.assessments)&&p.assessments.length<=20000&&p.assessments.every(r=>{
  if(!r||!id(r.id)||seen.has(r.id)||!valid(r,r.kind)||!Array.isArray(r.history)||!r.history.every(v=>valid(v,r.kind)))return false;
  if(r.trials!==undefined&&(r.kind!=='assumption'||!Array.isArray(r.trials)||!r.trials.every(t=>validTrial(t,owned))||new Set(r.trials.map(t=>t.id)).size!==r.trials.length))return false;
  seen.add(r.id);return true;
 });
}
function assessmentPin(d,pid,id){
 if(!id)return null;
 const source=decisionSource(d,pid,id),{item,type}=lookup(d,id);
 const version=type==='file'?fileSnapshot(item).id:type==='document'?documentVersionSnapshot(item).id:'';
 return {id,version,context:source.context};
}
function saveAssessment(d,target,actor,fields,id='',revision=0){
 validateFolderTarget(d,target);
 const p=d.projects.find(x=>x.id===target.project),all=p.assessments||[],old=all.find(x=>x.id===id);
 if(id&&(!old||old.history.length!==revision||old.kind!==fields.kind))throw Error('Запись изменилась. Откройте карточку заново.');
 const {kind,title,body,owner,due,condition,method,state,evidence,result,source,rating,pin}=fields;
 if(kind==='risk'&&JSON.stringify(rating?.scales)!==JSON.stringify(riskScales(p))&&JSON.stringify(rating)!==JSON.stringify(old?.rating))throw Error('Шкалы изменились. Проверьте оценку заново.');
 if(!assessmentActive(fields)&&(!source?.trim()||!result?.trim()||!evidence?.trim()))throw Error('Для итога укажите результат, доказательство и источник.');
 if(pin&&JSON.stringify(pin)!==JSON.stringify(old?.pin)&&JSON.stringify(assessmentPin(d,p.id,pin.id))!==JSON.stringify(pin))throw Error('Источник изменился. Выберите его заново.');
 const links=[...new Set([...fields.links,...(pin?[pin.id]:[])])];
 for(const link of links)if(!old?.links.includes(link))decisionSource(d,p.id,link);
 const next=structuredClone({id:id||uid(),kind,title,body,owner,due,condition,method,state,evidence,result,source,rating,pin,links,actor,at:Date.now(),history:[]});
 if(kind==='assumption'){
  next.mode=fields.mode||old?.mode||'hypothesis';
  if(fields.spec||old?.spec)next.spec=structuredClone(fields.spec||old.spec);
  if(next.spec?.catalog&&!p.qaCatalog?.some(x=>x.id===next.spec.catalog))throw Error('Каталог больше недоступен.');
 }
 if(old){
  const {history,id:originalId,trials,...snapshot}=old;
  if(trials)next.trials=trials;
  next.history=[...history,snapshot];
 }
 if(!validAssessments({assessments:[next]},v=>d.people.some(x=>x.id===v)))throw Error('Проверьте поля, ответственного и оценку.');
 if(old)all[all.indexOf(old)]=next;else all.push(next);
 p.assessments=all;return next;
}


const reportColumns={form:'Форма и версия',status:'Статус',owner:'Ответственный',tags:'Теги',updated:'Обновлён',author:'Автор',created:'Создан'};
const reportFilterKeys=['scope','search','formId','owner','status','author','version','tags','since','until','sort','linked','field','answer'];
function reportBlocksValid(blocks){
 return Array.isArray(blocks)&&blocks.length<=2000&&qaValidList(blocks,b=>typeof b.kind==='string'&&Object.hasOwn(documentBlockTypes,b.kind)&&typeof b.text==='string'&&b.text.length<=200000&&(b.kind!=='check'||typeof b.checked==='boolean'))&&blocks.reduce((n,b)=>n+b.text.length,0)<=1000000;
}
function reportViewValid(v){
 return typeof v.name==='string'&&!!v.name.trim()&&v.name.length<=100&&Number.isSafeInteger(v.rev)&&v.rev>0&&v.filter&&typeof v.filter==='object'&&!Array.isArray(v.filter)&&Object.entries(v.filter).every(([k,x])=>reportFilterKeys.includes(k)&&typeof x==='string'&&x.length<=1000)&&Array.isArray(v.columns)&&v.columns.every(k=>typeof k==='string'&&Object.hasOwn(reportColumns,k))&&new Set(v.columns).size===v.columns.length;
}
function reportSaveView(d,target,view,remove=false){
 const dest=reportFolder(d,target),list=dest.reportViews??=[],index=list.findIndex(v=>v.id===view.id);
 if((list[index]?.rev||0)!==view.rev)throw Error('Представление изменилось. Откройте список заново.');
 if(remove){if(index>=0)list.splice(index,1);return;}
 const next=structuredClone({...view,name:view.name.trim(),rev:view.rev+1});
 if(!reportViewValid(next)||list.some(v=>v.id!==view.id&&v.name.toLowerCase()===next.name.toLowerCase()))throw Error('Укажите уникальное название представления до 100 знаков.');
 if(index<0)list.push(next);else list[index]=next;
}
function reportBatch(d,target,refs,actor,op,data){
 const dest=reportFolder(d,target),byId=new Map((dest.reports||[]).map(r=>[r.id,r]));
 if(!refs.length||new Set(refs.map(r=>r.id)).size!==refs.length)throw Error('Проверьте выбор отчётов.');
 const labels={owner:'Ответственный',status:'Статус',tags:'Теги',archive:'В архив',restore:'Восстановление'};
 if(!Object.hasOwn(labels,op))throw Error('Неизвестная операция.');
 const pending=refs.map(ref=>{
  const r=byId.get(ref.id);
  if(!r||r.rev!==ref.rev)throw Error('Выборка изменилась. Обновите список и повторите операцию.');
  if(op==='restore'?isActive(r):!isActive(r))throw Error('Проверьте состояние записей.');
  const next={...r};
  let detail='';
  if(op==='owner'){
   if(data.owner&&!d.people.some(x=>x.id===data.owner))throw Error('Исполнитель недоступен.');
   next.owner=data.owner;detail=d.people.find(x=>x.id===data.owner)?.name||'Не назначен';
  }
  if(op==='status'){
   if(r.draft||![...reportStages,...(r.schema.states||[])].includes(data.status))throw Error('Для смены статуса выберите отправленные отчёты с общим статусом назначения.');
   if(data.status==='Закрыт'&&!data.outcome?.trim())throw Error('Укажите исход закрытия.');
   if(r.status==='Закрыт'&&data.status!=='Закрыт'&&!data.comment?.trim())throw Error('Укажите причину возврата.');
   next.status=data.status;next.outcome=data.status==='Закрыт'?data.outcome.trim():'';
   detail=[next.status,next.outcome,data.comment].filter(Boolean).join(' · ');
  }
  if(op==='tags'){
   const parse=text=>text.split(',').map(s=>s.trim()).filter(Boolean),tags=parse(data.tags),before=parse(r.tags);
   if(!tags.length)throw Error('Укажите теги через запятую.');
   next.tags=[...new Set(data.mode==='remove'?before.filter(t=>!tags.includes(t)):data.mode==='replace'?tags:[...before,...tags])].join(', ');
   detail=next.tags;
  }
  if(op==='archive')next.archivedAt=Date.now();
  if(op==='restore'){delete next.deletedAt;delete next.archivedAt;}
  return {next,note:[labels[op],detail].filter(Boolean).join(' · ')};
 });
 for(const {next,note} of pending)reportCommit(d,target,next,next.rev,actor,note);
}

const reportKinds={rich:'Блочный текст',section:'Раздел',text:'Короткий текст',long:'Многострочный текст',number:'Число',date:'Дата',datetime:'Дата и время',choice:'Один вариант',multi:'Несколько вариантов',boolean:'Да / нет',check:'Стандартная проверка',person:'Участник',url:'Ссылка',object:'Объект проекта',files:'Вложения',images:'Изображения'};
const reportStages=['Новый','На разборе','Нужны сведения','В работе','На проверке','Закрыт'];
function reportSchemaOK(s){
 if(s?.states!==undefined&&(!Array.isArray(s.states)||!s.states.every(v=>typeof v==='string'&&v.trim()&&v.length<=200)))return false;
 if(!s||!qaStrings(s,['title','description','icon'])||!s.title.trim()||!Array.isArray(s.fields)||s.fields.length>200)return false;
 const seen=new Set();
 return qaValidList(s.fields,f=>{
  if(!qaStrings(f,['label','kind','hint','example','initial','min','max','when','equals'])||!Object.hasOwn(reportKinds,f.kind)||!f.label.trim()||typeof f.required!=='boolean'||typeof f.half!=='boolean'||f.when&&!seen.has(f.when)||!qaValidList(f.options,o=>qaStrings(o,['label'])&&o.label.trim()))return false;
  if(['choice','multi'].includes(f.kind)&&!f.options.length)return false;
  const source=f.when&&s.fields.find(x=>x.id===f.when);
  if(source&&['choice','multi'].includes(source.kind)&&!source.options.some(o=>o.id===f.equals))return false;
  if(['number','long','text'].includes(f.kind)&&([f.min,f.max].some(x=>x!==''&&!Number.isFinite(Number(x)))||f.min!==''&&f.max!==''&&Number(f.min)>Number(f.max)))return false;
  seen.add(f.id);return true;
 });
}
function reportVisible(schema,values){
 const visible=new Set();let section=true;
 for(const f of schema.fields){
  const v=values[f.when];
  const show=!f.when||visible.has(f.when)&&(Array.isArray(v)?v.includes(f.equals):v===f.equals);
  if(f.kind==='section')section=show;
  if(section&&show)visible.add(f.id);
 }
 return visible;
}
function reportErrors(schema,values){
 const errors=new Map(),visible=reportVisible(schema,values);
 for(const f of schema.fields){
  if(!visible.has(f.id)||f.kind==='section')continue;
  const v=values[f.id],blank=f.kind==='rich'?!Array.isArray(v)||!v.some(b=>b.kind!=='divider'&&b.text.trim()):v==null||typeof v==='string'&&!v.trim()||Array.isArray(v)&&!v.length;
  if(blank){if(f.required)errors.set(f.id,'Заполните поле');continue;}
  if(f.kind==='check'&&v==='na'&&!values[f.id+':reason']?.trim())errors.set(f.id,'Укажите причину');
  if(['choice','multi'].includes(f.kind)&&![v].flat().every(id=>f.options.some(o=>o.id===id)))errors.set(f.id,'Выберите доступный вариант');
  if(f.kind==='url'&&!/^https?:\/\/[^\s]+$/i.test(v))errors.set(f.id,'Введите адрес http или https');
  if(['number','text','long','date','datetime'].includes(f.kind)){
   const x=f.kind==='number'?Number(v):['text','long'].includes(f.kind)?v.length:v;
   if(typeof x==='number'&&!Number.isFinite(x)||f.min!==''&&x<f.min||f.max!==''&&x>f.max)errors.set(f.id,'Значение вне допустимого диапазона');
  }
 }
 return errors;
}
function reportValidFolder(folder,owned){
 const rev=x=>Number.isSafeInteger(x.rev)&&x.rev>0;
 const valid=r=>r&&reportSchemaOK(r.schema)&&qaStrings(r,['title','status','outcome','tags','task','context','form','test'])&&
  Number.isSafeInteger(r.created)&&Number.isSafeInteger(r.updated)&&owned(r.author)&&(!r.owner||owned(r.owner))&&Number.isSafeInteger(r.number)&&r.number>0&&Number.isSafeInteger(r.version)&&r.version>0&&
  r.values&&typeof r.values==='object'&&!Array.isArray(r.values)&&Object.values(r.values).every(v=>typeof v==='string'||Array.isArray(v)&&v.every(a=>typeof a==='string'||a&&(qaRefsValid({files:[a]})||typeof a.text==='string')))&&
  r.schema.fields.every(f=>{
   const v=r.values[f.id];
   return v===undefined||(f.kind==='rich'?reportBlocksValid(v):['files','images'].includes(f.kind)?Array.isArray(v)&&v.every(a=>a&&qaRefsValid({files:[a]})):f.kind==='multi'?Array.isArray(v)&&v.every(a=>typeof a==='string'):typeof v==='string');
  });
 return (folder.reportViews===undefined||qaValidList(folder.reportViews,reportViewValid))&&
 (folder.reportForms===undefined||qaValidList(folder.reportForms,f=>rev(f)&&Array.isArray(f.versions)&&f.versions.every(reportSchemaOK)&&(!f.draft||reportSchemaOK(f.draft))&&(f.draft||f.versions.length)))&&
  (folder.reports===undefined||qaValidList(folder.reports,r=>rev(r)&&valid(r)&&Array.isArray(r.history)&&r.history.every(h=>valid(h)&&qaStrings(h,['note'])&&owned(h.actor))));
}
function reportFolder(d,target){
 validateFolderTarget(d,target);
 const dest=d.folders.find(f=>f.id===target.parentId);
 if(!dest||!activeModules(dest).includes('reports'))throw Error('Раздел отчётов отключён.');
 return dest;
}
function reportSaveForm(d,target,id,rev,schema,publish){
 const folder=reportFolder(d,target),forms=folder.reportForms??=[];
 let f=forms.find(x=>x.id===id);
 if((f?.rev||0)!==rev)throw Error('Форма изменилась. Откройте её заново.');
 if(!reportSchemaOK(schema)||publish&&!schema.fields.some(x=>x.kind!=='section'))throw Error('Заполните название, подписи, варианты списков и проверьте порядок условий. Для публикации нужно поле.');
 if(!f){f={id,rev:0,versions:[]};forms.push(f);}
 if(publish){f.versions.push(structuredClone(schema));f.draft=null;f.retired=false;}
 else f.draft=structuredClone(schema);
 f.rev++;
}
function reportCommit(d,target,record,rev,actor,note){
 const dest=reportFolder(d,target),list=dest.reports??=[],old=list.find(x=>x.id===record.id);
 if((old?.rev||0)!==rev)throw Error('Отчёт изменён в другой вкладке. Ваши правки не записаны.');
 const next=structuredClone(record);
 if(!old){
  const form=dest.reportForms?.find(f=>f.id===next.form);
  if(!form||form.retired||form.versions.length!==next.version)throw Error('Форма изменена. Выберите актуальную версию.');
  next.schema=structuredClone(form.versions.at(-1));next.number=1+Math.max(0,...list.map(x=>x.number));next.created=Date.now();next.author=actor;
 }
 if(!next.draft&&(!next.title.trim()||reportErrors(next.schema,next.values).size))throw Error('Проверьте обязательные поля.');
 next.history=old?.history||[];
 if(old&&note){
  const {history,...snapshot}=old;
  next.history.push({...snapshot,note,actor});
 }
 next.rev=rev+1;next.updated=Date.now();
 if(old)list[list.indexOf(old)]=next;else list.push(next);
 return next;
}
function reportRemap(folder,person,object,version,wiki=text=>text){
 for(const view of folder.reportViews||[]){
  for(const key of ['author','owner'])if(view.filter[key])view.filter[key]=person(view.filter[key]);
  if(view.filter.linked)view.filter.linked=object(view.filter.linked)||'';
 }
 for(const r of folder.reports||[])for(const v of [r,...r.history]){
  v.author=person(v.author);if(v.actor)v.actor=person(v.actor);if(v.owner)v.owner=person(v.owner);
  for(const key of ['task','context'])if(v[key])v[key]=object(v[key])||'';
  for(const f of v.schema.fields){
   const value=v.values[f.id];if(!value)continue;
   if(f.kind==='rich')for(const block of value)if(block.kind!=='code')block.text=wiki(block.text);
   if(f.kind==='person')v.values[f.id]=person(value);
   if(f.kind==='object')v.values[f.id]=object(value)||'';
   if(['files','images'].includes(f.kind))v.values[f.id]=value.flatMap(a=>{
    const fileId=object(a.fileId);return fileId?[{fileId,versionId:version(a.fileId,a.versionId)}]:[];
   });
  }
 }
}

function validModel(db){
 if(db?.format==='dreamteam-local'&&db.version===3){try{return validModel(unpackWorkspace(db));}catch{return false;}}
 const str=v=>typeof v==='string', arr=Array.isArray, num=Number.isFinite,ids=new Set();
 const owned=v=>db.people.some(p=>p.id===v),day=v=>str(v)&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&isoDay(new Date(v+'T12:00:00'))===v;
 if(!db||db.format!=='dreamteam-local'||db.version!==2)return false;
 if(!str(db.teamName)||!arr(db.people)||!db.people.length||db.people.some(p=>!p||!str(p.id)||!/^[-a-zA-Z0-9_]+$/.test(p.id)||!str(p.name)||!str(p.initials)||!['lime','peach','violet','blue'].includes(p.tone))||new Set(db.people.map(p=>p.id)).size!==db.people.length)return false;
 for(const key of ['projects','folders',...Object.values(collections)]){
   if(!arr(db[key])||db[key].length>20000)return false;
   for(const x of db[key]){
     if(!x||!str(x.id)||!(/^[a-zA-Z0-9_-]{1,100}$/).test(x.id)||ids.has(x.id))return false;
     ids.add(x.id);if(key!=='messages'&&(!str(x.title)||!x.title.trim()))return false;
     if(!validLifeMetadata(x)||(key==='projects'||key==='folders')&&x.orderRev!==undefined&&(!Number.isSafeInteger(x.orderRev)||x.orderRev<0))return false;
   }
 }
 const ps=new Set(db.projects.map(x=>x.id)),fs=new Set(db.folders.map(x=>x.id));
 if(db.folders.some(f=>!reportValidFolder(f,owned)))return false;
 if(db.projects.some(x=>!str(x.description)||x.participantIds!==undefined&&(!arr(x.participantIds)||!x.participantIds.every(owned)||new Set(x.participantIds).size!==x.participantIds.length)||!validQuestions(x,owned,day)||!validVariables(x,owned)||!validGlossary(x,owned)||!validDecisions(x,owned)||!validAssessments(x,owned))||db.folders.some(f=>!ps.has(f.project)||!str(f.sprint))||!validFolderTree(db))return false;
 if(db.folders.some(f=>f.stages!==undefined&&(!arr(f.stages)||!f.stages.length||new Set(f.stages.map(s=>s?.id)).size!==f.stages.length||f.stages.some(s=>!s||!str(s.id)||!/^[-a-zA-Z0-9_]{1,100}$/.test(s.id)||!str(s.name)||!s.name.trim()||s.name.length>200||!['circle','progress','review','done'].includes(s.icon)||(!['gray','amber','violet','green'].includes(s.tone)||s.complete!==undefined&&typeof s.complete!=='boolean')))))return false;
 for(const key of Object.values(collections))for(const x of db[key])if(!fs.has(x.folder)||!arr(x.links)||x.links.some(id=>!str(id)))return false;
 if(db.tasks.some(t=>!Number.isSafeInteger(t.no)||t.no<1||!str(t.tag)||(t.owner!==''&&!owned(t.owner))||!boardStages(db.folders.find(f=>f.id===t.folder)).some(s=>s.id===t.stage)||!str(t.body)||!(t.due===''||day(t.due))||!arr(t.checks)||t.checks.some(x=>!x||!str(x.text)||typeof x.done!=='boolean')||!arr(t.comments)||t.comments.some(x=>!x||!owned(x.owner)||!str(x.text)||!num(x.at))))return false;
 if(!validCanvasGroups(db)||!validCanvasContainment(db))return false;
 if([...db.folders,...db.notes,...db.files].some(n=>!validCanvasDrtmMetadata(n.canvasDrtm)))return false;
 if(db.notes.some(n=>n.canvasDrtm?.missing?.some(m=>{const value=n[m.property],target=typeof value==='object'?value?.id:value;return target===m.localId&&(ids.has(m.localId)||db.people.some(p=>p.id===m.localId));})))return false;
 if(db.notes.some(n=>!str(n.body)||!num(n.x)||!num(n.y)||!['mint','violet','peach'].includes(n.color)||!validCanvasElement(n)||!validCanvasRelations(n,db)))return false;
 try{canvasAssertSizeDependencies(db);}catch{return false;}
 if(db.events.some(e=>!validCalendarEvent(e)||e.participants?.some(id=>!owned(id))))return false;
 if(db.messages.some(m=>!str(m.body)||!owned(m.owner)||!num(m.at)||!Number.isFinite(new Date(m.at).getTime())))return false;
 if(!validChat(db))return false;
 if(!validProperties(db))return false;
 if(!validGraphs(db))return false;
 if(!validDocuments(db))return false;
 if(db.settings!==undefined&&(!db.settings||typeof db.settings!=='object'||Array.isArray(db.settings)||db.settings.trashRetentionDays!==undefined&&(!Number.isInteger(db.settings.trashRetentionDays)||db.settings.trashRetentionDays<0||db.settings.trashRetentionDays>365)))return false;
 if(db.settings?.calendarTimeZone!==undefined&&!calValidZone(db.settings.calendarTimeZone))return false;
 if(db.settings?.navigationScopeId!==undefined&&(typeof db.settings.navigationScopeId!=='string'||!/^[-a-zA-Z0-9_]{1,140}$/.test(db.settings.navigationScopeId)))return false;
 if(db.folders.some(f=>f.canvasViewport!==undefined&&(!f.canvasViewport||!num(f.canvasViewport.x)||!num(f.canvasViewport.y)||!num(f.canvasViewport.zoom)||f.canvasViewport.zoom<.15||f.canvasViewport.zoom>3)))return false;
 return db.files.every(f=>validFileRecord(f,db.people));
}
function moveTask(db,id,stage,beforeId){
 const index=db.tasks.findIndex(t=>t.id===id);
 if(index<0||!boardStages(db.folders.find(f=>f.id===db.tasks[index].folder)).some(s=>s.id===stage)||beforeId===id)return;
 requireActive(db.tasks[index]);
 const [card]=db.tasks.splice(index,1);
 card.stage=stage;
 card.posRev=(card.posRev||0)+1;
 const dest=db.tasks.findIndex(t=>t.id===beforeId&&t.stage===stage&&t.folder===card.folder);
 if(dest<0)db.tasks.push(card);else db.tasks.splice(dest,0,card);
}
function folderGraph(f){return f?.graph||{nodes:[],edges:[]};}
function validGraphs(db){
 const ids=new Set([...db.projects,...db.folders,...Object.values(collections).flatMap(k=>db[k])].map(x=>x.id));
 for(const f of db.folders){
  if(f.graph===undefined)continue;
  const g=f.graph, str=v=>typeof v==='string', id=v=>str(v)&&/^[-a-zA-Z0-9_]{1,100}$/.test(v);
  if(!g||!Array.isArray(g.nodes)||!Array.isArray(g.edges)||g.nodes.length>2000||g.edges.length>10000)return false;
  const nodes=new Set(g.nodes.map(n=>n?.id)), pairs=new Set();
  for(const n of g.nodes){
   if(!n||!id(n.id)||ids.has(n.id)||!str(n.title)||!n.title.trim()||n.title.length>200||!str(n.body)||n.body.length>10000||!Number.isFinite(n.x)||!Number.isFinite(n.y)||Math.abs(n.x)>100000||Math.abs(n.y)>100000||!Array.isArray(n.tags)||n.tags.length>30||n.tags.some(t=>!str(t)||!t.trim()||t.length>80)||new Set(n.tags).size!==n.tags.length||!Array.isArray(n.links)||n.links.some(v=>!id(v)||!lookup(db,v)))return false;
   if(!validLifeMetadata(n))return false;ids.add(n.id);
  }
  for(const edge of g.edges){
   if(!edge||!id(edge.id)||ids.has(edge.id)||!nodes.has(edge.from)||!nodes.has(edge.to)||edge.from===edge.to||!Object.hasOwn(graphRelations,edge.kind))return false;
   const pair=JSON.stringify([edge.from,edge.to,edge.kind]);if(pairs.has(pair))return false;
   pairs.add(pair);ids.add(edge.id);
  }
 }
 return true;
}
function graphExample(){
 const rows=[
  ['Монетизация','Где игрок встречается с покупками и что получает взамен?',['экономика','монетизация'],760,430],
  ['Магазин','Точка входа в каталог предложений.',['интерфейс','монетизация'],410,230],
  ['Косметика','Внешний вид без изменения характеристик.',['контент','монетизация'],1070,220],
  ['Реклама за награду','Добровольный просмотр с заранее известной наградой.',['реклама','монетизация'],440,620],
  ['Валюта','Источники, траты и баланс мягкой валюты.',['экономика'],1080,610],
  ['Наборы','Пакеты косметики и стартовые предложения.',['контент','монетизация'],730,100],
  ['Прогрессия','Открытие новых уровней и возможностей.',['геймплей'],1370,430],
  ['Аналитика','Показы, конверсия, покупки и выдача наград.',['данные'],740,790],
  ['Главное меню','Вход в игру, магазин и настройки.',['интерфейс'],170,120],
  ['Платёжный SDK','Запрос покупки, проверка и подтверждение.',['интеграции'],160,380],
  ['Выдача награды','Награда выдаётся один раз после подтверждения.',['экономика'],180,790],
  ['Инвентарь','Хранение приобретённой косметики.',['данные'],1350,120],
  ['Уровни','Основной игровой цикл и условия завершения.',['геймплей'],1390,780]
 ];
 const nodes=rows.map(([title,body,tags,x,y])=>({id:uid(),title,body,tags,x,y,links:[]}));
 const pairs=[[0,1,'idea'],[0,2,'idea'],[0,3,'idea'],[0,4,'data'],[0,5,'idea'],[1,5,'reference'],[1,9,'dependency'],[2,11,'data'],[3,10,'dependency'],[10,4,'data'],[4,6,'dependency'],[6,12,'reference'],[8,1,'reference'],[9,7,'data'],[3,7,'data'],[5,2,'reference'],[0,7,'data'],[4,7,'data']];
 return {nodes,edges:pairs.map(([from,to,kind])=>({id:uid(),from:nodes[from].id,to:nodes[to].id,kind}))};
}
const documentBlockTypes={paragraph:'Абзац',h1:'Заголовок 1',h2:'Заголовок 2',h3:'Заголовок 3',h4:'Заголовок 4',h5:'Заголовок 5',h6:'Заголовок 6',bullet:'Список',number:'Нумерованный список',check:'Чек-лист',quote:'Цитата',code:'Код',table:'Таблица',divider:'Разделитель'};
function validDocuments(model){
 return model.documents.every(d=>typeof d.title==='string'&&d.title.trim()&&Number.isSafeInteger(d.revision)&&d.revision>0&&Number.isFinite(d.createdAt)&&Number.isFinite(d.updatedAt)&&model.people.some(p=>p.id===d.owner)&&Array.isArray(d.tags)&&d.tags.length<=30&&d.tags.every(t=>typeof t==='string'&&t.trim()&&t.length<=80)&&new Set(d.tags).size===d.tags.length&&Array.isArray(d.blocks)&&d.blocks.length<=2000&&new Set(d.blocks.map(b=>b?.id)).size===d.blocks.length&&d.blocks.every(b=>b&&typeof b.id==='string'&&/^[-a-zA-Z0-9_]{1,100}$/.test(b.id)&&Object.hasOwn(documentBlockTypes,b.kind)&&typeof b.text==='string'&&b.text.length<=200000&&(b.kind!=='check'||typeof b.checked==='boolean'))&&d.blocks.reduce((n,b)=>n+b.text.length,0)<=1000000&&validDocumentHistory(d,model));
}
function resolveWiki(model,target,sourceFolder=''){
 const [key,anchor='']=target.trim().split('#');let ref=lookup(model,key);
 if(!ref){const matches=Object.entries(collections).flatMap(([type,key])=>model[key].filter(t=>(t.title||'').toLocaleLowerCase('ru')===keyOfTitle(target)).map(item=>({type,item})));const local=matches.filter(r=>r.item.folder===sourceFolder),pool=local.length?local:matches;if(pool.length===1)ref=pool[0];}
 if(!ref)return null;
 return {...ref,anchor,deleted:Boolean(ref.item.deletedAt),missingAnchor:Boolean(anchor&&(ref.type!=='document'||!ref.item.blocks.some(b=>b.id===anchor)))};
 function keyOfTitle(value){return value.split('#')[0].trim().toLocaleLowerCase('ru');}
}
function objectText(item){return [item.title,item.body,...(item.tags||[]),...(item.blocks||[]).map(b=>b.text)].filter(Boolean).join(' ');}
function objectLinks(model,item){
 const ids=new Set(item.links||[]);
   if(item.canvasKind==='image'&&item.imageFile)ids.add(item.imageFile);
   if(item.canvasFrame)ids.add(item.canvasFrame);
   if(item.canvasKind==='frame')for(const member of model.notes)if(member.canvasFrame===item.id&&member.folder===item.folder)ids.add(member.id);
   for(const anchor of [item.arrowFrom,item.arrowTo])if(anchor?.id)ids.add(anchor.id);
 if(model.messages.some(m=>m.id===item.id)){for(const a of item.attachments||[])ids.add(a.fileId);if(item.threadId)ids.add(item.threadId);if(item.replyTo)ids.add(item.replyTo);for(const reply of model.messages)if(reply.threadId===item.id)ids.add(reply.id);}
 for(const b of item.blocks||[]){if(b.kind==='code')continue;for(const m of b.text.replace(/`[^`]*`/g,'').matchAll(/!?\[\[([^\]\n]+)\]\]/g)){const ref=resolveWiki(model,m[1].split('|')[0],item.folder);if(ref)ids.add(ref.item.id);}}
 for(const version of item.history||[]){for(const id of version.links||[])ids.add(id);for(const b of version.blocks||[])if(b.kind!=='code')for(const m of b.text.replace(/`[^`]*`/g,'').matchAll(/!?\[\[([^\]\n]+)\]\]/g)){const ref=resolveWiki(model,m[1].split('|')[0],version.sourceFolder||item.folder);if(ref)ids.add(ref.item.id);}}
 return [...ids];
}
function markdownBlocks(source){
 const lines=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n'),blocks=[];
 const push=(kind,text,checked=false)=>blocks.push({id:uid(),kind,text,checked});
 const special=l=>/^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s?|`{3,}|~{3,}|[-_*]{3,}\s*$)/.test(l);
 for(let i=0;i<lines.length;i++){
  const line=lines[i];if(!line.trim())continue;let m;
  if((m=line.match(/^\s*(`{3,}|~{3,})(.*)$/))){const fence=m[1],code=[];while(i+1<lines.length&&!new RegExp('^\\s*'+fence[0]+'{'+fence.length+',}\\s*$').test(lines[i+1]))code.push(lines[++i]);if(i+1<lines.length)i++;push('code',code.join('\n'));continue;}
  if((m=line.match(/^(#{1,6})\s+(.*)$/))){push('h'+m[1].length,m[2]);continue;}
  if((m=line.match(/^\s*[-*+]\s+\[([ xX])\]\s*(.*)$/))){push('check',m[2],m[1].toLowerCase()==='x');continue;}
  if((m=line.match(/^\s*[-*+]\s+(.*)$/))){push('bullet',m[1]);continue;}
  if((m=line.match(/^\s*\d+[.)]\s+(.*)$/))){push('number',m[1]);continue;}
  if((m=line.match(/^>\s?(.*)$/))){const text=[m[1]];while(/^>/.test(lines[i+1]||''))text.push(lines[++i].replace(/^>\s?/,''));push('quote',text.join('\n'));continue;}
  if(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)){push('divider','');continue;}
  if(line.includes('|')&&/^\s*\|?\s*:?-{3,}/.test(lines[i+1]||'')){const rows=[line,lines[++i]];while(lines[i+1]?.trim()&&lines[i+1].includes('|'))rows.push(lines[++i]);push('table',rows.join('\n'));continue;}
  const text=[line];while(lines[i+1]?.trim()&&!special(lines[i+1]))text.push(lines[++i]);push('paragraph',text.join('\n'));
 }
 return blocks.length?blocks:[{id:uid(),kind:'paragraph',text:'',checked:false}];
}
function documentMarkdown(doc){
 let number=0;
 return '# '+doc.title+'\n\n'+doc.blocks.map(b=>{
  if(b.kind==='number')return (++number)+'. '+b.text;number=0;
  if(/^h[1-6]$/.test(b.kind))return '#'.repeat(Number(b.kind[1]))+' '+b.text;
  if(b.kind==='check')return '- ['+(b.checked?'x':' ')+'] '+b.text;
  if(b.kind==='bullet')return '- '+b.text;
  if(b.kind==='quote')return b.text.split('\n').map(l=>'> '+l).join('\n');
  if(b.kind==='divider')return '---';
  if(b.kind==='code'){const fence='`'.repeat(Math.max(3,...[...b.text.matchAll(/`+/g)].map(m=>m[0].length+1)));return fence+'\n'+b.text+'\n'+fence;}
  return b.text;
 }).join('\n\n')+'\n';
}
function commitDocument(model,draft,expectedRevision,options={}){
 const old=model.documents.find(d=>d.id===draft.id);
 if(old)requireActive(old);
 if(old&&old.folder!==draft.folder)throw Error('Документ перемещён в другую папку. Откройте редактор заново.');
 if(expectedRevision&&!old)throw Error('Документ удалён в другой вкладке. Черновик остался в редакторе.');
 if(old&&old.revision!==expectedRevision)throw Error('Документ изменён в другой вкладке. Сравните сохранённый текст с черновиком перед повторной записью.');
 const now=Date.now(),item={...old,...structuredClone(draft),links:options.restoreLinks?draft.links||[]:old?.links||draft.links||[],revision:(old?.revision||0)+1,createdAt:old?.createdAt||now,updatedAt:now};
 if(options.replaceProps)for(const key of Object.keys(item).filter(propertyKey))if(!Object.hasOwn(draft,key))delete item[key];
 delete item.expectedRevision;
 if(old){if(JSON.stringify(documentContent(old))===JSON.stringify(documentContent(item)))return old;rotateDocumentVersion(item,old,options.actor||draft.owner,options.reason||'Редактирование',now);}
 else{item.history=[];item.versionId=uid();item.versionAt=now;item.versionBy=options.actor||draft.owner;item.versionReason=options.reason||'Создание документа';}
 if(old)for(const key of ['archivedAt','deletedAt','lifecycleRev']){delete item[key];if(old[key]!==undefined)item[key]=old[key];}
 if(old)Object.assign(old,item);else model.documents.push(item);
 return item;
}
function validLifeMetadata(item){return ['archivedAt','deletedAt'].every(k=>item[k]===undefined||Number.isFinite(item[k])&&item[k]>0&&Number.isFinite(new Date(item[k]).getTime()))&&(item.lifecycleRev===undefined||Number.isSafeInteger(item.lifecycleRev)&&item.lifecycleRev>=0);}
function isActive(item){return Boolean(item&&!item.archivedAt&&!item.deletedAt);}
function requireActive(item){if(!item)throw Error('Объект больше не существует.');if(!isActive(item))throw Error(item.deletedAt?'Объект в корзине. Восстановите его перед изменением.':'Объект в архиве. Верните его в работу перед изменением.');return item;}
const FOLDER_MAX_DEPTH=32;
function makeContainerOrderPlan(model,kind,id){
 if(!['project','folder'].includes(kind))throw Error('Неизвестный тип контейнера.');const list=kind==='project'?model.projects:model.folders,item=requireActive(list.find(x=>x.id===id));
 const group=kind==='folder'?makeFolderTargetPlan(model,item.project,item.parentId||''):null,peers=kind==='project'?list:list.filter(f=>f.project===item.project&&(f.parentId||'')===(item.parentId||''));
 return {kind,id,group,items:peers.map(p=>({id:p.id,orderRev:p.orderRev||0,lifecycleRev:p.lifecycleRev||0})),scope:model.settings?.navigationScopeId||'local'};
}
function reorderWorkspaceContainer(model,plan,beforeId=''){
 if(JSON.stringify(makeContainerOrderPlan(model,plan?.kind,plan?.id))!==JSON.stringify(plan))throw Error('Порядок или состав контейнеров изменился. Обновите список и повторите действие.');
 const old=plan.items.map(x=>x.id);if(typeof beforeId!=='string'||beforeId&&!old.includes(beforeId))throw Error('Выберите соседний контейнер того же уровня.');if(beforeId===plan.id)return false;
 const ids=old.filter(id=>id!==plan.id),index=beforeId?ids.indexOf(beforeId):ids.length;ids.splice(index,0,plan.id);if(ids.every((id,i)=>id===old[i]))return false;
 const list=plan.kind==='project'?model.projects:model.folders,peerIds=new Set(old),peers=new Map(list.filter(p=>peerIds.has(p.id)).map(p=>[p.id,p])),item=peers.get(plan.id);if((item.orderRev||0)>=Number.MAX_SAFE_INTEGER)throw Error('Достигнут предел редакций порядка.');
 let at=0;for(let i=0;i<list.length;i++)if(peers.has(list[i].id))list[i]=peers.get(ids[at++]);item.orderRev=(item.orderRev||0)+1;return true;
}
function folderTreePath(model,id,map=new Map(model.folders.map(f=>[f.id,f]))){const seen=new Set(),path=[];let f=map.get(id);if(!f)throw Error('Папка больше не существует.');while(f){if(seen.has(f.id)||path.length>=FOLDER_MAX_DEPTH)throw Error('Цикл или превышение глубины дерева папок.');seen.add(f.id);path.unshift(f);if(!f.parentId)break;const p=map.get(f.parentId);if(!p||p.project!==f.project)throw Error('Родитель папки недоступен.');f=p;}return path;}
function validFolderTree(model){try{const map=new Map(model.folders.map(f=>[f.id,f]));for(const f of model.folders){if(f.parentId!==undefined&&(typeof f.parentId!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(f.parentId)))return false;folderTreePath(model,f.id,map);}return true;}catch{return false;}}
function folderPathLabel(model,id){return folderTreePath(model,id).map(f=>f.title).join(' / ');}
function folderTreeRows(model,projectId){const children=new Map();for(const f of model.folders.filter(f=>f.project===projectId)){const parent=f.parentId||'';if(!children.has(parent))children.set(parent,[]);children.get(parent).push(f);}const rows=[];function visit(parent,depth){if(depth>=FOLDER_MAX_DEPTH)return;for(const folder of children.get(parent)||[]){rows.push({folder,depth});visit(folder.id,depth+1);}}visit('',0);return rows;}
function folderSubtree(model,id){const children=new Map();for(const f of model.folders){const p=f.parentId||'';if(!children.has(p))children.set(p,[]);children.get(p).push(f);}const root=model.folders.find(f=>f.id===id);if(!root)throw Error('Папка больше не существует.');const result=[],queue=[root],seen=new Set();for(let at=0;at<queue.length;at++){const f=queue[at];if(seen.has(f.id))throw Error('Цикл в дереве папок.');seen.add(f.id);result.push(f);queue.push(...(children.get(f.id)||[]));}return result;}
function folderPathStamp(model,id){return id?folderTreePath(model,id).map(f=>({id:f.id,parentId:f.parentId||'',project:f.project,revision:f.lifecycleRev||0})):[];}
function makeFolderTargetPlan(model,projectId,parentId=''){const p=requireActive(model.projects.find(p=>p.id===projectId)),path=parentId?folderTreePath(model,parentId):[];if(path.some(f=>f.project!==projectId))throw Error('Папка назначения находится в другом проекте.');path.forEach(requireActive);return {project:projectId,revision:p.lifecycleRev||0,parentId,path:folderPathStamp(model,parentId),scope:model.settings?.navigationScopeId||'local'};}
function validateFolderTarget(model,plan){if(JSON.stringify(makeFolderTargetPlan(model,plan.project,plan.parentId))!==JSON.stringify(plan))throw Error('Папка назначения изменилась. Выберите назначение заново.');}
function createWorkspaceFolder(model,record,target){validateFolderTarget(model,target);if(target.path.length>=FOLDER_MAX_DEPTH)throw Error('Допускается не больше 32 уровней папок.');if(model.folders.some(f=>f.id===record.id)||model.projects.some(p=>p.id===record.id)||lookup(model,record.id)||lifeLookup(model,record.id))throw Error('ID новой папки уже занят.');const next={...record,project:target.project};delete next.parentId;if(target.parentId)next.parentId=target.parentId;const candidate={...model,folders:[...model.folders,next]};if(!validModel(candidate))throw Error('Проверьте параметры новой папки.');model.folders.push(next);return next;}
function makeFolderMovePlan(model,id){const f=requireActive(model.folders.find(f=>f.id===id));makeFolderTargetPlan(model,f.project,f.parentId||'');const tree=folderSubtree(model,id).map(f=>({id:f.id,parentId:f.parentId||'',revision:f.lifecycleRev||0})).sort((a,b)=>a.id.localeCompare(b.id));return {id:f.id,project:f.project,revision:f.lifecycleRev||0,parentId:f.parentId||'',tree,scope:model.settings?.navigationScopeId||'local'};}
function moveWorkspaceFolder(model,plan,targetProject,parentId='',target){
 if((model.settings?.navigationScopeId||'local')!==plan?.scope)throw Error('Пространство заменено. Откройте перенос заново.');
 const f=requireActive(model.folders.find(f=>f.id===plan?.id));
 if(JSON.stringify(makeFolderMovePlan(model,f.id))!==JSON.stringify(plan))throw Error('Папка уже перемещена или изменился состав её подпапок. Откройте перенос заново.');
 const destination=makeFolderTargetPlan(model,targetProject,parentId);if(target)validateFolderTarget(model,target);if(target&&(target.project!==targetProject||target.parentId!==parentId))throw Error('Назначение переноса изменилось.');
 if(f.project===targetProject&&(f.parentId||'')===parentId)throw Error('Выберите другую папку или проект.');
 const branch=folderSubtree(model,f.id),ids=new Set(branch.map(f=>f.id));if(ids.has(parentId))throw Error('Нельзя перенести папку в себя или в свою подпапку.');
 const rootDepth=folderTreePath(model,f.id).length,height=Math.max(...branch.map(n=>folderTreePath(model,n.id).length-rootDepth+1));if(destination.path.length+height>FOLDER_MAX_DEPTH)throw Error('Допускается не больше 32 уровней папок.');
 for(const child of branch)requireActive(child);for(const child of branch){child.project=targetProject;child.lifecycleRev=(child.lifecycleRev||0)+1;}if(parentId)f.parentId=parentId;else delete f.parentId;return f;
}
function lifeRecords(model){return [...Object.entries(collections).flatMap(([type,key])=>model[key].map(item=>({type,item,folder:item.folder}))),...model.folders.flatMap(f=>folderGraph(f).nodes.map(item=>({type:'graphNode',item,folder:f.id})))];}
function lifeLookup(model,id){const ref=lookup(model,id);if(ref)return {...ref,folder:ref.item.folder};for(const f of model.folders){const item=folderGraph(f).nodes.find(n=>n.id===id);if(item)return {type:'graphNode',item,folder:f.id};}return null;}
function activeGraph(f){const g=folderGraph(f),nodes=g.nodes.filter(isActive),ids=new Set(nodes.map(n=>n.id));return {nodes,edges:g.edges.filter(e=>ids.has(e.from)&&ids.has(e.to))};}
function changeObjectState(model,id,action,expected,now=Date.now()){
 const ref=lifeLookup(model,id);if(!ref)throw Error('Объект больше не существует.');const item=ref.item;
 if(expected!==undefined&&(item.lifecycleRev||0)!==expected)throw Error('Состояние объекта изменилось в другой вкладке. Откройте его заново.');
 if(action==='archive'){requireActive(item);item.archivedAt=now;}
 else if(action==='unarchive'){if(item.deletedAt||!item.archivedAt)throw Error('Объект уже изменён.');delete item.archivedAt;}
 else if(action==='trash'){if(item.deletedAt)throw Error('Объект уже в корзине.');item.deletedAt=now;}
 else if(action==='restore'){if(!item.deletedAt)throw Error('Объект уже восстановлен.');delete item.deletedAt;}
 else throw Error('Неизвестное действие.');
 item.lifecycleRev=(item.lifecycleRev||0)+1;
 if(ref.type==='document'){item.revision++;item.updatedAt=now;}
 return ref;
}
function purgeObjects(model,ids){
 const removed=new Set(ids.filter(id=>lifeLookup(model,id)?.item.deletedAt));
 for(const key of Object.values(collections))model[key]=model[key].filter(t=>!removed.has(t.id));
 for(const f of model.folders)if(f.graph){f.graph.nodes=f.graph.nodes.filter(n=>!removed.has(n.id));const kept=new Set(f.graph.nodes.map(n=>n.id));f.graph.edges=f.graph.edges.filter(e=>kept.has(e.from)&&kept.has(e.to));for(const n of f.graph.nodes)n.links=n.links.filter(id=>!removed.has(id));}
 for(const key of Object.values(collections))for(const item of model[key]){item.links=item.links.filter(id=>!removed.has(id));if(key==='tasks'&&removed.has(item.cover))item.cover='';}
 return removed.size;
}
function trashRetentionDays(model){return model.settings?.trashRetentionDays??30;}
function expiredObjectIds(model,now=Date.now()){const days=trashRetentionDays(model);return days?lifeRecords(model).filter(r=>r.item.deletedAt&&now-r.item.deletedAt>=days*86400000).map(r=>r.item.id):[];}
function moveWorkspaceObject(model,id,targetFolder,stage,expected,chatSingle=false){
 const ref=lookup(model,id),target=model.folders.find(f=>f.id===targetFolder);if(!ref||!target)throw Error('Объект или папка недоступны.');
 const item=ref.item,source=model.folders.find(f=>f.id===item.folder);
 if(item.deletedAt&&!chatSingle)throw Error('Сначала восстановите объект из корзины.');
 if(expected!==undefined&&(item.lifecycleRev||0)!==expected)throw Error('Объект уже перемещён или изменил состояние. Откройте окно переноса заново.');
 if(source.id===target.id)return item;
 if(ref.type==='note')canvasAssertUnlocked(model,[id]);
 if(ref.type==='message'&&!chatSingle)return moveChatThread(model,id,targetFolder,stage,expected);
 if(ref.type==='task'&&!boardStages(target).some(s=>s.id===stage))throw Error('Выберите столбец целевого канбана.');
 const definitionsToAdd=[],remap=[];
 for(const key of Object.keys(item).filter(propertyKey)){
  const definition=definitions(source,ref.type).find(d=>d.id===key);if(!definition)throw Error('Не найдено описание пользовательского поля.');
  const existing=definitions(target,ref.type).find(d=>d.id===key);
  const compatible=existing&&existing.kind===definition.kind&&(existing.kind!=='choice'||JSON.stringify(existing.options)===JSON.stringify(definition.options));
  if(compatible)continue;
  const reusable=existing&&definitions(target,ref.type).find(d=>d.name===definition.name&&d.kind===definition.kind&&(d.kind!=='choice'||JSON.stringify(d.options)===JSON.stringify(definition.options)));
  const newKey=reusable?reusable.id:existing?'prop_'+uid():key;
  if(!reusable)definitionsToAdd.push({...structuredClone(definition),id:newKey,active:true,visible:false});if(newKey!==key)remap.push([key,newKey]);
 }
 if(definitionsToAdd.length){target.fields??={};target.fields[ref.type]??=[];target.fields[ref.type].push(...definitionsToAdd);}
 for(const doc of model.documents){const before=structuredClone(doc);let changed=false;for(const b of doc.blocks)if(b.kind!=='code')b.text=b.text.replace(/`[^`]*`|!?\[\[([^\]\n]+)\]\]/g,(token,inside)=>{if(!inside)return token;const [key,...label]=inside.split('|'),r=resolveWiki(model,key,doc.folder);if(!r||(doc.id!==id&&r.item.id!==id)||key.split('#')[0]===r.item.id)return token;changed=true;return (token.startsWith('!')?'!':'')+'[['+r.item.id+(r.anchor?'#'+r.anchor:'')+'|'+(label.join('|')||r.item.title||key)+']]';});if(changed){rotateDocumentVersion(doc,before,doc.owner,'Обновление ссылок при переносе');if(doc.id!==id){doc.revision++;doc.updatedAt=Date.now();}}}
 for(const [oldKey,newKey] of remap){item[newKey]=item[oldKey];delete item[oldKey];}
 if(ref.type==='note'&&item.canvasGroup)transferCanvasGroupMetadata(model,item,target);
 item.folder=target.id;item.lifecycleRev=(item.lifecycleRev||0)+1;
 if(ref.type==='task'){item.stage=stage;item.posRev=(item.posRev||0)+1;const index=model.tasks.indexOf(item);model.tasks.splice(index,1);const first=model.tasks.findIndex(t=>t.folder===target.id&&t.stage===stage);if(first<0)model.tasks.push(item);else model.tasks.splice(first,0,item);}
 if(ref.type==='document'){item.revision++;item.updatedAt=Date.now();}
 return item;
}

function canvasCanRotate(n){return n.canvasKind!=='frame'&&!(n.canvasKind==='arrow'&&(n.arrowFrom||n.arrowTo));}
function validCanvasRotation(n){return n.rotation===undefined||Number.isFinite(n.rotation)&&n.rotation>=-180&&n.rotation<=180&&(canvasCanRotate(n)||n.rotation===0);}
function canvasNormalizeAngle(value){return ((value+180)%360+360)%360-180;}
function canvasRotatePoint(point,center,degrees){const angle=degrees*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),x=point.x-center.x,y=point.y-center.y;return {x:center.x+x*c-y*s,y:center.y+x*s+y*c};}
function canvasUnionBounds(boxes){const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));return {x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y};}
function canvasElementBounds(model,n,sizes){
 if(n.canvasKind==='arrow'&&(n.arrowFrom||n.arrowTo))return canvasArrowGeometry(model,n,sizes);
 const size=n.canvasKind?canvasElementSize(n):sizes?.get(n.id)||canvasElementSize(n),center={x:n.x+size.width/2,y:n.y+size.height/2},points=[[0,0],[size.width,0],[0,size.height],[size.width,size.height]].map(([x,y])=>canvasRotatePoint({x:n.x+x,y:n.y+y},center,n.rotation||0));
 return canvasUnionBounds(points.map(p=>({...p,width:0,height:0})));
}
function canvasResizeGeometry(original,point,grip={x:0,y:0}){
 const rotation=original.rotation||0,center={x:original.x+original.width/2,y:original.y+original.height/2},fixed=canvasRotatePoint(original,center,rotation),delta=canvasRotatePoint({x:point.x-grip.x,y:point.y-grip.y},fixed,-rotation),width=Math.max(40,Math.min(4000,delta.x-fixed.x)),height=Math.max(40,Math.min(4000,delta.y-fixed.y)),nextCenter=canvasRotatePoint({x:fixed.x+width/2,y:fixed.y+height/2},fixed,rotation);
 return {x:nextCenter.x-width/2,y:nextCenter.y-height/2,width,height};
}
function validCanvasElement(n){
 if(['canvasLocked','canvasHidden'].some(k=>n[k]!==undefined&&typeof n[k]!=='boolean')||!validCanvasRotation(n)||!validCanvasAutoProperties(n))return false;
 if(n.canvasKind===undefined)return true;
 return ['rect','ellipse','diamond','arrow','image','frame','line','draw'].includes(n.canvasKind)&&Number.isFinite(n.width)&&n.width>=40&&n.width<=4000&&Number.isFinite(n.height)&&n.height>=40&&n.height<=4000&&/^#[a-fA-F0-9]{6}$/.test(n.stroke)&&typeof n.arrowBack==='boolean'&&typeof n.arrowDown==='boolean'&&(n.arrowAxis===undefined||['diagonal','horizontal','vertical'].includes(n.arrowAxis))&&(n.canvasKind!=='image'||typeof n.imageFile==='string'&&typeof n.imageVersion==='string')&&validCanvasStroke(n);
}
function validCanvasStroke(n){
 if(!['line','draw'].includes(n.canvasKind))return n.canvasPoints===undefined&&n.strokeWidth===undefined;
 const points=n.canvasPoints;
 return Number.isFinite(n.strokeWidth)&&n.strokeWidth>=1&&n.strokeWidth<=20&&Array.isArray(points)&&points.length>=2&&points.length<=2048&&(n.canvasKind!=='line'||points.length===2)&&points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1))&&points.some(p=>p[0]!==points[0][0]||p[1]!==points[0][1]);
}
function canvasStrokeRecord({id,folder,kind,stroke='#c3ed89',strokeWidth=3},points){
 if(!['line','draw'].includes(kind)||!Array.isArray(points)||points.length<2||points.length>2048||kind==='line'&&points.length!==2||points.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))||!/^#[a-fA-F0-9]{6}$/.test(stroke)||!Number.isFinite(strokeWidth)||strokeWidth<1||strokeWidth>20)throw Error('Проверьте точки, цвет и толщину линии.');
 const left=Math.min(...points.map(p=>p.x)),right=Math.max(...points.map(p=>p.x)),top=Math.min(...points.map(p=>p.y)),bottom=Math.max(...points.map(p=>p.y)),pad=strokeWidth/2+2;
 if(right-left<1&&bottom-top<1)return null;
 const width=Math.max(40,right-left+pad*2),height=Math.max(40,bottom-top+pad*2),x=left-(width-(right-left))/2,y=top-(height-(bottom-top))/2;
 if(!Number.isFinite(width)||!Number.isFinite(height)||!Number.isFinite(x)||!Number.isFinite(y)||width>4000||height>4000)throw Error('Линия не помещается в рамку до 4000 × 4000. Разделите рисунок на несколько штрихов.');
 const record={id,folder,title:kind==='line'?'Линия':'Рисунок',body:'',color:'mint',links:[],canvasKind:kind,x,y,width,height,stroke,strokeWidth,arrowBack:false,arrowDown:true,canvasPoints:points.map(p=>[(p.x-x)/width,(p.y-y)/height])};
 if(!validCanvasElement(record))throw Error('Некорректная геометрия линии.');return record;
}
function canvasElementSize(n){return {width:n.canvasKind||n.canvasSizing?n.width:225,height:n.canvasKind||n.canvasSizing?n.height:160};}
function validCanvasDrtmMetadata(meta){
 if(meta===undefined)return true;const object=v=>v&&typeof v==='object'&&!Array.isArray(v),id=v=>typeof v==='string'&&/^[-a-zA-Z0-9_]{1,140}$/.test(v);if(!object(meta))return false;
 if(['object','data','envelope'].some(k=>meta[k]!==undefined&&!object(meta[k])))return false;
 if(['linkExtras','assetExtras'].some(k=>meta[k]!==undefined&&(!Array.isArray(meta[k])||meta[k].some(v=>!object(v)))))return false;
 if(meta.assets!==undefined&&(!Array.isArray(meta.assets)||meta.assets.some(v=>!object(v)||!id(v.versionId)||!object(v.extras))))return false;
 if(meta.internalLinks!==undefined&&(!Array.isArray(meta.internalLinks)||meta.internalLinks.some(v=>!object(v)||!id(v.targetId)||!object(v.extras))))return false;
 if(meta.externalLinks!==undefined&&(!Array.isArray(meta.externalLinks)||meta.externalLinks.some(l=>!object(l)||!id(l.toId)||!id(l.toTeamId)||l.relation!=='references')))return false;
 return meta.missing===undefined||Array.isArray(meta.missing)&&meta.missing.every(m=>object(m)&&['canvasFrame','arrowFrom','arrowTo','imageFile'].includes(m.property)&&id(m.localId)&&id(m.toId)&&id(m.toTeamId));
}
function canvasDrtmReferenceMissing(n,property){const value=n?.[property],id=typeof value==='object'?value?.id:value;return Boolean(n?.canvasDrtm?.missing?.some(m=>m.property===property&&m.localId===id));}
function canvasFrameParent(model,n){return n?.canvasFrame&&!canvasDrtmReferenceMissing(n,'canvasFrame')&&model.notes.find(f=>f.id===n.canvasFrame&&f.folder===n.folder&&f.canvasKind==='frame');}
function canvasFramePath(model,n){const path=[],seen=new Set([n.id]);let parent=canvasFrameParent(model,n);while(parent){if(seen.has(parent.id)||path.length>=32)throw Error('Цикл или глубина фреймов больше 32.');seen.add(parent.id);path.unshift(parent.id);parent=canvasFrameParent(model,parent);}if(n.canvasKind==='frame'&&path.length>=32)throw Error('Глубина фреймов больше 32.');return path;}
function canvasFrameDescendants(model,frame,activeOnly=false){const ids=new Set([frame.id]);let size=-1;while(size!==ids.size){size=ids.size;for(const n of model.notes)if(n.folder===frame.folder&&(!activeOnly||isActive(n))&&ids.has(n.canvasFrame))ids.add(n.id);}return model.notes.filter(n=>n.folder===frame.folder&&ids.has(n.id)&&n.id!==frame.id&&(!activeOnly||isActive(n)));}
function canvasFrameRoots(model,ids){const wanted=new Set(ids);return model.notes.filter(n=>wanted.has(n.id)&&!canvasFramePath(model,n).some(id=>wanted.has(id)));}
function canvasFrameGroup(model,n,frame){return canvasGroupUnitFrom(canvasGroupMap(model,n.folder),n,frame?.canvasGroup||'');}
function canvasGroupFitsFrame(model,frame,id){const members=canvasGroupMembers(model,frame.folder,id).filter(isActive),ids=new Set(members.map(n=>n.id));return members.every(n=>{let parent=canvasFrameParent(model,n);while(parent&&parent.id!==frame.id){if(!ids.has(parent.id))return false;parent=canvasFrameParent(model,parent);}return parent?.id===frame.id;});}
function canvasGroupFrame(model,folderId,id){const members=canvasGroupMembers(model,folderId,id).filter(isActive),ids=new Set(members.map(n=>n.id)),roots=members.filter(n=>!canvasFramePath(model,n).some(id=>ids.has(id))),frames=new Set(roots.map(n=>n.canvasFrame||''));return frames.size===1?[...frames][0]:'';}
function canvasContainmentParents(model,folderId){
 const notes=model.notes.filter(n=>n.folder===folderId),map=canvasGroupMap(model,folderId),parents=new Map();
 for(const g of map.values()){const frameId=canvasGroupFrame(model,folderId,g.id),frame=notes.find(n=>n.id===frameId&&n.canvasKind==='frame'),inherited=frame&&canvasGroupPath(model,frame).includes(g.parentId);parents.set('group:'+g.id,inherited?'note:'+frame.id:g.parentId?'group:'+g.parentId:frame?'note:'+frame.id:'');}
 for(const n of notes){const frame=canvasFrameParent(model,n),inherited=frame&&canvasGroupPath(model,frame).includes(n.canvasGroup);parents.set('note:'+n.id,n.canvasGroup&&!inherited?'group:'+n.canvasGroup:frame?'note:'+frame.id:'');}
 return parents;
}
function validCanvasContainment(model){try{for(const n of model.notes)canvasFramePath(model,n);for(const folder of model.folders){const parents=canvasContainmentParents(model,folder.id);for(const key of parents.keys()){let current=key;const seen=new Set();while(current&&parents.has(current)){if(seen.has(current)||seen.size>64)return false;seen.add(current);current=parents.get(current);}}}return true;}catch{return false;}}
function canvasSetFrameGroup(model,id,groupId){
 const frame=model.notes.find(n=>n.id===id),old=frame.canvasGroup||'';if(old===(groupId||''))return;const members=[frame,...canvasFrameDescendants(model,frame)],ids=new Set(members.map(n=>n.id)),map=canvasGroupMap(model,frame.folder);let changed=false;
 for(const g of map.values())if((g.parentId||'')===old&&members.some(n=>canvasGroupPathFrom(map,n.canvasGroup).includes(g.id))){if(!canvasGroupMembers(model,frame.folder,g.id).every(n=>ids.has(n.id)))throw Error('Группа пересекает границу фрейма. Перенесите её целиком.');const next={...g};if(groupId)next.parentId=groupId;else delete next.parentId;map.set(g.id,next);changed=true;}
 for(const n of members)if((n.canvasGroup||'')===old){if(groupId)n.canvasGroup=groupId;else delete n.canvasGroup;}
 if(changed)model.folders.find(f=>f.id===frame.folder).canvasGroups=[...map.values()];
}
function validCanvasRelations(n,model){if(n.canvasSizing){const parent=canvasAutoParent(model,n);if(n.canvasKind==='frame'&&['width','height'].some(a=>canvasAutoMode(n,a)==='fill')&&!n.canvasFrame)return false;if(parent?.canvasLayout.wrap&&parent.canvasLayout.axis==='y'&&canvasAutoMode(n,'width')==='fill'&&canvasAutoMode(n,'height')==='hug')return false;if(parent&&['width','height'].some(a=>canvasAutoMode(n,a)!=='fixed'&&((n.rotation||0)!==0||canvasFrameGroup(model,n,parent)||canvasAutoMode(n,a)==='fill'&&canvasAutoMode(parent,a)==='hug')))return false;}const id=v=>typeof v==='string'&&/^[-a-zA-Z0-9_]{1,140}$/.test(v);if(n.canvasGroup!==undefined&&!id(n.canvasGroup))return false;if(n.canvasFrame!==undefined){if(!id(n.canvasFrame)||n.canvasFrame===n.id)return false;const target=lookup(model,n.canvasFrame);if(target&&(target.type!=='note'||target.item.canvasKind!=='frame'))return false;}return ['arrowFrom','arrowTo'].every(key=>n[key]===undefined||n[key]===null||n.canvasKind==='arrow'&&n[key]&&id(n[key].id)&&n[key].id!==n.id&&['left','right','top','bottom'].includes(n[key].side));}
function canvasArrowGeometry(model,n,sizes){
 const w=n.width,h=n.height;let a={x:n.x+(n.arrowAxis==='vertical'?w/2:n.arrowBack?w-12:12),y:n.y+(n.arrowAxis==='horizontal'?h/2:n.arrowDown?12:h-12)},b={x:n.x+(n.arrowAxis==='vertical'?w/2:n.arrowBack?12:w-12),y:n.y+(n.arrowAxis==='horizontal'?h/2:n.arrowDown?h-12:12)};let missing=false;
 const resolve=(anchor,fallback,property)=>{if(!anchor)return fallback;if(canvasDrtmReferenceMissing(n,property)){missing=true;return fallback;}const target=model.notes.find(t=>t.id===anchor.id&&t.folder===n.folder&&isActive(t)&&t.canvasKind!=='arrow');if(!target){missing=true;return fallback;}const size=target.canvasKind?canvasElementSize(target):sizes?.get(target.id)||canvasElementSize(target),side=anchor.side;return canvasRotatePoint({x:target.x+(side==='left'?0:side==='right'?size.width:size.width/2),y:target.y+(side==='top'?0:side==='bottom'?size.height:size.height/2)},{x:target.x+size.width/2,y:target.y+size.height/2},target.rotation||0);};a=resolve(n.arrowFrom,a,'arrowFrom');b=resolve(n.arrowTo,b,'arrowTo');
 const x=Math.min(a.x,b.x)-20,y=Math.min(a.y,b.y)-20;return {x,y,width:Math.max(40,Math.abs(a.x-b.x)+40),height:Math.max(40,Math.abs(a.y-b.y)+40),a:{x:a.x-x,y:a.y-y},b:{x:b.x-x,y:b.y-y},missing};
}
function canvasMovePlan(model,folderId,ids,scope=''){
 const wanted=new Set(ids),active=model.notes.filter(n=>n.folder===folderId&&isActive(n)),map=canvasGroupMap(model,folderId),groups=new Set(),frames=new Set();let size=-1;
 while(size!==wanted.size){size=wanted.size;for(const n of active)if(wanted.has(n.id)){const group=canvasGroupUnitFrom(map,n,scope);if(group)groups.add(group);if(n.canvasKind==='frame')frames.add(n.id);}for(const n of active)if(groups.has(canvasGroupUnitFrom(map,n,scope))||frames.has(n.canvasFrame))wanted.add(n.id);}
 const groupStamps=canvasMembershipStamps(active,'canvasGroup'),frameStamps=canvasMembershipStamps(active,'canvasFrame'),unitStates=new Map();for(const id of groups)unitStates.set(id,{tree:canvasGroupStamp(model,folderId,id),members:boardStamp(canvasGroupMembers(model,folderId,id).filter(isActive).map(t=>t.id).sort())});
 return active.filter(n=>wanted.has(n.id)).map(n=>{const unitGroup=canvasGroupUnitFrom(map,n,scope);return {id:n.id,x:n.x,y:n.y,expected:boardStamp(n),group:n.canvasGroup||'',groupStamp:n.canvasGroup?groupStamps.get(n.canvasGroup):'',unitGroup,groupTreeStamp:unitGroup?unitStates.get(unitGroup).tree:'',unitMembers:unitGroup?unitStates.get(unitGroup).members:'',frameStamp:n.canvasKind==='frame'?frameStamps.get(n.id)||'[]':undefined,folderId};});
}
function canvasMembershipStamp(notes,key,id){return boardStamp(notes.filter(n=>isActive(n)&&n[key]===id).map(n=>n.id).sort());}
function canvasMembershipStamps(notes,key){const groups=new Map();for(const n of notes)if(isActive(n)&&n[key]){if(!groups.has(n[key]))groups.set(n[key],[]);groups.get(n[key]).push(n.id);}return new Map([...groups].map(([id,members])=>[id,boardStamp(members.sort())]));}
function validateCanvasPlan(model,plan){
 if(!plan.length)throw Error('Выберите элементы доски.');
 const notes=new Map(model.notes.map(n=>[n.id,n])),folders=new Map(),unitStates=new Map();for(const p of plan){const n=requireActive(notes.get(p.id));const unitKey=p.folderId+'/'+p.unitGroup;if(p.unitGroup&&!unitStates.has(unitKey))unitStates.set(unitKey,{tree:canvasGroupStamp(model,p.folderId,p.unitGroup),members:boardStamp(canvasGroupMembers(model,p.folderId,p.unitGroup).filter(isActive).map(t=>t.id).sort())});if(p.unitGroup&&(unitStates.get(unitKey).tree!==p.groupTreeStamp||unitStates.get(unitKey).members!==p.unitMembers))throw Error('Вложенность или состав группы изменились. Повторите действие.');if(n.folder!==p.folderId||boardStamp(n)!==p.expected)throw Error('Элемент или группа изменились. Повторите действие.');if(!folders.has(p.folderId)){const active=model.notes.filter(n=>n.folder===p.folderId);folders.set(p.folderId,{groups:canvasMembershipStamps(active,'canvasGroup'),frames:canvasMembershipStamps(active,'canvasFrame')});}const stamps=folders.get(p.folderId);if(p.group&&(stamps.groups.get(p.group)||'[]')!==p.groupStamp)throw Error('Состав группы изменился. Повторите действие.');if(p.frameStamp!==undefined&&(stamps.frames.get(p.id)||'[]')!==p.frameStamp)throw Error('Состав фрейма изменился. Повторите действие.');}
}
function moveCanvasBatch(model,plan,dx,dy){if(!Number.isFinite(dx)||!Number.isFinite(dy)||plan.some(p=>!Number.isFinite(p.x+dx)||!Number.isFinite(p.y+dy)))throw Error('Некорректное перемещение.');validateCanvasPlan(model,plan);if(dx||dy)canvasAssertUnlocked(model,plan.map(p=>p.id));if(dx||dy)canvasAssertFreeTransform(model,plan);for(const p of plan)Object.assign(model.notes.find(n=>n.id===p.id),{x:p.x+dx,y:p.y+dy});}

function canvasChange(before,after,folderId,beforeGroups,afterGroups){
 const a=before.filter(n=>n.folder===folderId),b=after.filter(n=>n.folder===folderId),ids=new Set([...a,...b].map(n=>n.id)),changes=[];
 for(const id of ids){const old=a.find(n=>n.id===id)||null,next=b.find(n=>n.id===id)||null;if(boardStamp(old)!==boardStamp(next))changes.push({id,before:structuredClone(old),after:structuredClone(next)});}
 const groupIds=new Set([...(beforeGroups||[]),...(afterGroups||[])].map(g=>g.id)),groupEdits=[];for(const id of groupIds){const old=beforeGroups?.find(g=>g.id===id)||null,next=afterGroups?.find(g=>g.id===id)||null;if(boardStamp(old)!==boardStamp(next))groupEdits.push({id,before:structuredClone(old),after:structuredClone(next)});}
 const oldOrder=a.map(n=>n.id),newOrder=b.map(n=>n.id),ordered=boardStamp(oldOrder)!==boardStamp(newOrder),records=changes.flatMap(c=>[c.before,c.after]).filter(Boolean),affected=new Set([...records.map(n=>n.canvasGroup),...groupEdits.map(g=>g.id)].filter(Boolean)),frameIds=new Set(records.flatMap(n=>[n.canvasFrame,n.canvasKind==='frame'?n.id:null]).filter(Boolean));
 const groupState=(notes,defs)=>{const context={notes,folders:[{id:folderId,canvasGroups:defs||[]}]};return Object.fromEntries([...affected].map(id=>[id,canvasGroupMembers(context,folderId,id).filter(isActive).map(n=>n.id).sort()]));},state=(list,key,ids)=>Object.fromEntries([...ids].map(id=>[id,list.filter(n=>isActive(n)&&n[key]===id).map(n=>n.id).sort()]));
 return changes.length||ordered||groupEdits.length?{folderId,changes,oldOrder,newOrder,ordered,groups:{before:groupState(a,beforeGroups),after:groupState(b,afterGroups)},frames:{before:state(a,'canvasFrame',frameIds),after:state(b,'canvasFrame',frameIds)},...(groupEdits.length?{groupDefinitions:{changes:groupEdits,beforePresent:beforeGroups!==undefined,afterPresent:afterGroups!==undefined}}:{})}:null;
}
function applyCanvasChange(model,change,undo){
 const expected=undo?'after':'before',desired=undo?'before':'after',order=undo?change.oldOrder:change.newOrder,expectedOrder=undo?change.newOrder:change.oldOrder;
 for(const [section,key,label] of [['groups','canvasGroup','группы'],['frames','canvasFrame','фрейма']])for(const [id,ids] of Object.entries(change[section]?.[expected]||{}))if((key==='canvasGroup'?boardStamp(canvasGroupMembers(model,change.folderId,id).filter(isActive).map(n=>n.id).sort()):canvasMembershipStamp(model.notes.filter(n=>n.folder===change.folderId),key,id))!==boardStamp(ids))throw Error('Состав '+label+' изменён. Отмена недоступна.');
 if(!model.folders.some(f=>f.id===change.folderId))throw Error('Папка отсутствует.');
 if(change.ordered&&boardStamp(model.notes.filter(n=>n.folder===change.folderId).map(n=>n.id))!==boardStamp(expectedOrder))throw Error('Порядок доски изменён. Отмена недоступна.');
 for(const c of change.changes){const current=model.notes.find(n=>n.id===c.id)||null;if(boardStamp(current)!==boardStamp(c[expected])||!current&&c[desired]&&lookup(model,c.id))throw Error('Объект изменён после действия. Отмена не перезаписывает новые правки.');}
 const next=structuredClone(model);
 if(change.groupDefinitions){const target=next.folders.find(f=>f.id===change.folderId),defs=[...(target.canvasGroups||[])];for(const c of change.groupDefinitions.changes){const at=defs.findIndex(g=>g.id===c.id),old=at<0?null:defs[at];if(boardStamp(old)!==boardStamp(c[expected]))throw Error('Настройки группы изменены. Отмена недоступна.');if(at>=0)defs.splice(at,1);if(c[desired])defs.push(structuredClone(c[desired]));}if(defs.length||change.groupDefinitions[desired+'Present'])target.canvasGroups=defs;else delete target.canvasGroups;}
 for(const c of change.changes){const at=next.notes.findIndex(n=>n.id===c.id);if(at>=0){if(c[desired])next.notes[at]=structuredClone(c[desired]);else next.notes.splice(at,1);}else if(c[desired])next.notes.push(structuredClone(c[desired]));}
 const rank=new Map(order.map((id,i)=>[id,i]));if(change.ordered)next.notes=[...next.notes.filter(n=>n.folder!==change.folderId),...next.notes.filter(n=>n.folder===change.folderId).sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity))];
 canvasAssertLockedGeometry(model,next);if(!validModel(next))throw Error('Действие несовместимо с текущими данными.');Object.assign(model,next);
}
function commitCanvasElement(model,record,expected,framePlan){
 const old=model.notes.find(n=>n.id===record.id);
 if(expected!==undefined){requireActive(old);if(boardStamp(old)!==expected)throw Error('Элемент изменён или перемещён. Откройте редактор заново.');}else if(old)throw Error('Элемент уже существует.');
 const next=structuredClone(model);
 if(old?.canvasKind==='frame'&&(old.x!==record.x||old.y!==record.y)){if(!framePlan||!framePlan.some(p=>p.id===old.id))throw Error('Обновите состав фрейма перед перемещением.');moveCanvasBatch(next,framePlan,record.x-old.x,record.y-old.y);}
 const index=next.notes.findIndex(n=>n.id===record.id);if(index<0)next.notes.push(structuredClone(record));else next.notes[index]=structuredClone(record);
 reflowCanvasLayouts(next);
 canvasAssertLockedGeometry(model,next);if(!validModel(next))throw Error('Проверьте размеры и свойства элемента.');Object.assign(model,next);return record;
}
function canvasFrameBounds(model,ids,sizes){
 const notes=model.notes.filter(n=>ids.includes(n.id));if(!notes.length)throw Error('Выберите элементы для фрейма.');
 const boxes=notes.map(n=>canvasElementBounds(model,n,sizes));
 const x=Math.floor(Math.min(...boxes.map(n=>n.x))-32),y=Math.floor(Math.min(...boxes.map(n=>n.y))-64),width=Math.max(240,Math.ceil(Math.max(...boxes.map(n=>n.x+n.width))+32-x)),height=Math.max(160,Math.ceil(Math.max(...boxes.map(n=>n.y+n.height))+32-y));
 if(width>4000||height>4000)throw Error('Выбор не помещается во фрейм до 4000 × 4000. Сблизьте элементы.');return {x,y,width,height};
}
function setCanvasFrameMembers(model,plan,frameId,expected){
 validateCanvasPlan(model,plan);const roots=canvasFrameRoots(model,plan.map(p=>p.id)),target=frameId?requireActive(model.notes.find(n=>n.id===frameId)):null;
 if(target&&(target.canvasKind!=='frame'||target.folder!==plan[0].folderId||boardStamp(target)!==expected))throw Error('Фрейм изменён или недоступен. Откройте выбор заново.');
 canvasAssertUnlocked(model,[...plan.map(p=>p.id),...(frameId?[frameId]:[])]);const next=structuredClone(model);
 for(const root of roots){const n=next.notes.find(n=>n.id===root.id);if(frameId)n.canvasFrame=frameId;else delete n.canvasFrame;if(n.canvasKind==='frame'&&!canvasAutoParent(next,n)&&n.canvasSizing)for(const axis of ['width','height'])if(n.canvasSizing[axis]==='fill')n.canvasSizing[axis]='fixed';}
 reflowCanvasLayouts(next);canvasAssertLockedGeometry(model,next);if(!validModel(next))throw Error('Не удалось изменить состав фрейма. Проверьте вложенность и размеры.');Object.assign(model,next);
}
function createCanvasFrame(model,record,plan){
 validateCanvasPlan(model,plan);if(record.canvasKind!=='frame')throw Error('Выберите тип «Фрейм».');if(model.notes.some(n=>n.id===record.id))throw Error('Фрейм уже существует.');canvasAssertUnlocked(model,plan.map(p=>p.id));
 const next=structuredClone(model),roots=canvasFrameRoots(next,plan.map(p=>p.id)),parents=new Set(roots.map(n=>n.canvasFrame||'')),frame=structuredClone(record);if(parents.size===1&&[...parents][0])frame.canvasFrame=[...parents][0];else delete frame.canvasFrame;next.notes.push(frame);
 for(const root of roots)next.notes.find(n=>n.id===root.id).canvasFrame=frame.id;
 reflowCanvasLayouts(next);canvasAssertLockedGeometry(model,next);if(!validModel(next))throw Error('Проверьте размеры и вложенность нового фрейма.');Object.assign(model,next);return frame;
}

function canvasTransformContext(model,folderId){return boardStamp({fields:model.folders.find(f=>f.id===folderId)?.fields?.note||[],people:model.people});}
function makeCanvasTransformPlan(model,folderId,ids,sizes,scope=''){
 const members=canvasMovePlan(model,folderId,ids,scope);validateCanvasPlan(model,members);const notes=new Map(model.notes.map(n=>[n.id,n])),parents=new Map(members.map(p=>[p.id,p.id]));if(ids.some(id=>!parents.has(id)))throw Error('Часть выбранных элементов недоступна.');
 const geometry=members.map(p=>{const n=notes.get(p.id),size=n.canvasKind?canvasElementSize(n):sizes?.get(n.id)||canvasElementSize(n);if(!Number.isFinite(size.width)||!Number.isFinite(size.height)||size.width<=0||size.height<=0)throw Error('Не удалось определить размеры элемента.');return {id:n.id,x:n.x,y:n.y,...size,rotation:n.rotation||0,rotatable:canvasCanRotate(n)};});
 const root=id=>{let key=id;while(parents.get(key)!==key)key=parents.get(key);while(parents.get(id)!==id){const next=parents.get(id);parents.set(id,key);id=next;}return key;},join=(a,b)=>parents.set(root(a),root(b)),groups=new Map();
 for(const p of members){const n=notes.get(p.id);if(p.unitGroup){if(groups.has(p.unitGroup))join(n.id,groups.get(p.unitGroup));else groups.set(p.unitGroup,n.id);}if(n.canvasFrame&&parents.has(n.canvasFrame))join(n.id,n.canvasFrame);}
 const components=new Map();for(const p of members){const key=root(p.id);if(!components.has(key))components.set(key,[]);components.get(key).push(p.id);}
 const units=[...components.values()].map(ids=>({ids,bounds:canvasUnionBounds(ids.map(id=>canvasElementBounds(model,notes.get(id),sizes)))}));
 return {folderId,members,geometry,units,bounds:canvasUnionBounds(units.map(u=>u.bounds)),context:canvasTransformContext(model,folderId)};
}
function validateCanvasTransformPlan(model,plan){validateCanvasPlan(model,plan.members);if(canvasTransformContext(model,plan.folderId)!==plan.context)throw Error('Поля или участники изменились. Откройте действие заново.');}
function canvasRotationPatches(plan,degrees){
 if(!Number.isFinite(degrees)||Math.abs(degrees)>360)throw Error('Укажите угол от −360 до 360°.');
 if(plan.geometry.some(n=>!n.rotatable))throw Error('Фреймы и привязанные стрелки не поворачиваются. Выберите другие элементы или отвяжите стрелки.');
 const angle=canvasNormalizeAngle(degrees),center={x:plan.bounds.x+plan.bounds.width/2,y:plan.bounds.y+plan.bounds.height/2};if(!angle)return [];
 return plan.geometry.map(n=>{const next=canvasRotatePoint({x:n.x+n.width/2,y:n.y+n.height/2},center,angle);return {id:n.id,x:next.x-n.width/2,y:next.y-n.height/2,rotation:canvasNormalizeAngle(n.rotation+angle)};});
}
function commitCanvasTransformPatches(model,patches){
 const next=structuredClone(model);for(const patch of patches){const n=next.notes.find(n=>n.id===patch.id);Object.assign(n,patch);if(patch.rotation===0)delete n.rotation;}
 reflowCanvasLayouts(next);
 canvasAssertLockedGeometry(model,next);if(!validModel(next))throw Error('Преобразование несовместимо с текущими данными.');Object.assign(model,next);
}
function rotateCanvasBatch(model,plan,degrees){validateCanvasTransformPlan(model,plan);commitCanvasTransformPatches(model,canvasRotationPatches(plan,degrees));}
function canvasAlignmentReferenceStamp(model,ids){
 const notes=new Map(model.notes.map(n=>[n.id,n])),records=new Map(),groups=new Map(),maps=new Map();
 for(const id of ids){const n=notes.get(id);if(!n)continue;for(const key of [...canvasFramePath(model,n),n.id]){const record=notes.get(key);if(!record||records.has(key))continue;records.set(key,record);if(!maps.has(record.folder))maps.set(record.folder,canvasGroupMap(model,record.folder));const map=maps.get(record.folder);for(const gid of canvasGroupPathFrom(map,record.canvasGroup))groups.set(record.folder+'/'+gid,map.get(gid));}}
 return boardStamp({records:[...records].sort(([a],[b])=>a.localeCompare(b)),groups:[...groups].sort(([a],[b])=>a.localeCompare(b))});
}
function canvasWithAlignmentReference(model,plan,reference={mode:'selection'}){
 if(!reference||!['selection','key','frame'].includes(reference.mode))throw Error('Выберите опору выравнивания.');
 const result={...plan};delete result.alignmentReference;if(reference.mode==='selection')return result;
 if(reference.mode==='key'){
  const index=plan.units.findIndex(u=>u.ids.includes(reference.id));if(index<0||plan.units.length<2)throw Error('Выберите опорный объект и ещё одну независимую единицу.');
  if(canvasEffectiveFlag(model,model.notes.find(n=>n.id===reference.id),'hidden'))throw Error('Опорный объект скрыт. Выберите его заново.');
  result.alignmentReference={mode:'key',id:reference.id,index,bounds:{...plan.units[index].bounds},expected:canvasAlignmentReferenceStamp(model,plan.units[index].ids)};
 }else{
  const frame=model.notes.find(n=>n.id===reference.id&&n.folder===plan.folderId&&n.canvasKind==='frame'&&isActive(n));
  if(!frame||canvasEffectiveFlag(model,frame,'hidden'))throw Error('Опорный фрейм недоступен. Выберите его заново.');
  if(plan.members.some(p=>p.id===frame.id))throw Error('Опорный фрейм не должен входить в перемещаемое выделение. Выберите только его содержимое или другие объекты.');
  const p=frame.canvasLayout?.padding||canvasAutoPadding(0),bounds={x:frame.x+p.left,y:frame.y+32+p.top,width:frame.width-p.left-p.right,height:frame.height-32-p.top-p.bottom};
  if(bounds.width<=0||bounds.height<=0)throw Error('В опорном фрейме нет свободной внутренней области.');
  result.alignmentReference={mode:'frame',id:frame.id,bounds,expected:canvasAlignmentReferenceStamp(model,[frame.id])};
 }
 return result;
}
function validateCanvasAlignmentReference(model,plan){
 const ref=plan.alignmentReference;if(!ref)return;
 if(ref.mode==='frame'){
  const frame=model.notes.find(n=>n.id===ref.id&&n.folder===plan.folderId&&n.canvasKind==='frame'&&isActive(n));
  if(!frame||canvasEffectiveFlag(model,frame,'hidden')||canvasAlignmentReferenceStamp(model,[frame.id])!==ref.expected)throw Error('Опорный фрейм изменился. Обновите предпросмотр выравнивания.');
 }else if(ref.mode!=='key'||!plan.units[ref.index]?.ids.includes(ref.id)||canvasAlignmentReferenceStamp(model,plan.units[ref.index].ids)!==ref.expected)throw Error('Опорный объект или его предок изменился. Обновите выравнивание.');
}
function canvasArrangementPatches(model,plan,operation){
 const ref=plan.alignmentReference,key=ref?.mode==='key'?plan.units[ref.index]:null,moving=plan.members.filter(p=>!key?.ids.includes(p.id));
 canvasAssertUnlocked(model,moving.map(p=>p.id));
 canvasAssertFreeTransform(model,moving);
 validateCanvasTransformPlan(model,plan);validateCanvasAlignmentReference(model,plan);const names=['left','center','right','top','middle','bottom','distribute-x','distribute-y'];if(!names.includes(operation))throw Error('Выберите выравнивание.');const distribute=operation.startsWith('distribute-'),minimum=ref?.mode==='frame'?(distribute?2:1):(distribute?3:2);if(plan.units.length<minimum)throw Error(distribute?'Для распределения нужны три единицы, либо две внутри опорного фрейма.':'Выберите две независимые единицы или одну с опорным фреймом.');
 for(const unit of plan.units)for(const id of unit.ids){const n=model.notes.find(n=>n.id===id);if(n.canvasKind==='arrow'&&[n.arrowFrom,n.arrowTo].some(a=>a&&!unit.ids.includes(a.id)))throw Error('Выберите стрелку вместе с её целями в одной группе или отвяжите концы перед выравниванием.');}
 const horizontal=['left','center','right','distribute-x'].includes(operation),axis=horizontal?'x':'y',size=horizontal?'width':'height',shifts=new Map();
 if(distribute){
  const units=plan.units.map((unit,index)=>({...unit,index})).sort((a,b)=>a.bounds[axis]-b.bounds[axis]||a.index-b.index),first=units[0].bounds,last=units.at(-1).bounds,total=units.reduce((sum,u)=>sum+u.bounds[size],0),frame=ref?.mode==='frame'?ref.bounds:null,span=frame?frame[size]:last[axis]+last[size]-first[axis];
  if(frame&&total>span+.00001)throw Error('Выбранные единицы не помещаются в опорном фрейме. Размеры элементов не меняются.');
  const gap=Math.max(0,(span-total)/(units.length-1));let cursor=frame?frame[axis]:first[axis];
  if(key){const anchor=units.findIndex(u=>u.index===ref.index);cursor=key.bounds[axis]-units.slice(0,anchor).reduce((sum,u)=>sum+u.bounds[size]+gap,0);}
  for(const unit of units){const delta=unit.index===ref?.index&&key?0:cursor-unit.bounds[axis];for(const id of unit.ids)shifts.set(id,delta);cursor+=unit.bounds[size]+gap;}
 }
 else{const factor=['center','middle'].includes(operation)?0.5:['right','bottom'].includes(operation)?1:0,bounds=ref?.bounds||plan.bounds,target=bounds[axis]+bounds[size]*factor;for(const unit of plan.units)for(const id of unit.ids)shifts.set(id,unit===key?0:target-unit.bounds[axis]-unit.bounds[size]*factor);}
 const patches=plan.geometry.map(n=>({id:n.id,x:n.x+(horizontal?shifts.get(n.id):0),y:n.y+(horizontal?0:shifts.get(n.id))}));return patches;
}
function arrangeCanvasBatch(model,plan,operation){commitCanvasTransformPatches(model,canvasArrangementPatches(model,plan,operation));}
function validateCanvasLayoutUnits(model,plan){for(const unit of plan.units)for(const id of unit.ids){const n=model.notes.find(n=>n.id===id);if(n.canvasKind==='arrow'&&[n.arrowFrom,n.arrowTo].some(a=>a&&!unit.ids.includes(a.id)))throw Error('Объедините привязанную стрелку с её целями или отвяжите концы перед компоновкой.');}}
function canvasPackPatches(plan,axis,gap){
 if(!['x','y'].includes(axis)||!Number.isFinite(gap)||gap<0||gap>4000)throw Error('Укажите зазор от 0 до 4000.');if(plan.units.length<2)throw Error('Для ряда или колонки нужны две независимые единицы.');
 const cross=axis==='x'?'y':'x',size=axis==='x'?'width':'height',ordered=plan.units.map((unit,index)=>({...unit,index})).sort((a,b)=>a.bounds[axis]-b.bounds[axis]||a.index-b.index),shifts=new Map();let cursor=ordered[0].bounds[axis];
 for(const unit of ordered){for(const id of unit.ids)shifts.set(id,{[axis]:cursor-unit.bounds[axis],[cross]:plan.bounds[cross]-unit.bounds[cross]});cursor+=unit.bounds[size]+gap;}
 return plan.geometry.map(n=>({id:n.id,x:n.x+shifts.get(n.id).x,y:n.y+shifts.get(n.id).y}));
}
function packCanvasBatch(model,plan,axis,gap){validateCanvasTransformPlan(model,plan);canvasAssertFreeTransform(model,plan.members);validateCanvasLayoutUnits(model,plan);commitCanvasTransformPatches(model,canvasPackPatches(plan,axis,gap));}
function makeCanvasFrameFitPlan(model,frameId,sizes){
 const frame=requireActive(model.notes.find(n=>n.id===frameId));if(frame.canvasKind!=='frame')throw Error('Выберите фрейм.');const children=model.notes.filter(n=>n.folder===frame.folder&&n.canvasFrame===frame.id&&isActive(n));if(!children.length)throw Error('В активном фрейме нет содержимого.');
 return {frameId,transform:makeCanvasTransformPlan(model,frame.folder,[frame.id],sizes),bounds:canvasUnionBounds(children.map(n=>canvasElementBounds(model,n,sizes)))};
}
function canvasFrameFitPatch(plan,padding){
 if(!Number.isFinite(padding)||padding<0||padding>4000)throw Error('Укажите отступ от 0 до 4000.');const b=plan.bounds,width=Math.max(40,b.width+padding*2),height=Math.max(40,b.height+padding*2+32);if(width>4000||height>4000)throw Error('Содержимое с отступами не помещается во фрейм до 4000 × 4000.');return {id:plan.frameId,x:b.x-padding,y:b.y-padding-32,width,height};
}
function fitCanvasFrame(model,plan,padding){validateCanvasTransformPlan(model,plan.transform);if(model.notes.find(n=>n.id===plan.frameId)?.canvasLayout)throw Error('Размером управляет автокомпоновка. Выберите Hug в настройках фрейма.');commitCanvasTransformPatches(model,[canvasFrameFitPatch(plan,padding)]);}
// Persistent, flat frame layout. Layer order and layout order are independent.
function canvasAutoPadding(value=16){return typeof value==='number'?{top:value,right:value,bottom:value,left:value}:structuredClone(value);}
function canvasValidBox(p){return p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===4&&['top','right','bottom','left'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=4000);}
function canvasAutoGap(layout,axis){return layout[axis==='x'?'gapX':'gapY']??layout.gap;}
function canvasAutoResolvedGap(minimum,available,used,count){return count>1?Math.max(minimum,(available-used)/(count-1)):minimum;}
function canvasAutoActualGaps(model,frame,measure){const trace=canvasSpacingGeometry(model,frame.id,measure),result={x:canvasAutoGap(frame.canvasLayout,'x'),y:canvasAutoGap(frame.canvasLayout,'y')};for(const axis of ['x','y']){const gap=trace.gaps.find(g=>g.axis===axis);if(gap)result[axis]=gap[axis==='x'?'width':'height'];}return result;}
function canvasAutoUnitMargin(model,unit){const n=unit.notes[0],root=unit.groupId??canvasGroupUnit(model,n);return root?canvasGroupMap(model,n.folder).get(root)?.margin||canvasAutoPadding(0):n.canvasMargin||canvasAutoPadding(0);}
function canvasAutoMode(n,axis){return n.canvasSizing?.[axis]||'fixed';}
function validCanvasAutoProperties(n){
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v),padding=p=>object(p)&&Object.keys(p).length===4&&['top','right','bottom','left'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=4000);
 if(n.canvasPadding!==undefined&&(!padding(n.canvasPadding)||['frame','arrow','image','line','draw'].includes(n.canvasKind)))return false;
 if(n.canvasMargin!==undefined&&!canvasValidBox(n.canvasMargin))return false;
 if(n.canvasSizing!==undefined){const s=n.canvasSizing;if(!object(s)||Object.keys(s).some(k=>!['width','height','minWidth','maxWidth','minHeight','maxHeight'].includes(k)))return false;
  for(const [axis,min,max] of [['width','minWidth','maxWidth'],['height','minHeight','maxHeight']]){if(!['fixed','hug','fill'].includes(s[axis]))return false;for(const k of [min,max])if(s[k]!==undefined&&(!Number.isFinite(s[k])||s[k]<40||s[k]>4000))return false;if((s[min]??40)>(s[max]??4000))return false;if(s[axis]==='hug'&&['arrow','image','line','draw'].includes(n.canvasKind))return false;}
  if(!Number.isFinite(n.width)||n.width<40||n.width>4000||!Number.isFinite(n.height)||n.height<40||n.height>4000)return false;
  if(n.canvasKind==='frame'&&['width','height'].some(a=>s[a]==='hug'&&!n.canvasLayout))return false;
  if(n.canvasKind==='arrow'&&(n.arrowFrom||n.arrowTo)&&['width','height'].some(a=>s[a]!=='fixed'))return false;
 }
 if(n.canvasLayout!==undefined){const l=n.canvasLayout;if(n.canvasKind!=='frame'||!object(l)||Object.keys(l).some(k=>!['axis','gap','gapX','gapY','gapMode','wrap','columns','padding','align','order'].includes(k))||!['x','y','grid'].includes(l.axis)||!Number.isFinite(l.gap)||l.gap<0||l.gap>4000||!padding(l.padding)||!['start','center','end'].includes(l.align)||!Array.isArray(l.order)||l.order.length>20000||new Set(l.order).size!==l.order.length||l.order.some(id=>typeof id!=='string'||!/^[-a-zA-Z0-9_]{1,140}$/.test(id)))return false;
  if(l.gapMode!==undefined&&!['fixed','auto'].includes(l.gapMode))return false;
  if(['gapX','gapY'].some(k=>l[k]!==undefined&&(!Number.isFinite(l[k])||l[k]<0||l[k]>4000))||l.wrap!==undefined&&typeof l.wrap!=='boolean'||l.columns!==undefined&&(!Number.isSafeInteger(l.columns)||l.columns<1||l.columns>100)||l.wrap&&(l.axis==='grid'||canvasAutoMode(n,l.axis==='x'?'width':'height')==='hug'))return false;
 }
 return true;
}
function canvasAutoLimit(n,axis,value){const capital=axis==='width'?'Width':'Height';return Math.round(Math.max(n.canvasSizing?.['min'+capital]??40,Math.min(n.canvasSizing?.['max'+capital]??4000,value))*100000)/100000;}
function canvasAutoText(n,width,measure=(text,part)=>Array.from(text).length*(part==='title'?8.5:7)){
 const p=n.canvasPadding||canvasAutoPadding(16),parts=n.canvasKind?[[n.title,'shape',20]]:[[n.title,'title',22],[n.body,'body',20]],inner=width===undefined?Infinity:Math.max(1,width-p.left-p.right);
 let natural=0,height=0;
 for(const [text,part,lineHeight] of parts){if(part==='body'&&!text)continue;let lines=0;for(const paragraph of String(text).split('\n')){natural=Math.max(natural,measure(paragraph,part));let line='';for(const word of paragraph.split(/(\s+)/)){if(line&&measure(line+word,part)>inner){lines++;line='';}for(const char of word){if(line&&measure(line+char,part)>inner){lines++;line='';}line+=char;}}lines++;}height+=lines*lineHeight;}
 return {width:natural+p.left+p.right,height:height+p.top+p.bottom+(n.canvasKind?0:6)};
}
function canvasAutoUnits(model,frame){
 const members=model.notes.filter(n=>n.folder===frame.folder&&n.canvasFrame===frame.id&&isActive(n)),groups=new Map(),units=[];
 for(const n of members){if(n.canvasKind==='arrow'&&(n.arrowFrom||n.arrowTo))continue;const root=canvasFrameGroup(model,n,frame);let unit=root&&groups.get(root);if(!unit){unit={ids:[],notes:[],groupId:root};units.push(unit);if(root)groups.set(root,unit);}unit.ids.push(n.id);unit.notes.push(n);}
 const rank=new Map(frame.canvasLayout.order.map((id,i)=>[id,i]));units.sort((a,b)=>Math.min(...a.ids.map(id=>rank.get(id)??Infinity))-Math.min(...b.ids.map(id=>rank.get(id)??Infinity)));
 return units;
}
function canvasAutoDistribute(entries,available,axis){
 let pending=[...entries],remaining=available;
 while(pending.length){const share=remaining/pending.length,lower=pending.filter(n=>canvasAutoLimit(n,axis,share)>share+.00001),bounded=lower.length?lower:pending.filter(n=>canvasAutoLimit(n,axis,share)<share-.00001);if(!bounded.length){for(const n of pending)n[axis]=canvasAutoLimit(n,axis,share);break;}for(const n of bounded){n[axis]=canvasAutoLimit(n,axis,share);remaining-=n[axis];}pending=pending.filter(n=>!bounded.includes(n));}
}
function canvasAutoOuter(model,u,size,basis=false){const m=u.margin,n=u.notes[0],value=basis&&u.notes.length===1&&canvasAutoMode(n,size)==='fill'?canvasAutoLimit(n,size,-Infinity):canvasUnionBounds(u.notes.map(n=>canvasElementBounds(model,n)))[size];return value+(size==='width'?m.left+m.right:m.top+m.bottom);}
function canvasAutoPlace(model,u,x,y){const b=canvasUnionBounds(u.notes.map(n=>canvasElementBounds(model,n))),dx=x-b.x,dy=y-b.y,ids=new Set(u.notes.map(n=>n.id));for(const n of u.notes)if(n.canvasKind==='frame')for(const child of canvasFrameDescendants(model,n,true))ids.add(child.id);for(const n of model.notes)if(ids.has(n.id)){n.x=Math.round((n.x+dx)*100000)/100000;n.y=Math.round((n.y+dy)*100000)/100000;}}
function canvasAutoTracks(minima,flex,space){const result=[...minima],flexSet=new Set(flex);let pending=[...flex],remaining=space-minima.reduce((sum,n,i)=>sum+(flexSet.has(i)?0:n),0);while(pending.length){const share=remaining/pending.length,lower=pending.filter(i=>minima[i]>share);if(!lower.length){for(const i of pending)result[i]=share;break;}for(const i of lower)remaining-=minima[i];pending=pending.filter(i=>!lower.includes(i));}return result;}
function canvasAutoGrid(model,frame,units,measure,trace){
 const l=frame.canvasLayout,p=l.padding,auto=l.gapMode==='auto',baseX=canvasAutoGap(l,'x'),baseY=canvasAutoGap(l,'y'),cols=Math.min(l.columns??3,units.length),rows=cols?Math.ceil(units.length/cols):0,innerW=Math.max(0,frame.width-p.left-p.right),innerH=Math.max(0,frame.height-32-p.top-p.bottom),factor=l.align==='center'?.5:l.align==='end'?1:0;
 let gx=baseX,gy=baseY;const widths=Array(cols).fill(0);for(let i=0;i<units.length;i++)widths[i%cols]=Math.max(widths[i%cols],canvasAutoOuter(model,units[i],'width',true));
 if(canvasAutoMode(frame,'width')!=='hug'){if(auto){const flex=[...Array(cols).keys()].filter(c=>units.some((u,i)=>i%cols===c&&u.notes.length===1&&canvasAutoMode(u.notes[0],'width')==='fill')),tracks=canvasAutoTracks(widths,flex,innerW-Math.max(0,cols-1)*baseX);for(let c=0;c<cols;c++)widths[c]=tracks[c];gx=canvasAutoResolvedGap(baseX,innerW,widths.reduce((a,b)=>a+b,0),cols);}else for(let c=0;c<cols;c++)widths[c]=Math.max(widths[c],(innerW-Math.max(0,cols-1)*gx)/cols);}
 else frame.width=canvasAutoLimit(frame,'width',widths.reduce((a,b)=>a+b,0)+Math.max(0,cols-1)*gx+p.left+p.right);
 for(let i=0;i<units.length;i++){const u=units[i],n=u.notes[0];if(u.notes.length===1){if(canvasAutoMode(n,'width')==='fill')n.width=canvasAutoLimit(n,'width',widths[i%cols]-u.margin.left-u.margin.right);if(n.canvasKind!=='frame'&&canvasAutoMode(n,'height')==='hug')n.height=canvasAutoLimit(n,'height',variableCanvasText(model,n,n.width,measure).height);}}
 const heights=Array(rows).fill(0);for(let i=0;i<units.length;i++){const r=Math.floor(i/cols);heights[r]=Math.max(heights[r],canvasAutoOuter(model,units[i],'height',true));}
 if(canvasAutoMode(frame,'height')!=='hug'){if(auto){const flex=[...Array(rows).keys()].filter(r=>units.some((u,i)=>Math.floor(i/cols)===r&&u.notes.length===1&&canvasAutoMode(u.notes[0],'height')==='fill')),tracks=canvasAutoTracks(heights,flex,innerH-Math.max(0,rows-1)*baseY);for(let r=0;r<rows;r++)heights[r]=tracks[r];gy=canvasAutoResolvedGap(baseY,innerH,heights.reduce((a,b)=>a+b,0),rows);}else for(let r=0;r<rows;r++)heights[r]=Math.max(heights[r],(innerH-Math.max(0,rows-1)*gy)/rows);}
 else frame.height=canvasAutoLimit(frame,'height',heights.reduce((a,b)=>a+b,0)+Math.max(0,rows-1)*gy+32+p.top+p.bottom);
 const xs=[],ys=[];let x=frame.x+p.left,y=frame.y+32+p.top;for(const w of widths){xs.push(x);x+=w+gx;}for(const h of heights){ys.push(y);y+=h+gy;}
 if(trace){const w=widths.reduce((a,b)=>a+b,0)+Math.max(0,cols-1)*gx,h=heights.reduce((a,b)=>a+b,0)+Math.max(0,rows-1)*gy;for(let c=0;c<cols-1;c++)trace.gaps.push({axis:'x',x:xs[c]+widths[c],y:ys[0],width:gx,height:h});for(let r=0;r<rows-1;r++)trace.gaps.push({axis:'y',x:xs[0],y:ys[r]+heights[r],width:w,height:gy});}
 for(let i=0;i<units.length;i++){const u=units[i],n=u.notes[0],c=i%cols,r=Math.floor(i/cols);if(u.notes.length===1&&canvasAutoMode(n,'height')==='fill')n.height=canvasAutoLimit(n,'height',heights[r]-u.margin.top-u.margin.bottom);canvasAutoPlace(model,u,xs[c]+u.margin.left+(widths[c]-canvasAutoOuter(model,u,'width'))*factor,ys[r]+u.margin.top+(heights[r]-canvasAutoOuter(model,u,'height'))*factor);}
}
function canvasAutoFlow(model,frame,units,measure,trace){
 const l=frame.canvasLayout,p=l.padding,horizontal=l.axis==='x',main=horizontal?'width':'height',cross=horizontal?'height':'width',gap=canvasAutoGap(l,l.axis),crossGap=canvasAutoGap(l,horizontal?'y':'x'),mainPadding=horizontal?p.left+p.right:32+p.top+p.bottom,crossPadding=horizontal?32+p.top+p.bottom:p.left+p.right,availableMain=Math.max(0,frame[main]-mainPadding),availableCross=()=>Math.max(0,frame[cross]-crossPadding),factor=l.align==='center'?.5:l.align==='end'?1:0;
 const marginSum=(u,size)=>size==='width'?u.margin.left+u.margin.right:u.margin.top+u.margin.bottom;
 const fill=(u,size)=>u.notes.length===1&&canvasAutoMode(u.notes[0],size)==='fill';
 if(!horizontal&&!l.wrap){for(const u of units)if(fill(u,'width'))u.notes[0].width=canvasAutoLimit(u.notes[0],'width',availableCross()-marginSum(u,'width'));for(const u of units)if(u.notes.length===1&&u.notes[0].canvasKind!=='frame'&&canvasAutoMode(u.notes[0],'height')==='hug')u.notes[0].height=canvasAutoLimit(u.notes[0],'height',variableCanvasText(model,u.notes[0],u.notes[0].width,measure).height);}
 const lines=[];let line=[],used=0;for(const u of units){const size=canvasAutoOuter(model,u,main,true);if(l.wrap&&line.length&&used+gap+size>availableMain+.00001){lines.push(line);line=[];used=0;}if(line.length)used+=gap;line.push(u);used+=size;}if(line.length)lines.push(line);
 for(const current of lines){const fills=current.filter(u=>fill(u,main)),fixed=current.filter(u=>!fill(u,main)).reduce((sum,u)=>sum+canvasAutoOuter(model,u,main),0),margins=fills.reduce((sum,u)=>sum+marginSum(u,main),0);canvasAutoDistribute(fills.map(u=>u.notes[0]),availableMain-fixed-margins-Math.max(0,current.length-1)*gap,main);}
 if(canvasAutoMode(frame,main)==='hug')frame[main]=canvasAutoLimit(frame,main,Math.max(0,...lines.map(current=>current.reduce((sum,u)=>sum+canvasAutoOuter(model,u,main),0)+Math.max(0,current.length-1)*gap))+mainPadding);
 if(horizontal)for(const u of units)if(u.notes.length===1&&u.notes[0].canvasKind!=='frame'&&canvasAutoMode(u.notes[0],'height')==='hug')u.notes[0].height=canvasAutoLimit(u.notes[0],'height',variableCanvasText(model,u.notes[0],u.notes[0].width,measure).height);
 let tracks=lines.map(current=>Math.max(0,...current.map(u=>canvasAutoOuter(model,u,cross,true))));
 if(canvasAutoMode(frame,cross)==='hug')frame[cross]=canvasAutoLimit(frame,cross,tracks.reduce((a,b)=>a+b,0)+Math.max(0,lines.length-1)*crossGap+crossPadding);
 if(!l.wrap&&tracks.length)tracks=[availableCross()];else if(canvasAutoMode(frame,cross)!=='hug')tracks=canvasAutoTracks(tracks,lines.map((current,i)=>current.some(u=>fill(u,cross))?i:-1).filter(i=>i>=0),availableCross()-Math.max(0,lines.length-1)*crossGap);
 let cursorCross=horizontal?frame.y+32+p.top:frame.x+p.left;
 for(let i=0;i<lines.length;i++){const resolvedGap=l.gapMode==='auto'&&canvasAutoMode(frame,main)!=='hug'?canvasAutoResolvedGap(gap,Math.max(0,frame[main]-mainPadding),lines[i].reduce((sum,u)=>sum+canvasAutoOuter(model,u,main),0),lines[i].length):gap;let cursorMain=horizontal?frame.x+p.left:frame.y+32+p.top;for(let j=0;j<lines[i].length;j++){const u=lines[i][j],n=u.notes[0];if(fill(u,cross))n[cross]=canvasAutoLimit(n,cross,tracks[i]-marginSum(u,cross));const mainStart=cursorMain+(horizontal?u.margin.left:u.margin.top),crossStart=cursorCross+(horizontal?u.margin.top:u.margin.left)+(tracks[i]-canvasAutoOuter(model,u,cross))*factor;canvasAutoPlace(model,u,horizontal?mainStart:crossStart,horizontal?crossStart:mainStart);cursorMain+=canvasAutoOuter(model,u,main);if(trace&&j<lines[i].length-1)trace.gaps.push(horizontal?{axis:'x',x:cursorMain,y:cursorCross,width:resolvedGap,height:tracks[i]}:{axis:'y',x:cursorCross,y:cursorMain,width:tracks[i],height:resolvedGap});cursorMain+=resolvedGap;}if(trace&&i<lines.length-1){const start=horizontal?frame.x+p.left:frame.y+32+p.top,span=Math.max(0,frame[main]-mainPadding);trace.gaps.push(horizontal?{axis:'y',x:start,y:cursorCross+tracks[i],width:span,height:crossGap}:{axis:'x',x:cursorCross+tracks[i],y:start,width:crossGap,height:span});}cursorCross+=tracks[i]+crossGap;}
}
function canvasAutoFrame(model,frame,measure,trace){
 const l=frame.canvasLayout,all=model.notes.filter(n=>n.canvasFrame===frame.id&&n.folder===frame.folder),known=new Set(all.map(n=>n.id));
 l.order=[...l.order.filter(id=>known.has(id)),...all.filter(n=>!l.order.includes(n.id)).map(n=>n.id)];
 const units=canvasAutoUnits(model,frame);
 for(const a of ['width','height'])frame[a]=canvasAutoLimit(frame,a,frame[a]);
 if(!frame.canvasFrame&&['width','height'].some(a=>canvasAutoMode(frame,a)==='fill'))throw Error('Для Fill фрейму нужна родительская компоновка.');
 if(l.wrap&&(l.axis==='grid'||canvasAutoMode(frame,l.axis==='x'?'width':'height')==='hug'))throw Error('Для переноса нужен размер Fixed или Fill по направлению раскладки.');
 for(const u of units){u.margin=canvasAutoUnitMargin(model,u);for(const n of u.notes){
  if(!n.canvasKind&&!n.canvasSizing){const size=canvasElementSize(n);n.canvasSizing={width:'fixed',height:'fixed'};Object.assign(n,size);}
  if(u.groupId&&!canvasGroupFitsFrame(model,frame,u.groupId))throw Error('Группа пересекает границу компоновки. Поместите всю группу в один фрейм.');
  if((n.rotation||u.groupId||u.notes.length>1)&&['width','height'].some(a=>canvasAutoMode(n,a)!=='fixed'))throw Error('Для Hug/Fill разгруппируйте элемент и сбросьте его поворот. Группы и повёрнутые элементы сохраняют свой размер.');
  for(const a of ['width','height'])if(canvasAutoMode(n,a)==='fill'&&canvasAutoMode(frame,a)==='hug')throw Error('Hug у фрейма и Fill у ребёнка по одной оси образуют цикл. Задайте фрейму фиксированный размер.');
  if(n.canvasKind!=='frame'&&canvasAutoMode(n,'width')==='hug')n.width=canvasAutoLimit(n,'width',variableCanvasText(model,n,undefined,measure).width);
  if(l.axis==='y'&&l.wrap&&canvasAutoMode(n,'width')==='fill'&&canvasAutoMode(n,'height')==='hug')throw Error('Перенос колонок с Width Fill и Height Hug образует зависимость размеров. Задайте ребёнку фиксированную ширину или высоту.');
  if(n.canvasKind!=='frame'&&canvasAutoMode(n,'height')==='hug')n.height=canvasAutoLimit(n,'height',variableCanvasText(model,n,n.width,measure).height);
 }}
 if(l.axis==='grid')canvasAutoGrid(model,frame,units,measure,trace);else canvasAutoFlow(model,frame,units,measure,trace);
}
function canvasSpacingGeometry(model,id,measure){const next={...model,notes:structuredClone(model.notes)},frame=requireActive(next.notes.find(n=>n.id===id));if(!frame.canvasLayout)throw Error('Выберите постоянную компоновку.');reflowCanvasLayouts(next,measure);const current=next.notes.find(n=>n.id===id),trace={gaps:[]};canvasAutoFrame(next,current,measure,trace);Object.assign(frame,current);trace.frame={id:frame.id,x:frame.x,y:frame.y,width:frame.width,height:frame.height,padding:structuredClone(frame.canvasLayout.padding)};return trace;}
function canvasSpacingDirection(kind,key,rotation=0){if(kind==='gap')return key==='x'?{x:1,y:0}:{x:0,y:1};const angle=rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);return key==='left'?{x:c,y:s}:key==='right'?{x:-c,y:-s}:key==='top'?{x:-s,y:c}:{x:s,y:-c};}
function makeCanvasSpacingPlan(model,id,kind,key,size,measure){
 const n=requireActive(model.notes.find(n=>n.id===id));canvasAssertUnlocked(model,[id]);if(!['gap','padding'].includes(kind)||!(kind==='gap'?['x','y']:['top','right','bottom','left']).includes(key))throw Error('Неизвестный промежуток.');if(kind==='gap'&&!n.canvasLayout||kind==='padding'&&(n.canvasKind==='frame'?!n.canvasLayout:['image','arrow','line','draw'].includes(n.canvasKind)))throw Error('У объекта нет такого отступа.');
 const parent=n.canvasLayout?n:canvasAutoParent(model,n),group=canvasGroupUnit(model,n),actualGaps=kind==='gap'&&n.canvasLayout.gapMode==='auto'?canvasAutoActualGaps(model,n,measure):null,detachAuto=Boolean(actualGaps&&(n.canvasLayout.axis==='grid'||n.canvasLayout.axis===key)),initial=kind==='gap'?(detachAuto?actualGaps[key]:canvasAutoGap(n.canvasLayout,key)):(n.canvasLayout?.padding||n.canvasPadding||canvasAutoPadding(16))[key];return {id,folderId:n.folder,kind,key,initial,actualGaps,detachAuto,expected:boardStamp(n),framePlan:parent?makeCanvasAutoPlan(model,parent.id):null,context:canvasTransformContext(model,n.folder),group,groupStamp:group?canvasGroupStamp(model,n.folder,group):'',size:structuredClone(size||canvasElementSize(n))};
}
function canvasSpacingNumber(plan,delta,snap=false){if(!Number.isFinite(delta))throw Error('Некорректное перемещение ручки.');const value=snap?Math.round((plan.initial+delta)/10)*10:Math.round((plan.initial+delta)*10)/10;return Math.max(0,Math.min(4000,value));}
function applyCanvasSpacing(model,plan,value,linked=false,measure){
 if(!['gap','padding'].includes(plan.kind)||!(plan.kind==='gap'?['x','y']:['top','right','bottom','left']).includes(plan.key))throw Error('Неизвестный промежуток.');
 const old=requireActive(model.notes.find(n=>n.id===plan.id));if(boardStamp(old)!==plan.expected||canvasTransformContext(model,plan.folderId)!==plan.context||plan.group&&canvasGroupStamp(model,plan.folderId,plan.group)!==plan.groupStamp)throw Error('Элемент или группа изменились. Повторите жест.');if(plan.framePlan)validateCanvasAutoPlan(model,plan.framePlan);if(!Number.isFinite(value)||value<0||value>4000||typeof linked!=='boolean')throw Error('Укажите отступ от 0 до 4000.');
 const next={...model,notes:structuredClone(model.notes)},n=next.notes.find(n=>n.id===plan.id);
 if(plan.kind==='gap'){if(n.canvasLayout.gapMode==='auto'&&(plan.detachAuto||linked)){delete n.canvasLayout.gapMode;for(const axis of ['x','y']){const key=axis==='x'?'gapX':'gapY',actual=plan.actualGaps[axis];if(actual===n.canvasLayout.gap)delete n.canvasLayout[key];else n.canvasLayout[key]=actual;}}if(linked){n.canvasLayout.gap=value;delete n.canvasLayout.gapX;delete n.canvasLayout.gapY;}else{const key=plan.key==='x'?'gapX':'gapY';if(value===n.canvasLayout.gap)delete n.canvasLayout[key];else n.canvasLayout[key]=value;}}
 else{const box=structuredClone(n.canvasLayout?.padding||n.canvasPadding||canvasAutoPadding(16));box[plan.key]=value;if(linked)box[{left:'right',right:'left',top:'bottom',bottom:'top'}[plan.key]]=value;if(n.canvasLayout)n.canvasLayout.padding=box;else{n.canvasPadding=box;if(!n.canvasKind&&!n.canvasSizing){n.canvasSizing={width:'fixed',height:'fixed'};n.width=plan.size.width;n.height=plan.size.height;}}}
 reflowCanvasLayouts(next,measure);canvasAssertLockedGeometry(model,next);if(!validModel(next))throw Error('Проверьте размеры и отступы объекта.');model.notes=next.notes;
}
function reflowCanvasLayouts(model,measure){
 if(!validCanvasContainment(model))throw Error('Проверьте вложенность: циклы и глубина фреймов больше 32 не допускаются.');
 if(!model.notes.some(n=>n.canvasLayout||n.canvasSizing))return;
 const next={...model,notes:structuredClone(model.notes)};
 for(const n of next.notes)if(!validCanvasAutoProperties(n))throw Error('Проверьте параметры автокомпоновки и размеров.');
 for(const n of next.notes.filter(isActive))if(n.canvasSizing&&n.canvasKind!=='frame'){
  if(n.canvasKind==='arrow'&&(n.arrowFrom||n.arrowTo)&&['width','height'].some(a=>canvasAutoMode(n,a)!=='fixed'))throw Error('Привязанная стрелка следует за целями и не поддерживает Hug/Fill.');
  for(const a of ['width','height']){if(canvasAutoMode(n,a)==='hug')n[a]=canvasAutoLimit(n,a,variableCanvasText(model,n,a==='height'?canvasElementSize(n).width:undefined,measure)[a]);else n[a]=canvasAutoLimit(n,a,n[a]);}
 }
 canvasAssertSizeDependencies(next);
 const frames=next.notes.filter(n=>n.canvasLayout&&isActive(n)),depth=new Map(frames.map(n=>[n.id,canvasFramePath(next,n).length]));frames.sort((a,b)=>depth.get(b.id)-depth.get(a.id));
 const nested=frames.some(n=>canvasFrameParent(next,n)),limit=nested?Math.max(4,(Math.max(0,...depth.values())+1)*4):1,stamp=()=>boardStamp(next.notes.map(n=>[n.id,n.x,n.y,n.width,n.height]));
 for(let pass=0;pass<limit;pass++){const before=stamp();for(const frame of frames)canvasAutoFrame(next,frame,measure);if(!nested||stamp()===before)break;if(pass===limit-1)throw Error('Размеры вложенных фреймов не сходятся. Проверьте Hug/Fill и перенос.');}
 model.notes=next.notes;
}
function canvasAssertSizeDependencies(model){
 const graph=new Map(),active=model.notes.filter(isActive),key=(n,a)=>n.id+':'+a;
 for(const n of active)for(const axis of ['width','height']){
  const dependencies=[],mode=canvasAutoMode(n,axis),parent=canvasAutoParent(model,n);
  if(mode==='fill'&&parent){if(canvasAutoMode(parent,axis)==='hug')throw Error('Hug у фрейма и Fill у ребёнка по одной оси образуют цикл.');dependencies.push(key(parent,axis));}
  if(mode==='hug'){if(n.canvasKind==='frame'){for(const child of active)if(child.folder===n.folder&&child.canvasFrame===n.id&&!(child.canvasKind==='arrow'&&(child.arrowFrom||child.arrowTo)))dependencies.push(key(child,axis));if(n.canvasLayout?.wrap&&axis===(n.canvasLayout.axis==='x'?'height':'width')){const main=n.canvasLayout.axis==='x'?'width':'height';dependencies.push(key(n,main));for(const child of active)if(child.folder===n.folder&&child.canvasFrame===n.id)dependencies.push(key(child,main));}}else if(axis==='height')dependencies.push(key(n,'width'));}
  graph.set(key(n,axis),dependencies);
 }
 const done=new Set(),pending=new Set();function visit(id){if(pending.has(id))throw Error('Циклическая зависимость размеров вложенных Hug/Fill. Задайте фиксированный размер одной оси.');if(done.has(id))return;pending.add(id);for(const dep of graph.get(id)||[])visit(dep);pending.delete(id);done.add(id);}for(const id of graph.keys())visit(id);
}
function makeCanvasAutoPlan(model,frameId){const frame=requireActive(model.notes.find(n=>n.id===frameId));if(frame.canvasKind!=='frame')throw Error('Выберите фрейм.');const path=canvasFramePath(model,frame),root=model.notes.find(n=>n.id===(path[0]||frame.id)),members=[root,...canvasFrameDescendants(model,root)];return {frameId,folderId:frame.folder,expected:boardStamp(frame),members:boardStamp(members),groups:boardStamp([...new Set(members.filter(n=>n.canvasGroup).map(n=>canvasGroupUnit(model,n)))].sort().map(id=>canvasGroupStamp(model,frame.folder,id))),context:canvasTransformContext(model,frame.folder)};}
function validateCanvasAutoPlan(model,plan){const current=makeCanvasAutoPlan(model,plan.frameId);if(boardStamp(current)!==boardStamp(plan))throw Error('Фрейм, состав или параметры изменились. Обновите действие.');}
function configureCanvasAuto(model,plan,layout,sizing){
 validateCanvasAutoPlan(model,plan);const next={...model,notes:structuredClone(model.notes)},frame=next.notes.find(n=>n.id===plan.frameId);
 if(layout)frame.canvasLayout=structuredClone(layout);else delete frame.canvasLayout;
 frame.canvasSizing=structuredClone(sizing);if(!layout&&['width','height'].some(a=>canvasAutoMode(frame,a)==='hug'))throw Error('Включите ряд или колонку для размера фрейма Hug.');
 reflowCanvasLayouts(next);canvasAssertLockedGeometry(model,next);if(!validModel(next))throw Error('Проверьте параметры компоновки.');model.notes=next.notes;
}
function reorderCanvasAuto(model,plan,id,pointOrStep){
 if(typeof pointOrStep==='number'?!Number.isSafeInteger(pointOrStep):!pointOrStep||!Number.isFinite(pointOrStep.x)||!Number.isFinite(pointOrStep.y))throw Error('Некорректный порядок или положение элемента.');
 validateCanvasAutoPlan(model,plan);const next={...model,notes:structuredClone(model.notes)},frame=next.notes.find(n=>n.id===plan.frameId);if(!frame.canvasLayout)throw Error('Компоновка отключена.');const units=canvasAutoUnits(next,frame),at=units.findIndex(u=>u.ids.includes(id));if(at<0)throw Error('Элемент не участвует в компоновке.');const [unit]=units.splice(at,1),axis=frame.canvasLayout.axis==='y'?'y':'x';let to;
 if(typeof pointOrStep==='number')to=Math.max(0,Math.min(units.length,at+pointOrStep));else if(!units.length)to=0;else{let closest=0,distance=Infinity;for(let i=0;i<units.length;i++){const u=units[i],b=canvasUnionBounds(u.notes.map(n=>canvasElementBounds(next,n))),m=canvasAutoUnitMargin(next,u),left=b.x-m.left,top=b.y-m.top,right=b.x+b.width+m.right,bottom=b.y+b.height+m.bottom,dx=Math.max(left-pointOrStep.x,0,pointOrStep.x-right),dy=Math.max(top-pointOrStep.y,0,pointOrStep.y-bottom),value=dx*dx+dy*dy;if(value<distance){distance=value;closest=i;}}const b=canvasUnionBounds(units[closest].notes.map(n=>canvasElementBounds(next,n)));to=closest+(pointOrStep[axis]>b[axis]+b[axis==='x'?'width':'height']/2?1:0);}
 units.splice(to,0,unit);const flow=units.flatMap(u=>u.ids),others=frame.canvasLayout.order.filter(id=>!flow.includes(id));frame.canvasLayout.order=[...flow,...others];reflowCanvasLayouts(next);model.notes=next.notes;
}
function canvasAutoParent(model,n){return n?.canvasFrame&&model.notes.find(f=>f.id===n.canvasFrame&&f.folder===n.folder&&f.canvasLayout&&isActive(f));}
function canvasAssertFreeTransform(model,members){const ids=new Set(members.map(p=>p.id));if(members.some(p=>{const frame=canvasAutoParent(model,model.notes.find(n=>n.id===p.id));return frame&&!ids.has(frame.id);}))throw Error('Положение задаёт автокомпоновка. Меняйте порядок детей, gap или настройки фрейма.');}
function canvasGroupDefinitions(model,folderId){return model.folders.find(f=>f.id===folderId)?.canvasGroups||[];}
function transferCanvasGroupMetadata(model,n,target){const source=canvasGroupMap(model,n.folder),existing=canvasGroupMap(model,target.id),mapped=new Map();for(const id of canvasGroupPathFrom(source,n.canvasGroup)){const g=source.get(id),candidate={...g,...(g.parentId?{parentId:mapped.get(g.parentId)}:{})};let nextId=id;if(existing.has(id)&&boardStamp(existing.get(id))!==boardStamp(candidate)){const match=[...existing.values()].find(t=>boardStamp({...t,id:'_'})===boardStamp({...candidate,id:'_'}));nextId=match?.id||uid();}mapped.set(id,nextId);candidate.id=nextId;if(!target.canvasGroups?.some(t=>t.id===nextId)){target.canvasGroups??=[];target.canvasGroups.push(candidate);}existing.set(nextId,candidate);}n.canvasGroup=mapped.get(n.canvasGroup);}
function canvasGroupMap(model,folderId){const map=new Map(canvasGroupDefinitions(model,folderId).map(g=>[g.id,g]));for(const n of model.notes)if(n.folder===folderId&&n.canvasGroup&&!map.has(n.canvasGroup))map.set(n.canvasGroup,{id:n.canvasGroup,name:'Группа'});return map;}
function canvasGroupPathFrom(map,id){const path=[],seen=new Set();while(id&&map.has(id)&&!seen.has(id)){seen.add(id);const g=map.get(id);path.unshift(g.id);id=g.parentId;}return path;}
function canvasGroupPath(model,n){return canvasGroupPathFrom(canvasGroupMap(model,n.folder),n.canvasGroup);}
function canvasGroupUnitFrom(map,n,scope=''){const path=canvasGroupPathFrom(map,n.canvasGroup);return scope?path[path.indexOf(scope)+1]||'':path[0]||'';}
function canvasGroupUnit(model,n,scope=''){return n.canvasGroup?canvasGroupUnitFrom(canvasGroupMap(model,n.folder),n,scope):'';}
function validCanvasGroups(model){
 for(const f of model.folders){if(f.canvasGroups===undefined)continue;const defs=f.canvasGroups,id=v=>typeof v==='string'&&/^[-a-zA-Z0-9_]{1,140}$/.test(v);if(!Array.isArray(defs)||defs.length>20000||new Set(defs.map(g=>g?.id)).size!==defs.length)return false;
  if(defs.some(g=>!g||g.margin!==undefined&&!canvasValidBox(g.margin)||!id(g.id)||typeof g.name!=='string'||!g.name.trim()||g.name.length>200||Object.keys(g).some(k=>!['id','name','parentId','locked','hidden','margin'].includes(k))||g.parentId!==undefined&&!id(g.parentId)||['locked','hidden'].some(k=>g[k]!==undefined&&typeof g[k]!=='boolean')))return false;
  const map=canvasGroupMap(model,f.id);for(const g of defs){let current=g.id;const seen=new Set();while(current){if(seen.has(current)||seen.size>=32||!map.has(current))return false;seen.add(current);current=map.get(current).parentId;}}
 }
 return true;
}
function canvasEffectiveFlag(model,n,flag){if(!n)return false;const map=canvasGroupMap(model,n.folder),chain=[n,...canvasFramePath(model,n).map(id=>model.notes.find(f=>f.id===id)).filter(isActive)];return chain.some(note=>note[flag==='locked'?'canvasLocked':'canvasHidden']||canvasGroupPathFrom(map,note.canvasGroup).some(id=>map.get(id)?.[flag]));}
function canvasVisibleNotes(model,folderId){return model.notes.filter(n=>n.folder===folderId&&isActive(n)&&!canvasEffectiveFlag(model,n,'hidden'));}
function canvasSceneNotes(model,folderId){return canvasVisibleNotes(model,folderId).sort((a,b)=>Number(b.canvasKind==='frame')-Number(a.canvasKind==='frame')||(a.canvasKind==='frame'&&b.canvasKind==='frame'?canvasFramePath(model,a).length-canvasFramePath(model,b).length:0));}
function canvasGroupMembers(model,folderId,id){const map=canvasGroupMap(model,folderId);return model.notes.filter(n=>n.folder===folderId&&canvasGroupPathFrom(map,n.canvasGroup).includes(id));}
function canvasGroupStamp(model,folderId,id){const map=canvasGroupMap(model,folderId),path=canvasGroupPathFrom(map,id),groups=[...map.values()].filter(g=>path.includes(g.id)||canvasGroupPathFrom(map,g.id).includes(id)).sort((a,b)=>a.id.localeCompare(b.id));return boardStamp(groups);}
function canvasAssertUnlocked(model,ids){for(const id of ids){const n=model.notes.find(n=>n.id===id);if(n&&canvasEffectiveFlag(model,n,'locked'))throw Error('Элемент или родительская группа заблокированы. Снимите блокировку в дереве объектов.');}}
function canvasAssertLockedGeometry(before,after){
 const next=new Map(after.notes.map(n=>[n.id,n])),geometry=(model,n)=>boardStamp({folder:n.folder,kind:n.canvasKind,x:n.x,y:n.y,width:n.width,height:n.height,rotation:n.rotation,points:n.canvasPoints,strokeWidth:n.strokeWidth,anchors:[n.arrowFrom,n.arrowTo,n.arrowAxis,n.arrowBack,n.arrowDown],frame:n.canvasFrame,framePath:canvasFramePath(model,n),members:n.canvasKind==='frame'?canvasMembershipStamp(model.notes,'canvasFrame',n.id):undefined,group:n.canvasGroup,path:canvasGroupPath(model,n),layout:n.canvasLayout,sizing:n.canvasSizing,padding:n.canvasPadding,margin:n.canvasMargin,groupMargins:canvasGroupPath(model,n).map(id=>canvasGroupMap(model,n.folder).get(id)?.margin)});
 for(const old of before.notes){const n=next.get(old.id);if(isActive(old)&&n&&canvasEffectiveFlag(before,old,'locked')&&geometry(before,old)!==geometry(after,n))throw Error('Изменение затрагивает заблокированный элемент. Сначала снимите блокировку в дереве объектов.');}
}
function canvasCommitGroupChange(model,next){reflowCanvasLayouts(next);canvasAssertLockedGeometry(model,next);if(!validModel(next))throw Error('Проверьте имя и вложенность групп. Циклы и глубина больше 32 не допускаются.');Object.assign(model,next);}
function groupCanvasSelection(model,plan,id,scope=''){
 validateCanvasPlan(model,plan);canvasAssertUnlocked(model,plan.map(p=>p.id));if(plan.length<2)throw Error('Выберите хотя бы два элемента.');const next=structuredClone(model),fid=plan[0].folderId,f=next.folders.find(f=>f.id===fid),map=canvasGroupMap(next,fid);if(map.has(id))throw Error('Группа уже существует.');if(scope&&!map.has(scope))throw Error('Родительская группа недоступна.');
 const roots=new Set();for(const p of plan){const n=next.notes.find(n=>n.id===p.id);if(scope&&!canvasGroupPathFrom(map,n.canvasGroup).includes(scope))throw Error('Выбор выходит за пределы редактируемой группы.');const root=canvasGroupUnitFrom(map,n,scope);if(root)roots.add(root);else n.canvasGroup=id;if(canvasAutoParent(next,n)&&n.canvasSizing)n.canvasSizing={...n.canvasSizing,width:'fixed',height:'fixed'};}
 for(const root of roots)map.set(root,{...map.get(root),parentId:id});map.set(id,{id,name:'Группа',...(scope?{parentId:scope}:{})});f.canvasGroups=[...map.values()];canvasCommitGroupChange(model,next);
}
function ungroupCanvasSelection(model,plan,scope=''){
 validateCanvasPlan(model,plan);canvasAssertUnlocked(model,plan.map(p=>p.id));const next=structuredClone(model),fid=plan[0].folderId,f=next.folders.find(f=>f.id===fid),map=canvasGroupMap(next,fid),roots=new Set(plan.map(p=>canvasGroupUnitFrom(map,next.notes.find(n=>n.id===p.id),scope)).filter(Boolean));
 for(const id of roots){const parent=map.get(id)?.parentId;for(const n of next.notes)if(n.folder===fid&&n.canvasGroup===id){if(parent)n.canvasGroup=parent;else delete n.canvasGroup;}for(const g of map.values())if(g.parentId===id){if(parent)g.parentId=parent;else delete g.parentId;}map.delete(id);}
 f.canvasGroups=[...map.values()];canvasCommitGroupChange(model,next);
}
function makeCanvasGroupPlan(model,folderId,id){const map=canvasGroupMap(model,folderId);if(!map.has(id))throw Error('Группа недоступна.');return {folderId,id,definition:boardStamp([...map.values()]),members:boardStamp(canvasGroupMembers(model,folderId,id)),context:canvasTransformContext(model,folderId)};}
function configureCanvasGroup(model,plan,patch){
 const current=makeCanvasGroupPlan(model,plan.folderId,plan.id);if(boardStamp(current)!==boardStamp(plan))throw Error('Группа, состав или параметры изменились. Откройте настройки заново.');const next=structuredClone(model),map=canvasGroupMap(next,plan.folderId),old=map.get(plan.id);if((old.parentId||'')!==(patch.parentId||old.parentId||''))canvasAssertUnlocked(model,canvasGroupMembers(model,plan.folderId,plan.id).map(n=>n.id));
 const g={...old,...patch,id:old.id};if(!g.parentId)delete g.parentId;map.set(g.id,g);next.folders.find(f=>f.id===plan.folderId).canvasGroups=[...map.values()];canvasCommitGroupChange(model,next);
}
function setCanvasObjectFlag(model,id,flag,value,expected){const n=requireActive(model.notes.find(n=>n.id===id));if(boardStamp(n)!==expected)throw Error('Элемент изменился. Повторите действие.');if(!['locked','hidden'].includes(flag)||typeof value!=='boolean')throw Error('Некорректная настройка.');const next=structuredClone(model);next.notes.find(n=>n.id===id)[flag==='locked'?'canvasLocked':'canvasHidden']=value;canvasCommitGroupChange(model,next);}
function convertCanvasGroupToFrame(model,plan,record){
 if(boardStamp(makeCanvasGroupPlan(model,plan.folderId,plan.id))!==boardStamp(plan))throw Error('Группа изменилась. Повторите преобразование.');
 const next=structuredClone(model),group=canvasGroupMap(next,plan.folderId).get(plan.id),scope=group.parentId||'',ids=canvasGroupMembers(next,plan.folderId,plan.id).filter(isActive).map(n=>n.id),members=canvasMovePlan(next,plan.folderId,ids,scope),frame=structuredClone(record);if(scope)frame.canvasGroup=scope;else delete frame.canvasGroup;
 ungroupCanvasSelection(next,members,scope);createCanvasFrame(next,frame,canvasMovePlan(next,plan.folderId,ids,scope));const created=next.notes.find(n=>n.id===frame.id),parent=canvasAutoParent(next,created),rigid=parent&&canvasFrameGroup(next,created,parent);
 configureCanvasAuto(next,makeCanvasAutoPlan(next,frame.id),{axis:'x',gap:24,padding:canvasAutoPadding(16),align:'start',order:canvasFrameRoots(next,ids).map(n=>n.id)},{width:rigid?'fixed':'hug',height:rigid?'fixed':'hug'});canvasCommitGroupChange(model,next);
}
function canvasSegmentDistance(point,a,b){const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/length)):0;return Math.hypot(point.x-a.x-t*dx,point.y-a.y-t*dy);}
function canvasHitTest(model,n,point,sizes,tolerance=4){
 const size=n.canvasKind?canvasElementSize(n):sizes?.get(n.id)||canvasElementSize(n),center={x:n.x+size.width/2,y:n.y+size.height/2},local=canvasRotatePoint(point,center,-(n.rotation||0)),x=local.x-n.x,y=local.y-n.y,w=size.width,h=size.height;
 if(n.canvasKind==='arrow'){const g=canvasArrowGeometry(model,n,sizes),points=[g.a,g.b].map(p=>canvasRotatePoint({x:p.x+g.x,y:p.y+g.y},center,n.rotation||0));return canvasSegmentDistance(point,...points)<=tolerance+2;}
 if(['line','draw'].includes(n.canvasKind)){const points=n.canvasPoints.map(p=>({x:n.x+p[0]*w,y:n.y+p[1]*h}));return points.slice(1).some((p,i)=>canvasSegmentDistance(local,points[i],p)<=tolerance+n.strokeWidth/2);}
 if(x < -tolerance||x>w+tolerance||y < -tolerance||y>h+tolerance)return false;
 if(n.canvasKind==='frame')return y<=32||x<=tolerance||x>=w-tolerance||y>=h-tolerance;
 if(n.canvasKind==='ellipse')return ((x-w/2)/(w/2+tolerance))**2+((y-h/2)/(h/2+tolerance))**2<=1;
 if(n.canvasKind==='diamond')return Math.abs(x-w/2)/(w/2+tolerance)+Math.abs(y-h/2)/(h/2+tolerance)<=1;
 return true;
}
