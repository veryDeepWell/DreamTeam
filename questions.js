'use strict';
const questionTarget=q=>q.audience==='team'?'Вся команда':q.audience==='project'?'По проекту':person(q.to).name;
const questionDate=x=>new Date(x.at).toLocaleString('ru-RU');
const questionKey=q=>['dt.questions',db.settings?.navigationScopeId||'local',project.id,currentUser,q.id].join('.');
function questionUnread(q){
 if(!isActive(q))return false;
 let read=0;try{read=Number(localStorage.getItem(questionKey(q)))||0;}catch{}
 if(q.owner===currentUser)return q.answers.some((a,i)=>a.owner!==currentUser&&i+2>read);
 return !read&&(q.audience==='team'||q.to===currentUser);
}
function questionSidebar(){
 const count=(project.questions||[]).filter(questionUnread).length;
 return `<button class="nav-item" data-qa="list">${icon('chat',16)}<span>Вопросы</span>${count?`<small>${count}</small>`:''}</button>`;
}
function questionRows(rows){
 const drafts=draftKeys();
 return rows.map(q=>`<button class="result" data-qa="show" data-q="${q.id}"><span><b>${questionUnread(q)?'● ':''}${e(variableDisplay(q.title))}</b><small><span data-draft-marker ${drafts.has(draftKey('question-reply',q.id))?'':'hidden'}>✎ Черновик · </span>${questionStatus(q)} · ${e(person(q.owner).name)} → ${e(questionTarget(q))} · Ответов ${q.answers.length}${q.due?' · до '+q.due:''}</small></span></button>`).join('');
}
function questionBacklinks(t){
 const rows=db.projects.flatMap(p=>(p.questions||[]).filter(q=>q.links.includes(t.id)).map(q=>`<div data-qp="${p.id}">${questionRows([q])}</div>`)).join('');
 return `<section class="detail-section"><div class="detail-heading"><h3>Вопросы</h3>${isActive(t)?`<button class="btn" data-qa="new" data-link="${t.id}">Задать вопрос</button>`:''}</div>${rows}</section>`;
}
function questionOptions(){
 return [['project','По проекту'],['team','Вся команда'],...db.people.filter(p=>activeProfile(p.id)).map(p=>['@'+p.id,p.name])];
}
// Keep searches in the current tab, separate from the shared project and persistent sort order.
function questionList(){
 const rows=project.questions||[],people=db.people.map(p=>[p.id,p.name]);
 const orderKey=['dt.questionOrder',syncLink?.owner||db.settings?.navigationScopeId||'local',project.id,currentUser].join('.');
 let order='reverse';
 try{if(localStorage.getItem(orderKey)==='direct')order='direct';}catch{}
 const links=[...new Set(rows.flatMap(q=>q.links))].map(id=>[id,questionLabel(id)]);
 mountTool(`<div class="detail-tools"><button class="btn primary" data-qa="new">${readDraft(draftKey('question-create',''))?'Продолжить вопрос':'Задать вопрос'}</button><button type="button" class="btn" data-clear-questions hidden>Сбросить фильтры</button></div>
 <div class="qa-filters"><label>Поиск<input name="query" type="search" placeholder="Вопрос или ответ"></label>
 ${select('status','Статус',[['','Все активные'],...['Открыт','Есть ответ','Решён','Архив'].map(x=>[x,x])],'')}
 ${select('target','Адресат',[['','Все'],['mine','Мне'],...questionOptions()],'')}
 ${select('author','Автор',[['','Все'],...people],'')}
 ${select('object','Связь',[['','Все объекты'],...links],'')}
 ${select('order','Порядок',[['direct','С начала списка'],['reverse','С конца списка']],order)}</div><div class="result-list" id="qa-results"></div>`);
 const filters=$('#tool-page .qa-filters');
 const clear=$('#tool-page [data-clear-questions]');
 const fields=Array.from(filters.querySelectorAll('input,select:not([name=order])'));
 const filterKey=draftKey('question-filters'),saved=readDraft(filterKey);
 for(const field of fields){
  field.value=saved?.[field.name]||'';
  if(field.selectedIndex===-1)field.selectedIndex=0;
 }
 clear.onclick=()=>{for(const field of fields)field.value='';paint();};
 function paint(){
  const values=Object.fromEntries(fields.map(field=>[field.name,field.value]));
  const {query,status,target,author,object}=values;
  const term=query.trim().toLowerCase();
  clear.hidden=!Object.values(values).some(Boolean);
  writeDraft(filterKey,clear.hidden?null:values);
  const matches=rows.filter(q=>(status?questionStatus(q)===status:isActive(q))&&(!author||q.owner===author)&&(!object||q.links.includes(object))&&
   (!target||(target==='mine'?q.to===currentUser:target===(q.to?'@'+q.to:q.audience)))&&
   (!term||q.title.toLowerCase().includes(term)||q.body.toLowerCase().includes(term)||q.answers.some(a=>a.text.toLowerCase().includes(term))));
  $('#qa-results').innerHTML=questionRows(filters.querySelector('[name=order]').value==='direct'?matches:matches.reverse())||'<p class="muted">Вопросов нет</p>';
 }
 filters.querySelector('[name=order]').onchange=ev=>{
  try{localStorage.setItem(orderKey,ev.target.value);}catch{}
  paint();
 };
 filters.oninput=ev=>{if(ev?.target?.name!=='order')paint();};paint();
}
function questionLabel(id){
 const ref=lookup(db,id);
 return ref?typeLabel[ref.type]+' · '+labelOf(ref.item):'Объект недоступен';
}
function questionNew(link){
 const target=makeFolderTargetPlan(db,project.id),folders=new Set(db.folders.filter(f=>f.project===project.id).map(f=>f.id));
 const items=Object.entries(collections).flatMap(([type,key])=>db[key].filter(x=>folders.has(x.folder)&&isActive(x)).map(x=>[x.id,typeLabel[type]+' · '+labelOf(x)]));
 const checked=new Set(link?[link]:[]);
 modal('questions-new','Задать вопрос',`<form data-question-form="create">${input('title','Вопрос','','text',true)}
 <label>Пояснение<textarea name="body" maxlength="8000" rows="3"></textarea></label>
 <div class="qa-filters">${select('target','Кому',questionOptions(),'project')}${input('due','Срок','','date')}</div>
 <label>Связанные объекты<input type="search" placeholder="Найти в проекте"></label>
 <div class="qa-links"></div><button class="btn primary">Задать вопрос</button></form>`);
 const form=dlg.querySelector('form'),search=form.querySelector('[type=search]'),list=form.querySelector('.qa-links');
 function paint(){
  const matches=items.filter(([id,label])=>checked.has(id)||label.toLowerCase().includes(search.value.trim().toLowerCase())).sort(([a],[b])=>Number(checked.has(b))-Number(checked.has(a)));
  list.innerHTML=matches.slice(0,checked.size+60).map(([id,label])=>`<label class="check"><input type="checkbox" value="${id}" ${checked.has(id)?'checked':''}>${e(label)}</label>`).join('')+(matches.length>checked.size+60?'<small>Уточните поиск для остальных объектов</small>':'');
 }
 search.oninput=paint;list.onchange=({target:x})=>x.checked?checked.add(x.value):checked.delete(x.value);paint();
 bindDraft(form,['question-create',link||''],checked,paint);
 form.onsubmit=ev=>{
  ev.preventDefault();const data=new FormData(form),value=data.get('target');
  questionSave(form,target,'create',{title:data.get('title').trim(),body:data.get('body').trim(),due:data.get('due'),audience:value.startsWith('@')?'person':value,to:value.startsWith('@')?value.slice(1):'',links:[...checked]});
 };
}
function questionHash(pid,id,answer='',permanent=false){
 const context=!permanent&&view==='questions'&&folder?.project===pid?'/'+folder.id+'/questions':'';
 return '#/'+pid+context+'?question='+id+(answer?'&answer='+answer:'');
}
function openQuestionRoute(){
 const [path,query]=location.hash.split('?'),params=new URLSearchParams(query),id=params.get('question');
 if(!id||!project||path.split('/')[1]!==project.id||objectId)return false;
 const q=project.questions?.find(x=>x.id===id),focus=params.get('answer');
 if(!q||focus&&!q.answers.some(a=>a.id===focus)){modal('questions-missing','Ссылка недоступна','Вопрос или ответ отсутствует в этом проекте.');return true;}
 try{localStorage.setItem(questionKey(q),String(q.answers.length+1));}catch{}
 refreshToolCounters();
 $('#tool-page .qa-filters')?.oninput?.();
 const selected=questionChoice(q),target=makeFolderTargetPlan(db,project.id);
 const copy=id=>`<button class="btn" type="button" data-qa="copy" data-q="${q.id}" data-answer="${id}">${icon('link',14)} Ссылка на ${id?'ответ':'вопрос'}</button>`;
 const answers=[...q.answers].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected));
 const archived=!!q.archivedAt;
 modal('questions-detail','Вопрос',`<div class="detail-tools"><button class="btn" data-qa="list">Все вопросы</button>${reviewWatchButton(reviewKey('question',q.id,project.id))}${copy('')}<button class="btn" data-question-archive="${archived?'restore':'archive'}">${archived?'Вернуть из архива':'В архив'}</button></div>
 <div class="qa-card"><small>${questionStatus(q)} · ${e(person(q.owner).name)} → ${e(questionTarget(q))} · ${questionDate(q)} ${q.due?'· до '+q.due:''}</small>
 <h3>${e(variableDisplay(q.title))}</h3><p>${e(variableDisplay(q.body))}</p>${linksHtml(q.links)}${variableBacklinks('question',q)}${decisionQuestionTools(q)}
 ${answers.map(a=>`<article id="qa-${a.id}" class="${a.id===selected?'chosen':''} ${a.id===focus?'focused':''}">
 <b>${a.id===selected?'✓ Решение · ':''}${e(person(a.owner).name)}</b> <small>${questionDate(a)}</small><p>${e(variableDisplay(a.text))}</p>
 <div class="detail-tools">${copy(a.id)}${!archived&&currentUser===q.owner?`<button class="btn" data-choose="${a.id===selected?'':a.id}">${a.id===selected?'Снять выбор':'Выбрать ответ'}</button>`:''}</div></article>`).join('')}
 ${q.history.length?`<details><summary>История решения</summary>${q.history.map(h=>`<p>${questionDate(h)} · ${e(person(h.owner).name)} · ${h.answer?'Выбран ответ «'+e(q.answers.find(a=>a.id===h.answer).text)+'»':'Выбор снят'}</p>`).join('')}</details>`:''}
 ${archived?'<p class="muted">Вопрос в архиве. Верните его, чтобы продолжить обсуждение.</p>':'<form data-question-form="reply"><label>Ваш ответ<textarea name="text" rows="3" maxlength="8000" required></textarea></label><button class="btn primary">Ответить</button></form>'}</div>`,true);
 const toggle=dlg.querySelector('[data-question-archive]');
 toggle.onclick=async()=>{
  if(!archived&&!confirm('Перенести вопрос в архив? Ответы и ссылки сохранятся.'))return;
  toggle.disabled=true;
  const ok=await alter(d=>{
   validateFolderTarget(d,target);
   setQuestionArchived(d.projects.find(p=>p.id===target.project),id,!archived,q.lifecycleRev||0);
  });
  toggle.disabled=false;
  if(ok&&toggle.isConnected&&dlg.open){render();openQuestionRoute();}
 };
 const form=dlg.querySelector('form');
 bindDraft(form,['question-reply',id]);
 if(form)form.onsubmit=ev=>{ev.preventDefault();questionSave(form,target,'reply',{id,text:form.elements.text.value});};
 for(const b of dlg.querySelectorAll('[data-choose]'))b.onclick=()=>questionSave(form,target,'choose',{id,answer:b.dataset.choose,revision:q.history.length});
 if(focus)document.getElementById('qa-'+focus).scrollIntoView({block:'center'});
 return true;
}
async function questionSave(form,target,action,data){
 if(form.dataset.busy)return;
 const actor=currentUser;
 form.dataset.busy='1';let q;
 const ok=await alter(d=>{validateFolderTarget(d,target);q=changeQuestion(d,target.project,actor,action,data);});
 delete form.dataset.busy;
 if(!ok||!form.isConnected||!dlg.open)return;
 const draft=form.elements.text?.value;
 render();
 if(action==='create'){location.hash=questionHash(target.project,q.id);return;}
 history.replaceState(null,'',questionHash(target.project,q.id,action==='reply'?q.answers.at(-1).id:''));
 openQuestionRoute();
 if(action==='choose')dlg.querySelector('textarea').value=draft;
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-qa]');if(!b)return;
 const {qa,q,answer,link}=b.dataset;
 if(qa==='copy'){
  const url=new URL(questionHash(project.id,q,answer,true),location.href).href;
  try{await navigator.clipboard.writeText(url);notify('Ссылка скопирована');}catch{prompt('Скопируйте ссылку',url);}
 }else if(qa==='show'){
  const hash=questionHash(b.closest('[data-qp]')?.dataset.qp||project.id,q);
  if(location.hash===hash)openQuestionRoute();else location.hash=hash;
 }else if(qa==='list'){
  if(location.hash.includes('?question='))history.replaceState(null,'',location.hash.split('?')[0]);
  openProjectTool('questions');
 }
 else if(qa==='new')questionNew(link);
});

