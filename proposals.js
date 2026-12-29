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
const proposalKinds={projects:'Проект',folders:'Папка',tasks:'Задача',documents:'Документ',notes:'Доска',events:'Календарь',messages:'Чат',files:'Файл',...projectToolLabels};
function proposalLabel(c){
 return proposalKinds[c.key]+' · '+(c.order?'Порядок':(c.before?.title||c.after?.title||c.id));
}
async function sendProposal({link,project,patch}){
 if(!patch.length)return false;
 const subject=prompt('Отправить на проверку? До принятия проект останется без изменений.\n\n'+patch.slice(0,5).map(proposalLabel).join('\n')+(patch.length>5?'\nЕщё '+(patch.length-5):'')+'\n\nНазвание для автора и ответственных (до 140 символов)',proposalKinds[patch[0].key]+' · изменений: '+patch.length);
 if(subject===null)return false;
 try{
  if(new TextEncoder().encode(JSON.stringify(patch)).length>524288)throw Error('Предложение превышает 512 КиБ. Разделите изменения.');
  await accessCall(link,'proposal-submit',{project,patch,subject});
  if(link===syncLink){
   if(dlg.open)dismiss();
   render();
   notify('Отправлено на проверку. Статус доступен в разделе «Предложения».');
  }
 }catch(err){notify('Не удалось отправить предложение. '+err.message);}
 return false;
}
function proposalDiff({patch,change}){
 const value=x=>e(x===undefined?'—':typeof x==='string'?x:JSON.stringify(x,null,2));
 const pair=(a,b,reply=false)=>'<small>'+(reply?'Вопрос':'Было')+'</small><pre>'+value(a)+'</pre><small>'+(reply?'Ответ':'Станет')+'</small><pre>'+value(b)+'</pre>';
 if(change){
  const kinds={answer:'Ответ на вопрос',task_title:'Заголовок задачи',task_body:'Описание задачи',document_block:'Блок документа '+(change.block+1)};
  return '<section><b>'+kinds[change.kind]+' · '+e(change.title)+'</b>'+pair(change.before,change.text,change.kind==='answer')+'</section>';
 }
 const fields={title:'Название',body:'Текст',stage:'Колонка',answers:'Ответы',blocks:'Блоки',description:'Описание',owner:'Ответственный',due:'Срок',links:'Связи',comments:'Комментарии'};
 return patch.map(c=>{
  const a=c.before,b=c.after;
  const body=c.order?pair(c.prior,c.order):!a||!b?pair(a||undefined,b||undefined):
   [...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!DTAccess.equal(a[k],b[k])).map(k=>'<div><strong>'+e(Object.hasOwn(fields,k)?fields[k]:k)+'</strong>'+pair(a[k],b[k])+'</div>').join('');
  return '<section><h3>'+e(proposalLabel(c))+'</h3>'+body+'</section>';
 }).join('');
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
   for(const row of rows){
    const pending=status==='pending',item=document.createElement(pending?'details':'article');
    item.className='codex-diff';
    const kind={answer:'Ответ на вопрос',task_title:'Заголовок задачи',task_body:'Описание задачи',document_block:'Блок документа'};
    const subject=row.source==='codex'?kind[row.subject]:row.subject;
    const label=(subject?subject+' · ':'')+(row.source==='codex'?'Codex · ':'')+name(row.account)+' · #'+row.id.slice(0,8);
    item.innerHTML=pending?'<summary><b>'+e(label)+'</b><time>'+date(row.created)+'</time></summary><div></div>':
     '<b>'+e(label)+'</b><small>'+e(name(row.reviewer))+' · '+date(row.decided)+'</small>';
    box.append(item);
    if(!pending)continue;
    item.ontoggle=async()=>{
     if(!item.open)return;
     item.ontoggle=null;
     const body=item.querySelector('div'),args={ticket:row.id};
     body.textContent='Проверяем актуальность…';
     let valid=false;
     try{body.innerHTML=proposalDiff(await call('preview',args));valid=true;}
     catch{body.textContent='Предпросмотр недоступен. Проверьте соединение, права и актуальность объекта.';}
     const buttons=document.createElement('div');
     buttons.className='proposal-actions';body.append(buttons);
     function action(op,title){
      const b=document.createElement('button');
      b.className='btn'+(op==='accept'?' primary':'');b.textContent=title;b.dataset.proposalAction=op;
      buttons.append(b);
      b.onclick=async()=>{
       if(op==='accept'&&(syncRunning||syncConflict||syncPending||workspaceRevision!==syncClean))return notify('Сначала завершите синхронизацию.');
       if(!confirm(title+' предложение в проекте «'+project.title+'»?'))return;
       for(const el of buttons.children)el.disabled=true;
       try{
        await call(op,args);
        if(op==='accept')syncSchedule(0);
        await load();
       }catch(err){notify(err.message);for(const el of buttons.children)el.disabled=false;}
      };
     }
     if(review&&(!row.mine||row.source==='codex')){
      if(valid)action('accept','Принять');
      action('reject','Отклонить');
     }else if(row.mine)action('withdraw','Отозвать');
    };
   }
  }catch(err){if(stamp===generation)box.textContent='Не удалось загрузить предложения. Проверьте подключение и включение ролей. '+err.message;}
 }
 $('[data-refresh-queue]').onclick=filter.onchange=load;
 load();
}
