'use strict';
const canvasPointersDown=new Set();
const canvasInteraction={tool:'select',space:false};let canvasSelectGesture=null,canvasNudge=null;
function canvasPick(ev){const point=canvasPoint(ev),sizes=canvasFrameSizes(),notes=canvasSceneNotes(db,folder.id).filter(n=>canvasNoteInScope(n)&&!canvasEffectiveFlag(db,n,'locked')),viewport=$('.canvas-scroll'),scale=viewport.getBoundingClientRect().width/viewport.offsetWidth,tolerance=6/(canvasState().zoom*scale);return notes.reverse().find(n=>canvasHitTest(db,n,point,sizes,tolerance));}
function canvasRefreshSelection(){if(canvasLayoutHover){canvasLayoutHover=null;canvasRestoreLayoutPreview();}paintCanvasTools();paintCanvasLayout();}
function canvasSelectObject(id,additive=false){const s=canvasSelection(),ids=canvasMovePlan(db,folder.id,[id],s.groupId||'').filter(p=>!canvasEffectiveFlag(db,db.notes.find(n=>n.id===p.id),'hidden')).map(p=>p.id),remove=additive&&ids.every(key=>s.ids.has(key));if(!additive)s.ids.clear();for(const key of ids)remove?s.ids.delete(key):s.ids.add(key);canvasRefreshSelection();return !remove;}
function canvasTranslationAllowed(plan){canvasAssertUnlocked(db,plan.map(p=>p.id));const ids=new Set(plan.map(p=>p.id));for(const p of plan){const n=db.notes.find(n=>n.id===p.id);if(n.canvasKind==='arrow'&&[n.arrowFrom,n.arrowTo].some(a=>a&&!ids.has(a.id)))throw Error('Для переноса выберите привязанную стрелку вместе с её целями или отвяжите концы.');}}
function canvasInteractionPointerDown(ev){
 const viewport=ev.target.closest('.canvas-scroll');if(!viewport||ev.target.closest('.canvas-controls,.canvas-transform-tools'))return false;
 if(ev.isPrimary===false)return true;
 if(ev.button===1||canvasInteraction.space||canvasInteraction.tool==='pan'){canvasPan={fid:folder.id,pointerId:ev.pointerId,viewport,point:canvasPoint(ev,false),origin:{...canvasState()}};viewport.setPointerCapture(ev.pointerId);viewport.focus({preventScroll:true});ev.preventDefault();return true;}
 if(canvasDrawingTool()||ev.target.closest('.canvas-resize,[data-canvas-rotate],[data-canvas-pick]'))return false;
 if(canvasStrokeSaving||canvasLayoutSaving||ev.isPrimary===false)return true;
 const handle=ev.target.closest('.sticky-handle'),n=handle?db.notes.find(n=>n.id===handle.parentElement.dataset.sticky&&isActive(n)):canvasPick(ev);if(!n)return false;
 const s=canvasSelection(),wasSelected=s.ids.has(n.id),unit=canvasMovePlan(db,folder.id,[n.id],canvasScope());let collapse=false;
 if(ev.shiftKey){if(!canvasSelectObject(n.id,true)){ev.preventDefault();return true;}}else if(!wasSelected)canvasSelectObject(n.id);else collapse=s.ids.size>unit.length;
 canvasSelectGesture={pointerId:ev.pointerId,viewport,folderId:folder.id,start:{x:ev.clientX,y:ev.clientY},point:canvasPoint(ev),record:structuredClone(n),plan:canvasExpandedSelection(n.id),autoPlan:canvasAutoParent(db,n)?makeCanvasAutoPlan(db,n.canvasFrame):null,collapse};viewport.setPointerCapture(ev.pointerId);viewport.focus({preventScroll:true});ev.preventDefault();return true;
}
function canvasInteractionPointerMove(ev){
 const g=canvasSelectGesture;if(!g)return false;if(g.pointerId!==ev.pointerId)return true;
 if(view!=='canvas'||folder.id!==g.folderId||!g.viewport.isConnected){cancelCanvasInteraction();return true;}
 if(Math.hypot(ev.clientX-g.start.x,ev.clientY-g.start.y)<4)return true;
 try{const ids=new Set(g.plan.map(p=>p.id));if(g.autoPlan&&ids.has(g.autoPlan.frameId))g.autoPlan=null;if(g.autoPlan&&g.plan.length>canvasMovePlan(db,g.folderId,[g.record.id],canvasScope()).length)throw Error('Для перестановки выберите один элемент или одну связанную группу.');if(!g.autoPlan)canvasTranslationAllowed(g.plan);const n=g.record;stick={el:document.querySelector('.canvas [data-sticky="'+n.id+'"]'),id:n.id,fid:g.folderId,pointerId:g.pointerId,dx:g.point.x-n.x,dy:g.point.y-n.y,x:n.x,y:n.y,pointer:{clientX:ev.clientX,clientY:ev.clientY,altKey:ev.altKey},expected:boardStamp(n),resize:false,members:g.plan,autoPlan:g.autoPlan};canvasSelectGesture=null;canvasSnapStart(stick);canvasFrame=requestAnimationFrame(scrollCanvasDrag);return false;}catch(error){canvasSelectGesture=null;notify(error.message);return true;}
}
function canvasInteractionPointerUp(ev){const g=canvasSelectGesture;if(!g)return false;if(g.pointerId!==ev.pointerId)return true;canvasSelectGesture=null;if(g.collapse)canvasSelectObject(g.record.id);return true;}
function cancelCanvasInteraction(repaint=true){
 const spacing=Boolean(canvasSpacingGesture||canvasTreeGesture);cancelCanvasSpacing(false);cancelCanvasTree(false);
 const changed=Boolean(spacing||canvasSelectGesture||stick||canvasPan||canvasMarquee||canvasNudge);canvasSelectGesture=null;stick=null;stopCanvasFrame();if(canvasPan){Object.assign(canvasState(canvasPan.fid),canvasPan.origin);canvasPan=null;}canvasMarquee=null;canvasNudge=null;canvasTransformPreview.clear();document.querySelector('.canvas-marquee')?.remove();if(changed&&repaint)render();
}
function canvasOpenSelected(){if(canvasEnterSelectedGroup())return;const ids=[...canvasSelection().ids],n=db.notes.find(n=>ids.includes(n.id)&&n.canvasKind==='frame')||db.notes.find(n=>n.id===ids[0]);if(n)editor('note',n.id);}
function canvasPaintTranslation(plan,dx,dy){canvasTransformPreview.clear();for(const p of plan){const patch={id:p.id,x:p.x+dx,y:p.y+dy};canvasTransformPreview.set(p.id,patch);const el=document.querySelector('.canvas [data-sticky="'+p.id+'"]');if(el)Object.assign(el.style,{left:patch.x+'px',top:patch.y+'px'});}paintCanvasConnections();}
async function canvasFinishNudge(){const nudge=canvasNudge;if(!nudge)return;canvasNudge=null;canvasTransformPreview.clear();await canvasTransaction(nudge.folderId,d=>moveCanvasBatch(d,nudge.plan,nudge.dx,nudge.dy));render();}
function initCanvasSelection(){
 document.addEventListener('pointerdown',ev=>canvasPointersDown.add(ev.pointerId),true);document.addEventListener('pointerup',ev=>canvasPointersDown.delete(ev.pointerId),true);document.addEventListener('pointercancel',ev=>canvasPointersDown.delete(ev.pointerId),true);
 document.addEventListener('click',ev=>{if(view!=='canvas'||dlg.open||!ev.target.closest('.canvas-scroll')||ev.target.closest('.canvas-controls,.canvas-transform-tools,[data-canvas-pick],[data-canvas-rotate],.canvas-resize,[data-canvas-spacing]'))return;ev.preventDefault();ev.stopImmediatePropagation();},true);
 document.addEventListener('dblclick',ev=>{if(view!=='canvas'||dlg.open||canvasDrawingTool()||canvasInteraction.tool==='pan'||ev.target.closest('.canvas-controls,.canvas-transform-tools,[data-canvas-pick],[data-canvas-rotate],.canvas-resize,[data-canvas-spacing]'))return;if(!ev.target.closest('.canvas-scroll'))return;const n=canvasPick(ev);if(n){ev.preventDefault();ev.stopImmediatePropagation();if(!canvasEnterSelectedGroup(n))editor('note',n.id);}},true);
 document.addEventListener('keydown',ev=>{
  if(view!=='canvas'||dlg.open||ev.target.closest('input,textarea,select,[contenteditable=true]'))return;
  if(ev.code==='Space'&&!ev.target.closest('[data-canvas-pick]')){ev.preventDefault();canvasInteraction.space=true;$('.canvas-scroll')?.classList.add('is-panning');return;}
  if(ev.key==='Escape'){if(canvasRotateGesture||canvasStrokeGesture||canvasSpacingGesture||canvasLayoutDraft||canvasAutoDraft)return;if(canvasSelectGesture||stick||canvasPan||canvasMarquee||canvasNudge){ev.preventDefault();cancelCanvasInteraction();}else if(!canvasDrawingTool()){if(canvasLeaveGroup()){ev.preventDefault();return;}canvasSelection().ids.clear();canvasRefreshSelection();}return;}
  if(ev.key==='Enter'){const object=ev.target.closest('.canvas-element-open,.canvas-frame-open,.sticky>button[data-act="open"]');if(object){ev.preventDefault();canvasSelectObject(object.dataset.id);if(!canvasEnterSelectedGroup(db.notes.find(n=>n.id===object.dataset.id)))editor('note',object.dataset.id);}else if(!ev.target.closest('button')){ev.preventDefault();canvasOpenSelected();}return;}
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(directions[ev.key]&&canvasSelection().ids.size&&!canvasDrawingTool()&&!canvasStrokeSaving&&!canvasLayoutSaving&&!stick&&!canvasSelectGesture&&!canvasPan&&!canvasRotateGesture&&!canvasStrokeGesture&&!canvasSpacingGesture){ev.preventDefault();try{if(!canvasNudge){const plan=canvasMovePlan(db,folder.id,[...canvasSelection().ids],canvasScope());canvasAssertFreeTransform(db,plan);canvasTranslationAllowed(plan);canvasNudge={folderId:folder.id,plan,dx:0,dy:0,keys:new Set()};}canvasNudge.keys.add(ev.key);const [x,y]=directions[ev.key],step=ev.shiftKey?10:1;canvasNudge.dx+=x*step;canvasNudge.dy+=y*step;canvasPaintTranslation(canvasNudge.plan,canvasNudge.dx,canvasNudge.dy);}catch(error){notify(error.message);}return;}
  if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='g'){ev.preventDefault();canvasGroupSelected(!ev.shiftKey);}
 });
 document.addEventListener('keyup',ev=>{if(ev.code==='Space'){canvasInteraction.space=false;$('.canvas-scroll')?.classList.remove('is-panning');}if(canvasNudge?.keys.has(ev.key)){canvasNudge.keys.delete(ev.key);if(!canvasNudge.keys.size)canvasFinishNudge();}});
 document.addEventListener('lostpointercapture',ev=>{if(canvasSelectGesture?.pointerId===ev.pointerId)canvasSelectGesture=null;});
 window.addEventListener('blur',()=>{canvasInteraction.space=false;if(canvasSelectGesture||stick||canvasPan||canvasMarquee||canvasNudge)cancelCanvasInteraction();});
}
