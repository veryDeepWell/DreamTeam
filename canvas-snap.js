'use strict';
let canvasSnapEnabled=true,canvasSnapGuides=[],canvasSnapAltActive=false;
function canvasSnapButton(){return `<button type="button" class="btn canvas-snap-toggle" data-canvas-snap-toggle aria-pressed="${canvasSnapEnabled}" aria-label="Привязки к направляющим" title="Привязки к направляющим · Alt — временно отключить">${icon('magnet',16)}</button>`;}
function clearCanvasSnapGuides(){canvasSnapGuides=[];document.querySelector('.canvas-snap-layer')?.remove();}
function canvasSnapStart(gesture){
 if(gesture.autoPlan&&!gesture.resize||gesture.resize&&canvasAutoParent(db,db.notes.find(n=>n.id===gesture.id)))return;
 const sizes=canvasFrameSizes(),members=gesture.members||canvasMovePlan(db,folder.id,[gesture.id],canvasScope()),bounds=canvasUnionBounds(members.map(p=>canvasElementBounds(db,db.notes.find(n=>n.id===p.id),sizes)));
 gesture.snap={plan:makeCanvasSnapPlan(db,folder.id,members,sizes,canvasScope()),bounds,keys:[]};
}
function canvasSnapReferences(plan){const viewport=$('.canvas-scroll'),camera=canvasState(),area={x:camera.x,y:camera.y,width:viewport.clientWidth/camera.zoom,height:viewport.clientHeight/camera.zoom};return plan.refs.filter(r=>r.bounds.x+r.bounds.width>=area.x&&r.bounds.y+r.bounds.height>=area.y&&r.bounds.x<=area.x+area.width&&r.bounds.y<=area.y+area.height);}
function canvasSnapTolerance(){const viewport=$('.canvas-scroll');return 6/(canvasState().zoom*viewport.getBoundingClientRect().width/viewport.offsetWidth);}
function canvasSnapMove(gesture,dx,dy){
 const snap=gesture.snap;if(!snap||!canvasSnapEnabled||gesture.pointer.altKey){if(snap)snap.keys=[];clearCanvasSnapGuides();return {dx,dy};}
 const result=canvasSnapTranslation(snap.bounds,canvasSnapReferences(snap.plan),dx,dy,canvasSnapTolerance());snap.keys=result.keys;canvasSnapGuides=result.guides;paintCanvasSnapGuides();return result;
}
function canvasSnapResize(gesture,point){
 const geometry=canvasResizeGeometry(gesture.original,point,gesture.grip),snap=gesture.snap;if(!snap||!canvasSnapEnabled||gesture.pointer.altKey){if(snap)snap.keys=[];clearCanvasSnapGuides();return geometry;}
 const corner=g=>canvasRotatePoint({x:g.x+g.width,y:g.y+g.height},{x:g.x+g.width/2,y:g.y+g.height/2},gesture.original.rotation||0),tip=corner(geometry),result=canvasSnapTranslation({...tip,width:0,height:0},canvasSnapReferences(snap.plan),0,0,canvasSnapTolerance(),true),next=canvasResizeGeometry(gesture.original,{x:point.x+result.dx,y:point.y+result.dy},gesture.grip),actual=corner(next);
 canvasSnapGuides=result.guides.filter(g=>Math.abs(actual[g.axis]-g.value)<.00001);snap.keys=[...new Set(canvasSnapGuides.flatMap(g=>g.keys))];paintCanvasSnapGuides();return next;
}
function paintCanvasSnapGuides(){
 const viewport=$('.canvas-scroll');if(!viewport||view!=='canvas'||!stick||stick.fid!==folder.id||!canvasSnapGuides.length){document.querySelector('.canvas-snap-layer')?.remove();return;}
 let layer=viewport.querySelector('.canvas-snap-layer');if(!layer){layer=document.createElement('div');layer.className='canvas-snap-layer';layer.innerHTML='<svg aria-hidden="true"></svg><div class="canvas-snap-status" role="status"></div>';viewport.append(layer);}
 const c=canvasState(),screen=(axis,value)=>(value-c[axis])*c.zoom,lines=[],labels=[],line=(axis,value,a,b)=>{const x=screen(axis,value),start=screen(axis==='x'?'y':'x',a),end=screen(axis==='x'?'y':'x',b);lines.push(axis==='x'?`<line class="canvas-snap-line" data-axis="x" x1="${x}" y1="${start}" x2="${x}" y2="${end}"/>`:`<line class="canvas-snap-line" data-axis="y" x1="${start}" y1="${x}" x2="${end}" y2="${x}"/>`);};
 for(const guide of canvasSnapGuides){if(guide.kind==='align'){line(guide.axis,guide.value,guide.start,guide.end);continue;}const cross=screen(guide.axis==='x'?'y':'x',guide.cross);for(const [a,b] of guide.segments){const start=screen(guide.axis,a),end=screen(guide.axis,b);lines.push(guide.axis==='x'?`<path class="canvas-snap-distance" d="M${start} ${cross-3}v6m0-3H${end}m0-3v6"/>`:`<path class="canvas-snap-distance" d="M${cross-3} ${start}h6m-3 0V${end}m-3 0h6"/>`);const mid=(start+end)/2,x=guide.axis==='x'?mid:cross+5,y=guide.axis==='x'?cross-6:mid;labels.push(`<text x="${Math.max(4,Math.min(viewport.clientWidth-30,x))}" y="${Math.max(12,Math.min(viewport.clientHeight-5,y))}">${Number(guide.gap.toFixed(1))}</text>`);}}
 layer.querySelector('svg').innerHTML=lines.join('')+labels.join('');layer.querySelector('.canvas-snap-status').textContent=[...new Set(canvasSnapGuides.map(g=>g.label))].join(' · ')+' · Alt — свободно';
}
function canvasToggleSnap(){canvasSnapEnabled=!canvasSnapEnabled;for(const b of document.querySelectorAll('[data-canvas-snap-toggle]'))b.setAttribute('aria-pressed',String(canvasSnapEnabled));if(stick)moveSticky();else clearCanvasSnapGuides();}
function initCanvasSnap(){
 document.addEventListener('click',ev=>{if(ev.target.closest('[data-canvas-snap-toggle]'))canvasToggleSnap();});
 const modifier=ev=>{if(ev.key==='Alt'&&(stick||canvasSnapAltActive)){ev.preventDefault();canvasSnapAltActive=ev.type==='keydown';if(stick){stick.pointer.altKey=ev.altKey;moveSticky();}}};document.addEventListener('keydown',modifier);document.addEventListener('keyup',modifier);
 document.addEventListener('lostpointercapture',ev=>{if(stick?.pointerId===ev.pointerId&&canvasPointersDown.has(ev.pointerId))cancelCanvasInteraction();});
}
