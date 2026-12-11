'use strict';
let canvasFrameDraft=null;
function canvasFrameButtons(){
 const s=canvasSelection(),usable=Boolean(s.ids.size);
 return canvasIconButton('data-canvas-new="frame"','frame','Фрейм')+canvasIconButton('data-canvas-frame-act="from-selection"','frameAdd','Фрейм из выбора',!usable)+canvasIconButton('data-canvas-frame-act="members"','frameEnter','Во фрейм…',!usable);
}
function canvasFrameLabel(n){return [...canvasFramePath(db,n).map(id=>db.notes.find(t=>t.id===id)?.title||'Фрейм'),n.title].join(' / ');}
function canvasFrameNavigation(){
 const frames=scoped('notes').filter(n=>n.canvasKind==='frame');
 return frames.length?`<label class="canvas-frame-navigation">Фреймы <select data-canvas-frame-jump aria-label="Перейти к фрейму"><option value="">Выберите фрейм</option>${frames.map(n=>option(n.id,canvasFrameLabel(n),'')).join('')}</select></label>`:'';
}
function canvasFrameArticle(n){
 const count=scoped('notes').filter(t=>t.canvasFrame===n.id).length;
 return `<article class="canvas-element canvas-frame" data-canvas-kind="frame" data-sticky="${e(n.id)}" style="left:${n.x}px;top:${n.y}px;width:${n.width}px;height:${n.height}px;border-color:${e(n.stroke)};background-color:${{mint:'#b6ceaa0a',violet:'#bfb2ce0a',peach:'#d9b4970a'}[n.color]}"><div class="sticky-handle" title="Переместить фрейм с содержимым">⠿</div><button class="canvas-frame-open" data-act="open" ${did(n.id)} aria-label="Открыть ${e(n.title)}">${e(n.title)} <small>· ${count}</small></button><button class="canvas-resize" aria-label="Изменить размер ${e(n.title)}" title="Изменить рамку">↘</button></article>`;
}
function canvasFocusFrame(id){
 const n=db.notes.find(n=>n.id===id&&n.folder===folder.id&&n.canvasKind==='frame'&&isActive(n)),el=$('.canvas-scroll');if(!n||!el)return;
 const zoom=Math.max(.15,Math.min(1.5,(el.clientWidth-64)/n.width,(el.clientHeight-64)/n.height));
 Object.assign(canvasState(),{zoom,x:n.x+n.width/2-el.clientWidth/zoom/2,y:n.y+n.height/2-el.clientHeight/zoom/2});paintCanvas();saveCanvasViewport();
}
function canvasFrameSelectionPlan(){
 const plan=canvasMovePlan(db,folder.id,[...canvasSelection().ids],canvasScope());
 if(!plan.length)throw Error('Выберите элементы доски.');return plan;
}
function canvasRenderedSize(n,el){if(!el)return canvasElementSize(n);if(n.canvasKind||n.canvasSizing)return {width:parseFloat(el.style.width)||n.width,height:parseFloat(el.style.height)||n.height};const style=getComputedStyle(el);return {width:parseFloat(style.width)||el.offsetWidth,height:parseFloat(style.height)||el.offsetHeight};}
function canvasFrameSizes(){return new Map(scoped('notes').map(n=>[n.id,canvasRenderedSize(n,document.querySelector('.canvas [data-sticky="'+n.id+'"]'))]));}
function canvasFrameMembersEditor(){
 const plan=canvasFrameSelectionPlan(),ids=new Set(plan.map(p=>p.id)),frames=scoped('notes').filter(n=>n.canvasKind==='frame'&&!ids.has(n.id));
 canvasFrameDraft={folderId:folder.id,plan,frames:new Map(frames.map(n=>[n.id,boardStamp(n)]))};
 const current=new Set(plan.map(p=>db.notes.find(n=>n.id===p.id).canvasFrame||''));
 modal('canvas-frame-members','Элементы фрейма',`<form id="canvas-frame-members-form"><p>Выбрано элементов: ${plan.length}. Состав задаётся явно; вложенные фреймы сохраняют своё содержимое.</p>${select('frameId','Фрейм',[['','Вне фрейма'],...frames.map(n=>[n.id,canvasFrameLabel(n)])],current.size===1?[...current][0]:'')}<p class="muted">Перемещение фрейма переносит его активное содержимое. Изменение рамки не масштабирует элементы.</p>${saveBar()}</form>`);
}
function canvasFrameDetail(n){
 if(n.canvasKind==='frame'){
  const members=db.notes.filter(t=>t.folder===n.folder&&t.canvasFrame===n.id&&isActive(t));
  return `<section class="detail-section"><h3>Содержимое фрейма · ${members.length}</h3>${linksHtml(members.map(t=>t.id))||'<p class="muted">Выберите элементы доски и нажмите «Во фрейм…».</p>'}${isActive(n)?`<button class="btn" data-canvas-frame-act="show" ${did(n.id)}>Показать на доске</button>`:''}</section>`;
 }
 if(!n.canvasFrame)return '';const frame=db.notes.find(t=>t.id===n.canvasFrame&&t.folder===n.folder&&t.canvasKind==='frame'&&isActive(t));
 return frame?`<section class="detail-section"><h3>Фрейм</h3>${linksHtml([frame.id])}</section>`:'<p class="muted">Фрейм недоступен. Элемент остаётся на доске; его можно назначить другому фрейму.</p>';
}
function initCanvasFrames(){
 document.addEventListener('change',ev=>{if(ev.target.matches('[data-canvas-frame-jump]')){canvasFocusFrame(ev.target.value);ev.target.value='';}});
 document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-canvas-frame-act]');if(!b)return;
  try{
   if(b.dataset.canvasFrameAct==='show'){const id=b.dataset.id;closeDialog();if(objectId)route('canvas',folder.id,'',true);canvasFocusFrame(id);return;}
   if(b.dataset.canvasFrameAct==='members'){canvasFrameMembersEditor();return;}
   if(b.dataset.canvasFrameAct==='from-selection'){const plan=canvasFrameSelectionPlan(),bounds=canvasFrameBounds(db,plan.map(p=>p.id),canvasFrameSizes());canvasElementEditor('frame','',{plan,bounds});}
  }catch(error){notify(error.message);}
 });
 document.addEventListener('submit',async ev=>{
  const form=ev.target;if(form.id!=='canvas-frame-members-form')return;ev.preventDefault();if(form.dataset.busy)return;form.dataset.busy='1';
  const draft=canvasFrameDraft,id=form.elements.frameId.value;
  try{if(await canvasTransaction(draft.folderId,d=>setCanvasFrameMembers(d,draft.plan,id,draft.frames.get(id)))){closeDialog();render();}}finally{delete form.dataset.busy;}
 });
}
