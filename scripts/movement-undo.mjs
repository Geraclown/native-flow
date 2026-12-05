import {ID,escapeHTML} from './rules.mjs';
import {capture,combatFor,clone,fingerprint,restore,tracksCost} from './state.mjs';
import {isGM} from './transport.mjs';
import {transaction,persist,encodeJournal,decodeJournal} from './interaction.mjs';

// One entry per drag. Native segments, carried riders and interrupting rolls
// keep the parent drag ID even when Foundry animates or splits the route.
const paths=new Map(),writes=new Map(),locked=new Set();
const clock=t=>{const c=t?.actor&&combatFor(t.actor);return c&&c.scene?.id===t.parent.id?`${c.id}:${c.round}:${c.combatant?.id}`:null;};
const frame=t=>Object.fromEntries(['x','y','elevation','level','rotation','_movementHistory'].map(k=>[k,clone(t._source[k])]));
const same=(a,b)=>a===undefined||b===undefined?a===b:fingerprint(a)===fingerprint(b);
const voluntary=p=>!p.teleport&&!CONFIG.Token.movement.actions[p.action]?.teleport&&!['displace','fall','catForce'].includes(p.action);
const head=t=>game.messages.find(m=>m.author?.isGM&&m.getFlag(ID,'internal')&&m.getFlag(ID,'moveHead')?.token===t?.uuid);
const pending=t=>locked.has(t?.uuid)||writes.has(t?.uuid)||Array.from(paths.values()).some(r=>r.token===t?.uuid);
export function canRewind(t){const h=t&&head(t)?.getFlag(ID,'moveHead');return !!(isGM()&&h&&h.turn===clock(t)&&!pending(t));}
function start(t){const r={id:foundry.utils.randomID(),token:t.uuid,turn:clock(t),frames:{},changes:[],events:[],cards:[]};paths.set(r.id,r);return r;}
function slowedActors(){
 const result=new Map();
 for(const t of canvas.scene.tokens){const e=t.actor?.effects.find(e=>e.active&&e.getFlag(ID,'areaSlow'));if(e)result.set(t.actor.uuid,e.name);}
 return result;
}
function finish(r){
 paths.delete(r.id);
 if(!Object.values(r.frames).some(f=>f.after&&!same(f.before,f.after))&&!r.events.length)return;
 const task=(writes.get(r.token)??Promise.resolve()).catch(()=>{}).then(async()=>{
  const t=fromUuidSync(r.token,{strict:false});if(!t||r.turn!==clock(t))return;
  const flags={internal:true,moveHead:{token:r.token,turn:r.turn,id:r.id},movePayload:await encodeJournal(r)};
  const m=head(t);if(m)await m.update({flags:{...m.toObject().flags,[ID]:flags}},{recursive:false});
  else await ChatMessage.create({content:'<p>Перемещение</p>',whisper:game.users.filter(u=>u.isGM).map(u=>u.id),flags:{[ID]:flags}});
 });
 writes.set(r.token,task);return task.finally(()=>{if(writes.get(r.token)===task)writes.delete(r.token);Hooks.callAll('nativeFlowUpdated');});
}
export async function withMovement(t,path,run){
 if(!isGM()||!clock(t)||!path.some(voluntary))return run(undefined);
 if(locked.has(t.uuid)||Array.from(paths.values()).some(r=>r.token===t.uuid))throw Error('Дождитесь завершения предыдущего перемещения.');
 const r=start(t),before=slowedActors();
 try{return await run(r.id);}catch(error){r.blocked=true;throw error;}finally{
  const after=slowedActors();
  for(const uuid of new Set([...before.keys(),...after.keys()]))if(before.get(uuid)!==after.get(uuid)){
   const name=fromUuidSync(uuid,{strict:false})?.name??'Персонаж';
   r.events.push(`${name} · ${before.has(uuid)?'вернётся':'снимется'} эффект «${before.get(uuid)??after.get(uuid)}»`);
  }
  await finish(r);
 }
}
// Store only fields that the linked transaction actually changed. Embedded
// collections use document IDs, so an unrelated item edit can survive undo.
function differences(a,b,path,out){
 if(same(a,b))return;
 if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){
  for(const k of new Set([...Object.keys(a),...Object.keys(b)]))if(k!=='_stats')differences(a[k],b[k],[...path,k],out);
 }else out.push({path,before:a,after:b});
}
function indexed(entry){
 const d=clone(entry.data);
 for(const k of ['items','effects'])d[k]=Object.fromEntries(d[k].map(row=>[row._id,row]));
 const tokenDetails=Object.fromEntries(entry.tokens.map(({uuid,light,hidden,appearance})=>[uuid,{light,hidden,appearance}]));
 return {data:d,combatants:entry.combatants,appearance:entry.appearance,tokenDetails};
}
export function recordMovementEffect(id,tx,label,keepCard=true){
 const r=paths.get(id);if(!r)return;
 if(!tx?.after||tx.status!=='complete'){r.blocked=true;return;}
 r.events.push(label);if(keepCard&&tx.message?.id)r.cards.push({id:tx.message.id,revision:tx.message._stats.modifiedTime});
 for(const before of tx.before){
  const after=tx.after.find(a=>a.uuid===before.uuid);if(!after){r.blocked=true;continue;}
  const changes=[];differences(indexed(before),indexed(after),[],changes);
  for(const change of changes)r.changes.push({actor:before.uuid,...change});
  // Reactions may themselves displace a target.
  for(const bt of before.tokens){const at=after.tokens.find(t=>t.uuid===bt.uuid);if(!at){r.blocked=true;continue;}
   if(['x','y','elevation','movementHistory'].every(k=>same(bt[k],at[k])))continue;
   const t=fromUuidSync(bt.uuid,{strict:false});if(!t){r.blocked=true;continue;}
   const from=s=>({...frame(t),x:s.x,y:s.y,elevation:s.elevation,_movementHistory:clone(s.movementHistory)});
   const f=r.frames[t.uuid]??={before:from(bt)};f.after=from(at);
  }
 }
}
export async function recordOpportunity(id,result,actor,activity,target){
 if(!id)return;const message=game.messages.get(result?.messageId);if(!message){if(result?.completed)paths.get(id).blocked=true;return;}
 const tx=await transaction(message);
 if(!message.author?.isGM||tx?.actor!==actor.uuid||tx.activity!==activity.uuid||!tx.targets?.includes(target.uuid)){paths.get(id).blocked=true;return;}
 recordMovementEffect(id,{...tx,message},`Реакция · ${actor.name} · ${activity.item.name}`);
}
export function registerMovementJournal(){
 Hooks.on('preUpdateToken',(t,change,opts)=>{
  const move=opts._movement?.[t.id];if(!move||opts.isUndo||opts.nativeFlowRestore||!clock(t))return;
  if(Array.isArray(change._movementHistory)&&!tracksCost(t.actor,'movement')){
   const length=t._source._movementHistory.length;
   change._movementHistory=change._movementHistory.map((p,i)=>i<length?p:{...p,cost:0});
  }
  if(!isGM())return;
  const linked=paths.get(opts.nativeFlowPathId);
  if(!linked&&(!move.passed?.waypoints?.some(voluntary)||opts.nativeFlowOpportunityResolved||opts.nativeFlowMountResolved))return;
  if(!linked){
   if(locked.has(t.uuid)||Array.from(paths.values()).some(r=>r.token===t.uuid))return false;
   // The native update may still be vetoed by another pre-update hook.
   // Only a committed update gets a journal entry.
   opts.nativeFlowStartFrame=frame(t);opts.nativeFlowStartTurn=clock(t);return;
  }
  opts.nativeFlowRecordId=linked.id;linked.frames[t.uuid]??={before:frame(t)};
 });
 Hooks.on('updateToken',(t,change,opts,userId)=>{
  if(!isGM()||userId!==game.user.id)return;
  if(opts.nativeFlowStartFrame&&opts.nativeFlowStartTurn===clock(t)){
   const r=start(t);r.frames[t.uuid]={before:opts.nativeFlowStartFrame,after:frame(t)};
   finish(r)?.catch(e=>ui.notifications.error(e.message));return;
  }
  const r=paths.get(opts.nativeFlowRecordId);if(r?.frames[t.uuid])r.frames[t.uuid].after=frame(t);
 });
 Hooks.on('deleteCombat',c=>{if(isGM())for(const m of game.messages.filter(m=>m.getFlag(ID,'moveHead')?.turn.startsWith(c.id+':')))m.delete().catch(console.error);});
}
function prepare(r){
 const conflict=()=>{throw Error('После перемещения состояние изменилось. Откат недоступен.');};
 if(r.blocked)conflict();
 for(const [uuid,f] of Object.entries(r.frames)){const t=fromUuidSync(uuid,{strict:false});if(!t||!same(frame(t),f.after))conflict();}
 const snapshots=capture([...new Set(r.changes.map(c=>c.actor))]);
 const docs=new Map(snapshots.map(a=>[a.uuid,indexed(a)]));
 for(const c of [...r.changes].reverse()){
  const parent=c.path.slice(0,-1).reduce((o,k)=>o?.[k],docs.get(c.actor)),k=c.path.at(-1);
  if(!parent||!same(parent[k],c.after))conflict();
  if(c.before===undefined)delete parent[k];else parent[k]=clone(c.before);
 }
 for(const saved of snapshots){
  const {tokenDetails,...d}=docs.get(saved.uuid);Object.assign(saved,d);
  saved.tokens=saved.tokens.filter(t=>!same({light:t.light,hidden:t.hidden,appearance:t.appearance},tokenDetails[t.uuid]))
   .map(t=>({...t,...tokenDetails[t.uuid]}));
  for(const k of ['items','effects'])saved.data[k]=Object.values(saved.data[k]);
 }
 for(const row of r.cards){const m=game.messages.get(row.id);if(!m||m._stats.modifiedTime!==row.revision||m.getFlag(ID,'core')?.status!=='complete')conflict();}
 return snapshots;
}
function preview(r,t){
 const labels=[...new Set(r.events)];
 for(const s of new Set(r.changes.map(c=>c.actor))){
  const changes=r.changes.filter(c=>c.actor===s),name=fromUuidSync(s)?.name??'Персонаж';
  for(const [field,label] of [['value','HP'],['temp','временные HP']]){
   const hp=changes.filter(c=>c.path.join('.')==='data.system.attributes.hp.'+field);
   if(hp.length)labels.push(`${name} · ${label}: ${hp.at(-1).after??0} → ${hp[0].before??0}`);
  }
  for(const c of changes.filter(c=>c.path[1]==='effects'&&c.path.length===3))labels.push(`${name} · ${c.before?'вернётся':'снимется'} эффект «${(c.before??c.after).name}»`);
  const reaction=side=>changes.some(c=>{
   const path=['data','flags',ID,'budget','reaction'];
   if(!c.path.every((k,i)=>k===path[i]))return false;
   return !!path.slice(c.path.length).reduce((v,k)=>v?.[k],c[side]);
  });
  if(reaction('after')&&!reaction('before'))labels.push(`${name} · восстановится реакция`);
  if(changes.some(c=>c.path[1]==='items'||c.path.includes('spells')))labels.push(`${name} · восстановится расход ресурсов способности`);
 }
 const cost=p=>p._movementHistory.reduce((n,w)=>n+Number(w.cost??0),0),f=r.frames[t.uuid];
 const refund=f?Math.max(0,cost(f.after)-cost(f.before)):0;
 return `<p>${escapeHTML(t.name)} · возврат на прежнее место · +${refund} ${escapeHTML(t.parent.grid.units)}</p><ul>${[...new Set(labels)].map(s=>'<li>'+escapeHTML(s)+'</li>').join('')}</ul>`;
}
export async function rewindMovement(t){
 if(!canRewind(t))return false;
 const message=head(t),id=message.getFlag(ID,'moveHead').id,r=await decodeJournal(message.getFlag(ID,'movePayload'));
 const valid=()=>{if(!isGM()||r.id!==id||r.token!==t.uuid||clock(t)!==r.turn||head(t)?.getFlag(ID,'moveHead')?.id!==id)throw Error('Перемещение или ход уже изменились.');};
 if(pending(t))return false;locked.add(t.uuid);
 try{
  valid();prepare(r);
  if(r.events.length&&!await foundry.applications.api.DialogV2.confirm({window:{title:'Отменить перемещение?'},content:preview(r,t),yes:{label:'Отменить перемещение'},no:{label:'Оставить как есть'},defaultYes:false,rejectClose:false}))return false;
  const {enqueue,isExecuting}=await import('./engine.mjs');
  if(isExecuting())throw Error('Дождитесь завершения действия.');
  return await enqueue(async()=>{
   valid();const saved=prepare(r),prior=capture(saved.map(s=>s.uuid)),marked=[];
   const applyFrames=async side=>{for(const [uuid,f] of Object.entries(r.frames))await fromUuidSync(uuid).update(f[side],{isUndo:true,nativeFlowRestore:true,animate:false});};
   try{
    if(saved.length)await restore(saved);
    await applyFrames('before');
    const api=game.modules.get(ID).api;await api.syncAuras();await api.syncAreas();
    for(const row of r.cards){const m=game.messages.get(row.id),tx=await transaction(m);marked.push({...tx,message:m});await persist({...tx,message:m,status:'undone'});}
    await message.delete();return true;
   }catch(e){
    if(prior.length)await restore(prior);await applyFrames('after');
    const api=game.modules.get(ID).api;await api.syncAuras();await api.syncAreas();
    for(const tx of marked)await persist(tx);
    throw e;
   }
  });
 }finally{locked.delete(t.uuid);Hooks.callAll('nativeFlowUpdated');}
}
