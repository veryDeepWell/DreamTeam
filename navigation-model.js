'use strict';
const NAVIGATION_KEY='dreamteam.navigation.v1',NAVIGATION_FAVORITES_MAX=100,NAVIGATION_RECENT_MAX=20;
function navigationSeed(scopeId='local'){return {format:'dreamteam-navigation',version:1,scopeId,profiles:[]};}
function validNavigationRef(ref){
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v),id=v=>typeof v==='string'&&/^[-a-zA-Z0-9_]{1,140}$/.test(v);
 if(!object(ref)||!['project','folder','object'].includes(ref.kind)||!id(ref.id)||Object.keys(ref).some(k=>!['kind','id','view','anchor','occurrence','version'].includes(k)))return false;
 if(ref.view!==undefined&&(!['kanban','mine','canvas','calendar','chat','files','graph','documents'].includes(ref.view)||ref.kind==='project'))return false;
 return ['anchor','occurrence','version'].every(k=>ref[k]===undefined||ref.kind==='object'&&typeof ref[k]==='string'&&ref[k].length>0&&ref[k].length<=200&&!/[\u0000-\u001f]/.test(ref[k]));
}
function navigationFavoriteKey(ref){return ref.kind+':'+ref.id;}
function navigationRecentKey(ref){return navigationFavoriteKey(ref)+(ref.kind==='folder'?':'+(ref.view||''):'');}
function validNavigationState(state){
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v),id=v=>typeof v==='string'&&/^[-a-zA-Z0-9_]{1,140}$/.test(v);
 if(!object(state)||state.format!=='dreamteam-navigation'||state.version!==1||!id(state.scopeId)||!Array.isArray(state.profiles)||state.profiles.length>1000||new Set(state.profiles.map(p=>p?.personId)).size!==state.profiles.length)return false;
 return state.profiles.every(p=>object(p)&&id(p.personId)&&Array.isArray(p.favorites)&&p.favorites.length<=NAVIGATION_FAVORITES_MAX&&p.favorites.every(r=>validNavigationRef(r)&&!r.anchor&&!r.occurrence&&!r.version)&&new Set(p.favorites.map(navigationFavoriteKey)).size===p.favorites.length&&Array.isArray(p.recent)&&p.recent.length<=NAVIGATION_RECENT_MAX&&p.recent.every(r=>object(r)&&validNavigationRef(r.ref)&&Number.isFinite(r.at)&&r.at>=0)&&new Set(p.recent.map(r=>navigationRecentKey(r.ref))).size===p.recent.length);
}
function navigationProfile(state,personId){let p=state.profiles.find(p=>p.personId===personId);if(!p){if(state.profiles.length>=1000)throw Error('Достигнут предел локальных профилей навигации.');p={personId,favorites:[],recent:[]};state.profiles.push(p);}return p;}
function navigationSetFavorite(state,personId,ref,desired){
 if(!validNavigationRef(ref)||ref.anchor||ref.occurrence||ref.version||typeof desired!=='boolean')throw Error('Некорректная ссылка избранного.');const p=navigationProfile(state,personId),key=navigationFavoriteKey(ref),index=p.favorites.findIndex(r=>navigationFavoriteKey(r)===key);
 if(desired&&index<0){if(p.favorites.length>=NAVIGATION_FAVORITES_MAX)throw Error('В избранном уже 100 записей. Уберите ненужную.');p.favorites.push(structuredClone(ref));}else if(!desired&&index>=0)p.favorites.splice(index,1);
}
function navigationMoveFavorite(state,personId,ref,direction){if(![-1,1].includes(direction))throw Error('Некорректный порядок избранного.');const p=navigationProfile(state,personId),index=p.favorites.findIndex(r=>navigationFavoriteKey(r)===navigationFavoriteKey(ref)),to=index+direction;if(index>=0&&to>=0&&to<p.favorites.length)[p.favorites[index],p.favorites[to]]=[p.favorites[to],p.favorites[index]];}
function navigationRemember(state,personId,ref,at=Date.now()){
 if(!validNavigationRef(ref)||!Number.isFinite(at)||at<0)throw Error('Некорректная запись недавнего перехода.');const p=navigationProfile(state,personId),key=navigationRecentKey(ref),old=p.recent.find(r=>navigationRecentKey(r.ref)===key);if(old&&old.at>at)return;
 p.recent=p.recent.filter(r=>navigationRecentKey(r.ref)!==key);p.recent.push({ref:structuredClone(ref),at});p.recent.sort((a,b)=>b.at-a.at);p.recent=p.recent.slice(0,NAVIGATION_RECENT_MAX);
}
function navigationTarget(model,ref){
 const missing=reason=>({available:false,title:reason||'Объект недоступен',reason:reason||'Объект недоступен',context:'',icon:'file'});if(!validNavigationRef(ref))return missing('Некорректная ссылка');
 let project,folder,entry,view;
 if(ref.kind==='project'){project=model.projects.find(p=>p.id===ref.id);folder=project&&model.folders.find(f=>f.project===project.id&&!f.deletedAt&&!f.archivedAt);view=folder&&activeModules(folder)[0];}
 else if(ref.kind==='folder'){folder=model.folders.find(f=>f.id===ref.id);project=folder&&model.projects.find(p=>p.id===folder.project);view=ref.view||(folder&&activeModules(folder)[0]);}
 else{entry=lookup(model,ref.id);folder=entry&&model.folders.find(f=>f.id===entry.item.folder);project=folder&&model.projects.find(p=>p.id===folder.project);view=entry&&({task:'kanban',note:'canvas',event:'calendar',message:'chat',file:'files',document:'documents'})[entry.type];}
 if(ref.kind==='project'&&project&&!folder&&!model.folders.some(f=>f.project===project.id)&&isActive(project))return {available:true,title:project.title,context:'Папок пока нет',projectId:project.id,folderId:'',view:'project',objectId:'',icon:'box'};
 if(!project||!folder||ref.kind==='object'&&!entry)return missing();if(project.deletedAt||folder.deletedAt||entry?.item.deletedAt)return missing('В корзине');if(project.archivedAt||folder.archivedAt)return missing('Проект или папка в архиве');
 if(ref.kind!=='object'&&!activeModules(folder).includes(view==='mine'?'kanban':view))return missing('Раздел отключён');
 if(entry&&ref.version){if(entry.type==='file'&&!fileVersion(entry.item,ref.version)||entry.type==='document'&&!([documentVersionSnapshot(entry.item),...(entry.item.history||[])].some(v=>v.id===ref.version))||!['file','document'].includes(entry.type))return missing('Версия недоступна');}
 if(entry&&ref.occurrence){if(entry.type!=='event')return missing('Вхождение недоступно');try{const normalized=normalizeCalendarEvent(entry.item,calendarDefaultZone(model)),day=ref.occurrence.slice(0,10);if(!calValidDay(day)||!expandCalendarEvent({...normalized,exceptions:[]},day,calDayAdd(day,1),normalized.timeZone).some(o=>o.key===ref.occurrence))return missing('Вхождение недоступно');}catch{return missing('Вхождение недоступно');}}
 if(entry&&ref.anchor){if(entry.type!=='document')return missing('Блок недоступен');const revision=ref.version?[documentVersionSnapshot(entry.item),...(entry.item.history||[])].find(v=>v.id===ref.version):entry.item;if(!revision?.blocks?.some(b=>b.id===ref.anchor))return missing('Блок недоступен');}
 const item=entry?.item,title=ref.kind==='project'?project.title:ref.kind==='folder'?folder.title:item.title||item.body.slice(0,100)||'Сообщение';
 return {available:true,title,context:[project.title,ref.kind==='project'?'':folderPathLabel(model,folder.id),item?.archivedAt?'Архив':'',ref.version?'Закреплённая версия':''].filter(Boolean).join(' · '),projectId:project.id,folderId:folder.id,view,objectId:entry?item.id:'',icon:ref.kind==='project'?'box':ref.kind==='folder'?'folder':({task:'board',note:'canvas',event:'calendar',message:'chat',file:'file',document:'file'})[entry.type]};
}
