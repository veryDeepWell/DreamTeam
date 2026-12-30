'use strict';
function exportModal(){
 const folders=db.projects.map(p=>`<fieldset class="export-project"><legend><label class="check"><input type="checkbox" data-export-project="${p.id}" checked>${e(p.title)}</label></legend>${folderTreeRows(db,p.id).map(({folder:f})=>`<label class="check export-folder"><input type="checkbox" name="folder" value="${f.id}" data-project="${p.id}" checked>${e(folderPathLabel(db,f.id))}</label>`).join('')}</fieldset>`).join('');
 modal('export','Экспорт JSON',`<form id="export-form"><p class="muted">Выберите данные для одного файла DreamTeam. Формат одинаков для полной копии и отдельных разделов.</p><div class="export-columns"><section><h3>Проекты и папки</h3><div class="export-selection">${folders||'<p class="muted">Проектов пока нет.</p>'}</div></section><section><h3>Содержимое</h3>${[...Object.keys(workspaceSections),'graph'].map(key=>`<label class="check"><input type="checkbox" name="section" value="${key}" checked>${moduleNames[key]}</label>`).join('')}<label class="check"><input type="checkbox" name="section" value="questions" checked>Вопросы целых выбранных проектов</label><label class="check"><input type="checkbox" name="section" value="variables" checked>Переменные проектов с историей</label><label class="check"><input type="checkbox" name="section" value="glossary" checked>Словари целых выбранных проектов</label><label class="check"><input type="checkbox" name="section" value="decisions" checked>Журналы решений целых проектов, включая сохранённые выдержки</label><label class="check"><input type="checkbox" name="section" value="reports" checked>Формы и отчёты</label><label class="check"><input type="checkbox" name="section" value="assessments" checked>Тесты, замеры и риски целых проектов с историей</label><label class="check export-linked"><input type="checkbox" name="includeLinked" checked>Включить связанные объекты</label><small class="muted">По ссылкам могут добавиться объекты из других папок и разделов. Если отключить, ссылки на исключённые данные будут удалены из копии.</small></section></div><div id="export-preview" role="status"></div><div class="form-actions">${btn('export-all','','Выбрать всё')}${btn('dismiss','','Отмена')}<button type="submit" class="btn primary">Скачать JSON</button></div></form>`,true);
 const states=document.createElement('div');states.className='export-life-options';states.innerHTML='<label class="check"><input type="checkbox" name="includeArchived" checked>Включить архив</label><label class="check"><input type="checkbox" name="includeDeleted" checked>Включить корзину</label>';$('#export-preview').before(states);
 updateExportPreview();
}
function exportSelection(form){const data=new FormData(form);return {folderIds:data.getAll('folder'),projectIds:[...form.querySelectorAll('[data-export-project]:checked')].map(p=>p.dataset.exportProject),sections:data.getAll('section'),includeLinked:data.has('includeLinked'),includeArchived:data.has('includeArchived'),includeDeleted:data.has('includeDeleted')};}
function exportSnapshot(form){
 const selection=exportSelection(form);
 if(!selection.folderIds.length&&db.projects.length&&!selection.projectIds.some(id=>!db.folders.some(f=>f.project===id)))throw Error('Выберите папку или пустой проект.');
 if(!selection.sections.length)throw Error('Выберите хотя бы один раздел.');
 const result=selectWorkspace(db,selection),snapshot=packWorkspace(result.model);
 snapshot.export={createdAt:new Date().toISOString(),selection};
 return {...result,snapshot};
}
function updateExportPreview(){
 const form=$('#export-form');if(!form)return;const target=$('#export-preview'),submit=form.querySelector('[type="submit"]');
 try{
  const {model:d,linkedCount}=exportSnapshot(form),nodes=d.folders.reduce((n,f)=>n+folderGraph(f).nodes.length,0);
  target.textContent=`Проектов: ${d.projects.length} · папок: ${d.folders.length} · задач: ${d.tasks.length} · заметок: ${d.notes.length} · событий: ${d.events.length} · сообщений: ${d.messages.length} · файлов: ${d.files.length} · документов: ${d.documents.length} · тестов и рисков: ${d.projects.reduce((n,p)=>n+(p.assessments?.length||0),0)} · решений: ${d.projects.reduce((n,p)=>n+(p.decisions?.length||0),0)} · терминов: ${d.projects.reduce((n,p)=>n+(p.glossary?.length||0),0)} · вопросов: ${d.projects.reduce((n,p)=>n+(p.questions?.length||0),0)} · вершин: ${nodes}${linkedCount?' · добавлено по ссылкам: '+linkedCount:''}`;submit.disabled=false;
 }catch(error){target.textContent=error.message;submit.disabled=true;}
}
function initTransfer(){
 document.addEventListener('click',ev=>{if(ev.target.closest('[data-act="export-all"]')){document.querySelectorAll('#export-form input[type="checkbox"]').forEach(el=>{el.checked=true;el.indeterminate=false;});updateExportPreview();}});
 document.addEventListener('change',ev=>{
  const el=ev.target,form=el.closest('#export-form');if(!form)return;
  if(el.dataset.exportProject)form.querySelectorAll(`[data-project="${el.dataset.exportProject}"]`).forEach(input=>input.checked=el.checked);
  if(el.name==='folder'){const ids=new Set(folderSubtree(db,el.value).map(f=>f.id));for(const input of form.querySelectorAll('[name=folder]'))if(ids.has(input.value))input.checked=el.checked;}
  for(const p of form.querySelectorAll('[data-export-project]')){const all=[...form.querySelectorAll(`[data-project="${p.dataset.exportProject}"]`)];if(!all.length)continue;p.checked=all.every(e=>e.checked);p.indeterminate=all.some(e=>e.checked)&&!p.checked;}
  updateExportPreview();
 });
 document.addEventListener('submit',ev=>{const form=ev.target;if(form.id!=='export-form')return;ev.preventDefault();try{downloadJson(exportSnapshot(form).snapshot);}catch(error){notify(error.message);}});
}
