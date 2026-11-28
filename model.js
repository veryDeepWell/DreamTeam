'use strict';
const STORAGE_KEY='dreamteam.local.workbench.v1';
const people=[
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
const tags={'Геймдизайн':'violet','Разработка':'blue','Арт':'peach','Звук':'yellow','Интерфейс':'mint','QA':'pink'};
const moduleNames={kanban:'Канбан',canvas:'Доска',calendar:'Календарь',chat:'Чат',files:'Файлы',mine:'Мои задачи'};
const viewIcons={kanban:'board',canvas:'canvas',calendar:'calendar',chat:'chat',files:'folder',mine:'mine'};
const collections={task:'tasks',note:'notes',event:'events',message:'messages',file:'files'};
const typeView={task:'kanban',note:'canvas',event:'calendar',message:'chat',file:'files'};
const typeLabel={task:'Задача',note:'Заметка на доске',event:'Событие',message:'Сообщение',file:'Файл'};
const assetPaths={plan:'./assets/north-gate.png',night:'./assets/night-outpost.png'};
function uid(){return globalThis.crypto?.randomUUID?.()||'o-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
function isoDay(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function nearDay(offset){const d=new Date();d.setDate(d.getDate()+offset);return isoDay(d);}
function nextNumber(db){return Math.max(0,...db.tasks.map(t=>t.no))+1;}
function seed(){
 const folder='night', now=Date.now(), rows=[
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
 const tasks=rows.map(([no,title,tag,owner,stage,offset,cover])=>({id:'task-'+no,folder,no,title,tag,owner,stage,due:nearDay(offset),cover:cover||'',body:'',links:[],checks:[],comments:[]}));
 Object.assign(tasks.find(t=>t.no===24),{body:'Проверить состояние створок после ночной атаки. Схема прохода и утверждённый план доступны в связях.',links:['gate-note'],checks:[{text:'Проверить коллизию прохода',done:true},{text:'Обновить состояние створок',done:false},{text:'Прогнать ночную волну',done:false}]});
 Object.assign(tasks.find(t=>t.no===22),{body:'Сохранить читаемый силуэт башни на фоне ночного неба.',links:['art-file']});
 tasks[0].checks=[{text:'Замерить радиус',done:true},{text:'Сравнить с дальностью атаки',done:false}];
 tasks[6].comments=[{owner:'leo',text:'Проверю на сборке с обновлёнными воротами.',at:now-900000}];
 tasks[1].links=['map-file'];
 return {format:'dreamteam-local',version:1,projects:[{id:'base',title:'Оборона базы',description:'Кооперативная стратегия · Разработка игры',tone:'lime'},{id:'tools',title:'Инструменты студии',description:'Внутренние инструменты команды',tone:'violet'}],
 folders:[{id:folder,project:'base',title:'Ночная волна',sprint:'Спринт 04'},{id:'studio',project:'tools',title:'Общее',sprint:'Спринт 01'}],
 tasks,notes:[{id:'gate-note',folder,title:'Северный вход',body:'Оставляем один проход через ворота. План укреплений и решение команды — в связях.',x:58,y:52,color:'mint',links:['map-file']},{id:'light-note',folder,title:'Свет на башне',body:'Тёплый свет в окнах помогает найти форпост даже в сумерках.',x:375,y:154,color:'violet',links:['art-file']}],
 events:[{id:'playtest',folder,title:'Плейтест ночной волны',day:nearDay(1),time:'19:00',body:'Прогоняем три волны и записываем наблюдения.',remind:10,links:['task-12']},{id:'art-review',folder,title:'Просмотр концепт-арта',day:nearDay(3),time:'16:30',body:'',remind:0,links:['art-file']}],
 messages:[{id:'hello-msg',folder,owner:'max',body:'Собрал задачи на ночную волну. Макеты и план укреплений уже в папке проекта.',at:now-5400000,links:['task-24']},{id:'decision-msg',folder,owner:'anya',body:'Утвердили вариант Б для северного входа. Башня остаётся справа от ворот.',at:now-3600000,links:[]}],
 files:[{id:'map-file',folder,title:'План северного входа.png',mime:'image/png',asset:'plan',links:['decision-msg']},{id:'art-file',folder,title:'Форпост в сумерках.png',mime:'image/png',asset:'night',links:['light-note']} ]};
}
function lookup(db,id){for(const [type,key] of Object.entries(collections)){const item=db[key].find(x=>x.id===id);if(item)return {type,item};}return null;}
function validModel(db){
 const str=v=>typeof v==='string', arr=Array.isArray, num=Number.isFinite,ids=new Set();
 const owned=v=>people.some(p=>p.id===v),day=v=>str(v)&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&isoDay(new Date(v+'T12:00:00'))===v;
 if(!db||db.format!=='dreamteam-local'||db.version!==1)return false;
 for(const key of ['projects','folders',...Object.values(collections)]){
   if(!arr(db[key])||db[key].length>20000)return false;
   for(const x of db[key]){
     if(!x||!str(x.id)||!(/^[a-zA-Z0-9_-]{1,100}$/).test(x.id)||ids.has(x.id))return false;
     ids.add(x.id);if(key!=='messages'&&(!str(x.title)||!x.title.trim()))return false;
   }
 }
 const ps=new Set(db.projects.map(x=>x.id)),fs=new Set(db.folders.map(x=>x.id));
 if(!ps.size||db.projects.some(x=>!str(x.description)||!db.folders.some(f=>f.project===x.id))||db.folders.some(f=>!ps.has(f.project)||!str(f.sprint)))return false;
 for(const key of Object.values(collections))for(const x of db[key])if(!fs.has(x.folder)||!arr(x.links)||x.links.some(id=>!str(id)))return false;
 if(db.tasks.some(t=>!Number.isSafeInteger(t.no)||t.no<1||!Object.hasOwn(tags,t.tag)||!owned(t.owner)||!stages.some(s=>s.id===t.stage)||!str(t.body)||!(t.due===''||day(t.due))||!arr(t.checks)||t.checks.some(x=>!x||!str(x.text)||typeof x.done!=='boolean')||!arr(t.comments)||t.comments.some(x=>!x||!owned(x.owner)||!str(x.text)||!num(x.at))))return false;
 if(db.notes.some(n=>!str(n.body)||!num(n.x)||!num(n.y)||!['mint','violet','peach'].includes(n.color)))return false;
 if(db.events.some(e=>!day(e.day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)||!str(e.body)||![0,5,10,30,60].includes(e.remind)))return false;
 if(db.messages.some(m=>!str(m.body)||!owned(m.owner)||!num(m.at)))return false;
 return db.files.every(f=>str(f.mime)&&(Object.hasOwn(assetPaths,f.asset)||(Number.isSafeInteger(f.size)&&f.size>=0&&str(f.base64)&&f.base64.length===4*Math.ceil(f.size/3)&&/^[A-Za-z0-9+/]*={0,2}$/.test(f.base64))));
}
function moveTask(db,id,stage,beforeId){
 const index=db.tasks.findIndex(t=>t.id===id);
 if(index<0||!stages.some(s=>s.id===stage)||beforeId===id)return;
 const [card]=db.tasks.splice(index,1);
 card.stage=stage;
 card.posRev=(card.posRev||0)+1;
 const dest=db.tasks.findIndex(t=>t.id===beforeId&&t.stage===stage&&t.folder===card.folder);
 if(dest<0)db.tasks.push(card);else db.tasks.splice(dest,0,card);
}
