import {patchPhantasmalSummon} from './wizard-illusion.mjs';
import {expireSteed,applySteedAppearance} from './steed.mjs';
import {durationSeconds} from './effects.mjs';
import {syncDemonCircles} from './demon-summons.mjs';
import {ID} from './rules.mjs';
import {spellEffectOrigin} from './library.mjs';
import {actors,isRestoring,turn} from './state.mjs';
import {isGM} from './transport.mjs';

const copy=value=>foundry.utils.deepClone(value);
const summonRule=effect=>effect?.getFlag(ID,'recipe')?.summon;
const tokenLink=token=>token?.getFlag(ID,'managedSummon');
export const managedSummonOwnerUuid=actor=>tokenLink(actor?.token)?.owner??null;
export const managedSummonHarmless=actor=>!!tokenLink(actor?.token)?.harmless;
const owners=()=>[...new Map([...game.actors,...game.scenes.contents.flatMap(scene=>scene.tokens.map(token=>token.actor))].filter(Boolean).map(actor=>[actor.uuid,actor])).values()].filter(a=>!managedSummonOwnerUuid(a));
const liveEffects=()=>owners().flatMap(a=>a.effects.filter(e=>!!summonRule(e)));
// Native timed effects expire at their declared turn edge. A world-clock jump
// during that turn must not delete only the token while its spell remains live.
const expired=effect=>effect.duration.expired||durationSeconds(effect.duration)===null&&effect.getFlag(ID,'seconds')&&game.time.worldTime-effect.getFlag(ID,'started')>=effect.getFlag(ID,'seconds');
const recordToken=(token,record)=>{
 const next=copy(record);next.uuid=token.actor.uuid;next.token=token.toObject();delete next.token.delta;delete next.token._regions; // Native derived Region membership is recomputed from position.
 // Persist the prepared native Actor source; native restore rebuilds its delta. Full native
 // state keeps embedded IDs/conditions/uses even if a cached template changes.
 const data=token.actor.toObject();next.actor=Object.fromEntries(['name','img','system','items','effects','flags'].map(k=>[k,copy(data[k])]));
 next.combatants=game.combats.contents.flatMap(c=>c.combatants.filter(x=>c.scene?.id===token.parent.id&&x.tokenId===token.id).map(x=>({combat:c.id,data:x.toObject()})));
 return next;
};

/** Read live native tokens into the COPIED owner snapshot. No document writes,
 * asynchronous hook races, or separate action journal. */
export function snapshotManagedSummons(actor,effects){
 for(const effect of effects){const rule=effect.flags?.[ID]?.recipe?.summon;if(!rule)continue;
  rule.tokens=rule.tokens.map(record=>{const scene=game.scenes.get(rule.scene),token=scene?.tokens.get(record.token._id);return token&&tokenLink(token)?.effect===`${actor.uuid}.ActiveEffect.${effect._id}`?recordToken(token,record):record.pocket?copy(record):{...record,deleted:true};});
 }
 return effects;
}

let templatePending=new Map();
export async function ensureSummonTemplate(source,controller){
 const key=source.uuid+'|'+(controller?.uuid??'GM'),ownership=controller?copy(controller.ownership):{default:0};
 let template=game.actors.find(a=>a.getFlag(ID,'summonTemplate')===key);
 if(template){if(JSON.stringify(template.ownership)!==JSON.stringify(ownership))await template.update({ownership});return template;}
 if(templatePending.has(key))return templatePending.get(key);
 const task=(async()=>{
  const data=source.toObject();delete data._id;data.folder=null;data.ownership=ownership;
  data.flags??={};data.flags[ID]??={};data.flags[ID].summonTemplate=key;
  data._stats??={};data._stats.compendiumSource=source.pack?source.uuid:source._stats?.compendiumSource??null;data._stats.duplicateSource=source.pack?null:source.uuid;
  data.prototypeToken??={};data.prototypeToken.actorLink=false;
  return CONFIG.Actor.documentClass.create(data,{keepEmbeddedIds:true,renderSheet:false});
 })().finally(()=>templatePending.delete(key));templatePending.set(key,task);return task;
}
function validateSource(source,position){
 if(source?.documentName!=='Actor'||source.type!=='npc')throw new Error('Для призыва нужен родной блок характеристик существа или магического объекта.');
 if(!position||!['x','y'].every(k=>Number.isFinite(position[k]))||position.elevation!==undefined&&!Number.isFinite(position.elevation))throw new Error('Укажите допустимое место призыва.');
 const bounds=canvas.dimensions?.sceneRect??{x:0,y:0,width:canvas.scene?.width,height:canvas.scene?.height};
 if(!canvas.scene||position.x<bounds.x||position.y<bounds.y||position.x>=bounds.x+bounds.width||position.y>=bounds.y+bounds.height)throw new Error('Место призыва должно находиться на сцене.');
}

/** One native summon, optionally appended to an existing caster effect. Caller
 * owns targeting/range/choice and resource payment in the existing transaction. */
export async function createManagedSummon(activity,tx,{source,position,seconds=60,controller=null,harmless=false,casterEffect=null,disposition,concentration=null,initiative='none',name,nativeProfile=null,nativeOptions={},endOnZeroHP=false,control=null}={}){
 if(!isGM()||!activity?.actor||!tx?.scope?.includes(activity.actor.uuid))throw new Error('Призыв выполняет активный мастер внутри текущего действия.');
 if(seconds!==null&&(!Number.isFinite(seconds)||seconds<=0)||!['none','roll','caster'].includes(initiative))throw new Error('Некорректная длительность или инициатива призыва.');
 if(typeof source==='string')source=await fromUuid(source);if(typeof controller==='string')controller=await fromUuid(controller);
 if(controller&&controller.documentName!=='Actor')throw new Error('Некорректный владелец призванного существа.');
 validateSource(source,position);
 if(casterEffect&&(casterEffect.parent?.uuid!==activity.actor.uuid||summonRule(casterEffect)?.scene&&summonRule(casterEffect).scene!==canvas.scene.id))throw new Error('Эффект призыва принадлежит другому участнику или сцене.');
 const template=await ensureSummonTemplate(source,controller),effectId=casterEffect?.id??foundry.utils.randomID(),effectUuid=`${activity.actor.uuid}.ActiveEffect.${effectId}`,tokenId=foundry.utils.randomID();
 const casterToken=canvas.scene.tokens.find(t=>t.actor?.uuid===activity.actor.uuid),link={effect:effectUuid,owner:activity.actor.uuid,controller:controller?.uuid??null,harmless};
 let token,sourceData=source.toObject();
 if(nativeProfile){
  if(activity.type!=='summon'||!activity.availableProfiles.some(p=>p._id===nativeProfile._id))throw new Error('Недоступный профиль призыва.');
  const changes=await activity.getChanges(template,nativeProfile,nativeOptions),data=await activity.getTokenData({actor:template,placement:copy(position),...changes});
  token=new CONFIG.Token.documentClass(data,{parent:canvas.scene});sourceData=token.actor.toObject();
  token.updateSource({_id:tokenId,actorLink:false,flags:{[ID]:{managedSummon:link}},...(name?{name}:{}),...(disposition!==undefined?{disposition}:{} )});
 }else token=await template.getTokenDocument({_id:tokenId,actorLink:false,...position,name:name??source.name,disposition:disposition??(controller?casterToken?.disposition??1:0),flags:{[ID]:{managedSummon:link}},delta:{flags:{dnd5e:{summon:{origin:activity.item.uuid}},[ID]:{managedSummon:link}}}});
 const tokenData=token.toObject();tokenData._id=tokenId;delete tokenData.delta?._id;
 const actorData=Object.fromEntries(['name','img','system','items','effects','flags'].map(k=>[k,copy(sourceData[k])]));
 patchPhantasmalSummon(activity,actorData);
 applySteedAppearance(nativeProfile,actorData,tokenData);
 actorData.flags??={};actorData.flags.dnd5e??={};actorData.flags.dnd5e.summon={...actorData.flags.dnd5e.summon,origin:activity.item.uuid};actorData.flags[ID]??={};actorData.flags[ID].managedSummon=link;
 const record={source:source.uuid,template:template.id,token:tokenData,actor:actorData,combatants:[],initiative,endOnZeroHP};
 const rule=copy(summonRule(casterEffect)??{scene:canvas.scene.id,tokens:[]});rule.tokens.push(record);if(control)rule.control=copy(control);
 if(casterEffect)await casterEffect.update({[`flags.${ID}.recipe.summon`]:rule});
 else{
  [casterEffect]=await activity.actor.createEmbeddedDocuments('ActiveEffect',[{_id:effectId,name:activity.item.name,img:activity.item.img,type:'base',system:{changes:[]},start:ActiveEffect.implementation.getEffectStart(),duration:{value:seconds,units:'seconds',expiry:seconds?'turnEnd':null},flags:{[ID]:{managed:true,spellOrigin:spellEffectOrigin(activity),source:activity.item.uuid,sourceActor:activity.actor.uuid,started:game.time.worldTime,seconds,concentration:control?null:concentration?.uuid??concentration,recipe:{summon:rule}}}}],{keepId:true});
 }
 await syncManagedSummons({arrivals:new Set([tokenId])});
 const created=canvas.scene.tokens.get(tokenId);if(!created?.actor)throw new Error('Не удалось создать призванное существо.');
 await assignSummonInitiative([created],activity.actor,initiative,tx);
 // Persist initial HP/resources and actual combatant IDs for subsequent cleanup.
 await recordManagedSummon(created);
 return {effect:casterEffect,token:created,actor:created.actor};
}

export async function assignSummonInitiative(tokens,caster,mode,tx){
 if(mode==='none'||!game.combat?.started||game.combat.scene?.id!==tokens[0]?.parent.id)return;
 if(!['caster','roll','group'].includes(mode))throw new Error('Неизвестный режим инициативы призыва.');
 const combat=game.combat,activeId=combat.combatant?.id,created=await combat.createEmbeddedDocuments('Combatant',tokens.map(token=>({tokenId:token.id,actorId:token.actorId,sceneId:token.parent.id})));
 if(mode==='caster')await combat.updateEmbeddedDocuments('Combatant',created.map((c,index)=>({_id:c.id,initiative:(combat.combatants.find(c=>c.actor?.uuid===caster.uuid)?.initiative??0)-.01*(index+1)})),{turnEvents:false});
 else {
  const {roll}=await import('./interaction.mjs');let shared;
  for(const [index,c] of created.entries()){
   const total=mode==='group'&&index>0?shared:(await roll(tx,'summon:initiative:'+tokens[index].id,{actor:tokens[index].actor.uuid,kind:'check',config:{ability:'dex',nativeFlowInitiative:true},label:'Инициатива · '+tokens[index].name}))[0].total;
   if(index===0)shared=total;await c.update({initiative:total},{turnEvents:false});
  }
 }
 if(combat.combatant?.id===activeId)tx.turn=turn();
 for(const token of tokens)await recordManagedSummon(token);
}

export async function recordManagedSummon(token,{deleted=false}={}){
 if(!isGM()||isRestoring())return;
 const link=tokenLink(token),effect=link&&fromUuidSync(link.effect,{strict:false});if(!effect)return;
 const rule=copy(summonRule(effect)),index=rule?.tokens.findIndex(r=>r.token._id===token.id);if(index==null||index<0)return;
 rule.tokens[index]=deleted?{...rule.tokens[index],deleted:true}:recordToken(token,rule.tokens[index]);
 await effect.update({[`flags.${ID}.recipe.summon`]:rule},{nativeFlowSummonSync:true});
}

/** Control belongs to the underlying native Actor, not just a colored token.
 * Switch to a GM-owned template while preserving the live ActorDelta and IDs.
 * The caster effect remains the journal owner, so undo restores the old binding. */
export async function releaseManagedSummonControl(effect){
 if(!isGM()||isRestoring())return;
 const rule=copy(summonRule(effect));if(!rule?.control||rule.control.released)return;
 for(let index=0;index<rule.tokens.length;index++){
  const saved=rule.tokens[index],token=game.scenes.get(rule.scene)?.tokens.get(saved.token._id);if(saved.deleted||!token)continue;
  const record=recordToken(token,saved),source=await fromUuid(record.source);if(!source)throw Error('Источник неконтролируемого призыва недоступен.');
  const template=await ensureSummonTemplate(source,null),link={...record.token.flags[ID].managedSummon,controller:null,uncontrolled:true};
  record.template=template.id;record.token.actorId=template.id;record.token.disposition=-Math.sign(record.token.disposition)||-1;record.token.flags[ID].managedSummon=link;record.actor.flags[ID].managedSummon=copy(link);
  record.uuid=`Scene.${rule.scene}.Token.${record.token._id}.Actor.${template.id}`;
  // Native combatants keep their IDs and initiative when the token changes owner.
  for(const entry of record.combatants??[])entry.data.actorId=template.id;
  rule.tokens[index]=record;
 }
 rule.control.released=true;rule.control.releasedAt=game.time.worldTime;
 const cap=Number(rule.control.survivalSeconds)||Infinity,seconds=Math.min(Number(effect.getFlag(ID,'seconds'))||Infinity,cap),expiry=Number.isFinite(seconds)?{[`flags.${ID}.seconds`]:seconds,duration:{value:seconds,units:'seconds',expiry:'turnEnd'}}:{};
 await effect.update({[`flags.${ID}.recipe.summon`]:rule,...expiry},{nativeFlowSummonSync:true});
}

let synchronizing=false;
/** Ordinary reconciliation only creates/removes projections. It NEVER resets an
 * existing summon to its initial HP or location. Restoration explicitly hydrates
 * saved native data into the same token/embedded IDs. */
export async function syncManagedSummons({restore=false,restoreOwners=null,arrivals=new Set()}={}){
 if(!isGM()||synchronizing||isRestoring()&&!restore)return;synchronizing=true;
 try{
  const desired=new Map();
  for(const effect of liveEffects()){
   if(!restore&&await expireSteed(effect))continue;
   let rule=summonRule(effect),seconds=effect.getFlag(ID,'seconds');const concentration=effect.getFlag(ID,'concentration');
   if(!restore&&rule.control?.concentration&&!fromUuidSync(rule.control.concentration,{strict:false})&&!expired(effect)){
    const kind=rule.control.kind;
    if(kind==='lesser-demon'||kind==='greater-demon'&&!rule.control.released){await effect.delete();continue;}
    if(kind==='greater-demon'&&!rule.control.releaseExpiresAt&&!rule.control.awaitingRelease){const next=copy(rule);next.control.awaitingRelease=true;await effect.update({[`flags.${ID}.recipe.summon`]:next},{nativeFlowSummonSync:true});rule=summonRule(effect);Hooks.callAll('nativeFlowDemonRelease',effect.uuid);}
    else if(!rule.control.released){await releaseManagedSummonControl(effect);rule=summonRule(effect);seconds=effect.getFlag(ID,'seconds');}
   }
   // A suppressed caster feature (e.g. Polymorph) does not dismiss an already
   // existing creature. Its duration/concentration still controls the lifetime.
   if(expired(effect)||concentration&&!fromUuidSync(concentration,{strict:false}))continue;
   let updated;
   for(const record of rule.tokens){
    const token=game.scenes.get(rule.scene)?.tokens.get(record.token._id);
    if(!record.deleted&&record.endOnZeroHP&&token?.actor.system.attributes.hp.max>0&&token.actor.system.attributes.hp.value<=0){updated??=copy(rule);updated.tokens[rule.tokens.indexOf(record)]={...recordToken(token,record),deleted:true};continue;}
    if(!record.deleted&&!record.pocket)desired.set(`${rule.scene}.${record.token._id}`,{effect,rule,record});
   }
   if(updated&&effect.getFlag(ID,'spellObject')?.kind==='unseen-servant'&&updated.tokens.every(record=>record.deleted)){await effect.delete();continue;}
   if(updated)await effect.update({[`flags.${ID}.recipe.summon`]:updated},{nativeFlowSummonSync:true});
  }
  for(const scene of game.scenes){
   const stale=scene.tokens.filter(t=>tokenLink(t)&&!desired.has(`${scene.id}.${t.id}`));
   if(stale.length){
    const ids=new Set(stale.map(t=>t.id));
    for(const combat of game.combats)if(combat.scene?.id===scene.id){const combatants=combat.combatants.filter(c=>ids.has(c.tokenId));if(combatants.length)await combat.deleteEmbeddedDocuments('Combatant',combatants.map(c=>c.id),{turnEvents:false,nativeFlowSummonSync:true,nativeFlowRestore:restore});}
    await scene.deleteEmbeddedDocuments('Token',[...ids],{nativeFlowSummonSync:true,nativeFlowRestore:restore});
   }
  }
  for(const {effect,rule,record}of desired.values()){
   const scene=game.scenes.get(rule.scene);if(!scene)continue;
   let token=scene.tokens.get(record.token._id);const create=!token,hydrate=restore&&!!restoreOwners?.has(effect.parent?.uuid??effect.uuid.split('.ActiveEffect.')[0]);
   if(!token){
    const data=copy(record.token);data.actorId=record.template;data.actorLink=false;
    if(!game.actors.has(record.template))throw new Error('Удалён блок характеристик призванного существа; восстановите его из резервной копии.');
    [token]=await scene.createEmbeddedDocuments('Token',[data],{keepId:true,dnd5e:{autoRollNPCHP:'no'},nativeFlowSummonSync:true,nativeFlowRestore:restore});
   }
   const transferred=token.actorId!==record.template;
   if(transferred)await token.update({actorId:record.template,actorLink:false,disposition:record.token.disposition,[`flags.${ID}.managedSummon`]:copy(record.token.flags[ID].managedSummon)},{animate:false,nativeFlowSummonSync:true,nativeFlowRestore:restore});
   if(create||hydrate||transferred){
    // Same native ActorDelta; state.restore handles tombstones and embedded IDs.
    const {restore:restoreState}=await import('./state.mjs');
    await restoreState([{uuid:token.actor.uuid,data:{system:record.actor.system,flags:record.actor.flags,items:record.actor.items,effects:record.actor.effects},appearance:{name:record.actor.name,img:record.actor.img},tokens:[]}]);
    // Region membership is native derived state; canonical snapshots omit it.
    // Do not turn that omission into a forced deletion of the required field.
    if(hydrate){const patch=foundry.utils.diffObject(token.toObject(),record.token,{deletionKeys:true,bidirectional:true});delete patch.delta;delete patch.actorId;delete patch.actorLink;delete patch._id;delete patch._regions;delete patch['-=_regions'];if(Object.keys(patch).length)await token.update(patch,{isUndo:true,nativeFlowRestore:true,nativeFlowSummonSync:true,animate:false});}
    for(const saved of record.combatants??[]){const combat=game.combats.get(saved.combat);if(!combat)continue;const current=combat.combatants.get(saved.data._id);if(!current)await combat.createEmbeddedDocuments('Combatant',[saved.data],{keepId:true});else if(hydrate||transferred)await current.update(saved.data);}
   }
   if(create&&!restore&&arrivals.has(token.id))await token.update({[`flags.${ID}.summonArrival`]:effect.uuid},{nativeFlowArrival:effect.uuid+':'+token.id,nativeFlowSummonSync:true});
  }
  await syncDemonCircles(liveEffects());
 }finally{synchronizing=false;}
}

let registered=false;
export function registerManagedSummons(){
 if(registered)return;registered=true;
 Hooks.on('deleteToken',(token,options)=>{if(!options.nativeFlowSummonSync&&!options.nativeFlowRestore&&!isRestoring()&&tokenLink(token))void recordManagedSummon(token,{deleted:true}).catch(console.error);});
}

/** A temporarily dismissed familiar retains its native ledger and embedded IDs.
 * Caller validates spell range/placement and owns the normal action transaction. */
export async function setManagedSummonPocket(effect,tokenId,{pocket=true,position,scene=canvas.scene}={}){
 if(!isGM()||!effect?.parent?.uuid)throw Error('Карманным измерением управляет активный мастер.');
 const rule=copy(summonRule(effect)),index=rule?.tokens.findIndex(r=>r.token._id===tokenId);if(index==null||index<0||rule.tokens[index].deleted)throw Error('Призванное существо больше недоступно.');
 const old=rule.tokens[index],token=game.scenes.get(rule.scene)?.tokens.get(tokenId),record=token?recordToken(token,old):old;
 if(pocket){if(!token&&!record.pocket)throw Error('Токен существа удалён, а не временно отпущен.');record.pocket=true;}
 else {
  if(!record.pocket)throw Error('Существо уже находится вне карманного измерения.');
  if(!scene||scene.id!==canvas.scene.id||!position||!['x','y','elevation'].every(k=>Number.isFinite(position[k])))throw Error('Выберите допустимое место возвращения на текущей сцене.');
  const bounds=scene.dimensions.sceneRect,size=scene.grid.size,width=record.token.width*size,height=record.token.height*size;
  if(position.x<bounds.x||position.y<bounds.y||position.x+width>bounds.right||position.y+height>bounds.bottom)throw Error('Существо должно целиком помещаться на сцене.');
  if(rule.scene!==scene.id){if(rule.tokens.length!==1)throw Error('Совместный призыв нельзя переносить между сценами по одному.');record.combatants=[];rule.scene=scene.id;}
  record.pocket=false;record.deleted=false;record.token={...record.token,...copy(position)};record.uuid=`Scene.${scene.id}.Token.${tokenId}.Actor.${record.template}`;
 }
 rule.tokens[index]=record;await effect.update({[`flags.${ID}.recipe.summon`]:rule},{nativeFlowSummonSync:true});
 await syncManagedSummons({arrivals:pocket?new Set():new Set([tokenId])});return pocket?null:scene.tokens.get(tokenId);
}
