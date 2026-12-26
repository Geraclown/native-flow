import {ID} from './rules.mjs';
import {applyEffects} from './effects.mjs';
import {isRestoring,resolutionHP} from './state.mjs';

/** Restore only the audited invocation's missing native activity and resource.
 * Existing user activities and configured uses remain untouched. */
export function adaptLevistus(source,identity){
 if(identity?.id!=='s53ZIfHnvsJ5v6UR')return;
 const s=source.system;s.activities??={};
 if(!Object.values(s.activities).length){const id='nfTombLevistus14';s.activities[id]={_id:id,name:source.name,type:'utility',activation:{type:'reaction'},consumption:{targets:[{type:'itemUses',target:'',value:'1',scaling:{}}],spellSlot:false},range:{units:'self'},target:{affects:{type:'self'},template:{}},duration:{value:'12',units:'second'},effects:[]};}
 if(!s.uses?.max)s.uses={max:'1',spent:0,recovery:[{period:'sr',type:'recoverAll'}]};
}
/** The ice absorbs the triggering hit before its drawbacks begin. */
export async function beginLevistus(activity,applyHP){
 const actor=activity.actor,amount=10*Number(actor.classes?.warlock?.system.levels??0),before=resolutionHP(actor).temp||0;
 await applyHP(actor,[{value:amount,type:'temphp',properties:new Set()}]);
 return {activity,owned:amount>before,amount};
}
export async function finishLevistus(tx,pending){
 if(!pending)return;
 const actor=pending.activity.actor,links=await applyEffects(pending.activity,tx,[actor],{extra:{replaceNative:true,tomb:true,...(actor.system.traits.ci.value.has('incapacitated')?{}:{status:'incapacitated'}),vulnerabilities:['fire'],movement:{walk:0,fly:0,swim:0,climb:0,burrow:0},expiry:'sourceNextEnd',seconds:12}});
 if(!links.length)throw Error('Не удалось создать эффект Гробницы Левистуса.');
 await actor.setFlag(ID,'tombTemp',{effect:links[0],owned:pending.owned});
 tx.results.push({name:actor.name,outcome:'Гробница Левистуса · лёд до конца следующего хода'});
}
/** A later larger grant replaces this source's temporary HP. Damage merely
 * reduces its remainder. Never erase a different grant when the ice expires. */
export function trackLevistusTemp(actor,changes,options={}){
 if(options.nativeFlowRestore||isRestoring()||!actor.getFlag(ID,'tombTemp')?.owned)return;
 const value=changes['system.attributes.hp.temp']??foundry.utils.getProperty(changes,'system.attributes.hp.temp');
 if(Number(value)>actor.system.attributes.hp.temp)foundry.utils.setProperty(changes,`flags.${ID}.tombTemp.owned`,false);
}
export async function reconcileLevistus(actor){
 const state=actor.getFlag(ID,'tombTemp');if(!state||isRestoring()||fromUuidSync(state.effect,{strict:false})?.active)return;
 await actor.update({[`flags.${ID}.-=tombTemp`]:null,...(state.owned?{'system.attributes.hp.temp':0}:{})});
}
export function registerLevistus(){Hooks.on('preUpdateActor',trackLevistusTemp);}
