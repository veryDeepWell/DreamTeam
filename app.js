'use strict';
const $=s=>document.querySelector(s), dlg=$('#dialog');
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const person=id=>db.people.find(p=>p.id===id)||db.people[0];
const avatar=(id,small=false)=>{const p=person(id);return `<span title="${e(p.name)}" class="avatar ${p.tone} ${small?'sm':''}">${e(p.initials)}</span>`;};
const btn=(a,ico,label,cls='',data='')=>`<button type="button" class="btn ${cls}" data-act="${a}" ${data}>${ico?icon(ico,16):''}${e(label)}</button>`;
const tool=(a,ico,label,data='')=>`<button type="button" class="tool" data-act="${a}" aria-label="${e(label)}" title="${e(label)}" ${data}>${icon(ico,16)}</button>`;
const did=id=>`data-id="${e(id)}"`;
const shortDate=d=>d?new Date(d+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short'}).replace('.',''):'';
const clock=t=>new Date(t).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const dayName=t=>new Date(t).toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
const taskCode=t=>'DT-'+String(t.no).padStart(3,'0');
const labelOf=x=>x.title||x.body.slice(0,75);
const empty=(ico,title,text)=>`<div class="empty">${icon(ico,30)}<strong>${e(title)}</strong><span>${e(text)}</span></div>`;
let db=seed(), volatile=false, damaged=false, currentUser='self';
try{const raw=localStorage.getItem(STORAGE_KEY);if(raw){const previous=JSON.parse(raw),saved=upgradeWorkspace(previous,true);if(!validModel(saved))throw Error('format');db=saved;if(previous.version!==3)localStorage.setItem(STORAGE_KEY,JSON.stringify(packWorkspace(saved)));}else localStorage.setItem(STORAGE_KEY,JSON.stringify(packWorkspace(db)));}catch(err){if(['SecurityError','QuotaExceededError'].includes(err.name))volatile=true;else damaged=true;}
try{currentUser=person(sessionStorage.getItem('dt-profile')).id;}catch{}
let project,folder,view,objectId,objectAnchor='',month=new Date(new Date().getFullYear(),new Date().getMonth(),1),searchTerm='',filterOwner='',filterTag='',layout='board',mobileNav=false;
let dialogKind='',previewUrl='',toastTimer,lastFocus,dragged='',reminded=new Set(),closedFolders=new Set(),collapsed=false;
let propertyFilters = {};
let editBase = null;
let dragVersion = null;
const viewScroll = new Map();
let renderedView = '', sidebarScroll = 0;
function notify(msg) {
 if (dlg.open) {
  let notice = dlg.querySelector('.dialog-notice');
  if (!notice) {
   notice = document.createElement('div');
   notice.className = 'dialog-notice';
   notice.setAttribute('role', 'status');
   dlg.querySelector('.dialog-body').prepend(notice);
  }
  notice.textContent = msg;
  notice.scrollIntoView({block:'nearest'});
  return;
 }
 const el = $('#toast');
 el.textContent = msg;
 el.classList.add('show');
 clearTimeout(toastTimer);
 toastTimer = setTimeout(() => el.classList.remove('show'), 4200);
}
async function alter(fn,replacement=false){
 const write=()=>{
  try{
   if(damaged&&!replacement)throw Error('Сохранение заблокировано: импортируйте исправную копию пространства.');
   const raw=volatile||replacement?null:localStorage.getItem(STORAGE_KEY);
   const next=raw?upgradeWorkspace(JSON.parse(raw),true):structuredClone(db);
   if(replacement)for(const k of Object.keys(next))delete next[k];
   fn(next);if(!validModel(next))throw Error('Некорректные данные. Изменения не сохранены.');
   if(!volatile)localStorage.setItem(STORAGE_KEY,JSON.stringify(packWorkspace(next)));
   db=next;damaged=false;readRoute();return true;
  }catch(err){notify(err.name==='QuotaExceededError'?'Хранилище браузера заполнено. Выгрузите копию и удалите лишние файлы.':err.message);return false;}
 };
 return navigator.locks?.request&&!volatile?await navigator.locks.request(STORAGE_KEY,write):write();
}
function readRoute(){
 const [path,query='']=location.hash.replace(/^#/,'').split('?');
 const [,p,f,v,id]=path.split('/');objectAnchor=new URLSearchParams(query).get('anchor')||'';
 project=db.projects.find(x=>x.id===p)||db.projects[0];
 if(!project){folder=null;view='kanban';objectId='';return;}
 folder=db.folders.find(x=>x.id===f)||db.folders.find(x=>x.project===project.id);
 project=db.projects.find(x=>x.id===folder.project);
 view=Object.hasOwn(moduleNames,v)?v:'kanban';const ref=lookup(db,id);objectId=ref?id:'';
 if(ref){const actual=db.folders.find(f=>f.id===ref.item.folder);if(folder.id!==actual.id){filterOwner='';filterTag='';propertyFilters={};}folder=actual;project=db.projects.find(p=>p.id===actual.project);view=ref.type==='task'&&v==='mine'?'mine':typeView[ref.type];const canonical='#/'+project.id+'/'+folder.id+'/'+view+'/'+id+(objectAnchor?'?anchor='+encodeURIComponent(objectAnchor):'');if(location.hash!==canonical)history.replaceState(null,'',canonical);}
 if(!objectId&&!activeModules(folder).includes(view==='mine'?'kanban':view))view=activeModules(folder)[0];
}
function route(v=view,f=folder?.id,id='',replace=false,anchor=''){
 const dest=db.folders.find(x=>x.id===f);if(!dest)return;
 if(folder?.id!==f){filterOwner='';filterTag='';propertyFilters={};}
 const hash='#/'+dest.project+'/'+f+'/'+v+(id?'/'+id:'')+(anchor?'?anchor='+encodeURIComponent(anchor):'');
 mobileNav=false;
 if(replace){history.replaceState(null,'',hash);paintRoute();}
 else if(location.hash===hash)paintRoute();else location.hash=hash;
}
function openObject(id,anchor=''){const entry=lookup(db,id);if(entry)route(entry.type==='task'&&view==='mine'&&entry.item.folder===folder?.id?'mine':typeView[entry.type],entry.item.folder,id,false,anchor);else notify('Объект недоступен');}
function closeDialog(){if(dlg.open)dlg.close();dialogKind='';if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}}
function dismiss(){if(objectId&&['fields','field-form'].includes(dialogKind)){detail(objectId);return;}closeDialog();if(objectId)route(view,folder.id,'',true);else lastFocus?.focus?.();}
function modal(kind,title,content,wide=false){
 lastFocus=dlg.open?lastFocus:document.activeElement;
 if(dlg.open)dlg.close();if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}
 dialogKind=kind;dlg.className=wide?'wide':'';
 dlg.innerHTML=`<div class="dialog-top"><h2>${e(title)}</h2>${tool('dismiss','close','Закрыть')}</div><div class="dialog-body">${content}</div>`;
 dlg.showModal();
}
function paintRoute(){closeDialog();readRoute();render();if(objectId)detail(objectId);else if(project&&location.hash.split('?')[0].split('/')[4])modal('missing-object','Объект недоступен','<p class="muted">Объект удалён окончательно или отсутствует в этой копии пространства.</p>');}
function localStatus(){return damaged?'Ошибка данных':volatile?'Только этот сеанс':'Локальный режим';}
function navButton(v,name=moduleNames[v],tree=false){return `<button class="nav-item ${v===view?'selected':''} ${tree?'tree-item':''}" data-act="nav" data-view="${v}" ${v===view?'aria-current="page"':''}>${icon(viewIcons[v],16)}<span>${e(name)}</span>${v==='mine'?`<small>${db.tasks.filter(t=>isActive(t)&&t.owner===currentUser&&t.folder===folder.id).length}</small>`:''}</button>`;}
function sidebar(){
 const tree=db.projects.map(p=>{const active=p.id===project.id,folds=db.folders.filter(f=>f.project===p.id);
 return `<button class="nav-item project-row" data-act="project" ${did(p.id)}><span class="project-square ${p.tone==='violet'?'violet':'lime'}"></span><b>${e(p.title)}</b>${icon(active?'down':'chevron',13)}</button>${active?folds.map(f=>`<div class="subtree"><button class="nav-item folder-row" data-act="folder" ${did(f.id)}>${icon('folder',15)}<span>${e(f.title)}</span>${icon(f.id===folder.id&&!closedFolders.has(f.id)?'down':'chevron',12)}</button>${f.id===folder.id&&!closedFolders.has(f.id)?activeModules(f).map(v=>navButton(v,moduleNames[v],true)).join(''):''}</div>`).join(''):''}`;
 }).join('');
 return `<aside class="sidebar"><div class="brand"><img src="./assets/mark.svg" alt=""><b>DreamTeam</b></div><div class="side-scroll"><button class="workspace" data-act="team"><span class="workspace-icon">${icon("members",18)}</span><span><b>${e(db.teamName)}</b><small>Команда</small></span>${icon('down',13)}</button>
 <div class="side-label">Рабочее пространство</div>${activeModules(folder).includes('kanban')?navButton('mine'):''}${activeModules(folder).includes('calendar')?navButton('calendar'):''}${activeModules(folder).includes('files')?navButton('files','Файлы проекта'):''}
 <div class="side-label section-label">Проекты${tool('newproject','plus','Создать проект')}</div>${tree}
 <button class="add-folder" data-act="newfolder">${icon('plus',13)} Новая папка</button></div>
 <div class="side-bottom"><button class="nav-item" data-life-act="manager">${icon('trash',16)} Архив и корзина</button><button class="nav-item" data-act="transfer">${icon('exchange',16)} Импорт и экспорт</button><button class="profile" data-act="team">${avatar(currentUser)}<span><b>${e(person(currentUser).name)}</b><small>Локальный профиль</small></span>${icon('dots',16)}</button></div></aside>`;
}
function projectHeader(){
 const ts=scoped('tasks'),done=ts.filter(t=>t.stage==='done').length;
 return `<header class="topbar">${tool('sidebar','panel','Панель навигации')}<span class="top-divider"></span><div class="crumbs"><span>Проекты</span>${icon('chevron',12)}<span>${e(project.title)}</span>${icon('chevron',12)}<strong>${e(folder.title)}</strong></div><div class="top-actions"><button class="search-trigger" data-act="search">${icon('search',15)}<span>Поиск</span><kbd>Ctrl K</kbd></button></div></header>
 <section class="project-head"><div class="project-identity"><div class="project-art">${icon('box',31)}</div><div><h1>${e(project.title)}</h1><p>${e(project.description)}</p></div></div><button class="members" data-act="team" aria-label="Участники команды">${db.people.slice(0,4).map(p=>p.id).map(x=>avatar(x,true)).join('')}</button></section>
 <nav class="tabs" aria-label="Модули проекта">${activeModules(folder).map(v=>`<button class="tab ${view===v||v==='kanban'&&view==='mine'?'active':''}" data-act="nav" data-view="${v}">${icon(viewIcons[v],16)}${moduleNames[v]}</button>`).join('')}${btn('modules','grid','Разделы','module-settings')}</nav>
 <div class="content" id="content">${bodyView()}</div><footer><span><i class="status-light"></i>${localStatus()}</span><span>${icon('folder',13)} ${e(folder.title)}</span><span class="footer-progress" ${ts.length&&activeModules(folder).includes("kanban")?"":"hidden"}>${done} из ${ts.length} задач завершено <i><b style="width:${ts.length?done*100/ts.length:0}%"></b></i></span></footer>`;
}
function render(){
 const previousContent=$('#content'), previousSidebar=$('.side-scroll');
 if(previousContent&&renderedView)viewScroll.set(renderedView,{top:previousContent.scrollTop,left:previousContent.scrollLeft});
 if(previousSidebar)sidebarScroll=previousSidebar.scrollTop;
 renderedView=folder?folder.id+'/'+view+'/'+layout:'';
 if(!project){
  $('#app').className='start-screen';
  $('#app').innerHTML=`<section class="first-project"><div class="brand"><img src="./assets/mark.svg" alt=""><b>DreamTeam</b></div><h1>Первый проект</h1><form id="editor" data-type="project"><label>Название проекта<input name="title" maxlength="200" required autocomplete="off"></label><button type="submit" class="btn primary">Создать проект</button></form>${btn('transfer','exchange','Импорт и экспорт')}</section>`;
  document.title='DreamTeam';return;
 }
 currentUser=person(currentUser).id;
 $('#app').className=(mobileNav?'nav-open ':'')+(collapsed?'collapsed':'');
 $('#app').innerHTML=sidebar()+`<button class="scrim" data-act="sidebar" aria-label="Закрыть меню"></button><main>${projectHeader()}</main>`;
 const position=viewScroll.get(renderedView);
 if(position){$('#content').scrollTop=position.top;$('#content').scrollLeft=position.left;}
 $('.side-scroll').scrollTop=sidebarScroll;
 if(view==='canvas')paintCanvas();
 document.title=moduleNames[view]+' · '+project.title+' — DreamTeam';
}
function scoped(key){return db[key].filter(x=>x.folder===folder.id&&isActive(x));}
function boardTasks(){
 const custom=enabledFields(folder,'task').filter(d=>propertyKey(d.id)&&propertyFilters[d.id]);
 return scoped('tasks').filter(t=>(view!=='mine'||t.owner===currentUser)
  &&(!hasField('task','owner')||!filterOwner||t.owner===filterOwner)
  &&(!hasField('task','tag')||!filterTag||t.tag===filterTag)
  &&custom.every(d=>t[d.id]===propertyFilters[d.id]));
}
function card(t){
 return `<article class="task ${t.stage==='done'?'completed':''}" draggable="true" data-card="${t.id}"><button class="card-open" data-act="open" ${did(t.id)}><h3>${e(t.title)}</h3>${fieldSummary('task',t)}</button></article>`;
}
function boards(){
 const ts=boardTasks();const filters=Boolean(filterOwner||filterTag||Object.keys(propertyFilters).length);
 const toggle=`<div class="switch">${['board','list'].map(l=>`<button title="${l==='board'?'Колонки':'Список'}" aria-label="${l==='board'?'Колонки':'Список'}" aria-pressed="${layout===l}" data-act="layout" data-layout="${l}" class="${layout===l?'on':''}">${icon(l,15)}</button>`).join('')}</div>`;
 const toolbar=`<div class="toolbar"><div class="section-title"><span class="section-icon">${icon('sprint',17)}</span><h2>${e(view==='mine'?'Мои задачи':folder.sprint)}</h2><span class="quantity">${ts.length}</span></div><div class="actions">${toggle}${fieldsButton()}${enabledFields(folder,'task').some(d=>d.id==='owner'||d.id==='tag'||propertyKey(d.id))?btn('filter','filter',filters?'Фильтр •':'Фильтр',filters?'filtered':''):''}${btn('newstage','plus','Столбец')}${btn('newtask','plus','Задача','primary')}</div></div>`;
 if(layout==='list')return toolbar+(ts.length?`<div class="list-panel">${ts.map(t=>`<button class="list-row" data-act="open" ${did(t.id)}><b>${e(t.title)}</b>${fieldSummary("task",t)}</button>`).join('')}</div>`:empty('mine','Задач пока нет','Создайте задачу или измените фильтр.'));
 return toolbar+`<div class="kanban">${boardStages(folder).map(s=>{const cards=ts.filter(t=>t.stage===s.id);return `<section class="lane" data-lane="${s.id}"><div class="lane-head"><span class="stage-icon ${s.tone}">${icon(s.icon,16)}</span><h3>${e(s.name)}</h3><span class="lane-count">${cards.length}</span>${tool('newtask','plus','Добавить в «'+s.name+'»',`data-stage="${s.id}"`)}</div><div class="lane-items">${cards.map(card).join('')}</div><button class="lane-add" data-act="newtask" data-stage="${s.id}">${icon('plus',14)} Добавить задачу</button></section>`;}).join('')}</div>`;
}
function heading(title,actions,ico,count){return `<div class="toolbar"><div class="section-title"><span class="section-icon">${icon(ico,17)}</span><h2>${e(title)}</h2>${count===undefined?'':`<span class="quantity">${count}</span>`}</div><div class="actions">${fieldsButton()}${actions}</div></div>`;}
function calendarView(){
 const first=new Date(month.getFullYear(),month.getMonth(),1), start=new Date(first);start.setDate(1-(first.getDay()+6)%7);
 const cells=[],events=scoped('events'),tasks=scoped('tasks');
 const days=Math.ceil(((first.getDay()+6)%7+new Date(first.getFullYear(),first.getMonth()+1,0).getDate())/7)*7;
 for(let i=0;i<days;i++){
  const d=new Date(start);d.setDate(start.getDate()+i);const date=isoDay(d);
  const items=[...events.filter(x=>x.day===date).map(x=>[x,'event','']),...tasks.filter(x=>x.due===date&&x.stage!=='done').map(x=>[x,'task',''])];
  cells.push(`<div class="day ${d.getMonth()!==month.getMonth()?'outside':''}"><button class="day-num ${date===nearDay(0)?'today':''}" data-act="newevent" data-day="${date}" title="Создать событие">${d.getDate()}</button>${items.map(([x,type,prefix])=>`<button class="cal-chip ${type}" data-act="open" ${did(x.id)} title="${e(x.title)}">${e(prefix+x.title)}${fieldSummary(type,x)}</button>`).join('')}</div>`);
 }
 const actions=tool('prevmonth','back','Предыдущий месяц')+btn('today','','Сегодня')+tool('nextmonth','arrow','Следующий месяц')+btn('newevent','plus','Событие','primary');
 return heading(month.toLocaleDateString('ru-RU',{month:'long',year:'numeric'}),actions,'calendar')+`<div class="calendar-scroll"><div class="calendar">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<div class="weekday">'+d+'</div>').join('')}${cells.join('')}</div></div>`;
}
function bodyView(){
 if(view==='kanban'||view==='mine')return boards();
 if(view==='calendar')return calendarView();
 if(view==='graph')return graphView();
 if(view==='documents')return documentsView();
 if(view==='canvas')return canvasView();
 if(view==='chat'){
 const msgs=scoped('messages');
 return heading('Чат проекта','','chat',msgs.length)+`<div class="chat-panel"><div class="chat-messages">${msgs.length?msgs.map(m=>`<article class="message" id="msg-${m.id}"><div><div class="message-by">${fieldSummary('message',m)}${tool('open','dots','Открыть сообщение',did(m.id))}</div><p>${e(m.body)}</p></div></article>`).join(''):empty('chat','Обсуждение ещё не началось','Отправьте первое сообщение в этот чат.')}</div><form id="chat-form" class="composer"><textarea name="body" aria-label="Сообщение" placeholder="Сообщение команде…" required maxlength="5000" rows="2"></textarea><button class="btn primary" aria-label="Отправить">${icon('send',17)}</button></form></div>`;
 }
 const files=scoped('files');
 return heading('Файлы проекта',btn('samples','file','Из образца')+btn('upload','upload','Загрузить','primary'),'folder',files.length)+`<p class="upload-limit">До 1,5 МБ на файл · Хранение в этом браузере</p><input type="file" multiple id="upload" hidden><div class="file-grid">${files.map(f=>`<button class="file-tile" data-act="open" ${did(f.id)}><div class="file-thumb">${Object.hasOwn(assetPaths,f.asset)?`<img src="${assetPaths[f.asset]}" alt="">`:icon('file',40)}</div><strong>${e(f.title)}</strong>${fieldSummary("file",f)}</button>`).join('')}</div>${files.length?'':empty('folder','Папка пока пуста','Загрузите файлы с устройства.')}`;
}
function linksHtml(ids){return ids.map(id=>{const r=lookup(db,id);return r?`<button class="related ${r.item.deletedAt?'is-deleted':''}" data-act="open" ${did(id)}>${icon(viewIcons[typeView[r.type]],14)}<span>${e(labelOf(r.item))}</span>${lifeBadge(r.item)}${icon('chevron',12)}</button>`:'<span class="related muted">Объект удалён или недоступен</span>';}).join('');}
const input=(name,title,value='',type='text',required=false)=>`<label>${title}<input type="${type}" name="${name}" value="${e(value)}" ${required?'required':''} ${type==='text'?'maxlength="200"':''}></label>`;
const textarea=(name,title,value='')=>`<label>${title}<textarea name="${name}" rows="3" maxlength="10000">${e(value)}</textarea></label>`;
const option=(value,label,selected)=>`<option value="${e(value)}" ${value===selected?'selected':''}>${e(label)}</option>`;
const select=(name,title,options,selected)=>`<label>${title}<select name="${name}">${options.map(([id,label])=>option(id,label,selected)).join('')}</select></label>`;
const saveBar=(label='Сохранить')=>`<div class="form-actions">${btn('dismiss','','Отмена')}<button class="btn primary" type="submit">${e(label)}</button></div>`;
function editor(type,id='',extras={}){
 const entry=id?lookup(db,id):null,t=entry?.item||{};
 editBase = id ? {original:{...t}, expected:{...t}} : null;
 let fields=input('title','Название',t.title,'text',true);
 if(type==='task'){
  fields+=select('stage','Колонка',boardStages(folder).map(s=>[s.id,s.name]),t.stage||extras.stage||boardStages(folder)[0].id);
  if(hasField(type,'owner'))fields+=select('owner','Исполнитель',[['','Не назначен'],...db.people.map(p=>[p.id,p.name])],t.owner||(view==='mine'&&!id?currentUser:''));
  if(hasField(type,'tag'))fields+=input('tag','Категория',t.tag);
  if(hasField(type,'due'))fields+=input('due','Срок',t.due,'date');
  if(hasField(type,'body'))fields+=textarea('body','Описание',t.body);
  if(hasField(type,'cover')){
   const images=db.files.filter(f=>f.id===t.cover||f.folder===folder.id&&isActive(f)&&coverSource(f.id));
   fields+=select('cover','Обложка',[['','Без обложки'],...(Object.hasOwn(assetPaths,t.cover)?[[t.cover,'Текущая обложка']]:[]),...images.map(f=>[f.id,f.title])],t.cover||'');
  }
 }
 if(type==='message')fields=textarea('body','Сообщение',t.body);
 if(type==='file')fields=input('title','Название файла',t.title,'text',true);
 if(type==='event'){
  fields+=input('day','Дата',t.day||extras.day||nearDay(0),'date',true);
  if(hasField(type,'time')||hasField(type,'remind'))fields+=input('time','Время',t.time||'12:00','time',true);
  if(hasField(type,'body'))fields+=textarea('body','Описание',t.body);
  if(hasField(type,'remind'))fields+=select('remind','Уведомление',[['0','Без напоминания'],['5','За 5 минут'],['10','За 10 минут'],['30','За 30 минут'],['60','За час']],String(t.remind||0));
 }
 if(type==='note')fields+=textarea('body','Текст',t.body)+select('color','Цвет',[['mint','Мятный'],['violet','Сиреневый'],['peach','Песочный']],t.color||'mint');
 if(type==='project')fields+=input('description','Описание проекта');
 if(type==='folder')fields+=input('sprint','Название канбана','Канбан','text',true);
 if(Object.hasOwn(collections,type))fields+=customInputs(type,t);
 const names={task:'Новая задача',note:'Новая заметка',event:'Новое событие',project:'Новый проект',folder:'Новая папка'};
 modal('editor',id?'Редактирование':names[type],`<form id="editor" data-type="${type}" ${did(id)}>${fields}${saveBar(id?'Сохранить':'Создать')}</form>`);
 dlg.querySelector('input')?.focus();
}
function fileBlob(f){
 const bytes=Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0));
 return new Blob([bytes],{type:f.mime||'application/octet-stream'});
}
function preview(f){
 const src=Object.hasOwn(assetPaths,f.asset)?assetPaths[f.asset]:(previewUrl=URL.createObjectURL(fileBlob(f)));
 let html='';
 if(/^image\/(png|jpeg|webp|gif|avif|bmp|x-icon)$/i.test(f.mime))html=`<img class="preview-image" src="${src}" alt="${e(f.title)}">`;
 else if(f.mime==='application/pdf')html=`<iframe class="pdf" title="Просмотр PDF" src="${src}"></iframe>`;
 else if(/^(audio|video)\/[a-z0-9.+-]+$/i.test(f.mime)){const tag=f.mime.startsWith('audio/')?'audio':'video';html=`<${tag} controls src="${src}"></${tag}>`;}
 else if(/^text\//.test(f.mime)||/\.(txt|md|csv|json)$/i.test(f.title)){const bytes=Uint8Array.from(atob(f.base64||''),c=>c.charCodeAt(0)),text=new TextDecoder().decode(bytes.slice(0,200000));html=(bytes.length>200000?'<p class="muted">Предпросмотр первых 200 КБ. Полное содержимое доступно в оригинале.</p>':'')+(/\.md$/i.test(f.title)?`<div class="doc-reader markdown-preview">${documentBlocksHtml(markdownBlocks(text),{id:'',folder:f.folder},false)}</div>`:`<pre class="text-preview">${e(text)}</pre>`);}
 else html='<p class="muted">Для этого формата доступно скачивание оригинала.</p>';
 return html+`<a class="btn" download="${e(f.title)}" href="${src}">${icon('download',15)}Скачать оригинал</a>`;
}
function detail(id){
 const ref=lookup(db,id);if(!ref)return;const {type,item:t}=ref;
 if(t.deletedAt){deletedObjectDetail(id);return;}
 let content=lifeStateBanner(t);
 content+=fieldSummary(type,t,false);
 if((type==='note'||type==='message')&&t.body)content+=`<p class="description">${e(t.body)}</p>`;
 if(type==='task')content+=`<label class="card-stage">Столбец<select data-card-stage="${e(id)}" data-revision="${t.posRev||0}" ${isActive(t)?'':'disabled'}>${boardStages(folder).map(s=>option(s.id,s.name,t.stage)).join('')}</select></label>`;
 if(type==='event')content+=`<p class="assigned">${shortDate(t.day)}</p>`;
 if(type==='file')content+='<section id="file-preview"></section>';
 if(type==='document')content+=documentDetailHtml(t);
 const back=[];for(const key of Object.values(collections))for(const x of db[key])if(!x.deletedAt&&x.id!==id&&objectLinks(db,x).includes(id))back.push(x.id);
 content+=`<div class="detail-tools">${fieldsButton()}${isActive(t)?btn('edit','edit','Изменить','',did(id)):''}${btn('copylink','link','Скопировать ссылку','',did(id))}${lifeObjectTools(id)}</div>`;
 if(type==='task'&&hasField(type,'checks'))content+=`<section class="detail-section"><h3>Чек-лист</h3>${t.checks.map((c,i)=>`<label class="check"><input type="checkbox" data-act="check" ${did(id)} data-index="${i}" ${c.done?'checked':''}>${e(c.text)}</label>`).join('')}<form class="inline-form" data-extra="check" ${did(id)}><input name="text" required maxlength="250" aria-label="Новый пункт" placeholder="Новый пункт"><button class="btn">${icon('plus',14)}</button></form></section>`;
 content+=`<section class="detail-section"><div class="detail-heading"><h3>Связи</h3>${btn('addlink','plus','Связать','',did(id))}</div>${linksHtml(objectLinks(db,t))||'<small class="muted">Исходящих ссылок пока нет.</small>'}${back.length?'<h4>На этот объект ссылаются</h4>'+linksHtml(back):''}</section>`;
 if(type==='task'&&hasField(type,'comments'))content+=`<section class="detail-section"><h3>Комментарии</h3>${t.comments.map(c=>`<p class="comment"><b>${e(person(c.owner).name)}</b> ${e(c.text)}</p>`).join('')}<form class="inline-form" data-extra="comment" ${did(id)}><input required maxlength="2000" name="text" placeholder="Добавить комментарий" aria-label="Комментарий"><button class="btn">${icon('send',14)}</button></form></section>`;
 modal('detail',t.title||'Сообщение',content,type==='file'||type==='document');
 if(type==='file')$('#file-preview').innerHTML=preview(t)+(editableFormat(t.title)&&typeof t.base64==='string'?btn('edit-content','edit','Редактировать содержимое','',did(t.id)):'')+(/\.md$/i.test(t.title)&&typeof t.base64==='string'?`<button class="btn" data-doc-act="from-file" ${did(t.id)}>Создать документ из Markdown</button>`:'');
 if(type==='document'&&objectAnchor)jumpDocumentBlock(objectAnchor);
 if(t.archivedAt){dlg.querySelectorAll('[data-act="check"],[data-doc-act="check"],[data-act="addlink"]').forEach(el=>el.disabled=true);dlg.querySelectorAll('form[data-extra],[data-act="edit-content"]').forEach(el=>el.remove());}
}
function searchModal(source=''){
 searchTerm='';modal(source?'link':'search',source?'Связать с объектом':'Поиск по пространству',`<label class="search-input">${icon('search',18)}<input id="query" placeholder="Название, текст или DT-номер" autocomplete="off"></label><label class="search-archived check"><input type="checkbox" id="search-archive">Искать также в архиве</label><div id="results" data-source="${e(source)}"></div>`);
 updateSearch();$('#query').focus();
}
function updateSearch(){
 const root=$('#results');if(!root)return;const src=root.dataset.source;
 const source=src&&lookup(db,src);const term=searchTerm.trim().toLocaleLowerCase('ru');
 const rows=[];
 for(const [type,key] of Object.entries(collections))for(const t of db[key]){
  if(t.deletedAt||t.archivedAt&&!$('#search-archive')?.checked)continue;
  if(src&&(t.id===src||source&&objectLinks(db,source.item).includes(t.id)))continue;
  if(![objectText(t),...Object.entries(t).filter(([id])=>propertyKey(id)).map(([,v])=>v),type==='task'?taskCode(t):''].join(' ').toLowerCase().includes(term))continue;
  const f=db.folders.find(f=>f.id===t.folder);
  const anchor=!src&&type==='document'&&term?t.blocks.find(b=>b.text.toLocaleLowerCase('ru').includes(term))?.id||'':'';
  rows.push(`<button class="result" data-act="${src?'linkto':'open'}" ${did(t.id)} data-anchor="${e(anchor)}" data-source="${e(src)}">${icon(viewIcons[typeView[type]],17)}<span><b>${e(labelOf(t))}</b><small>${typeLabel[type]} · ${e(f.title)}</small></span>${icon('chevron',14)}</button>`);
 }
 root.innerHTML=rows.slice(0,70).join('')||'<p class="muted">Ничего не найдено.</p>';
}
function initials(name){return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();}
function showTeam(){
 modal('team',db.teamName,`<form id="workspace-settings">${input('teamName','Пространство',db.teamName,'text',true)}${input('projectName','Проект',project.title,'text',true)}${input('folderName','Папка',folder.title,'text',true)}${input('profileName','Моё имя',person(currentUser).name,'text',true)}<button class="btn">Сохранить</button></form><div class="result-list">${db.people.map(p=>`<button class="result" data-act="profile" ${did(p.id)}>${avatar(p.id)}<span>${e(p.name)}</span>${p.id===currentUser?icon('check',17):''}</button>`).join('')}</div><form class="inline-form" id="add-person"><input name="name" aria-label="Имя участника" placeholder="Имя участника" maxlength="100" required><button class="btn">Добавить</button></form>`);
}
function showTransfer(){
 modal('transfer','Импорт и экспорт',`<p class="muted">Копия JSON включает все проекты, связи, сообщения и загруженные файлы. Её можно открыть в другом браузере с DreamTeam.</p><div class="transfer-row"><span>${icon('download',20)} Экспорт пространства</span>${btn('export','','Скачать JSON')}</div><div class="transfer-row"><span>${icon('upload',20)} Восстановление из копии</span>${btn('import','','Выбрать файл')}</div><p><a href="./examples/kanban-workspace.json" download>Скачать образец канбана в формате DreamTeam</a></p><input id="import-file" type="file" accept=".json,application/json" hidden>`);
}
let pendingImport=null;
async function recordAction(type,data,id){
 const f=folder?.id, targetId=id||uid(), newFolderId=uid();
 const ok=await alter(d=>{
  if(type==='project'){d.projects.push({id:targetId,title:data.title,description:data.description||'',tone:'violet'});d.folders.push({id:newFolderId,project:targetId,title:'Общее',sprint:'Канбан'});return;}
  if(type==='folder'){d.folders.push({id:targetId,project:project.id,title:data.title,sprint:data.sprint});return;}
  const old=id?lookup(d,id)?.item:null;if(id&&!old)throw Error('Объект уже удалён.');
  if(old){requireActive(old);if(old.folder!==editBase.expected.folder||(old.lifecycleRev||0)!==(editBase.expected.lifecycleRev||0))throw Error('Объект перемещён или изменил состояние. Откройте редактор заново.');}
  if (type === 'event' && 'remind' in data) data.remind = Number(data.remind);
  for(const [key,value] of Object.entries(data))if(propertyKey(key)){
   const def=enabledFields(d.folders.find(x=>x.id===f),type).find(v=>v.id===key);
   if(!def||!validValue(def,value))throw Error('Проверьте значение поля '+(def?.name||key)+'.');
  }
  if (old) {
   const changes = Object.entries(data).filter(([key, value]) => value !== (editBase.original[key] ?? ''));
   const conflicts = changes.filter(([key, value]) => old[key] !== editBase.expected[key] && old[key] !== value);
   if (conflicts.length) {
    const names = {...Object.fromEntries(enabledFields(folder,type).map(d=>[d.id,d.name])),title:'Название',body:'Описание',stage:'Колонка',tag:'Категория',owner:'Исполнитель',due:'Срок',color:'Цвет',day:'Дата',time:'Время',remind:'Напоминание'};
    const details = conflicts.map(([key]) => {
     editBase.expected[key] = old[key];
     const current = key === 'stage' ? boardStages(d.folders.find(f=>f.id===old.folder)).find(s => s.id === old[key])?.name : key === 'owner' ? person(old[key]).name : old[key];
     return (names[key] || key) + ' — ' + String(current || 'пусто').slice(0,180);
    });
    dlg.querySelector('#editor button[type="submit"]').textContent = 'Применить мои правки';
    throw Error('В другой вкладке сохранены изменения. ' + details.join('. ') + '. Проверьте свой вариант перед повторным сохранением.');
   }
   const patch = Object.fromEntries(changes);
   if (type === 'task' && patch.stage && patch.stage !== old.stage) moveTask(d,id,patch.stage);
   Object.assign(old, patch);
   return;
  }
  if(type==='task'){
   d.tasks.push({id:targetId,folder:f,no:nextNumber(d),links:[],comments:[],checks:[],cover:'',owner:view==='mine'?currentUser:'',tag:'',due:'',body:'',...data});
  }else if(type==='note'){
   d.notes.push({id:targetId,folder:f,links:[],...canvasNewPosition(f),...data});
  }else if(type==='event'){d.events.push({id:targetId,folder:f,links:[],body:'',remind:0,time:'12:00',...data});}
 });
 if(!ok)return;closeDialog();
 if(type==='project'||type==='folder')route('kanban',type==='project'?newFolderId:targetId);
 else if(id)openObject(id);
 else{if(type==='event')month=new Date(data.day+'T12:00:00');route(type==='task'&&view==='mine'?'mine':typeView[type],f);}
 notify(id?'Изменения сохранены':'Создано');
}
async function uploadFiles(files){
 const targetFolder=folder.id;
 try{
  if([...files].some(f=>f.size>1500000))throw Error('Лимит локального прототипа — 1,5 МБ на файл.');
  if([...files].reduce((n,f)=>n+f.size,0)>3500000)throw Error('Для этой загрузки слишком много данных. Выберите меньше файлов.');
  const added=await Promise.all([...files].map(async f=>{
   const bytes=new Uint8Array(await f.arrayBuffer());let bin='';
   for(let i=0;i<bytes.length;i+=8192)bin+=String.fromCharCode(...bytes.subarray(i,i+8192));
   return {id:uid(),folder:targetFolder,title:f.name,mime:f.type||'application/octet-stream',size:f.size,base64:btoa(bin),links:[]};
  }));
  if(added.length&&await alter(d=>{d.files.push(...added);})){render();notify('Загружено файлов: '+added.length);}
 }catch(err){notify(err.message);}
}
function downloadJson(snapshot=packWorkspace(db)){
 const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='dreamteam-'+nearDay(0)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-act]');if(!b)return;
 const a=b.dataset.act,id=b.dataset.id;
 switch(a){
 case 'modules':moduleSettings();break;
 case 'fields':case 'new-field':case 'field-edit':case 'field-visible':case 'field-up':case 'field-down':case 'field-off':await fieldAction(a,id);break;
 case 'dismiss':dismiss();break;
 case 'sidebar':if(matchMedia('(max-width: 820px)').matches)mobileNav=!mobileNav;else collapsed=!collapsed;render();break;
 case 'nav':filterOwner='';filterTag='';propertyFilters={};route(b.dataset.view);break;
 case 'project':{const f=db.folders.find(x=>x.project===id);route('kanban',f.id);break;}
 case 'folder':if(id===folder.id){if(closedFolders.has(id))closedFolders.delete(id);else closedFolders.add(id);render();}else route('kanban',id);break;
 case 'newproject':editor('project');break;
 case 'newfolder':editor('folder');break;
 case 'newtask':editor('task','',{stage:b.dataset.stage});break;
 case 'newstage':modal('newstage','Новый столбец',`<form id="stage-form" data-folder="${folder.id}">${input('name','Название столбца','','text',true)}${saveBar('Добавить')}</form>`);break;
 case 'newnote':editor('note');break;
 case 'newevent':editor('event','',{day:b.dataset.day||isoDay(new Date(month.getFullYear(),month.getMonth(),Math.min(new Date().getDate(),new Date(month.getFullYear(),month.getMonth()+1,0).getDate())))});break;
 case 'prevmonth':case 'nextmonth':month=new Date(month.getFullYear(),month.getMonth()+(a==='prevmonth'?-1:1),1);render();break;
 case 'today':month=new Date();render();break;
 case 'layout':layout=b.dataset.layout;render();break;
 case 'open':openObject(id,b.dataset.anchor||'');break;
 case 'edit':if(!isActive(lookup(db,id)?.item)){notify('Сначала верните объект в работу.');break;}if(lookup(db,id).type==='document')documentEditor(id);else editor(lookup(db,id).type,id);break;
 case 'team':showTeam();break;
 case 'profile':currentUser=id;try{sessionStorage.setItem('dt-profile',id);}catch{}closeDialog();render();break;
 case 'search':searchModal();break;
 case 'addlink':searchModal(id);break;
 case 'linkto':{const src=b.dataset.source;if(await alter(d=>{const item=requireActive(lookup(d,src)?.item);if(!lookup(d,id)||lookup(d,id).item.deletedAt)throw Error('Объект недоступен');if(!item.links.includes(id))item.links.push(id);})){render();detail(src);notify('Связь добавлена');}break;}
 case 'filter':{
  let controls='';
  if(hasField('task','owner'))controls+=select('owner','Исполнитель',[['','Все участники'],...db.people.map(p=>[p.id,p.name])],filterOwner);
  if(hasField('task','tag'))controls+=select('tag','Категория',[['','Все категории'],...[...new Set(scoped('tasks').map(t=>t.tag).filter(Boolean))].map(v=>[v,v])],filterTag);
  for(const d of enabledFields(folder,'task').filter(d=>propertyKey(d.id))){
   const values=new Map(scoped('tasks').filter(t=>t[d.id]!==undefined&&t[d.id]!=='').map(t=>[t[d.id],fieldValue(d,t)]));
   controls+=select(d.id,e(d.name),[['','Все значения'],...values],propertyFilters[d.id]||'');
  }
  modal('filter','Фильтр задач',`<form id="filters">${controls}<div class="form-actions">${btn('clearfilters','','Сбросить')}<button class="btn primary">Применить</button></div></form>`);break;
 }
 case 'clearfilters':filterOwner='';filterTag='';propertyFilters={};closeDialog();render();break;
 case 'check':if(await alter(d=>{const c=requireActive(lookup(d,id)?.item).checks[Number(b.dataset.index)];if(c)c.done=b.checked;})){render();detail(id);}else b.checked=!b.checked;break;
 case 'copylink':{const t=lookup(db,id);const url=new URL(location.href);const f=db.folders.find(x=>x.id===t.item.folder);url.hash='/'+f.project+'/'+f.id+'/'+typeView[t.type]+'/'+id+(b.dataset.anchor?'?anchor='+encodeURIComponent(b.dataset.anchor):'');
 try{await navigator.clipboard.writeText(url.href);notify('Ссылка скопирована');}catch{modal('url','Ссылка на объект',input('url','Адрес в этом пространстве',url.href));dlg.querySelector('input').select();}break;}
 case 'remove':requestLifeAction('trash',[id]);break;
 case 'samples':chooseFileSample();break;
 case 'fill-sample':sampleEditor(fileSamples.find(sample=>sample.name===id));break;
 case 'edit-content':sampleEditor(null,lookup(db,id).item);break;
 case 'upload':$('#upload').click();break;
 case 'transfer':showTransfer();break;
 case 'export':exportModal();break;
 case 'import':$('#import-file').click();break;
 case 'confirmimport':if(pendingImport)resetCanvasState();if(pendingImport&&await alter(d=>Object.assign(d,pendingImport),true)){pendingImport=null;filterOwner='';filterTag='';propertyFilters={};graphStates.clear();documentDrafts.clear();viewScroll.clear();renderedView='';closeDialog();if(db.folders.length)route('kanban',db.folders[0].id,'',true);else paintRoute();notify('Пространство восстановлено');}break;
 }
});
document.addEventListener('submit',async ev=>{
 const f=ev.target;ev.preventDefault();if(f.dataset.busy)return;
 const data=Object.fromEntries(new FormData(f));for(const k in data)data[k]=String(data[k]).trim();
 if((f.id==='editor'&&f.dataset.type==='message'&&!data.body)||('title' in data&&!data.title)||('sprint' in data&&!data.sprint)||('text' in data&&!data.text)||(f.id==='chat-form'&&!data.body)){notify('Введите текст');return;}
 f.dataset.busy='1';
 try{
 if(f.id==='stage-form'){
  if(await alter(d=>addStage(d,f.dataset.folder,data.name))){closeDialog();render();notify('Столбец добавлен');}
 }
 if(f.id==='modules-form'){
  const selected=moduleKeys.filter(k=>data['module_'+k]);
  if(!selected.length){notify('Оставьте хотя бы один раздел.');return;}
  if(await alter(d=>{d.folders.find(x=>x.id===folder.id).modules=selected;})){closeDialog();route(selected.includes(view==='mine'?'kanban':view)?view:selected[0]);}
 }
 if(f.id==='builtin-form'||f.id==='field-form')await saveFieldForm(f,data);
 if(f.id==='workspace-settings'){
  if(![data.teamName,data.projectName,data.folderName,data.profileName].every(Boolean)){notify('Введите названия и имя.');return;}
  if(await alter(d=>{d.teamName=data.teamName;d.projects.find(p=>p.id===project.id).title=data.projectName;d.folders.find(x=>x.id===folder.id).title=data.folderName;
   const p=d.people.find(p=>p.id===currentUser);p.name=data.profileName;p.initials=initials(p.name);
  })){closeDialog();render();}
 }
 if(f.id==='add-person'&&data.name&&await alter(d=>d.people.push({id:uid(),name:data.name,initials:initials(data.name),tone:'blue'}))){render();showTeam();}
 if(f.id==='sample-editor')await saveSample(f,ev.submitter?.value==='download');
 if(f.id==='editor')await recordAction(f.dataset.type,data,f.dataset.id);
 if(f.id==='filters'){filterOwner=data.owner||'';filterTag=data.tag||'';propertyFilters=Object.fromEntries(Object.entries(data).filter(([k,v])=>propertyKey(k)&&v));closeDialog();render();}
 if(f.id==='chat-form'){const target=folder.id;const ok=await alter(d=>d.messages.push({id:uid(),folder:target,owner:currentUser,body:data.body,at:Date.now(),links:[]}));if(ok){render();const box=$('.chat-messages');box.scrollTop=box.scrollHeight;$('.composer textarea').focus();}}
 if(f.dataset.extra){const id=f.dataset.id,mode=f.dataset.extra;const ok=await alter(d=>{const t=requireActive(lookup(d,id)?.item);if(mode==='check')t.checks.push({text:data.text,done:false});else t.comments.push({owner:currentUser,text:data.text,at:Date.now()});});if(ok){render();detail(id);}}
 }finally{delete f.dataset.busy;}
});
document.addEventListener('change',async ev=>{
 const f=ev.target;
 if(f.id==='search-archive')updateSearch();
 if(f.matches('[data-card-stage]')){
  const id=f.dataset.cardStage, stage=f.value, expected=Number(f.dataset.revision);
  f.disabled=true;
  const ok=await alter(d=>{
   const task=lookup(d,id)?.item;
   if(!task||(task.posRev||0)!==expected)throw Error('Карточку уже переместили в другой вкладке. Выберите столбец ещё раз.');
   const first=d.tasks.find(t=>t.folder===task.folder&&t.stage===stage&&t.id!==id);
   moveTask(d,id,stage,first?.id);
  });
  if(ok){render();detail(id);}else{const task=lookup(db,id)?.item;f.disabled=false;if(task){f.value=task.stage;f.dataset.revision=task.posRev||0;}}
 }
 if(f.name==='kind'&&f.form?.id==='field-form')$('#choices-label').hidden=f.value!=='choice';
 if(f.id==='upload'){await uploadFiles(f.files);f.value='';}
 if(f.id==='import-file'&&f.files.length){
  try{const file=f.files[0];if(file.size>8000000)throw Error('Слишком большой файл копии.');
  const imported=upgradeWorkspace(JSON.parse(await file.text()));if(!validModel(imported))throw Error('Формат копии DreamTeam не распознан.');
  pendingImport=imported;modal('confirm','Восстановить пространство?',`<p>Текущие локальные данные будут заменены. В копии проектов: ${imported.projects.length}, задач: ${imported.tasks.length}, файлов: ${imported.files.length}.</p><div class="form-actions">${btn('dismiss','','Отмена')}${btn('confirmimport','','Восстановить','primary')}</div>`);
  }catch(err){notify(err instanceof SyntaxError?'Файл не является корректной копией JSON.':err.message);}f.value='';
 }
});
document.addEventListener('input',ev=>{if(ev.target.id==='query'){searchTerm=ev.target.value;updateSearch();}});
document.addEventListener('keydown',ev=>{
 if(project&&(ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){ev.preventDefault();searchModal();}
 if(ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing&&ev.target.closest('#chat-form textarea')){ev.preventDefault();ev.target.form.requestSubmit();}
});
dlg.addEventListener('cancel',ev=>{ev.preventDefault();dismiss();});
dlg.addEventListener('click',ev=>{if(ev.target===dlg){const r=dlg.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)dismiss();}});
let dragPoint=null, dragFrame=0, dragTime=0;
function stopDragScroll(){cancelAnimationFrame(dragFrame);dragFrame=0;dragTime=0;dragPoint=null;}
function clearDrops(){document.querySelectorAll('.drop-target,.drop-top,.drop-before,.drop-after,.dragging').forEach(el=>el.classList.remove('drop-target','drop-top','drop-before','drop-after','dragging'));}
function markDrop(target,y){
 document.querySelectorAll('.drop-target,.drop-top,.drop-before,.drop-after').forEach(el=>el.classList.remove('drop-target','drop-top','drop-before','drop-after'));
 const lane=target?.closest('[data-lane]');if(!lane)return;
 lane.classList.add('drop-target');
 const card=target.closest('[data-card]');
 if(!card)lane.classList.add('drop-top');
 else if(card.dataset.card!==dragged){const r=card.getBoundingClientRect();card.classList.add(y<r.top+r.height/2?'drop-before':'drop-after');}
}
function scrollDrag(time){
 if(!dragged||!dragPoint){stopDragScroll();return;}
 const content=$('#content'),r=content?.getBoundingClientRect();
 const dt=dragTime?Math.min(time-dragTime,40):16;dragTime=time;
 if(r&&dragPoint.x>=r.left&&dragPoint.x<=r.right&&dragPoint.y>=r.top&&dragPoint.y<=r.bottom){
  const speed=(p,lo,hi)=>p<lo+65?-Math.min(1,(lo+65-p)/65):p>hi-65?Math.min(1,(p-hi+65)/65):0;
  const scale=r.width/content.offsetWidth;
  content.scrollBy(speed(dragPoint.x,r.left,r.right)*dt*.95/scale,speed(dragPoint.y,r.top,r.bottom)*dt*.95/scale);
  markDrop(document.elementFromPoint(dragPoint.x,dragPoint.y),dragPoint.y);
 }
 dragFrame=requestAnimationFrame(scrollDrag);
}
document.addEventListener('dragstart',ev=>{const c=ev.target.closest('[data-card]');if(!c)return;dragged=c.dataset.card;dragVersion=lookup(db,dragged)?.item.posRev||0;ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain',dragged);c.classList.add('dragging');});
document.addEventListener('dragover',ev=>{
 if(!dragged)return;
 dragPoint={x:ev.clientX,y:ev.clientY};if(!dragFrame)dragFrame=requestAnimationFrame(scrollDrag);
 if(!ev.target.closest('[data-lane]')){markDrop(null,0);return;}
 ev.preventDefault();ev.dataTransfer.dropEffect='move';markDrop(ev.target,ev.clientY);
});
document.addEventListener('dragleave',ev=>{if(!ev.relatedTarget){stopDragScroll();markDrop(null,0);}});
document.addEventListener('drop',async ev=>{
 const lane=ev.target.closest('[data-lane]');
 if(!dragged||!lane)return;
 ev.preventDefault();
 const id=dragged,expected=dragVersion,card=ev.target.closest('[data-card]');
 const rect=card?.getBoundingClientRect();
 const before=card?(ev.clientY<rect.top+rect.height/2?card.dataset.card:card.nextElementSibling?.dataset.card):db.tasks.find(t=>t.folder===folder.id&&t.stage===lane.dataset.lane&&t.id!==id)?.id;
 dragged='';stopDragScroll();clearDrops();
 if(card?.dataset.card===id)return;
 await alter(d=>{
  const current=lookup(d,id)?.item;
  if(!current||(current.posRev||0)!==expected)throw Error('Положение карточки уже изменилось. Проверьте колонку и повторите перенос.');
  moveTask(d,id,lane.dataset.lane,before);
 });
 render();
});
document.addEventListener('dragend',()=>{dragged='';stopDragScroll();clearDrops();});
window.addEventListener('hashchange',paintRoute);
window.addEventListener('storage',ev=>{
 if(ev.key!==STORAGE_KEY||!ev.newValue)return;
 try{
  const incoming=upgradeWorkspace(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  if(!validModel(incoming))return;
  db=incoming;
  const previousFolder=folder?.id;
  readRoute();
  if(dragged||stick||canvasPan||graphGesture)return;
  if(!dlg.open){
   const input=$('#chat-form textarea');
   const draft=input&&previousFolder===folder?.id&&{text:input.value,start:input.selectionStart,end:input.selectionEnd,focused:document.activeElement===input};
   render();
   const next=$('#chat-form textarea');
   if(draft&&next){next.value=draft.text;if(draft.focused){next.focus();next.setSelectionRange(draft.start,draft.end);}}
  }else if(dialogKind==='detail'){render();objectId?detail(objectId):dismiss();}
  else if(dialogKind==='lifecycle'){render();refreshLifeManager();}
 }catch{}
});
function reminders(){const now=Date.now();for(const x of db.events){if(!isActive(x)||!x.remind)continue;const due=new Date(x.day+'T'+x.time).getTime(),key=x.id+'/'+due+'/'+x.remind;if(now>=due-x.remind*60000&&now<=due&&!reminded.has(key)){reminded.add(key);notify('Скоро: '+x.title+' · '+x.time);}}}
initGraph();initCanvas();initTransfer();initDocuments();initLifecycle();paintRoute();reminders();setInterval(reminders,30000);cleanupTrash();setInterval(cleanupTrash,3600000);
if(damaged||volatile)notify(damaged?'Сохранённые данные не удалось прочитать. Доступен импорт копии.':'Браузер запретил сохранение. Данные останутся до закрытия вкладки.');
