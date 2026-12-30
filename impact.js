'use strict';
const impactTypes={...reviewTypes,variable:'Переменная',node:'Вершина графа',report:'Отчёт'};
function impactUrl(pid,key=''){return '#/'+pid+'?impact='+encodeURIComponent(key);}
function impactButton(key=''){
 return `<button class="btn" type="button" data-impact-start="${e(key)}">${icon('graph',15)}Последствия</button>`;
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-impact-start]');
 if(b)goPage(impactUrl(project.id,b.dataset.impactStart));
});
function impactPage(){
 return `<section class="home-page impact-page" id="impact-page">
 <div class="page-title"><span class="home-icon">${icon('graph',22)}</span><div><small>${e(project.title)}</small><h1>Последствия</h1></div>
 <button class="btn" data-act="project" ${did(project.id)}>К проекту</button></div>
 <div id="impact-content"></div></section>`;
}
function impactOpen(r){
 const {type,item:t,pid}=r;
 if(type==='node'){
  history.pushState(null,'','#/'+pid+'/'+t.folder+'/graph');paintRoute();graphDetail(t.id);return;
 }
 if(type==='report')return goPage(rpUrl(db.folders.find(f=>f.id===t.folder),t.id));
 if(type==='question')return goPage(questionHash(pid,t.id,'',true));
 if(type==='decision')return decisionGo(pid,t.id);
 if(type==='variable')return variableGo(pid,t.id);
 if(type==='term')return termGo(pid,t.id);
 if(type==='risk'||type==='assumption')return assessmentGo(pid,t.id);
 openObject(t.id);
}
function initImpactPage(){
 const root=$('#impact-content'),pid=project.id,index=impactIndex(db,pid);
 const key=new URLSearchParams(location.hash.split('?')[1]).get('impact');
 const source=index.records.get(key);
 const folders=new Map(db.folders.filter(f=>f.project===pid).map(f=>[f.id,folderPathLabel(db,f.id)]));
 const label=r=>[impactTypes[r.type],folders.get(r.item.folder),r.title,r.version?'ред. '+r.version:''].filter(Boolean).join(' · ');
 if(!source){
  root.innerHTML=`<p class="muted">${key?'Источник недоступен. ':''}Выберите объект проекта для проверки зависимостей.</p>
   <label class="search-input">${icon('search',16)}<input type="search" placeholder="Название или тип объекта" aria-label="Поиск источника"></label>
   <div class="impact-picker"></div>`;
  const input=root.querySelector('input'),list=root.querySelector('.impact-picker');
  let limit=60;
  function paint(){
   const term=input.value.trim().toLocaleLowerCase('ru');
   const rows=[...index.records.values()].filter(r=>label(r).toLocaleLowerCase('ru').includes(term));
   list.innerHTML=rows.slice(0,limit).map(r=>`<button class="result" data-impact-start="${e(r.key)}"><span><b>${e(r.title)}</b><small>${e([impactTypes[r.type],folders.get(r.item.folder)].filter(Boolean).join(' · '))} · Прямых связей влияния: ${new Set(index.edges.get(r.key)?.map(x=>x.to)).size}</small></span>${icon('chevron',14)}</button>`).join('')||'<p class="muted">Нет доступных объектов.</p>';
   if(rows.length>limit){
    list.insertAdjacentHTML('beforeend','<button class="btn">Показать ещё</button>');
    list.lastChild.onclick=()=>{limit+=60;paint();};
   }
  }
  input.oninput=()=>{limit=60;paint();};paint();return;
 }
 const boards=db.folders.filter(f=>f.project===pid&&activeModules(f).includes('kanban')&&boardStages(f).some(s=>!stageCompleted(s)));
 const blocks=source.item.blocks||[];
 root.innerHTML=`<div class="impact-layout"><div class="home-panel impact-source">
  <small>ИСТОЧНИК · ${e(impactTypes[source.type])}</small><h2>${e(source.title)}</h2>
  <div class="detail-tools"><button class="btn" data-open-source>Открыть</button><button class="btn" data-impact-start="">Сменить</button></div>
  <details class="impact-settings" ${matchMedia('(max-width:820px)').matches?'':'open'}><summary>Изменение и параметры анализа</summary>
  <form id="impact-form">
   ${blocks.length?select('block','Область',[['','Весь документ'],...blocks.map((b,i)=>[b.id,(i+1)+'. '+(b.text.slice(0,72)||'Разделитель')])],''):''}
   <label>Что планируете изменить?<textarea name="change" rows="3" maxlength="4000" placeholder="Например, изменить стоимость улучшения"></textarea></label>
   ${select('depth','Глубина обхода',[['1','Только прямые связи'],['2','2 шага'],['3','3 шага'],['4','4 шага'],['5','5 шагов']],'3')}
   <label>Выводы и причины исключений<textarea name="notes" rows="2" maxlength="4000"></textarea></label>
  </form></details>
  <details class="impact-help"><summary>Как считается влияние</summary><p>Если А зависит от Б, изменение Б затронет А. Поток данных идёт от отправителя к получателю. Переменная влияет на материалы с текущим значением. Закреплённые редакции пропускаются. Встраивание, использование термина и решение по вопросу тоже задают направление. Ссылки без указанного смысла показаны отдельно. Общие теги не учитываются.</p>
  <p>Проверяются доступные активные объекты этого проекта. Для блока учитываются ссылки на него и на документ целиком. Показывается кратчайший известный путь. Текст изменения служит пояснением для команды.</p></details>
 </div><div class="impact-main">
 <div class="impact-stats"></div>
 <div class="impact-bar"><select id="impact-type" aria-label="Тип результата"></select>
 <button class="btn" data-impact-download>Скачать .md</button>
 <button class="btn primary" data-impact-preview>Создать задачи</button></div>
 <div class="impact-results"></div></div></div>`;
 root.querySelector('[data-open-source]').onclick=()=>impactOpen(source);
 const form=$('#impact-form'),type=$('#impact-type'),preview=root.querySelector('[data-impact-preview]');
 const omitted=new Set(),extra=new Set();
 const block=()=>form.elements.block?.value||'';
 const depth=()=>Number(form.elements.depth.value);
 let trace;
 function selected(){
  return [...trace.paths,...trace.related].filter(([id])=>trace.paths.has(id)?!omitted.has(id):extra.has(id))
   .filter(([id])=>!type.value||index.records.get(id).type===type.value);
 }
 function counts(){
  const n=selected().length;
  preview.textContent='Создать задачи · '+n;preview.disabled=!n;
 }
 function results(){
  function group(title,paths,reference=false){
   const rows=paths.filter(([id])=>!type.value||index.records.get(id).type===type.value);
   if(!rows.length)return '';
   return `<h3>${title} · ${rows.length}</h3>`+rows.map(([id,path])=>{
    const r=index.records.get(id),checked=reference?extra.has(id):!omitted.has(id);
    return `<article class="impact-row">
     <label class="check"><input type="checkbox" data-target="${e(id)}" ${checked?'checked':''}><span><small>${e(impactTypes[r.type])} · ${e(path.at(-1).reason)}</small><b>${e(r.title)}</b></span></label>
     <button class="btn" data-impact-open="${e(id)}">Открыть</button>
     <details><summary>Показать путь · ${path.length}</summary><ol><li>${e(label(source))}</li>${path.map(x=>`<li><small>${e(x.reason)}</small> → ${e(label(index.records.get(x.to)))}</li>`).join('')}</ol></details></article>`;
   }).join('');
  }
  const paths=[...trace.paths],direct=paths.filter(([,p])=>p.length===1),indirect=paths.filter(([,p])=>p.length>1);
  root.querySelector('.impact-stats').innerHTML=[[direct.length,'Прямые'],[indirect.length,'Косвенные'],[trace.related.size,'Для проверки']].map(([n,t])=>`<div><b>${n}</b><small>${t}</small></div>`).join('');
  root.querySelector('.impact-results').innerHTML=
   (!paths.length?'<p class="home-panel">Зависимости не найдены. Проверьте полноту связей перед изменением.</p>':'')+
   group('Прямые зависимости',direct)+group('Косвенные зависимости',indirect)+group('Обычные ссылки · проверьте вручную',[...trace.related],true);
  counts();
 }
 function rebuild(){
  trace=impactTrace(index,key,depth(),block());
  const types=new Set([...trace.paths.keys(),...trace.related.keys()].map(id=>index.records.get(id).type));
  type.innerHTML=option('','Все типы','')+[...types].map(t=>option(t,impactTypes[t],'')).join('');
  results();
 }
 form.onsubmit=ev=>ev.preventDefault();
 const choices=set=>({
  read:()=>[...set],
  write:ids=>{set.clear();for(const id of ids)if(index.records.has(id))set.add(id);}
 });
 bindDraft(form,['impact',key],null,null,{omitted:choices(omitted),extra:choices(extra)});
 form.onDraftReset=rebuild;
 form.onchange=ev=>{if(ev.target.tagName==='SELECT')rebuild();};
 type.onchange=results;
 root.querySelector('.impact-results').onchange=ev=>{
  const id=ev.target.dataset.target;if(!id)return;
  const direct=trace.paths.has(id),set=direct?omitted:extra;
  if(ev.target.checked!==direct)set.add(id);else set.delete(id);
  form.dispatchEvent(new Event('input'));
  counts();
 };
 root.querySelector('.impact-results').onclick=ev=>{
  const b=ev.target.closest('[data-impact-open]');
  if(b)impactOpen(index.records.get(b.dataset.impactOpen));
 };
 function description(){
  const target=blocks.find(b=>b.id===block());
  return [label(source),target?'Блок: '+target.text.slice(0,150):'',form.elements.change.value.trim()].filter(Boolean).join('\n');
 }
 const pathText=path=>path.map(edge=>edge.reason+' → '+label(index.records.get(edge.to))).join('\n');
 root.querySelector('[data-impact-download]').onclick=()=>{
  if(!accessExport(pid))return;
  const chosen=new Set(selected().map(([id])=>id));
  const lines=['# Последствия · '+project.title,new Date().toISOString(),'Редакция локальной копии: '+workspaceRevision,'## Источник',description(),'Глубина обхода: '+depth(),'## Результаты'];
  for(const [id,path] of [...trace.paths,...trace.related]){
   lines.push('### '+(chosen.has(id)?'К проверке':'Вне выборки')+' · '+label(index.records.get(id)),trace.related.has(id)?'Обычная ссылка':'Зависимость',pathText(path));
  }
  if(!trace.paths.size)lines.push('Известных зависимостей нет. Это не гарантирует отсутствия последствий.');
  lines.push('## Выводы',form.elements.notes.value);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\n\n')],{type:'text/markdown;charset=utf-8'}));
  a.download='impact-'+nearDay(0)+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 preview.onclick=()=>{
  if(!boards.length)return notify('Подключите канбан в папке проекта с открытым столбцом.');
  const chosen=selected(),why=description();
  const tasks=chosen.map(([id,path])=>{
   const r=index.records.get(id);
   return {title:('Проверить: '+r.title).slice(0,200),body:(why+'\n\n'+pathText(path)).slice(0,10000),
    links:[source,r].filter(x=>Object.hasOwn(collections,x.type)).map(x=>x.item.id)};
  });
  modal('impact-preview','Проверка задач · '+tasks.length,`
   ${select('board','Папка и столбец',boards.map(f=>[f.id,folderPathLabel(db,f.id)+' / '+boardStages(f).find(s=>!stageCompleted(s)).name]),boards[0].id)}
   <div class="qa-filters">${select('owner','Исполнитель',[['','Не назначен'],...db.people.filter(p=>activeProfile(p.id)).map(p=>[p.id,p.name])],'')}${input('due','Срок','','date')}</div>
   <p class="muted">Для каждого отмеченного результата будет создана отдельная задача. Описания станут видны участникам с доступом к канбану.</p>
   <div class="impact-preview">${tasks.map(t=>`<details><summary>${e(t.title)}</summary><p>${e(t.body)}</p></details>`).join('')}</div>
   <div class="form-actions">${btn('dismiss','','Отмена')}<button class="btn primary" data-create-impact>Создать · ${tasks.length}</button></div>`);
  const submit=dlg.querySelector('[data-create-impact]');
  submit.onclick=async()=>{
   const dest=dlg.querySelector('[name=board]').value,stage=boardStages(boards.find(f=>f.id===dest)).find(s=>!stageCompleted(s)).id;
   const owner=dlg.querySelector('[name=owner]').value,due=dlg.querySelector('[name=due]').value;
   submit.disabled=true;
   const ok=await alter(d=>{
    const f=d.folders.find(x=>x.id===dest&&x.project===pid);
    if(!f||!activeModules(f).includes('kanban')||!boardStages(f).some(s=>s.id===stage&&!stageCompleted(s)))throw Error('Канбан изменился. Обновите страницу.');
    const now=impactIndex(d,pid),fresh=impactTrace(now,key,depth(),block());
    const changed=id=>!now.records.has(id)||label(now.records.get(id))!==label(index.records.get(id));
    if(!fresh||changed(key)||chosen.some(([id,path])=>path.some(x=>changed(x.to))||JSON.stringify(path)!==JSON.stringify(fresh.paths.get(id)||fresh.related.get(id))))throw Error('Связи изменились. Повторите анализ.');
    let no=nextNumber(d);
    for(const t of tasks)d.tasks.push({...t,id:uid(),folder:dest,stage,no:no++,owner,due,tag:'',cover:'',comments:[],checks:[]});
   });
   if(ok&&submit.isConnected&&dlg.open){closeDialog();route('kanban',dest);}
   else submit.disabled=false;
  };
 };
 rebuild();
}
