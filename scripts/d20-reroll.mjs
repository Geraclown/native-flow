import {ID} from './rules.mjs';
import {clone,fingerprint,snapshotActorData,isRestoring} from './state.mjs';
import {monkFeature,monkFeatureRule} from './monk-2014.mjs';
import {rpc,gm} from './transport.mjs';

export function monkD20Rule(item,spec){
 if(!['save','concentration'].includes(spec.kind)||monkFeatureRule(item)?.key!=='diamond-soul'||monkFeature(item.actor,'diamond-soul')?.uuid!==item.uuid)return null;
 return {kinds:['save'],self:'only',failedOnly:true,reroll:true,allowIncapacitated:true,cost:'special',activityId:'dnd5eactivity000'};
}
export function failedD20(spec,result){
 if(!result)return null;
 if(spec.config?.saveType==='death'){if(result.fumble)return true;if(result.critical)return false;}
 return Number.isFinite(spec.config?.target)?result.total<spec.config.target:null;
}
/** Clone the original native D20 formula/options, including its bonus dice. A
 * Portent stores the pre-replacement roll so a reroll isn't another fixed die. */
export function freshD20(data,extra=0){
 const original=Roll.fromData(data),template=original.options.nativeFlowPortentOriginal;
 const roll=template?new original.constructor(template.formula,{},template.options):original.clone();
 // A native clone re-parses its terms but retains configured=true. Reapply
 // native flags/critical thresholds to the fresh D20Die before evaluation.
 roll.configureModifiers();
 for(const key of Object.keys(roll.options))if(/^nativeFlow(?:Portent|D20)/.test(key))delete roll.options[key];
 roll.options.nativeFlowD20Managed=true;
 if(extra){const term=new foundry.dice.terms.NumericTerm({number:Math.abs(extra),options:{flavor:'Предыдущие модификаторы'}});roll.terms.push(new foundry.dice.terms.OperatorTerm({operator:extra<0?'-':'+'}),term);roll.resetFormula();}
 return roll;
}
export function deathResult(death,roll,target=10){
 return dnd5e.dataModels.actor.AttributesFields.applyDeathSaveResult(death,{isSuccess:!roll.fumble&&(roll.critical||roll.total>=target),isCritical:!!roll.critical,isFumble:!!roll.fumble});
}
const harmlessStatus=e=>!(e.system?.changes?.length)&&!e.disabled&&e.statuses?.length&&e.statuses.every(s=>['dead','unconscious','stable','bloodied'].includes(s));
/** Accept exactly the native death-save updates and their native status effects.
 * Resource, position, item and unrelated effect changes still stop undo. */
export function expectedDeathSnapshot(before,current,actorUuid,result){
 const expected=clone(before),a=snapshotActorData(expected,actorUuid),now=snapshotActorData(current,actorUuid);if(!a||!now)return null;
 for(const [key,value] of Object.entries(result.updates))foundry.utils.setProperty(a,key,value);
 const oldEffects=new Map(a.effects.map(e=>[e._id,e])),newEffects=new Map(now.effects.map(e=>[e._id,e]));
 for(const [id,e] of oldEffects){const next=newEffects.get(id);if(next&&fingerprint(e)===fingerprint(next))continue;
  if(!(result.outcome==='revive'&&e.flags?.dnd5e?.autoDowned&&!next))return null;
 }
 for(const [id,e] of newEffects){if(oldEffects.has(id))continue;
  if(!harmlessStatus(e))return null;
  const allowed=new Set(result.outcome==='death'?['dead','unconscious','bloodied']:result.outcome==='stable'?['stable','unconscious','bloodied']:result.outcome==='revive'?['bloodied']:['unconscious','bloodied']);
  if(!e.statuses.every(s=>allowed.has(s)))return null;
 }
 a.effects=clone(now.effects);return expected;
}
export async function restoreNativeDeath(tx){
 if(!tx.nativeDeath?.completed)return;
 const actor=fromUuidSync(tx.actor),r=deathResult(actor.system.attributes.death,tx.nativeDeath.original,tx.nativeDeath.target),Field=dnd5e.dataModels.chatMessage.fields.ActorDeltasField;
 const deltas=Field.getDeltas(actor,{actor:r.updates,item:[]});await actor.update(r.updates);
 if(r.outcome==='death'){await actor.toggleStatusEffect('dead',{active:true,overlay:true});if(actor.concentration.effects.size)await actor.endConcentration();}
 else if(r.outcome==='stable')await actor.toggleStatusEffect('stable',{active:true});
 await actor.updateDowned({});await actor.updateBloodied({});
 const card=tx.nativeDeath.card&&game.messages.get(tx.nativeDeath.card);if(card)await card.update({'system.deltas':deltas,'system.outcome':r.outcome??null});
}
let registered=false;
/** Actor.rollDeathSave mutates counters only after D20 evaluation. Finalize the
 * existing adjustment journal once that native method and mortality wrapper end. */
export function registerNativeD20Completion(){
 if(registered)return;registered=true;const proto=CONFIG.Actor.documentClass.prototype,native=proto.rollDeathSave;
 proto.rollDeathSave=async function(...args){
  if(isRestoring())return native.apply(this,args);
  let completed=false,card;const hook=Hooks.on('dnd5e.postRollDeathSave',(_rolls,details)=>{if(details.subject===this){completed=true;card=details.message;}});
  let result;try{result=await native.apply(this,args);}finally{Hooks.off('dnd5e.postRollDeathSave',hook);}
  const messageId=result?.[0]?.options?.nativeFlowD20Message;
  if(messageId){await this.updateDowned({});await this.updateBloodied({});await rpc(gm(),'d20-native-complete',{actor:this.uuid,messageId,completed,card:card?.id});}
  return result;
 };
}
