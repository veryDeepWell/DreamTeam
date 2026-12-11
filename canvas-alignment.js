'use strict';
const canvasAlignmentStates=new Map();
function canvasAlignmentState(){if(!canvasAlignmentStates.has(folder.id))canvasAlignmentStates.set(folder.id,{mode:'selection',keyId:'',frameId:''});return canvasAlignmentStates.get(folder.id);}
function canvasAlignmentReference(){const s=canvasAlignmentState();return {mode:s.mode,...(s.mode==='key'?{id:s.keyId}:s.mode==='frame'?{id:s.frameId}:{})};}
function canvasMakeAlignmentPlan(plan,reference=canvasAlignmentReference()){return canvasWithAlignmentReference(db,plan,reference);}
function canvasAlignmentFrames(plan){return canvasVisibleNotes(db,folder.id).filter(n=>n.canvasKind==='frame'&&!plan?.members.some(p=>p.id===n.id));}
function canvasAlignmentControls(plan){
 const s=canvasAlignmentState(),units=plan?.units||[],frames=canvasAlignmentFrames(plan),notes=new Map(db.notes.map(n=>[n.id,n]));
 if(!s.keyId&&units.length)s.keyId=[...canvasSelection().ids].at(-1)||units.at(-1).ids[0];
 if(!s.frameId&&frames.length){const parents=new Set((plan?.members||[]).map(p=>notes.get(p.id)?.canvasFrame||''));s.frameId=parents.size===1&&frames.some(n=>n.id===[...parents][0])?[...parents][0]:frames[0].id;}
 let target='';
 if(s.mode==='key'){
  const options=units.map(u=>{const id=u.ids.includes(s.keyId)?s.keyId:u.ids.find(id=>notes.get(id)?.canvasKind==='frame')||u.ids[0],n=notes.get(id);return [id,(u.ids.length>1?'Единица · ':'')+(n?.title||id)];});
  if(!options.some(([id])=>id===s.keyId))options.unshift([s.keyId,'Опора недоступна — выберите объект']);
  target=`<label>Объект<select data-canvas-alignment="keyId" aria-label="Опорный объект">${options.map(([id,label])=>option(id,label,s.keyId)).join('')}</select></label>`;
 }else if(s.mode==='frame'){
  const options=frames.map(n=>[n.id,n.title]);if(!options.some(([id])=>id===s.frameId))options.unshift([s.frameId,'Выберите доступный фрейм']);
  target=`<label>Фрейм<select data-canvas-alignment="frameId" aria-label="Опорный фрейм">${options.map(([id,label])=>option(id,label,s.frameId)).join('')}</select></label>`;
 }
 return `<div class="canvas-alignment-options"><label>Выравнивать<select data-canvas-alignment="mode" aria-label="Опора выравнивания">${[['selection','По выделению'],['key','По опорному объекту'],['frame','Внутри фрейма']].map(([value,label])=>option(value,label,s.mode)).join('')}</select></label>${target}<small>${s.mode==='frame'?'Внутри рамки: без заголовка, с padding компоновки. Принадлежность объектов не меняется.':s.mode==='key'?'Опорная единица неподвижна. Группа и фрейм учитываются целиком.':'Распределение между крайними единицами.'}</small></div>`;
}
function canvasAlignmentName(plan){const ref=plan.alignmentReference;if(!ref)return 'Выделение';const n=db.notes.find(n=>n.id===ref.id);return (ref.mode==='frame'?'Внутри фрейма · ':'Опорный объект · ')+(n?.title||ref.id);}
function canvasShowAlignmentReference(plan){
 document.querySelector('.canvas-reference-outline')?.remove();const ref=plan.alignmentReference;if(!ref)return;const b=ref.bounds,el=document.createElement('div');el.className='canvas-reference-outline';el.setAttribute('aria-hidden','true');Object.assign(el.style,{left:b.x+'px',top:b.y+'px',width:b.width+'px',height:b.height+'px'});document.querySelector('.canvas')?.append(el);
}
function canvasAlignmentPreview(button){
 if(button.disabled||canvasLayoutDraft||canvasAutoDraft||canvasLayoutSaving||canvasSpacingGesture||!canvasQuickNames[button.dataset.canvasQuick])return;
 try{const plan=canvasMakeAlignmentPlan(makeCanvasTransformPlan(db,folder.id,[...canvasSelection().ids],canvasFrameSizes(),canvasScope()));canvasLayoutHover={action:button.dataset.canvasQuick,plan,reference:canvasAlignmentReference()};canvasApplyLayoutPreview(canvasArrangementPatches(db,plan,button.dataset.canvasQuick));canvasShowAlignmentReference(plan);}catch{canvasLayoutHover=null;canvasRestoreLayoutPreview();}
}
function initCanvasAlignment(){
 document.addEventListener('change',async ev=>{const key=ev.target.dataset.canvasAlignment;if(!['mode','keyId','frameId'].includes(key))return;const value=ev.target.value,fid=folder.id;if(await canvasFinishLayoutDraft()===false)return;if(view!=='canvas'||folder.id!==fid)return;cancelCanvasLayout();const s=canvasAlignmentState();s[key]=value;if(key==='mode'&&value==='key'&&!canvasSelection().ids.has(s.keyId))s.keyId='';if(key==='mode'&&value==='frame'&&!canvasVisibleNotes(db,fid).some(n=>n.id===s.frameId&&n.canvasKind==='frame'))s.frameId='';const panel=ev.target.closest('.canvas-transform-tools');if(panel?.contains(document.activeElement))document.activeElement.blur();canvasRefreshSelection();panel?.querySelector('[data-canvas-alignment="'+key+'"]')?.focus({preventScroll:true});});
 document.addEventListener('focusin',ev=>{const b=ev.target.closest('[data-canvas-quick]');if(b)canvasAlignmentPreview(b);});
 document.addEventListener('focusout',ev=>{if(ev.target.closest('[data-canvas-quick]')&&canvasLayoutHover){canvasLayoutHover=null;canvasRestoreLayoutPreview();}});
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&canvasLayoutHover){ev.preventDefault();ev.stopImmediatePropagation();canvasLayoutHover=null;canvasRestoreLayoutPreview();}},true);
}
