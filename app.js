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
let db=seed(), damaged=false, currentUser='self';
let workspaceRevision=0,workspaceReady=false,workspaceStorageError='';
const workspaceStorage=createWorkspaceStore({...syncStoreOptions(syncLink),validate:payload=>validModel(payload),migrate:old=>packWorkspace(upgradeWorkspace(old,true))});
let project,folder,view,objectId,objectAnchor='',eventOccurrence='',fileVersionId='',documentVersionId='',month=new Date(new Date().getFullYear(),new Date().getMonth(),1),searchTerm='',filterOwner='',filterTag='',layout='board',mobileNav=false;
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
async function alter(fn,replacement=false,reviewOnly=false,savedDraft=submittingDraft()){
 try{
  if(syncLink&&replacement)throw Error('Для полной замены переключитесь в локальный режим. В облаке доступны добавление и обновление.');
  if(damaged&&!replacement)throw Error('Сохранение заблокировано: импортируйте исправную копию пространства.');
  const actor=currentUser;let next;const record=await workspaceStorage.transact((payload,info)=>{
   next=replacement?seed():upgradeWorkspace(payload,true);
   if(reviewOnly){fn(next,info);return payload;}
   const guarded=syncLink?.access?structuredClone(next):null;
   const prior=replacement?null:reviewSnapshot(next);
   const beforeCanvas={notes:structuredClone(next.notes||[]),folders:structuredClone(next.folders||[])};fn(next,info);if(!replacement){reflowCanvasLayouts(next,canvasAutoMeasure);canvasAssertLockedGeometry(beforeCanvas,next);}if(!validModel(next))throw Error('Некорректные данные. Изменения не сохранены.');if(guarded){
    const restricted=DTAccess.check(guarded,next,accessMine,syncLink.user,syncLink.profile,syncLink.user===syncLink.owner);
    if(restricted.length)stageProposal(guarded,next,restricted);
   }if(prior)reviewCommit(info,prior,next,actor);return packWorkspace(next);
  },{allowDamaged:replacement});
  savedDraft?.();
  if(syncLink)syncDirty();
  if(record.revision>=workspaceRevision){db=next;reviewJournal=record.review;workspaceRevision=record.revision;damaged=false;workspaceStorageError='';readRoute();window.dispatchEvent(new CustomEvent('dreamteam-workspace-change'));}return true;
 }catch(error){
  if(error.proposal)return sendProposal(error.proposal,savedDraft);
  notify(error.name==='QuotaExceededError'?'Недостаточно места в локальной базе браузера. Изменение не сохранено; экспортируйте JSON или освободите место на устройстве.':error.message);return false;}
}
function readRoute(){
 const [path,query='']=location.hash.replace(/^#/,'').split('?');
 const [,p,f,v,id]=path.split('/');objectAnchor=new URLSearchParams(query).get('anchor')||'';eventOccurrence=new URLSearchParams(query).get('occurrence')||'';fileVersionId=new URLSearchParams(query).get('version')||'';documentVersionId=fileVersionId;
 project=db.projects.find(x=>x.id===p)||db.projects[0];
 if(!project){folder=null;view='kanban';objectId='';return;}
 if(readHomeRoute(p,f,v,id,query))return;
 const ref=lookup(db,id);folder=ref?db.folders.find(x=>x.id===ref.item.folder):db.folders.find(x=>x.id===f)||db.folders.find(x=>x.project===project.id);
 if(ref&&f!==ref.item.folder){filterOwner='';filterTag='';propertyFilters={};}
 if(!folder){view='project';objectId='';return;}
 for(const ancestor of folderTreePath(db,folder.id).slice(0,-1))collapsedFolderTrees.delete(ancestor.id);
 project=db.projects.find(x=>x.id===folder.project);
 view=Object.hasOwn(moduleNames,v)?v:'kanban';objectId=ref?id:'';
 if(ref){const actual=db.folders.find(f=>f.id===ref.item.folder);if(folder.id!==actual.id){filterOwner='';filterTag='';propertyFilters={};}folder=actual;project=db.projects.find(p=>p.id===actual.project);view=ref.type==='task'&&v==='mine'?'mine':typeView[ref.type];const params=new URLSearchParams();if(objectAnchor)params.set('anchor',objectAnchor);if(ref.type==='event'&&eventOccurrence)params.set('occurrence',eventOccurrence);if(['file','document'].includes(ref.type)&&fileVersionId)params.set('version',fileVersionId);const canonical='#/'+project.id+'/'+folder.id+'/'+view+'/'+id+(params.size?'?'+params:'');if(location.hash!==canonical)history.replaceState(null,'',canonical);}
 if(!objectId&&!activeModules(folder).includes(view==='mine'?'kanban':view))view=activeModules(folder)[0];
 if(!objectId&&f===folder.id&&p!==project.id)history.replaceState(null,'','#/'+project.id+'/'+folder.id+'/'+view+(query?'?'+query:''));
}
function routeProject(id,replace=false){if(db.projects.some(p=>p.id===id)){projectFolds.set(id,true);goPage('#/'+id,replace);}}
function route(v=view,f=folder?.id,id='',replace=false,anchor='',occurrence='',version=''){
 const dest=db.folders.find(x=>x.id===f);if(!dest)return;
 if(folder?.id!==f){filterOwner='';filterTag='';propertyFilters={};}
 const params=new URLSearchParams();if(anchor)params.set('anchor',anchor);if(occurrence)params.set('occurrence',occurrence);if(version)params.set('version',version);
 const hash='#/'+dest.project+'/'+f+'/'+v+(id?'/'+id:'')+(params.size?'?'+params:'');
 mobileNav=false;
 if(replace){history.replaceState(null,'',hash);paintRoute();}
 else if(location.hash===hash)paintRoute();else location.hash=hash;
}
function openObject(id,anchor=''){const entry=lookup(db,id);if(entry)route(entry.type==='task'&&view==='mine'&&entry.item.folder===folder?.id?'mine':typeView[entry.type],entry.item.folder,id,false,anchor);else notify('Объект недоступен');}
function closeDialog(){closeFileViewer();if(dlg.open)dlg.close();dialogKind='';if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}}
function dismiss(){
 if(objectId&&['fields','field-form'].includes(dialogKind)){detail(objectId);return;}
 if(view==='project'&&location.hash.includes('?assessment='))history.replaceState(null,'','#/'+project.id);
 if(Object.hasOwn(projectToolLabels,view)&&/[?](term|assessment|decision|question)=/.test(location.hash)){
  const hash='#/'+project.id+'/'+(folder?.id||'@')+'/'+view;
  history.replaceState(null,'',hash);
 }
 closeDialog();if(objectId)route(view,folder.id,'',true);else lastFocus?.focus?.();
}
function modal(kind,title,content,wide=false){
 if(canvasStrokeGesture)cancelCanvasStroke();if(canvasRotateGesture)cancelCanvasRotation();cancelCanvasInteraction();if(canvasLayoutDraft||canvasAutoDraft)cancelCanvasLayout();
 closeFileViewer();
 lastFocus=dlg.open?lastFocus:document.activeElement;
 if(dlg.open)dlg.close();if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}
 dialogKind=kind;dlg.className=wide?'wide':'';
 dlg.innerHTML=`<div class="dialog-top"><h2 id="dialog-title">${e(title)}</h2>${tool('dismiss','close','Закрыть')}</div><div class="dialog-body">${content}</div>`;
 dlg.showModal();
 const body=dlg.querySelector('.dialog-body');
 queueMicrotask(()=>{if(dlg.open&&body.isConnected)bindDialogDrafts(body);});
}
function paintRoute(){closeDialog();readRoute();render();if(openAssessmentRoute()||openDecisionRoute()||openTermRoute()||openQuestionRoute())return;if(objectId){if(view==='canvas')canvasFocusFrame(objectId);detail(objectId);}else if(project&&location.hash.split('?')[0].split('/')[4])modal('missing-object','Объект недоступен','<p class="muted">Объект удалён окончательно или отсутствует в этой копии пространства.</p>');const recent=navigationCurrentRef();if(recent)navigationScheduleRecent(recent);}
function localStatus(){return damaged?'Ошибка хранилища':'Локальная БД';}
function navButton(v,name=moduleNames[v],tree=false){return `<button class="nav-item ${v===view?'selected':''} ${tree?'tree-item':''}" data-act="nav" data-view="${v}" ${v===view?'aria-current="page"':''}>${icon(viewIcons[v],16)}<span>${e(name)}</span>${v==='mine'?`<small>${db.tasks.filter(t=>isActive(t)&&t.owner===currentUser&&t.folder===folder.id).length}</small>`:''}</button>`;}
function sidebar(){
 const tree=db.projects.map(p=>{
  const active=view!=='person'&&p.id===project.id,expanded=projectExpanded(p.id);
  return `<div class="project-branch"><div class="navigation-tree-row">
  <button class="tool project-fold" data-act="project-fold" ${did(p.id)} aria-expanded="${expanded}" aria-label="${expanded?'Свернуть':'Развернуть'} проект ${e(p.title)}">${icon(expanded?'down':'chevron',14)}</button>
  <button class="nav-item project-row ${active&&view==='project'?'selected':''}" data-act="project" ${did(p.id)} ${containerOrderAttrs('project',p.id)}><span class="project-square ${p.tone==='violet'?'violet':'lime'}"></span><b>${e(p.title)}</b></button>${navigationPinButton({kind:'project',id:p.id})}</div>
  ${expanded?folderSidebarTree(p.id):''}</div>`;
 }).join('');
 return `<aside class="sidebar"><button class="brand" data-act="person-home" title="Моя страница"><img src="./assets/mark.svg" alt=""><b>DreamTeam</b></button>
 <div class="side-scroll"><div class="side-label section-label">Проекты${tool('container-project-order','list','Порядок проектов')}${syncLink?.access&&syncLink.user!==syncLink.owner?'':tool('newproject','plus','Создать проект')}</div>${tree}</div>
 <div class="side-bottom"><button class="nav-item" data-act="draft-center">${icon('edit',16)}<span>Черновики</span><small data-draft-count>${draftItems().length||''}</small></button><button class="nav-item" data-cloud-open>${icon('exchange',16)}<span data-sync-status>${e(syncLink?syncLabel:'Облако и вход')}</span></button><div class="utility-row">
 <button class="tool" data-navigation-list="favorites" aria-label="Избранное" title="Избранное">${icon('star',16)}</button>
 <button class="tool" data-navigation-list="recent" aria-label="Недавние переходы" title="Недавние переходы">${icon('recent',16)}</button>
 <button class="tool" data-life-act="manager" aria-label="Архив и корзина" title="Архив и корзина">${icon('trash',16)}</button>
 ${tool('transfer','exchange','Импорт и экспорт')}${syncLink?'':`<button class="tool" data-storage-act="info" title="Хранилище пространства" aria-label="Хранилище пространства">${icon('folder',16)}</button>`}</div>
 <div class="account-row"><button class="profile" data-act="person-home">${avatar(currentUser)}<span><b>${e(person(currentUser).name)}</b><small>${syncLink?"Моя страница":"Локальный профиль"}</small></span></button>${tool('team','dots','Команда и настройки')}</div></div></aside>`;
}
function projectSetupFields(){
 return input('firstFolder','Первая папка','Общее','text',true)+select('tone','Цвет проекта',[['violet','Сиреневый'],['lime','Салатовый']],'violet')+
 (db.people.filter(p=>activeProfile(p.id)).length>1?'<fieldset class="project-members"><legend>Участники проекта</legend>'+db.people.filter(p=>activeProfile(p.id)).map(p=>'<label class="check"><input type="checkbox" name="participant" value="'+e(p.id)+'" '+(p.id===currentUser?'checked disabled':'')+'>'+e(p.name)+'</label>').join('')+'<small>Состав проекта не ограничивает доступ команды.</small></fieldset>':'');
}
function cloudEntry(first=false){
 if(syncLink)return first?'':'<button class="btn inbox-open" data-inbox title="Приглашения" aria-label="Приглашения">'+icon('bell',16)+'<span data-inbox-count>'+(inboxCount||'')+'</span></button><button class="btn" data-cloud-open>Настройки</button>';
 return '<button type="button" class="btn primary" data-login-open>'+(first?'Войти и открыть проекты':'Войти в облако')+'</button>';
}
function projectHeader(){
 const personal=view==='person',home=view==='project',isTool=Object.hasOwn(projectToolLabels,view);
 const back=folder||isTool?`<span class="mobile-sections">${icon('back',19)}Разделы</span>`:'';
 const label=personal?'Участники':`<button class="folder-crumb" data-act="project" ${did(project.id)}>${back}<span>${e(project.title)}</span></button>`;
 const pin=personal?'':navigationPinButton(folder?{kind:'folder',id:folder.id,...(!isTool?{view}:{})}:{kind:'project',id:project.id});
 const directory=btn('directory','grid','Все разделы','directory-open');
 const tabs=folder?`<nav class="tabs" aria-label="Модули проекта"><div class="tabs-scroll">${visibleModules(folder).map(v=>`<button class="tab ${view===v||v==='kanban'&&view==='mine'?'active':''}" data-act="nav" data-view="${v}">${icon(viewIcons[v],16)}${moduleNames[v]}</button>`).join('')}${projectToolButtons(folder)}</div>${directory}${btn('modules','edit','Настроить','module-settings')}</nav>`:isTool?`<nav class="tabs"><div class="tabs-scroll">${projectToolButtons({projectTools:Object.keys(projectToolLabels)})}</div>${directory}</nav>`:'';
 return `<header class="topbar">${tool('sidebar','panel','Панель навигации')}<span class="top-divider"></span><div class="crumbs">${label}${folder?folderCrumbs(folder):''}</div><div class="top-actions">${cloudEntry()}<button class="tool draft-shortcut" data-act="draft-center" aria-label="Мои черновики" title="Мои черновики">${icon('edit',16)}<small data-draft-count>${draftItems().length||''}</small></button>${pin}<button class="search-trigger" data-act="search" aria-label="Поиск">${icon('search',15)}<span>Поиск</span><kbd>Ctrl K</kbd></button></div></header>
 ${tabs}<div class="content" id="content">${personal?personHome():home?projectHome():isTool?'<section id="tool-page" class="tool-page"></section>':bodyView()}</div>`;
}
function render(){
 cancelContainerOrderDrag();
 cancelCanvasSpacing(false);cancelCanvasTree(false);
 captureChatView();
 const previousContent=$('#content'), previousSidebar=$('.side-scroll');
 if(previousContent&&renderedView)viewScroll.set(renderedView,{top:previousContent.scrollTop,left:previousContent.scrollLeft,dockTop:$('.canvas-dock-body')?.scrollTop||0,treeTop:$('.canvas-tree-list')?.scrollTop||0});
 if(previousSidebar)sidebarScroll=previousSidebar.scrollTop;
 renderedView=project?(folder?.id||project.id)+'/'+view+'/'+layout+(view==='person'?profilePageId:''):'';
 if(!project){
  if(syncLink?.access&&syncLink.user!==syncLink.owner){
   accountScreen('Нет доступных проектов','<p>Попросите владельца назначить вам роль для нужного проекта.</p><button class="btn primary" data-inbox>Приглашения</button><button class="btn" data-cloud-open>Настройки</button>');
   return;
  }
  $('#app').className='start-screen';
  $('#app').innerHTML=`<section class="first-project"><div class="brand"><img src="./assets/mark.svg" alt=""><b>DreamTeam</b></div>${cloudEntry(true)}<h1>${syncLink?"Мои проекты":"Новый локальный проект"}</h1>${syncLink?'<p class="auth-hint">У вас пока нет проектов.</p><button class="btn" data-inbox>Приглашения</button><details class="first-create"><summary class="btn primary">Создать проект</summary>':''}<form id="editor" data-type="project"><label>Название проекта<input name="title" maxlength="200" required autocomplete="off"></label>${syncLink?projectSetupFields():''}<button type="submit" class="btn primary">Создать проект</button></form>${syncLink?'</details>':''}${btn('transfer','exchange','Импорт и экспорт')}${syncLink?'':'<button type="button" class="btn" data-storage-act="info">Хранилище пространства</button>'}<button type="button" class="btn" data-cloud-open><span data-sync-status>${e(syncLink?syncLabel:'Облако и вход')}</span></button></section>`;
  bindDraft($('#editor'),['first-project']);
  document.title='DreamTeam';return;
 }
 currentUser=person(currentUser).id;
 $('#app').className=(mobileNav?'nav-open ':'')+(collapsed?'collapsed':'');
 $('#app').innerHTML=sidebar()+`<button class="scrim" data-act="sidebar" aria-label="Закрыть меню"></button><main>${projectHeader()}</main>`;
 if(Object.hasOwn(projectToolLabels,view))renderToolPage();
 const tabs=$('.tabs-scroll'),activeTab=tabs?.querySelector('.tab.active');
 if(activeTab&&activeTab.offsetLeft+activeTab.offsetWidth>tabs.clientWidth)tabs.scrollLeft=activeTab.offsetLeft-(tabs.clientWidth-activeTab.offsetWidth)/2;
 const position=viewScroll.get(renderedView);
 if(position){$('#content').scrollTop=position.top;$('#content').scrollLeft=position.left;}
 $('.side-scroll').scrollTop=sidebarScroll;
 if(view==='canvas'){paintCanvas();paintCanvasTools();paintCanvasDrawing();paintCanvasTransform();paintCanvasLayout();}else{cancelCanvasStroke();cancelCanvasRotation(false);cancelCanvasInteraction(false);if(canvasLayoutDraft||canvasAutoDraft)cancelCanvasLayout();}
 if(view==='canvas'&&position&&$('.canvas-dock-body')){$('.canvas-dock-body').scrollTop=position.dockTop||0;if($('.canvas-tree-list'))$('.canvas-tree-list').scrollTop=position.treeTop||0;}
 if(view==='chat')afterChatRender();
 if(view==='reports')rpMountList();
 document.title=(view==='person'?person(profilePageId).name:((projectToolLabels[view]||moduleNames[view])? (projectToolLabels[view]||moduleNames[view])+' · ':'')+project.title)+' — DreamTeam';
}
function scoped(key){return db[key].filter(x=>x.folder===folder.id&&isActive(x));}
function boardTasks(){
 const custom=enabledFields(folder,'task').filter(d=>propertyKey(d.id)&&propertyFilters[d.id]),extra=boardState().filter,today=calZoneParts(Date.now(),calendarDefaultZone(db)).day;
 return scoped('tasks').filter(t=>(view!=='mine'||t.owner===currentUser)
  &&(!hasField('task','owner')||!filterOwner||t.owner===filterOwner)
  &&(!hasField('task','tag')||!filterTag||t.tag===filterTag)
  &&custom.every(d=>t[d.id]===propertyFilters[d.id])&&boardTaskMatches(db,t,extra,today));
}
function card(t){
 const s=boardState();return `<article class="task ${taskCompleted(db,t)?'completed':''} ${s.selected.has(t.id)?'is-selected':''}" draggable="${!s.selecting}" data-card="${t.id}">${boardSelectionBox(t)}<button class="card-open" data-act="open" ${did(t.id)}><h3>${e(t.title)}${riskFlag(t)}</h3>${fieldSummary('task',t)}</button></article>`;
}
function boards(){
 const ts=boardTasks(),selection=boardSelectionControls(ts);const filters=Boolean(filterOwner||filterTag||Object.keys(propertyFilters).length||boardFiltersActive());
 const toggle=`<div class="switch">${['board','list'].map(l=>`<button title="${l==='board'?'Колонки':'Список'}" aria-label="${l==='board'?'Колонки':'Список'}" aria-pressed="${layout===l}" data-act="layout" data-layout="${l}" class="${layout===l?'on':''}">${icon(l,15)}</button>`).join('')}</div>`;
 const toolbar=`<div class="toolbar"><div class="section-title"><span class="section-icon">${icon('sprint',17)}</span><h2>${e(view==='mine'?'Мои задачи':folder.sprint)}</h2><span class="quantity">${ts.length}</span></div><div class="actions">${toggle}${fieldsButton()}${btn('filter','filter',filters?'Фильтр •':'Фильтр',filters?'filtered':'')}${boardToolbar()}${btn('newstage','plus','Столбец')}${btn('newtask','plus','Задача','primary')}</div></div>`;
 if(layout==='list')return toolbar+selection+(ts.length?boardList(ts):empty('mine','Задач пока нет','Создайте задачу или измените фильтр.'));
 return toolbar+selection+`<div class="kanban">${boardStages(folder).map(s=>{const cards=ts.filter(t=>t.stage===s.id);return `<section class="lane" data-lane="${s.id}"><div class="lane-head"><span class="stage-icon ${s.tone}">${icon(s.icon,16)}</span><h3>${e(s.name)}</h3><span class="lane-count">${cards.length}</span>${tool('newtask','plus','Добавить в «'+s.name+'»',`data-stage="${s.id}"`)}</div><div class="lane-items">${cards.map(card).join('')}</div><button class="lane-add" data-act="newtask" data-stage="${s.id}">${icon('plus',14)} Добавить задачу</button></section>`;}).join('')}</div>`;
}
function heading(title,actions,ico,count){return `<div class="toolbar"><div class="section-title"><span class="section-icon">${icon(ico,17)}</span><h2>${e(title)}</h2>${count===undefined?'':`<span class="quantity">${count}</span>`}</div><div class="actions">${fieldsButton()}${actions}</div></div>`;}
function bodyView(){
 if(view==='kanban'||view==='mine')return boards();
 if(view==='calendar')return calendarScreen();
 if(view==='graph')return graphView();
 if(view==='documents')return documentsView();
 if(view==='canvas')return canvasView();
 if(view==='reports')return reportScreen();
 if(view==='chat')return chatScreen();
 const files=scoped('files');
 return heading('Файлы проекта',btn('samples','file','Из образца')+btn('upload','upload','Загрузить','primary'),'folder',files.length)+`<p class="upload-limit">До 1,5 МБ на файл · Оригиналы и версии в пространстве: ${fileSize(db.files.reduce((sum,f)=>sum+(f.size||0)+(f.versions||[]).reduce((n,v)=>n+(v.size||0),0),0))} · Хранение в этом браузере, место проверяется при сохранении</p><input type="file" multiple id="upload" hidden><div class="file-grid">${files.map(f=>`<button class="file-tile" data-act="open" ${did(f.id)}><div class="file-thumb">${Object.hasOwn(assetPaths,f.asset)?`<img src="${assetPaths[f.asset]}" alt="">`:icon('file',40)}</div><strong>${e(f.title)}</strong><small class="muted">${(f.versions||[]).length+1} верс.</small>${fieldSummary("file",f)}</button>`).join('')}</div>${files.length?'':empty('folder','Папка пока пуста','Загрузите файлы с устройства.')}`;
}
function linksHtml(ids){return ids.map(id=>{const r=lookup(db,id);return r?`<button class="related ${r.item.deletedAt?'is-deleted':''}" data-act="open" ${did(id)}>${icon(viewIcons[typeView[r.type]],14)}<span>${e(labelOf(r.item))}</span>${lifeBadge(r.item)}${icon('chevron',12)}</button>`:'<span class="related muted">Объект удалён или недоступен</span>';}).join('');}
const input=(name,title,value='',type='text',required=false)=>`<label>${title}<input type="${type}" name="${name}" value="${e(value)}" ${required?'required':''} ${type==='text'?'maxlength="200"':''}></label>`;
const textarea=(name,title,value='')=>`<label>${title}<textarea name="${name}" rows="3" maxlength="10000">${e(value)}</textarea></label>`;
const option=(value,label,selected)=>`<option value="${e(value)}" ${value===selected?'selected':''}>${e(label)}</option>`;
const select=(name,title,options,selected)=>`<label>${title}<select name="${name}">${options.map(([id,label])=>option(id,label,selected)).join('')}</select></label>`;
const saveBar=(label='Сохранить')=>`<div class="form-actions">${btn('dismiss','','Отмена')}<button class="btn primary" type="submit">${e(label)}</button></div>`;
function editor(type,id='',extras={}){
 if(type==='note'&&id&&db.notes.find(n=>n.id===id)?.canvasKind){canvasElementEditor('',id);return;}
 if(type==='event'){calendarEventEditor(id,'',extras);return;}
 if(type==='message'){chatEditor(id);return;}
 const folderTarget=type==='folder'?makeFolderTargetPlan(db,extras.parentId?db.folders.find(f=>f.id===extras.parentId)?.project:project.id,extras.parentId||''):null;
 const entry=id?lookup(db,id):null,t=entry?.item||{};
 editBase = id ? {original:{...t}, expected:{...t}} : null;
 let fields=input('title','Название',t.title,'text',true);
 if(type==='task'){
  fields+=select('stage','Колонка',boardStages(folder).map(s=>[s.id,s.name]),t.stage||extras.stage||boardStages(folder)[0].id);
  if(hasField(type,'owner'))fields+=select('owner','Исполнитель',[['','Не назначен'],...db.people.filter(p=>activeProfile(p.id)||p.id===t.owner).map(p=>[p.id,p.name])],t.owner||(view==='mine'&&!id?currentUser:''));
  if(hasField(type,'tag'))fields+=input('tag','Категория',t.tag);
  if(hasField(type,'due'))fields+=input('due','Срок',t.due,'date');
  if(hasField(type,'body'))fields+=textarea('body','Описание',t.body);
  if(hasField(type,'cover')){
   const images=db.files.filter(f=>f.id===t.cover||f.folder===folder.id&&isActive(f)&&coverSource(f.id));
   fields+=select('cover','Обложка',[['','Без обложки'],...(Object.hasOwn(assetPaths,t.cover)?[[t.cover,'Текущая обложка']]:[]),...images.map(f=>[f.id,f.title])],t.cover||'');
  }
 }
 if(type==='file')fields=input('title','Название файла',t.title,'text',true);
 if(type==='event'){
  fields+=input('day','Дата',t.day||extras.day||nearDay(0),'date',true);
  if(hasField(type,'time')||hasField(type,'remind'))fields+=input('time','Время',t.time||'12:00','time',true);
  if(hasField(type,'body'))fields+=textarea('body','Описание',t.body);
  if(hasField(type,'remind'))fields+=select('remind','Уведомление',[['0','Без напоминания'],['5','За 5 минут'],['10','За 10 минут'],['30','За 30 минут'],['60','За час']],String(t.remind||0));
 }
 if(type==='note')fields+=textarea('body','Текст',t.body)+select('color','Цвет',[['mint','Мятный'],['violet','Сиреневый'],['peach','Песочный']],t.color||'mint');
 if(type==='project')fields+=textarea('description','Описание проекта','')+projectSetupFields();
 if(type==='folder')fields+=input('sprint','Название канбана','Канбан','text',true);
 if(Object.hasOwn(collections,type))fields+=customInputs(type,t);
 const names={task:'Новая задача',note:'Новая заметка',event:'Новое событие',project:'Новый проект',folder:'Новая папка'};
 if(type==='folder')fields='<p class="muted">'+e(project.title)+(folderTarget.parentId?' / '+e(folderPathLabel(db,folderTarget.parentId)):' · В корне проекта')+'</p>'+fields;
 modal('editor',id?'Редактирование':names[type],`<form id="editor" data-type="${type}" ${did(id)}>${fields}${saveBar(id?'Сохранить':'Создать')}</form>`);
 if(folderTarget)$('#editor').folderTargetPlan=folderTarget;
 dlg.querySelector('input')?.focus();
}
function detail(id){
 const ref=lookup(db,id);if(!ref)return;const {type,item:t}=ref;
 if(t.deletedAt){deletedObjectDetail(id);return;}
 if(type==='document'&&documentVersionId){openDocumentVersion(id,documentVersionId);return;}
 let content=lifeStateBanner(t);
 content+=riskFlag(t)+fieldSummary(type,t,false);
 if(type==='note'&&t.canvasKind)content+=`<div class="canvas-detail-preview" style="aspect-ratio:${t.width}/${t.height}">${canvasElementVisual(t)}</div>`;
 if(type==='note'&&t.body)content+=`<p class="description">${termInline(t.body,t.folder)}</p>`;
 if(type==='note')content+=canvasFrameDetail(t);
 if(type==='message')content+=chatMessageDetail(t);
 if(type==='task')content+=`<label class="card-stage">Столбец<select data-card-stage="${e(id)}" data-revision="${t.posRev||0}" ${isActive(t)?'':'disabled'}>${boardStages(folder).map(s=>option(s.id,s.name,t.stage)).join('')}</select></label>`;
 if(type==='event')content+=calendarEventDetail(t,eventOccurrence);
 if(type==='file')content+='<section id="file-preview"></section>';
 content+=canvasDrtmExternalLinks(t);
 navigationScheduleRecent({kind:'object',id:t.id,...(objectAnchor?{anchor:objectAnchor}:{}),...(eventOccurrence?{occurrence:eventOccurrence}:{}),...(['file','document'].includes(type)&&fileVersionId?{version:fileVersionId}:{})});
 if(type==='document')content+=documentDetailHtml(t);
 const back=[];for(const key of Object.values(collections))for(const x of db[key])if(!x.deletedAt&&x.id!==id&&objectLinks(db,x).includes(id))back.push(x.id);
 content+=`<div class="detail-tools">${reviewWatchButton(reviewKey(type,t.id))}${navigationPinButton({kind:'object',id:t.id})}${fieldsButton()}${type==='task'&&isActive(t)?'<button type="button" class="btn" data-board-act="copy" '+did(id)+'>Копировать</button>':''}${isActive(t)&&(type!=='message'||t.owner===currentUser)?btn('edit','edit',type==='event'&&t.recurrence?'Изменить серию':'Изменить','',did(id)):''}${btn('copylink','link','Скопировать ссылку','',did(id))}${lifeObjectTools(id)}</div>`;
 if(type==='task'&&hasField(type,'checks'))content+=`<section class="detail-section"><h3>Чек-лист</h3>${t.checks.map((c,i)=>`<label class="check"><input type="checkbox" data-act="check" ${did(id)} data-index="${i}" ${c.done?'checked':''}>${e(c.text)}</label>`).join('')}<form class="inline-form" data-extra="check" ${did(id)}><input name="text" required maxlength="250" aria-label="Новый пункт" placeholder="Новый пункт"><button class="btn">${icon('plus',14)}</button></form></section>`;
 content+=reportContext(t)+assessmentBacklinks(t)+decisionBacklinks(t)+termBacklinks(t)+questionBacklinks(t)+`<section class="detail-section"><div class="detail-heading"><h3>Связи</h3>${btn('addlink','plus','Связать','',did(id))}</div>${linksHtml(objectLinks(db,t))||'<small class="muted">Исходящих ссылок пока нет.</small>'}${back.length?'<h4>На этот объект ссылаются</h4>'+linksHtml(back):''}</section>`;
 if(type==='task'&&hasField(type,'comments'))content+=`<section class="detail-section"><h3>Комментарии</h3>${t.comments.map(c=>`<p class="comment"><b>${e(person(c.owner).name)}</b> ${e(c.text)}</p>`).join('')}<form class="inline-form" data-extra="comment" ${did(id)}><input required maxlength="2000" name="text" placeholder="Добавить комментарий" aria-label="Комментарий"><button class="btn">${icon('send',14)}</button></form></section>`;
 modal('detail',type==='event'&&eventOccurrence?calendarOccurrence(t,eventOccurrence)?.title||t.title:t.title||'Сообщение',content,type==='file'||type==='document'||type==='event');
 if(type==='file'){mountFileViewer(t,fileVersionId);if(!fileVersionId||fileVersionId===fileSnapshot(t).id){$('#file-preview').insertAdjacentHTML('beforeend',(isActive(t)&&editableFormat(t.title)&&typeof t.base64==='string'?btn('edit-content','edit','Редактировать содержимое','',did(t.id)):'')+(/\.md$/i.test(t.title)&&typeof t.base64==='string'?`<button class="btn" data-doc-act="from-file" ${did(t.id)}>Создать документ из Markdown</button>`:''));}}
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
 if(!src&&term)for(const p of db.projects)rows.unshift(...assessmentMatches(p,term).slice(0,10).map(r=>assessmentRow(p,r)),...termResults(p,term).slice(0,10),...decisionMatches(p,term).slice(0,10).map(r=>decisionRow(p,r)));
 root.innerHTML=rows.slice(0,70).join('')||'<p class="muted">Ничего не найдено.</p>';
}
function initials(name){return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();}
function showTeam(rename=false){
 if(syncLink&&!rename)return syncPanel('team');
 if(syncLink){
  modal('rename','Переименовать',`<form id="rename-project">${input('projectName','Проект',project.title,'text',true)}${folder?input('folderName','Папка',folder.title,'text',true):''}<button class="btn primary">Сохранить</button></form>`);
  const form=$('#rename-project'),pid=project.id,fid=folder?.id;
  form.onsubmit=async ev=>{
   ev.preventDefault();ev.stopPropagation();
   const title=form.elements.projectName.value.trim(),folderName=form.elements.folderName?.value.trim();
   if(!title||fid&&!folderName)return notify('Введите название');
   if(await alter(d=>{
    requireActive(d.projects.find(p=>p.id===pid)).title=title;
    if(fid)requireActive(d.folders.find(f=>f.id===fid&&f.project===pid)).title=folderName;
   })){closeDialog();render();}
  };
  return;
 }
 modal('team',db.teamName,`<form id="workspace-settings" data-project="${e(project.id)}" data-folder="${e(folder?.id||'')}">${input('teamName','Пространство',db.teamName,'text',true)}${input('projectName','Проект',project.title,'text',true)}${folder?input('folderName','Папка',folder.title,'text',true):''}${input('profileName','Моё имя',person(currentUser).name,'text',true)}<button class="btn">Сохранить</button></form><form class="inline-form" id="add-person"><input name="name" aria-label="Имя участника" placeholder="Имя участника" maxlength="100" required><button class="btn">Добавить</button></form>`);
}
function showTransfer(){
 modal('transfer','Импорт и экспорт',`<p class="muted">Копия JSON включает все проекты, связи, сообщения и загруженные файлы. Импорт принимает JSON до 100 МиБ и сохраняет его в локальную базу. Её можно открыть в другом браузере с DreamTeam.</p><div class="transfer-row"><span>${icon('download',20)} Экспорт пространства</span>${btn('export','','Скачать JSON')}</div><div class="transfer-row"><span>${icon('upload',20)} Восстановление из копии</span>${btn('import','','Выбрать файл')}</div><p><button type="button" class="btn" data-storage-act="info">Хранилище и резервная копия</button></p><p><a href="./examples/kanban-workspace.json" download>Скачать образец канбана в формате DreamTeam</a></p><input id="import-file" type="file" accept=".json,application/json" hidden>`);
}
let pendingImport=null;
async function recordAction(type,data,id,form){
 if(type==='project'&&syncLink?.access){
  if(syncLink.user!==syncLink.owner||syncRunning||workspaceRevision!==syncClean)return notify('Проекты создаёт владелец после синхронизации.');
  try{
   const savedDraft=form.draftTicket?.();
   const created=await accessCall(syncLink,'create',{revision:syncRemote,title:data.title,description:data.description||'',firstFolder:data.firstFolder||'Общее',tone:data.tone,participants:new FormData(form).getAll('participant')});
   savedDraft?.();history.replaceState(null,'','#/'+created.id);location.reload();
  }catch(err){notify(cloudMessage(err));}
  return;
 }
 const f=folder?.id,parentProject=project?.id, targetId=id||uid(), newFolderId=uid();
 const write=type==='note'?fn=>canvasTransaction(f,fn):alter;
 const ok=await write(d=>{
  if(type==='project'){d.projects.push({id:targetId,title:data.title,description:data.description||'',participantIds:[currentUser,...Array.from(form.querySelectorAll('[name=participant]:checked'),el=>el.value).filter(pid=>pid!==currentUser&&d.people.some(p=>p.id===pid))],tone:data.tone==='lime'?'lime':'violet'});d.folders.push({id:newFolderId,project:targetId,title:data.firstFolder||'Общее',sprint:'Канбан'});return;}
  if(type==='folder'){createWorkspaceFolder(d,{id:targetId,title:data.title,sprint:data.sprint},form?.folderTargetPlan||makeFolderTargetPlan(d,parentProject));return;}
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
   const parent=view==='canvas'?canvasAutoCurrentFrame():null;d.notes.push({id:targetId,folder:f,links:[],...canvasNewPosition(f),...data,...(parent?{canvasFrame:parent.id,width:225,height:100,canvasSizing:{width:'fixed',height:canvasScope()?'fixed':'hug'}}:{}),...(view==='canvas'?canvasNewMembership():{})});
  }else if(type==='event'){d.events.push({id:targetId,folder:f,links:[],body:'',remind:0,time:'12:00',...data});}
 });
 if(!ok)return;closeDialog();
 if(type==='project')routeProject(targetId);else if(type==='folder')route('kanban',targetId);
 else if(id)openObject(id);
 else{if(type==='event')month=new Date(data.day+'T12:00:00');route(type==='task'&&view==='mine'?'mine':typeView[type],f);}
 notify(id?'Изменения сохранены':'Создано');
}
async function prepareUploads(files,targetFolder,actor){
  if([...files].some(f=>f.size>1500000))throw Error('Лимит локального прототипа — 1,5 МБ на файл.');
  if([...files].reduce((n,f)=>n+f.size,0)>3500000)throw Error('Для этой загрузки слишком много данных. Выберите меньше файлов.');
  return Promise.all([...files].map(async f=>{
   const bytes=new Uint8Array(await f.arrayBuffer());let bin='';
   for(let i=0;i<bytes.length;i+=8192)bin+=String.fromCharCode(...bytes.subarray(i,i+8192));
   return {id:uid(),folder:targetFolder,title:f.name,mime:f.type||'application/octet-stream',size:f.size,base64:btoa(bin),links:[],fileRevision:1,versionId:uid(),versionAt:Date.now(),versionOwner:actor,versionReason:'Загрузка файла',versions:[]};
  }));
}
async function uploadFiles(files){
 const targetFolder=folder.id;
 try{
  const added=await prepareUploads(files,targetFolder,currentUser);
  if(added.length&&await alter(d=>{d.files.push(...added);})){render();notify('Загружено файлов: '+added.length);}
 }catch(err){notify(err.message);}
}
function downloadJson(snapshot=packWorkspace(db)){if(!accessExport())return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='dreamteam-'+nearDay(0)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-act]');if(!b)return;
 const a=b.dataset.act,id=b.dataset.id;
 switch(a){
 case 'draft-center':openDraftCenter();break;
 case 'directory':modal('directory',project.title,projectDirectory(projectStats(project).folders),true);break;
 case 'modules':moduleSettings(id?db.folders.find(f=>f.project===project.id&&f.id===id):folder);break;
 case 'project-tool':openProjectTool(b.dataset.tool);break;
 case 'fields':case 'new-field':case 'field-edit':case 'field-reset':case 'field-visible':case 'field-up':case 'field-down':case 'field-off':await fieldAction(a,id);break;
 case 'dismiss':dismiss();break;
 case 'sidebar':if(matchMedia('(max-width: 820px)').matches)mobileNav=!mobileNav;else collapsed=!collapsed;render();break;
 case 'nav':filterOwner='';filterTag='';propertyFilters={};route(b.dataset.view);break;
 case 'project':routeProject(id);break;
 case 'project-fold':projectFolds.set(id,!projectExpanded(id));render();break;
 case 'person-home':goPage('#/@person/'+(id||currentUser));break;
 case 'project-settings':projectSettings();break;
 case 'container-project-order':containerOrderShow('project',project.id);break;
 case 'folder':if(id===folder?.id){if(closedFolders.has(id))closedFolders.delete(id);else closedFolders.add(id);render();}else{closedFolders.delete(id);route(visibleModules(db.folders.find(f=>f.id===id))[0],id);}break;
 case 'newproject':if(syncLink?.access&&syncLink.user!==syncLink.owner)return notify('Проекты создаёт владелец пространства.');editor('project');break;
 case 'newfolder':editor('folder');break;
 case 'newtask':editor('task','',{stage:b.dataset.stage});break;
 case 'newstage':modal('newstage','Новый столбец',`<form id="stage-form" data-folder="${folder.id}">${input('name','Название столбца','','text',true)}${saveBar('Добавить')}</form>`);break;
 case 'newnote':editor('note');break;
 case 'newevent':calendarEventEditor('','',{day:b.dataset.day||calendarState().day});break;
 case 'prevmonth':case 'nextmonth':month=new Date(month.getFullYear(),month.getMonth()+(a==='prevmonth'?-1:1),1);render();break;
 case 'today':month=new Date();render();break;
 case 'layout':layout=b.dataset.layout;render();break;
 case 'open':openObject(id,b.dataset.anchor||'');break;
 case 'edit':if(!isActive(lookup(db,id)?.item)){notify('Сначала верните объект в работу.');break;}if(lookup(db,id).type==='document')documentEditor(id);else editor(lookup(db,id).type,id);break;
 case 'team':showTeam();break;
 case 'access-settings':if(syncLink)syncPanel('access');break;

 case 'search':searchModal();break;
 case 'addlink':searchModal(id);break;
 case 'linkto':{const src=b.dataset.source;if(await alter(d=>{const ref=lookup(d,src),item=requireActive(ref?.item);if(!lookup(d,id)||lookup(d,id).item.deletedAt)throw Error('Объект недоступен');if(!item.links.includes(id)){if(ref.type==='document')commitDocument(d,{...item,links:[...item.links,id]},item.revision,{actor:currentUser,restoreLinks:true,reason:'Добавление связи'});else item.links.push(id);}})){render();detail(src);notify('Связь добавлена');}break;}
 case 'filter':{
  let controls='';
  if(hasField('task','owner'))controls+=select('owner','Исполнитель',[['','Все участники'],...db.people.map(p=>[p.id,p.name])],filterOwner);
  if(hasField('task','tag'))controls+=select('tag','Категория',[['','Все категории'],...[...new Set(scoped('tasks').map(t=>t.tag).filter(Boolean))].map(v=>[v,v])],filterTag);
  for(const d of enabledFields(folder,'task').filter(d=>propertyKey(d.id))){
   const values=new Map(scoped('tasks').filter(t=>t[d.id]!==undefined&&t[d.id]!=='').map(t=>[t[d.id],fieldValue(d,t)]));
   controls+=select(d.id,e(d.name),[['','Все значения'],...values],propertyFilters[d.id]||'');
  }
  modal('filter','Фильтр задач',`<form id="filters">${boardFilterFields()}${controls}<div class="form-actions">${btn('clearfilters','','Сбросить')}<button class="btn primary">Применить</button></div></form>`);break;
 }
 case 'clearfilters':filterOwner='';filterTag='';propertyFilters={};boardState().filter={query:'',stage:'',completion:'all',due:'all',from:'',to:''};closeDialog();render();break;
 case 'check':if(await alter(d=>{const c=requireActive(lookup(d,id)?.item).checks[Number(b.dataset.index)];if(c)c.done=b.checked;})){render();detail(id);}else b.checked=!b.checked;break;
 case 'copylink':{const t=lookup(db,id);const url=new URL(location.href);const f=db.folders.find(x=>x.id===t.item.folder);url.hash='/'+f.project+'/'+f.id+'/'+typeView[t.type]+'/'+id+(b.dataset.anchor?'?anchor='+encodeURIComponent(b.dataset.anchor):'');
 try{await navigator.clipboard.writeText(url.href);notify('Ссылка скопирована');}catch{modal('url','Ссылка на объект',input('url','Адрес в этом пространстве',url.href));dlg.querySelector('input').select();}break;}
 case 'remove':requestLifeAction('trash',[id]);break;
 case 'samples':chooseFileSample();break;
 case 'fill-sample':sampleEditor(fileSamples.find(sample=>sample.name===id));break;
 case 'edit-content':sampleEditor(null,lookup(db,id).item);break;
 case 'upload':$('#upload').click();break;
 case 'transfer':showTransfer();break;
 case 'export':if(!accessExport())return;exportModal();break;
 case 'import':$('#import-file').click();break;
 case 'confirmimport':await executeWorkspaceImport();break;
 }
});
document.addEventListener('submit',async ev=>{
 if(ev.target.matches('#sync-grant,#sync-conflicts,#report-form,#qa-form,#trial-form,#project-settings,#assessment-form,#assessment-scales,#decision-form,#decision-cancel,#term-form,[data-question-form],[data-chat-compose],#chat-edit-form,#chat-channel-form,#board-columns-form,#board-action-form,#canvas-element-form,#canvas-frame-members-form,#canvas-transform-form'))return;
 const f=ev.target;ev.preventDefault();if(f.dataset.busy)return;
 const data=Object.fromEntries(new FormData(f));for(const k in data)data[k]=String(data[k]).trim();
 if((f.id==='editor'&&f.dataset.type==='message'&&!data.body)||('title' in data&&!data.title)||('sprint' in data&&!data.sprint)||('text' in data&&!data.text)){notify('Введите текст');return;}
 f.dataset.busy='1';
 try{
 if(f.id==='stage-form'){
  if(await alter(d=>addStage(d,f.dataset.folder,data.name))){closeDialog();render();notify('Столбец добавлен');}
 }
 if(f.id==='modules-form'){
  const selected=moduleKeys.filter(k=>data['module_'+k]);
  if(!selected.length){notify('Оставьте хотя бы один раздел папки.');return;}
  const tools=Object.keys(projectToolLabels).filter(key=>data['tool_'+key]);
  const target=f.moduleTarget;
  const ok=await alter(d=>{
   validateFolderTarget(d,target);
   const item=d.folders.find(x=>x.id===target.parentId);
   if(JSON.stringify([activeModules(item),item.projectTools||[]])!==f.initialModules)throw Error('Разделы изменились в другой вкладке. Откройте настройки заново.');
   item.modules=selected;
   if(tools.length)item.projectTools=tools;else delete item.projectTools;
  });
  if(ok&&f.isConnected&&dlg.open){
   closeDialog();
   if(view==='project')render();
   else route(selected.includes(view==='mine'?'kanban':view)?view:selected[0],target.parentId);
  }
 }
 if(f.id==='builtin-form'||f.id==='field-form')await saveFieldForm(f,data);
 if(f.id==='workspace-settings'){
  if(![data.teamName,data.projectName,...(f.dataset.folder?[data.folderName]:[]),data.profileName].every(Boolean)){notify('Введите названия и имя.');return;}
  if(await alter(d=>{const targetProject=requireActive(d.projects.find(p=>p.id===f.dataset.project)),targetFolder=f.dataset.folder?requireActive(d.folders.find(x=>x.id===f.dataset.folder)):null;if(targetFolder&&targetFolder.project!==targetProject.id)throw Error('Папка перемещена в другой проект. Откройте настройки заново.');d.teamName=data.teamName;targetProject.title=data.projectName;if(targetFolder)targetFolder.title=data.folderName;
   const p=d.people.find(p=>p.id===currentUser);p.name=data.profileName;p.initials=initials(p.name);
  })){closeDialog();render();}
 }
 if(f.id==='add-person'&&data.name&&await alter(d=>d.people.push({id:uid(),name:data.name,initials:initials(data.name),tone:'blue'}))){render();showTeam();}
 if(f.id==='sample-editor')await saveSample(f,ev.submitter?.value==='download');
 if(f.id==='editor')await recordAction(f.dataset.type,data,f.dataset.id,f);
 if(f.id==='filters'){if(data.boardFrom&&!calValidDay(data.boardFrom)||data.boardTo&&!calValidDay(data.boardTo)||data.boardFrom&&data.boardTo&&data.boardFrom>data.boardTo){notify('Проверьте диапазон дат.');return;}boardState().filter={query:data.boardQuery||'',stage:data.boardStage||'',completion:data.boardCompletion||'all',due:data.boardDue||'all',from:data.boardFrom||'',to:data.boardTo||''};filterOwner=data.owner||'';filterTag=data.tag||'';propertyFilters=Object.fromEntries(Object.entries(data).filter(([k,v])=>propertyKey(k)&&v));closeDialog();render();}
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
  try{const file=f.files[0];if(file.size>WORKSPACE_IMPORT_MAX_BYTES)throw Error('JSON-копия превышает 100 МиБ. Импортируйте меньшую выборку.');
  const {model,missingReasons}=prepareWorkspaceFile(JSON.parse(await file.text()));
  pendingImport=model;showWorkspaceImport(model,file.name+(missingReasons?' · Решений без обоснования: '+missingReasons+'. Добавлена пометка об отсутствии данных.':''));
  }catch(err){notify(err instanceof SyntaxError?'Файл не является корректной копией JSON.':err.message);}f.value='';
 }
});
document.addEventListener('input',ev=>{if(ev.target.id==='query'){searchTerm=ev.target.value;updateSearch();}});
document.addEventListener('keydown',ev=>{
 if(project&&(ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){ev.preventDefault();searchModal();}
});
dlg.addEventListener('cancel',ev=>{ev.preventDefault();dismiss();});
function onBackdrop(ev){
 const r=dlg.getBoundingClientRect();
 return ev.target===dlg&&(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom);
}
let backdropPointer=null;
dlg.addEventListener('pointerdown',ev=>{
 backdropPointer=ev.button===0&&onBackdrop(ev)?ev.pointerId:null;
},true);
dlg.addEventListener('pointercancel',()=>{backdropPointer=null;});
dlg.addEventListener('pointerup',ev=>{
 if(ev.pointerId!==backdropPointer||!onBackdrop(ev))backdropPointer=null;
},true);
dlg.addEventListener('click',ev=>{
 const close=backdropPointer!==null&&onBackdrop(ev);
 backdropPointer=null;
 if(close)dismiss();
});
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
document.addEventListener('dragstart',ev=>{const c=ev.target.closest('[data-card]');if(!c)return;if(boardState().selecting){ev.preventDefault();return;}dragged=c.dataset.card;dragVersion=lookup(db,dragged)?.item.posRev||0;ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain',dragged);c.classList.add('dragging');});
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
window.addEventListener('hashchange',()=>{
 if(location.hash.startsWith('#shared/')||document.querySelector('[data-shared-page]'))return location.reload();
 if(workspaceReady)paintRoute();
});
let workspaceReloadSerial=0;
async function reloadWorkspaceFromDatabase(){
 const serial=++workspaceReloadSerial;
 try{const record=await workspaceStorage.read();if(serial!==workspaceReloadSerial||record.revision<=workspaceRevision)return;const incoming=upgradeWorkspace(record.payload,true);if(!validModel(incoming))throw Error('Новая редакция пространства повреждена.');db=incoming;reviewJournal=record.review;workspaceRevision=record.revision;readRoute();window.dispatchEvent(new CustomEvent('dreamteam-workspace-change'));
  if(containerOrderDrag||dragged||stick||canvasPan||graphGesture||canvasStrokeGesture||canvasStrokeSaving||canvasRotateGesture||canvasSelectGesture||canvasMarquee||canvasNudge||canvasLayoutDraft||canvasAutoDraft||canvasLayoutSaving||canvasSpacingGesture||canvasTreeGesture)return;
  if(!dlg.open)render();else if(dialogKind==='detail'){render();objectId?detail(objectId):dismiss();}else if(dialogKind==='lifecycle'){render();refreshLifeManager();}else if(dialogKind==='review'){render();reviewPaint();}
 }catch(error){notify(error.message);}
}
workspaceStorage.subscribe(event=>{if(!workspaceReady)return;if(event.legacy){notify('Старая вкладка записала данные прежнего формата. Откройте «Хранилище пространства», чтобы сохранить и импортировать эту копию.');return;}reloadWorkspaceFromDatabase();});
window.addEventListener('focus',()=>{if(workspaceReady)reloadWorkspaceFromDatabase();});
function reminders(){calendarReminders();}
async function startApplication(){
 if(location.hash.startsWith('#shared/'))return accountStart();
 if(cloudOnly&&!syncLink){
  const choose=sessionStorage.getItem('dt-choose-space')==='1';
  sessionStorage.removeItem('dt-choose-space');
  return accountStart(choose);
 }
 $('#app').innerHTML='<div class="storage-startup" role="status">Открываем пространство…</div>';
 let migrated=false;
 try{const record=syncLink?await syncStartup():await workspaceStorage.initialize(packWorkspace(seed()));db=upgradeWorkspace(record.payload,true);reviewJournal=record.review;workspaceRevision=record.revision;migrated=record.migrated;}catch(error){damaged=true;workspaceStorageError=error.message;workspaceRevision=workspaceStorage.revision;}
 if(syncLink&&(damaged||!db.people.some(p=>p.id===syncLink.profile))){
  const note=accountScreen('Пространство недоступно','<button class="btn" data-retry>Повторить</button><button class="btn" data-account-out>Выйти</button>');
  note.textContent=workspaceStorageError||'Профиль участника не найден.';
  $('[data-retry]').onclick=()=>location.reload();
  $('[data-account-out]').onclick=()=>accountExit(note);
  return;
 }
 try{currentUser=person(syncLink?.profile||sessionStorage.getItem('dt-profile')).id;}catch{}
 await initDraftSync();
 initGraph();initCanvas();initCanvasElements();initCanvasTools();initCanvasExchange();initCanvasGroups();initCanvasFrames();initCanvasDrawing();initCanvasTransform();initCanvasLayout();initCanvasAlignment();initCanvasAutoLayout();initCanvasSpacing();initCanvasSnap();initCanvasTree();initCanvasSelection();initCanvasCommands();initTransfer();initWorkspaceStorageUi();initWorkspaceImport();initPersonalNavigation();initDocuments();initLifecycle();initFolderMoves();initContainerOrder();initCalendar();initFiles();initChat();initBoards();paintRoute();reminders();setInterval(reminders,30000);cleanupTrash();setInterval(cleanupTrash,3600000);
 workspaceReady=true;
 if(syncLink&&!damaged){syncStart();if(person(currentUser).name==='Я'&&!dlg.open)syncPanel();}
 if(damaged)notify(workspaceStorageError||'Не удалось открыть сохранённые данные. Доступен импорт JSON-копии.');else if(migrated)notify('Пространство перенесено в локальную базу. Прежний JSON сохранён как резервная копия.');
}
startApplication();
