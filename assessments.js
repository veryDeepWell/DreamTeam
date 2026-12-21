'use strict';
function assessmentUrl(pid,id){return '#/'+pid+'?assessment='+id;}
function assessmentGo(pid,id){
 const hash=assessmentUrl(pid,id);
 if(location.hash===hash)openAssessmentRoute();else location.hash=hash;
}
function assessmentButton(action,label,id=''){
 return `<button type="button" class="btn" data-assess="${action}" data-id="${e(id)}">${label}</button>`;
}
function assessmentLate(r){return assessmentActive(r)&&r.due&&r.due<isoDay(new Date());}
function assessmentRating(r){
 const a=r.rating;
 return a?`Вероятность — ${e(a.scales.probability[a.probability])} · Влияние — ${e(a.scales.impact[a.impact])}`:'';
}
function assessmentRow(p,r){
 return `<button type="button" class="result decision-row" data-assess="open" data-project="${p.id}" data-id="${r.id}"><span>
 <b>${e(r.title)}</b><small>${assessmentKinds[r.kind]} · ${assessmentStates[r.state]} · ${e(person(r.owner).name)}${r.due?' · '+r.due:''}${assessmentLate(r)?' · Просрочено':''} · ${e(p.title)}</small>${assessmentRating(r)}</span></button>`;
}
function assessmentMatches(p,q){
 return (p.assessments||[]).filter(r=>[r.title,r.body,r.method,r.condition,r.evidence,r.result,r.source].some(x=>x.toLowerCase().includes(q)));
}
function assessmentBacklinks(item){
 const rows=db.projects.flatMap(p=>(p.assessments||[]).filter(r=>r.links.includes(item.id)).map(r=>assessmentRow(p,r)));
 return `<section class="detail-section"><div class="detail-heading"><h3>Предположения и риски</h3>${isActive(item)?assessmentButton('from','Добавить',item.id):''}</div>${rows.join('')}</section>`;
}
function assessmentList(){
 mobileNav=false;render();
 if(location.hash.includes('?assessment='))history.replaceState(null,'',location.hash.split('?')[0]);
 modal('assessments','Предположения и риски · '+project.title,`<div class="detail-tools">
 ${assessmentButton('assumption','Добавить предположение')}${assessmentButton('risk','Добавить риск')}${assessmentButton('scales','Настроить шкалы')}</div>
 <div id="assessment-filters" class="qa-filters"><label>Поиск<input type="search" placeholder="Название, проверка, результат"></label>
 ${select('kind','Тип',[['','Все'],...Object.entries(assessmentKinds)],'')}
 ${select('state','Состояние',[['','Все'],['active','Без итога'],['late','Просрочено'],...Object.entries(assessmentStates)],'')}
 ${select('owner','Ответственный',[['','Все'],...db.people.map(x=>[x.id,x.name])],'')}</div><div class="result-list" id="assessment-results"></div>`,true);
 const filters=$('#assessment-filters');
 function paint(){
  const [query,kind,state,owner]=Array.from(filters.querySelectorAll('input,select'),x=>x.value.trim());
  const rows=assessmentMatches(project,query.toLowerCase()).filter(r=>(!kind||r.kind===kind)&&(!owner||r.owner===owner)&&
   (!state||(state==='active'?assessmentActive(r):state==='late'?assessmentLate(r):r.state===state)));
  rows.sort((a,b)=>Number(!!assessmentLate(b))-Number(!!assessmentLate(a))||Number(assessmentActive(b))-Number(assessmentActive(a))||b.at-a.at);
  $('#assessment-results').innerHTML=rows.map(r=>assessmentRow(project,r)).join('')||'<p class="muted">Нет записей по выбранным условиям.</p>';
 }
 filters.oninput=paint;paint();
}
function assessmentScaleEditor(){
 const target=makeFolderTargetPlan(db,project.id),s=riskScales(project);
 modal('assessment-scales','Шкалы рисков',`<form id="assessment-scales">
 <p>По одному уровню на строку, от меньшего к большему. Каждая шкала допускает от 2 до 10 уровней. Существующие оценки сохранят свои значения.</p>
 ${['probability','impact'].map((key,i)=>`<label>${i?'Влияние':'Вероятность'}<textarea rows="5" name="${key}" required>${e(s[key].join('\n'))}</textarea></label>`).join('')}
 <button class="btn primary">Сохранить шкалы</button></form>`);
 const form=$('#assessment-scales');
 form.onsubmit=async ev=>{
  ev.preventDefault();if(form.dataset.busy)return;
  const levels=key=>form.elements[key].value.split('\n').map(x=>x.trim()).filter(Boolean);
  const a=levels('probability'),b=levels('impact');form.dataset.busy='1';
  const ok=await alter(d=>setRiskScales(d,target,s.revision,a,b));delete form.dataset.busy;
  if(ok&&form.isConnected&&dlg.open)assessmentList();
 };
}
function assessmentEditor(action,id){
 const r=action==='edit'?project.assessments?.find(x=>x.id===id):null;
 if(action==='edit'&&!r){notify('Запись недоступна');return;}
 const actor=currentUser,target=makeFolderTargetPlan(db,project.id),scales=riskScales(project);
 const kind=r?.kind||(action==='risk'?'risk':'assumption');
 const field=(key,label,required=false)=>`<label><span>${label}</span><textarea rows="2" name="${key}" maxlength="8000" ${required?'required':''}>${e(r?.[key])}</textarea></label>`;
 const linked=new Set(r?.links||[]);if(action==='from')linked.add(id);
 const folders=new Set(db.folders.filter(f=>f.project===project.id).map(f=>f.id));
 const items=Object.entries(collections).flatMap(([type,key])=>db[key].filter(t=>folders.has(t.folder)&&isActive(t)).map(t=>[t.id,typeLabel[type]+' · '+labelOf(t)]));
 const names=new Map(items);
 for(const key of linked)if(!names.has(key))names.set(key,questionLabel(key));
 const changed=r?.rating&&JSON.stringify(scales)!==JSON.stringify(r.rating.scales);
 const ratingSelect=(key,label)=>select(key,label,scales[key].map((x,i)=>[String(i),x]),String(!changed&&r?.rating?r.rating[key]:Math.floor(scales[key].length/2)));
 modal('assessment-editor',r?'Изменить запись':'Новая запись',`<form id="assessment-form">
 <div class="qa-filters">${r?`<b>${assessmentKinds[kind]}</b>`:select('kind','Тип',Object.entries(assessmentKinds),kind)}
 ${select('owner','Ответственный',db.people.map(p=>[p.id,p.name]),r?.owner||actor)}${input('due','Срок проверки',r?.due,'date')}</div>
 ${input('title','Название',r?.title,'text',true)}${field('body','Описание')}${field('condition','При каком условии проверить')}
 <div id="risk-rating">${changed?`<p>${assessmentRating(r)}</p><label class="check"><input type="checkbox" name="rescore">Оценить заново по текущим шкалам</label>`:''}
 <div class="qa-filters">${ratingSelect('probability','Вероятность')}${ratingSelect('impact','Влияние')}</div></div>
 ${field('method','Способ проверки',true)}
 <label>Связи и источник<input type="search" placeholder="Найти объект проекта"></label><div class="qa-links" id="assessment-links"></div>
 <div id="assessment-pin"></div>
 ${select('state','Состояние',[],'')}
 <small>Для итога укажите доказательство, источник и результат. Если прикрепить объект, название источника заполнится автоматически.</small>
 ${field('evidence','Доказательство или наблюдение')}${field('source','Источник — отчёт, ссылка или описание проверки')}${field('result','Результат')}
 <button class="btn primary">Сохранить</button></form>`,true);
 const form=$('#assessment-form'),els=form.elements,search=form.querySelector('[type=search]'),list=$('#assessment-links');
 const kindNow=()=>r?.kind||els.kind.value;
 function updateKind(){
  const risk=kindNow()==='risk';
  $('#risk-rating').hidden=!risk;
  $('#risk-rating .qa-filters').hidden=!!changed&&!els.rescore.checked;
  els.method.closest('label').querySelector('span').textContent=risk?'Меры снижения риска и план действий':'Способ подтверждения или опровержения';
  const state=els.state.value||r?.state||'open';
  els.state.innerHTML=assessmentOptions(kindNow()).map(k=>option(k,assessmentStates[k],state)).join('');
  updateState();
 }
 function updateState(){
  for(const name of ['source','result','evidence'])els[name].required=!assessmentActive({state:els.state.value});
 }
 if(!r)els.kind.onchange=updateKind;
 if(changed)els.rescore.onchange=updateKind;
 els.state.onchange=updateState;updateKind();
 let pin=r?.pin||null;
 function paintPin(){
  const candidates=items.filter(([key])=>linked.has(key));
  const box=$('#assessment-pin');
  box.innerHTML=select('pin','Зафиксировать источник',[['','Без привязки'],...(r?.pin&&linked.has(r.pin.id)?[['keep','Сохранить прежнюю выдержку']]:[]),...candidates.map(([key,name])=>['@'+key,name])],pin===r?.pin&&pin?'keep':pin?'@'+pin.id:'')+
   (pin?`<details><summary>Сохранённая выдержка · ${pin.context.length} знаков</summary><p class="description">${e(pin.context)}</p></details>`:'');
  els.pin.onchange=()=>{
   const value=els.pin.value;
   try{
    const previous=pin;
    pin=value==='keep'?r.pin:assessmentPin(db,target.project,value.slice(1));
    if(!els.source.value.trim()||els.source.value===names.get(previous?.id))els.source.value=pin?names.get(pin.id):'';
   }catch(error){notify(error.message);}
   paintPin();
  };
 }
 function paint(){
  const matches=[...names].filter(([key,name])=>linked.has(key)||name.toLowerCase().includes(search.value.trim().toLowerCase())).sort(([a],[b])=>Number(linked.has(b))-Number(linked.has(a)));
  list.innerHTML=matches.slice(0,linked.size+50).map(([key,name])=>`<label class="check"><input type="checkbox" value="${key}" ${linked.has(key)?'checked':''}>${e(name)}</label>`).join('')+(matches.length>linked.size+50?'Уточните поиск для остальных объектов':'');
 }
 search.oninput=paint;list.onchange=({target:x})=>{
  if(x.checked)linked.add(x.value);else linked.delete(x.value);
  if(pin&&!linked.has(pin.id)){
   if(els.source.value===names.get(pin.id))els.source.value='';
   pin=null;
  }
  paintPin();
 };
 paint();paintPin();
 form.onsubmit=async ev=>{
  ev.preventDefault();if(form.dataset.busy)return;
  const data={kind:kindNow(),links:[...linked],pin,rating:null};
  for(const name of ['title','body','condition','method','owner','due','state','evidence','source','result'])data[name]=els[name].value.trim();
  if(data.kind==='risk')data.rating=changed&&!els.rescore.checked?r.rating:{scales,probability:Number(els.probability.value),impact:Number(els.impact.value)};
  form.dataset.busy='1';let saved;
  const ok=await alter(d=>{saved=saveAssessment(d,target,actor,data,r?.id,r?.history.length);});
  delete form.dataset.busy;
  if(ok&&form.isConnected&&dlg.open){render();assessmentGo(target.project,saved.id);}
 };
}
function assessmentDetails(r){
 const field=(name,value)=>value?`<h3>${name}</h3><p>${e(value)}</p>`:'';
 const ref=r.pin&&lookup(db,r.pin.id);
 const present=r.pin?.version&&ref&&!ref.item.deletedAt&&(ref.type==='document'?documentVersion(ref.item,r.pin.version):ref.type==='file'&&fileVersion(ref.item,r.pin.version));
 const version=!r.pin?.version?'':present?`<button class="btn" data-assess="version" data-id="${r.pin.id}" data-version="${e(r.pin.version)}">Открыть редакцию источника</button>`:'<small>Редакция источника недоступна</small>';
 return `<b>${assessmentStates[r.state]}</b> · ${e(person(r.owner).name)} ${r.due?'· '+r.due:''} ${assessmentLate(r)?'· Просрочено':''}
 <p>${assessmentRating(r)}</p>${field('Описание',r.body)}${field('Условие проверки',r.condition)}${field(r.rating?'Меры':'Способ проверки',r.method)}
 ${field('Доказательство',r.evidence)}${field('Источник',r.source)}${field('Зафиксированная выдержка',r.pin?.context)}${version}${field('Результат',r.result)}
 ${linksHtml(r.links)}<p><small>${e(person(r.actor).name)} · ${questionDate(r)}</small></p>`;
}
function openAssessmentRoute(){
 const [path,query]=location.hash.split('?'),id=new URLSearchParams(query).get('assessment');
 if(!project||!id||path!=='#/'+project.id)return false;
 const r=project.assessments?.find(x=>x.id===id);
 if(!r){modal('assessment-missing','Запись недоступна','Запись отсутствует в проекте.');return true;}
 modal('assessment-detail',r.title,`<div class="detail-tools">${assessmentButton('list','Все записи')}${assessmentButton('edit','Изменить',id)}${assessmentButton('copy','Скопировать ссылку',id)}${reviewWatchButton(reviewKey(r.kind,id,project.id))}</div>
 <div class="qa-card"><h3>${assessmentKinds[r.kind]}</h3>${assessmentDetails(r)}
 ${r.history.length?`<details><summary>Предыдущие редакции · ${r.history.length}</summary>${[...r.history].reverse().map(v=>`<article><h3>${e(v.title)}</h3>${assessmentDetails(v)}</article>`).join('')}</details>`:''}</div>`,true);
 return true;
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-assess]');if(!b)return;
 const {assess:action,id,project:pid,version}=b.dataset;
 if(action==='list')assessmentList();
 else if(action==='scales')assessmentScaleEditor();
 else if(action==='open')assessmentGo(pid,id);
 else if(action==='version'){
  const ref=lookup(db,id);if(ref)route(typeView[ref.type],ref.item.folder,id,false,'','',version);
 }else if(action==='copy'){
  const url=new URL(assessmentUrl(project.id,id),location.href).href;
  try{await navigator.clipboard.writeText(url);notify('Ссылка скопирована');}catch{prompt('Скопируйте ссылку',url);}
 }else assessmentEditor(action,id);
});

