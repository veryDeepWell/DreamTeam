'use strict';
const graphStates=new Map();
let graphGesture=null,graphSpace=false,graphTap=null;
function graphCameraKey(){
 return 'dt.graph.camera:'+JSON.stringify([syncLink?.owner||db.settings?.navigationScopeId,currentUser,folder.id]);
}
function graphCamera(){
 try{
  const c=JSON.parse(localStorage.getItem(graphCameraKey()));
  if(c&&[c.x,c.y,c.w,c.h].every(Number.isFinite)&&c.w>0&&c.h>0)return {x:c.x,y:c.y,w:c.w,h:c.h};
 }catch{}
 return {x:0,y:0,w:1600,h:950};
}
function rememberGraphCamera(){
 try{localStorage.setItem(graphCameraKey(),JSON.stringify(graphState().camera));}catch{}
}
const graphColors={idea:'#c3ed89',data:'#8fbceb',dependency:'#e6b781',reference:'#b9a2dd'};
function graphState(){
 if(!graphStates.has(folder.id))graphStates.set(folder.id,{query:'',tag:'',selected:'',multi:new Set(),depth:'all',camera:graphCamera(),pan:false});
 return graphStates.get(folder.id);
}
function graphButton(action,label,cls='',extra=''){return `<button type="button" class="btn ${cls}" data-graph-act="${action}" ${extra}>${e(label)}</button>`;}
function graphMatches(n){const s=graphState(),q=s.query.trim().toLocaleLowerCase('ru');return (!s.tag||n.tags.includes(s.tag))&&(!q||[n.title,n.body,...n.tags].join(' ').toLocaleLowerCase('ru').includes(q));}
function graphView(){
 const g=activeGraph(folder),s=graphState(),tags=[...new Set(g.nodes.flatMap(n=>n.tags))].sort((a,b)=>a.localeCompare(b,'ru'));
 if(s.tag&&!tags.includes(s.tag))s.tag='';
 return `<div class="toolbar"><div class="section-title"><span class="section-icon">${icon('graph',18)}</span><h2>Граф</h2><span class="quantity">${g.nodes.length}</span></div><div class="actions">${!folderGraph(folder).nodes.length?graphButton('example','Пример: монетизация'):''}${graphButton('new','+ Вершина','primary')}</div></div>
 <div class="graph-toolbar"><label class="graph-search">${icon('search',16)}<input id="graph-query" aria-label="Поиск по графу" placeholder="Найти идею, требование или тег…" value="${e(s.query)}"></label><select id="graph-tag" aria-label="Тег графа">${option('','Все теги',s.tag)}${tags.map(t=>option(t,t,s.tag)).join('')}</select><label class="graph-depth">Окружение<select id="graph-depth" aria-label="Глубина связей">${[['all','Весь граф'],['1','1 шаг'],['2','2 шага']].map(([v,t])=>option(v,t,s.depth)).join('')}</select></label></div>
 <div class="graph-workspace">${graphWorkspace()}</div>`;
}
function graphNeighborhood(g,id,depth){
 const result=new Set([id]);let frontier=[id];
 for(let i=0;i<depth;i++){
  const next=[];for(const edge of g.edges){if(frontier.includes(edge.from)&&!result.has(edge.to)){result.add(edge.to);next.push(edge.to);}if(frontier.includes(edge.to)&&!result.has(edge.from)){result.add(edge.from);next.push(edge.from);}}
  frontier=next;
 }
 return result;
}
function graphDrawing(){
 const g=activeGraph(folder),s=graphState(),selected=g.nodes.find(n=>n.id===s.selected);
 const shown=selected&&s.depth!=='all'?graphNeighborhood(g,selected.id,Number(s.depth)):new Set(g.nodes.map(n=>n.id));
 const near=selected?graphNeighborhood(g,selected.id,1):null;
 const nodes=new Map(g.nodes.map(n=>[n.id,graphGesture?.preview?.get(n.id)||n]));
 const faded=n=>!graphMatches(n)||(near&&!near.has(n.id));
 let html=`<defs><pattern id="graph-dots" width="36" height="36" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#414a40"/></pattern>${Object.entries(graphColors).map(([k,c])=>`<marker id="arrow-${k}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8" fill="${c}"/></marker>`).join('')}</defs><rect x="-100000" y="-100000" width="200000" height="200000" fill="url(#graph-dots)"/>`;
 for(const edge of g.edges){
  if(!shown.has(edge.from)||!shown.has(edge.to))continue;
  const a=nodes.get(edge.from),b=nodes.get(edge.to),length=Math.hypot(b.x-a.x,b.y-a.y)||1,ux=(b.x-a.x)/length,uy=(b.y-a.y)/length;
  const active=selected&&(edge.from===selected.id||edge.to===selected.id);
  const opacity=active?1:((selected||faded(a)||faded(b)) ? 0.14 : 0.55);
  const x1=a.x+ux*26,y1=a.y+uy*26,x2=b.x-ux*32,y2=b.y-uy*32;
  const bend=18,cx=(x1+x2)/2-uy*bend,cy=(y1+y2)/2+ux*bend;
  html+=`<g class="graph-edge ${active?'is-active':''}" style="color:${graphColors[edge.kind]};opacity:${opacity}"><path d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}" stroke="currentColor" fill="none" stroke-width="${active?2.5:1.6}" marker-end="url(#arrow-${edge.kind})"/><title>${e(a.title)} → ${e(b.title)} · ${graphRelations[edge.kind]}</title>${active?`<text x="${cx}" y="${cy-8}" text-anchor="middle">${graphRelations[edge.kind]}</text>`:''}</g>`;
 }
 for(const n of nodes.values()){
  if(!shown.has(n.id))continue;
  const active=n.id===selected?.id||s.multi.has(n.id),match=graphMatches(n),color=n.tags.includes('монетизация')?'#c3ed89':n.tags.includes('данные')?'#8fbceb':n.tags.includes('интерфейс')?'#b9a2dd':'#e6b781';
  const opacity=active?1:(faded(n)?0.22:1);
  html+=`<g data-graph-node="${n.id}" class="graph-node ${active?'is-selected':''}" transform="translate(${n.x} ${n.y})" style="--node-color:${color};opacity:${opacity}" role="button" tabindex="0" aria-label="${e(n.title)}" aria-pressed="${active}"><title>${e(n.title)}</title>${active?'<circle r="36" class="node-halo"/>':''}<circle r="${active?22:14}" class="node-dot"/><circle r="5" fill="${color}"/><text y="${active?55:43}" text-anchor="middle">${e(n.title.length>26?n.title.slice(0,25)+'…':n.title)}</text><text class="node-tag" y="${active?76:64}" text-anchor="middle">${e(n.tags[0]?'#'+n.tags[0]:'Без тегов')}${match&&s.query?' · совпадение':''}</text></g>`;
 }
 return html;
}
function graphWorkspace(){
 const g=activeGraph(folder),s=graphState(),matches=g.nodes.filter(graphMatches),n=g.nodes.find(n=>n.id===s.selected);
 if(!g.nodes.length&&folderGraph(folder).nodes.length)return `<div class="graph-empty">${icon('graph',54)}<h3>Вершины в архиве или корзине</h3><p>Их можно восстановить вместе со связями.</p><div class="actions">${lifeButton('manager','Архив и корзина')}${graphButton('new','Создать вершину','primary')}</div></div>`;
 if(!g.nodes.length)return `<div class="graph-empty">${icon('graph',54)}<h3>У каждой идеи есть связи</h3><p>Соберите требования, данные и зависимости в одну карту.<br>Выберите вершину, чтобы увидеть её окружение.</p><div class="actions">${graphButton('example','Посмотреть пример')}${graphButton('new','Создать вершину','primary')}</div></div>`;
 return `<aside class="graph-index"><div class="graph-panel-title">ВЕРШИНЫ <span>${matches.length} / ${g.nodes.length}</span></div><div class="graph-node-list">${matches.map(n=>`<button data-graph-act="select" data-id="${n.id}" class="graph-list-item ${n.id===s.selected||s.multi.has(n.id)?'selected':''}"><span class="graph-list-dot"></span><span><b>${e(n.title)}</b><small>${e(n.tags.map(t=>'#'+t).join(' '))||'Без тегов'}</small></span></button>`).join('')||'<p class="muted graph-no-results">Совпадений нет. Измените запрос или тег.</p>'}</div></aside>
 <section class="graph-map" aria-label="Карта связей"><svg id="graph-svg" class="${s.pan||graphSpace?'graph-pan':''}" viewBox="${s.camera.x} ${s.camera.y} ${s.camera.w} ${s.camera.h}" aria-label="Граф">${graphDrawing()}</svg><div class="graph-map-caption">${g.nodes.length} вершин <span>·</span> ${g.edges.length} связей</div><div class="graph-zoom">${graphButton('pan','Рука',s.pan?'on':'',`aria-pressed="${s.pan}" title="Перемещать карту · пробел или средняя кнопка мыши"`)}${graphButton('zoom-out','−','','aria-label="Отдалить граф"')}${graphButton('fit','Вписать')}${graphButton('zoom-in','+','','aria-label="Приблизить граф"')}</div><div class="graph-legend">${Object.entries(graphRelations).map(([k,v])=>`<span><i style="background:${graphColors[k]}"></i>${v}</span>`).join('')}</div></section>
 <aside class="graph-inspector">${s.multi.size?`<div class="graph-panel-title">Выбрано · ${s.multi.size} ${graphButton('clear','×','','aria-label="Снять выделение"')}</div><div class="graph-inspector-body"><p>Перетащите любую выделенную вершину, чтобы переместить их вместе.</p>${g.nodes.filter(v=>s.multi.has(v.id)).map(v=>graphButton('select',v.title,'',did(v.id))).join('')}</div>`:n?graphInspector(n,g):`<div class="graph-inspector-empty">${icon('graph',30)}<h3>Выберите вершину</h3><p>Здесь появятся описание, теги и все входящие и исходящие связи.</p><small>Рамка или Shift + клик — выделение<br>Колесо — масштаб<br>Пробел + ЛКМ или средняя кнопка — камера<br>Двойной клик — редактировать</small></div>`}</aside>`;
}
function graphInspector(n,g){
 const edges=g.edges.filter(edge=>edge.from===n.id||edge.to===n.id),targets=g.nodes.filter(v=>v.id!==n.id);
 return `<div class="graph-panel-title">ВЕРШИНА ${graphButton('clear','×','','aria-label="Снять выделение"')}</div><div class="graph-inspector-body"><h3>${e(n.title)}</h3><div class="graph-tags">${n.tags.map(t=>`<button data-graph-act="tag" data-tag="${e(t)}">#${e(t)}</button>`).join('')}</div><p class="graph-description">${e(n.body)||'Добавьте описание требования или идеи.'}</p><div class="actions">${impactButton(reviewKey('node',n.id,project.id))}${graphButton('describe','Описание','',did(n.id))}${graphButton('edit','Редактировать','',did(n.id))}${graphButton('remove','Удалить','danger',did(n.id))}</div><h4>Связи <span>${edges.length}</span></h4>${edges.map(edge=>{const out=edge.from===n.id,target=g.nodes.find(v=>v.id===(out?edge.to:edge.from));return `<div class="graph-connection"><button data-graph-act="select" ${did(target.id)}><small style="color:${graphColors[edge.kind]}">${out?'→':'←'} ${graphRelations[edge.kind]}</small><b>${e(target.title)}</b></button><button data-graph-act="unlink" ${did(edge.id)} aria-label="Удалить связь" title="Удалить связь">×</button></div>`;}).join('')||'<p class="muted">Связей пока нет.</p>'}${targets.length?`<form id="graph-edge-form" data-source="${n.id}">${select('target','Связать с',targets.map(t=>[t.id,t.title]),'')}${select('kind','Тип связи',Object.entries(graphRelations),'reference')}<small class="muted">Направление: от выбранной вершины к указанной. Зависимость: выбранная зависит от указанной.</small><button class="btn">+ Связать</button></form>`:''}<h4>Объекты проекта</h4>${linksHtml(n.links)||'<p class="muted">Ссылок пока нет. Их можно добавить при редактировании.</p>'}</div>`;
}
function refreshGraph(){const root=$('.graph-workspace');if(root)root.innerHTML=graphWorkspace();}
function graphChosen(){
 const s=graphState();
 return new Set(s.selected?[s.selected]:s.multi);
}
function graphChoose(ids){
 const s=graphState();
 s.selected=ids.size===1?[...ids][0]:'';
 s.multi=ids.size>1?ids:new Set();
}
function graphSelect(id){
 const s=graphState(),c=s.camera,n=activeGraph(folder).nodes.find(n=>n.id===id);graphChoose(new Set(id?[id]:[]));
 if(n&&(n.x<c.x+50||n.x>c.x+c.w-50||n.y<c.y+50||n.y>c.y+c.h-100)){c.x=n.x-c.w/2;c.y=n.y-c.h/2;}
 rememberGraphCamera();refreshGraph();
}
function graphFit(){
 const nodes=activeGraph(folder).nodes,s=graphState();if(!nodes.length)return;
 const xs=nodes.map(n=>n.x),ys=nodes.map(n=>n.y),x=Math.min(...xs)-150,y=Math.min(...ys)-100;
 s.camera={x,y,w:Math.max(500,Math.max(...xs)-x+150),h:Math.max(400,Math.max(...ys)-y+160)};
 rememberGraphCamera();refreshGraph();
}
function graphEditor(id=''){
 const n=folderGraph(folder).nodes.find(n=>n.id===id)||{},c=graphState().camera;
 if(id&&!isActive(n)){notify('Сначала верните вершину в работу.');return;}
 const objects=Object.values(collections).flatMap(k=>db[k]).filter(t=>t.folder===folder.id&&!t.deletedAt||(n.links||[]).includes(t.id));
 modal('graph-editor',id?'Редактировать вершину':'Новая вершина',`<form id="graph-node-form" data-folder="${folder.id}" ${did(id)}>${input('title','Название',n.title,'text',true)}${textarea('body','Описание',n.body)}${input('tags','Теги через запятую',(n.tags||[]).join(', '))}<label>Ссылки на объекты папки<select name="links" multiple size="${Math.min(5,Math.max(2,objects.length))}">${objects.map(t=>`<option value="${t.id}" ${(n.links||[]).includes(t.id)?'selected':''}>${e(labelOf(t))}</option>`).join('')}</select><small>Ctrl / ⌘ — выбрать несколько объектов.</small></label><input type="hidden" name="x" value="${c.x+c.w/2}"><input type="hidden" name="y" value="${c.y+c.h/2}">${saveBar(id?'Сохранить':'Создать')}</form>`);
 $('#graph-node-form [name="title"]').focus();
}
function graphDetail(id){
 const g=folderGraph(folder),n=g.nodes.find(n=>n.id===id);if(!n)return;
 if(n.deletedAt){deletedObjectDetail(id);return;}
 graphSelect(id);
 const edges=g.edges.filter(v=>v.from===id||v.to===id);
 const connections=edges.map(edge=>{const out=edge.from===id,target=g.nodes.find(v=>v.id===(out?edge.to:edge.from));return `<button class="result" data-graph-act="describe" ${did(target.id)}><span><b>${e(target.title)}</b><small>${out?'Исходящая':'Входящая'} · ${graphRelations[edge.kind]}</small></span>${icon('chevron',14)}</button>`;}).join('');
 modal('graph-detail',n.title,`${lifeStateBanner(n)}<div class="graph-tags">${n.tags.map(t=>`<span>#${e(t)}</span>`).join('')}</div><div class="graph-full-description">${e(n.body)||'<span class="muted">Описание пока не добавлено.</span>'}</div><div class="detail-tools">${isActive(n)?impactButton(reviewKey('node',n.id,project.id)):''}${isActive(n)?graphButton('edit','Редактировать','',did(id)):''}${lifeObjectTools(id)}</div><section class="detail-section"><h3>Связанные вершины</h3>${connections||'<p class="muted">Связей пока нет.</p>'}</section><section class="detail-section"><h3>Объекты проекта</h3>${linksHtml(n.links)||'<p class="muted">Ссылок пока нет.</p>'}</section>`,true);
}
function graphPoint(svg,ev){return new DOMPoint(ev.clientX,ev.clientY).matrixTransform(svg.getScreenCTM().inverse());}
function graphZoom(factor,point){
 const s=graphState(),c=s.camera,w=Math.max(250,Math.min(10000,c.w*factor)),ratio=w/c.w,p=point||{x:c.x+c.w/2,y:c.y+c.h/2};
 s.camera={x:p.x-(p.x-c.x)*ratio,y:p.y-(p.y-c.y)*ratio,w,h:c.h*ratio};
 rememberGraphCamera();
 const svg=$('#graph-svg');if(svg)svg.setAttribute('viewBox',Object.values(s.camera).join(' '));
}
function initGraph(){
 document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-graph-act]');if(!b)return;
  const a=b.dataset.graphAct,id=b.dataset.id,fid=folder.id;
  if(a==='pan'){const s=graphState();s.pan=!s.pan;graphTap=null;refreshGraph();return;}
  if(a==='select'){graphSelect(id);return;}
  if(a==='describe'){graphDetail(id);return;}
  if(a==='clear'){graphSelect('');return;}
  if(a==='new'||a==='edit'){graphEditor(a==='edit'?id:'');return;}
  if(a==='tag'){graphState().tag=b.dataset.tag;render();return;}
  if(a==='zoom-in'||a==='zoom-out'){graphZoom(a==='zoom-in'?.8:1.25);return;}
  if(a==='fit'){graphFit();return;}
  if(a==='example'){
   if(await alter(d=>{const f=d.folders.find(f=>f.id===fid);if(folderGraph(f).nodes.length)throw Error('В графе уже есть вершины.');f.graph=graphExample();})){graphState().selected=folderGraph(folder).nodes[0].id;render();graphFit();}return;
  }
  if(a==='remove'){
   requestLifeAction('trash',[id]);return;
  }
  if(a==='unlink'){
   if(await alter(d=>{const g=d.folders.find(f=>f.id===fid).graph;if(!g)return;const edge=g.edges.find(e=>e.id===id);if(edge){requireActive(g.nodes.find(n=>n.id===edge.from));requireActive(g.nodes.find(n=>n.id===edge.to));}g.edges=g.edges.filter(v=>v.id!==id);})){render();}
  }
 });
 document.addEventListener('input',ev=>{if(ev.target.id==='graph-query'){graphState().query=ev.target.value;refreshGraph();}});
 document.addEventListener('change',ev=>{if(ev.target.id==='graph-tag'){graphState().tag=ev.target.value;refreshGraph();}if(ev.target.id==='graph-depth'){graphState().depth=ev.target.value;refreshGraph();}});
 document.addEventListener('submit',async ev=>{
  const f=ev.target;if(!['graph-node-form','graph-edge-form'].includes(f.id))return;ev.preventDefault();
  if(f.dataset.graphBusy)return;f.dataset.graphBusy='1';
  const data=new FormData(f),fid=f.dataset.folder||folder.id;
  try{
   if(f.id==='graph-node-form'){
    const id=f.dataset.id||uid(),tags=[...new Set(String(data.get('tags')).split(',').map(t=>t.trim()).filter(Boolean))];
    const ok=await alter(d=>{const target=d.folders.find(v=>v.id===fid);if(!target)throw Error('Папка удалена.');const g=target.graph??={nodes:[],edges:[]};let n=g.nodes.find(v=>v.id===id);if(f.dataset.id&&!n)throw Error('Вершина удалена в другой вкладке.');if(n)requireActive(n);if(!n){n={id,x:Number(data.get('x')),y:Number(data.get('y'))};g.nodes.push(n);}Object.assign(n,{title:String(data.get('title')).trim(),body:String(data.get('body')).trim(),tags,links:data.getAll('links')});});
    if(ok){closeDialog();graphChoose(new Set([id]));render();}
   }else{
    const ok=await alter(d=>{const g=d.folders.find(v=>v.id===fid).graph,from=f.dataset.source,to=String(data.get('target')),kind=String(data.get('kind'));requireActive(g?.nodes.find(n=>n.id===from));requireActive(g.nodes.find(n=>n.id===to));if(g.edges.some(v=>v.from===from&&v.to===to&&v.kind===kind))throw Error('Такая связь уже существует.');g.edges.push({id:uid(),from,to,kind});});
    if(ok)refreshGraph();
   }
  }finally{delete f.dataset.graphBusy;}
 });
 document.addEventListener('wheel',ev=>{
  const svg=ev.target.closest('#graph-svg');if(!svg)return;
  ev.preventDefault();graphTap=null;
  if(!graphGesture)graphZoom(ev.deltaY>0?1.12:1/1.12,graphPoint(svg,ev));
 },{passive:false});
 document.addEventListener('pointerdown',ev=>{
  const svg=ev.target.closest('#graph-svg');if(!svg||graphGesture||![0,1].includes(ev.button))return;
  const pan=ev.button===1||graphSpace||graphState().pan;
  const node=!pan&&ev.target.closest('[data-graph-node]');
  const n=node&&activeGraph(folder).nodes.find(n=>n.id===node.dataset.graphNode);
  graphGesture={svg,pointer:ev.pointerId,pan,id:n?.id,fid:folder.id,x:n?.x,y:n?.y,startX:ev.clientX,startY:ev.clientY,
   point:graphPoint(svg,ev),origin:n?{x:n.x,y:n.y}:{...graphState().camera},moved:false};
  const d=graphGesture;
  d.shift=ev.shiftKey;d.ids=ev.shiftKey||n&&graphChosen().has(n.id)?graphChosen():new Set();
  if(pan)svg.classList.add('graph-drag');
  else if(n){
   d.wasSelected=d.ids.has(n.id);d.ids.add(n.id);
   d.plan=activeGraph(folder).nodes.filter(item=>d.ids.has(item.id));
  }else{
   d.box=document.createElementNS('http://www.w3.org/2000/svg','rect');
   d.box.setAttribute('class','graph-marquee');svg.append(d.box);
  }
  svg.setPointerCapture(ev.pointerId);ev.preventDefault();
 });
 function current(ev){
  const d=graphGesture;
  if(!d||d.pointer!==ev.pointerId)return;
  if(!d.svg.isConnected||folder?.id!==d.fid||dlg.open){graphGesture=null;return;}
  return d;
 }
 document.addEventListener('pointermove',ev=>{
  const d=current(ev);if(!d)return;
  if(!d.moved&&Math.hypot(ev.clientX-d.startX,ev.clientY-d.startY)<4)return;
  d.moved=true;graphTap=null;
  const p=graphPoint(d.svg,ev);
  if(d.id){
   let dx=p.x-d.point.x,dy=p.y-d.point.y;
   for(const n of d.plan){
    dx=Math.max(-100000-n.x,Math.min(100000-n.x,dx));
    dy=Math.max(-100000-n.y,Math.min(100000-n.y,dy));
   }
   d.preview=new Map(d.plan.map(n=>[n.id,{...n,x:n.x+dx,y:n.y+dy}]));
   d.svg.innerHTML=graphDrawing();
  }else if(d.box){
   const x=Math.min(p.x,d.point.x),y=Math.min(p.y,d.point.y);
   d.bounds={x,y,width:Math.abs(p.x-d.point.x),height:Math.abs(p.y-d.point.y)};
   for(const [k,v] of Object.entries(d.bounds))d.box.setAttribute(k,v);
  }else{
   const c=graphState().camera;c.x+=d.point.x-p.x;c.y+=d.point.y-p.y;
   d.svg.setAttribute('viewBox',Object.values(c).join(' '));
  }
 });
 document.addEventListener('pointerup',async ev=>{
  const d=current(ev);if(!d)return;
  graphGesture=null;d.svg.classList.remove('graph-drag');
  if(!d.id){
   graphTap=null;
   if(d.pan){rememberGraphCamera();return;}
   if(d.bounds){
    const {x,y,width,height}=d.bounds;
    const visible=new Set(Array.from(d.svg.querySelectorAll('[data-graph-node]'),el=>el.dataset.graphNode));
    for(const n of activeGraph(folder).nodes){
     if(visible.has(n.id)&&n.x>=x&&n.y>=y&&n.x<=x+width&&n.y<=y+height)d.ids.add(n.id);
    }
   }
   graphChoose(d.ids);refreshGraph();return;
  }
  if(d.moved){
   graphChoose(d.ids);
   await alter(db=>{
    const nodes=new Map(folderGraph(db.folders.find(f=>f.id===d.fid)).nodes.map(n=>[n.id,n]));
    for(const prior of d.plan){
     const n=nodes.get(prior.id);
     if(!n||n.x!==prior.x||n.y!==prior.y)throw Error('Вершина уже изменилась. Повторите перемещение.');
     const {x,y}=d.preview.get(n.id);Object.assign(requireActive(n),{x,y});
    }
   });
   if(d.svg.isConnected)refreshGraph();return;
  }
  if(d.shift){
   if(d.wasSelected)d.ids.delete(d.id);
   graphTap=null;graphChoose(d.ids);refreshGraph();return;
  }
  graphChoose(new Set([d.id]));
  // Selection rebuilds the SVG, so match taps by vertex instead of DOM identity.
  const twice=graphTap?.id===d.id&&graphTap.fid===d.fid&&ev.timeStamp-graphTap.time<420&&
    Math.hypot(ev.clientX-graphTap.x,ev.clientY-graphTap.y)<10;
  graphTap=twice?null:{id:d.id,fid:d.fid,x:ev.clientX,y:ev.clientY,time:ev.timeStamp};
  refreshGraph();if(twice)graphEditor(d.id);
 });
 function cancel(){
  const d=graphGesture;graphGesture=graphTap=null;graphSpace=false;
  if(d?.svg.isConnected&&folder?.id===d.fid){
   if(!d.id)graphState().camera=d.origin;
   refreshGraph();
  }
  if(view==='graph'&&!graphState().pan)$('#graph-svg')?.classList.remove('graph-pan');
 }
 document.addEventListener('pointercancel',ev=>{if(graphGesture?.pointer===ev.pointerId)cancel();});
 window.addEventListener('blur',cancel);
 document.addEventListener('keydown',ev=>{
  if(view!=='graph'||dlg.open||ev.target.closest('input,textarea,select,[contenteditable=true]'))return;
  if(ev.code==='Space'){ev.preventDefault();graphSpace=true;$('#graph-svg')?.classList.add('graph-pan');}
  if(ev.key==='Escape'){if(graphGesture)cancel();else{graphState().pan=false;graphSelect('');}}
  const id=ev.target.closest('[data-graph-node]')?.dataset.graphNode||graphState().selected;
  if(id&&ev.key==='Enter'&&!ev.target.closest('button')){ev.preventDefault();graphEditor(id);}
 });
 document.addEventListener('keyup',ev=>{
  if(ev.code!=='Space')return;
  graphSpace=false;if(view==='graph'&&!graphState().pan)$('#graph-svg')?.classList.remove('graph-pan');
 });
}
