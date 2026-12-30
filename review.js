'use strict';
let reviewJournal;
function reviewSidebar(){
 const count=reviewFilter(reviewRows(db,reviewJournal,currentUser,project.id),{mode:'unread'}).length;
 return `<button class="nav-item" data-review="list">${icon('list',16)}<span>Что изменилось</span>${count?`<small>${count}</small>`:''}</button>`;
}
function reviewWatchButton(key){
 const prefs=reviewProfile(reviewJournal,currentUser),watched=prefs.watch.includes(key);
 return `<span class="review-buttons"><button type="button" class="btn" data-review="watch" data-key="${e(key)}" aria-pressed="${watched}">${watched?'Отписаться':'Подписаться'}</button>
 <button class="btn" type="button" data-review="area" data-key="${e(key)}">${prefs.areas?.some(r=>r.key===key)?'✓ ':''}Подписка по связям</button></span>${impactButton(key)}`;
}
function reviewAreaDialog(button){
 const actor=currentUser,key=button.dataset.key,pid=project.id,scope=db.settings?.navigationScopeId||'local';
 const objects=reviewObjects(db),graph=reviewGraph(objects,pid);
 if(!graph.has(key)){notify('Объект недоступен');return;}
 const previous=reviewProfile(reviewJournal,actor).areas?.find(x=>x.key===key);
 const panel=document.createElement('dialog');
 panel.innerHTML=`<div class="dialog-top"><h2>Подписка по связям</h2><button class="btn" type="button" data-close>Закрыть</button></div>
 <div class="dialog-body"><b>${e(labelOf(objects.get(key).item))}</b>
 <p>Подписка охватывает связанные объекты этого проекта и обновляется при изменении ссылок. Сам источник отслеживается отдельно.</p>
 <div class="qa-filters">${select('direction','Направление',[['both','В обе стороны'],['out','Исходящие'],['in','Входящие']],previous?.direction||'both')}
 ${select('depth','Глубина',[['1','1 уровень'],['2','2 уровня'],['3','3 уровня']],String(previous?.depth||1))}</div>
 <div class="qa-links" data-preview></div><p role="status"></p><div class="detail-tools"><button class="btn primary" data-save>Сохранить</button>
 ${previous?'<button class="btn" data-remove>Отключить</button>':''}</div></div>`;
 document.body.append(panel);
 panel.onclose=()=>panel.remove();
 panel.querySelector('[data-close]').onclick=()=>panel.close();
 let rule,preview;
 function paint(){
  rule={key,depth:Number(panel.querySelector('[name=depth]').value),direction:panel.querySelector('[name=direction]').value};
  preview=reviewArea(graph,rule);
  panel.querySelector('[data-preview]').innerHTML=preview.map(id=>{
   const r=objects.get(id);return `<p>${reviewTypes[r.type]} · ${e(labelOf(r.item))}</p>`;
  }).join('');
  panel.querySelector('[role=status]').textContent='Объектов в подписке — '+preview.length;
 }
 panel.oninput=paint;paint();panel.showModal();
 for(const b of panel.querySelectorAll('[data-save],[data-remove]'))b.onclick=async()=>{
  const remove=b.hasAttribute('data-remove'),chosen=rule,shown=preview;
  for(const control of panel.querySelectorAll('button,select'))control.disabled=true;
  const ok=await alter((d,info)=>{
   const journal=info.review??={events:[],profiles:[]},prefs=reviewProfile(journal,actor);
   const latest=reviewGraph(reviewObjects(d),pid);
   if(scope!==(d.settings?.navigationScopeId||'local')||!latest.has(key)||JSON.stringify(previous)!==JSON.stringify(prefs.areas?.find(x=>x.key===key))||
    !remove&&JSON.stringify(reviewArea(latest,chosen))!==JSON.stringify(shown))throw Error('Связи или подписка изменились. Откройте настройки заново.');
   if(!journal.profiles.includes(prefs))journal.profiles.push(prefs);
   prefs.areas=(prefs.areas||[]).filter(x=>x.key!==key);
   if(!remove)prefs.areas.push(chosen);
  },false,true);
  if(!panel.open)return;
  if(!ok){
   panel.querySelector('[role=status]').textContent='Не удалось сохранить. Закройте окно и проверьте сообщение.';
   panel.querySelector('[data-close]').disabled=false;return;
  }
  panel.close();
  if(view==='review'&&!dlg.open)reviewPaint();else if(button.isConnected)button.closest('.review-buttons').outerHTML=reviewWatchButton(key);
 };
}
function reviewList(){
 mountTool(`<div class="qa-filters" id="review-filters">
 ${select('mode','Показать',[['unread','Непрочитанные'],['all','Все изменения'],['later','Отложенные'],['muted','Отключённые источники']],'unread')}
 ${select('focus','Подборка',[['','Весь проект'],['work','Касается моей работы'],['needs','Нужен мой ответ'],['requirements','Изменились требования'],['versions','Новые версии связанных материалов'],['important','Важные'],['watch','Подписки']],'')}
 ${select('kind','Объект',[['','Все типы'],...Object.entries(reviewTypes)],'')}
 ${select('change','Событие',[['','Все события'],...['Создание','Проект',...Object.keys(reviewFields)].map(k=>[k,k])],'')}
 ${input('since','Начиная с','','date')}</div>
 <div id="review-results"></div><small class="muted">Последние ${reviewLimit} событий пространства с момента установки обновления. Важные — подписки, упоминания и запросы ответа.</small>`);
 if(new URLSearchParams(location.hash.split('?')[1]).has('week')){
  $('#review-filters [name=mode]').value='all';
  $('#review-filters [name=since]').value=nearDay(-6);
 }
 $('#review-filters').oninput=ev=>{
  if(ev.target.name==='since'&&ev.target.value)$('#review-filters [name=mode]').value='all';
  reviewPaint();
 };
 reviewPaint();
}
function reviewPaint(){
 const root=$('#review-results');if(!root)return;
 const filters=Object.fromEntries(Array.from(document.querySelectorAll('#review-filters [name]'),x=>[x.name,x.value]));
 if(filters.since)filters.since=new Date(filters.since+'T00:00:00').getTime();
 const rows=reviewFilter(reviewRows(db,reviewJournal,currentUser,project.id),filters);
 const groups=new Map();
 for(const row of rows){
  if(!groups.has(row.key))groups.set(row.key,[]);
  groups.get(row.key).push(row);
 }
 const unread=rows.filter(r=>!r.read).map(r=>r.event.id);
 const action=(field,label,ids,on=true)=>`<button class="btn" data-review="${field}" data-ids="${e(ids.join(','))}" data-on="${Number(on)}">${label}</button>`;
 function eventLine(r){
  const ev=r.event;
  return `<div class="review-line"><small>${e(person(ev.actor).name)} · ${e(new Date(ev.at).toLocaleString('ru-RU'))}</small>
  <div class="detail-tools">${action('open',(r.read?'':'● ')+e(ev.changes.join(' · ')),[ev.id])}
  ${action('read',r.read?'Не прочитано':'Прочитано',[ev.id],!r.read)}
  ${action('later',r.later?'Вернуть':'Отложить',[ev.id],!r.later)}</div></div>`;
 }
 root.innerHTML=`<div class="detail-tools"><b>Событий — ${rows.length}</b>${unread.length?action('read','Прочитать показанные',unread):''}</div>`+
 ([...groups.values()].map(([r,...rest])=>`<section class="detail-section review-group">
 <small>${reviewTypes[r.type]} · ${e(r.reasons.join(' · '))}</small>
 <h3>${e(labelOf(r.item))}</h3>
 ${eventLine(r)}
 ${rest.length?`<details><summary>Ещё ${rest.length} изменений</summary>${rest.map(eventLine).join('')}</details>`:''}
 <div class="detail-tools">${reviewWatchButton(r.key)}${action('mute',r.muted?'Включить источник':'Отключить источник',[r.key],!r.muted)}</div>
 </section>`).join('')||'<p class="muted">Нет изменений по выбранным условиям.</p>');
}
function reviewOpen(id){
 const r=reviewRows(db,reviewJournal,currentUser,project.id).find(x=>x.event.id===id);
 if(!r){notify('Запись недоступна');return;}
 const {type,item,event,pid}=r;
 if(type==='risk'||type==='assumption'){assessmentGo(pid,item.id);return;}
 if(type==='decision'){decisionGo(pid,item.id);return;}
 if(type==='term'){termGo(pid,item.id);return;}
 if(type==='question'){location.hash=questionHash(pid,item.id,event.answer);return;}
 if(event.version&&(type==='document'?documentVersion(item,event.version):fileVersion(item,event.version))){
  route(typeView[type],item.folder,item.id,false,'','',event.version);return;
 }
 openObject(item.id);
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-review]');if(!b||b.disabled)return;
 const action=b.dataset.review;
 if(action==='list'){openProjectTool('review');return;}
 if(action==='area'){reviewAreaDialog(b);return;}
 const watch=action==='watch',ids=watch?[b.dataset.key]:b.dataset.ids.split(',');
 const actor=currentUser,pid=project.id,scope=db.settings?.navigationScopeId||'local';
 const on=watch?b.getAttribute('aria-pressed')!=='true':b.dataset.on==='1';
 b.disabled=true;
 const ok=await alter((d,info)=>{
  if((d.settings?.navigationScopeId||'local')!==scope||!d.people.some(p=>p.id===actor))throw Error('Пространство или профиль изменились.');
  const journal=info.review??={events:[],profiles:[]};
  const items=reviewObjects(d),events=new Map(journal.events.map(x=>[x.id,x.key]));
  if(ids.some(id=>items.get(watch||action==='mute'?id:events.get(id))?.pid!==pid))throw Error('Список изменился. Откройте обзор заново.');
  reviewUpdate(journal,actor,action==='open'?'read':action,ids,on);
 },false,true);
 b.disabled=false;
 if(!ok||!b.isConnected||currentUser!==actor||project.id!==pid)return;
 refreshToolCounters();
 if(action==='open'){reviewOpen(ids[0]);return;}
 if(view==='review'&&!dlg.open)reviewPaint();else if(watch)b.closest('.review-buttons').outerHTML=reviewWatchButton(ids[0]);
});

