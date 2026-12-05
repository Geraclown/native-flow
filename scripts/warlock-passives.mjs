import {ID} from './rules.mjs';
import {activeFamiliar,familiarFeature} from './familiar.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';

/** Being unconscious does not disable Gift: only the familiar's presence and
 * distance matter. Use its actual scene, including a rest outside the viewed scene. */
export function everLivingGift(actor){
 const feature=actor&&familiarFeature(actor,'gift-of-ever-living-ones');if(!feature)return null;
 const f=activeFamiliar(actor);if(!f?.token||f.pocket||f.actor.system.attributes.hp.value<=0)return null;
 const caster=actor.isToken?actor.token:f.scene.tokens.find(t=>t.actor?.uuid===actor.uuid);
 return caster?.parent.id===f.scene.id&&distanceAt(caster,f.token,f.scene)<=convertRange(100,'ft',f.scene)+.01?feature:null;
}
export function maximizeEverLivingRolls(rolls,config){
 const actor=config.subject?.documentName==='Actor'?config.subject:null,hitDie=config.hookNames?.includes('hitDie');
 if(!config.nativeFlowEverLiving&&!(hitDie&&everLivingGift(actor)))return;
 for(const r of rolls){if(!hitDie&&r.options.type!=='healing')continue;for(const die of r.dice){const mod=`min${die.faces}`;if(!die.modifiers.includes(mod))die.modifiers.push(mod);}r.resetFormula();}
}
/** A multi-target healing roll remains normal for everyone else. Only this
 * recipient gets its own maximized native healing result in the same journal. */
export async function everLivingHealing(tx,key,a,target,damages,spec,{roll,multiplier=1}){
 const feature=everLivingGift(target.actor);if(!feature||!spec||!damages.some(d=>d.type==='healing'))return damages;
 const original=tx.rolls['damage:'+key]??[],healing=original.filter(r=>r.options?.type==='healing');
 if(!healing.some(r=>Roll.fromData(r.data).dice.some(d=>d.results.some(r=>r.active!==false&&r.result<d.faces))))return damages;
 const result=await roll(tx,`damage:${key}:ever-living:${target.id}`,{...spec,label:feature.name+' · '+target.name,config:{...spec.config,nativeFlowMaximize:false,nativeFlowEverLiving:true}});
 const total=result.filter(r=>r.options.type==='healing').reduce((n,r)=>n+r.total,0)*multiplier;
 let used=false;return damages.flatMap(d=>d.type!=='healing'?[d]:used?[]:(used=true,[{...d,value:total}]));
}
export function registerWarlockPassives(){
 Hooks.on('dnd5e.postHitDieRollConfiguration',maximizeEverLivingRolls);
 Hooks.on('dnd5e.postDamageRollConfiguration',maximizeEverLivingRolls);
}
