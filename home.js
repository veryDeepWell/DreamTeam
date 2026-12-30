'use strict';
let profilePageId='';
const projectFolds=new Map();
function projectExpanded(id){return projectFolds.get(id)??(view!=='person'&&id===project?.id);}
function goPage(hash,replace=false){
 mobileNav=false;
 if(replace)history.replaceState(null,'',hash);
 if(location.hash===hash)paintRoute();else location.hash=hash;
}
function toolRecordUrl(key,pid,url){
 return view===key&&project.id===pid?location.hash.split('?')[0]+'?'+url.split('?')[1]:url;
}
function readHomeRoute(p,f,v,id,query){
 if(id)return false;
 const params=new URLSearchParams(query);
 const detail=params.has('variable')?'variables':params.has('question')?'questions':params.has('term')?'glossary':params.has('decision')?'decisions':params.has('assessment')?'assessments':'';
 if(p==='@person'||!p){
  view='person';profilePageId=person(f&&activeProfile(f)?f:currentUser).id;folder=null;objectId='';return true;
 }
 if(detail==='assessments'&&project.assessments?.some(r=>r.id===params.get('assessment')&&r.kind==='risk')){view='project';folder=null;objectId='';return true;}
 if(!f&&!detail){view='project';folder=null;objectId='';return true;}
 const key=detail||(Object.hasOwn(projectToolLabels,v)?v:'');
 if(!key)return false;
 const dest=db.folders.find(x=>x.id===f&&x.project===project.id);
 folder=dest?.projectTools?.includes(key)?dest:null;
 if(folder)for(const parent of folderTreePath(db,folder.id).slice(0,-1))collapsedFolderTrees.delete(parent.id);
 view=key;objectId='';
 if(!detail&&!folder&&f!=='@')history.replaceState(null,'','#/'+project.id+'/@/'+key);
 return true;
}
function mountTool(html){
 const counter=['review','questions'].includes(view)?`<small data-unread="${view}" title="Непрочитанные"></small>`:'';
 $('#tool-page').innerHTML=`<div class="page-title"><span class="home-icon">${icon(projectToolIcons[view],23)}</span><div><small>${e(project.title)}</small><h1>${projectToolLabels[view]} ${counter}</h1></div></div>${html}`;
 refreshToolCounters();
}
function renderToolPage(){
 const show={proposals:()=>proposalList(),questions:questionList,review:reviewList,decisions:decisionList,assessments:assessmentList,glossary:termList,variables:variableList};
 show[view]();
}
function refreshToolCounters(){
 for(const el of document.querySelectorAll('[data-unread]')){
  const n=el.dataset.unread==='review'?reviewFilter(reviewRows(db,reviewJournal,currentUser,project.id),{mode:'unread'}).length:(project.questions||[]).filter(questionUnread).length;
  el.textContent=n||'';el.hidden=!n;
 }
}
function projectParticipants(p,objects){
 if(p.participantIds)return p.participantIds.filter(activeProfile);
 const result=new Set();
 for(const {pid,item} of objects.values())if(pid===p.id){
  for(const key of ['owner','to','actor','versionOwner','versionBy'])if(item[key])result.add(item[key]);
  for(const k of ['members','participants'])if(Array.isArray(item[k]))for(const id of item[k])result.add(id);
  for(const key of ['comments','answers','history','versions'])if(Array.isArray(item[key]))for(const v of item[key])for(const field of ['owner','actor','by'])if(v[field])result.add(v[field]);
 }
 return db.people.filter(x=>activeProfile(x.id)&&result.has(x.id)).map(x=>x.id);
}
function homeMember(id){
 return `<button type="button" class="home-member" data-act="person-home" ${did(id)}>${avatar(id)}<span>${e(person(id).name)}</span>${icon('chevron',14)}</button>`;
}
function projectSettings(){
 const p=project,target=makeFolderTargetPlan(db,p.id),members=projectParticipants(p,reviewObjects(db));
 const stamp=x=>JSON.stringify([x.description,x.participantIds]);
 const before=stamp(p);
 modal('project-settings','Описание и команда',`<form id="project-settings"><label>Краткое описание<textarea name="description" rows="4">${e(p.description)}</textarea></label>
 <h3>Участники проекта</h3><div class="qa-links">${db.people.filter(x=>activeProfile(x.id)).map(x=>`<label class="check"><input name="member" type="checkbox" value="${x.id}" ${members.includes(x.id)?'checked':''}>${e(x.name)}</label>`).join('')}</div>
 <small>После сохранения состав команды задаётся вручную. Этот список не управляет правами доступа.</small>${saveBar()}</form>`);
 const form=$('#project-settings');
 form.onsubmit=async ev=>{
  ev.preventDefault();if(form.dataset.busy)return;
  const data=new FormData(form);form.dataset.busy='1';
  const ok=await alter(d=>{
   validateFolderTarget(d,target);const dest=d.projects.find(x=>x.id===p.id);
   if(stamp(dest)!==before)throw Error('Состав или описание изменились. Откройте настройки заново.');
   dest.description=data.get('description').trim();dest.participantIds=data.getAll('member');
  });
  delete form.dataset.busy;
  if(ok&&form.isConnected&&dlg.open){closeDialog();render();}
 };
}
function projectStats(p){
 const folders=folderTreeRows(db,p.id).map(x=>x.folder),ids=new Set(folders.map(f=>f.id));
 const contents=Object.fromEntries(Object.entries(workspaceSections).map(([key,col])=>[key,db[col].filter(t=>ids.has(t.folder)&&isActive(t))]));
 const done=contents.kanban.filter(t=>taskCompleted(db,t)).length;
 const count=Object.fromEntries(Object.entries(contents).map(([key,list])=>[key,list.length]));
 count.reports=folders.reduce((sum,f)=>sum+(f.reports||[]).filter(isActive).length,0);
 count.graph=folders.reduce((sum,f)=>sum+folderGraph(f).nodes.filter(isActive).length,0);
 return {folders,done,count,tasks:contents.kanban};
}
function projectDirectory(folders,records={}){
 const tools=Object.keys(projectToolLabels).map(k=>`<button class="home-tile" ${view===k?'aria-current="page"':''} data-act="project-tool" data-tool="${k}">${icon(projectToolIcons[k],18)}<span>${projectToolLabels[k]}</span><b>${records[k]??"→"}</b></button>`).join('');
 const paths=folders.map(f=>`<section class="home-path"><header><b>${icon('folder',15)} ${e(folderPathLabel(db,f.id))}</b><button class="btn home-modules" data-act="modules" ${did(f.id)} aria-label="Настроить разделы папки ${e(f.title)}">${icon('grid',15)}Настроить</button></header><div>${visibleModules(f).map(k=>`<button class="btn" ${folder?.id===f.id&&view===k?'aria-current="page"':''} data-home-folder="${f.id}" data-view="${k}">${icon(viewIcons[k],14)}${moduleNames[k]}</button>`).join('')}</div></section>`).join('');
 return `<nav class="home-directory" aria-label="Инструменты и папки проекта">
 <label class="search-input directory-filter">${icon('search',16)}<input type="search" placeholder="Найти инструмент или папку" aria-label="Найти инструмент или папку"></label>
 <p hidden class="muted" data-directory-empty>Подходящих разделов нет.</p>
 <h2>Инструменты проекта</h2><div class="home-tools">${tools}</div>
 <div class="home-heading"><h2>Папки и разделы</h2>${btn('newfolder','plus','Новая папка')}</div>
 ${paths||'<p class="empty-project">В проекте пока нет папок.</p>'}</nav>`;
}
document.addEventListener('input',ev=>{
 const nav=ev.target.closest('.directory-filter')?.closest('.home-directory');if(!nav)return;
 const terms=ev.target.value.toLocaleLowerCase('ru').trim().split(/\s+/);
 const matches=text=>terms.every(t=>text.toLocaleLowerCase('ru').includes(t));
 const tools=nav.querySelector('.home-tools');
 for(const b of tools.children)b.hidden=!matches(b.querySelector('span').textContent);
 tools.hidden=tools.previousElementSibling.hidden=!tools.querySelector('button:not([hidden])');
 for(const path of nav.querySelectorAll('.home-path')){
  const name=path.querySelector('header b').textContent;
  for(const b of path.querySelectorAll('[data-home-folder]'))b.hidden=!matches(name+' '+b.textContent);
  path.hidden=!matches(name)&&!path.querySelector('[data-home-folder]:not([hidden])');
 }
 const anyFolder=!!nav.querySelector('.home-path:not([hidden])');
 nav.querySelector('.home-heading').hidden=!!ev.target.value&&!anyFolder;
 nav.querySelector('[data-directory-empty]').hidden=!tools.hidden||anyFolder||!ev.target.value;
});
function projectHome(){
 if(new URLSearchParams(location.hash.split('?')[1]).has('impact'))return impactPage();
 const p=project,{folders,done,count,tasks}=projectStats(p),people=projectParticipants(p,reviewObjects(db));
 const since=new Date(nearDay(-6)+'T00:00:00').getTime();
 const changes=reviewRows(db,reviewJournal,currentUser,p.id).filter(r=>r.event.at>=since&&!r.muted);
 const records={proposals:'→',review:changes.length,questions:p.questions?.filter(isActive).length||0,glossary:p.glossary?.length||0,variables:p.variables?.filter(v=>!v.removed).length||0,assessments:p.assessments?.filter(r=>r.kind==='assumption').length||0,decisions:p.decisions?.length||0};
 const recent=changes.slice(0,6).map(r=>`<button class="home-change" data-home-event="${r.event.id}">${avatar(r.event.actor,true)}<span><b>${e(labelOf(r.item))}</b><small>${e(person(r.event.actor).name)} · ${e(r.event.changes.join(' · '))}</small></span><time>${e(dayName(r.event.at))}</time></button>`).join('');

 const totals=moduleKeys.filter(k=>count[k]||folders.some(f=>activeModules(f).includes(k))).map(k=>`<div><small>${moduleNames[k]}</small><b>${count[k]}</b></div>`).join('');

 return `<div class="home-page project-home"><div class="page-title"><span class="home-icon">${icon('box',25)}</span><div><small>Проект</small><h1>${e(p.title)}</h1></div>${tool('project-settings','edit','Описание и команда')}${syncLink?btn('access-settings','','Права'):''}</div>
 <p class="home-description">${e(p.description||'Добавьте краткое описание проекта.')}</p>
 <div class="home-stats">${totals}</div>
 <div class="detail-tools">${impactButton()}</div>
 ${tasks.length?`<div class="home-progress"><span>Завершено задач · ${done} из ${tasks.length}</span><progress max="${tasks.length}" value="${done}"></progress></div>`:''}
 <div class="home-columns"><section class="home-panel"><div class="home-heading"><h2>За последние 7 дней</h2><button class="btn" data-home-week>Все изменения · ${changes.length}</button></div>${recent||'<p class="muted">За неделю в журнале нет изменений.</p>'}</section>
 <section class="home-panel"><div class="home-heading"><h2>Участники · ${people.length}</h2>${tool('project-settings','edit','Изменить состав')}</div>
 ${p.participantIds?'':'<p class="muted">По назначениям и авторству в проекте</p>'}${people.map(homeMember).join('')||'<p class="muted">Участники пока не указаны.</p>'}</section></div>
 ${projectDiagnostics(p)}
 ${projectDirectory(folders,records)}</div>`;
}
function personHome(){
 const who=person(profilePageId),objects=reviewObjects(db);
 const involved=syncLink&&who.id===currentUser?db.projects.filter(isActive):db.projects.filter(p=>projectParticipants(p,objects).includes(who.id));
 const cards=involved.map(p=>{
  const {tasks,folders}=projectStats(p),mine=tasks.filter(t=>t.owner===who.id),open=mine.filter(t=>!taskCompleted(db,t));
  const questions=(p.questions||[]).filter(q=>isActive(q)&&q.to===who.id&&!questionChoice(q));
  return `<section class="home-panel"><div class="home-heading"><button class="home-project" data-act="project" ${did(p.id)}>${icon('box',18)}${e(p.title)}${icon('chevron',15)}</button></div>
  <p class="home-description">${e(p.description)}</p><p class="muted">Папок · ${folders.length} &nbsp; Задач в работе · ${open.length} &nbsp; Открытых вопросов · ${questions.length}</p>
  ${open.slice(0,4).map(t=>`<button class="related" data-act="open" ${did(t.id)}>${icon('circle',14)}${e(t.title)}</button>`).join('')}
  ${who.id===currentUser?folders.filter(f=>activeModules(f).includes('kanban')&&mine.some(t=>t.folder===f.id)).map(f=>`<button class="related" data-home-folder="${f.id}" data-view="mine">${icon('mine',14)}Мои задачи · ${e(folderPathLabel(db,f.id))}</button>`).join(''):''}
  ${questions.slice(0,3).map(q=>`<a class="related" href="${e(questionHash(p.id,q.id,'',true))}">${icon('chat',14)}${e(q.title)}</a>`).join('')}</section>`;
 }).join('');
 return `<div class="home-page"><div class="page-title">${avatar(who.id)}<div><small>${who.id===currentUser?'Моя страница':'Участник'}</small><h1>${e(who.name)}</h1></div>${tool('team','dots','Команда и настройки')}</div>
 <div class="home-heading"><h2>Проекты · ${involved.length}</h2>${syncLink?.access&&syncLink.user!==syncLink.owner?'':btn('newproject','plus','Новый проект')}</div>
 <div class="person-projects">${cards||'<p class="muted">Участие в проектах пока не указано.</p>'}</div>
 </div>`;
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-home-folder],[data-home-event],[data-home-week]');if(!b)return;
 if(b.dataset.homeFolder)route(b.dataset.view,b.dataset.homeFolder);
 else if(b.dataset.homeEvent)reviewOpen(b.dataset.homeEvent);
 else goPage('#/'+project.id+'/@/review?week=1');
});

