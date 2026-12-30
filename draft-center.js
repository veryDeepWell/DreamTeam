'use strict';
const draftLabels={
 'question-create':'Вопрос','question-reply':'Ответ',document:'Документ',editor:'Карточка',
 comment:'Комментарий',check:'Чек-лист',chat:'Сообщение','chat-edit-form':'Правка сообщения',
 'chat-channel-form':'Канал','calendar-event-form':'Событие','canvas-element-form':'Элемент доски',
 'graph-node-form':'Вершина графа','sample-editor':'Текстовый файл','stage-form':'Столбец',
 'project-settings':'Описание проекта','field-form':'Поле','rename-project':'Название проекта',
 impact:'Последствия',variable:'Переменная','first-project':'Новый проект',term:'Термин',decision:'Решение','decision-cancel':'Отмена решения',
 assessment:'Тест или риск',trial:'Прогон','qa-step':'Шаг теста','qa-bug':'Баг',
 'qa-batch':'Пакетный прогон','qa-outcome':'Итог теста','report-builder':'Форма отчёта',
 'report-edit':'Отчёт','report-process':'Обработка отчёта'
};
function draftText(value){
 if(!value)return 'Удалено';
 const lines=[];
 function collect(x){
  if(typeof x==='string'&&x.trim())lines.push(x);
  if(Array.isArray(x))x.forEach(collect);
  else if(x&&typeof x==='object')for(const [k,v] of Object.entries(x)){
   if(!['id','kind','fileId','versionId','links'].includes(k))collect(v);
  }
 }
 if(value.fields)for(const [name,f] of Object.entries(value.fields)){
  if(!['omitted','extra'].includes(name))collect(f.value);
 }
 else{collect(value.title);collect(value.body);collect(value.blocks);}
 return lines.join('\n')||'Изменены параметры или вложения';
}
function draftItems(){
 const items=[];
 for(const [key,row] of draftRows){
  const parts=draftParts(key);if(!parts||row.deleted&&!row.conflict)continue;
  const [pid,type,id]=parts,p=db.projects.find(x=>x.id===pid);
  if(!p&&type!=='first-project')continue;
  const label=type==='editor'?({task:'Задача',folder:'Папка',project:'Проект',note:'Заметка'})[id]:draftLabels[type];
  const subject=type==='question-reply'?p.questions?.find(q=>q.id===id)?.title:'';
  items.push({key,row,parts,title:[p?.title,label,subject].filter(Boolean).join(' · ')});
 }
 for(const f of db.folders){
  for(const report of f.reports||[]){
   if(!report.draft||report.author!==currentUser||!isActive(report))continue;
   const p=db.projects.find(x=>x.id===f.project);
   if(p)items.push({report,f,title:[p.title,'Отчёт',report.title||report.schema.title].join(' · '),row:{info:{at:report.updated}}});
  }
 }
 return items.sort((a,b)=>Number(!!b.row.conflict)-Number(!!a.row.conflict)||b.row.info.at-a.row.info.at);
}
function draftState(row){
 if(row?.conflict)return 'Две версии · выберите в черновиках';
 if(!syncLink||!row?.base)return 'На этом устройстве';
 return row.dirty?'Изменено на этом устройстве':'Копия в облаке';
}
function updateDraftIndicators(){
 const count=draftItems().length;
 for(const el of document.querySelectorAll('[data-draft-count]'))el.textContent=count||'';
 for(const el of document.querySelectorAll('[data-draft-state]')){
  const row=draftRows.get(el.dataset.draftState);
  el.textContent=row&&!row.deleted?' · '+draftState(row):'';
 }
}
function openDraftCenter(){
 mobileNav=false;document.querySelector('#app')?.classList.remove('nav-open');
 modal('draft-center','Мои черновики',`<div class="draft-actions"><input type="search" placeholder="Поиск по тексту и проекту" aria-label="Поиск черновиков">${syncLink?'<button class="btn" type="button" data-draft-pull>Получить из облака</button>':''}</div>
 <p class="muted" role="status"></p><div class="draft-list"></div>`,true);
 const search=dlg.querySelector('input');
 search.oninput=paintDraftCenter;
 const refresh=dlg.querySelector('.draft-actions button');
 if(refresh)refresh.onclick=()=>transferDraft();
 paintDraftCenter();
}
function paintDraftCenter(){
 const list=dlg.querySelector('.draft-list');if(!list)return;
 const query=dlg.querySelector('input').value.toLowerCase().trim();
 const pull=dlg.querySelector('[data-draft-pull]');
 if(pull)pull.disabled=!!draftRunning;
 dlg.querySelector('[role=status]').textContent=draftRunning?'Обмен с облаком…':draftError||(syncLink?'Личные черновики сохраняются в этом браузере. Чтобы продолжить на другом устройстве, отправьте нужный черновик, затем нажмите там «Получить из облака». Отчёты сохраняются в проекте.':'Черновики этого браузера и ваши отчёты в проекте.');
 list.replaceChildren();
 for(const item of draftItems()){
  const {key,title,row}=item,local=item.report?rpText(item.report,true):draftText(readDraft(key)),other=row.conflict;
  if(query&&!(title+' '+local+' '+(other?draftText(other.content?.value):'')).toLowerCase().includes(query))continue;
  const card=document.createElement('article');
  card.className='draft-card';
  card.innerHTML=`<small>${item.report?'Отчёт в проекте':e(draftState(row))} · ${e(new Date(row.info.at).toLocaleString('ru-RU'))}</small>
   <b>${e(title)}</b>${other?'<strong>На этом устройстве</strong>':''}
   <pre>${e(other?local:local.slice(0,240))}</pre>
   ${other?`<strong>В облаке</strong><pre>${e(draftText(other.content?.value))}</pre>`:''}
   <div class="draft-actions"><button class="btn primary">${other?'Оставить местную версию':'Продолжить'}</button>
   <button class="btn">${other?'Принять облачную':'Удалить здесь'}</button>
   ${syncLink&&!item.report&&!other&&row.dirty?'<button class="btn" data-draft-send>Отправить в облако</button>':''}
   ${syncLink&&!item.report&&!other&&row.base?'<button class="btn" data-draft-delete>Удалить и из облака</button>':''}</div>`;
  const [resume,remove]=card.querySelectorAll('button');
  if(item.report){
   remove.remove();
   resume.onclick=()=>{
    closeDialog();history.pushState(null,'',rpUrl(item.f));paintRoute();rpFill(item.f,item.report);
   };
   list.append(card);continue;
  }
  if(draftRunning)for(const button of card.querySelectorAll('button'))button.disabled=true;
  const send=card.querySelector('[data-draft-send]'),erase=card.querySelector('[data-draft-delete]');
  if(send)send.onclick=()=>transferDraft(key);
  if(erase)erase.onclick=()=>{
   if(confirm('Удалить черновик в этом браузере и его облачную копию?'))transferDraft(key,true);
  };
  resume.onclick=()=>{
   if(!other)return resumeDraft(item);
   if(!confirm('Заменить облачную версию местной?'))return;
   keepDraftRow(key,{...row,base:other.revision,conflict:null,change:uid()});
   transferDraft(key);
  };
  remove.onclick=()=>{
   if(!confirm(other?'Отказаться от местной версии?':'Удалить черновик только в этом браузере?'))return;
   if(other)acceptDraft(key,other);
   else{chatDrafts.delete(key);writeDraft(key,null);}
   updateDraftIndicators();paintDraftCenter();
  };
  list.append(card);
 }
 if(!list.children.length)list.innerHTML='<p class="muted">'+(query?'Ничего не найдено':'Здесь появятся незавершённые записи.')+'</p>';
}
function resumeDraft({parts,row,key}){
 const [pid,type,a,b,c]=parts;
 const p=db.projects.find(x=>x.id===pid);
 const f=db.folders.find(x=>x.id===row.info.folder&&x.project===pid);
 const run=p?.testRuns?.find(x=>x.id===a);
 const report=f?.reports?.find(x=>x.id===b);
 function go(hash){
  closeDialog();
  if(location.hash!==hash)history.pushState(null,'',hash);
  paintRoute();
 }
 try{
  if(type==='first-project'){closeDialog();const form=$('#editor');if(form.closest('details'))form.closest('details').open=true;form.elements.title.focus();return;}
  if(!p||row.info.folder&&!f)throw Error();
  if(type==='impact')return go(impactUrl(pid,a));
  if(type==='question-reply')return go('#/'+pid+'/@/questions?question='+encodeURIComponent(a));
  if(type==='comment'||type==='check'){
   const t=lookup(db,a)?.item;
   if(!t||!isActive(t))throw Error();
   go('#/'+pid+'/'+t.folder+'/kanban/'+a);
   dlg.querySelector('[data-extra="'+type+'"] input')?.focus();return;
  }
  if(type==='decision-cancel'){
   go(decisionUrl(pid,a));$('#decision-cancel').closest('details').open=true;return;
  }
  const v=row.info.view;
  go('#/'+pid+(f?'/'+f.id+'/'+v:Object.hasOwn(projectToolLabels,v)?'/@/'+v:''));
  switch(type){
   case 'question-create':questionNew(a);break;
   case 'document':documentEditor(a.startsWith('new:')?'':a);break;
   case 'editor':editor(a,b===f?.id||a==='folder'||a==='project'?'':b,{parentId:c,stage:row.info.stage});break;
   case 'calendar-event-form':calendarEventEditor(b,c,row.info.day?{day:row.info.day}:{});break;
   case 'canvas-element-form':b.startsWith('new:')?canvasElementEditor(b.slice(4)):canvasElementEditor('',b);break;
   case 'graph-node-form':graphEditor(b);break;
   case 'field-form':fieldForm(b);break;
   case 'stage-form':document.querySelector('[data-act=newstage]').click();break;
   case 'sample-editor':sampleEditor(fileSamples.find(x=>x.name===b),db.files.find(x=>x.id===b));break;
   case 'project-settings':projectSettings();break;
   case 'rename-project':showTeam(true);break;
   case 'chat':{
    const s=chatState();s.channelId=b;s.threadId=c;s.query='';s.mode='all';render();
    const form=Array.from(document.querySelectorAll('[data-chat-compose]')).find(el=>el.dataset.draftKey===key);
    form.elements.body.focus();break;
   }
   case 'chat-edit-form':chatEditor(b);break;
   case 'chat-channel-form':if(b)chatState().channelId=b;chatChannelEditor(!b);break;
   case 'variable':variableEditor(a);break;
   case 'term':termEditor(a);break;
   case 'decision':decisionEditor(a,b);break;
   case 'assessment':assessmentEditor(a,b);break;
   case 'trial':trialEditor(p.assessments.find(x=>x.id===a));break;
   case 'qa-bug':qaBug(run,b);break;
   case 'qa-batch':qaPrepare(run,b);break;
   case 'qa-step':case 'qa-outcome':{
    qaRun(a);
    const step=type==='qa-step';
    dlg.querySelector('[data-checkrun='+(step?'record':'override')+'][data-id="'+(step?b+'-'+c:b)+'"]').click();break;
   }
   case 'report-builder':rpDesigner(f.reportForms?.find(x=>x.id===b),b===rpBug().title?rpBug():null,f);break;
   case 'report-edit':rpFill(f,report,f.reportForms.find(x=>x.id===report.form),'',null,c!==report.version);break;
   case 'report-process':go(rpUrl(f,a));document.querySelector('[data-rp=process]').click();break;
   default:throw Error();
  }
 }catch{openDraftCenter();notify('Не удалось открыть редактор. Проверьте доступность объекта.');}
}
