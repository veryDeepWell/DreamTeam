'use strict';
function termResults(p,query){
 return (p.glossary||[]).filter(t=>[t.title,t.domain,t.definition,t.body,...t.aliases,...t.tags].some(x=>x.toLowerCase().includes(query)))
 .sort((a,b)=>a.title.localeCompare(b.title,'ru')).map(t=>termRow(p,t));
}
function termRow(p,t){
 return `<button class="result" data-term-action="open" data-project="${p.id}" data-term="${t.id}"><span><b>${e(t.title)}</b> ${e(t.domain)}<small style="display:block">${e(p.title)} · ${e(t.definition)}</small></span></button>`;
}
function termBacklinks(item){
 const rows=db.projects.flatMap(p=>(p.glossary||[]).filter(t=>t.links.includes(item.id)).map(t=>termRow(p,t)));
 return rows.length?`<section class="detail-section"><h3>Словарь</h3>${rows.join('')}</section>`:'';
}
function termInline(text,folderId,used){
 if(!text.includes('{{term:'))return e(variableTextFor(text,folderId));
 const pid=db.folders.find(f=>f.id===folderId)?.project,p=db.projects.find(x=>x.id===pid);
 let html='',last=0;
 for(const match of text.matchAll(/(?:https?:\/\/|mailto:|www\.)\S+|`[^`\n]*`|\{\{term:([\w-]{1,100})\}\}/gi)){
  if(!match[1])continue;
  const t=p?.glossary?.find(t=>t.id===match[1]);if(!t)continue;
  used?.add(t.id);
  html+=e(variableTextFor(text.slice(last,match.index),folderId))+`<button type="button" class="doc-wikilink term-ref" data-term-action="open" data-project="${pid}" data-term="${t.id}" title="${e(variableDisplay(t.definition,p))}" aria-label="${e(t.title+' — '+variableDisplay(t.definition,p))}">${e(t.title)}</button>`;
  last=match.index+match[0].length;
 }
 return html+e(variableTextFor(text.slice(last),folderId));
}
function termUses(p,id){
 const folders=new Set(db.folders.filter(f=>f.project===p.id).map(f=>f.id)),result=[];
 for(const item of [...db.documents,...db.notes]){
  if(!folders.has(item.folder)||!isActive(item))continue;
  const used=new Set();
  if(item.blocks){
   for(const block of item.blocks)if(block.kind!=='code'&&block.text?.includes('{{term:'))documentInline(block.text,item,0,used);
  }else if(item.body)termInline(item.body,item.folder,used);
  if(used.has(id))result.push(item.id);
 }
 return result;
}
const termViews=new Map();
function termList(){
 const terms=project.glossary||[],scope=JSON.stringify([syncLink?.owner,currentUser,project.id]);
 const state=termViews.get(scope)||{search:'',domain:''};
 const domains=[...new Set(terms.map(t=>t.domain||'Общее'))].sort((a,b)=>a.localeCompare(b,'ru'));
 mountTool(`<div class="registry-tools">
 <label class="search-input">${icon('search',16)}<input id="term-search" type="search" aria-label="Найти термин" placeholder="Термин, сокращение, тег или определение" value="${e(state.search)}"></label>
 <select aria-label="Область" id="term-domain">${option('','Все области',state.domain)}${domains.map(d=>option(d,d,state.domain)).join('')}</select>
 <button class="btn primary" data-term-action="new">${icon('plus',15)}Добавить термин</button></div>
 <div class="registry-head term-grid"><span>Термин <small id="term-count"></small></span><span>Область</span><span>Теги</span></div>
 <div id="term-results"></div>`);
 const search=$('#term-search'),domain=$('#term-domain');
 function paint(){
  state.search=search.value;state.domain=domain.value;termViews.set(scope,state);
  const query=search.value.trim().toLocaleLowerCase('ru');
  const rows=terms.filter(t=>(!domain.value||(t.domain||'Общее')===domain.value)&&
   [t.title,t.domain,t.definition,t.body,variableDisplay(t.definition),variableDisplay(t.body),...t.aliases,...t.tags].some(x=>x.toLocaleLowerCase('ru').includes(query)))
   .sort((a,b)=>a.title.localeCompare(b.title,'ru',{numeric:true}));
  $('#term-count').textContent=rows.length+' / '+terms.length;
  $('#term-results').innerHTML=rows.map(t=>`<button type="button" class="registry-row term-grid" data-term-action="open" data-project="${project.id}" data-term="${t.id}">
   <span><b>${e(t.title)}</b>${t.aliases.length?`<small>${e(t.aliases.join(' · '))}</small>`:''}</span>
   <span class="registry-domain">${e(t.domain||'Общее')}</span>
   <span class="registry-tags">${t.tags.map(tag=>`<small>#${e(tag)}</small>`).join('')||'—'}</span>${icon('chevron',15)}</button>`).join('')||
   `<p class="muted">${terms.length?'Нет совпадений. Измените запрос или область.':'Добавьте первый термин. Определение и связи откроются по нажатию на строку.'}</p>`;
 }
 search.oninput=domain.onchange=paint;paint();
}
function termUrl(pid,id){return '#/'+pid+'?term='+id;}
function termGo(pid,id){
 const hash=toolRecordUrl('glossary',pid,termUrl(pid,id));
 if(location.hash===hash)openTermRoute();else location.hash=hash;
}
function openTermRoute(){
 const [path,query]=location.hash.split('?'),id=new URLSearchParams(query).get('term');
 if(!project||!id||path.split('/')[1]!==project.id||objectId)return false;
 const t=project.glossary?.find(t=>t.id===id);
 if(!t){modal('glossary-missing','Термин недоступен','В этом проекте нет такого термина.');return true;}
 const uses=termUses(project,id),stamp=v=>e(person(v.actor).name)+' · '+new Date(v.at).toLocaleString('ru-RU');
 const versions=[...t.history,t];
 modal('glossary-detail',t.title,` <section class="detail-section term-info"><small>${e(t.domain||'Общее значение')} · Владелец — ${e(person(t.owner).name)}</small>
 <h3>${e(variableDisplay(t.definition))}</h3><p class="description">${e(variableDisplay(t.body))}</p>
 ${t.aliases.length?`<p>Синонимы и сокращения — ${e(t.aliases.join(', '))}</p>`:''}
 ${e(t.tags.map(x=>'#'+x).join(' '))}
<div class="detail-tools"><button class="btn" data-term-action="list">Словарь</button>${reviewWatchButton(reviewKey('term',t.id,project.id))}
 <button class="btn" data-term-action="edit" data-term="${id}">Изменить</button>
 <button class="btn" data-term-action="url" data-term="${id}">Скопировать ссылку</button>
 <button class="btn" data-term-action="token" data-term="${id}">Для вставки в текст</button></div>
 ${variableBacklinks('term',t)}
 <h3>Связи</h3>${linksHtml(t.links)||'Нет связей'}
 <h3>Употребления в документах и заметках</h3>${linksHtml(uses)||'<small>Скопируйте обозначение кнопкой «Для вставки в текст» и вставьте в документ или заметку.</small>'}
 <details><summary>История · ${versions.length}</summary>${versions.map((v,i)=>`<article><small>${stamp(v)}</small><p>${e(v.title)} · ${e(v.domain)}</p>${i&&versions[i-1].definition!==v.definition?`<del>${e(versions[i-1].definition)}</del> → `:''}${e(v.definition)}<p>${e(v.body)}</p><small>${e([...v.aliases,...v.tags].join(', '))} · ${e(person(v.owner).name)}</small>${linksHtml(v.links)}</article>`).reverse().join('')}</details></section>`,true);
 return true;
}
function termEditor(id){
 const target=makeFolderTargetPlan(db,project.id),actor=currentUser;
 const t=project.glossary?.find(x=>x.id===id);
 if(id&&!t){notify('Термин недоступен');return;}
 const folders=new Set(db.folders.filter(f=>f.project===project.id).map(f=>f.id)),linked=new Set(t?.links);
 const options=new Map([...linked].map(key=>[key,questionLabel(key)]));
 for(const [type,key] of Object.entries(collections))for(const item of db[key])if(folders.has(item.folder)&&isActive(item))options.set(item.id,typeLabel[type]+' · '+labelOf(item));
 modal('glossary-editor',id?'Изменить термин':'Новый термин',`<form id="term-form">
 ${input('title','Термин',t?.title,'text',true)}
 ${project.variables?.some(v=>!v.removed)?'<small>Введите $ в определении или описании и выберите переменную. Связь появится в обоих разделах.</small>':''}
 <label>Краткое определение<textarea name="definition" maxlength="500" required>${e(t?.definition)}</textarea></label>
 <label>Подробное описание<textarea name="body" maxlength="8000">${e(t?.body)}</textarea></label>
 <div class="qa-filters">${input('domain','Область значения',t?.domain)}${select('owner','Владелец',db.people.map(x=>[x.id,x.name]),t?.owner||actor)}</div>
 ${['aliases','tags'].map((key,i)=>`<label>${i?'Теги':'Синонимы и сокращения'} через запятую<input name="${key}" value="${e(t?.[key].join(', '))}"></label>`).join('')}
 <label>Связи<input type="search" placeholder="Найти объект проекта"></label><div class="qa-links"></div>
 <button class="btn primary">Сохранить</button></form>`,true);
 const form=$('#term-form'),search=form.querySelector('[type=search]'),list=form.querySelector('.qa-links');
 search.oninput=()=>{
  const matches=[...options].filter(([key,name])=>linked.has(key)||name.toLowerCase().includes(search.value.trim().toLowerCase())).sort(([a],[b])=>Number(linked.has(b))-Number(linked.has(a)));
  list.innerHTML=matches.slice(0,linked.size+50).map(([key,name])=>`<label class="check"><input type="checkbox" value="${key}" ${linked.has(key)?'checked':''}>${e(name)}</label>`).join('')+(matches.length>linked.size+50?'Уточните поиск для остальных объектов':'');
 };
 search.oninput();list.onchange=({target:x})=>x.checked?linked.add(x.value):linked.delete(x.value);
 bindDraft(form,['term',id],linked,search.oninput);
 form.onsubmit=async ev=>{
  ev.preventDefault();if(form.dataset.busy)return;
  const data=Object.fromEntries(new FormData(form));
  for(const key in data)data[key]=data[key].trim();
  for(const key of ['aliases','tags'])data[key]=[...new Set(data[key].split(',').map(x=>x.trim()).filter(Boolean))];
  data.links=[...linked];let saved;
  form.dataset.busy='1';
  const ok=await alter(d=>{saved=saveTerm(d,target,actor,data,id,t?.history.length);});
  delete form.dataset.busy;
  if(ok&&form.isConnected&&dlg.open)termGo(target.project,saved.id);
 };
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-term-action]');if(!b)return;
 const {termAction:action,term,project:pid}=b.dataset;
 if(action==='list'){openProjectTool('glossary');}
 if(action==='open')termGo(pid,term);
 if(action==='edit'||action==='new')termEditor(term);
 if(action==='url'||action==='token'){
  const value=action==='url'?new URL(termUrl(project.id,term),location.href).href:'{{term:'+term+'}}';
  try{await navigator.clipboard.writeText(value);notify('Скопировано');}catch{prompt('Скопируйте текст',value);}
 }
});

