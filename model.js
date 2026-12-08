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
const moduleNames={kanban:'Канбан',canvas:'Доска',calendar:'Календарь',chat:'Чат',files:'Файлы',mine:'Мои задачи',graph:'Граф ТЗ'};
const viewIcons={kanban:'board',canvas:'canvas',calendar:'calendar',chat:'chat',files:'folder',mine:'mine',graph:'graph'};
const graphRelations={idea:'Идея',data:'Поток данных',dependency:'Зависимость',reference:'Ссылка'};
const collections={task:'tasks',note:'notes',event:'events',message:'messages',file:'files'};
const typeView={task:'kanban',note:'canvas',event:'calendar',message:'chat',file:'files'};
const typeLabel={task:'Задача',note:'Заметка на доске',event:'Событие',message:'Сообщение',file:'Файл'};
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
 files:[{id:'map-file',folder,title:'План северного входа.png',mime:'image/png',asset:'plan',links:['decision-msg']},{id:'art-file',folder,title:'Форпост в сумерках.png',mime:'image/png',asset:'night',links:['light-note']} ]};
}
function relativeDay(time, offset) {
 const date = new Date(time);
 date.setDate(date.getDate() + offset);
 return isoDay(date);
}
function seed() {
 return {format:'dreamteam-local',version:2,teamName:'Рабочее пространство',
  people:[{id:'self',name:'Я',initials:'Я',tone:'lime'}],
  projects:[],folders:[],tasks:[],notes:[],events:[],messages:[],files:[]};
}
function upgradeWorkspace(data, cleanDemo = false) {
 if(data?.format==='dreamteam-local'&&data.version===3)return unpackWorkspace(data);
 if (data?.version !== 1 || data.format !== 'dreamteam-local') return data;
 const next = structuredClone(data);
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
   }
 }
 const ps=new Set(db.projects.map(x=>x.id)),fs=new Set(db.folders.map(x=>x.id));
 if(db.projects.some(x=>!str(x.description)||!db.folders.some(f=>f.project===x.id))||db.folders.some(f=>!ps.has(f.project)||!str(f.sprint)))return false;
 if(db.folders.some(f=>f.stages!==undefined&&(!arr(f.stages)||!f.stages.length||new Set(f.stages.map(s=>s?.id)).size!==f.stages.length||f.stages.some(s=>!s||!str(s.id)||!/^[-a-zA-Z0-9_]{1,100}$/.test(s.id)||!str(s.name)||!s.name.trim()||s.name.length>200||!['circle','progress','review','done'].includes(s.icon)||!['gray','amber','violet','green'].includes(s.tone)))))return false;
 for(const key of Object.values(collections))for(const x of db[key])if(!fs.has(x.folder)||!arr(x.links)||x.links.some(id=>!str(id)))return false;
 if(db.tasks.some(t=>!Number.isSafeInteger(t.no)||t.no<1||!str(t.tag)||(t.owner!==''&&!owned(t.owner))||!boardStages(db.folders.find(f=>f.id===t.folder)).some(s=>s.id===t.stage)||!str(t.body)||!(t.due===''||day(t.due))||!arr(t.checks)||t.checks.some(x=>!x||!str(x.text)||typeof x.done!=='boolean')||!arr(t.comments)||t.comments.some(x=>!x||!owned(x.owner)||!str(x.text)||!num(x.at))))return false;
 if(db.notes.some(n=>!str(n.body)||!num(n.x)||!num(n.y)||!['mint','violet','peach'].includes(n.color)))return false;
 if(db.events.some(e=>!day(e.day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)||!str(e.body)||![0,5,10,30,60].includes(e.remind)))return false;
 if(db.messages.some(m=>!str(m.body)||!owned(m.owner)||!num(m.at)))return false;
 if(!validProperties(db))return false;
 if(!validGraphs(db))return false;
 if(db.folders.some(f=>f.canvasViewport!==undefined&&(!f.canvasViewport||!num(f.canvasViewport.x)||!num(f.canvasViewport.y)||!num(f.canvasViewport.zoom)||f.canvasViewport.zoom<.15||f.canvasViewport.zoom>3)))return false;
 return db.files.every(f=>str(f.mime)&&(Object.hasOwn(assetPaths,f.asset)||(Number.isSafeInteger(f.size)&&f.size>=0&&str(f.base64)&&f.base64.length===4*Math.ceil(f.size/3)&&/^[A-Za-z0-9+/]*={0,2}$/.test(f.base64))));
}
function moveTask(db,id,stage,beforeId){
 const index=db.tasks.findIndex(t=>t.id===id);
 if(index<0||!boardStages(db.folders.find(f=>f.id===db.tasks[index].folder)).some(s=>s.id===stage)||beforeId===id)return;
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
   ids.add(n.id);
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
