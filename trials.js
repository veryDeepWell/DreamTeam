'use strict';
function projectDiagnostics(p){
 const risks=(p.assessments||[]).filter(r=>r.kind==='risk'),active=risks.filter(assessmentActive);
 const ids=new Set(db.folders.filter(f=>f.project===p.id).map(f=>f.id));
 const docs=db.documents.filter(d=>ids.has(d.folder)&&isActive(d)),issues=[];
 const names=new Map(),objects=new Map();
 for(const key of Object.values(collections))for(const item of db[key])objects.set(item.id,item);
 for(const doc of docs){
  const name=doc.title.trim().toLowerCase();
  if(!names.has(name))names.set(name,[]);
  names.get(name).push(doc);
  if(!doc.blocks.some(b=>b.text?.trim()))issues.push([doc,'Нет текста']);
  if(doc.links.some(id=>!objects.has(id)||objects.get(id).deletedAt))issues.push([doc,'Недоступная связь']);
  if(doc.blocks.some(b=>b.kind!=='code'&&Array.from(b.text.matchAll(/`[^`]*`|!?\[\[([^\]\n]+)\]\]/g)).some(m=>{
   if(!m[1])return false;
   const ref=resolveWiki(db,m[1].split('|')[0],doc.folder);
   return !ref||ref.deleted||ref.missingAnchor;
  })))issues.push([doc,'Ссылка не найдена или неоднозначна']);
 }
 for(const group of names.values())if(group.length>1)for(const d of group)issues.push([d,'Совпадает название']);
 return `<div class="home-columns project-checks"><section class="home-panel"><details ${issues.length?'open':''}><summary>Диагностика документации · ${issues.length}</summary>
 <small>Проверено документов — ${docs.length}. Совпадения названий требуют ручной проверки.</small>
 <div class="qa-links">${issues.map(([doc,reason])=>`<button class="related" data-act="open" ${did(doc.id)}>${e(doc.title)} · ${reason}</button>`).join('')}</div></details></section>
 <section class="home-panel"><details ${active.length?'open':''}><summary>Риски · ${active.length} открытых</summary>
 <small>Чтобы отметить риск, откройте карточку объекта.</small>
 <div class="qa-links">${[...active,...risks.filter(r=>!assessmentActive(r))].map(r=>assessmentRow(p,r)).join('')}</div>
 ${assessmentButton('scales','Настроить шкалы')}</details></section></div>`;
}
function parseTrialValues(raw){
 const parts=raw.trim().split(/[\s;]+/);
 if(parts.length>10000||!parts.every(s=>/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(s)))throw Error('Введите от 1 до 10 000 чисел через пробел или точку с запятой.');
 return parts.map(s=>Number(s.replace(',','.')));
}
function trialReport(t){
 const {a,b,delta,percent,passA,passB}=testAnalysis(t);
 const num=x=>x.toLocaleString('ru-RU',{maximumSignificantDigits:6});
 const row=(name,s,pass)=>`<tr><th>${e(name)}</th><td>${s.n}</td><td>${num(s.mean)}</td><td>${num(s.median)}</td><td>${num(s.p95)}</td><td>${num(s.min)} … ${num(s.max)}</td><td>${pass===null?'—':pass?'Да':'Нет'}</td></tr>`;
 return `<article class="trial"><b>${e(t.metric)} · ${e(t.unit)}</b><p>${testModes[t.mode]} · ${e(t.environment)} · ${e(person(t.actor).name)} · ${questionDate(t)}</p>
 ${t.limit!==null?`Цель для среднего ${t.direction==='min'?'≥':'≤'} ${num(t.limit)} ${e(t.unit)}`:''}
 <div class="trial-table"><table><thead><tr><th>Вариант</th><th>N</th><th>Среднее</th><th>Медиана</th><th>P95</th><th>Мин … макс</th><th>Цель</th></tr></thead><tbody>${row((b?'A · ':'')+t.build,a,passA)}${b?row('B · '+t.variant,b,passB):''}</tbody></table></div>
 ${b?`<p>Разница средних B − A · ${num(delta)} ${e(t.unit)}${percent===null?' · базовое среднее равно нулю':` (${num(percent)} %)`}</p><small>Сравнение описательное. Статистическая значимость не проверялась.</small>`:''}
 <p>${e(t.comment)}</p><details><summary>Условия и исходные значения</summary><p>${e(t.title)} · ${e(t.method)}</p><p>${t.a.join('; ')}</p>${b?`<p>B · ${t.b.join('; ')}</p>`:''}</details></article>`;
}
function trialEditor(r){
 const actor=currentUser,target=makeFolderTargetPlan(db,project.id),ab=r.mode==='ab',last=r.trials?.at(-1);
 const values=(key,label)=>`<label>${label}<textarea name="${key}" rows="3" required placeholder="12,4; 13,1; 14"></textarea></label>`;
 modal('trial-editor','Записать прогон',`<form id="trial-form">
 <b>${e(r.title)} · ${testModes[r.mode||'hypothesis']}</b>
 ${input('build',ab?'A · контрольная сборка или вариант':'Сборка или вариант','','text',true)}
 ${ab?input('variant','B · тестовая сборка или вариант','','text',true):''}
 ${input('environment','Окружение и нагрузка',last?.environment,'text',true)}
 <div class="qa-filters">${input('metric','Метрика',last?.metric,'text',true)}${input('unit','Единица',last?.unit,'text',true)}</div>
 <div class="qa-filters">${select('direction','Цель для среднего',[['min','Не меньше'],['max','Не больше']],last?.direction||'min')}
 <label>Порог, если нужен<input type="number" step="any" name="limit" value="${last?.limit??''}"></label></div>
 <small>Вставьте значения одной метрики через пробел, перенос строки или «;». Запятая и точка разделяют дробную часть.</small>
 ${values('a',ab?'Замеры A':'Замеры')}${ab?values('b','Замеры B'):''}
 <label>Вывод и источник данных<textarea name="comment" maxlength="8000"></textarea></label>
 <div class="detail-tools">${assessmentButton('open','К тесту',r.id)}<button class="btn primary">Сохранить прогон</button></div></form>`,true);
 const form=$('#trial-form');
 bindDraft(form,['trial',r.id]);
 form.onsubmit=async ev=>{
  ev.preventDefault();if(form.dataset.busy)return;
  const data=Object.fromEntries(new FormData(form));
  for(const k in data)data[k]=data[k].trim();
  data.variant??='';data.limit=data.limit===''?null:Number(data.limit);
  try{data.a=parseTrialValues(data.a);data.b=ab?parseTrialValues(data.b):[];}catch(error){notify(error.message);return;}
  form.dataset.busy='1';
  const ok=await alter(d=>appendTrial(d,target,actor,r.id,r.history.length,data));
  delete form.dataset.busy;
  if(ok&&form.isConnected&&dlg.open){render();openAssessmentRoute();}
 };
}

