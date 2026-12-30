'use strict';

function rpButton(action,label,id='',primary=false){
 return `<button type="button" class="btn${primary?' primary':''}" data-rp="${action}" data-id="${e(id)}">${e(label)}</button>`;
}
function rpField(kind='text',label='',required=false,options=[]){
 return {id:uid(),kind,label,required,half:false,hint:'',example:'',initial:'',when:'',equals:'',min:'',max:'',options:options.map(label=>({id:uid(),label}))};
}
function rpBug(){
 const f=rpField;
 return {title:'Баг',icon:'🐞',description:'Опишите, как повторить ошибку.',fields:[
 f('section','Окружение'),f('text','Компонент'),f('text','Сборка',true),f('text','Платформа и окружение',true),
 f('choice','Влияние',true,['Незначительное','Существенное','Критическое','Блокирующее']),f('choice','Приоритет',true,['Низкий','Обычный','Высокий','Критический']),f('text','Частота воспроизведения'),
 f('section','Сценарий'),f('long','Предусловия'),f('long','Шаги воспроизведения',true),f('long','Ожидаемый результат',true),f('long','Фактический результат',true),f('files','Скриншоты, видео и логи'),f('object','Требование'),
 f('section','Проверки'),f('check','Повторено на указанной сборке',true),f('check','Проверено после перезапуска'),f('check','Просмотрены похожие отчёты')]};
}
function rpStages(schema){return [...reportStages.slice(0,-1),...(schema.states||[]),'Закрыт'];}
function rpTarget(f=folder){return makeFolderTargetPlan(db,f.project,f.id);}
function rpUrl(f,id=''){return '#/'+f.project+'/'+f.id+'/reports'+(id?'?report='+id:'');}
function rpObjects(){
 const ids=new Set(qaFolders().map(f=>f.id));
 return Object.values(collections).flatMap(k=>db[k].filter(x=>ids.has(x.folder)&&isActive(x)).map(x=>[x.id,labelOf(x)]));
}
function rpControl(f,v,values){
 const k=f.kind,name=f.id,options=f.options.map(o=>[o.id,o.label]),label=e(f.label)+(f.required?' *':'');
 const field=(body)=>`<label>${label}${body}</label>`;
 let html;
 if(k==='rich')html='<strong>'+label+'</strong>'+rpRichEditor(v);
 else if(k==='section')html=`<h3>${label}</h3>`;
 else if(k==='long')html=field(`<textarea name="${name}" rows="4" maxlength="10000" placeholder="${e(f.example)}">${e(v||'')}</textarea>`);
 else if(['files','images'].includes(k))html=`<strong>${label}</strong>${qaFileFields(v||[])}`;
 else if(k==='multi')html=`<strong>${label}</strong>`+options.map(([id,text])=>`<label class="check"><input type="checkbox" name="${name}" value="${id}" ${v?.includes(id)?'checked':''}>${e(text)}</label>`).join('');
 else if(['choice','person','object','boolean','check'].includes(k)){
  const list=k==='choice'?options:k==='person'?db.people.map(x=>[x.id,x.name]):k==='object'?rpObjects():k==='check'?[['done','Выполнено'],['na','Не применимо']]:[['true','Да'],['false','Нет']];
  html=select(name,label,[['',k==='check'?'Не проверено':'Выберите'],...list],v||'');
  if(k==='check')html+=`<div data-reason ${v==='na'?'':'hidden'}>${input(name+':reason','Причина',values[name+':reason'])}</div>`;
 }else html=field(`<input name="${name}" type="${k==='datetime'?'datetime-local':k}" step="any" value="${e(v||'')}" placeholder="${e(f.example)}">`);
 return `<div class="rp-field ${f.half?'half':''}" data-field="${name}">${html}${f.hint?`<small>${e(f.hint)}</small>`:''}<small role="alert"></small></div>`;
}
function rpDefaults(schema){
 return Object.fromEntries(schema.fields.map(f=>[f.id,['rich','multi','images','files'].includes(f.kind)?[]:f.kind==='choice'?f.options.find(o=>o.label===f.initial)?.id||'':f.initial]));
}
function rpFields(schema,values){
 return `<div class="rp-grid">${schema.fields.map(f=>rpControl(f,values[f.id],values)).join('')}</div>`;
}
function rpCollect(form,schema,previous){
 const data=new FormData(form),values={...previous};
 for(const f of schema.fields){
  if(f.kind==='rich'){
   const box=Array.from(form.querySelectorAll('[data-field]')).find(el=>el.dataset.field===f.id);
   values[f.id]=rpReadBlocks(box);continue;
  }
  if(['files','images','section'].includes(f.kind))continue;
  values[f.id]=f.kind==='multi'?data.getAll(f.id):data.get(f.id)||'';
  if(f.kind==='check')values[f.id+':reason']=data.get(f.id+':reason')||'';
 }
 const visible=reportVisible(schema,values);
 for(const box of form.querySelectorAll('[data-field]')){
  box.hidden=!visible.has(box.dataset.field);
  const reason=box.querySelector('[data-reason]');if(reason)reason.hidden=values[box.dataset.field]!=='na';
 }
 return values;
}
function rpDesigner(record,initial,destination=folder){
 const target=rpTarget(destination),schema=structuredClone(initial||record?.draft||record?.versions.at(-1)||{title:'',description:'',icon:'',fields:[rpField()]}),id=record?.id||uid();
 const fields=schema.fields;
 modal('report-builder','Конструктор формы',`<form id="report-form" novalidate>
 <div class="qa-filters">${input('icon','Значок',schema.icon)}${input('title','Название формы',schema.title)}</div>${textarea('description','Описание',schema.description)}
 <details><summary>Статусы обработки</summary>${textarea('states','Дополнительные активные статусы, по одному в строке',(schema.states||[]).join('\n'))}</details>
 <div id="rp-fields"></div><div class="detail-tools">${select('newKind','Тип нового поля',Object.entries(reportKinds),'text')}${rpButton('add','Добавить поле')}</div>
 <div class="detail-tools rp-bar">${rpButton('preview','Предпросмотр')}${rpButton('mobile','Телефон')}${rpButton('draft','Сохранить черновик')}${rpButton('publish','Опубликовать','',true)}</div><div id="rp-preview"></div></form>`,true);
 const form=$('#report-form'),root=$('#rp-fields');
 form.onsubmit=ev=>ev.preventDefault();
 function draw(open){
  root.innerHTML=fields.map((f,i)=>{
   const controls=fields.slice(0,i).filter(x=>!['section','files','images','rich'].includes(x.kind));
   const source=controls.find(x=>x.id===f.when);
   const options=source?.options.length?source.options.map(o=>[o.id,o.label]):source?.kind==='boolean'?[['true','Да'],['false','Нет']]:source?.kind==='check'?[['done','Выполнено'],['na','Не применимо']]:null;
   return `<details class="rp-box" data-index="${i}" ${f.id===open?'open':''}><summary>${i+1}. ${e(f.label||'Новое поле')} · ${reportKinds[f.kind]}</summary>
   <div class="qa-filters">${input('label','Подпись',f.label)}${select('kind','Тип',Object.entries(reportKinds),f.kind)}</div>
   ${input('hint','Пояснение',f.hint)}
   ${['choice','multi'].includes(f.kind)?`<div class="rp-options">${f.options.map(o=>`<div class="detail-tools">${input('variant','Вариант',o.label)}${rpButton('optUp','↑',o.id)}${rpButton('optRemove','Убрать',o.id)}</div>`).join('')}${rpButton('option','Добавить вариант')}</div>`:''}
   ${f.kind==='section'?'':`<div class="detail-tools"><label class="check"><input type="checkbox" name="required" ${f.required?'checked':''}>Обязательно</label><label class="check"><input type="checkbox" name="half" ${f.half?'checked':''}>Половина строки</label></div>`}
   ${['text','number','long','date','datetime','url','choice'].includes(f.kind)?`<div class="qa-filters">${input('initial','По умолчанию',f.initial)}${input('example','Пример',f.example)}</div>`:''}
   ${['text','long','number','date','datetime'].includes(f.kind)?`<div class="qa-filters">${input('min','Минимум / длина от',f.min)}${input('max','Максимум / длина до',f.max)}</div>`:''}
   ${controls.length?`<div class="qa-filters">${select('when','Показывать, если',[['','Всегда'],...controls.map(x=>[x.id,x.label])],f.when)}${f.when?options?select('equals','Равно',options,f.equals):input('equals','Равно',f.equals):''}</div>`:''}
   <div class="detail-tools">${rpButton('up','↑ Выше')}${rpButton('down','↓ Ниже')}${rpButton('remove','Удалить поле')}</div></details>`;
  }).join('');
  $('#rp-preview').innerHTML='';
 }
 function read(){
  schema.states=[...new Set(form.elements.states.value.split('\n').map(s=>s.trim()).filter(s=>s&&!reportStages.includes(s)))];
  for(const key of ['icon','title','description'])schema[key]=form.elements[key].value.trim();
  for(const box of root.children){
   const f=fields[box.dataset.index];
   for(const el of box.querySelectorAll('[name]'))if(el.name!=='variant')f[el.name]=el.type==='checkbox'?el.checked:el.value.trim();
   box.querySelectorAll('[name=variant]').forEach((el,i)=>f.options[i].label=el.value.trim());
   box.querySelector('summary').textContent=(Number(box.dataset.index)+1)+'. '+(f.label||'Новое поле')+' · '+reportKinds[f.kind];
  }
 }
 form.onchange=ev=>{
  if(!root.contains(ev.target))return;
  read();
  if(['kind','when'].includes(ev.target.name)){
   const f=fields[ev.target.closest('[data-index]').dataset.index];
   if(ev.target.name==='kind'){f.options=[];f.initial='';}
   f.equals='';draw(f.id);
  }
 };
 form.onclick=async ev=>{
  const b=ev.target.closest('[data-rp]');if(!b)return;
  read();
  const action=b.dataset.rp,i=Number(b.closest('[data-index]')?.dataset.index),f=fields[i];
  if(['publish','draft'].includes(action)){
   if(await alter(d=>reportSaveForm(d,target,id,record?.rev||0,schema,action==='publish'),false,false,form.draftTicket())){closeDialog();goPage(rpUrl(destination)+'?forms');}
   return;
  }
  if(['preview','mobile'].includes(action)){
   const box=$('#rp-preview'),v=rpDefaults(schema);
   box.className=action==='mobile'?'rp-phone':'rp-box';
   box.innerHTML=`<h3>${e(schema.title)}</h3><p>${e(schema.description)}</p>`+rpFields(schema,v);
   box.oninput=()=>rpCollect(form,schema,v);box.oninput();box.scrollIntoView();return;
  }
  if(action==='add'){fields.push(rpField(form.elements.newKind.value));draw(fields.at(-1).id);root.lastElementChild.scrollIntoView();return;}
  if(action==='remove'){
   if(fields.some(x=>x.when===f.id))return notify('Сначала снимите условия, зависящие от поля.');
   fields.splice(i,1);
  }
  if(action==='up'||action==='down'){
   const j=i+(action==='up'?-1:1);if(!fields[j])return;
   if(fields[j].when===f.id||f.when===fields[j].id)return notify('Условие должно идти после исходного поля.');
   [fields[i],fields[j]]=[fields[j],fields[i]];
  }
  if(action==='option')f.options.push({id:uid(),label:''});
  if(action==='optRemove'){
   if(fields.some(x=>x.when===f.id&&x.equals===b.dataset.id))return notify('Сначала измените условие, которое использует вариант.');
   f.options=f.options.filter(o=>o.id!==b.dataset.id);
  }
  if(action==='optUp'){const j=f.options.findIndex(o=>o.id===b.dataset.id);if(j>0)[f.options[j-1],f.options[j]]=[f.options[j],f.options[j-1]];}
  draw(f?.id);
 };
 draw(fields[0]?.id);
 bindDraft(form,['report-builder',destination.id,record?.id||initial?.title||''],null,null,{
  fields:{
   read:()=>{read();return fields;},
   write:value=>{fields.splice(0,fields.length,...structuredClone(value));draw(fields[0]?.id);}
  }
 });
 form.addEventListener('click',ev=>{
  if(['add','remove','up','down','option','optRemove','optUp'].includes(ev.target.closest('[data-rp]')?.dataset.rp))form.dispatchEvent(new Event('input'));
 });
}

function rpValue(f,values){
 const v=values[f.id];
 if(f.kind==='rich')return documentMarkdown({title:'',blocks:v||[]}).slice(4).trimEnd();
 if(f.kind==='check')return v==='done'?'Выполнено':v==='na'?'Не применимо · '+values[f.id+':reason']:'Не проверено';
 if(f.kind==='boolean')return v==='true'?'Да':v==='false'?'Нет':'';
 if(f.kind==='person'&&v)return person(v).name;
 if(f.kind==='object'&&v){const x=lookup(db,v);return x?labelOf(x.item):v;}
 return [v||''].flat().map(x=>typeof x==='object'?db.files.find(y=>y.id===x.fileId)?.title||'Файл недоступен':f.options.find(o=>o.id===x)?.label||x).join(', ');
}
function rpPairs(r,hidden=false){
 const visible=reportVisible(r.schema,r.values);
 return r.schema.fields.filter(f=>f.kind!=='section'&&(hidden||visible.has(f.id))).map(f=>[f.label,rpValue(f,r.values)]);
}
function rpText(r,hidden=false){
 return [`# №${r.number} ${r.title}`,`${r.schema.title} · v${r.version} · ${r.status} · ${r.tags}`,...rpPairs(r,hidden).map(([k,v])=>`**${k}**\n${v}`)].join('\n\n');
}
function rpExport(r,type,hidden){if(!accessExport(project?.id))return;
 let text=rpText(r,hidden);
 if(type==='copy')return navigator.clipboard.writeText(text).then(()=>notify('Отчёт скопирован')).catch(()=>notify('Нет доступа к буферу обмена.'));
 if(type==='json'){
  const copy=structuredClone(r);delete copy.history;
  const visible=reportVisible(copy.schema,copy.values);
  if(!hidden)for(const k of Object.keys(copy.values))if(!visible.has(k.split(':')[0]))delete copy.values[k];
  text=JSON.stringify(copy,null,2);
 }
 if(type==='csv')text='\ufeff'+[['Номер',r.number],['Название',r.title],...rpPairs(r,hidden)].map(row=>row.map(v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
 const a=document.createElement('a');a.download=`report-${r.number}.${type}`;a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function rpContextFolders(){return qaFolders().filter(f=>activeModules(f).includes('reports'));}
function reportContext(item){
 if(!project)return '';
 const folders=rpContextFolders();
 if(!folders.length)return '';
 const links=folders.flatMap(f=>(f.reports||[]).filter(r=>!r.deletedAt&&(r.context===item.id||r.task===item.id||r.schema.fields.some(x=>x.kind==='object'&&r.values[x.id]===item.id))).map(r=>`<a class="btn" href="${e(rpUrl(f,r.id))}">№${r.number} · ${e(r.title)}</a>`));
 return `<section class="detail-section"><h3>Отчёты</h3>${links.join('')}${rpButton('context','Создать отчёт',item.id)}</section>`;
}
function rpStart(context='',test=null){
 const options=rpContextFolders().flatMap(dest=>(dest.reportForms||[]).filter(f=>!f.retired&&f.versions.length).map(f=>({dest,f})));
 if(!options.length)return notify('Опубликуйте форму в разделе «Отчёты».');
 qaForm('Выберите форму',select('choice','Папка и форма',options.map(({dest,f},i)=>[String(i),dest.title+' / '+f.versions.at(-1).title]),'0'),({choice})=>{
  const {dest,f}=options[choice];rpFill(dest,null,f,context,test);
 },'Заполнить');
}
function rpFill(dest,old,formDef,context='',test=null,upgrade=false){
 const target=rpTarget(dest),actor=currentUser,schema=old&&!upgrade?old.schema:formDef.versions.at(-1);
 let r=old?structuredClone(old):{id:uid(),title:'',tags:'',author:actor,owner:'',task:'',context,test:test?.id||'',status:reportStages[0],outcome:'',form:formDef.id,version:formDef.versions.length,schema,values:rpDefaults(schema),draft:true};
 if(test){
  r.title=test.title;
  for(const f of schema.fields)if(Object.hasOwn(test.values,f.label)&&['text','long','files'].includes(f.kind))r.values[f.id]=test.values[f.label];
 }
 if(upgrade){
  r.schema=schema;r.version=formDef.versions.length;r.values=rpDefaults(schema);
  for(const f of schema.fields)if(old.schema.fields.some(x=>x.id===f.id&&x.kind===f.kind)){
   r.values[f.id]=old.values[f.id]??r.values[f.id];if(f.kind==='check')r.values[f.id+':reason']=old.values[f.id+':reason']||'';
  }
 }
 modal('report-fill',schema.title+` · v${r.version}`,`<form id="report-form" novalidate>
 ${upgrade?`<details open><summary>Предыдущие значения · v${old.version}. Сохранятся в истории</summary><pre>${e(rpText(old,true))}</pre></details>`:''}
 <p>${e(schema.description)}</p>${input('title','Заголовок *',r.title)}
 <div class="qa-filters">${select('owner','Ответственный',[['','Не назначен'],...db.people.map(x=>[x.id,x.name])],r.owner)}${input('tags','Теги через запятую',r.tags)}</div>
 ${rpFields(schema,r.values)}<div id="rp-errors" role="alert"></div><div class="detail-tools rp-bar"><small id="rp-saved"></small>
 ${r.draft?rpButton('save','Сохранить черновик'):''}<button class="btn primary">${upgrade?'Применить новую версию':r.draft?'Отправить':'Сохранить'}</button></div></form>`,true);
 const form=$('#report-form'),status=$('#rp-saved'),errors=$('#rp-errors');
 let queue=Promise.resolve(),timer,dirty=false,finished=false;
 function read(){
  const data=new FormData(form);
  return {...r,title:data.get('title').trim(),tags:data.get('tags'),owner:data.get('owner'),values:rpCollect(form,schema,r.values)};
 }
 async function save(mode){
  if(finished)return;
  const next=read(),added=[],ticket=form.draftTicket?.();
  for(const box of form.querySelectorAll('[data-field]')){
   const field=schema.fields.find(f=>f.id===box.dataset.field);
   if(!['files','images'].includes(field.kind))continue;
   const files=await qaReadFiles(box,added,actor);
   if(field.kind==='images'&&files.some(ref=>![...db.files,...added].find(x=>x.id===ref.fileId)?.mime.startsWith('image/')))throw Error('Для поля «'+field.label+'» выберите изображения.');
   next.values[field.id]=files;
  }
  if(mode==='submit'){
   const failures=reportErrors(schema,next.values);
   for(const box of form.querySelectorAll('[data-field]:not([hidden])'))if(box.querySelector(':invalid'))failures.set(box.dataset.field,'Проверьте формат значения');
   for(const box of form.querySelectorAll('[data-field]'))box.querySelector('[role=alert]').textContent=failures.get(box.dataset.field)||'';
   if(!next.title||failures.size){
    errors.innerHTML=(!next.title?rpButton('error','Укажите заголовок','title'):'')+schema.fields.filter(f=>failures.has(f.id)).map(f=>rpButton('error',f.label+' · '+failures.get(f.id),f.id)).join('');
    errors.scrollIntoView();return;
   }
   next.draft=false;
  }
  let saved;
  const ok=await alter(d=>{
   qaStoreFiles(d,dest.project,added);
   saved=reportCommit(d,target,next,r.rev||0,actor,mode==='auto'?'':upgrade?'Обновлена схема':r.draft?'Заполнение':'Изменения');
  },false,false,ticket);
  if(!ok){status.textContent='Не сохранено';return;}
  r=saved;
  for(const box of form.querySelectorAll('[data-field]')){
   const files=box.querySelector('.qa-files');
   if(files&&files.querySelector('[data-upload]').files.length)files.outerHTML=qaFileFields(r.values[box.dataset.field]);
  }
  status.textContent='Сохранено · №'+r.number;
  if(mode!=='auto'){finished=true;closeDialog();goPage(rpUrl(dest,r.id));}
  else if(view==='reports'&&folder.id===dest.id)render();
 }
 function request(mode){
  clearTimeout(timer);dirty=false;
  queue=queue.then(()=>save(mode)).catch(err=>{status.textContent=err.message;});
 }
 form.oninput=()=>{
  read();errors.innerHTML='';
  if(!r.draft||upgrade)return;
  dirty=true;status.textContent='Сохраняем…';clearTimeout(timer);timer=setTimeout(()=>request('auto'),500);
 };
 form.onclick=ev=>{
  const b=ev.target.closest('[data-rp]');
  if(b?.dataset.rp==='save')request('draft');
  if(b?.dataset.rp==='error')form.elements.namedItem(b.dataset.id)?.focus?.()||Array.from(form.querySelectorAll('[data-field]')).find(x=>x.dataset.field===b.dataset.id)?.scrollIntoView();
 };
 form.onsubmit=ev=>{ev.preventDefault();request('submit');};
 const observer=new MutationObserver(()=>{
  if(!form.isConnected||!dlg.open){observer.disconnect();if(dirty&&!finished)request('auto');}
 });
 observer.observe(dlg,{attributes:true,childList:true});
 if(!r.draft||upgrade){
  const blocks={};
  for(const box of form.querySelectorAll('[data-field]')){
   const rich=box.querySelector('[data-blocks]');
   if(rich)blocks[box.dataset.field]={read:()=>rpReadBlocks(box),write:rows=>{rich.innerHTML=rows.map(rpRichBlock).join('');}};
  }
  bindDraft(form,['report-edit',dest.id,r.id,r.version],null,null,blocks);
  form.onDraftReset=read;
 }
 read();
}

function rpDetail(r){
 const def=folder.reportForms?.find(f=>f.id===r.form);
 const visible=reportVisible(r.schema,r.values);
 const task=db.tasks.find(x=>x.id===r.task);
 return `<div class="rp-page"><div class="detail-tools">${rpButton('list','Все отчёты')}${isActive(r)?impactButton(reviewKey('report',r.id,project.id)):''}${r.deletedAt?rpButton('restore','Восстановить'):r.archivedAt?rpButton('restore','Из архива'):rpButton('edit','Изменить')+(!r.draft?rpButton('process','Статус и обсуждение')+rpButton('task','Передать в канбан'):'')+rpButton('archive','В архив')+rpButton('delete','В корзину')}
 ${isActive(r)&&def?.versions.length>r.version?rpButton('upgrade','Сравнить с v'+def.versions.length):''}</div>
 <h2>№${r.number} · ${e(r.title||'Без заголовка')}</h2><p>${e(r.schema.title)} · v${r.version} · ${e(r.draft?'Черновик':r.status)} ${e(r.outcome)} · ${e(r.tags)}</p>
 <p>Автор — ${e(person(r.author).name)} · Ответственный — ${r.owner?e(person(r.owner).name):'не назначен'} · ${new Date(r.created).toLocaleString('ru-RU')} → ${new Date(r.updated).toLocaleString('ru-RU')}</p>
 ${linksHtml([r.context,r.task].filter(Boolean))}${task&&taskCompleted(db,task)&&r.status!=='Закрыт'?'<p>Задача завершена. Переведите отчёт на проверку.</p>':''}
 ${r.test?rpButton('test','Открыть исходный прогон',r.test):''}
 <div class="rp-box">${r.schema.fields.filter(f=>visible.has(f.id)).map(f=>f.kind==='section'?`<h3>${e(f.label)}</h3>`:f.kind==='rich'?`<article class="document-body"><small>${e(f.label)}</small>${documentBlocksHtml(r.values[f.id]||[],{folder:folder.id},false)}</article>`:`<article><small>${e(f.label)}</small><p>${['files','images'].includes(f.kind)?qaFileList({files:r.values[f.id]}):f.kind==='object'&&r.values[f.id]?linksHtml([r.values[f.id]]):e(rpValue(f,r.values)||'—')}</p></article>`).join('')}</div>
 <details class="rp-box"><summary>История и обсуждение · ${r.history.length}</summary>${[...r.history].reverse().map(v=>`<details><summary>${e(person(v.actor).name)} · ${e(v.note)}</summary><pre>${e(rpText(v,true))}</pre></details>`).join('')}</details>
 <div class="detail-tools"><label class="check"><input type="checkbox" id="rp-hidden">Включить скрытые значения</label>${['JSON','Markdown','CSV','Копировать'].map((x,i)=>rpButton('export',x,['json','md','csv','copy'][i])).join('')}</div></div>`;
}
function rpParams(){return new URLSearchParams(location.hash.split('?')[1]||'');}
function reportScreen(){
 const params=rpParams(),forms=folder.reportForms||[],rows=folder.reports||[],r=rows.find(x=>x.id===params.get('report'));
 if(r)return rpDetail(r);
 const builder=params.has('forms'),published=forms.filter(f=>!f.retired&&f.versions.length);
 const toolbar=`<div class="toolbar"><div class="section-title"><h2>Отчёты</h2>${rpButton('list','Записи','',!builder)}${rpButton('forms','Формы','',builder)}</div><div class="actions">${builder?rpButton('bug','Шаблон «Баг»')+rpButton('design','Новая форма','',true):published.length?rpButton('start','Новый отчёт','',true):''}</div></div>`;
 if(builder)return toolbar+`<div class="rp-cards">${forms.map(f=>{
  const s=f.draft||f.versions.at(-1);
  return `<section class="rp-box"><h3>${e(s.icon)} ${e(s.title)}</h3><small>${f.retired?'Снята':f.versions.length?'Опубликована · v'+f.versions.length:''}${f.draft?' · Черновик':''}</small><p>${e(s.description)}</p><div class="detail-tools">${f.versions.length&&!f.retired?rpButton('fill','Заполнить',f.id,true):''}${rpButton('design','Изменить',f.id)}${rpButton('clone','Копировать',f.id)}${f.versions.length?rpButton('retire',f.retired?'Вернуть':'Снять',f.id):''}</div></section>`;
 }).join('')||'<p>Создайте форму с нуля или настройте шаблон «Баг».</p>'}</div>`;
 return toolbar+(!published.length?`<div class="rp-box">Для новых записей опубликуйте форму. ${rpButton('forms','К формам')}</div>`:'')+`${rpListTools(rows)}<div class="qa-filters" id="rp-filters">${input('search','Поиск','','search')}${select('scope','Показать',[['active','Активные'],['draft','Черновики'],['closed','Закрытые'],['all','Все'],['archive','Архив'],['trash','Корзина']],'active')}${select('formId','Форма',[['','Все'],...forms.map(f=>[f.id,(f.versions.at(-1)||f.draft).title])],'')}${select('owner','Ответственный',[['','Все'],...db.people.map(x=>[x.id,x.name])],'')}${select('status','Статус',[['','Все'],...[...new Set([...reportStages,...rows.map(x=>x.status)])].map(x=>[x,x])],'')}</div>
 <details><summary>Дополнительные фильтры</summary><div class="qa-filters" id="rp-extra">
 ${select('author','Автор',[['','Все'],...db.people.map(x=>[x.id,x.name])],'')}${input('version','Версия формы','','number')}${input('tags','Тег')}${input('since','Создан с','','date')}${input('until','Создан до','','date')}
 ${select('sort','Сортировка',[['updated','По обновлению'],['number','По номеру'],['title','По заголовку']],'updated')}</div></details>${rpBulkTools()}<div id="rp-results"></div>`;
}
function rpRows(rows,filter={}){
 const scope=filter.scope||'active';
 const match=r=>scope==='trash'?r.deletedAt:scope==='archive'?r.archivedAt&&!r.deletedAt:isActive(r)&&(scope==='all'||(scope==='draft'?r.draft:scope==='closed'?r.status==='Закрыт':r.status!=='Закрыт'));
 return rows.filter(r=>match(r)&&rpMatchExtra(r,filter)&&(!filter.author||r.author===filter.author)&&(!filter.version||r.version===Number(filter.version))&&(!filter.tags||r.tags.toLowerCase().includes(filter.tags.toLowerCase()))&&(!filter.since||isoDay(new Date(r.created))>=filter.since)&&(!filter.until||isoDay(new Date(r.created))<=filter.until)&&(!filter.formId||r.form===filter.formId)&&(!filter.owner||r.owner===filter.owner)&&(!filter.status||r.status===filter.status)&&(!filter.search||rpText(r).toLowerCase().includes(filter.search.toLowerCase()))).sort((a,b)=>filter.sort==='number'?b.number-a.number:filter.sort==='title'?a.title.localeCompare(b.title,'ru'):b.updated-a.updated);
}
function rpTask(r,commit){
 const folders=qaFolders(),tasks=db.tasks.filter(t=>isActive(t)&&folders.some(x=>x.id===t.folder));
 const pid=folder.project;
 const form=qaForm('Передать в канбан',select('existing','Связать задачу',[['','Создать задачу'],...tasks.map(t=>[t.id,`DT-${t.no} · ${t.title}`])],r.task)+
 `<fieldset>${select('dest','Папка',folders.map(f=>[f.id,f.title]),folder.id)}<div id="rp-stage"></div>${input('title','Название',r.title,'text',true)}${textarea('body','Описание',rpText(r))}<small>Исполнитель и вложения перенесутся из отчёта.</small></fieldset>`,data=>commit('Передача в канбан',(next,d)=>{
  if(data.existing){
   const task=d.tasks.find(t=>t.id===data.existing&&isActive(t));if(!task)throw Error('Задача недоступна.');
   makeFolderTargetPlan(d,pid,task.folder);next.task=task.id;return;
  }
  makeFolderTargetPlan(d,pid,data.dest);
  next.task=uid();
  const links=new Set([next.context]);
  for(const f of next.schema.fields)if(reportVisible(next.schema,next.values).has(f.id)){
   if(f.kind==='object')links.add(next.values[f.id]);
   if(['images','files'].includes(f.kind))for(const ref of next.values[f.id]||[])links.add(ref.fileId);
  }
  d.tasks.push({id:next.task,folder:data.dest,no:nextNumber(d),title:data.title,body:data.body,stage:data.stage,owner:next.owner,tag:next.schema.title,links:[...links].filter(id=>id&&lookup(d,id)),checks:[],comments:[],cover:'',due:''});
 }),'Подтвердить');
 const sync=()=>{
  form.querySelector('fieldset').disabled=!!form.elements.existing.value;
  $('#rp-stage').innerHTML=select('stage','Столбец',boardStages(folders.find(f=>f.id===form.elements.dest.value)).map(s=>[s.id,s.name]),'');
 };
 form.elements.dest.onchange=sync;form.elements.existing.onchange=sync;sync();
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-rp]');if(!b||b.closest('#report-form'))return;
 const {rp:action,id}=b.dataset;
 if(action==='context')return rpStart(id);
 if(action==='fromTest'){
  const [runId,i,j,k]=id.split(':'),run=project.testRuns.find(x=>x.id===runId),c=run.cases[i],s=c.steps[j],a=s.attempts[k];
  return rpStart('',{id,title:'Баг · '+c.title,values:{'Сборка':run.build,'Платформа и окружение':run.environment,'Предусловия':c.condition,'Шаги воспроизведения':c.steps.slice(0,+j+1).map((x,n)=>`${n+1}. ${x.action}`).join('\n'),'Ожидаемый результат':s.expected||c.method,'Фактический результат':a.comment,'Скриншоты, видео и логи':(a.files||[])}});
 }
 if(view!=='reports')return;
 const dest=folder,target=rpTarget(),actor=currentUser,f=dest.reportForms?.find(x=>x.id===id),r=dest.reports?.find(x=>x.id===rpParams().get('report'));
 const commit=async(note,mutate)=>{
  const ok=await alter(d=>{const next=structuredClone(r);mutate(next,d);reportCommit(d,target,next,r.rev,actor,note);});
  if(ok){closeDialog();goPage(rpUrl(dest,r.id));}
 };
 switch(action){
  case 'batch':return rpBatchDialog(id);
  case 'saveView':case 'deleteView':case 'updateView':case 'resetView':return rpViewEdit(action);
  case 'forms':return goPage(rpUrl(dest)+'?forms');
  case 'list':return goPage(rpUrl(dest));
  case 'open':return goPage(rpUrl(dest,id));
  case 'design':return rpDesigner(f);
  case 'clone':return qaForm('Копия формы',select('dest','Папка',rpContextFolders().map(x=>[x.id,x.title]),dest.id),data=>rpDesigner(null,{...(f.draft||f.versions.at(-1)),title:'Копия · '+(f.draft||f.versions.at(-1)).title},db.folders.find(x=>x.id===data.dest)),'Настроить копию');
  case 'bug':return rpDesigner(null,rpBug());
  case 'start':return rpStart();
  case 'fill':return rpFill(dest,null,f);
  case 'edit':return rpFill(dest,r);
  case 'upgrade':return rpFill(dest,r,dest.reportForms.find(x=>x.id===r.form),'',null,true);
  case 'task':return rpTask(r,commit);
  case 'test':{
   const [run,...pos]=id.split(':');
   if(!project.testRuns?.some(x=>x.id===run))return notify('Прогон отсутствует в этой копии проекта.');
   qaRun(run);const el=Array.from(dlg.querySelectorAll('[data-attempt]')).find(x=>x.dataset.attempt===pos.join('-'));
   if(el){el.classList.add('qa-target');el.scrollIntoView({block:'center'});}return;
  }
  case 'export':return rpExport(r,id,$('#rp-hidden').checked);
  case 'retire':
   if(await alter(d=>{
    const current=reportFolder(d,target).reportForms.find(x=>x.id===id);
    if(current.rev!==f.rev)throw Error('Версия изменилась.');
    current.retired=!current.retired;current.rev++;
   }))render();
   return;
  case 'archive':return commit('В архив',x=>x.archivedAt=Date.now());
  case 'delete':return commit('В корзину',x=>x.deletedAt=Date.now());
  case 'restore':return commit('Восстановлено',x=>{delete x.deletedAt;delete x.archivedAt;});
  case 'process':{
   const form=qaForm('Обработка отчёта',select('status','Статус',rpStages(r.schema).map(s=>[s,s]),r.status)+input('outcome','Исход закрытия',r.outcome)+textarea('comment','Комментарий или причина возврата'),data=>{
    if(data.status==='Закрыт'&&!data.outcome.trim())throw Error('Укажите исход закрытия.');
    if(r.status==='Закрыт'&&data.status!==r.status&&!data.comment.trim())throw Error('Укажите причину возврата.');
    return commit(data.status+' · '+data.comment,x=>{x.status=data.status;x.outcome=data.status==='Закрыт'?data.outcome:'';});
   },'Сохранить');
   bindDraft(form,['report-process',r.id]);
   form.elements.outcome.setAttribute('list','rp-outcomes');
   form.insertAdjacentHTML('beforeend','<datalist id="rp-outcomes"><option>Исправлен</option><option>Дубликат</option><option>Не воспроизводится</option><option>Отклонён</option></datalist>');
  }
 }
});

