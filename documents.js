'use strict';
const documentDrafts=new Map();
function persistDocumentDraft(){
 const form=$('#document-editor'),draft=documentEditorDraft();
 if(!draft)return;
 // Persist editable fields only. History and linked objects stay in the workspace.
 const {id,title,tags,blocks,expectedRevision}=draft;
 const props=Object.fromEntries(Object.entries(draft).filter(([name])=>propertyKey(name)));
 form.draftVersion=uid();
 writeDraft(form.dataset.key,{id,title,tags,blocks,expectedRevision,...props,version:form.draftVersion});
}
function forgetDocumentDraft(key){
 documentDrafts.delete(key);writeDraft(key,null);
}
let documentQuery='',documentTag='',activeDocumentBlock='';
function documentsView(){
 const records=scoped('documents'),tags=[...new Set(records.flatMap(d=>d.tags))].sort((a,b)=>a.localeCompare(b,'ru'));
 if(documentTag&&!tags.includes(documentTag))documentTag='';
 return heading('Документы',`<button class="btn" data-doc-act="import">${icon('upload',16)} Импорт Markdown</button><button class="btn primary" data-doc-act="new">${icon('plus',16)} Документ</button>`,'file',records.length)+`<div class="documents-toolbar"><label class="graph-search">${icon('search',16)}<input id="document-query" aria-label="Поиск по документам" placeholder="Заголовок, текст, тег…" value="${e(documentQuery)}"></label><select id="document-tag" aria-label="Тег документа">${option('','Все теги',documentTag)}${tags.map(t=>option(t,t,documentTag)).join('')}</select></div><input id="document-markdown" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden><div id="document-list">${documentListHtml()}</div>`;
}
function documentListHtml(){
 const items=scoped('documents').filter(d=>(!documentTag||d.tags.includes(documentTag))&&objectText(d).toLocaleLowerCase('ru').includes(documentQuery.trim().toLocaleLowerCase('ru'))).sort((a,b)=>b.updatedAt-a.updatedAt);
 return items.length?`<div class="document-grid">${items.map(d=>`<button class="document-tile" data-act="open" ${did(d.id)}><span class="document-tile-icon">${icon('file',25)}</span><strong>${e(variableTextFor(d.title,d.folder))}</strong><p>${e(variableTextFor(d.blocks.filter(b=>b.kind!=='code'&&b.kind!=='divider').map(b=>b.text).join(' '),d.folder).slice(0,160))||'Пустой документ'}</p><span class="graph-tags">${d.tags.map(t=>`<span>#${e(t)}</span>`).join('')}</span>${fieldSummary('document',d)}</button>`).join('')}</div>`:empty('file',scoped('documents').length?'Документы не найдены':'Документы проекта','Создайте документ или импортируйте Markdown.');
}
function documentInline(text,doc,depth=0,used){
 if(depth>4)return e(text);
 const pattern=/!?\[\[([^\]\n]+)\]\]|`([^`\n]+)`|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\]\n]+)\]\(([^\s)]+)\)/g;
 let html='',last=0;
 for(const m of text.matchAll(pattern)){
  html+=termInline(text.slice(last,m.index),doc.folder,used).replace(/\n/g,'<br>');last=m.index+m[0].length;
  if(m[1]){
   const [target,...labelParts]=m[1].split('|'),ref=resolveWiki(db,target,doc.folder),label=labelParts.join('|')||ref?.item.title||target;
   if(!ref||ref.deleted||ref.missingAnchor){html+=`<span class="doc-broken" title="${ref?.deleted?'Объект в корзине':ref?'Блок удалён или недоступен':'Объект не найден или название неоднозначно'}">${e(label)}</span>`;continue;}
   if(m[0].startsWith('!')){
    const item=ref.item,block=ref.anchor&&item.blocks?.find(b=>b.id===ref.anchor),excerpt=block?.text||item.body||item.blocks?.filter(b=>b.kind!=='code').map(b=>b.text).join(' ')||'';
    const image=ref.type==='file'&&coverSource(item.id);
    html+=`<span class="doc-embed"><button data-act="open" ${did(item.id)} data-anchor="${e(ref.anchor)}">${icon(viewIcons[typeView[ref.type]],16)}<b>${e(label)}</b>${icon('chevron',13)}</button>${image?`<img src="${e(image)}" alt="${e(label)}" loading="lazy">`:excerpt?`<span>${e(excerpt.slice(0,450))}</span>`:''}<small>${typeLabel[ref.type]}${ref.type==='task'?' · '+e(boardStages(db.folders.find(f=>f.id===item.folder)).find(s=>s.id===item.stage)?.name||''):''}</small></span>`;
   }else html+=`<button class="doc-wikilink" data-act="open" ${did(ref.item.id)} data-anchor="${e(ref.anchor)}">${e(label)}</button>`;
  }else if(m[2])html+='<code>'+e(m[2])+'</code>';
  else if(m[3])html+='<strong>'+documentInline(m[3],doc,depth+1,used)+'</strong>';
  else if(m[4])html+='<em>'+documentInline(m[4],doc,depth+1,used)+'</em>';
  else{let allowed=false;try{allowed=['http:','https:','mailto:'].includes(new URL(m[6]).protocol);}catch{}html+=allowed?`<a href="${e(m[6])}" target="_blank" rel="noopener noreferrer">${e(m[5])}</a>`:e(m[5]);}
 }
 return html+termInline(text.slice(last),doc.folder,used).replace(/\n/g,'<br>');
}
function documentBlocksHtml(blocks,doc,controls=true){let number=0;return blocks.map(b=>{number=b.kind==='number'?number+1:0;return documentBlockHtml(b,doc,controls,number);}).join('');}
function documentBlockHtml(block,doc,controls=true,number=1){
 const text=documentInline(block.text,doc);let html;
 if(/^h[1-6]$/.test(block.kind))html=`<${block.kind}>${text||'Без заголовка'}</${block.kind}>`;
 else if(block.kind==='code')html='<pre><code>'+e(block.text)+'</code></pre>';
 else if(block.kind==='quote')html='<blockquote>'+text+'</blockquote>';
 else if(block.kind==='divider')html='<hr>';
 else if(block.kind==='check')html=`<label class="doc-check"><input type="checkbox" ${block.checked?'checked':''} ${controls?`data-doc-act="check" ${did(doc.id)} data-block="${block.id}" data-revision="${doc.revision}"`:'disabled'}><span>${text}</span></label>`;
 else if(block.kind==='bullet'||block.kind==='number')html=`<div class="doc-list-line"><span>${block.kind==='bullet'?'•':number+'.'}</span><div>${text}</div></div>`;
 else if(block.kind==='table'){
  const rows=block.text.split('\n').filter(l=>l.trim()).map(l=>l.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(c=>c.replace(/\\\|/g,'|').trim())).filter(row=>!row.every(cell=>/^:?-{3,}:?$/.test(cell)));
  html=`<div class="doc-table-scroll"><table>${rows.slice(0,500).map((row,i)=>`<tr>${row.map(cell=>`<${i?'td':'th'}>${documentInline(cell,doc)}</${i?'td':'th'}>`).join('')}</tr>`).join('')}</table></div>${rows.length>500?'<small class="muted">Показаны первые 500 строк. Полный текст доступен в редакторе и Markdown.</small>':''}`;
 }else html='<div class="doc-paragraph">'+text+'</div>';
 return `<section class="doc-block ${block.id===objectAnchor?'is-target':''}" data-doc-block="${block.id}">${controls?`<button class="doc-anchor tool" data-act="copylink" ${did(doc.id)} data-anchor="${block.id}" title="Скопировать ссылку на блок" aria-label="Скопировать ссылку на блок">${icon('link',14)}</button>`:''}${html}</section>`;
}
function documentDetailHtml(doc){
 const headings=doc.blocks.filter(b=>/^h[1-6]$/.test(b.kind));
 return `<div class="document-reader-actions"><div class="graph-tags">${doc.tags.map(t=>`<span>#${e(t)}</span>`).join('')}</div><button class="btn" data-doc-act="history" ${did(doc.id)}>История · ${(doc.history||[]).length+1}</button><button class="btn" data-doc-act="download" ${did(doc.id)}>Скачать Markdown</button></div>${headings.length?`<details class="doc-outline"><summary>Содержание</summary>${headings.map(b=>`<button data-doc-act="jump" data-block="${e(b.id)}" style="padding-left:${(Number(b.kind[1])-1)*12}px">${e(b.text)||'Без заголовка'}</button>`).join('')}</details>`:''}<div class="doc-reader">${documentBlocksHtml(doc.blocks,doc)||'<p class="muted">Документ пока пуст.</p>'}</div>`;
}
function jumpDocumentBlock(id){
 if(!/^[-a-zA-Z0-9_]{1,100}$/.test(id))return;
 const block=dlg.querySelector(`[data-doc-block="${id}"]`);if(block){dlg.querySelectorAll('.doc-block.is-target').forEach(el=>el.classList.remove('is-target'));block.classList.add('is-target');block.scrollIntoView({block:'center'});}else notify('Этот блок удалён или недоступен. Документ открыт целиком.');
}
function docButton(action,label,data=''){return `<button type="button" class="btn" data-doc-act="${action}" ${data}>${e(label)}</button>`;}
function documentEditor(id='',source=null,reset=false){
 const saved=id&&lookup(db,id)?.item,fid=source?.folder||saved?.folder||folder.id,key=draftKey('document',id||'new:'+fid);
 const cached=!reset&&readDraft(key),resumed=!!cached;
 if(saved&&!isActive(saved)){notify('Сначала верните документ в работу.');return;}
 if(reset)forgetDocumentDraft(key);
 documentDrafts.set(key,saved?{...structuredClone(saved),expectedRevision:saved.revision}:{id:uid(),folder:fid,title:'',tags:[],blocks:[{id:uid(),kind:'paragraph',text:'',checked:false}],links:[],owner:currentUser,expectedRevision:0,...source});
 const draft=documentDrafts.get(key);
 if(cached){
  const {title,tags,blocks,expectedRevision}=cached;
  Object.assign(draft,{title,tags,blocks,expectedRevision});
  if(!saved)draft.id=cached.id;
  for(const [name,value] of Object.entries(cached))if(propertyKey(name))draft[name]=value;
 }
 activeDocumentBlock=draft.blocks[0]?.id||'';
 const targets=Object.entries(collections).flatMap(([type,k])=>db[k].filter(item=>!item.deletedAt).map(item=>({type,item}))).sort((a,b)=>labelOf(a.item).localeCompare(labelOf(b.item),'ru'));
 modal('document-editor',id?'Редактор документа':'Новый документ',`<form id="document-editor" data-key="${e(key)}">${resumed?'<p class="document-draft-notice">Восстановлен незавершённый черновик.</p>':''}${input('title','Название',draft.title,'text',true)}${input('tags','Теги через запятую',draft.tags.join(', '))}${customInputs('document',draft)}<details class="document-insert"><summary>Вставить ссылку или встроить объект</summary><label>Объект<select id="document-link-target"><option value="">Выберите объект</option>${targets.map(({type,item})=>option(item.id,typeLabel[type]+' · '+labelOf(item),'')).join('')}</select></label><label>Блок<select id="document-link-anchor"><option value="">Весь объект</option></select></label><label class="check"><input type="checkbox" id="document-link-embed">Встроить предпросмотр</label>${docButton('insert-link','Вставить в выбранный блок')}</details><div class="document-editor-tabs"><button type="button" class="btn on" data-doc-act="mode" data-mode="edit">Редактор</button><button type="button" class="btn" data-doc-act="mode" data-mode="preview">Предпросмотр</button></div><div id="document-blocks">${documentEditorRows(draft)}</div><div class="document-add-row"><select id="document-new-kind" aria-label="Тип нового блока">${Object.entries(documentBlockTypes).map(([v,n])=>option(v,n,'paragraph')).join('')}</select>${docButton('add-block','+ Блок')}</div><div id="document-preview" class="doc-reader" hidden></div><div class="form-actions">${docButton('reset-draft',id?'Загрузить сохранённое':'Очистить черновик')}${btn('dismiss','','Отмена')}<button class="btn primary" type="submit">Сохранить документ</button></div></form>`,true);
 const form=$('#document-editor');
 form.dataset.draftKey=key;
 const state=document.createElement('small');state.dataset.draftState=key;
 form.querySelector('.form-actions').prepend(state);
 updateDraftIndicators();
 form.draftVersion=cached?.version;
 form.draftTicket=()=>{
  const version=form.draftVersion;
  return ()=>{if(version===readDraft(key)?.version&&documentDrafts.get(key)===draft)forgetDocumentDraft(key);};
 };
 if(source)persistDocumentDraft();
 $('#document-editor [name="title"]').focus();
}
function documentEditorRows(draft){return draft.blocks.map((b,i)=>`<section class="document-block-editor" data-block-id="${e(b.id)}"><div class="document-block-tools"><span>${i+1}</span><select data-block-kind aria-label="Тип блока">${Object.entries(documentBlockTypes).map(([v,n])=>option(v,n,b.kind)).join('')}</select>${b.kind==='check'?`<label class="check"><input type="checkbox" data-block-checked ${b.checked?'checked':''}>Готово</label>`:''}<button type="button" class="tool" data-doc-act="block-up" data-block="${e(b.id)}" title="Выше" aria-label="Блок выше" ${i?'':'disabled'}>${icon('back',14)}</button><button type="button" class="tool" data-doc-act="block-down" data-block="${e(b.id)}" title="Ниже" aria-label="Блок ниже" ${i===draft.blocks.length-1?'disabled':''}>${icon('arrow',14)}</button><button type="button" class="tool" data-doc-act="block-remove" data-block="${e(b.id)}" title="Удалить блок" aria-label="Удалить блок">${icon('trash',14)}</button></div>${b.kind!=='divider'?`<textarea data-block-text aria-label="Текст блока ${i+1}" rows="${b.kind==='code'||b.kind==='table'?6:3}" maxlength="200000" spellcheck="${b.kind==='code'?'false':'true'}">${e(b.text)}</textarea>`:'<hr>'}</section>`).join('');}
function documentEditorDraft(){const form=$('#document-editor');return form&&documentDrafts.get(form.dataset.key);}
function updateDocumentEditorRows(){const draft=documentEditorDraft();if(draft)$('#document-blocks').innerHTML=documentEditorRows(draft);persistDocumentDraft();}
function downloadDocument(doc){if(!accessExport(db.folders.find(f=>f.id===doc.folder)?.project))return;const url=URL.createObjectURL(new Blob([documentMarkdown(doc)],{type:'text/markdown;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=(doc.title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').slice(0,100)||'document')+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function markdownDocumentSource(text,name,extra={}){const blocks=markdownBlocks(text),title=blocks[0]?.kind==='h1'?blocks.shift().text:name.replace(/\.(md|markdown|txt)$/i,'');return {title:title||'Документ',blocks:blocks.length?blocks:[{id:uid(),kind:'paragraph',text:'',checked:false}],...extra};}
function initDocuments(){
 document.addEventListener('input',ev=>{
  const el=ev.target;
  if(el.id==='document-query'){documentQuery=el.value;$('#document-list').innerHTML=documentListHtml();return;}
  const draft=documentEditorDraft();if(!draft||!el.closest('#document-editor'))return;
  const row=el.closest('[data-block-id]'),block=row&&draft.blocks.find(b=>b.id===row.dataset.blockId);
  if(el.matches('[data-block-text]')&&block)block.text=el.value;
  if(el.name==='title')draft.title=el.value;
  if(el.name==='tags')draft.tags=[...new Set(el.value.split(',').map(t=>t.trim()).filter(Boolean))];
  if(propertyKey(el.name))draft[el.name]=el.value;
  persistDocumentDraft();
 });
 document.addEventListener('focusin',ev=>{const row=ev.target.closest('#document-editor [data-block-id]');if(row)activeDocumentBlock=row.dataset.blockId;});
 document.addEventListener('change',async ev=>{
  const el=ev.target;
  if(el.id==='document-tag'){documentTag=el.value;$('#document-list').innerHTML=documentListHtml();}
  if(el.id==='document-link-target'){const ref=lookup(db,el.value);$('#document-link-anchor').innerHTML=option('','Весь объект','')+(ref?.type==='document'?ref.item.blocks.map(b=>option(b.id,(documentBlockTypes[b.kind]+': '+b.text).slice(0,90),'')).join(''):'');}
  const draft=documentEditorDraft(),row=el.closest('[data-block-id]'),block=row&&draft?.blocks.find(b=>b.id===row.dataset.blockId);
  if(block&&el.matches('[data-block-kind]')){block.kind=el.value;updateDocumentEditorRows();}
  if(block&&el.matches('[data-block-checked]')){block.checked=el.checked;persistDocumentDraft();}
  if(el.id==='document-markdown'&&el.files.length){try{const file=el.files[0];if(file.size>1000000)throw Error('Для импорта Markdown выберите файл до 1 МБ.');const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());documentEditor('',markdownDocumentSource(text,file.name),true);}catch(error){notify(error.message);}}
 });
 document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-doc-act]');if(!b)return;const a=b.dataset.docAct,id=b.dataset.id,draft=documentEditorDraft();
  if(a==='new'){documentEditor();return;}
  if(a==='import'){$('#document-markdown').click();return;}
  if(a==='from-file'){const f=lookup(db,id)?.item;if(!f)return;try{const bytes=Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0)),text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);documentEditor('',markdownDocumentSource(text,f.title,{folder:f.folder,links:[f.id]}),true);}catch{notify('Markdown должен быть сохранён в UTF-8.');}return;}
  if(a==='jump'){jumpDocumentBlock(b.dataset.block);return;}
  if(a==='download'){const doc=lookup(db,id)?.item;if(doc)downloadDocument(doc);return;}
  if(a==='history'){documentHistoryModal(id);return;}
  if(a==='version'){route('documents',lookup(db,id).item.folder,id,false,'','',b.dataset.version);return;}
  if(a==='current'){route('documents',lookup(db,id).item.folder,id);return;}
  if(a==='download-version'){const doc=lookup(db,id)?.item,version=doc&&documentVersion(doc,b.dataset.version);if(version)downloadDocument(version);return;}
  if(a==='copy-version'){try{await navigator.clipboard.writeText(location.href);notify('Ссылка на редакцию скопирована');}catch{modal('document-url','Ссылка на редакцию',input('url','Адрес',location.href));}return;}
  if(a==='restore-version'){if(await alter(d=>restoreDocumentVersion(d,id,b.dataset.version,Number(b.dataset.revision),currentUser))){forgetDocumentDraft(draftKey('document',id));route('documents',lookup(db,id).item.folder,id);notify('Редакция восстановлена как новая.');}return;}
  if(a==='check'){
   const top=dlg.scrollTop,checked=b.checked,expected=Number(b.dataset.revision);
   if(await alter(d=>{const doc=requireActive(d.documents.find(x=>x.id===id));if(doc.revision!==expected)throw Error('Документ изменён в другой вкладке. Откройте его заново.');const block=doc.blocks.find(v=>v.id===b.dataset.block);if(block){const next=structuredClone(doc);next.blocks.find(v=>v.id===b.dataset.block).checked=checked;commitDocument(d,next,expected,{actor:currentUser,reason:'Изменение чек-листа'});}})){render();detail(id);dlg.scrollTop=top;}else b.checked=!checked;return;
  }
  if(!draft)return;
  if(a==='reset-draft'){documentEditor(draft.expectedRevision?draft.id:'',null,true);return;}
  if(a==='mode'){const preview=b.dataset.mode==='preview';$('#document-blocks').hidden=preview;$('.document-add-row').hidden=preview;$('#document-preview').hidden=!preview;if(preview)$('#document-preview').innerHTML=documentBlocksHtml(draft.blocks,draft,false);dlg.querySelectorAll('[data-doc-act="mode"]').forEach(el=>el.classList.toggle('on',el===b));return;}
  if(a==='add-block'){const block={id:uid(),kind:$('#document-new-kind').value,text:'',checked:false};draft.blocks.push(block);activeDocumentBlock=block.id;updateDocumentEditorRows();dlg.querySelector(`[data-block-id="${block.id}"] textarea`)?.focus();return;}
  if(a==='insert-link'){
   const id=$('#document-link-target').value,ref=lookup(db,id),anchor=$('#document-link-anchor').value,block=draft.blocks.find(v=>v.id===activeDocumentBlock);if(!ref||!block){notify('Выберите объект и блок для вставки.');return;}
   const textarea=dlg.querySelector(`[data-block-id="${block.id}"] textarea`);if(!textarea){notify('В разделитель нельзя вставить ссылку. Выберите текстовый блок.');return;}
   const token=($('#document-link-embed').checked?'!':'')+'[['+id+(anchor?'#'+anchor:'')+'|'+labelOf(ref.item).replace(/[\]|\n]/g,' ')+']]';textarea.setRangeText(token,textarea.selectionStart,textarea.selectionEnd,'end');block.text=textarea.value;persistDocumentDraft();textarea.focus();return;
  }
  const index=draft.blocks.findIndex(v=>v.id===b.dataset.block);if(index<0)return;
  if(a==='block-remove')draft.blocks.splice(index,1);
  if(a==='block-up'&&index>0)[draft.blocks[index-1],draft.blocks[index]]=[draft.blocks[index],draft.blocks[index-1]];
  if(a==='block-down'&&index<draft.blocks.length-1)[draft.blocks[index+1],draft.blocks[index]]=[draft.blocks[index],draft.blocks[index+1]];
  updateDocumentEditorRows();
 });
 document.addEventListener('submit',async ev=>{
  const form=ev.target;if(form.id!=='document-editor')return;ev.preventDefault();if(form.dataset.documentBusy)return;
  const draft=documentDrafts.get(form.dataset.key);if(!draft)return;
  form.dataset.documentBusy='1';
  try{
   const payload=structuredClone(draft);payload.title=payload.title.trim();for(const [key,value] of new FormData(form))if(propertyKey(key))payload[key]=String(value).trim();
   const expected=draft.expectedRevision;
   if(await alter(d=>{const target=d.folders.find(f=>f.id===draft.folder);if(!target)throw Error('Папка удалена.');commitDocument(d,payload,expected,{actor:currentUser});if(!expected)target.modules=[...new Set([...activeModules(target),'documents'])];})){
    if(form.isConnected&&dlg.open){closeDialog();openObject(draft.id);}
   }else{const latest=db.documents.find(d=>d.id===draft.id);if(latest&&latest.revision!==expected){draft.expectedRevision=latest.revision;form.querySelector('[type="submit"]').textContent='Сохранить мою версию';}}
  }finally{delete form.dataset.documentBusy;}
 });
}
