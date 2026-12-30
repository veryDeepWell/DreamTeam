// The ticket never contains a workspace snapshot. Rebuild against current data on every review.
async function proposalAction(actor,input,ctx,all,accounts,call){
 const {project,ticket,action}=input,epoch=ctx.version;
 const p=all.find(x=>x.id===project);
 const requireRight=ok=>{if(!ok)throw Error('DT_DENIED');};
 requireRight(DTAccess.can(p,actor,'project.read'));
 const review=DTAccess.can(p,actor,'project.review');
 const broker=(op,opts={})=>call('proposals',{op,opts:{project,epoch,...opts}});
 const rpc=(op,args={})=>call(op,{epoch,...args});
 if(action==='proposal-list'){
  const status=input.status||'pending';
  requireRight(['pending','accepted','rejected','withdrawn'].includes(status));
  const rows=await broker('list',{status,review});
  return {review,rows:rows.map(r=>({...r,account:accounts[r.account],reviewer:accounts[r.reviewer],mine:r.account===actor}))};
 }
 const submit=action==='proposal-submit',legacy=action.startsWith('codex-');
 if(input.tickets!==undefined){
  const tickets=input.tickets;
  requireRight(review&&['proposal-preview','proposal-accept','proposal-reject'].includes(action));
  requireRight(Array.isArray(tickets)&&tickets.length>=2&&tickets.length<=50&&new Set(tickets).size===tickets.length&&tickets.every(t=>typeof t==='string'));
  const rows=await broker('get-many',{tickets});
  requireRight(rows.length===tickets.length&&rows.every(r=>r.account!==actor||r.source==='codex'));
  if(action==='proposal-reject')return broker('decide-many',{tickets,status:'rejected'});
  const loaded=await accessLoad(rpc,(await rpc('head')).revision,null,input.space);
  const patches=[],groups=[],seen=new Set();
  for(const [i,r] of rows.entries()){
   const part=await prepareRow(r,loaded);
   for(const c of part.patch){
    const key=JSON.stringify([c.key,c.id]);
    if(seen.has(key)||c.order)throw Error('DT_CONFLICT');
    seen.add(key);
   }
   patches.push(...part.patch);
   groups.push({ticket:tickets[i],account:accounts[r.account],source:r.source,subject:r.subject,...part});
  }
  const before=DTAccess.projectView(loaded.db,all,actor);
  const after=DTAccess.replay(before,project,patches,true);
  DTAccess.check(before,after,all,actor,accounts[actor]);
  DTAccess.checkMoves(before,after,all,Object.keys(accounts));
  const merged=DTAccess.merge(loaded.db,before,after);
  if(!validModel(merged))throw Error('DT_INVALID');
  if(action==='proposal-preview')return {patch:patches,groups:groups.map(({patch,...g})=>({...g,count:patch.length}))};
  return accessPublish(merged,loaded.head,(op,args)=>op==='publish'?
   broker('decide-many',{tickets,status:'accepted',keys:args.keys,revision:loaded.head.revision}):rpc(op,args));
 }
 const row=submit?{account:actor,source:'person',patch:input.patch,epoch}:await broker('get',{ticket});
 return prepareRow(row);
 async function prepareRow(row,loaded){
 const author=row.account,bot=row.source==='codex';
 requireRight((review||actor===author)&&(!legacy||bot&&actor===author));
 if(action==='proposal-withdraw'||action==='proposal-reject'||action==='codex-reject'){
  const withdraw=action==='proposal-withdraw';
  requireRight(withdraw?actor===author:review);
  return broker('decide',{ticket,status:withdraw?'withdrawn':'rejected'});
 }
 const accept=action==='proposal-accept'||action==='codex-approve';
 requireRight(submit||action==='proposal-preview'||accept&&review&&(bot||author!==actor));
 if(row.epoch!==epoch||!row.patch||!Object.hasOwn(accounts,author))throw Error('DT_CONFLICT');
 const {db,head}=loaded||await accessLoad(rpc,(await rpc('head')).revision,null,input.space);
 requireRight(db.projects.some(x=>x.id===project&&isActive(x)));
 const view=DTAccess.projectView(db,all,author);
 let merged,patch;
 if(bot){
  const {role,change}=row.patch;
  const targets=new Set((change.kind==='batch'?change.changes||[]:[change]).map(x=>x.id));
  const copy=x=>targets.has(x.id)?structuredClone(x):x;
  merged={...db,tasks:db.tasks.map(copy),documents:db.documents.map(copy),
   projects:db.projects.map(x=>x.id===project&&x.questions?{...x,questions:x.questions.map(copy)}:x)};
  const prepared=await codexAction(author,{space:input.space,project,role},{...ctx,profile:accounts[author]},all,call,null,{db:merged,head,change});
  prepared.apply();
  patch=DTAccess.delta(view,DTAccess.projectView(merged,all,author),project);
 }else{
  patch=row.patch;
  requireRight(Array.isArray(patch)&&patch.length&&JSON.stringify(patch).length<=524288);
  const next=DTAccess.replay(view,project,patch);
  DTAccess.check(view,next,all,author,accounts[author]);
  DTAccess.checkMoves(view,next,all,Object.keys(accounts));
  merged=DTAccess.merge(db,view,next);
 }
 if(!validModel(merged))throw Error('DT_INVALID');
 if(submit){
  const subject=typeof input.subject==='string'?input.subject.trim().slice(0,140):'';
  return broker('submit',{revision:head.revision,patch,subject});
 }
 // A reviewer must be able to see the same records, including protected fields.
 const before=DTAccess.projectView(db,all,actor),after=DTAccess.projectView(merged,all,actor);
 requireRight(patch.length&&DTAccess.equal(patch,DTAccess.delta(before,after,project)));
 if(!accept||loaded)return {patch,change:bot?row.patch.change:null};
 DTAccess.check(before,after,all,actor,accounts[actor]);
 return accessPublish(merged,head,(op,args)=>op==='publish'?
  broker('decide',{ticket,status:'accepted',keys:args.keys,revision:head.revision}):rpc(op,args));
 }
}
