'use strict';
const canvasStates=new Map();
let stick=null,canvasPan=null,canvasFrame=0,canvasTime=0;
const canvasSaveTimers=new Map();
function canvasState(id=folder.id){if(!canvasStates.has(id))canvasStates.set(id,{...(db.folders.find(f=>f.id===id)?.canvasViewport||{x:0,y:0,zoom:1})});return canvasStates.get(id);}
function saveCanvasViewport(fid=folder.id){clearTimeout(canvasSaveTimers.get(fid));const camera={...canvasState(fid)};canvasSaveTimers.set(fid,setTimeout(()=>{canvasSaveTimers.delete(fid);alter(d=>{const f=d.folders.find(f=>f.id===fid);if(f)f.canvasViewport=camera;});},200));}
function resetCanvasState(){cancelCanvasInteraction(false);cancelCanvasLayout();cancelCanvasRotation(false);resetCanvasDrawing();for(const timer of canvasSaveTimers.values())clearTimeout(timer);canvasSaveTimers.clear();canvasStates.clear();canvasSelections.clear();canvasHistories.clear();canvasAlignmentStates.clear();canvasMarquee=null;stick=null;canvasPan=null;stopCanvasFrame();}
function canvasView(){
 const notes=canvasSceneNotes(db,folder.id);
 const dock=`<aside class="canvas-dock" aria-label="Инструменты доски"><div class="toolbar canvas-dock-heading"><div class="section-title">${icon('canvas',17)}<h2>Доска</h2><span class="quantity">${notes.length}</span></div>${canvasPaletteButton()+canvasIconButton('data-act="fields"','list','Поля')+canvasExchangeButton()}</div><div class="canvas-dock-body"><div class="canvas-create-tools" role="toolbar" aria-label="Создание и действия доски">${canvasCreateButtons()+canvasIconButton('data-act="newnote"','note','Заметка',false,'primary')}</div>${canvasFrameNavigation()}${canvasObjectTree()}${canvasDrawingSettings()}${canvasTransformControls()}<p class="canvas-dock-empty" ${canvasSelection().ids.size?'hidden':''}>Выберите объект на доске, чтобы изменить его размер и компоновку.</p></div></aside>`;
 return `<div class="canvas-workspace"><div class="canvas-scroll" tabindex="0" aria-label="Свободная доска"><div class="canvas">${notes.map(n=>n.canvasKind?canvasElementArticle(n):`<article class="sticky ${n.color} ${n.canvasSizing||n.canvasPadding?'has-canvas-sizing':''}" data-sticky="${n.id}" style="left:${n.x}px;top:${n.y}px;transform:rotate(${n.rotation||0}deg)${canvasAutoElementStyle(n)}">${canvasRotationHandle(n)}<div class="sticky-handle" title="Перетащить заметку">⠿</div><button data-act="open" ${did(n.id)}><h3>${e(variableTextFor(n.title,n.folder))}</h3><p>${e(variableTextFor(n.body,n.folder))}</p>${fieldSummary('note',n)}</button>${hasField('note','links')&&definitions(folder,'note').find(d=>d.id==='links').visible?linksHtml(n.links):''}</article>`).join('')}</div><div class="canvas-hint">Тяните для выделения · пробел — камера · двойной щелчок — правка</div><div class="canvas-controls">${canvasSnapButton()}<button data-canvas-act="out" class="btn" aria-label="Отдалить доску">−</button><span id="canvas-scale">100%</span><button data-canvas-act="in" class="btn" aria-label="Приблизить доску">+</button><button data-canvas-act="fit" class="btn">Вся доска</button><button data-canvas-act="home" class="btn">К началу</button></div></div>${dock}</div>`;
}
function paintCanvas(){
 const el=$('.canvas-scroll'),plane=el?.querySelector('.canvas');if(!plane)return;
 const c=canvasState(),step=18*c.zoom;
 plane.style.transform=`translate(${-c.x*c.zoom}px,${-c.y*c.zoom}px) scale(${c.zoom})`;
 el.style.backgroundSize=`${step}px ${step}px`;el.style.backgroundPosition=`${-c.x*c.zoom%step}px ${-c.y*c.zoom%step}px`;
 $('#canvas-scale').textContent=Math.round(c.zoom*100)+'%';
 paintCanvasSpacing();paintCanvasSnapGuides();
}
function canvasPoint(ev,world=true){
 const el=$('.canvas-scroll'),r=el.getBoundingClientRect(),scale=r.width/el.offsetWidth,c=canvasState();
 const p={x:(ev.clientX-r.left)/scale,y:(ev.clientY-r.top)/scale};
 return world?{x:c.x+p.x/c.zoom,y:c.y+p.y/c.zoom}:p;
}
function canvasNewPosition(fid){
 const el=$('.canvas-scroll'),c=canvasState(fid);
 if(el&&fid===folder.id)return {x:Math.round(c.x+(el.clientWidth/2-112)/c.zoom),y:Math.round(c.y+(el.clientHeight/2-65)/c.zoom)};
 return {x:c.x+50,y:c.y+50};
}
function canvasZoom(factor,ev){
 if(canvasStrokeGesture||canvasRotateGesture||canvasSpacingGesture)return;
 const c=canvasState(),el=$('.canvas-scroll');if(!el)return;
 const p=ev?canvasPoint(ev,false):{x:el.clientWidth/2,y:el.clientHeight/2},zoom=Math.max(.15,Math.min(3,c.zoom*factor));
 c.x+=p.x/c.zoom-p.x/zoom;c.y+=p.y/c.zoom-p.y/zoom;c.zoom=zoom;paintCanvas();
 saveCanvasViewport();
}
function canvasFit(){
 if(canvasSpacingGesture)return;
 const el=$('.canvas-scroll'),notes=canvasVisibleNotes(db,folder.id),c=canvasState();if(!el)return;
 if(!notes.length){Object.assign(c,{x:0,y:0,zoom:1});paintCanvas();saveCanvasViewport();return;}
 const sizes=canvasFrameSizes(),bounds=canvasUnionBounds(notes.map(n=>canvasElementBounds(db,n,sizes))),left=bounds.x,top=bounds.y,right=left+bounds.width,bottom=top+bounds.height;
 const zoom=Math.max(.15,Math.min(1.5,(el.clientWidth-100)/(right-left),(el.clientHeight-100)/(bottom-top)));
 Object.assign(c,{zoom,x:(left+right)/2-el.clientWidth/zoom/2,y:(top+bottom)/2-el.clientHeight/zoom/2});paintCanvas();saveCanvasViewport();
}
function moveSticky(){
 if(!stick||!$('.canvas-scroll'))return;
 const p=canvasPoint(stick.pointer);if(stick.resize){Object.assign(stick,canvasSnapResize(stick,p));Object.assign(stick.el.style,{left:stick.x+'px',top:stick.y+'px',width:stick.width+'px',height:stick.height+'px'});paintCanvasConnections();return;}stick.x=p.x-stick.dx;stick.y=p.y-stick.dy;if(stick.autoPlan){try{const preview={...db,notes:structuredClone(db.notes)},n=db.notes.find(n=>n.id===stick.id),size=canvasElementSize(n);reorderCanvasAuto(preview,stick.autoPlan,stick.id,{x:stick.x+size.width/2,y:stick.y+size.height/2});reflowCanvasLayouts(preview,canvasAutoMeasure);canvasApplyLayoutPreview(preview.notes.filter(n=>n.folder===stick.fid).map(n=>({id:n.id,x:n.x,y:n.y,...(n.canvasKind||n.canvasSizing?{width:n.width,height:n.height}:{})})));}catch{}return;}
 const origin=stick.members.find(p=>p.id===stick.id),snapped=canvasSnapMove(stick,stick.x-origin.x,stick.y-origin.y);stick.x=origin.x+snapped.dx;stick.y=origin.y+snapped.dy;stick.el.style.left=stick.x+'px';stick.el.style.top=stick.y+'px';if(stick.members){const origin=stick.members.find(p=>p.id===stick.id);for(const member of stick.members){const el=document.querySelector('.canvas [data-sticky="'+member.id+'"]');if(el){el.style.left=member.x+stick.x-origin.x+'px';el.style.top=member.y+stick.y-origin.y+'px';}}}paintCanvasConnections();
}
function stopCanvasFrame(){clearCanvasSnapGuides();cancelAnimationFrame(canvasFrame);canvasFrame=0;canvasTime=0;}
function scrollCanvasDrag(time){
 if(!stick){stopCanvasFrame();return;}
 const el=$('.canvas-scroll');if(!el||folder.id!==stick.fid){stick=null;stopCanvasFrame();return;}
 const r=el.getBoundingClientRect(),scale=r.width/el.offsetWidth,c=canvasState(),dt=canvasTime?Math.min(time-canvasTime,40):16;canvasTime=time;
 const speed=(v,a,b)=>v<a+45?-Math.min(1,(a+45-v)/45):v>b-45?Math.min(1,(v-b+45)/45):0;
 c.x+=speed(stick.pointer.clientX,r.left,r.right)*dt*.7/scale/c.zoom;c.y+=speed(stick.pointer.clientY,r.top,r.bottom)*dt*.7/scale/c.zoom;
 paintCanvas();moveSticky();canvasFrame=requestAnimationFrame(scrollCanvasDrag);
}
function initCanvas(){
 document.addEventListener('click',ev=>{const b=ev.target.closest('[data-canvas-act]');if(!b||canvasStrokeGesture||canvasRotateGesture||canvasSpacingGesture||stick)return;const a=b.dataset.canvasAct;if(a==='in'||a==='out')canvasZoom(a==='in'?1.2:1/1.2);if(a==='fit')canvasFit();if(a==='home'){Object.assign(canvasState(),{x:0,y:0,zoom:1});paintCanvas();saveCanvasViewport();}});
 document.addEventListener('wheel',ev=>{if(!ev.target.closest('.canvas-scroll')||ev.target.closest('.canvas-controls,.canvas-transform-tools'))return;ev.preventDefault();if(!canvasStrokeGesture&&!canvasRotateGesture&&!stick&&!canvasSelectGesture)canvasZoom(ev.deltaY>0?1/1.12:1.12,ev);},{passive:false});
 document.addEventListener('pointerdown',async ev=>{
  let viewport=ev.target.closest('.canvas-scroll');if(!viewport||![0,1].includes(ev.button)||ev.target.closest('.canvas-controls,.canvas-transform-tools'))return;
  if(canvasLayoutDraft||canvasAutoDraft||canvasLayoutSaving||canvasNudge){if(canvasNudge)await canvasFinishNudge();await canvasFinishLayoutDraft();viewport=document.querySelector('.canvas-scroll');if(!viewport)return;if(!canvasPointersDown.has(ev.pointerId)){const n=canvasPick(ev);if(n)canvasSelectObject(n.id,ev.shiftKey);return;}}
  if(canvasSpacingPointerDown(ev)||canvasInteractionPointerDown(ev)||canvasDrawPointerDown(ev)||canvasRotatePointerDown(ev))return;
  const handle=ev.target.closest('.canvas-resize');
  if(handle){const el=handle.parentElement,p=canvasPoint(ev),record=db.notes.find(n=>n.id===el.dataset.sticky);stick={el,id:record.id,fid:folder.id,pointerId:ev.pointerId,dx:p.x-record.x,dy:p.y-record.y,x:record.x,y:record.y,pointer:{clientX:ev.clientX,clientY:ev.clientY,altKey:ev.altKey},expected:boardStamp(record),autoPlan:record.canvasLayout?makeCanvasAutoPlan(db,record.id):canvasAutoParent(db,record)?makeCanvasAutoPlan(db,record.canvasFrame):null,resize:true,width:record.width,height:record.height,original:{x:record.x,y:record.y,width:record.width,height:record.height,rotation:record.rotation||0}};const center={x:record.x+record.width/2,y:record.y+record.height/2},edge=canvasRotatePoint({x:record.x+record.width,y:record.y+record.height},center,record.rotation||0);stick.grip={x:p.x-edge.x,y:p.y-edge.y};canvasSnapStart(stick);canvasFrame=requestAnimationFrame(scrollCanvasDrag);viewport.setPointerCapture(ev.pointerId);viewport.focus({preventScroll:true});ev.preventDefault();return;}
  canvasToolsPointerDown(ev);
 });
 document.addEventListener('pointermove',ev=>{
  if(canvasSpacingPointerMove(ev))return;
  if(canvasPan){if(ev.pointerId!==canvasPan.pointerId)return;if(view!=='canvas'||folder.id!==canvasPan.fid||!canvasPan.viewport.isConnected){cancelCanvasInteraction();return;}const p=canvasPoint(ev,false),c=canvasState(),o=canvasPan.origin;c.x=o.x-(p.x-canvasPan.point.x)/o.zoom;c.y=o.y-(p.y-canvasPan.point.y)/o.zoom;paintCanvas();return;}
  if(canvasDrawPointerMove(ev)||canvasRotatePointerMove(ev)||canvasInteractionPointerMove(ev)||canvasToolsPointerMove(ev))return;
  if(stick&&stick.pointerId===ev.pointerId){stick.pointer={clientX:ev.clientX,clientY:ev.clientY,altKey:ev.altKey};moveSticky();}
 });
 document.addEventListener('pointerup',async ev=>{
  if(await canvasSpacingPointerUp(ev))return;
  if(canvasPan){if(canvasPan.pointerId===ev.pointerId){saveCanvasViewport(canvasPan.fid);canvasPan=null;}return;}
  if(await canvasDrawPointerUp(ev)||await canvasRotatePointerUp(ev)||canvasInteractionPointerUp(ev)||canvasToolsPointerUp(ev))return;
  if(!stick||stick.pointerId!==ev.pointerId)return;const s=stick;stick=null;stopCanvasFrame();clearTimeout(canvasSaveTimers.get(s.fid));canvasSaveTimers.delete(s.fid);
  canvasLayoutSaving=true;canvasLayoutSavePromise=(async()=>{try{return await canvasTransaction(s.fid,d=>{const n=d.notes.find(n=>n.id===s.id&&n.folder===s.fid);requireActive(n);if(s.snap)validateCanvasSnapPlan(d,s.snap.plan,s.snap.keys);if(boardStamp(n)!==s.expected)throw Error('Элемент изменён в другой вкладке. Повторите перемещение.');if(s.resize){if(s.autoPlan)validateCanvasAutoPlan(d,s.autoPlan);Object.assign(n,{x:s.x,y:s.y,width:s.width,height:s.height});if(n.canvasSizing)for(const axis of ['width','height'])if(Math.abs(s[axis]-s.original[axis])>.00001)n.canvasSizing[axis]='fixed';}else if(s.autoPlan){const size=canvasElementSize(n);reorderCanvasAuto(d,s.autoPlan,s.id,{x:s.x+size.width/2,y:s.y+size.height/2});}else{const origin=s.members.find(p=>p.id===s.id);moveCanvasBatch(d,s.members,s.x-origin.x,s.y-origin.y);}const f=d.folders.find(f=>f.id===s.fid);if(f)f.canvasViewport={...canvasState(s.fid)};});}finally{canvasLayoutSaving=false;canvasLayoutSavePromise=null;render();}})();await canvasLayoutSavePromise;
 });
 document.addEventListener('pointercancel',ev=>{canvasDrawPointerCancel(ev);canvasRotatePointerCancel(ev);if([canvasSelectGesture,stick,canvasPan,canvasMarquee].some(g=>g?.pointerId===ev.pointerId))cancelCanvasInteraction();});
}
