import {clone,isRestoring,resolutionHP} from './state.mjs';

/** Ordinary damage and damage at zero use the same rule in 2014 and 2024.
 * Temporary HP absorb excess damage, but do not prevent death-save failures
 * when a creature already at zero HP takes damage. A survival floor of one
 * HP is resolved before this function, so it cannot produce a false death. */
export function damageMortality({before,amount,remainingHP,maxHP,failures=0,critical=false,dead=false,npc=false,important=false}){
 if(dead||!(amount>0)||!(maxHP>0)||remainingHP>0)return null;
 const excess=Math.max(0,amount-Math.max(0,before.temp||0)-Math.max(0,before.value));
 const massive=excess>=maxHP;
 const failure=massive?3:before.value<=0?Math.min(3,failures+(critical?2:1)):failures;
 return {dead:massive||failure>=3||npc&&!important,massive,failure,damagedAtZero:before.value<=0};
}
export function damageCritical(options={}){
 if(typeof options.nativeFlowCritical==='boolean')return options.nativeFlowCritical;
 const message=options.origin??options.originatingMessage;
 return !!message?.rolls?.some(r=>r.options?.isCritical===true);
}
export async function resolveDamageMortality(actor,context){
 if(isRestoring()||!context)return null;
 const hp=resolutionHP(actor),death=actor.system.attributes.death;
 const outcome=damageMortality({...context,remainingHP:hp.value,maxHP:hp.effectiveMax??hp.max,failures:death?.failure??0,dead:actor.statuses.has('dead'),npc:actor.type==='npc',important:!!actor.system.traits.important});
 if(!outcome)return null;
 if(actor.statuses.has('stable'))await actor.toggleStatusEffect('stable',{active:false});
 if(outcome.dead&&actor.concentration?.effects.size)await actor.endConcentration();
 if(death&&death.failure!==outcome.failure)await actor.update({'system.attributes.death.failure':outcome.failure},{nativeFlowMortality:true});
 if(outcome.dead){
  if(!actor.statuses.has('dead'))await actor.toggleStatusEffect('dead',{active:true,overlay:true});
 }else if(!actor.statuses.has('unconscious')){
  const effect=await ActiveEffect.implementation.fromStatusEffect('unconscious');
  effect.updateSource({flags:{dnd5e:{autoDowned:true}}});
  await actor.createEmbeddedDocuments('ActiveEffect',[effect.toObject()],{keepId:true});
 }
 return outcome;
}

/** Native sheet/chat damage keeps native calculation and HP mutation. Only the
 * completed result receives the missing death rules; aborted damage does not.
 * Managed actions call the same helper after their own reaction/form pipeline. */
export function registerNativeMortality(){
 const Native=CONFIG.Actor.documentClass,native=Native.prototype.applyDamage;
 Native.prototype.applyDamage=async function(damages,options={}){
  if(isRestoring())return native.call(this,damages,options);
  let context,applied=false;
  const before=Hooks.on('dnd5e.preApplyDamage',(actor,amount,_updates,supplied)=>{
   if(actor!==this||supplied!==options)return;
   if(amount<0&&actor.statuses.has('dead'))return false;
   context={before:clone(actor.system.attributes.hp),amount,critical:damageCritical(options)};
  });
  const after=Hooks.on('dnd5e.applyDamage',(actor,_amount,supplied)=>{if(actor===this&&supplied===options)applied=true;});
  let result;
  try{result=await native.call(this,damages,options);}finally{Hooks.off('dnd5e.preApplyDamage',before);Hooks.off('dnd5e.applyDamage',after);}
  options.nativeFlowDamageApplied=applied;
  if(applied&&!options.nativeFlowMortalityManaged){
   const effective=options.nativeFlowMortalityContext??context;
   if(effective)await resolveDamageMortality(this,{...effective,critical:damageCritical(options)});
  }
  return result;
 };
 const deathSave=Native.prototype.rollDeathSave;
 Native.prototype.rollDeathSave=async function(...args){
  let outcome,completed=false;
  const before=Hooks.on('dnd5e.rollDeathSaveV2',(rolls,details)=>{
   if(details.subject!==this)return;const roll=rolls[0],target=roll.options.target??10;
   // Native 6.0.6 checks the modified total before natural 1/20. Large bonuses
   // must not turn a natural 1 into success, nor penalties prevent revival on 20.
   if(roll.isFumble&&roll.total>=target||roll.isCritical&&roll.total<target){
    const corrected=dnd5e.dataModels.actor.AttributesFields.applyDeathSaveResult(this.system.attributes.death,{isSuccess:!roll.isFumble&&(roll.isCritical||roll.total>=target),isCritical:roll.isCritical,isFumble:roll.isFumble});
    for(const key of ['system.attributes.death.success','system.attributes.death.failure','system.attributes.hp.value'])delete details.updates[key];
    Object.assign(details.updates,corrected.updates);details.outcome=corrected.outcome;
   }
   outcome=details;
  });
  const after=Hooks.on('dnd5e.postRollDeathSave',(_rolls,details)=>{if(details.subject===this)completed=true;});
  let result;
  try{result=await deathSave.apply(this,args);}finally{Hooks.off('dnd5e.rollDeathSaveV2',before);Hooks.off('dnd5e.postRollDeathSave',after);}
  if(completed&&!isRestoring()&&this.system.attributes.hp.value===0){
   if(outcome?.outcome==='death'&&this.system.attributes.death.failure>=3){
    await this.toggleStatusEffect('dead',{active:true,overlay:true});
    if(this.concentration?.effects.size)await this.endConcentration();
   }else if(outcome?.outcome==='stable')await this.toggleStatusEffect('stable',{active:true});
  }
  return result;
 };
}
