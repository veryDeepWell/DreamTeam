'use strict';
const canvasTransformPreview=new Map();let canvasRotateGesture=null,canvasTransformDraft=null;
const canvasArrangeNames=[['left','По левому краю'],['center','По центру горизонтально'],['right','По правому краю'],['top','По верхнему краю'],['middle','По центру вертикально'],['bottom','По нижнему краю'],['distribute-x','Равные промежутки по горизонтали'],['distribute-y','Равные промежутки по вертикали']];
function canvasRotationHandle(n){return canvasCanRotate(n)?`<button type="button" class="canvas-rotate" data-canvas-rotate="${e(n.id)}" aria-label="Повернуть ${e(n.title)}" title="Повернуть · Shift: шаг 15°">↻</button>`:'';}
function canvasRotationFields(n){return n.canvasKind==='frame'?'':input('rotation','Поворот, °',n.rotation||0,'number')+'<small class="muted">От −180 до 180°. Привязанная стрелка следует за целями; для собственного поворота отвяжите концы.</small>';}
function updateCanvasRotationField(form){const el=form.elements.rotation;if(!el)return;el.min=-180;el.max=180;el.step='any';el.disabled=form.elements.canvasKind?.value==='arrow'&&Boolean(form.elements.arrowFrom?.value||form.elements.arrowTo?.value);}
function canvasTransformControls(){return canvasQuickControls();}
function canvasTransformEditor(kind,ids=[...canvasSelection().ids]){
 const basePlan=makeCanvasTransformPlan(db,folder.id,ids,canvasFrameSizes(),canvasScope()),plan=kind==='rotate'?basePlan:canvasMakeAlignmentPlan(basePlan);
 if(kind==='rotate')canvasAssertUnlocked(db,plan.members.map(p=>p.id));if(kind==='rotate')canvasRotationPatches(plan,90);
 else if(plan.units.length<(plan.alignmentReference?.mode==='frame'?1:2))throw Error('Выберите две единицы или одну с опорным фреймом.');
 canvasTransformDraft={plan,kind};const titles=plan.members.map(p=>db.notes.find(n=>n.id===p.id).title).map(e).join(', ');
 modal('canvas-transform',kind==='rotate'?'Повернуть выделение':'Выровнять выделение',`<form id="canvas-transform-form"><p class="canvas-transform-summary">${titles}</p><p class="muted">Элементов: ${plan.members.length}, независимых единиц: ${plan.units.length}. ${kind==='rotate'?'Поворот вокруг общего центра; взаимное расположение сохраняется.':'Группы и фреймы считаются одной единицей. Опора: '+e(canvasAlignmentName(plan))}</p>${kind==='rotate'?input('degrees','Повернуть на, °',90,'number',true)+'<div class="canvas-transform-presets">'+[-90,90,180].map(v=>`<button type="button" class="btn" data-canvas-angle="${v}">${v>0?'+':''}${v}°</button>`).join('')+'</div>':select('operation','Действие',canvasArrangeNames.filter(([key])=>plan.units.length>=(plan.alignmentReference?.mode==='frame'?2:3)||!key.startsWith('distribute-')),'left')}${saveBar('Применить')}</form>`);
 if(kind==='rotate'){const el=$('#canvas-transform-form').elements.degrees;el.min=-360;el.max=360;el.step='any';}
}
function cancelCanvasRotation(repaint=true){const gesture=canvasRotateGesture;canvasRotateGesture=null;canvasTransformPreview.clear();if(gesture?.viewport.hasPointerCapture(gesture.pointerId))gesture.viewport.releasePointerCapture(gesture.pointerId);if(gesture&&repaint)render();}
function paintCanvasTransform(){if(canvasRotateGesture&&(view!=='canvas'||folder.id!==canvasRotateGesture.plan.folderId||!canvasRotateGesture.viewport.isConnected))cancelCanvasRotation(false);}
function canvasRotatePointerDown(ev){
 const handle=ev.target.closest('[data-canvas-rotate]');if(!handle)return false;
 if(canvasStrokeSaving||canvasStrokePending||ev.isPrimary===false)return true;
 try{const id=handle.dataset.canvasRotate,selection=canvasSelection(),ids=selection.ids.has(id)?[...selection.ids]:[id],plan=makeCanvasTransformPlan(db,folder.id,ids,canvasFrameSizes(),canvasScope());canvasAssertUnlocked(db,plan.members.map(p=>p.id));canvasRotationPatches(plan,90);const center={x:plan.bounds.x+plan.bounds.width/2,y:plan.bounds.y+plan.bounds.height/2},point=canvasPoint(ev),viewport=ev.target.closest('.canvas-scroll');viewport.focus({preventScroll:true});canvasRotateGesture={plan,center,start:Math.atan2(point.y-center.y,point.x-center.x)*180/Math.PI,degrees:0,pointerId:ev.pointerId,viewport};viewport.setPointerCapture(ev.pointerId);ev.preventDefault();}catch(error){notify(error.message);}return true;
}
function canvasRotatePointerMove(ev){
 const gesture=canvasRotateGesture;if(!gesture)return false;if(gesture.pointerId!==ev.pointerId)return true;
 if(view!=='canvas'||folder.id!==gesture.plan.folderId||!gesture.viewport.isConnected){cancelCanvasRotation();return true;}
 const point=canvasPoint(ev),raw=canvasNormalizeAngle(Math.atan2(point.y-gesture.center.y,point.x-gesture.center.x)*180/Math.PI-gesture.start);gesture.degrees=ev.shiftKey?Math.round(raw/15)*15:raw;
 canvasTransformPreview.clear();for(const patch of canvasRotationPatches(gesture.plan,gesture.degrees)){canvasTransformPreview.set(patch.id,patch);const el=document.querySelector('.canvas [data-sticky="'+patch.id+'"]');if(el)Object.assign(el.style,{left:patch.x+'px',top:patch.y+'px',transform:`rotate(${patch.rotation}deg)`});}paintCanvasConnections();ev.preventDefault();return true;
}
async function canvasRotatePointerUp(ev){const gesture=canvasRotateGesture;if(!gesture)return false;if(gesture.pointerId!==ev.pointerId)return true;canvasRotatePointerMove(ev);if(canvasRotateGesture!==gesture)return true;const degrees=gesture.degrees;cancelCanvasRotation(false);await canvasTransaction(gesture.plan.folderId,d=>rotateCanvasBatch(d,gesture.plan,degrees));render();return true;}
function canvasRotatePointerCancel(ev){if(canvasRotateGesture?.pointerId===ev.pointerId)cancelCanvasRotation();}
function initCanvasTransform(){
 document.addEventListener('click',ev=>{const action=ev.target.closest('[data-canvas-transform]'),angle=ev.target.closest('[data-canvas-angle]'),handle=ev.target.closest('[data-canvas-rotate]');try{if(action)canvasTransformEditor(action.dataset.canvasTransform);if(angle)$('#canvas-transform-form').elements.degrees.value=angle.dataset.canvasAngle;if(handle&&ev.detail===0)canvasTransformEditor('rotate',[handle.dataset.canvasRotate]);}catch(error){notify(error.message);}});
 document.addEventListener('change',ev=>{if(ev.target.form?.id==='canvas-element-form')updateCanvasRotationField(ev.target.form);});
 document.addEventListener('submit',async ev=>{const form=ev.target;if(form.id!=='canvas-transform-form')return;ev.preventDefault();if(form.dataset.busy)return;form.dataset.busy='1';const {plan,kind}=canvasTransformDraft;try{if(await canvasTransaction(plan.folderId,d=>kind==='rotate'?rotateCanvasBatch(d,plan,Number(form.elements.degrees.value)):arrangeCanvasBatch(d,plan,form.elements.operation.value))){closeDialog();render();}}finally{delete form.dataset.busy;}});
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&canvasRotateGesture){ev.preventDefault();cancelCanvasRotation();}});
 document.addEventListener('lostpointercapture',canvasRotatePointerCancel);
}
