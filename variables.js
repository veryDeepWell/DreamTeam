'use strict';
// Suggestions stay inside the active dialog so keyboard focus never leaves the editor.
let variableMenu;
function closeVariableMenu(){
 variableMenu?.remove();variableMenu=null;
}
document.addEventListener('input',ev=>{
 closeVariableMenu();
 const el=ev.target;
 if(!el.matches('#editor:is([data-type=task],[data-type=note]) :is([name=title],[name=body]),[data-question-form] :is([name=title],[name=body],[name=text]),[data-block-text],#document-editor [name=title],#calendar-event-form :is([name=title],[name=body])'))return;
 if(ev.isComposing||el.closest('[data-block-id]')?.querySelector('[data-block-kind]')?.value==='code'||!project?.variables?.length)return;
 const end=el.selectionStart,match=el.value.slice(0,end).match(/(?:^|[^\\])\$([a-zA-Z_][\w]*|)$/);
 if(!match||end!==el.selectionEnd)return;
 const rows=project.variables.filter(v=>!v.removed&&v.key.toLowerCase().startsWith(match[1].toLowerCase())).slice(0,5);
 if(!rows.length)return;
 const menu=document.createElement('div');menu.className='variable-suggest';variableMenu=menu;
 menu.setAttribute('role','listbox');menu.setAttribute('aria-label','Переменные');
 menu.innerHTML=rows.map(v=>`<button type="button" class="btn" role="option" tabindex="-1"><code>$${e(v.key)}</code><span class="registry-value">${e(v.value.slice(0,60))}</span></button>`).join('');
 el.after(menu);
 let index=0;
 function highlight(){
  Array.from(menu.children).forEach((b,i)=>b.setAttribute('aria-selected',String(index===i)));
 }
 function insert(i){
  if(el.value.slice(0,end).endsWith('$'+match[1])&&el.selectionStart===end){
   el.setRangeText('{{var:'+rows[i].id+'}}',end-match[1].length-1,end,'end');
   el.dispatchEvent(new Event('input',{bubbles:true}));
  }
  closeVariableMenu();el.focus();
 }
 highlight();
 menu.onmousedown=e=>e.preventDefault();
 Array.from(menu.children).forEach((button,i)=>button.onclick=()=>insert(i));
 menu.navigate=e=>{
  if(e.target!==el||!['ArrowDown','ArrowUp','Tab','Escape'].includes(e.key)||e.shiftKey)return closeVariableMenu();
  e.preventDefault();e.stopImmediatePropagation();
  if(e.key==='Escape')return closeVariableMenu();
  if(e.key==='Tab')return insert(index);
  index=(index+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;highlight();
 };
});
document.addEventListener('keydown',e=>variableMenu?.navigate(e),true);
document.addEventListener('pointerdown',e=>{if(!variableMenu?.contains(e.target))closeVariableMenu();},true);
document.addEventListener('close',closeVariableMenu,true);
const variableCache=new WeakMap(),variableViews=new Map();
function projectValues(p){
 if(!p)return variableLookup();
 if(!variableCache.has(p))variableCache.set(p,variableLookup(p));
 return variableCache.get(p);
}
function variableDisplay(text,p=project){
 return variableText(text,projectValues(p));
}
function variableTextFor(text,fid){
 const pid=db.folders.find(f=>f.id===fid)?.project;
 return variableDisplay(text,db.projects.find(p=>p.id===pid)||null);
}
function variableAllowed(right){
 return !syncLink?.access||DTAccess.can(accessMine.find(x=>x.id===project.id),syncLink.user,right);
}
function variableList(){
 if(!variableAllowed('variables.read'))return mountTool('<p class="muted">У вас нет доступа к переменным этого проекта.</p>');
 const rows=project.variables||[],scope=JSON.stringify([syncLink?.owner,currentUser,project.id]);
 const state=variableViews.get(scope)||{search:'',kind:'',removed:false};
 const create=variableAllowed('variables.edit')&&variableAllowed('item.create');
 mountTool(`<p class="muted">Введите <code>$pName</code> в тексте или заголовке. При чтении появится значение, в редакторе останется ключ. Для буквального текста используйте <code>\\$pName</code>.</p>
 <div class="registry-tools">
 <label class="search-input">${icon('search',16)}<input type="search" id="variable-search" aria-label="Поиск переменных" placeholder="Ключ, значение или описание" value="${e(state.search)}"></label>
 <select id="variable-kind" aria-label="Тип переменной">${option('','Все типы',state.kind)}${Object.entries(variableKinds).map(([k,v])=>option(k,v,state.kind)).join('')}</select>
 <label class="check"><input type="checkbox" id="variable-removed" ${state.removed?'checked':''}>Удалённые</label>
 ${create?'<button class="btn primary" data-variable-new>Добавить переменную</button>':''}</div>
 <div class="registry-head var-grid"><span>Ключ</span><span>Значение</span><span>Тип</span></div><div id="variable-results"></div>`);
 const search=$('#variable-search'),kind=$('#variable-kind'),removed=$('#variable-removed'),list=$('#variable-results');
 function paint(){
  Object.assign(state,{search:search.value,kind:kind.value,removed:removed.checked});variableViews.set(scope,state);
  const query=state.search.trim().toLowerCase().replace(/^\$/,'');
  const matches=rows.filter(v=>v.removed===state.removed&&(!state.kind||v.kind===state.kind)&&
   [v.key,v.value,v.description,...v.history.map(h=>h.key)].some(s=>s.toLowerCase().includes(query))).sort((a,b)=>a.key.localeCompare(b.key));
  list.innerHTML=matches.map(v=>`<button class="registry-row var-grid" data-variable="${v.id}">
   <span><code>$${e(v.key)}</code><small>${e(v.description)}</small></span><span class="registry-value">${e(v.value)||'Пусто'}</span><span class="registry-domain">${variableKinds[v.kind]}</span>${icon('chevron',15)}</button>`).join('')||
   (rows.length||state.removed||!create?'<p class="muted">Нет переменных для показа</p>':'<p>Начните с примера</p><div class="variable-samples">'+['pName','version','devTeam','uiFont','githubUrl'].map(k=>'<button class="btn" data-variable-new="'+k+'">$'+k+'</button>').join('')+'</div>');
 }
 search.oninput=kind.onchange=removed.onchange=paint;paint();
 $('#tool-page').onclick=ev=>{
  const b=ev.target.closest('[data-variable],[data-variable-new]');if(!b)return;
  if(b.dataset.variable)variableDetail(b.dataset.variable);else variableEditor('',b.dataset.variableNew);
 };
}
function variableUses(p,id){
 const folders=new Set(db.folders.filter(f=>f.project===p.id).map(f=>f.id)),ids=[],questions=[];
 function uses(parts){
  let found=false;
  for(const text of parts)variableText(text,projectValues(p),(v,rev)=>{if(v.id===id&&!rev)found=true;});
  return found;
 }
 for(const item of [...db.tasks,...db.documents,...db.notes,...db.events]){
  if(!folders.has(item.folder)||!isActive(item))continue;
  if(uses([item.title,item.body,...(item.blocks||[]).filter(b=>b.kind!=='code').map(b=>b.text)]))ids.push(item.id);
 }
 for(const q of p.questions||[])if(isActive(q)&&uses([q.title,q.body,...q.answers.map(a=>a.text)]))questions.push(q);
 return {count:ids.length+questions.length,html:linksHtml(ids)+questions.map(q=>`<a class="related" href="${e(questionHash(p.id,q.id))}">${e(q.title)}</a>`).join('')};
}
function variableDetail(id){
 const v=project.variables?.find(x=>x.id===id);if(!v||!variableAllowed('variables.read'))return;
 const uses=variableUses(project,id),edit=variableAllowed('variables.edit'),pid=project.id,actor=currentUser;
 const names=[...new Set(v.history.map(h=>h.key).filter(k=>k!==v.key))];
 modal('variable-detail','$'+v.key,`<section class="detail-section variable-info">
 <small>${variableKinds[v.kind]} · Редакция ${v.history.length+1}</small><pre>${e(v.value)||'Пустое значение'}</pre>
 <p>${e(v.description)}</p>${names.length?'<p>Прежние ключи работают · '+names.map(k=>'$'+e(k)).join(', ')+'</p>':''}
 <div class="detail-tools">${!v.removed?`<button class="btn" data-token="$${v.key}">Копировать ключ</button>${edit?'<button class="btn primary" id="variable-edit">Изменить</button>':''}`:''}
 ${edit&&variableAllowed('item.delete')?`<button class="btn" id="variable-toggle">${v.removed?'Восстановить':'Удалить'}</button>`:''}</div>
 <h3>Зависят от значения · ${uses.count}</h3>${uses.html||'<small>В доступных материалах ссылок нет</small>'}
 <details><summary>История и закрепление версии</summary><p>Скопируйте ссылку на редакцию, чтобы сохранить её значение при следующих изменениях.</p>
 ${[...v.history,v].map((h,i)=>`<article><small>№${i+1} · ${e(person(h.actor).name)} · ${new Date(h.at).toLocaleString('ru-RU')}</small>
 <p>$${e(h.key)} · ${variableKinds[h.kind]} · ${e(h.description)}</p>${h.removed?'Удалена':`<pre>${e(h.value)}</pre><button class="btn" data-token="{{var:${id}:${i+1}}}">Копировать ссылку на редакцию</button>`}</article>`).reverse().join('')}</details></section>`);
 for(const button of dlg.querySelectorAll('[data-token]'))button.onclick=async()=>{
  try{await navigator.clipboard.writeText(button.dataset.token);notify('Скопировано');}catch{prompt('Скопируйте обозначение',button.dataset.token);}
 };
 if($('#variable-edit'))$('#variable-edit').onclick=()=>variableEditor(id);
 if($('#variable-toggle'))$('#variable-toggle').onclick=async ev=>{
  if(!v.removed&&!confirm('Удалить $'+v.key+'? В доступных материалах вместо значения появится заполнитель. Затронуто объектов — '+uses.count+'.'))return;
  const b=ev.currentTarget;b.disabled=true;
  const ok=await alter(d=>changeVariable(d,pid,actor,id,v.history.length,{removed:!v.removed}));
  b.disabled=false;if(ok&&b.isConnected){closeDialog();render();}
 };
}
function variableEditor(id='',sample=''){
 const v=project.variables?.find(x=>x.id===id),pid=project.id,actor=currentUser;
 if(id&&(!v||v.removed)||!variableAllowed('variables.edit')||!variableAllowed('variables.read')||!id&&!variableAllowed('item.create'))return notify('Переменная недоступна');
 const kind=sample==='uiFont'?'font':sample==='githubUrl'?'url':'text';
 const initial=sample==='pName'?project.title:sample==='uiFont'?'Inter':'';
 modal('variable-editor',id?'Изменить переменную':'Новая переменная',`<form id="variable-form">
 <label>Ключ без $<input name="key" maxlength="80" required placeholder="pName" autocapitalize="off" spellcheck="false" value="${e(v?.key||sample)}"></label>
 ${select('kind','Тип',Object.entries(variableKinds),v?.kind||kind)}
 <label>Значение<textarea name="value" maxlength="8000">${e(v?.value??initial)}</textarea><small id="variable-hint"></small></label>
 <label>Описание<input name="description" maxlength="1000" value="${e(v?.description||'')}"></label>
 <small>${v?'Зависят от значения — '+variableUses(project,id).count+'. ':''}Значения и история видны участникам с правом чтения. Не храните здесь пароли и токены.</small>
 <button class="btn primary">Сохранить</button></form>`);
 const form=$('#variable-form'),type=form.elements.kind;
 type.onchange=()=>$('#variable-hint').textContent=({boolean:'true или false',number:'Например, 3.14',date:'ГГГГ-ММ-ДД',url:'https:// или http://',color:'#RGB, #RRGGBB или #RRGGBBAA',font:variableFonts.join(', '),text:'Одна строка'})[type.value]||'';
 bindDraft(form,['variable',id]);type.onchange();
 form.onsubmit=async ev=>{
  ev.preventDefault();if(form.dataset.busy)return;
  const data=Object.fromEntries(new FormData(form));data.key=data.key.trim();form.dataset.busy='1';
  const ok=await alter(d=>changeVariable(d,pid,actor,id,v?.history.length,data));
  delete form.dataset.busy;if(ok&&form.isConnected){closeDialog();render();}
 };
}
