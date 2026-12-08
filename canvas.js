'use strict';
const canvasStates=new Map();
let stick=null,canvasPan=null,canvasFrame=0,canvasTime=0;
const canvasSaveTimers=new Map();
function canvasState(id=folder.id){if(!canvasStates.has(id))canvasStates.set(id,{...(db.folders.find(f=>f.id===id)?.canvasViewport||{x:0,y:0,zoom:1})});return canvasStates.get(id);}
function saveCanvasViewport(fid=folder.id){clearTimeout(canvasSaveTimers.get(fid));const camera={...canvasState(fid)};canvasSaveTimers.set(fid,setTimeout(()=>{canvasSaveTimers.delete(fid);alter(d=>{const f=d.folders.find(f=>f.id===fid);if(f)f.canvasViewport=camera;});},200));}
function resetCanvasState(){for(const timer of canvasSaveTimers.values())clearTimeout(timer);canvasSaveTimers.clear();canvasStates.clear();stick=null;canvasPan=null;stopCanvasFrame();}
function canvasView(){
 const notes=scoped('notes');
 return heading('Доска',btn('newnote','plus','Заметка','primary'),'canvas',notes.length)+`<div class="canvas-scroll" aria-label="Свободная доска"><div class="canvas">${notes.map(n=>`<article class="sticky ${n.color}" data-sticky="${n.id}" style="left:${n.x}px;top:${n.y}px"><div class="sticky-handle" title="Перетащить заметку">⠿</div><button data-act="open" ${did(n.id)}><h3>${e(n.title)}</h3><p>${e(n.body)}</p>${fieldSummary('note',n)}</button>${hasField('note','links')&&definitions(folder,'note').find(d=>d.id==='links').visible?linksHtml(n.links):''}</article>`).join('')}</div><div class="canvas-hint">Тяните фон для перемещения · колесо — масштаб</div><div class="canvas-controls"><button data-canvas-act="out" class="btn" aria-label="Отдалить доску">−</button><span id="canvas-scale">100%</span><button data-canvas-act="in" class="btn" aria-label="Приблизить доску">+</button><button data-canvas-act="fit" class="btn">Все заметки</button><button data-canvas-act="home" class="btn">К началу</button></div></div>`;
}
function paintCanvas(){
 const el=$('.canvas-scroll'),plane=el?.querySelector('.canvas');if(!plane)return;
 const c=canvasState(),step=18*c.zoom;
 plane.style.transform=`translate(${-c.x*c.zoom}px,${-c.y*c.zoom}px) scale(${c.zoom})`;
 el.style.backgroundSize=`${step}px ${step}px`;el.style.backgroundPosition=`${-c.x*c.zoom%step}px ${-c.y*c.zoom%step}px`;
 $('#canvas-scale').textContent=Math.round(c.zoom*100)+'%';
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
 const c=canvasState(),el=$('.canvas-scroll');if(!el)return;
 const p=ev?canvasPoint(ev,false):{x:el.clientWidth/2,y:el.clientHeight/2},zoom=Math.max(.15,Math.min(3,c.zoom*factor));
 c.x+=p.x/c.zoom-p.x/zoom;c.y+=p.y/c.zoom-p.y/zoom;c.zoom=zoom;paintCanvas();
 saveCanvasViewport();
}
function canvasFit(){
 const el=$('.canvas-scroll'),notes=scoped('notes'),c=canvasState();if(!el)return;
 if(!notes.length){Object.assign(c,{x:0,y:0,zoom:1});paintCanvas();saveCanvasViewport();return;}
 const left=Math.min(...notes.map(n=>n.x)),top=Math.min(...notes.map(n=>n.y));
 const right=Math.max(...notes.map(n=>n.x+225)),bottom=Math.max(...notes.map(n=>n.y+(el.querySelector(`[data-sticky="${n.id}"]`)?.offsetHeight||160)));
 const zoom=Math.max(.15,Math.min(1.5,(el.clientWidth-100)/(right-left),(el.clientHeight-100)/(bottom-top)));
 Object.assign(c,{zoom,x:(left+right)/2-el.clientWidth/zoom/2,y:(top+bottom)/2-el.clientHeight/zoom/2});paintCanvas();saveCanvasViewport();
}
function moveSticky(){
 if(!stick||!$('.canvas-scroll'))return;
 const p=canvasPoint(stick.pointer);stick.x=p.x-stick.dx;stick.y=p.y-stick.dy;
 stick.el.style.left=stick.x+'px';stick.el.style.top=stick.y+'px';
}
function stopCanvasFrame(){cancelAnimationFrame(canvasFrame);canvasFrame=0;canvasTime=0;}
function scrollCanvasDrag(time){
 if(!stick){stopCanvasFrame();return;}
 const el=$('.canvas-scroll');if(!el||folder.id!==stick.fid){stick=null;stopCanvasFrame();return;}
 const r=el.getBoundingClientRect(),scale=r.width/el.offsetWidth,c=canvasState(),dt=canvasTime?Math.min(time-canvasTime,40):16;canvasTime=time;
 const speed=(v,a,b)=>v<a+45?-Math.min(1,(a+45-v)/45):v>b-45?Math.min(1,(v-b+45)/45):0;
 c.x+=speed(stick.pointer.clientX,r.left,r.right)*dt*.7/scale/c.zoom;c.y+=speed(stick.pointer.clientY,r.top,r.bottom)*dt*.7/scale/c.zoom;
 paintCanvas();moveSticky();canvasFrame=requestAnimationFrame(scrollCanvasDrag);
}
function initCanvas(){
 document.addEventListener('click',ev=>{const b=ev.target.closest('[data-canvas-act]');if(!b)return;const a=b.dataset.canvasAct;if(a==='in'||a==='out')canvasZoom(a==='in'?1.2:1/1.2);if(a==='fit')canvasFit();if(a==='home'){Object.assign(canvasState(),{x:0,y:0,zoom:1});paintCanvas();saveCanvasViewport();}});
 document.addEventListener('wheel',ev=>{if(!ev.target.closest('.canvas-scroll')||ev.target.closest('.canvas-controls'))return;ev.preventDefault();canvasZoom(ev.deltaY>0?1/1.12:1.12,ev);},{passive:false});
 document.addEventListener('pointerdown',ev=>{
  const viewport=ev.target.closest('.canvas-scroll');if(!viewport||ev.button!==0||ev.target.closest('.canvas-controls'))return;
  const handle=ev.target.closest('.sticky-handle');
  if(handle){const el=handle.parentElement,p=canvasPoint(ev);stick={el,id:el.dataset.sticky,fid:folder.id,dx:p.x-el.offsetLeft,dy:p.y-el.offsetTop,x:el.offsetLeft,y:el.offsetTop,pointer:{clientX:ev.clientX,clientY:ev.clientY}};canvasFrame=requestAnimationFrame(scrollCanvasDrag);}
  else{if(ev.target.closest('.sticky'))return;canvasPan={fid:folder.id,point:canvasPoint(ev,false),origin:{...canvasState()}};}
  viewport.setPointerCapture(ev.pointerId);ev.preventDefault();
 });
 document.addEventListener('pointermove',ev=>{
  if(stick){stick.pointer={clientX:ev.clientX,clientY:ev.clientY};moveSticky();}
  if(canvasPan){if(!$('.canvas-scroll')||folder.id!==canvasPan.fid){canvasPan=null;return;}const p=canvasPoint(ev,false),c=canvasState(),o=canvasPan.origin;c.x=o.x-(p.x-canvasPan.point.x)/o.zoom;c.y=o.y-(p.y-canvasPan.point.y)/o.zoom;paintCanvas();}
 });
 document.addEventListener('pointerup',async()=>{
  if(canvasPan)saveCanvasViewport(canvasPan.fid);canvasPan=null;if(!stick)return;const s=stick;stick=null;stopCanvasFrame();
  clearTimeout(canvasSaveTimers.get(s.fid));canvasSaveTimers.delete(s.fid);
  await alter(d=>{const n=d.notes.find(n=>n.id===s.id&&n.folder===s.fid);if(n)Object.assign(requireActive(n),{x:Math.round(s.x),y:Math.round(s.y)});const f=d.folders.find(f=>f.id===s.fid);if(f)f.canvasViewport={...canvasState(s.fid)};});render();
 });
 document.addEventListener('pointercancel',()=>{canvasPan=null;if(stick){stick=null;stopCanvasFrame();render();}});
}
