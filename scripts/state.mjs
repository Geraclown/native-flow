import {animalActionAllowed,animalAttacks} from './animal-companion.mjs';
import {mountedTurnOwner,mountedActionAllowed} from './mounted.mjs';
import {beastMasterKind} from './beast-master.mjs';
import {steelActionAllowed} from './battle-smith.mjs';
import {pactAttackLimit,isPactWeapon} from './pact-blade.mjs';
import {managedSummonOwnerUuid,snapshotManagedSummons,syncManagedSummons} from './summons.mjs';
import {ID} from './rules.mjs';
import {convertRange} from './opportunity.mjs';
import {mechanicIdentifier} from './compatibility.mjs';
import {martialArtsAttack} from './monk-2014.mjs';
export const clone=value=>foundry.utils.deepClone(value);
export const absent=(actor,scene=canvas.scene?.id)=>{const state=actor?.getFlag(ID,'banishment');return !!state&&state.scene===scene;};
export const actors=()=>[...new Map([...game.actors,...(canvas.scene?.tokens??[]).map(t=>t.actor)].filter(Boolean).map(a=>[a.uuid,a])).values()];
export const turn=()=>`${game.combat?.id??''}:${game.combat?.round??0}:${game.combat?.turn??0}:${game.time.worldTime}`;
function clean(value){
 if(Array.isArray(value))return value.map(clean);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value)
  // Native restoration can omit an empty rider registry. This is equivalent
  // to no registry; nonempty links must still participate in conflict checks.
  .filter(([k,v])=>k!=='_stats'&&k!=='last'&&!(k==='riders'&&v&&typeof v==='object'&&Object.values(v).every(a=>Array.isArray(a)&&!a.length))).sort(([a],[b])=>a.localeCompare(b))
  .map(([k,v])=>{
   // dnd5e may serialize a typed effect's numeric literal as either 4 or "4"
   // after reloading. They are the same change; HP/resources remain exact.
   if(k==='value'&&typeof value.key==='string'&&typeof value.type==='string'&&typeof v==='string'&&/^[-+]?\d+(\.\d+)?$/.test(v.trim()))v=Number(v);
   return [k,clean(v)];
  }).filter(([,v])=>!(v&&typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).length)));
 return value;
}
// Foundry animates the prepared x/y/elevation fields between waypoints.
// Conflict detection and undo must use persisted positions, never animation frames.
export function captureActor(a){
 const d=a.toObject(),form=!!a.getFlag(ID,'form');snapshotManagedSummons(a,d.effects);
 // Tracking is a table preference, not an outcome that undo should restore.
 if(d.flags?.[ID])delete d.flags[ID].economyTracking;
 return {uuid:a.uuid,data:{system:d.system,flags:d.flags??{},items:d.items,effects:d.effects},combatants:captureCombatants(a),
  ...(form?{appearance:Object.fromEntries(['name','img','prototypeToken'].map(k=>[k,clone(d[k])]))}:{}),
  tokens:(canvas.scene?.tokens??[]).filter(t=>t.actor?.uuid===a.uuid).map(t=>({uuid:t.uuid,x:t._source.x,y:t._source.y,elevation:t._source.elevation,hidden:t._source.hidden,light:clone(t._source.light),movementHistory:clone(t._source._movementHistory??[]),
   ...(form?{appearance:Object.fromEntries(['name','width','height','texture','sight','detectionModes','alpha','lockRotation','ring'].map(k=>[k,clone(t._source[k])]))}:{} )}))};
}
export function capture(scope){const owners=scope?.map(uuid=>managedSummonOwnerUuid(fromUuidSync(uuid,{strict:false}))??uuid),documents=owners?[...new Set(owners)].map(uuid=>fromUuidSync(uuid,{strict:false})).filter(a=>a?.documentName==='Actor'):actors();return documents.filter(a=>!managedSummonOwnerUuid(a)).map(captureActor).sort((a,b)=>a.uuid.localeCompare(b.uuid));}
export function snapshotActorData(snapshot,uuid){
 const direct=snapshot.find(s=>s.uuid===uuid);if(direct)return direct.data;
 for(const entry of snapshot)for(const effect of entry.data.effects??[])for(const record of effect.flags?.[ID]?.recipe?.summon?.tokens??[])if(record.uuid===uuid)return record.actor;
 return null;
}
// Compare the persisted JSON representation: native documents may contain
// undefined default fields that disappear when the journal is serialized.
export const fingerprint=data=>JSON.stringify(clean(JSON.parse(JSON.stringify(data))));
// A wait can end after another user moved a token, changed HP or advanced
// combat. Undo only the differences between the start and the last state
// known to belong to this action. Never infer a payment from live counters.
const beforeWait = new WeakMap();
export function guardSnapshot(tx, snapshot = capture(tx.scope ?? [tx.actor])) {
  beforeWait.set(tx, snapshot);
  return fingerprint(snapshot);
}

function sameValue(a,b) {
  return a === b || (a && b && typeof a === "object" && typeof b === "object" && fingerprint(a) === fingerprint(b));
}
const record = v => v != null && typeof v === "object" && !Array.isArray(v);

// Three-way comparison by document ID, not array position. An overlapping
// edit is ambiguous (for example a rest during a save). Never overwrite it.
function reverseChanges(original, paid, live, key) {
  if (key === "_stats" || key === "last" || sameValue(original,paid) || sameValue(original,live)) return live;
  if (sameValue(paid,live)) return original;
  if (Array.isArray(original) && Array.isArray(paid) && Array.isArray(live)) {
    const id = v => v?._id ?? v?.uuid ?? v?.id;
    if ([original,paid,live].every(list => list.every(v => id(v)) && new Set(list.map(id)).size === list.length)) {
      const [a,b,c] = [original,paid,live].map(list => new Map(list.map(v => [id(v),v])));
      return [...new Set([...a.keys(), ...b.keys(), ...c.keys()])]
        .map(k => reverseChanges(a.get(k),b.get(k),c.get(k))).filter(v => v !== undefined);
    }
  }
  if (record(paid) && record(live) && (record(original) || original === undefined)) {
    const result = {};
    for (const k of new Set([...Object.keys(original ?? {}),...Object.keys(paid),...Object.keys(live)])) {
      const value = reverseChanges(original?.[k], paid[k], live[k], k);
      if (value !== undefined) result[k] = value;
    }
    return result;
  }
  throw Error("Данные, затронутые действием, изменились повторно.");
}

export function planInterruption(original, expected, current, changedTurn) {
  const planned = [];
  for (const start of original) {
    const paid = expected.find(row => row.uuid === start.uuid);
    if (!paid || sameValue(start,paid)) continue;
    const live = current.find(row => row.uuid === start.uuid);
    if (!live) throw Error("Участник больше не доступен.");
    const before = clone(start), end = clone(paid);
    // Movement and turn resets are owned by the current combat. Keep the
    // movement counter even if paying this action created the first budget.
    const oldBudget = before.data.flags?.[ID]?.budget, paidBudget = end.data.flags?.[ID]?.budget;
    const now = live.data.flags?.[ID]?.budget;
    if (paidBudget && (changedTurn || now?.combat !== paidBudget.combat)) {
      (before.data.flags[ID] ??= {}).budget = paidBudget;
    } else if (paidBudget && now && !oldBudget && !sameValue(paidBudget,now)) {
      (before.data.flags[ID] ??= {}).budget = {...emptyBudget(),combat:now.combat};
    }
    const wanted = reverseChanges(before,end,live);
    if (!sameValue(wanted,live)) planned.push(wanted);
  }
  return planned;
}

export async function rollbackInterruption(tx, original = tx.before) {
  const expected = beforeWait.get(tx);
  beforeWait.delete(tx);
  if (!expected || !original || tx.rogueDoors?.length) return false;
  const scope = tx.scope ?? [tx.actor];
  for (const uuid of scope) {
    const actor = fromUuidSync(uuid,{strict:false});
    if (actor) await settleNativeStatuses(actor);
  }
  const clock = turn(), current = capture(scope);
  const planned = planInterruption(original,expected,current,clock !== tx.turn);
  if (planned.length) {
    if (turn() !== clock || fingerprint(capture(scope)) !== fingerprint(current)) return false;
    await restore(planned);
    const actual = capture(planned.map(row => row.uuid));
    if (!planned.every(row => sameValue(row,actual.find(a => a.uuid === row.uuid)))) return false;
  }
  return true;
}

export async function deleteEffects(actor,ids,options={}){
 const remaining=ids.filter(id=>actor.effects.has(id));if(!remaining.length)return [];
 try{return await actor.deleteEmbeddedDocuments('ActiveEffect',remaining,options);}
 catch(error){const missing=error.message.match(/ActiveEffect ["']([^"']+)["'] does not exist|undefined id \[([^\]]+)\] does not exist/),id=missing?.[1]??missing?.[2];if(!id||!remaining.includes(id))throw error;return deleteEffects(actor,remaining.filter(value=>value!==id),options);}
}
export async function updateEffects(actor,updates){
 const existing=updates.filter(u=>actor.effects.has(u._id));if(!existing.length)return [];
 try{return await actor.updateEmbeddedDocuments('ActiveEffect',existing);}
 catch(error){const match=error.message.match(/ActiveEffect ["']([^"']+)["'] does not exist|undefined id \[([^\]]+)\] does not exist/),id=match?.[1]??match?.[2];if(!id||!existing.some(u=>u._id===id))throw error;return updateEffects(actor,existing.filter(u=>u._id!==id));}
}
// Native dnd5e HP/exhaustion callbacks start status writes without awaiting
// them from Actor.update. Snapshot restoration owns those exact embedded IDs.
const nativeStatusTasks=new WeakMap();
function trackNativeStatus(actor,result){
 if(result?.then){let tasks=nativeStatusTasks.get(actor);if(!tasks)nativeStatusTasks.set(actor,tasks=new Set());tasks.add(result);const done=()=>tasks.delete(result);result.then(done,done);}return result;
}
let nativeRestorationGuards=false;
export function registerNativeRestorationGuards(){
 if(nativeRestorationGuards)return;nativeRestorationGuards=true;
 const proto=CONFIG.Actor.documentClass.prototype;
 for(const [name,optionIndex] of [['updateBloodied',0],['updateDowned',0],['updateEncumbrance',0],['_onUpdateExhaustion',1]]){
  const native=proto[name];if(typeof native!=='function')continue;
  proto[name]=function(...args){
   if(args[optionIndex]?.nativeFlowRestore)return;
   return trackNativeStatus(this,native.apply(this,args));
  };
 }
 // onUpdateHP awaits the whole bloodied -> downed chain. Actor._onUpdate
 // does not await it, and _onUpdateExhaustion drops _applyDelta's promise.
 const attributes=dnd5e.dataModels.actor.AttributesFields,updateHP=attributes.onUpdateHP;
 attributes.onUpdateHP=function(changed,options,userId){
  const actor=this.parent,result=updateHP.apply(this,arguments);
  // 5.x (and 6.x with auto-downed disabled) won't remove our zero-HP
  // effect. Wait for native status writes first, then remove only its
  // remaining source. Other causes of unconsciousness and prone survive.
  if(userId!==game.userId||options?.nativeFlowRestore||isRestoring()||!(changed.system?.attributes?.hp?.value>0))return trackNativeStatus(actor,result);
  return trackNativeStatus(actor,Promise.resolve(result).then(async value=>{
   if(actor.system.attributes.hp.value>0&&!actor.statuses.has('dead')){
    const ids=actor.effects.filter(e=>e.getFlag('dnd5e','autoDowned')&&e.statuses.has('unconscious')||
     e.statuses.size===1&&e.statuses.has('stable')&&!e.origin).map(e=>e.id);
    if(ids.length)await deleteEffects(actor,ids);
   }
   return value;
  }));
 };
 const conditions=dnd5e.dataModels.activeEffect.ConditionData;
 // dnd5e 5.x applies conditions through its Actor/ActiveEffect documents.
 if(!conditions)return;
 const applyDelta=conditions._applyDelta;
 conditions._applyDelta=function(status,actor,...args){return trackNativeStatus(actor,applyDelta.call(this,status,actor,...args));};
 // dnd5e 6.0.6 uses the undefined `Infinite` fallback when a condition is
 // updated without increase/decrease metadata (including exact undo).
 // Supply its intended non-finite sentinel locally after socket delivery;
 // retain native handling and scrolling feedback for normal level changes.
 const conditionUpdate=conditions.prototype._onUpdate;
 if(/\?\?\s*Infinite\b/.test(conditionUpdate.toString()))conditions.prototype._onUpdate=function(data,options={},...args){
  if(this.hasLevels&&options.dnd5e?.originalLevel==null)options={...options,dnd5e:{...options.dnd5e,originalLevel:Infinity}};
  return conditionUpdate.call(this,data,options,...args);
 };
}
export async function settleNativeStatuses(actor){
 for(;;){const tasks=nativeStatusTasks.get(actor);if(!tasks?.size)return;await Promise.all([...tasks]);await Promise.resolve();}
}
let restorationDepth=0;
export const isRestoring=()=>restorationDepth>0;
export async function restore(snapshot,{reactionHP}={}){
 registerNativeRestorationGuards();
 restorationDepth++;
 try{
 // Restore original embedded IDs so concentration/resource links keep their meaning.
 for(const {uuid,data,appearance} of snapshot){
  const actor=fromUuidSync(uuid);if(!actor)throw new Error('Персонаж удалён; автоматический откат невозможен.');
  await settleNativeStatuses(actor);
  // Foundry 14 requires a bidirectional diff to remove fields absent from the
  // snapshot. Otherwise budgets, HP grants and nested effect flags survive undo.
  const savedFlags=clone(data.flags??{}),tracking=actor.getFlag(ID,'economyTracking');
  if(tracking){savedFlags[ID]??={};savedFlags[ID].economyTracking=tracking;}
  const system=reactionHP?holdReactionHP(actor,data,reactionHP):data.system;
  const changes=foundry.utils.diffObject({system:actor._source.system,flags:actor._source.flags},{system,flags:savedFlags},{deletionKeys:true,bidirectional:true});
  if(Object.keys(changes).length)await actor.update(changes,{nativeFlowRestore:true,dnd5e:{concentrationCheck:false}});
  if(appearance){const delta=foundry.utils.diffObject(Object.fromEntries(Object.keys(appearance).map(k=>[k,actor._source[k]])),appearance,{deletionKeys:true,bidirectional:true});if(Object.keys(delta).length)await actor.update(delta,{nativeFlowRestore:true});}
  // Remove nested enchantments while their source items still exist. Native
  // rider cleanup and chat controls resolve those sources during deletion.
  for(const saved of data.items){const item=actor.items.get(saved._id);if(item)await deleteEffects(item,item.effects.filter(e=>!(saved.effects??[]).some(w=>w._id===e.id)).map(e=>e.id),{nativeFlowRestore:true});}
  for(const [kind,key] of [['Item','items'],['ActiveEffect','effects']]){
   const wanted=new Map(data[key].map(d=>[d._id,d]));
   const remove=actor[key].filter(d=>!wanted.has(d.id)).map(d=>d.id);
   if(remove.length){if(kind==='ActiveEffect')await deleteEffects(actor,remove,{nativeFlowRestore:true});else await actor.deleteEmbeddedDocuments(kind,remove,{nativeFlowRestore:true});}
   const create=[],update=[];
   for(const d of wanted.values()){const current=actor[key].get(d._id);if(!current)create.push(d);else {const patch=foundry.utils.diffObject(current.toObject(),d,{deletionKeys:true,bidirectional:true});if(Object.keys(patch).length)update.push({...patch,_id:d._id});}}
   if(create.length)await actor.createEmbeddedDocuments(kind,create,{keepId:true,nativeFlowRestore:true});
   if(update.length)await actor.updateEmbeddedDocuments(kind,update,{nativeFlowRestore:true});
   if(kind==='Item')for(const saved of data.items){
    const item=actor.items.get(saved._id);if(!item)continue;
    const wantedEffects=new Map((saved.effects??[]).map(e=>[e._id,e]));
    await deleteEffects(item,item.effects.filter(e=>!wantedEffects.has(e.id)).map(e=>e.id),{nativeFlowRestore:true});
    const add=[],patches=[];
    for(const effect of wantedEffects.values()){const current=item.effects.get(effect._id);if(!current)add.push(effect);else {const patch=foundry.utils.diffObject(current.toObject(),effect,{deletionKeys:true,bidirectional:true});if(Object.keys(patch).length)patches.push({...patch,_id:effect._id});}}
    if(add.length)await item.createEmbeddedDocuments('ActiveEffect',add,{keepId:true,nativeFlowRestore:true});
    if(patches.length)await item.updateEmbeddedDocuments('ActiveEffect',patches,{nativeFlowRestore:true});
   }
  }
 }
 for(const entry of snapshot)for(const saved of entry.tokens??[]){
  const token=fromUuidSync(saved.uuid,{strict:false});if(!token)continue;
  const {uuid,appearance,movementHistory,...data}=saved;data._movementHistory=clone(movementHistory??[]);if(appearance)Object.assign(data,clone(appearance));
  if(['x','y','elevation','hidden'].some(k=>k in data&&token[k]!==data[k])||data.light&&JSON.stringify(token._source.light)!==JSON.stringify(data.light)||JSON.stringify(token._source._movementHistory??[])!==JSON.stringify(data._movementHistory)||appearance&&fingerprint(Object.fromEntries(Object.keys(appearance).map(k=>[k,token._source[k]])))!==fingerprint(appearance))await token.update(data,{isUndo:true,nativeFlowRestore:true,animate:false});
 }
 }finally{restorationDepth--;}
 await syncManagedSummons({restore:true,restoreOwners:new Set(snapshot.map(s=>s.uuid))});
 await restoreCombatants(snapshot);
}

// Chat responses replay the paid action. Leave the published HP untouched
// while running it, including when the new result is a miss or a counterspell.
// These entries are local to one GM operation, never part of the chat journal.
const pendingHP=new WeakMap();
function holdReactionHP(actor,data,batch){
 const system=data.system,hp=system.attributes?.hp,live=actor._source.system.attributes?.hp;
 if(!hp||!live||hp.value===live.value&&hp.temp===live.temp)return system;
 // Replacing an entire body or reapplying a maximum-HP grant is a different
 // operation from damage. Their existing handlers restore their own HP.
 if(actor.getFlag(ID,'form')||data.flags?.[ID]?.form||hp.max!==live.max||hp.tempmax!==live.tempmax||
    data.flags?.[ID]?.hpGrant!==actor.getFlag(ID,'hpGrant'))return system;
 const saved={value:live.value,temp:live.temp};
 const entry={saved,value:hp.value,temp:hp.temp??0,extra:{}};
 batch.set(actor,entry);pendingHP.set(actor,entry);
 return {...system,attributes:{...system.attributes,hp:{...hp,...saved}}};
}
export function resolutionHP(actor){
 const hp=actor.system.attributes.hp,entry=pendingHP.get(actor);
 if(!entry)return hp;
 const value=Math.min(entry.value,hp.effectiveMax??hp.max);
 return {...hp,value,temp:entry.temp,damage:(hp.effectiveMax??hp.max)-value};
}
export function stageReactionHP(actor,damages,options,calculated){
 const entry=pendingHP.get(actor);
 if(!entry)return false;
 // dnd5e has already applied saves, damage types, immunities and resistances.
 // Resolve its final HP clamp against the running balance, not the old hit.
 const result=calculated??actor.calculateDamage(damages,options);
 if(!result)throw Error('Расчёт урона отменён.');
 const hp=resolutionHP(actor),{amount,temp=0,tempMax=0}=result;
 const spent=Math.min(hp.temp,Math.max(0,amount));
 const valueKey='system.attributes.hp.value',tempKey='system.attributes.hp.temp';
 const changes={
  [valueKey]:hp.value-Math.clamp(amount-spent,-hp.damage+tempMax,hp.value-tempMax),
  [tempKey]:Math.max(hp.temp-spent,temp)
 };
 if(tempMax)changes['system.attributes.hp.tempmax']=(actor._source.system.attributes.hp.tempmax??0)-tempMax;
 if(Hooks.call('dnd5e.preApplyDamage',actor,amount,changes,options)===false||
    Hooks.call('modifyTokenAttribute',{attribute:'attributes.hp',value:amount,isDelta:false,isBar:true},changes)===false)
   throw Error('Применение урона отменено.');
 if(!Number.isFinite(changes[valueKey])||!Number.isFinite(changes[tempKey]))throw Error('Не удалось пересчитать хиты.');
 entry.value=changes[valueKey];entry.temp=changes[tempKey];
 delete changes[valueKey];delete changes[tempKey];Object.assign(entry.extra,changes);
 return true;
}
export function discardReactionHP(batch){
 for(const actor of batch.keys())pendingHP.delete(actor);
 batch.clear();
}
export async function commitReactionHP(batch){
 for(const [actor,entry] of batch){
  const live=actor._source.system.attributes.hp;
  if(live.value!==entry.saved.value||live.temp!==entry.saved.temp){
   const e=Error('Хиты изменились во время пересчёта реакции.');e.nativeFlowConflict=true;throw e;
  }
  const next=resolutionHP(actor),changes=entry.extra;
  if(next.value!==live.value)changes['system.attributes.hp.value']=next.value;
  if(next.temp!==(live.temp??0))changes['system.attributes.hp.temp']=next.temp;
  pendingHP.delete(actor);
  if(Object.keys(changes).length)await actor.update(changes,{nativeFlowReaction:true,dnd5e:{concentrationCheck:false}});
  else{
   // restore() reinstated the pre-hit effects. A no-op HP diff will not
   // trigger the automatic bloodied/downed callbacks a second time.
   await actor.updateBloodied?.({});
   if(next.value===0)await actor.updateDowned?.({});
  }
  await settleNativeStatuses(actor);
 }
 batch.clear();
}
export function combatantOnScene(member,scene){
 if(!scene||member.parent.scene&&member.parent.scene.id!==scene.id)return false;
 if(member.sceneId)return member.sceneId===scene.id;
 return !member.tokenId||member.token?.parent.id===scene.id;
}
export function combatFor(actor,token){
 if(!actor)return;
 const scene=token?.parent??canvas.scene;
 const matches=c=>c?.started&&c.combatants.some(member=>combatantOnScene(member,scene)
  &&member.actor?.uuid===actor.uuid&&(!token||!member.tokenId||member.tokenId===token.id));
 return matches(game.combat)?game.combat:game.combats.find(matches);
}
export function companionOwner(actor){const source=actor?.flags.dnd5e?.summon?.origin&&fromUuidSync(actor.flags.dnd5e.summon.origin,{strict:false});return source?.system.identifier==='primal-companion'||beastMasterKind(source)==='primal'?source.actor:null;}
export const onTurn=(actor,c=combatFor(actor))=>!c||c.combatant?.actor?.uuid===(mountedTurnOwner(actor)?.uuid??companionOwner(actor)?.uuid??actor.uuid);
const helpless=a=>!a||a.statuses.has('unconscious')||a.statuses.has('dead')||(a.system.attributes.hp.max>0&&resolutionHP(a).value<=0);
const limited=a=>['incapacitated','stunned','paralyzed','petrified'].some(s=>a.statuses.has(s));
export function willActive(actor){
 const stamp=actor?.getFlag(ID,'willTurn');if(!stamp||helpless(actor))return false;
 const c=combatFor(actor);
 return !!c&&c.combatant?.actor?.uuid===actor.uuid&&stamp===c.id+':'+c.round+':'+c.turn;
}
export function canWill(actor){
 if(helpless(actor)||!limited(actor)||willActive(actor)||Number(actor.system.attributes.exhaustion)>=6)return false;
 const c=combatFor(actor);
 return !!c&&c.combatant?.actor?.uuid===actor.uuid&&actor.items.some(i=>i.flags[ID]?.talent==='will');
}
export const incapacitated=a=>helpless(a)||limited(a)&&!willActive(a);
export function carryTurnReset(snapshot,actor){
 const data=snapshotActorData(snapshot,actor.uuid);if(!data)return false;
 data.flags??={};data.flags[ID]??={};
 for(const key of ['budget','classTurn']){
  const value=actor.getFlag(ID,key);
  if(value===undefined)delete data.flags[ID][key];else data.flags[ID][key]=clone(value);
 }
 return true;
}
export const allowMultipleSpells=()=>game.settings.get(ID,'allowMultipleSpells');
export const emptyBudget=()=>({action:0,baseMagic:false,extraActions:[],bonus:0,reaction:0,attacks:0,usedAttackAction:false,attackAttempts:0,unarmed:0,flurry:0,martialArts:false,haste:0,movement:0,dash:0});
// A grant available before the ordinary action may cover that non-Magic action,
// leaving the ordinary action for Magic. A later grant cannot rewrite history.
const eligibleGrant=(grant,budget,magic)=>!magic||grant.magic!==false||grant.withBase&&!budget.baseMagic
 ||allowMultipleSpells()&&!!grant.source&&mechanicIdentifier(fromUuidSync(grant.source,{strict:false}))==='action-surge';
export function economy(actor){const e=actor.getFlag(ID,'budget');return e&&e.combat===combatFor(actor)?.id?{...emptyBudget(),...clone(e)}:emptyBudget();}
export const slowRule=actor=>actor.effects.find(e=>e.active&&e.getFlag(ID,'recipe')?.slow)?.getFlag(ID,'recipe').slow;
export function extraAttacks(actor){if(slowRule(actor))return 1;const animal=animalAttacks(actor);if(animal)return animal;if(actor.getFlag(ID,'form'))return 1;const owner=companionOwner(actor);if(owner?.items.some(i=>mechanicIdentifier(i)==='bestial-fury'||beastMasterKind(i)==='fury'&&(owner.classes?.ranger?.system.levels??0)>=11))return 2;const fighter=actor.classes?.fighter?.system.levels??0;return Math.max(Number(actor.getFlag(ID,'attacksPerAction'))||1,fighter>=20?4:fighter>=11?3:actor.items.some(i=>mechanicIdentifier(i)==='extra-attack')?2:1);}
/** Daze affects the victim's next turn only; its reaction remains available. */
export function dazed(actor){
 const c=combatFor(actor);if(!c||!onTurn(actor,c))return false;
 return actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.dazed&&e.getFlag(ID,'sourceTurn')!==c.round+':'+c.turn);
}
const movedThisTurn=actor=>economy(actor).movement>0||(canvas.scene?.tokens??[]).some(t=>t.actor?.uuid===actor.uuid&&(t.movementHistory??[]).some(p=>Number(p.cost)>0&&!['displace','fall','catForce','nativeFlowForced'].includes(p.action)));
export const dazedMovementAllowed=actor=>!dazed(actor)||!economy(actor).action&&!economy(actor).bonus;
export function tracksCost(actor,cost){
 if(!['all','action','bonus','reaction','movement'].includes(cost))return true;
 const pref=actor.getFlag(ID,'economyTracking')??{};
 return pref.all??['action','bonus','reaction'].some(k=>pref[k]!==false);
}
const attackLimit=(actor,weapon,budget)=>slowRule(actor)||actor.getFlag(ID,'form')?1:Math.max(extraAttacks(actor),pactAttackLimit(actor,weapon,budget));
// A bonus strike is a use of the same attack, not a grant of Flurry attacks.
// Keep ordinary attacks and any already-paid blows first in the queue.
export function martialArtsBonus(a){
 const actor=a.actor;
 if(a.type!=='attack'||a.activation?.type!=='action'||mechanicIdentifier(a.item)!=='unarmed-strike'||!actor?.classes?.monk)return false;
 const e=economy(actor);
 return e.martialArts&&e.action&&!e.bonus&&!e.unarmed&&e.attacks>=attackLimit(actor,a.item,e)
  &&onTurn(actor)&&tracksCost(actor,'bonus')&&martialArtsAttack(actor,a);
}
export function canSpend(actor,cost,{attack=false,unarmed=false,magic=false,haste=false,weapon=null,dodge=false,commonKind=null,activity=null}={}){
 if(absent(actor)||!steelActionAllowed(actor,cost,{dodge})||!animalActionAllowed(actor,cost,{attack,dodge,commonKind,activity})||!mountedActionAllowed(actor,cost,{common:commonKind}))return false;
 if(dazed(actor)&&['action','bonus'].includes(cost)){const e=economy(actor);if(movedThisTurn(actor)||cost==='bonus'&&(e.action||e.bonus)||cost==='action'&&(e.bonus||e.action&&!(attack&&e.attacks>0&&e.attacks<attackLimit(actor,weapon,e))))return false;}
 if(['action','bonus'].includes(cost)&&actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.confusionTurn))return false;
 if(cost==='reaction'&&actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.noReactions))return false;
 if(activity?.flags?.[ID]?.talentAction==='will')return canWill(actor);
 if(incapacitated(actor))return false;const c=combatFor(actor);if(!c)return true;const e=economy(actor);
 if(cost==='reaction')return !tracksCost(actor,cost)||!e.reaction;
 if(['action','bonus'].includes(cost)&&!onTurn(actor,c))return false;
 if(slowRule(actor)){if(cost==='action'&&e.bonus||cost==='bonus'&&e.action)return false;if(attack&&slowRule(actor)==='2014'&&onTurn(actor,c)&&e.attackAttempts>0)return false;}
 if(!tracksCost(actor,cost))return true;
 if(unarmed&&e.unarmed>0&&cost==='action')return true;
 if(cost==='action')return !e.action||(attack&&e.attacks>0&&e.attacks<attackLimit(actor,weapon,e))||e.extraActions.some(g=>eligibleGrant(g,e,magic))||((attack||haste)&&!magic&&!e.haste&&actor.effects.some(f=>f.active&&f.getFlag(ID,'recipe')?.haste));
 return cost!=='bonus'||!e.bonus;
}
export async function spend(actor,cost,opts={}){
 if(!canSpend(actor,cost,opts))throw new Error('Действие или реакция уже потрачены либо сейчас не ваш ход.');
 const c=combatFor(actor);if(!c)return;const e=economy(actor),weapon=opts.weapon;e.combat=c.id;
 if(!tracksCost(actor,cost)){
  if(cost==='action'&&opts.attack)await actor.setFlag(ID,'budget',{...e,usedAttackAction:true});
  return;
 }
 if(opts.unarmed&&e.unarmed>0&&cost==='action'){e.unarmed--;if(e.flurry>0)e.flurry--;await actor.setFlag(ID,'budget',e);return;}
 if(cost==='action'&&e.action&&!(opts.attack&&e.attacks>0&&e.attacks<attackLimit(actor,weapon,e))){
  if((opts.attack||opts.haste)&&!opts.magic&&!e.haste&&actor.effects.some(f=>f.active&&f.getFlag(ID,'recipe')?.haste)){e.haste=1;await actor.setFlag(ID,'budget',e);return;}
  // Spend a restricted grant first so an unrestricted action remains available.
  let index=e.extraActions.findIndex(g=>g.magic===false&&eligibleGrant(g,e,opts.magic));
  if(index<0)index=e.extraActions.findIndex(g=>eligibleGrant(g,e,opts.magic));
  if(index<0)throw new Error('Нет подходящего дополнительного действия.');
  if(opts.magic&&e.extraActions[index].magic===false)e.baseMagic=true;
  e.extraActions.splice(index,1);e.attacks=0;e.pactAttacks=0;
 }
 if(cost==='action'&&!e.action)e.baseMagic=!!opts.magic;
 if(['action','bonus','reaction'].includes(cost))e[cost]=1;
 if(opts.attack&&cost==='action'){
  e.attacks++;
  if(martialArtsAttack(actor,opts.activity))e.martialArts=true;
  if(isPactWeapon(weapon,actor))e.pactAttacks=Number(e.pactAttacks??0)+1;
 }
 await actor.setFlag(ID,'budget',e);
}
export async function grantAction(actor,{source,magic=true,count=1}={}){
 const e=economy(actor),combat=combatFor(actor);if(combat)e.combat=combat.id;
 for(let n=0;n<count;n++)e.extraActions.push({source,magic,withBase:!e.action});
 await actor.setFlag(ID,'budget',e);
}
export async function resetTurn(c){const actor=c.combatant?.actor;if(!c.started||!actor)return;const key=`${c.id}:${c.round}:${c.turn}`;for(const member of [actor,...c.combatants.map(t=>t.actor).filter(a=>a&&(mountedTurnOwner(a)?.uuid??companionOwner(a)?.uuid)===actor.uuid)]){if(economy(member).turn===key)continue;await member.setFlag(ID,'budget',{combat:c.id,turn:key,...emptyBudget()});if(member.getFlag(ID,'displacementSuppressed'))await member.unsetFlag(ID,'displacementSuppressed');}}
export function speed(a,action){
 const movement=a.system.attributes.movement;
 action??=canvas.scene?.tokens.find(t=>t.actor?.uuid===a.uuid)?.movementAction??'walk';
 if(['crawl','jump'].includes(action))action='walk';
 let value=Number(movement[action])||0;
 // Native movement already adds the extra climbing/swimming cost when the
 // creature lacks that speed. Use walking as its budget, without doubling it.
 if(!value&&CONFIG.DND5E.movementTypes[action]?.walkFallback)value=Number(movement.walk)||0;
 return convertRange(value,movement.units??'ft');
}
function unboundedRemainingMovement(a,action){
 if(!dazedMovementAllowed(a))return 0;
 const budget=economy(a),maximum=speed(a,action)*(1+(budget.dash||0));
 if(!tracksCost(a,'movement'))return maximum;
 const history=canvas.scene.tokens.find(t=>t.actor?.uuid===a.uuid)?.movementHistory??[];
 return Math.max(0,maximum-(budget.movement||0)-history.reduce((sum,p)=>sum+(p.cost??0),0));
}
export const activeAction=(a,key)=>a.effects.some(e=>e.active&&e.getFlag(ID,'commonAction')===key);

export const remainingMovement=(a,action)=>{const base=unboundedRemainingMovement(a,action),cap=a.getFlag(ID,'supremeSneak'),combat=combatFor(a);if(!cap||!combat||cap.turn!==`${combat.id}:${combat.round}:${combat.turn}`)return base;return Math.min(base,Math.max(0,cap.maximum-voluntaryDistance(a)));};
import {voluntaryDistance} from './rogue.mjs';

/** The native initiative and mounted turn projection belong to the same Actor
 * snapshot. Do not capture the active turn or create/delete Combatants here. */
function captureCombatants(actor){
 return game.combats.contents.flatMap(c=>c.combatants.filter(t=>combatantOnScene(t,canvas.scene)&&t.actor?.uuid===actor.uuid).map(t=>({combat:c.id,id:t.id,initiative:t.initiative,mountedOwner:t.getFlag(ID,'mountedOwner')??null,companionOwner:t.getFlag(ID,'companionOwner')??null}))).sort((a,b)=>(a.combat+a.id).localeCompare(b.combat+b.id));
}
async function restoreCombatants(snapshot){
 const changes=new Map();
 for(const entry of snapshot)for(const saved of entry.combatants??[]){
  const combat=game.combats.get(saved.combat),current=combat?.combatants.get(saved.id);if(!current||current.actor?.uuid!==entry.uuid||!combatantOnScene(current,canvas.scene))continue;
  const update={_id:current.id};if(current.initiative!==saved.initiative)update.initiative=saved.initiative;
  for(const key of ['mountedOwner','companionOwner'])if((current.getFlag(ID,key)??null)!==saved[key]){if(saved[key]===null)update[`flags.${ID}.-=${key}`]=null;else update[`flags.${ID}.${key}`]=saved[key];}
  if(Object.keys(update).length>1){if(!changes.has(combat))changes.set(combat,[]);changes.get(combat).push(update);}
 }
 for(const[combat,updates]of changes){const active=combat.combatant?.id;await combat.updateEmbeddedDocuments('Combatant',updates,{turnEvents:false,nativeFlowRestore:true});combat.setupTurns();const index=combat.turns.findIndex(c=>c.id===active);if(index>=0&&combat.turn!==index)await combat.update({turn:index},{turnEvents:false,nativeFlowRestore:true});}
}
