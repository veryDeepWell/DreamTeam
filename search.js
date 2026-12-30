'use strict';

// Build one index per opening. Only render the visible page, including for large projects.
function searchIndex(source){
 const rows=[],folders=new Map(db.folders.map(f=>[f.id,f]));
 const projects=new Map(db.projects.map(p=>[p.id,p]));
 const excluded=new Set(source?[source,...objectLinks(db,lookup(db,source).item)]:[]);
 function add(type,p,title,detail,iconName,run,options={}){
  const words=[title,detail].join(' ').toLocaleLowerCase('ru');
  rows.push({type,p,title,lower:title.toLocaleLowerCase('ru'),detail,iconName,words,run,...options});
 }
 if(!source){
  const quick=(title,ico,run,p=null)=>add('action',p,title,'',ico,run);
  quick('Мои черновики','edit',openDraftCenter);
  quick('Избранное','star',()=>navigationShowList('favorites'));
  quick('Недавние переходы','recent',()=>navigationShowList('recent'));
  quick('Последствия','graph',()=>goPage(impactUrl(project.id)),project);
  quick('Задать вопрос','chat',()=>questionNew(),project);
  if(folder){
   const enabled=activeModules(folder);
   if(enabled.includes('kanban'))quick('Создать задачу','board',()=>editor('task'),project);
   if(enabled.includes('canvas'))quick('Добавить заметку','canvas',()=>editor('note'),project);
   if(enabled.includes('calendar'))quick('Создать событие','calendar',()=>calendarEventEditor(),project);
   if(enabled.includes('documents'))quick('Создать документ','file',()=>documentEditor(),project);
  }
  for(const p of db.projects){
   add('section',p,p.title,'','box',()=>routeProject(p.id));
   for(const [key,name] of Object.entries(projectToolLabels)){
    add('section',p,name,p.title,projectToolIcons[key],()=>goPage('#/'+p.id+'/@/'+key));
   }
   for(const q of p.questions||[]){
    if(q.deletedAt)continue;
    add('question',p,q.title,[q.body,...q.answers.map(a=>a.text)].join(' '),'chat',
     term=>goPage(questionHash(p.id,q.id,term&&q.answers.find(a=>a.text.toLocaleLowerCase('ru').includes(term))?.id||'',true)),
     {id:q.id,archived:q.archivedAt,subtitle:questionStatus(q)});
   }
   for(const d of p.decisions||[])add('decision',p,d.title,[d.body,d.reason,d.options,d.revisit,d.context].join(' '),'check',()=>decisionGo(p.id,d.id),{id:d.id});
   for(const v of p.variables||[])if(!v.removed)add('variable',p,'$'+v.key,[v.description,...v.history.map(h=>h.key)].join(' '),'hash',()=>variableGo(p.id,v.id),{id:v.id});
   for(const t of p.glossary||[])add('term',p,t.title,[t.domain,t.definition,t.body,...t.aliases,...t.tags].join(' '),'file',()=>termGo(p.id,t.id),{id:t.id});
   for(const r of p.assessments||[])add('assessment',p,r.title,[r.body,r.method,r.condition,r.evidence,r.result,r.source,...(r.trials||[]).flatMap(t=>[t.metric,t.build,t.variant,t.environment])].join(' '),'review',()=>assessmentGo(p.id,r.id),{id:r.id});
  }
  for(const f of folders.values()){
   const p=projects.get(f.project),path=folderPathLabel(db,f.id);
   for(const v of visibleModules(f))add('section',p,moduleNames[v],path+' '+p.title,viewIcons[v],()=>route(v,f.id),{subtitle:path});
   for(const n of f.graph?.nodes||[]){
    if(n.deletedAt)continue;
    add('node',p,n.title,objectText(n),'graph',()=>{
     history.pushState(null,'','#/'+p.id+'/'+f.id+'/graph');paintRoute();graphDetail(n.id);
    },{id:n.id,archived:n.archivedAt,subtitle:path});
   }
   for(const r of f.reports||[]){
    if(!r.deletedAt)add('report',p,r.title||r.schema.title,rpText(r,true),'list',()=>goPage(rpUrl(f,r.id)),{id:r.id,archived:r.archivedAt,subtitle:path});
   }
  }
 }
 for(const [type,key] of Object.entries(collections))for(const t of db[key]){
  if(t.deletedAt||excluded.has(t.id))continue;
  const f=folders.get(t.folder);if(!f)continue;
  const code=type==='task'?taskCode(t):'';
  const text=[objectText(t),...Object.entries(t).filter(([id])=>propertyKey(id)).map(([,v])=>v),code].join(' ');
  add(type,projects.get(f.project),labelOf(t),text,viewIcons[typeView[type]],term=>{
   const anchor=type==='document'&&term?t.blocks.find(b=>b.text.toLocaleLowerCase('ru').includes(term))?.id:'';
   openObject(t.id,anchor);
  },{id:t.id,archived:t.archivedAt,subtitle:[f.title,code].filter(Boolean).join(' · ')});
 }
 return rows;
}
function searchModal(source=''){
 const index=searchIndex(source);
 const types=source?typeLabel:{action:'Действия',section:'Разделы',question:'Вопросы',...typeLabel,node:'Вершины графа',decision:'Решения',term:'Термины',variable:'Переменные',assessment:'Тесты и риски',report:'Отчёты'};
 modal(source?'link':'search',source?'Связать с объектом':'Быстрый поиск',`<section class="search-panel">
 <label class="search-input">${icon('search',18)}<input id="query" aria-label="Поисковый запрос" placeholder="${source?'Название, текст или DT-номер':'Текст, DT-номер, раздел или действие'}" autocomplete="off"></label>
 <div class="search-scopes">
 <select aria-label="Проект" id="search-project">${option('','Все проекты','')}${db.projects.map(p=>option(p.id,p.title,'')).join('')}</select>
 <select aria-label="Тип результата" id="search-kind">${option('','Все типы','')}${Object.entries(types).map(([v,n])=>option(v,n,'')).join('')}</select></div>
 <div class="search-summary"><label class="check"><input type="checkbox" id="search-archive">Включая архив</label><small role="status"></small></div>
 <div id="results"></div></section>`,true);
 const panel=$('.search-panel'),input=$('#query'),root=$('#results');
 let hits=[],limit=50,selected=-1,term='';
 function refresh(){
  term=input.value.trim().toLocaleLowerCase('ru');
  const pid=$('#search-project').value,kind=$('#search-kind').value,archive=$('#search-archive').checked;
  hits=index.filter(r=>(!pid||r.p?.id===pid)&&(!kind||r.type===kind)&&(!r.archived||archive)&&r.words.includes(term));
  function rank(r){
   const title=r.lower;
   return (term?(title===term?0:title.startsWith(term)?2:title.includes(term)?4:6):(r.type==='action'?0:2))+(r.p&&r.p!==project?1:0);
  }
  hits.sort((a,b)=>rank(a)-rank(b));
  limit=50;selected=-1;paint();root.scrollTop=0;
 }
 function paint(){
  panel.querySelector('[role=status]').textContent='Найдено · '+hits.length;
  root.innerHTML=hits.slice(0,limit).map((r,i)=>{
   const meta=[r.p?.title,types[r.type],r.subtitle,r.archived?'Архив':''].filter(Boolean).join(' · ');
   let excerpt='';
   if(term&&!r.lower.includes(term)&&r.type!=='section'){
    const at=r.detail.toLocaleLowerCase('ru').indexOf(term);
    if(at>=0){
     const left=Math.max(0,at-45),end=at+term.length;
     excerpt=`<small class="search-excerpt">${left?'…':''}${e(r.detail.slice(left,at))}<mark>${e(r.detail.slice(at,end))}</mark>${e(r.detail.slice(end,end+72))}${r.detail.length>end+72?'…':''}</small>`;
    }
   }
   const attrs=source?`data-act="linkto" data-source="${e(source)}"`:'';
   return `<button type="button" class="result" data-hit="${i}" ${attrs} ${r.id?did(r.id):''}>${icon(r.iconName,17)}<span><b>${e(r.title)}</b><small>${e(meta)}</small>${excerpt}</span>${icon('chevron',14)}</button>`;
  }).join('')||'<p class="muted">Ничего не найдено. Проверьте текст или фильтры.</p>';
  if(limit<hits.length)root.insertAdjacentHTML('beforeend',`<button class="btn search-more">Показать ещё · ${hits.length-limit}</button>`);
 }
 function focus(index){
  if(!hits.length)return;
  selected=Math.max(0,Math.min(index,hits.length-1));
  if(selected>=limit){limit+=50;paint();}
  root.querySelector('.highlighted')?.classList.remove('highlighted');
  const row=root.children[selected];row.classList.add('highlighted');row.scrollIntoView({block:'nearest'});
 }
 root.onclick=ev=>{
  if(ev.target.closest('.search-more')){focus(limit);return;}
  const button=ev.target.closest('[data-hit]');
  if(button&&!source)hits[Number(button.dataset.hit)].run(term);
 };
 input.onkeydown=ev=>{
  if(ev.isComposing)return;
  if(['ArrowDown','ArrowUp'].includes(ev.key)){ev.preventDefault();focus(selected+(ev.key==='ArrowDown'?1:-1));}
  if(ev.key==='Enter'&&hits.length){ev.preventDefault();root.children[Math.max(0,selected)].click();}
 };
 input.oninput=refresh;
 for(const control of panel.querySelectorAll('select,input[type=checkbox]'))control.onchange=refresh;
 refresh();input.focus();
}
