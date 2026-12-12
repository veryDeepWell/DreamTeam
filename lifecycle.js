'use strict';
const lifeUi={state:'archive',folder:'',type:'',query:'',selected:new Set()};
let pendingLifeAction=null;
const lifeTypeName=type=>type==='graphNode'?'Вершина графа':typeLabel[type];
const lifeDate=time=>new Date(time).toLocaleString('ru-RU',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
function lifeButton(action,label,id='',cls=''){return `<button type="button" class="btn ${cls}" data-life-act="${action}" ${id?did(id):''}>${e(label)}</button>`;}
function lifeBadge(item){return item.deletedAt?'<small class="life-badge deleted">В корзине</small>':item.archivedAt?'<small class="life-badge archived">Архив</small>':'';}
function lifeStateBanner(item){return item.archivedAt?`<div class="life-state-banner">В архиве с ${lifeDate(item.archivedAt)}. Для изменения верните объект в работу.</div>`:'';}
function lifeObjectTools(id){const r=lifeLookup(db,id);if(!r)return '';const item=r.item;return `${r.type!=='graphNode'?lifeButton('move','Переместить',id):''}${lifeButton(item.archivedAt?'unarchive':'archive',item.archivedAt?'Вернуть в работу':'В архив',id)}${lifeButton('trash','В корзину',id)}`;}
function deletedObjectDetail(id){
 const r=lifeLookup(db,id);if(!r)return;const days=trashRetentionDays(db),deadline=days?r.item.deletedAt+days*86400000:0;
 modal('deleted-detail','Объект в корзине',`<div class="life-tombstone">${icon('trash',32)}<h3>${e(labelOf(r.item))}</h3><p>Удалён ${lifeDate(r.item.deletedAt)}.</p><p class="muted">${days?'Хранится до '+lifeDate(deadline)+'. Очистка выполняется при открытии приложения и во время его работы.':'Хранится до ручного удаления.'}</p><p class="muted">При восстановлении сохранятся ID, содержимое и связи${r.item.archivedAt?'; объект вернётся в архив':''}.</p></div><div class="form-actions">${lifeButton('purge','Удалить навсегда',id,'danger')}${lifeButton('restore','Восстановить',id,'primary')}</div>`);
}
function openLifeObject(id){const r=lifeLookup(db,id);if(!r){notify('Объект удалён или недоступен.');return;}if(r.type==='graphNode'){route('graph',r.folder,'',true);if(r.item.deletedAt)deletedObjectDetail(id);else graphDetail(id);}else openObject(id);}
function lifeRows(){return lifeRecords(db).filter(r=>(lifeUi.state==='trash'?r.item.deletedAt:r.item.archivedAt&&!r.item.deletedAt)&&(!lifeUi.folder||r.folder===lifeUi.folder)&&(!lifeUi.type||r.type===lifeUi.type)&&objectText(r.item).toLocaleLowerCase('ru').includes(lifeUi.query.trim().toLocaleLowerCase('ru'))).sort((a,b)=>(b.item.deletedAt||b.item.archivedAt)-(a.item.deletedAt||a.item.archivedAt));}
function lifecycleManager(){
 lifeUi.selected.clear();
 modal('lifecycle','Архив и корзина',`<div class="life-tabs"><button class="btn ${lifeUi.state==='archive'?'primary':''}" data-life-act="tab" data-state="archive">Архив <span id="life-archive-count"></span></button><button class="btn ${lifeUi.state==='trash'?'primary':''}" data-life-act="tab" data-state="trash">Корзина <span id="life-trash-count"></span></button>${lifeButton('settings','Хранение')}</div><div class="life-filters"><input id="life-query" aria-label="Поиск в архиве и корзине" placeholder="Найти объект…" value="${e(lifeUi.query)}"><select id="life-folder" aria-label="Папка архива">${option('','Все папки',lifeUi.folder)}${db.folders.map(f=>option(f.id,db.projects.find(p=>p.id===f.project).title+' / '+folderPathLabel(db,f.id),lifeUi.folder)).join('')}</select><select id="life-type" aria-label="Тип объекта">${option('','Все типы',lifeUi.type)}${[...Object.keys(collections),'graphNode'].map(t=>option(t,lifeTypeName(t),lifeUi.type)).join('')}</select></div><div class="life-bulk"><label class="check"><input type="checkbox" id="life-select-all">Выбрать все</label><span id="life-selected-count"></span>${lifeButton('bulk-restore',lifeUi.state==='trash'?'Восстановить':'Вернуть в работу')}${lifeButton(lifeUi.state==='trash'?'bulk-purge':'bulk-trash',lifeUi.state==='trash'?'Удалить навсегда':'В корзину','','danger')}</div><div id="life-rows"></div><div class="life-bottom"><span id="life-retention"></span>${lifeUi.state==='trash'?lifeButton('empty-trash','Очистить всю корзину','','danger'):''}</div>`,true);
 refreshLifeManager();
}
function refreshLifeManager(){
 if(!$('#life-rows'))return;
 const records=lifeRecords(db),rows=lifeRows(),available=new Set(rows.map(r=>r.item.id));lifeUi.selected=new Set([...lifeUi.selected].filter(id=>available.has(id)));
 $('#life-archive-count').textContent=records.filter(r=>r.item.archivedAt&&!r.item.deletedAt).length;$('#life-trash-count').textContent=records.filter(r=>r.item.deletedAt).length;
 $('#life-rows').innerHTML=rows.length?rows.map(r=>{const f=db.folders.find(f=>f.id===r.folder);return `<article class="life-row"><input type="checkbox" data-life-select="${r.item.id}" aria-label="Выбрать ${e(labelOf(r.item))}" ${lifeUi.selected.has(r.item.id)?'checked':''}><button class="life-row-open" data-life-act="open" ${did(r.item.id)}><b>${e(labelOf(r.item))}</b><small>${lifeTypeName(r.type)} · ${e(db.projects.find(p=>p.id===f.project).title)} / ${e(f.title)}</small><small>${lifeDate(r.item.deletedAt||r.item.archivedAt)}</small></button><div class="life-row-actions">${lifeUi.state==='trash'?lifeButton('restore','Восстановить',r.item.id)+lifeButton('purge','Удалить навсегда',r.item.id,'danger'):lifeButton('unarchive','В работу',r.item.id)+lifeButton('trash','В корзину',r.item.id)}</div></article>`;}).join(''):'<div class="empty"><strong>Объектов не найдено</strong><span>Измените фильтр или вернитесь к работе.</span></div>';
 const days=trashRetentionDays(db);$('#life-retention').textContent=days?'Срок хранения в корзине: '+days+' дн. Очистка при запуске и во время работы приложения.':'Корзина хранится бессрочно до ручного удаления.';
 updateLifeSelection();
}
function updateLifeSelection(){
 const count=lifeUi.selected.size;$('#life-selected-count').textContent=count?'Выбрано: '+count:'';
 for(const b of dlg.querySelectorAll('[data-life-act^="bulk-"]'))b.disabled=!count;
 const all=$('#life-select-all'),total=lifeRows().length;all.checked=total>0&&count===total;all.indeterminate=count>0&&count<total;
}
function requestLifeAction(action,ids){
 const rows=ids.map(id=>lifeLookup(db,id)).filter(Boolean);if(!rows.length){notify('Объекты не найдены.');return;}
 pendingLifeAction={action,ids:rows.map(r=>r.item.id),revisions:Object.fromEntries(rows.map(r=>[r.item.id,r.item.lifecycleRev||0])),manager:dialogKind==='lifecycle'};
 if(action!=='trash'&&action!=='purge'){executeLifeAction();return;}
 const purge=action==='purge';
 modal('life-confirm',purge?'Удалить навсегда?':'Переместить в корзину?',`<p>${rows.length===1?'«'+e(labelOf(rows[0].item))+'»':'Выбрано объектов: '+rows.length+'.'}</p><p class="muted">${purge?'Объекты и их содержимое будут удалены. Восстановление возможно только из ранее сохранённой копии JSON.':'Объекты исчезнут из рабочих разделов. Содержимое и ссылки сохранятся для восстановления.'}</p><div class="form-actions">${lifeButton('cancel-action','Отмена')}${lifeButton('confirm-action',purge?'Удалить навсегда':'В корзину','',purge?'danger':'primary')}</div>`);
}
async function executeLifeAction(){
 const action=pendingLifeAction;if(!action)return;const button=dlg.querySelector('[data-life-act="confirm-action"]');if(button?.disabled)return;if(button)button.disabled=true;
 const rows=action.ids.map(id=>lookup(db,id)),canvasFolder=rows[0]?.item.folder,canvasOnly=action.action!=='purge'&&rows.every(r=>r?.type==='note'&&r.item.folder===canvasFolder),write=canvasOnly?fn=>canvasTransaction(canvasFolder,fn):alter;
 const ok=await write(d=>{for(const id of action.ids){const r=lifeLookup(d,id);if(!r||(r.item.lifecycleRev||0)!==action.revisions[id])throw Error('Состояние объекта изменилось. Обновите список и повторите действие.');}if(action.action==='purge')purgeObjects(d,action.ids);else for(const id of action.ids)changeObjectState(d,id,action.action,action.revisions[id]);});
 if(!ok){if(button)button.disabled=false;return;}
 pendingLifeAction=null;closeDialog();render();
 if(action.manager)lifecycleManager();
 else if(['archive','unarchive','restore'].includes(action.action))openLifeObject(action.ids[0]);
 else if(folder)route(view,folder.id,'',true);
 notify({archive:'Объект перенесён в архив',unarchive:'Объект возвращён в работу',trash:'Перемещено в корзину',restore:'Объект восстановлен',purge:'Удалено навсегда'}[action.action]);
}
function moveObjectModal(id){
 const r=lookup(db,id);if(!r||r.item.deletedAt){notify('Сначала восстановите объект.');return;}
 if(r.type==='message'&&r.item.threadId){notify('Ответ переносится вместе с веткой. Откройте исходное сообщение.');return;}
 const options=db.folders.filter(f=>f.id!==r.item.folder).map(f=>[f.id,db.projects.find(p=>p.id===f.project).title+' / '+folderPathLabel(db,f.id)]);
 if(!options.length){notify('Создайте ещё одну папку для переноса.');return;}
 modal('move-object','Переместить объект',`<form id="move-object-form" ${did(id)} data-revision="${r.item.lifecycleRev||0}"><p>${e(labelOf(r.item))}</p>${select('folder','Целевая папка',options,options[0][0])}<div id="move-object-stage"></div><label class="check"><input name="enableModule" type="checkbox" checked>Показать раздел «${moduleNames[typeView[r.type]]}» в целевой папке</label><p class="muted">ID и связи сохранятся. Пользовательские поля переедут со значениями; новые поля будут скрыты в обзоре. Конфликтующие схемы полей сохранятся раздельно.</p>${saveBar('Переместить')}</form>`);
 updateMoveStages();
 if(r.type==='message'){const count=db.messages.filter(m=>m.threadId===id).length;const p=document.createElement('p');p.className='dialog-notice';p.textContent='Сообщение и вся ветка ('+count+' ответов) перейдут в канал «Общий» целевой папки. ID, состояния и вложения сохранятся.';$('#move-object-form').prepend(p);}
}
function updateMoveStages(){const form=$('#move-object-form');if(!form)return;const r=lookup(db,form.dataset.id),target=db.folders.find(f=>f.id===form.elements.folder.value);$('#move-object-stage').innerHTML=r?.type==='task'?select('stage','Столбец целевого канбана',boardStages(target).map(s=>[s.id,s.name]),boardStages(target).some(s=>s.id===r.item.stage)?r.item.stage:boardStages(target)[0].id):'';}
async function cleanupTrash(){if(damaged||!expiredObjectIds(db).length)return;const ok=await alter(d=>purgeObjects(d,expiredObjectIds(d)));if(ok){if(!dlg.open)render();else if(dialogKind==='lifecycle')refreshLifeManager();else if(dialogKind==='deleted-detail'){closeDialog();if(folder)route(view,folder.id,'',true);}}}
function initLifecycle(){
 document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-life-act]');if(!b)return;const a=b.dataset.lifeAct,id=b.dataset.id;
  if(a==='manager'){lifecycleManager();return;}if(a==='open'){openLifeObject(id);return;}if(a==='move'){moveObjectModal(id);return;}
  if(a==='tab'){lifeUi.state=b.dataset.state;lifecycleManager();return;}
  if(['archive','unarchive','trash','restore','purge'].includes(a)){requestLifeAction(a,[id]);return;}
  if(a==='confirm-action'){executeLifeAction();return;}
  if(a==='cancel-action'){const wasManager=pendingLifeAction?.manager;pendingLifeAction=null;if(wasManager)lifecycleManager();else if(objectId)detail(objectId);else closeDialog();return;}
  if(a.startsWith('bulk-')){const action=a==='bulk-restore'?(lifeUi.state==='trash'?'restore':'unarchive'):a==='bulk-purge'?'purge':'trash';requestLifeAction(action,[...lifeUi.selected]);return;}
  if(a==='empty-trash'){requestLifeAction('purge',lifeRecords(db).filter(r=>r.item.deletedAt).map(r=>r.item.id));return;}
  if(a==='settings'){modal('life-settings','Хранение корзины',`<form id="life-settings-form">${input('days','Дней хранения (0 — бессрочно)',trashRetentionDays(db),'number',true)}<p class="muted">После сохранения срока просроченные объекты будут удалены. Очистка выполняется при запуске приложения и во время его работы. Архив хранится без ограничения срока.</p>${saveBar()}</form>`);const days=$('#life-settings-form [name="days"]');days.min='0';days.max='365';days.step='1';}
 });
 document.addEventListener('input',ev=>{if(ev.target.id==='life-query'){lifeUi.query=ev.target.value;lifeUi.selected.clear();refreshLifeManager();}});
 document.addEventListener('change',ev=>{
  const el=ev.target;if(el.id==='life-folder'||el.id==='life-type'){lifeUi[el.id==='life-folder'?'folder':'type']=el.value;lifeUi.selected.clear();refreshLifeManager();}
  if(el.dataset.lifeSelect){if(el.checked)lifeUi.selected.add(el.dataset.lifeSelect);else lifeUi.selected.delete(el.dataset.lifeSelect);updateLifeSelection();}
  if(el.id==='life-select-all'){lifeUi.selected=new Set(el.checked?lifeRows().map(r=>r.item.id):[]);refreshLifeManager();}
  if(el.form?.id==='move-object-form'&&el.name==='folder')updateMoveStages();
 });
 document.addEventListener('submit',async ev=>{
  const form=ev.target;if(!['move-object-form','life-settings-form'].includes(form.id))return;ev.preventDefault();if(form.dataset.lifeBusy)return;form.dataset.lifeBusy='1';
  try{
   const data=new FormData(form);
   if(form.id==='move-object-form'){
    const id=form.dataset.id,destination=String(data.get('folder'));
    if(await alter(d=>{const ref=lookup(d,id);moveWorkspaceObject(d,id,destination,String(data.get('stage')||''),Number(form.dataset.revision));if(data.has('enableModule')){const f=d.folders.find(f=>f.id===destination);f.modules=[...new Set([...activeModules(f),typeView[ref.type]])];}})){closeDialog();render();openObject(id);notify('Объект перемещён');}
   }else if(await alter(d=>{d.settings={...d.settings,trashRetentionDays:Number(data.get('days'))};purgeObjects(d,expiredObjectIds(d));})){closeDialog();render();lifecycleManager();}
  }finally{delete form.dataset.lifeBusy;}
 });
}
