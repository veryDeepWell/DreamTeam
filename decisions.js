'use strict';
const decisionNotice='<p class="muted">Локальный режим · Профили и решения без серверного подтверждения личности.</p>';
function decisionUrl(pid,id){return '#/'+pid+'?decision='+id;}
function decisionGo(pid,id){
 const hash=toolRecordUrl('decisions',pid,decisionUrl(pid,id));
 if(location.hash===hash)openDecisionRoute();else location.hash=hash;
}
function decisionButton(action,label,id=''){
 return `<button type="button" class="btn" data-decision="${action}" data-id="${e(id)}">${label}</button>`;
}
function decisionRow(p,r){
 return `<button type="button" class="result decision-row" data-decision="open" data-project="${p.id}" data-id="${r.id}"><span><b>${e(r.title)}</b>
 <small>${decisionStates[decisionState(r)]} · ${e(p.title)} · ${e(person(r.owner).name)} · ${questionDate(r.history.at(-1))}</small>
 ${e(r.body.slice(0,150))}</span></button>`;
}
function decisionBacklinks(t){
 const rows=db.projects.flatMap(p=>(p.decisions||[]).filter(r=>r.links.includes(t.id)).map(r=>decisionRow(p,r)));
 return `<section class="detail-section"><div class="detail-heading"><h3>Решения</h3>${isActive(t)?decisionButton('object','Предложить решение',t.id):''}</div>${rows.join('')}</section>`;
}
function decisionQuestionTools(q){
 return decisionButton('question','В журнал решений',q.id)+(project.decisions||[]).filter(r=>r.question===q.id).map(r=>decisionRow(project,r)).join('');
}
function decisionMatches(p,query){
 return (p.decisions||[]).filter(r=>[r.title,r.body,r.reason,r.options,r.revisit,r.context].some(x=>x.toLowerCase().includes(query)));
}
function decisionList(){
 mountTool(`${decisionNotice}
 <button class="btn primary" data-decision="new">Предложить решение</button>
 <div class="qa-filters" id="decision-filters"><label>Поиск<input type="search" placeholder="Вопрос, решение, обоснование"></label>
 ${select('state','Состояние',[['','Все'],...Object.entries(decisionStates)],'')}
 ${select('member','Автор или участник',[['','Все'],...db.people.map(x=>[x.id,x.name])],'')}</div>
 <div id="decision-results" class="result-list"></div>`);
 const filters=$('#decision-filters');
 function paint(){
  const [query,state,member]=Array.from(filters.querySelectorAll('input,select'),x=>x.value.trim());
  const rows=decisionMatches(project,query.toLowerCase()).filter(r=>(!state||state===decisionState(r))&&(!member||member===r.owner||r.members.includes(member)));
  $('#decision-results').innerHTML=rows.sort((a,b)=>b.history.at(-1).at-a.history.at(-1).at).map(r=>decisionRow(project,r)).join('')||'<p class="muted">Нет решений по выбранным условиям.</p>';
 }
 filters.oninput=paint;paint();
}
function decisionEditor(action,id){
 const target=makeFolderTargetPlan(db,project.id),actor=currentUser;
 const old=action==='replace'?project.decisions?.find(r=>r.id===id):null;
 if(action==='replace'&&(!old||decisionState(old)!=='accepted')){notify('Решение больше не действует.');return;}
 const q=action==='question'?project.questions?.find(x=>x.id===id):null;
 let source;
 try{source=decisionSource(db,project.id,action==='object'?id:'',action==='question'?id:'');}catch(error){notify(error.message);return;}
 const chosen=q?.answers.find(a=>a.id===source.answer);
 const members=new Set(old?.members||[q?.owner,chosen?.owner]);
 const folders=new Set(db.folders.filter(f=>f.project===project.id).map(f=>f.id));
 const items=Object.entries(collections).flatMap(([type,key])=>db[key].filter(t=>folders.has(t.folder)&&isActive(t)).map(t=>[t.id,typeLabel[type]+' · '+labelOf(t)]));
 const selected=new Set(old?.links||q?.links||[]);if(source.object)selected.add(source.object);
 const field=(name,title,value='',required=false)=>`<label>${title}<textarea rows="3" name="${name}" maxlength="8000" ${required?'required':''}>${e(value)}</textarea></label>`;
 modal('decision-editor',old?'Предложить замену':'Новое предложение',`${decisionNotice}<form id="decision-form">
 ${old?`<p class="description">Действующее решение — ${e(old.body)}</p>`:''}
 ${source.context?`<details><summary>В журнал войдёт выдержка источника · ${source.context.length} знаков</summary><p class="description">${e(source.context)}</p></details>`:''}
 ${input('title','Вопрос',old?.title||q?.title||'','text',true)}
 ${field('body','Предлагаемое решение',chosen?.text||'',true)}
 ${field('reason','Обоснование','',true)}
 ${field('options','Рассмотренные варианты',q?.answers.filter(a=>a!==chosen).map(a=>a.text).join('\n').slice(0,8000))}
 ${field('revisit','Когда пересмотреть')}
 <b>Автор — ${e(person(actor).name)}</b><div class="qa-links">${db.people.length>1?'<small>Участники обсуждения</small>':''}${db.people.filter(x=>x.id!==actor).map(x=>`<label class="check"><input name="member" type="checkbox" value="${x.id}" ${members.has(x.id)?'checked':''}>${e(x.name)}</label>`).join('')}</div>
 <label>Связанные объекты<input type="search" placeholder="Найти в проекте"></label><div class="qa-links" id="decision-links"></div>
 <small>После сохранения текст останется в истории. Для изменения принятого решения создайте замену.</small>
 <button class="btn primary">Сохранить предложение</button></form>`,true);
 const form=$('#decision-form'),search=form.querySelector('[type=search]'),list=$('#decision-links');
 function paint(){
  const matches=items.filter(([key,name])=>selected.has(key)||name.toLowerCase().includes(search.value.trim().toLowerCase())).sort(([a],[b])=>Number(selected.has(b))-Number(selected.has(a)));
  list.innerHTML=matches.slice(0,selected.size+50).map(([key,name])=>`<label class="check"><input type="checkbox" value="${key}" ${selected.has(key)?'checked':''} ${source.object===key?'disabled':''}>${e(name)}</label>`).join('')+(matches.length>selected.size+50?'Уточните поиск для остальных объектов':'');
 }
 search.oninput=paint;list.onchange=({target:x})=>x.checked?selected.add(x.value):selected.delete(x.value);paint();
 bindDraft(form,['decision',action,id],selected,paint);
 form.onsubmit=async ev=>{
  ev.preventDefault();if(form.dataset.busy)return;
  const data=new FormData(form),fields={members:data.getAll('member'),links:items.map(x=>x[0]).filter(key=>selected.has(key))};
  for(const name of ['title','body','reason','options','revisit'])fields[name]=data.get(name).trim();
  let saved;form.dataset.busy='1';
  const ok=await alter(d=>{saved=proposeDecision(d,target,actor,fields,source,old?.id);});
  delete form.dataset.busy;
  if(ok&&form.isConnected&&dlg.open){render();decisionGo(target.project,saved.id);}
 };
}
function openDecisionRoute(){
 const [path,query]=location.hash.split('?'),id=new URLSearchParams(query).get('decision');
 if(!project||!id||path.split('/')[1]!==project.id||objectId)return false;
 const list=project.decisions||[],r=list.find(x=>x.id===id);
 if(!r){modal('decision-missing','Решение недоступно','В этом проекте нет такой записи.');return true;}
 const state=decisionState(r),old=list.find(x=>x.id===r.previous),next=list.filter(x=>x.previous===id);
 const target=makeFolderTargetPlan(db,project.id),actor=currentUser;
 const field=(label,value)=>value?`<h3>${label}</h3><p class="description">${e(value)}</p>`:'';
 modal('decision-detail',r.title,`<div class="detail-tools">${decisionButton('list','Журнал решений')}${decisionButton('copy','Скопировать ссылку',id)}${reviewWatchButton(reviewKey('decision',id,project.id))}</div>
 ${decisionNotice}<section class="qa-card"><b id="decision-state">${decisionStates[state]}</b> · ${e(person(r.owner).name)} · ${questionDate(r.history[0])}
 ${r.members.length?`<p>Участники — ${e(r.members.map(x=>person(x).name).join(', '))}</p>`:''}
 ${field('Решение',r.body)}${field('Обоснование',r.reason)}${field('Рассмотренные варианты',r.options)}${field('Условия пересмотра',r.revisit)}
 ${field('На момент предложения',r.context)}
 ${r.question?`<a href="${e(questionHash(project.id,r.question,r.answer,true))}">${r.answer?'Исходный ответ':'Исходный вопрос'}</a>`:''}
 ${linksHtml(r.links)}
 ${old?'<h3>Предыдущее решение</h3>'+decisionRow(project,old):''}
 ${next.length?'<h3>Предложения на замену</h3>'+next.map(x=>decisionRow(project,x)).join(''):''}
 <h3>История</h3>${r.history.map(h=>`<p>${questionDate(h)} · ${e(person(h.actor).name)} · ${decisionStates[h.state]} ${e(h.note)}</p>`).join('')}
 ${state==='proposed'?old&&decisionState(old)!=='accepted'?'<p>Прежнее решение уже не действует. Это предложение можно отменить.</p>':`<button class="btn primary" id="decision-accept">${old?'Принять и заменить прежнее':'Принять решение'}</button>`:''}
 ${state==='accepted'?decisionButton('replace','Предложить замену',id):''}
 ${['accepted','proposed'].includes(state)?'<details><summary>Отменить решение</summary><form id="decision-cancel"><label>Причина отмены<textarea name="note" required maxlength="1000"></textarea></label><button class="btn">Подтвердить отмену</button></form></details>':''}</section>`,true);
 const card=$('#decision-state');
 bindDraft($('#decision-cancel'),['decision-cancel',id]);
 async function transition(to,note){
  if(card.dataset.busy)return;
  card.dataset.busy='1';
  const ok=await alter(d=>transitionDecision(d,target,actor,id,state,to,note));
  delete card.dataset.busy;
  if(!card.isConnected||!dlg.open)return;
  if(ok){render();openDecisionRoute();}
  else if(!$('#decision-refresh')){
   const refresh=document.createElement('button');refresh.className='btn';refresh.id='decision-refresh';
   refresh.textContent='Обновить карточку';
   refresh.onclick=async()=>{await reloadWorkspaceFromDatabase();if(card.isConnected&&dlg.open)openDecisionRoute();};
   card.after(refresh);
  }
 }
 if($('#decision-accept'))$('#decision-accept').onclick=()=>transition('accepted');
 if($('#decision-cancel'))$('#decision-cancel').onsubmit=ev=>{ev.preventDefault();transition('cancelled',ev.target.elements.note.value);};
 return true;
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-decision]');if(!b)return;
 const {decision:action,id,project:pid}=b.dataset;
 if(action==='list')openProjectTool('decisions');
 else if(action==='open')decisionGo(pid,id);
 else if(action==='copy'){
  const url=new URL(decisionUrl(project.id,id),location.href).href;
  try{await navigator.clipboard.writeText(url);notify('Ссылка скопирована');}catch{prompt('Скопируйте ссылку',url);}
 }else decisionEditor(action,id);
});

