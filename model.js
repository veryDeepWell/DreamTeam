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
const moduleNames={kanban:'Канбан',canvas:'Доска',calendar:'Календарь',chat:'Чат',files:'Файлы',mine:'Мои задачи',graph:'Граф ТЗ',documents:'Документы'};
const viewIcons={kanban:'board',canvas:'canvas',calendar:'calendar',chat:'chat',files:'folder',mine:'mine',graph:'graph',documents:'file'};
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
     if(!validLifeMetadata(x))return false;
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
 if(!validDocuments(db))return false;
 if(db.settings!==undefined&&(!db.settings||typeof db.settings!=='object'||Array.isArray(db.settings)||db.settings.trashRetentionDays!==undefined&&(!Number.isInteger(db.settings.trashRetentionDays)||db.settings.trashRetentionDays<0||db.settings.trashRetentionDays>365)))return false;
 if(db.folders.some(f=>f.canvasViewport!==undefined&&(!f.canvasViewport||!num(f.canvasViewport.x)||!num(f.canvasViewport.y)||!num(f.canvasViewport.zoom)||f.canvasViewport.zoom<.15||f.canvasViewport.zoom>3)))return false;
 return db.files.every(f=>str(f.mime)&&(Object.hasOwn(assetPaths,f.asset)||(Number.isSafeInteger(f.size)&&f.size>=0&&str(f.base64)&&f.base64.length===4*Math.ceil(f.size/3)&&/^[A-Za-z0-9+/]*={0,2}$/.test(f.base64))));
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
 return model.documents.every(d=>Number.isSafeInteger(d.revision)&&d.revision>0&&Number.isFinite(d.createdAt)&&Number.isFinite(d.updatedAt)&&model.people.some(p=>p.id===d.owner)&&Array.isArray(d.tags)&&d.tags.length<=30&&d.tags.every(t=>typeof t==='string'&&t.trim()&&t.length<=80)&&new Set(d.tags).size===d.tags.length&&Array.isArray(d.blocks)&&d.blocks.length<=2000&&new Set(d.blocks.map(b=>b?.id)).size===d.blocks.length&&d.blocks.every(b=>b&&typeof b.id==='string'&&/^[-a-zA-Z0-9_]{1,100}$/.test(b.id)&&Object.hasOwn(documentBlockTypes,b.kind)&&typeof b.text==='string'&&b.text.length<=200000&&(b.kind!=='check'||typeof b.checked==='boolean'))&&d.blocks.reduce((n,b)=>n+b.text.length,0)<=1000000);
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
 for(const b of item.blocks||[]){if(b.kind==='code')continue;for(const m of b.text.replace(/`[^`]*`/g,'').matchAll(/!?\[\[([^\]\n]+)\]\]/g)){const ref=resolveWiki(model,m[1].split('|')[0],item.folder);if(ref)ids.add(ref.item.id);}}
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
function commitDocument(model,draft,expectedRevision){
 const old=model.documents.find(d=>d.id===draft.id);
 if(old)requireActive(old);
 if(old&&old.folder!==draft.folder)throw Error('Документ перемещён в другую папку. Откройте редактор заново.');
 if(expectedRevision&&!old)throw Error('Документ удалён в другой вкладке. Черновик остался в редакторе.');
 if(old&&old.revision!==expectedRevision)throw Error('Документ изменён в другой вкладке. Сравните сохранённый текст с черновиком перед повторной записью.');
 const now=Date.now(),item={...old,...structuredClone(draft),links:old?.links||draft.links||[],revision:(old?.revision||0)+1,createdAt:old?.createdAt||now,updatedAt:now};
 delete item.expectedRevision;
 if(old)for(const key of ['archivedAt','deletedAt','lifecycleRev']){delete item[key];if(old[key]!==undefined)item[key]=old[key];}
 if(old)Object.assign(old,item);else model.documents.push(item);
 return item;
}
function validLifeMetadata(item){return ['archivedAt','deletedAt'].every(k=>item[k]===undefined||Number.isFinite(item[k])&&item[k]>0&&Number.isFinite(new Date(item[k]).getTime()))&&(item.lifecycleRev===undefined||Number.isSafeInteger(item.lifecycleRev)&&item.lifecycleRev>=0);}
function isActive(item){return Boolean(item&&!item.archivedAt&&!item.deletedAt);}
function requireActive(item){if(!item)throw Error('Объект больше не существует.');if(!isActive(item))throw Error(item.deletedAt?'Объект в корзине. Восстановите его перед изменением.':'Объект в архиве. Верните его в работу перед изменением.');return item;}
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
function moveWorkspaceObject(model,id,targetFolder,stage,expected){
 const ref=lookup(model,id),target=model.folders.find(f=>f.id===targetFolder);if(!ref||!target)throw Error('Объект или папка недоступны.');
 const item=ref.item,source=model.folders.find(f=>f.id===item.folder);
 if(item.deletedAt)throw Error('Сначала восстановите объект из корзины.');
 if(expected!==undefined&&(item.lifecycleRev||0)!==expected)throw Error('Объект уже перемещён или изменил состояние. Откройте окно переноса заново.');
 if(source.id===target.id)return item;
 if(ref.type==='task'&&!boardStages(target).some(s=>s.id===stage))throw Error('Выберите столбец целевого канбана.');
 const definitionsToAdd=[],remap=[];
 for(const key of Object.keys(item).filter(propertyKey)){
  const definition=definitions(source,ref.type).find(d=>d.id===key);if(!definition)throw Error('Не найдено описание пользовательского поля.');
  const existing=definitions(target,ref.type).find(d=>d.id===key);
  const compatible=existing&&existing.kind===definition.kind&&(existing.kind!=='choice'||JSON.stringify(existing.options)===JSON.stringify(definition.options));
  if(compatible)continue;
  const newKey=existing?'prop_'+uid():key;
  definitionsToAdd.push({...structuredClone(definition),id:newKey,active:true,visible:false});if(newKey!==key)remap.push([key,newKey]);
 }
 if(definitionsToAdd.length){target.fields??={};target.fields[ref.type]??=[];target.fields[ref.type].push(...definitionsToAdd);}
 for(const doc of model.documents){let changed=false;for(const b of doc.blocks)if(b.kind!=='code')b.text=b.text.replace(/`[^`]*`|!?\[\[([^\]\n]+)\]\]/g,(token,inside)=>{if(!inside)return token;const [key,...label]=inside.split('|'),r=resolveWiki(model,key,doc.folder);if(!r||(doc.id!==id&&r.item.id!==id)||key.split('#')[0]===r.item.id)return token;changed=true;return (token.startsWith('!')?'!':'')+'[['+r.item.id+(r.anchor?'#'+r.anchor:'')+'|'+(label.join('|')||r.item.title||key)+']]';});if(changed&&doc.id!==id){doc.revision++;doc.updatedAt=Date.now();}}
 for(const [oldKey,newKey] of remap){item[newKey]=item[oldKey];delete item[oldKey];}
 item.folder=target.id;item.lifecycleRev=(item.lifecycleRev||0)+1;
 if(ref.type==='task'){item.stage=stage;item.posRev=(item.posRev||0)+1;const index=model.tasks.indexOf(item);model.tasks.splice(index,1);const first=model.tasks.findIndex(t=>t.folder===target.id&&t.stage===stage);if(first<0)model.tasks.push(item);else model.tasks.splice(first,0,item);}
 if(ref.type==='document'){item.revision++;item.updatedAt=Date.now();}
 return item;
}
