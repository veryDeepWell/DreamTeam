'use strict';

function rpRichBlock(b={id:uid(),kind:'paragraph',text:''}){
 const button=(key,label)=>`<button type="button" class="btn" data-rich="${key}">${label}</button>`;
 return `<section data-rp-block="${b.id}" class="rp-block">
 <div class="detail-tools"><select aria-label="Тип блока" data-kind>${Object.entries(documentBlockTypes).map(([id,title])=>option(id,title,b.kind)).join('')}</select>
 ${button('up','↑ Выше')}${button('down','↓ Ниже')}${button('remove','Удалить блок')}</div>
 <label class="check" ${b.kind==='check'?'':'hidden'}><input type="checkbox" data-checked ${b.checked?'checked':''}>Выполнено</label>
 <textarea data-content aria-label="Содержимое блока" maxlength="200000" rows="3" ${b.kind==='divider'?'hidden':''}>${e(b.text)}</textarea></section>`;
}
function rpRichEditor(value){
 return `<div class="rp-rich"><div data-blocks>${(value?.length?value:[undefined]).map(rpRichBlock).join('')}</div>
 <div class="detail-tools"><button type="button" class="btn" data-rich="add">Добавить блок</button><button type="button" class="btn" data-rich="preview">Предпросмотр</button></div>
 <details><summary>Ссылка на объект, блок или изображение</summary>
 <div class="qa-filters"><select data-object aria-label="Объект">${option('','Выберите объект','')+rpObjects().map(([id,name])=>option(id,name,'')).join('')}</select><select data-anchor aria-label="Блок документа"><option value="">Весь объект</option></select></div>
 <div class="detail-tools"><button class="btn" type="button" data-rich="link">Добавить ссылку</button><button class="btn" type="button" data-rich="embed">Встроить</button></div></details>
 <small>**жирный**, *курсив*, \`код\`. В таблице разделяйте ячейки знаком |, строки — переносом.</small>
 <div class="document-body" data-preview hidden></div></div>`;
}
function rpReadBlocks(box){
 return Array.from(box.querySelectorAll('[data-rp-block]'),el=>{
  const kind=el.querySelector('[data-kind]').value;
  return {id:el.dataset.rpBlock,kind,text:el.querySelector('[data-content]').value,...(kind==='check'?{checked:el.querySelector('[data-checked]').checked}:{})};
 });
}
document.addEventListener('input',ev=>{
 const el=ev.target,root=el.closest('.rp-rich');if(!root)return;
 root.querySelector('[data-preview]').hidden=true;
 if(el.matches('[data-object]')){
  const doc=db.documents.find(d=>d.id===el.value);
  root.querySelector('[data-anchor]').innerHTML=option('','Весь объект','')+(doc?.blocks||[]).map((b,i)=>option(b.id,`${i+1}. ${b.text.slice(0,60)}`,'')).join('');
 }
 if(el.matches('[data-kind]')){
  const row=el.closest('[data-rp-block]');
  row.querySelector('label').hidden=el.value!=='check';
  row.querySelector('textarea').hidden=el.value==='divider';
 }
});
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-rich]');if(!b)return;
 const root=b.closest('.rp-rich'),blocks=root.querySelector('[data-blocks]'),row=b.closest('[data-rp-block]'),preview=root.querySelector('[data-preview]');
 const action=b.dataset.rich;
 if(action==='preview'){
  preview.innerHTML=documentBlocksHtml(rpReadBlocks(root),{folder:folder?.id},false).replaceAll('<button ','<button type="button" ');
  preview.hidden=!preview.hidden;return;
 }
 if(action==='up'&&row.previousElementSibling)row.previousElementSibling.before(row);
 if(action==='down'&&row.nextElementSibling)row.nextElementSibling.after(row);
 if(action==='remove')row.remove();
 if(['add','embed','link'].includes(action)){
  let text='';
  if(action!=='add'){
   const id=root.querySelector('[data-object]').value,anchor=root.querySelector('[data-anchor]').value;
   if(!id)return notify('Выберите объект проекта.');
   text=(action==='embed'?'!':'')+'[['+id+(anchor?'#'+anchor:'')+']]';
  }
  blocks.insertAdjacentHTML('beforeend',rpRichBlock({id:uid(),kind:'paragraph',text}));
  blocks.lastElementChild.querySelector('textarea').focus();
 }
 root.dispatchEvent(new Event('input',{bubbles:true}));
});

const rpListState=new Map();
const rpDefaultColumns=['form','status','owner','tags','updated'];
function rpState(){
 const key=JSON.stringify([db.settings?.navigationScopeId,folder.id,currentUser]);
 if(!rpListState.has(key))rpListState.set(key,{filter:{},columns:[...rpDefaultColumns],view:''});
 return rpListState.get(key);
}
function rpListTools(rows){
 const fields=new Map(rows.flatMap(r=>r.schema.fields.filter(f=>f.kind!=='section').map(f=>[f.id,f.label])));
 return `<div class="detail-tools rp-viewbar">${select('view','Представление',[['','По умолчанию'],...(folder.reportViews||[]).map(v=>[v.id,v.name])],'')}
 ${rpButton('saveView','Сохранить как…')}${rpButton('updateView','Изменить вид')}${rpButton('deleteView','Удалить вид')}${rpButton('resetView','Сбросить')}</div>
 <details class="rp-box" id="rp-columns"><summary>Столбцы и связанные объекты</summary>
 <div class="detail-tools">${Object.entries(reportColumns).map(([k,label])=>`<label class="check"><input type="checkbox" value="${k}">${label}</label>`).join('')}</div>
 <div class="qa-filters" id="rp-custom">${select('linked','Связанный объект',[['','Любой'],...rpObjects()],'')}${select('field','Поле формы',[['','Любое'],...fields],'')}${input('answer','Содержит ответ')}</div></details>`;
}
function rpBulkTools(){
 return `<div id="rp-bulk" class="detail-tools"><label class="check"><input id="rp-all" type="checkbox">Все найденные</label><small id="rp-total"></small>
 <span id="rp-operations" hidden>${[['owner','Назначить'],['status','Статус'],['tags','Теги'],['archive','В архив'],['restore','Восстановить'],['download','Экспорт']].map(([k,t])=>rpButton('batch',t,k)).join('')}</span></div>`;
}
function rpMatchExtra(r,filter){
 if(!filter.field&&!filter.answer&&!filter.linked)return true;
 const visible=reportVisible(r.schema,r.values);
 const fields=r.schema.fields.filter(f=>visible.has(f.id)&&f.kind!=='section');
 if(filter.linked&&![r.context,r.task].includes(filter.linked)&&!fields.some(f=>{
  const v=r.values[f.id];
  if(f.kind==='object')return v===filter.linked;
  if(f.kind==='images'||f.kind==='files')return v?.some(a=>a.fileId===filter.linked);
  return f.kind==='rich'&&v?.some(b=>b.kind!=='code'&&b.text.includes('[['+filter.linked));
 }))return false;
 return !filter.field&&!filter.answer||fields.some(f=>(!filter.field||filter.field===f.id)&&(!filter.answer||rpValue(f,r.values).toLowerCase().includes(filter.answer.toLowerCase())));
}
function rpTable(rows,columns){
 if(!rows.length)return '<p class="muted">Нет отчётов в этой выборке.</p>';
 function cell(r,k){
  if(k==='form')return r.schema.title+' · v'+r.version;
  if(k==='status')return r.draft?'Черновик':r.status;
  if(k==='author'||k==='owner')return r[k]?person(r[k]).name:'Не назначен';
  if(k==='tags')return r.tags;
  return new Date(r[k]).toLocaleDateString('ru-RU');
 }
 return `<div class="trial-table"><table><thead><tr><th>Отчёт</th>${columns.map(k=>`<th>${reportColumns[k]}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr><td><div class="rp-name"><input type="checkbox" aria-label="Выбрать №${r.number}" data-row="${r.id}"><button class="result" data-rp="open" data-id="${r.id}">№${r.number} · ${e(r.title||'Без заголовка')}</button></div></td>${columns.map(k=>`<td>${e(cell(r,k))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function rpSelection(){
 const all=Array.from(document.querySelectorAll('#rp-results [data-row]')),checked=all.filter(el=>el.checked);
 const ids=new Set(checked.map(el=>el.dataset.row));
 $('#rp-all').checked=!!all.length&&checked.length===all.length;
 $('#rp-all').indeterminate=checked.length>0&&checked.length<all.length;
 $('#rp-total').textContent=`Выбрано ${checked.length} из ${all.length}`;
 $('#rp-operations').hidden=!checked.length;
 const rows=(folder.reports||[]).filter(r=>ids.has(r.id));
 for(const b of document.querySelectorAll('#rp-operations button')){
  b.hidden=b.dataset.id==='restore'?rows.every(isActive):b.dataset.id!=='download'&&rows.some(r=>!isActive(r));
  b.disabled=b.dataset.id==='status'&&rows.some(r=>r.draft);
 }
 return rows;
}
function rpMountList(){
 const box=$('#rp-results');if(!box)return;
 const state=rpState(),picker=$('.rp-viewbar select');
 const filters=Array.from(document.querySelectorAll('#rp-filters [name],#rp-extra [name],#rp-custom [name]'));
 const columns=Array.from(document.querySelectorAll('#rp-columns input[type=checkbox]'));
 const paint=()=>{
  state.filter=Object.fromEntries(filters.map(el=>[el.name,el.value]));
  state.columns=columns.filter(el=>el.checked).map(el=>el.value);
  box.innerHTML=rpTable(rpRows(folder.reports||[],state.filter),state.columns);
  rpSelection();
 };
 function apply(){
  picker.value=state.view;
  for(const key of ['updateView','deleteView'])document.querySelector(`[data-rp="${key}"]`).hidden=!picker.value;
  for(const el of filters){
   el.value=state.filter[el.name]??(el.options?.[0]?.value||'');
   if(el.options&&el.selectedIndex<0)el.selectedIndex=0;
  }
  for(const el of columns)el.checked=state.columns.includes(el.value);
  paint();
 }
 picker.onchange=()=>{
  const v=folder.reportViews?.find(x=>x.id===picker.value);
  Object.assign(state,{view:v?.id||'',filter:v?.filter||{},columns:v?.columns||rpDefaultColumns});apply();
 };
 for(const el of [...filters,...columns])el.oninput=paint;
 $('#rp-all').onchange=ev=>{for(const x of box.querySelectorAll('[data-row]'))x.checked=ev.target.checked;rpSelection();};
 box.onchange=rpSelection;
 apply();
}
function rpViewEdit(action){
 const state=rpState(),target=rpTarget(),old=folder.reportViews?.find(v=>v.id===state.view);
 if(action==='resetView'){const el=$('.rp-viewbar select');el.value='';el.onchange();return;}
 const remove=action==='deleteView',base=action==='saveView'?null:old;
 if(action!=='saveView'&&!base)return;
 qaForm(remove?'Удалить представление?':'Сохранить представление',remove?`<p>${e(base.name)} · отчёты сохранятся.</p>`:input('name','Название',base?.name,'text',true)+'<p>Сохраняются фильтры, сортировка и столбцы этой папки.</p>',async data=>{
  const v={id:base?.id||uid(),rev:base?.rev||0,name:data.name||base?.name,columns:state.columns,filter:state.filter};
  if(await alter(d=>reportSaveView(d,target,v,remove))){
   state.view=remove?'':v.id;
   if(remove){state.filter={};state.columns=rpDefaultColumns;}
   closeDialog();render();
  }
 },remove?'Удалить':'Сохранить');
}
function rpBatchExport(rows,type,hidden){if(!accessExport(project?.id))return;
 const copies=rows.map(r=>{
  const copy=structuredClone(r);delete copy.history;
  const visible=reportVisible(r.schema,r.values);
  if(!hidden)for(const k of Object.keys(copy.values))if(!visible.has(k.split(':')[0]))delete copy.values[k];
  return copy;
 });
 let text=JSON.stringify(copies,null,2);
 if(type==='md')text=rows.map(r=>rpText(r,hidden)).join('\n\n---\n\n');
 if(type==='csv'){
  const csv=[['Номер','Заголовок','Форма','Версия','Статус','Ответственный','Теги','Ответы'],...rows.map(r=>[r.number,r.title,r.schema.title,r.version,r.draft?'Черновик':r.status,r.owner?person(r.owner).name:'',r.tags,rpPairs(r,hidden).map(x=>x.join(' — ')).join('\n')])];
  text='\ufeff'+csv.map(row=>row.map(v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
 }
 const a=document.createElement('a');a.download=`reports-${rows.length}.${type}`;a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function rpBatchDialog(op){
 const rows=rpSelection(),actor=currentUser,target=rpTarget();
 if(!rows.length)return;
 const refs=rows.map(r=>({id:r.id,rev:r.rev}));
 const names={owner:'Назначить ответственного',status:'Изменить статус',tags:'Изменить теги',archive:'В архив',restore:'Восстановить',download:'Экспорт выборки'};
 let controls='';
 if(op==='owner')controls=select('owner','Ответственный',[['','Снять назначение'],...db.people.map(p=>[p.id,p.name])],actor);
 if(op==='status'){
  const common=rpStages(rows[0].schema).filter(s=>rows.every(r=>rpStages(r.schema).includes(s)));
  controls=select('status','Общий статус',common.map(x=>[x,x]),rows[0].status)+input('outcome','Исход при закрытии')+textarea('comment','Комментарий или причина возврата');
 }
 if(op==='tags')controls=select('mode','Действие',[['add','Добавить'],['remove','Убрать'],['replace','Заменить все']],'add')+input('tags','Теги через запятую','','text',true);
 if(op==='download')controls=select('format','Формат',[['json','JSON'],['md','Markdown'],['csv','CSV']],'json')+'<label class="check"><input type="checkbox" name="hidden">Включить скрытые значения</label>';
 qaForm(names[op],`<details class="rp-box" open><summary>Отчётов · ${rows.length}</summary><div class="rp-checklist">${rows.map(r=>`<p>№${r.number} · ${e(r.title)} · ${e(r.draft?'Черновик':r.status)}</p>`).join('')}</div></details>${controls}`,async data=>{
  if(op==='download'){rpBatchExport(rows,data.format,!!data.hidden);closeDialog();return;}
  if(await alter(d=>reportBatch(d,target,refs,actor,op,data))){closeDialog();render();notify(`Изменено отчётов · ${refs.length}`);}
 },op==='download'?'Скачать':'Применить');
}

