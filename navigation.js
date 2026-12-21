'use strict';
let navigationState=null,navigationDamaged=false,navigationRecentTimer=0,navigationListUi=null;
function navigationScopeId(){return db.settings?.navigationScopeId||'local';}
function navigationRead(){
 const scope=navigationScopeId();try{const raw=localStorage.getItem(NAVIGATION_KEY);if(!raw){navigationDamaged=false;return navigationState=navigationSeed(scope);}const state=JSON.parse(raw);if(!validNavigationState(state))throw Error('Навигация повреждена.');navigationDamaged=false;return navigationState=state.scopeId===scope?state:navigationSeed(scope);}
 catch{navigationDamaged=true;return navigationState?.scopeId===scope?navigationState:navigationSeed(scope);}
}
function navigationCurrent(){const state=navigationState?.scopeId===navigationScopeId()?navigationState:navigationRead();return state.profiles.find(p=>p.personId===currentUser)||{personId:currentUser,favorites:[],recent:[]};}
async function navigationWrite(change,{silent=false,personId=currentUser,scopeId=navigationScopeId()}={}){
 const write=()=>{try{if(scopeId!==navigationScopeId())return false;const state=structuredClone(navigationRead());if(navigationDamaged)throw Error('Не удалось прочитать данные навигации. Избранное не изменено.');change(state,personId);if(!validNavigationState(state))throw Error('Некорректная навигация.');localStorage.setItem(NAVIGATION_KEY,JSON.stringify(state));navigationState=state;navigationPaint();return true;}catch(error){if(!silent)notify(error.name==='QuotaExceededError'?'Не удалось сохранить избранное: хранилище заполнено.':error.message);return false;}};
 try{return navigator.locks?.request?await navigator.locks.request(NAVIGATION_KEY,write):write();}catch(error){if(!silent)notify(error.message);return false;}
}
function navigationPinned(ref){return navigationCurrent().favorites.some(r=>navigationFavoriteKey(r)===navigationFavoriteKey(ref));}
function navigationPinButton(ref){const target=navigationTarget(db,ref),pinned=navigationPinned(ref),label=(pinned?'Убрать из избранного: ':'В избранное: ')+target.title;return `<button type="button" class="tool navigation-pin" data-navigation-pin="${e(JSON.stringify(ref))}" aria-pressed="${pinned}" aria-label="${e(label)}" title="${e(label)}">${icon('star',16)}</button>`;}
function navigationOpenButton(ref,cls='nav-item navigation-shortcut'){const target=navigationTarget(db,ref);return `<button type="button" class="${cls}" data-navigation-open="${e(JSON.stringify(ref))}" title="${e(target.context||target.reason)}" ${target.available?'':'disabled'}>${icon(target.icon,15)}<span>${e(target.title)}</span></button>`;}
function navigationSidebar(){const p=navigationCurrent();return `<section class="navigation-shortcuts" aria-label="Персональная навигация"><div class="side-label section-label navigation-favorites-heading"><button type="button" data-navigation-list="favorites">Избранное <span>${p.favorites.length}</span></button></div><div class="navigation-favorites-preview">${p.favorites.slice(0,5).map(ref=>navigationOpenButton(ref)).join('')||'<small class="navigation-empty">Добавляйте звёздочкой у проекта, папки или объекта.</small>'}</div>${p.favorites.length>5?'<button type="button" class="add-folder" data-navigation-list="favorites">Все избранные</button>':''}<button type="button" class="nav-item" data-navigation-list="recent">${icon('recent',16)}<span>Недавние переходы</span></button></section>`;}
function navigationPaint(){
 for(const section of document.querySelectorAll('.navigation-shortcuts'))section.outerHTML=navigationSidebar();
 for(const b of document.querySelectorAll('[data-navigation-pin]')){try{const ref=JSON.parse(b.dataset.navigationPin),pinned=navigationPinned(ref),label=(pinned?'Убрать из избранного: ':'В избранное: ')+navigationTarget(db,ref).title;b.setAttribute('aria-pressed',String(pinned));b.setAttribute('aria-label',label);b.title=label;}catch{}}
 if(dlg.open&&dialogKind==='personal-navigation'&&navigationListUi)navigationPaintList();
}
function navigationOpen(ref){const target=navigationTarget(db,ref);if(!target.available){notify(target.reason);return;}closeDialog();if(ref.kind==='project'||!target.folderId){routeProject(target.projectId);return;}route(target.view,target.folderId,target.objectId,false,ref.anchor||'',ref.occurrence||'',ref.version||'');}
function navigationShowList(kind){
 navigationListUi={kind,query:'',personId:currentUser,scopeId:navigationScopeId()};modal('personal-navigation',kind==='favorites'?'Избранное':'Недавние переходы',`<p class="muted">${e(person(currentUser).name)} · локальный профиль. ${kind==='favorites'?'До 100 записей, порядок задаётся стрелками.':'Последние 20 переходов, включая выбранные версии файлов и документов.'}</p><input type="search" id="navigation-query" placeholder="Название или проект…" aria-label="Поиск в персональной навигации"><div id="navigation-rows"></div>${kind==='recent'?'<button type="button" class="btn" data-navigation-act="clear">Очистить недавние</button>':''}`,true);navigationPaintList();$('#navigation-query').focus();
}
function navigationPaintList(){
 const ui=navigationListUi,host=$('#navigation-rows');if(!ui||!host)return;if(ui.personId!==currentUser||ui.scopeId!==navigationScopeId()){host.textContent='Профиль или пространство изменились. Откройте список заново.';return;}
 const focused=host.contains(document.activeElement)?document.activeElement:null,focusAction=focused?.dataset.navigationAct,focusRef=focused?.dataset.navigationRef||focused?.dataset.navigationPin,focusPin=Boolean(focused?.dataset.navigationPin);
 const p=navigationCurrent(),favorites=ui.kind==='favorites',rows=(favorites?p.favorites.map(ref=>({ref})):p.recent).map((r,index)=>({...r,index,target:navigationTarget(db,r.ref)})),query=ui.query.toLocaleLowerCase('ru').trim(),shown=rows.filter(r=>(r.target.title+' '+r.target.context).toLocaleLowerCase('ru').includes(query));
 host.innerHTML=shown.map(r=>`<article class="navigation-record"><div class="navigation-record-title">${navigationOpenButton(r.ref,'navigation-record-open')}<small>${e(r.target.context||r.target.reason)}</small>${r.at?'<small>'+e(new Date(r.at).toLocaleString('ru-RU'))+'</small>':''}</div><div class="navigation-record-actions">${favorites?`<button type="button" class="btn" data-navigation-act="up" data-navigation-ref="${e(JSON.stringify(r.ref))}" aria-label="Выше: ${e(r.target.title)}" ${r.index===0?'disabled':''}>↑</button><button type="button" class="btn" data-navigation-act="down" data-navigation-ref="${e(JSON.stringify(r.ref))}" aria-label="Ниже: ${e(r.target.title)}" ${r.index===rows.length-1?'disabled':''}>↓</button><button type="button" class="btn" data-navigation-act="remove" data-navigation-ref="${e(JSON.stringify(r.ref))}" aria-label="Убрать: ${e(r.target.title)}">${icon('close',14)}</button>`:navigationPinButton({kind:r.ref.kind,id:r.ref.id,...(r.ref.view?{view:r.ref.view}:{})})}</div></article>`).join('')||'<p class="muted navigation-list-empty">'+(query?'Ничего не найдено.':favorites?'Избранное пока пусто.':'Недавних переходов пока нет.')+'</p>';
 if(focusRef){const next=[...host.querySelectorAll(focusPin?'[data-navigation-pin]':'[data-navigation-ref]')].find(b=>(focusPin||b.dataset.navigationAct===focusAction)&&(b.dataset.navigationRef||b.dataset.navigationPin)===focusRef&&!b.disabled);(next||$('#navigation-query'))?.focus({preventScroll:true});}
}
function navigationScheduleRecent(ref){
 if(!validNavigationRef(ref)||!navigationTarget(db,ref).available)return;clearTimeout(navigationRecentTimer);const personId=currentUser,scopeId=navigationScopeId(),at=Date.now();navigationRecentTimer=setTimeout(()=>{navigationRecentTimer=0;navigationWrite((state,id)=>navigationRemember(state,id,ref,at),{silent:true,personId,scopeId});},180);
}
function navigationCurrentRef(){return objectId?{kind:'object',id:objectId,...(objectAnchor?{anchor:objectAnchor}:{}),...(eventOccurrence?{occurrence:eventOccurrence}:{}),...(fileVersionId?{version:fileVersionId}:{})}:folder&&!Object.hasOwn(projectToolLabels,view)?{kind:'folder',id:folder.id,view}:null;}
function initPersonalNavigation(){
 navigationRead();
 document.addEventListener('click',async ev=>{try{
  const pin=ev.target.closest('[data-navigation-pin]');if(pin){const ref=JSON.parse(pin.dataset.navigationPin),desired=!navigationPinned(ref);if(desired&&!navigationTarget(db,ref).available){notify('Этот объект недоступен для избранного.');return;}await navigationWrite((state,id)=>navigationSetFavorite(state,id,ref,desired));return;}
  const open=ev.target.closest('[data-navigation-open]');if(open){navigationOpen(JSON.parse(open.dataset.navigationOpen));return;}
  const list=ev.target.closest('[data-navigation-list]');if(list){navigationShowList(list.dataset.navigationList);return;}
  const action=ev.target.closest('[data-navigation-act]'),ui=navigationListUi;if(!action||!ui||ui.personId!==currentUser||ui.scopeId!==navigationScopeId())return;if(action.dataset.navigationAct==='clear'){clearTimeout(navigationRecentTimer);navigationRecentTimer=0;await navigationWrite((state,id)=>navigationProfile(state,id).recent=[]);return;}
  const ref=JSON.parse(action.dataset.navigationRef);await navigationWrite((state,id)=>action.dataset.navigationAct==='remove'?navigationSetFavorite(state,id,ref,false):navigationMoveFavorite(state,id,ref,action.dataset.navigationAct==='up'?-1:1));
 }catch(error){notify(error.message);}});
 document.addEventListener('input',ev=>{if(ev.target.id==='navigation-query'&&navigationListUi){navigationListUi.query=ev.target.value;navigationPaintList();}});
 window.addEventListener('storage',ev=>{if(ev.key===NAVIGATION_KEY){navigationRead();navigationPaint();}});
 window.addEventListener('dreamteam-workspace-change',()=>{navigationRead();navigationPaint();});
 dlg.addEventListener('close',()=>{if(dlg.open)return;const ui=navigationListUi;navigationListUi=null;if(ui&&!lastFocus?.isConnected)document.querySelector('[data-navigation-list="'+ui.kind+'"]')?.focus({preventScroll:true});});
}
