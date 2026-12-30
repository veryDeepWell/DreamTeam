'use strict';
// Abort the IndexedDB transaction before asking for confirmation or contacting the gateway.
function stageProposal(before,next,restricted){
 const pid=restricted[0];
 if(restricted.length!==1||!DTAccess.equal(before.people,next.people))throw Error('Отправляйте изменения одного проекта за раз.');
 for(const p of before.projects)if(p.id!==pid&&DTAccess.delta(before,next,p.id).length)throw Error('Отправляйте изменения одного проекта за раз.');
 const patch=DTAccess.delta(before,next,pid).filter(c=>{
  if(c.key!=='folders')return true;
  const {canvasViewport,...rest}=c.before;
  const {canvasViewport:unused,...other}=c.after;
  return !DTAccess.equal(rest,other);
 });
 throw Object.assign(Error('Требуется проверка'),{proposal:{link:syncLink,project:pid,patch}});
}
const proposalKinds={qaCatalog:'Каталог тестов',testRuns:'Прогон тестов',projects:'Проект',folders:'Папка',tasks:'Задача',documents:'Документ',notes:'Доска',events:'Календарь',messages:'Чат',files:'Файл',...projectToolLabels};
function proposalLabel(c){
 return proposalKinds[c.key]+' · '+(c.order?'Порядок':(c.before?.title||c.after?.title||c.id));
}
async function sendProposal({link,project,patch},savedDraft){
 if(!patch.length)return false;
 const subject=prompt('Отправить на проверку? До принятия проект останется без изменений.\n\n'+patch.slice(0,5).map(proposalLabel).join('\n')+(patch.length>5?'\nЕщё '+(patch.length-5):'')+'\n\nНазвание для автора и ответственных (до 140 символов)',proposalKinds[patch[0].key]+' · изменений: '+patch.length);
 if(subject===null)return false;
 try{
  if(new TextEncoder().encode(JSON.stringify(patch)).length>524288)throw Error('Предложение превышает 512 КиБ. Разделите изменения.');
  await accessCall(link,'proposal-submit',{project,patch,subject});
  savedDraft?.();
  if(link===syncLink){
   if(dlg.open)dismiss();
   render();
   notify('Отправлено на проверку. Статус доступен в разделе «Предложения».');
  }
 }catch(err){notify('Не удалось отправить предложение. '+err.message);}
 return false;
}
function proposalList(){
 const link=syncLink,pid=project.id;
 if(!link)return mountTool('<p>Предложения доступны в облачном проекте с включёнными ролями.</p>');
 mountTool(`<div class="proposal-bar"><select aria-label="Статус предложения" data-proposal-status><option value="pending">На проверке</option><option value="accepted">Приняты</option><option value="rejected">Отклонены</option><option value="withdrawn">Отозваны</option></select><button class="btn" data-refresh-queue>Обновить</button></div><div class="proposal-list"></div>`);
 const box=$('.proposal-list'),filter=$('[data-proposal-status]');
 const call=(op,args={})=>accessCall(link,'proposal-'+op,{project:pid,...args});
 const name=id=>db.people.find(x=>x.id===id)?.name||'Бывший участник';
 const date=t=>new Date(t).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
 let generation=0;
 async function load(){
  const stamp=++generation,status=filter.value;
  box.textContent='Загружаем предложения…';
  try{
   const {rows,review}=await call('list',{status});
   if(stamp!==generation||!box.isConnected)return;
   box.innerHTML='<p class="muted">'+(review?'Предложения команды и Codex':'Ваши предложения')+' · '+rows.length+'</p>';
   if(!rows.length)box.append('Здесь пока нет предложений.');
   const selected=new Set();
   let bundle,control,panel;
   const eligible=row=>review&&(!row.mine||row.source==='codex');
   if(review&&status==='pending'&&rows.filter(eligible).length>1){
    bundle=document.createElement('div');
    bundle.className='pr-bulk';
    bundle.innerHTML='<div class="proposal-bar"><button class="btn" data-all-proposals>Выбрать все</button><button class="btn primary" data-compare disabled>Сравнить выбранные</button></div><div hidden class="codex-diff"></div>';
    box.append(bundle);
    control=bundle.querySelector('[data-compare]');panel=bundle.lastElementChild;
    const all=bundle.querySelector('[data-all-proposals]');
    all.onclick=()=>{
     const checks=[...box.querySelectorAll('[data-pick]')];
     const take=!selected.size;
     checks.forEach((c,i)=>{c.checked=take&&i<50;});
     update();
    };
    control.onclick=()=>{
     const args={tickets:[...selected]};
     panel.hidden=false;
     preview(panel,args,true);
    };
   }
   function update(){
    selected.clear();
    for(const c of box.querySelectorAll('[data-pick]:checked'))selected.add(c.value);
    for(const c of box.querySelectorAll('[data-pick]'))c.disabled=!c.checked&&selected.size>=50;
    panel.hidden=true;panel.replaceChildren();
    control.disabled=selected.size<2;
    control.textContent='Сравнить выбранные · '+selected.size;
    bundle.querySelector('[data-all-proposals]').textContent=selected.size?'Снять выбор':'Выбрать все'+(rows.filter(eligible).length>50?' (до 50)':'');
   }
   for(const row of rows){
    const pending=status==='pending',item=document.createElement(pending?'details':'article');
    item.className='codex-diff';
    const kind={answer:'Ответ на вопрос',task_title:'Заголовок задачи',task_body:'Описание задачи',document_block:'Блок документа'};
    const subject=row.source==='codex'?(row.subject?.startsWith('batch:')?'Пакет · '+row.subject.slice(6):kind[row.subject]||'Пакет'):row.subject;
    const label=(subject?subject+' · ':'')+(row.source==='codex'?'Codex · ':'')+name(row.account)+' · #'+row.id.slice(0,8);
    item.innerHTML=pending?'<summary><b>'+e(label)+'</b><time>'+date(row.created)+'</time></summary><div></div>':
     '<b>'+e(label)+'</b><small>'+e(name(row.reviewer))+' · '+date(row.decided)+'</small>';
    box.append(item);
    if(!pending)continue;
    if(control&&eligible(row)){
     const pick=document.createElement('input');
     pick.type='checkbox';pick.dataset.pick='';pick.value=row.id;
     pick.setAttribute('aria-label','Выбрать '+label);
     pick.onchange=update;
     item.querySelector('summary').prepend(pick);
    }
    item.ontoggle=()=>{
     if(!item.open)return;
     item.ontoggle=null;
     preview(item.querySelector('div'),{ticket:row.id},eligible(row));
    };
   }
   if(control)update();
   async function preview(body,args,canReview){
    const multi=!!args.tickets;
    const content=document.createElement('div');
    body.replaceChildren(content);
    content.textContent='Проверяем актуальность…';
    let valid=false;
    try{
     const result=await call('preview',args);
     if(!content.isConnected)return;
     content.innerHTML=proposalDiff(result);
     content.onclick=event=>{
      const jump=event.target.closest('[data-pr-jump]');
      if(!jump)return;
      const details=content.querySelectorAll('.pr-object > details')[Number(jump.dataset.prJump)];
      details.open=true;
      details.querySelector('summary').focus({preventScroll:true});
      details.scrollIntoView({block:'start'});
     };
     valid=true;
    }catch{
     content.textContent=multi?'Не удалось собрать пакет. Проверьте права, соединение и актуальность. Правки одного объекта из разных заявок и перестановки списка рассматривайте отдельно.':'Предпросмотр недоступен. Проверьте соединение, права и актуальность объекта.';
    }
    const buttons=document.createElement('div');
    buttons.className='proposal-actions';content.append(buttons);
    function action(op,title){
     const b=document.createElement('button');
     b.className='btn'+(op==='accept'?' primary':'');b.textContent=title+(multi?' пакет · '+args.tickets.length:'');b.dataset.proposalAction=op;
     buttons.append(b);
     b.onclick=async()=>{
      if(op==='accept'&&(syncRunning||syncConflict||syncPending||workspaceRevision!==syncClean))return notify('Сначала завершите синхронизацию.');
      if(!confirm(title+(multi?' весь пакет ('+args.tickets.length+')':' предложение')+' в проекте «'+project.title+'»?'))return;
      for(const el of buttons.children)el.disabled=true;
      try{
       await call(op,args);
       if(op==='accept')syncSchedule(0);
       if(box.isConnected)await load();
      }catch(err){notify(err.message);for(const el of buttons.children)el.disabled=false;}
     };
    }
    if(canReview){
     if(valid)action('accept','Принять');
     if(valid||!multi)action('reject','Отклонить');
    }else action('withdraw','Отозвать');
   }
  }catch(err){if(stamp===generation)box.textContent='Не удалось загрузить предложения. Проверьте подключение и включение ролей. '+err.message;}
 }
 $('[data-refresh-queue]').onclick=filter.onchange=load;
 load();
}
