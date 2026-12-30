'use strict';
const fieldTypes = {text:'Текст',number:'Число',date:'Дата',choice:'Список',flag:'Флажок',url:'Ссылка'};
const builtinFields = {
 task:{no:'Номер',owner:'Исполнитель',due:'Срок',tag:'Категория',body:'Описание',checks:'Чек-лист',comments:'Комментарии',links:'Связи',cover:'Обложка'},
 note:{links:'Связи'},event:{time:'Время',remind:'Напоминание',body:'Описание',links:'Связи'},
 message:{owner:'Автор',at:'Время отправки',links:'Связи'},file:{mime:'Тип файла',size:'Размер',links:'Связи'},document:{owner:'Автор',updatedAt:'Обновлён',links:'Связи'}
};
const viewType = {kanban:'task',mine:'task',canvas:'note',calendar:'event',chat:'message',files:'file',documents:'document'};
const propertyKey = id => /^prop_[a-zA-Z0-9_-]+$/.test(id);
const moduleKeys = ['kanban','canvas','calendar','chat','files','graph','documents','reports'];
function activeModules(f){return f?.modules || ['kanban'];}
function personalViewKey(f,kind){
 return 'dt.view.'+JSON.stringify([syncLink?.owner||db.settings?.navigationScopeId||'local',syncLink?.user||currentUser,f.project,f.id,kind]);
}
function hiddenSections(f){
 try{return new Set(JSON.parse(localStorage.getItem(personalViewKey(f,'sections'))||'[]'));}catch{return new Set();}
}
function visibleModules(f){
 const enabled=activeModules(f),hidden=hiddenSections(f);
 const shown=enabled.filter(key=>!hidden.has(key));
 return shown.length?shown:enabled.slice(0,1);
}
const projectToolLabels={proposals:'Предложения',review:'Что изменилось',questions:'Вопросы',decisions:'Журнал решений',glossary:'Словарь',variables:'Переменные',assessments:'Тесты'};
const projectToolIcons={proposals:'exchange',review:'list',questions:'chat',decisions:'check',glossary:'file',variables:'list',assessments:'review'};
function projectToolButtons(f,tree=false){
 const hidden=f?.id?hiddenSections(f):new Set();
 return (f?.projectTools||[]).filter(key=>!hidden.has(key)).map(key=>`<button type="button" class="${tree?'nav-item tree-item':'tab'} ${view===key?(tree?'selected':'active'):''}" data-act="project-tool" data-tool="${key}" ${view===key?'aria-current="page"':''}>${icon(projectToolIcons[key],16)}<span>${projectToolLabels[key]}</span></button>`).join('');
}
function openProjectTool(key){
 if(!Object.hasOwn(projectToolLabels,key))return;
 if(view===key&&dlg.open){dismiss();render();return;}
 if(folder?.projectTools?.includes(key))route(key,folder.id);
 else goPage('#/'+project.id+'/@/'+key);
}
function moduleSettings(folder){
 if(!folder)return;
 const enabled=activeModules(folder);
 const tools=folder.projectTools||[];
 const shown=new Set(visibleModules(folder)),hidden=hiddenSections(folder);
 modal('modules','Разделы папки',`<details class="personal-sections"><summary>Мои вкладки на этом устройстве</summary>
 <p>Скрытые вкладки останутся доступны по прямым ссылкам.</p>
 <div class="module-grid">${[...enabled,...tools].map(key=>`<label class="check"><input type="checkbox" data-tab-view="${key}" ${(enabled.includes(key)?shown.has(key):!hidden.has(key))?'checked':''}>${moduleNames[key]||projectToolLabels[key]}</label>`).join('')}</div>
 <button class="btn" type="button" data-save-view>Применить для меня</button></details>
 <form id="modules-form"><h3>Разделы для всей команды</h3>
 <div class="module-grid">${moduleKeys.map(key=>`<label class="check"><input type="checkbox" name="module_${key}" ${enabled.includes(key)?'checked':''}>${moduleNames[key]}</label>`).join('')}</div>
 <small class="muted">Скрытый раздел можно вернуть вместе со всеми записями.</small>
 <section class="project-tool-settings"><h3>Инструменты проекта</h3>
 <p>Отметьте инструменты, чтобы закрепить их во вкладках и дереве этой папки. Записи общие для всего проекта.</p>
 ${Object.entries(projectToolLabels).map(([key,label])=>`<div><label class="check"><input type="checkbox" name="tool_${key}" ${tools.includes(key)?'checked':''}>${label}</label><button type="button" class="btn" data-act="project-tool" data-tool="${key}" aria-label="Открыть — ${label}">Открыть</button></div>`).join('')}</section>
 ${saveBar()}</form>`);
 const form=$('#modules-form');
 dlg.querySelector('[data-save-view]').onclick=()=>{
  const off=Array.from(dlg.querySelectorAll('[data-tab-view]:not(:checked)'),el=>el.dataset.tabView);
  if(enabled.every(key=>off.includes(key)))return notify('Оставьте хотя бы один раздел папки.');
  try{localStorage.setItem(personalViewKey(folder,'sections'),JSON.stringify(off));}
  catch{return notify('Не удалось сохранить вид в браузере.');}
  closeDialog();
  if(off.includes(view==='mine'?'kanban':view))route(visibleModules(folder)[0],folder.id);
  else render();
 };
 form.moduleTarget=makeFolderTargetPlan(db,project.id,folder.id);
 form.initialModules=JSON.stringify([enabled,tools]);
 form.onchange=()=>{
  const dirty=Array.from(form.querySelectorAll('input')).some(el=>el.checked!==el.defaultChecked);
  for(const button of form.querySelectorAll('[data-tool]'))button.disabled=dirty;
 };
}
function definitions(f,type){return f?.fields?.[type] || [];}
function enabledFields(f,type){return definitions(f,type).filter(d=>d.active);}
function hasField(type,key){return enabledFields(folder,type).some(d=>d.id===key);}
function validProperties(model){
 for(const f of model.folders){
  if(f.projectTools!==undefined&&(!Array.isArray(f.projectTools)||new Set(f.projectTools).size!==f.projectTools.length||f.projectTools.some(k=>typeof k!=='string'||!Object.hasOwn(projectToolLabels,k))))return false;
  if(f.modules!==undefined&&(!Array.isArray(f.modules)||!f.modules.length||f.modules.some(k=>!moduleKeys.includes(k))||new Set(f.modules).size!==f.modules.length))return false;
  if(f.fields===undefined)continue;
  if(!f.fields||typeof f.fields!=='object'||Array.isArray(f.fields))return false;
  for(const [type,defs] of Object.entries(f.fields)){
   if(!Object.hasOwn(builtinFields,type)||!Array.isArray(defs)||new Set(defs.map(d=>d?.id)).size!==defs.length)return false;
   for(const d of defs){
    if(!d||typeof d.id!=='string'||typeof d.name!=='string'||!d.name.trim()||typeof d.active!=='boolean'||typeof d.visible!=='boolean')return false;
    if(d.kind==='builtin'){if(!Object.hasOwn(builtinFields[type],d.id))return false;}
    else if(!propertyKey(d.id)||!Object.hasOwn(fieldTypes,d.kind))return false;
    if(d.kind==='choice'&&(!Array.isArray(d.options)||!d.options.length||d.options.some(v=>typeof v!=='string'||!v.trim())))return false;
   }
  }
 }
 for(const [type,key] of Object.entries(collections)){
  for(const obj of model[key]){
   for(const [id,value] of Object.entries(obj)){
    if(!propertyKey(id))continue;
    const def=definitions(model.folders.find(f=>f.id===obj.folder),type).find(d=>d.id===id);
    if(!def||typeof value!=='string'||!validValue(def,value))return false;
   }
  }
 }
 return true;
}
function validValue(d,value){
 if(value==='')return true;
 switch(d.kind){
 case 'number':return Number.isFinite(Number(value));
 case 'date':return /^\d{4}-\d{2}-\d{2}$/.test(value)&&isoDay(new Date(value+'T12:00:00'))===value;
 case 'choice':return d.options.includes(value);
 case 'flag':return value==='1'||value==='0';
 case 'url':try{return ['https:','http:'].includes(new URL(value).protocol);}catch{return false;}
 default:return true;
 }
}
function fieldValue(d,t){
 const v=t[d.id];if(v===undefined||v===null||v==='')return '';
 switch(d.id){
 case 'owner':return person(v).name;
 case 'no':return taskCode(t);
 case 'at':return dayName(v)+' · '+clock(v);
 case 'updatedAt':return dayName(v)+' · '+clock(v);
 case 'size':return Math.ceil(v/1024)+' КБ';
 case 'due':return shortDate(v);
 case 'remind':return v?'За '+v+' мин':'';
 case 'checks':return v.length?v.filter(x=>x.done).length+'/'+v.length:'';
 case 'links':case 'comments':return v.length?String(v.length):'';
 case 'cover':return '';
 }
 if(d.kind==='flag')return v==='1'?'Да':'Нет';
 return d.kind==='date'?shortDate(v):String(v);
}
function coverSource(id){
 if(Object.hasOwn(assetPaths,id))return assetPaths[id];
 const f=db.files.find(file=>file.id===id);
 if(!f||f.deletedAt||!/^image\/(png|jpeg|webp|gif|avif|bmp)$/.test(f.mime))return '';
 return Object.hasOwn(assetPaths,f.asset)?assetPaths[f.asset]:'data:'+f.mime+';base64,'+f.base64;
}
function fieldSummary(type,t,overview=true){
 const parts=[];
 for(const d of overview?personalFields(type):enabledFields(folder,type)){
  if(overview&&!d.visible)continue;
  if(d.id==='cover'){const src=coverSource(t.cover);if(src)parts.push(`<img class="card-cover" alt="" src="${src}">`);continue;}
  const value=fieldValue(d,t);
  if(!value)continue;
  const display=d.kind==='url'&&!overview
   ? `<a href="${e(value)}" target="_blank" rel="noopener noreferrer">${e(value)}</a>`
   : `<span>${e(d.id==='body'?variableTextFor(value,t.folder):value)}</span>`;
  parts.push(`<span class="property"><small>${e(d.name)}</small>${display}</span>`);
 }
 return parts.length?`<span class="properties">${parts.join('')}</span>`:'';
}
function customInputs(type,item){
 return enabledFields(folder,type).filter(d=>d.kind!=='builtin').map(d=>{
  const value=item[d.id]??'',label=e(d.name);
  if(d.kind==='choice')return select(d.id,label,[['','Не задано'],...d.options.map(x=>[x,x])],value);
  if(d.kind==='flag')return select(d.id,label,[['','Не задано'],['1','Да'],['0','Нет']],value);
  if(d.kind==='number')return `<label>${label}<input name="${d.id}" type="number" step="any" value="${e(value)}"></label>`;
  return input(d.id,label,value,d.kind);
 }).join('');
}
function fieldsButton(){return btn('fields','list','Поля');}
function fieldViewKey(type){
 return personalViewKey(folder,type);
}
function personalFields(type){
 const defs=enabledFields(folder,type);
 let pref={};
 try{pref=JSON.parse(localStorage.getItem(fieldViewKey(type)))||{};}catch{}
 const order=new Map(Array.isArray(pref.order)?pref.order.map((id,i)=>[id,i]):[]);
 return defs.map(d=>({...d,visible:typeof pref.visible?.[d.id]==='boolean'?pref.visible[d.id]:d.visible}))
  .sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity));
}
function changeFieldView(action,id){
 const type=viewType[view],defs=personalFields(type),i=defs.findIndex(d=>d.id===id);
 if(i<0&&action!=='field-reset')return;
 try{
  if(action==='field-reset')localStorage.removeItem(fieldViewKey(type));
  else{
   if(action==='field-visible')defs[i].visible=!defs[i].visible;
   else{
    const j=i+(action==='field-up'?-1:1);
    if(defs[j])[defs[i],defs[j]]=[defs[j],defs[i]];
   }
   localStorage.setItem(fieldViewKey(type),JSON.stringify({order:defs.map(d=>d.id),visible:Object.fromEntries(defs.map(d=>[d.id,d.visible]))}));
  }
 }catch{notify('Не удалось сохранить вид в браузере.');}
 render();manageFields();
}
function manageFields(){
 const type=viewType[view],defs=definitions(folder,type),used=personalFields(type);
 const row=d=>`<div class="field-row"><b>${e(d.name)}<small>${d.kind==='builtin'?'Стандартное':fieldTypes[d.kind]}</small></b><label class="check"><input type="checkbox" data-act="field-visible" data-id="${d.id}" ${d.visible?'checked':''}>В обзоре</label>${tool('field-up','back','Выше',did(d.id))}${tool('field-down','arrow','Ниже',did(d.id))}${d.kind!=='builtin'?tool('field-edit','edit','Изменить поле',did(d.id)):''}${tool('field-off','close','Убрать у всей команды',did(d.id))}</div>`;
 const available=Object.entries(builtinFields[type]).filter(([id])=>!defs.some(d=>d.id===id&&d.active));
 for(const d of defs.filter(d=>!d.active&&d.kind!=='builtin'))available.push([d.id,d.name]);
 modal('fields','Поля · '+moduleNames[view],`<p class="muted">Видимость в обзоре и порядок полей сохраняются только для вас на этом устройстве. Добавление, изменение и удаление полей действует для всей команды.</p>${btn('field-reset','','Сбросить мой вид')}<div class="field-list">${used.map(row).join('')||'<p class="muted">Дополнительных полей пока нет.</p>'}</div>${available.length?`<form id="builtin-form" class="inline-form"><select name="key" aria-label="Доступное поле">${available.map(([key,name])=>option(key,name,'')).join('')}</select><button class="btn">Добавить</button></form>`:''}<div class="form-actions">${btn('new-field','plus','Своё поле','primary')}</div>`,true);
}
function fieldForm(id){
 const d=definitions(folder,viewType[view]).find(v=>v.id===id);
 modal('field-form',d?'Изменить поле':'Новое поле',`<form id="field-form" data-id="${e(id||'')}">${input('name','Название поля',d?.name,'text',true)}${d?'':select('kind','Тип',Object.entries(fieldTypes),'text')}<label id="choices-label" ${d?.kind==='choice'?'':'hidden'}>Варианты, по одному на строку<textarea name="choices">${e(d?.options?.join('\n')||'')}</textarea></label><div class="form-actions">${btn('fields','','Назад')}<button class="btn primary">Сохранить поле</button></div></form>`);
}
async function changeFields(fn){
 const folderId=folder.id,type=viewType[view];
 const ok=await alter(data=>{
  const f=data.folders.find(x=>x.id===folderId);if(!f)throw Error('Папка удалена.');
  f.fields??={};const defs=f.fields[type]??=[];fn(defs,type,data);
 });
 if(ok){render();manageFields();}
}
async function fieldAction(action,id){
 if(action==='fields')return manageFields();
 if(['field-visible','field-up','field-down','field-reset'].includes(action))return changeFieldView(action,id);
 if(action==='new-field'||action==='field-edit')return fieldForm(id);
 if(action!=='field-off'||!confirm('Убрать поле у всей команды? Сохранённые значения останутся. Чтобы скрыть его только у себя, снимите отметку «В обзоре».'))return;
 await changeFields(defs=>{
  const i=defs.findIndex(d=>d.id===id);if(i<0)return;
  const d=defs[i];
  d.active=false;
 });
}
async function saveFieldForm(form,values){
 await changeFields((defs,type,model)=>{
  if(form.id==='builtin-form'){
   const existing=defs.find(d=>d.id===values.key);
   if(existing){existing.active=true;return;}
   if(Object.hasOwn(builtinFields[type],values.key))defs.push({id:values.key,name:builtinFields[type][values.key],kind:'builtin',active:true,visible:true});
   return;
  }
  const current=defs.find(d=>d.id===form.dataset.id);
  if(!values.name||defs.some(d=>d!==current&&d.name.toLocaleLowerCase()===values.name.toLocaleLowerCase()))throw Error('Введите уникальное название поля.');
  const kind=current?.kind||values.kind;
  const d=current||{id:'prop_'+uid(),kind,active:true,visible:true};
  d.name=values.name;
  if(kind==='choice'){
   d.options=[...new Set(values.choices.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
   if(!d.options.length)throw Error('Добавьте хотя бы один вариант.');
   if(model[collections[type]].some(x=>x.folder===folder.id&&x[d.id]&&!d.options.includes(x[d.id])))throw Error('Сначала измените значения объектов, использующих исключённый вариант.');
  }
  if(!current)defs.push(d);
 });
}

