'use strict';
// Preserve whitespace and keep markup from the project inert. Bound the LCS for large documents.
function proposalText(a,b){
 const tokens=s=>s.match(/[\p{L}\p{M}\d_]+|\s+|./gu)||[];
 const x=tokens(a),y=tokens(b);
 let start=0,end=0;
 while(start<x.length&&x[start]===y[start])start++;
 while(end<Math.min(x.length,y.length)-start&&x[x.length-end-1]===y[y.length-end-1])end++;
 const m=x.length-start-end,n=y.length-start-end;
 let left=e(x.slice(0,start).join('')),right=left;
 const add=s=>s?'<ins>'+e(s)+'</ins>':'',remove=s=>s?'<del>'+e(s)+'</del>':'';
 if(!m||!n||m*n>250000||m+n>6000){
  left+=remove(x.slice(start,start+m).join(''));right+=add(y.slice(start,start+n).join(''));
 }else{
  const d=Array.from({length:m+1},()=>new Uint16Array(n+1));
  for(let i=m-1;i>=0;i--)for(let j=n-1;j>=0;j--)
   d[i][j]=x[start+i]===y[start+j]?d[i+1][j+1]+1:Math.max(d[i+1][j],d[i][j+1]);
  let i=0,j=0;
  while(i<m||j<n){
   if(i<m&&j<n&&x[start+i]===y[start+j]){left+=e(x[start+i++]);right+=e(y[start+j++]);}
   else if(j===n||i<m&&d[i+1][j]>=d[i][j+1])left+=remove(x[start+i++]);
   else right+=add(y[start+j++]);
  }
 }
 const tail=e(x.slice(start+m).join(''));
 return '<div class="pr-pair"><div><small>− Было</small><pre>'+((left+tail)||'—')+'</pre></div><div><small>+ Станет</small><pre>'+((right+tail)||'—')+'</pre></div></div>';
}
function proposalBoard(patch){
 const notes=patch.filter(c=>c.key==='notes'&&!c.order);
 const folders=new Set(notes.flatMap(c=>[c.before?.folder,c.after?.folder]).filter(Boolean));
 const touched=new Set(notes.map(c=>c.id));
 return [...folders].map(fid=>{
  const context=db.notes.filter(n=>n.folder===fid&&isActive(n)&&!touched.has(n.id));
  const models=['before','after'].map(key=>({notes:context.concat(notes.map(c=>c[key]).filter(n=>n?.folder===fid&&isActive(n)))}));
  const changed=n=>touched.has(n.id)||touched.has(n.arrowFrom?.id)||touched.has(n.arrowTo?.id);
  const boxes=models.flatMap(model=>model.notes.filter(changed).map(n=>canvasElementBounds(model,n)));
  if(!boxes.length)return '';
  const bounds=canvasUnionBounds(boxes),pad=Math.max(50,Math.max(bounds.width,bounds.height)*.12);
  const trails=notes.filter(c=>c.before?.folder===fid&&c.after?.folder===fid&&isActive(c.before)&&isActive(c.after)).map(c=>{
   const a=canvasElementBounds(models[0],c.before),b=canvasElementBounds(models[1],c.after);
   const from=[a.x+a.width/2,a.y+a.height/2],to=[b.x+b.width/2,b.y+b.height/2];
   if(from[0]===to[0]&&from[1]===to[1])return '';
   return `<g stroke="#ed938d" stroke-dasharray="5 4" fill="none"><rect x="${a.x}" y="${a.y}" width="${a.width}" height="${a.height}" vector-effect="non-scaling-stroke"/><line x1="${from[0]}" y1="${from[1]}" x2="${to[0]}" y2="${to[1]}" vector-effect="non-scaling-stroke"/></g>`;
  }).join('');
  const view=[bounds.x-pad,bounds.y-pad,bounds.width+2*pad,bounds.height+2*pad].join(' ');
  function shape(model,n){
   const {x,y,rotation=0,canvasKind:k}=n,{width:w,height:h}=canvasElementSize(n);
   const attrs='stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"';
   let figure;
   if(k==='arrow'){
    const g=canvasArrowGeometry(model,n),a=g.a,b=g.b,angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
    figure=`<g transform="translate(${g.x-x} ${g.y-y})"><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" ${attrs}/><path transform="translate(${b.x} ${b.y}) rotate(${angle})" d="M-14 -7L0 0L-14 7" fill="none" ${attrs}/></g>`;
   }else if(n.canvasPoints)figure=`<polyline points="${n.canvasPoints.map(([u,v])=>[u*w,v*h].join(',')).join(' ')}" fill="none" ${attrs}/>`;
   else{
    figure=k==='ellipse'?`<ellipse cx="${w/2}" cy="${h/2}" rx="${w/2}" ry="${h/2}" ${attrs}/>`:k==='diamond'?`<polygon points="0,${h/2} ${w/2},0 ${w},${h/2} ${w/2},${h}" ${attrs}/>`:
     `<rect width="${w}" height="${h}" rx="5" ${k==='frame'?'stroke-dasharray="6 4" fill="none"':''} ${attrs}/>`;
    const label=String(n.title||n.body||k||'Заметка').slice(0,24);
    figure+=`<text x="${w/2}" y="${k==='frame'?18:h/2}" text-anchor="middle" fill="currentColor" fill-opacity="1" font-size="${Math.min(16,w/(label.length*.65+1),h/3)}">${e(label)}</text>`;
   }
   return `<g class="${changed(n)?'pr-focus':'pr-context'}" transform="translate(${x} ${y}) rotate(${rotation} ${w/2} ${h/2})"><title>${e(n.title||n.id)}</title>${figure}</g>`;
  }
  return '<section><b>Доска · '+e(db.folders.find(f=>f.id===fid)?.title||fid)+'</b><div class="pr-pair">'+models.map((model,i)=>{
   const visible=model.notes.filter(n=>{
    const b=canvasElementBounds(model,n);
    return b.x+b.width>=bounds.x-pad&&b.y+b.height>=bounds.y-pad&&b.x<=bounds.x+bounds.width+pad&&b.y<=bounds.y+bounds.height+pad;
   });
   return `<div><small>${i?'Станет':'Было'}</small><svg class="pr-board" viewBox="${view}" role="img" aria-label="${i?'После':'До'} изменения">${i?trails:''}${visible.map(n=>shape(model,n)).join('')}</svg></div>`;
  }).join('')+'</div><small>Одинаковый масштаб. Серым показаны соседние объекты, пунктиром — прежнее положение. Размеры обычных заметок приблизительные.</small></section>';
 }).join('');
}
function proposalDiff({patch,change,groups}){
 const fields={title:'Название',text:'Текст',body:'Текст',stage:'Колонка',answers:'Ответы',blocks:'Блоки',description:'Описание',owner:'Ответственный',due:'Срок',links:'Связи',comments:'Комментарии',x:'X',y:'Y',width:'Ширина',height:'Высота',rotation:'Поворот',folder:'Папка',canvasFrame:'Фрейм',canvasGroup:'Группа',canvasLayout:'Автокомпоновка',history:'История',checks:'Чек-лист',deletedAt:'Корзина',archivedAt:'Архив'};
 const label=k=>Object.hasOwn(fields,k)?fields[k]:k;
 const keys=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!DTAccess.equal(a[k],b[k]));
 const value=v=>v===undefined?'':typeof v==='string'?v:JSON.stringify(v,null,2);
 function field(k,a,b){
  const heading='<strong>'+e(label(k))+'</strong>';
  if(k==='base64')return heading+'<p>Изменено содержимое файла · '+(a||'').length+' → '+(b||'').length+' символов Base64</p>';
  if(Array.isArray(a)&&Array.isArray(b)&&[...a,...b].every(v=>v?.id)){
   const old=new Map(a.map((x,i)=>[x.id,{x,i}])),next=new Map(b.map((x,i)=>[x.id,{x,i}]));
   return heading+[...new Set([...old.keys(),...next.keys()])].map(id=>{
    const u=old.get(id),v=next.get(id);
    if(DTAccess.equal(u,v))return '';
    const x=u?.x||{},y=v?.x||{};
    return '<div class="pr-child"><small>№ '+(u?u.i+1:'—')+' → '+(v?v.i+1:'—')+'</small>'+keys(x,y).map(prop=>field(prop,x[prop],y[prop])).join('')+'</div>';
   }).join('');
  }
  const content=heading+proposalText(value(a),value(b));
  return ['history','canvasPoints','versionId','posRev','lifecycleRev','updatedAt','versionAt'].includes(k)?'<details><summary>'+e(label(k))+' · подробности</summary>'+content+'</details>':content;
 }
 const intro=rec=>rec?.kind==='batch'?'<h3>'+e(rec.title)+'</h3><p class="pr-summary">'+e(rec.summary)+'</p>':'';
 const counts=new Map(),index=[];
 const metadata=new Set(['id','history','versionId','updatedAt','versionAt','versionBy','versionReason','revision','lifecycleRev','posRev','at']);
 function describe(c,changed){
  const a=c.before,b=c.after;
  if(c.order)return 'Изменится порядок записей';
  if(!a)return 'Будет добавлен новый объект';
  if(!b)return 'Объект будет удалён';
  const lines=[];
  if(c.key==='notes'&&(a.x!==b.x||a.y!==b.y))lines.push('Перемещение ('+a.x+', '+a.y+') → ('+b.x+', '+b.y+')');
  if(changed.includes('stage'))lines.push('Колонка «'+a.stage+'» → «'+b.stage+'»');
  if(changed.includes('blocks')){
   const old=new Map((a.blocks||[]).map(x=>[x.id,x]));
   const next=b.blocks||[];
   const affected=next.flatMap((x,i)=>DTAccess.equal(old.get(x.id),x)&&a.blocks?.[i]?.id===x.id?[]:[i+1]);
   if(affected.length)lines.push('Изменятся блоки № '+affected.join(', '));
   const ids=new Set(next.map(x=>x.id)),removed=[...old.keys()].filter(id=>!ids.has(id)).length;
   if(removed)lines.push('Будут удалены блоки · '+removed);
  }
  for(const k of ['answers','links','comments'])if(changed.includes(k))lines.push(label(k)+' · '+(a[k]?.length||0)+' → '+(b[k]?.length||0));
  const other=changed.filter(k=>!metadata.has(k)&&!['blocks','answers','links','comments','stage','x','y'].includes(k));
  if(other.length)lines.push('Изменятся поля «'+other.map(label).join('», «')+'»');
  return lines.join('. ')||changed.map(label).join(', ');
 }
 let offset=0;
 const headers=new Map();
 for(const group of groups||[]){
  headers.set(offset,'<h3>#'+e(group.ticket.slice(0,8))+' · '+e(group.source==='codex'?'Codex':group.subject)+' · '+e(db.people.find(p=>p.id===group.account)?.name||'Участник')+'</h3>'+intro(group.change));
  offset+=group.count;
 }
 const cards=patch.map((c,i)=>{
  const a=c.before||{},b=c.after||{},changed=keys(a,b);
  const action=c.order?'Порядок':!c.before?'Создание':!c.after?'Удаление':'Изменение';
  counts.set(action,(counts.get(action)||0)+1);
  const title=proposalLabel(c);
  const movement=c.key==='notes'&&c.before&&c.after&&(a.x!==b.x||a.y!==b.y)?' · ΔX '+(b.x-a.x).toFixed(1)+' · ΔY '+(b.y-a.y).toFixed(1):'';
  const explanation=describe(c,changed);
  index.push('<button type="button" data-pr-jump="'+i+'"><b>'+e(title)+'</b><span>'+e(explanation)+'</span></button>');
  const content=c.order?proposalText(value(c.prior),value(c.order)):changed.map(k=>field(k,a[k],b[k])).join('');
  return (headers.get(i)||'')+'<section class="pr-object"><details '+(patch.length<=5||!i?'open':'')+'><summary><b>'+e(title)+'</b> · '+action+e(movement)+'</summary><small>'+e(c.id||'')+' · '+e(explanation)+'</small>'+content+'</details></section>';
 }).join('');
 return intro(change)+'<p class="pr-count">Всего изменений по объектам · '+patch.length+'　'+[...counts].map(([k,n])=>k+' '+n).join(' · ')+'</p>'+(index.length>1?'<nav class="pr-index" aria-label="Состав предложения">'+index.join('')+'</nav>':'')+proposalBoard(patch)+cards;
}
