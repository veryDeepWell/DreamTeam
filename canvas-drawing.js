'use strict';
const canvasDrawingMode={folderId:'',kind:'',stroke:'#c3ed89',strokeWidth:3};
let canvasStrokeGesture=null,canvasStrokePending=null,canvasStrokeSaving=false;
function canvasDrawingTool(){return view==='canvas'&&folder?.id===canvasDrawingMode.folderId?canvasDrawingMode.kind:'';}
function canvasDrawingButtons(){
 const kind=canvasDrawingTool();return [['line','Линия'],['draw','Карандаш']].map(([key,title])=>canvasIconButton(`data-canvas-draw="${key}" aria-pressed="${kind===key}"`,key==='draw'?'pencil':'line',title,false,kind===key?'filtered':'')).join('');
}
function canvasDrawingSettings(){
 if(!canvasDrawingTool()&&!canvasStrokePending)return '';
 const pending=canvasStrokePending,where=pending&&db.folders.find(f=>f.id===pending.folderId);
 return `<div class="canvas-drawing-settings"><span>${(canvasDrawingTool()||pending?.record.canvasKind)==='line'?'Прямая линия':'Карандаш'}</span><label>Цвет <input type="color" data-canvas-ink="stroke" aria-label="Цвет рисования" value="${e(canvasDrawingMode.stroke)}"></label><label>Толщина <select data-canvas-ink="strokeWidth" aria-label="Толщина рисования">${[1,2,3,4,8,12,20].map(v=>option(String(v),String(v)+' px',String(canvasDrawingMode.strokeWidth))).join('')}</select></label><button class="btn" data-canvas-draw="">Завершить</button>${pending?`<span role="status">Штрих не сохранён${where&&where.id!==folder.id?' · '+e(where.title):''}.</span><button class="btn" data-canvas-draw-act="retry" ${canvasStrokeSaving?'disabled':''}>${canvasStrokeSaving?'Сохранение…':'Повторить сохранение'}</button><button class="btn" data-canvas-draw-act="discard" ${canvasStrokeSaving?'disabled':''}>Отбросить</button>`:'<small>Тяните по доске · Esc отменяет штрих</small>'}</div>`;
}
function cancelCanvasStroke(){
 const gesture=canvasStrokeGesture;canvasStrokeGesture=null;
 if(gesture?.viewport.hasPointerCapture(gesture.pointerId))gesture.viewport.releasePointerCapture(gesture.pointerId);
 document.querySelector('.canvas-draw-preview')?.remove();
}
function resetCanvasDrawing(){cancelCanvasStroke();canvasDrawingMode.kind='';canvasDrawingMode.folderId='';canvasStrokePending=null;}
function paintCanvasDrawing(){
 const viewport=$('.canvas-scroll');if(!viewport)return;viewport.classList.toggle('is-drawing',Boolean(canvasDrawingTool()));
 if(canvasStrokeGesture&&(canvasStrokeGesture.folderId!==folder.id||!canvasStrokeGesture.viewport.isConnected))cancelCanvasStroke();
 const pending=canvasStrokePending;
 if(pending&&pending.folderId===folder.id&&!canvasStrokeGesture){
  document.querySelector('.canvas-draw-preview')?.remove();const n=pending.record,el=document.createElement('div');el.className='canvas-draw-preview';Object.assign(el.style,{left:n.x+'px',top:n.y+'px',width:n.width+'px',height:n.height+'px'});el.innerHTML=canvasElementVisual(n);$('.canvas').append(el);
 }
}
function paintCanvasStroke(){
 const gesture=canvasStrokeGesture;if(!gesture||view!=='canvas'||folder.id!==gesture.folderId){cancelCanvasStroke();return;}
 let preview=document.querySelector('.canvas-draw-preview');
 if(!preview){preview=document.createElement('div');preview.className='canvas-draw-preview';$('.canvas').append(preview);}
 preview.innerHTML=`<svg width="1" height="1" aria-hidden="true" style="overflow:visible"><polyline points="${gesture.points.map(p=>p.x+','+p.y).join(' ')}" fill="none" stroke="${e(gesture.stroke)}" stroke-width="${gesture.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function canvasDrawPointerDown(ev){
 const kind=canvasDrawingTool();if(!kind)return false;
 if(canvasStrokeGesture||canvasStrokeSaving||ev.isPrimary===false)return true;
 if(canvasStrokePending){notify('Сначала сохраните или отбросьте незаписанный штрих.');return true;}
 const viewport=ev.target.closest('.canvas-scroll');if(!viewport||ev.target.closest('.canvas-controls'))return false;
 viewport.focus({preventScroll:true});const point=canvasPoint(ev);canvasStrokeGesture={folderId:folder.id,pointerId:ev.pointerId,viewport,kind,stroke:canvasDrawingMode.stroke,strokeWidth:canvasDrawingMode.strokeWidth,points:[point,{...point}]};
 viewport.setPointerCapture(ev.pointerId);ev.preventDefault();paintCanvasStroke();return true;
}
function canvasDrawPointerMove(ev,final=false){
 const gesture=canvasStrokeGesture;if(!gesture)return false;if(gesture.pointerId!==ev.pointerId)return true;
 if(view!=='canvas'||folder.id!==gesture.folderId){cancelCanvasStroke();return true;}
 const events=final?[ev]:(ev.getCoalescedEvents?.().length?ev.getCoalescedEvents():[ev]);
 for(const event of events){const point=canvasPoint(event),last=gesture.points.at(-1);
  if(gesture.kind==='line')gesture.points[1]=point;
  else if(final||Math.hypot(point.x-last.x,point.y-last.y)*canvasState().zoom>=1){gesture.points.push(point);if(gesture.points.length>2048){const end=gesture.points.at(-1);gesture.points=gesture.points.filter((_,i)=>i%2===0);if(gesture.points.at(-1)!==end)gesture.points.push(end);}}
 }
 paintCanvasStroke();ev.preventDefault();return true;
}
async function commitCanvasStrokePending(){
 const pending=canvasStrokePending;if(!pending||canvasStrokeSaving)return;
 canvasStrokeSaving=true;render();
 try{
  if(await canvasTransaction(pending.folderId,d=>{const current=lookup(d,pending.record.id);if(current&&boardStamp(current.item)===boardStamp(pending.record))return;commitCanvasElement(d,pending.record);})){if(canvasStrokePending===pending)canvasStrokePending=null;if(pending.failed)notify('Штрих сохранён.');}else pending.failed=true;
 }finally{canvasStrokeSaving=false;render();}
}
async function canvasDrawPointerUp(ev){
 const gesture=canvasStrokeGesture;if(!gesture)return Boolean(canvasDrawingTool());if(ev.pointerId!==gesture.pointerId)return true;
 if(view!=='canvas'||folder.id!==gesture.folderId){cancelCanvasStroke();return true;}
 canvasDrawPointerMove(ev,true);cancelCanvasStroke();
 try{const record=canvasStrokeRecord({id:uid(),folder:gesture.folderId,kind:gesture.kind,stroke:gesture.stroke,strokeWidth:gesture.strokeWidth},gesture.points);if(record){Object.assign(record,canvasNewMembership());canvasStrokePending={record,folderId:gesture.folderId};await commitCanvasStrokePending();}}
 catch(error){notify(error.message);render();}return true;
}
function canvasDrawPointerCancel(ev){if(canvasStrokeGesture?.pointerId===ev.pointerId)cancelCanvasStroke();}
function canvasSetDrawingTool(kind){if(canvasStrokeSaving)return;cancelCanvasStroke();canvasDrawingMode.kind=canvasDrawingTool()===kind?'':kind;canvasDrawingMode.folderId=folder.id;canvasInteraction.tool='select';const selection=canvasSelection();selection.mode=false;selection.ids.clear();render();}
function initCanvasDrawing(){
 document.addEventListener('click',async ev=>{
  const tool=ev.target.closest('[data-canvas-draw]');if(tool){canvasSetDrawingTool(tool.dataset.canvasDraw);return;}
  const action=ev.target.closest('[data-canvas-draw-act]');if(!action||canvasStrokeSaving)return;
  if(action.dataset.canvasDrawAct==='retry')await commitCanvasStrokePending();else{canvasStrokePending=null;render();}
 });
 document.addEventListener('change',ev=>{const key=ev.target.dataset.canvasInk;if(key==='stroke'&&/^#[a-fA-F0-9]{6}$/.test(ev.target.value))canvasDrawingMode.stroke=ev.target.value;if(key==='strokeWidth'&&[1,2,3,4,8,12,20].includes(Number(ev.target.value)))canvasDrawingMode.strokeWidth=Number(ev.target.value);});
 document.addEventListener('keydown',ev=>{
  if(view!=='canvas'||dlg.open||ev.key!=='Escape'||ev.target.closest('input,textarea,select,[contenteditable=true]'))return;
  if(canvasStrokeSaving)return;ev.preventDefault();
  if(canvasStrokeGesture)cancelCanvasStroke();else if(canvasStrokePending){canvasStrokePending=null;render();}else if(canvasDrawingTool()){canvasDrawingMode.kind='';render();}
 });
 document.addEventListener('lostpointercapture',canvasDrawPointerCancel);
 document.addEventListener('click',ev=>{if(canvasDrawingTool()&&ev.target.closest('.canvas-scroll')&&!ev.target.closest('.canvas-controls')){ev.preventDefault();ev.stopImmediatePropagation();}},true);
}
