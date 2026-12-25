import {hunterFearSave,hunterArmorBonus} from './hunter-2014.mjs';
import {artilleristOrigin,cannonActor} from './artillerist.mjs';
import {nonCreatureSpellObject} from './spell-objects.mjs';
import {incapacitated,activeAction,speed,combatFor,companionOwner,economy,absent} from './state.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {fogObscures} from './areas.mjs';
import {ID} from './rules.mjs';
import {armorerAttackOptions} from './armorer.mjs';
import {familiarDeliveryToken} from './familiar.mjs';
export const activityOrigin=activity=>artilleristOrigin(activity)??familiarDeliveryToken(activity)??canvas.scene.tokens.find(t=>t.actor?.uuid===activity.actor.uuid);
import {edition,profile,identifier,equipped,spellLike,castsSpell,isSorcererSpell,activityProfile} from './library.mjs';
const any=(actor,list)=>list.some(s=>actor.statuses.has(s));
// Read only declared boolean rules. Imported expressions are never executed.
export const rollRulePath=path=>/^(?:(?:advantage|disadvantage)\.(?:all|attack\.(?:all|mwak|rwak|msak|rsak)|(?:ability\.)?save\.(?:all|str|dex|con|int|wis|cha)|ability\.check\.(?:all|str|dex|con|int|wis|cha)|skill\.(?:all|[a-z]{3}))|grants\.(?:advantage|disadvantage|noAdvantage)\.attack\.(?:all|mwak|rwak|msak|rsak)|grants\.noCritical\.all|magicResistance\.(?:all|save\.all)|superSaver\.(?:str|dex|con|int|wis|cha))$/.test(path);
export function rollRule(actor,...paths){
 const enabled=value=>value===true||value===1||value==='1'||value==='true'||value==='!target.statuses.incapacitated'&&!incapacitated(actor);
 const effects=Array.from(actor.allApplicableEffects()).filter(e=>{
  if(!e.active)return false;
  const source=e.parent.documentName==='Item'?e.parent:fromUuidSync(e.getFlag(ID,'source')??'',{strict:false});
  return !source||!profile(source).displacement;
 });
 return paths.some(path=>rollRulePath(path)&&([actor._source.flags?.[ID]?.rollRules,actor._source.flags?.['midi-qol']].some(flags=>enabled(foundry.utils.getProperty(flags??{},path)))||effects.some(e=>e.system.changes?.some(c=>['flags.midi-qol.'+path,`flags.${ID}.rollRules.${path}`].includes(c.key)&&(!c.conditions||c.conditions==='{}'||typeof c.conditions==='object'&&!Object.keys(c.conditions).length)&&enabled(c.value)))));
}
function displacement(actor){
 if(!actor.items.some(i=>equipped(i)&&profile(i).displacement)||speed(actor)<=0||any(actor,['grappled','restrained','paralyzed','stunned','unconscious']))return false;
 const suppressed=actor.getFlag(ID,'displacementSuppressed');
 return !(suppressed&&(suppressed.combat&&combatFor(actor)?.id===suppressed.combat||game.time.worldTime<suppressed.started+6));
}
const effectRule=(actor,key)=>actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.[key]);
export function effectSightRange(actor,key='seeInvisible'){
 return Math.max(0,...(actor?.effects??[]).filter(e=>e.active&&!e.duration.expired).map(e=>{const value=e.getFlag(ID,'recipe')?.[key];return value===true?Infinity:Number(value)||0;}));
}
/** Derive native token detection from active effects; never persist a sight
 * override, so expiration and undo also restore the player's token settings. */
export function registerEffectSight(){
 const proto=CONFIG.Token.documentClass.prototype,prepare=proto._applySenseVision;
 proto._applySenseVision=function(...args){
  prepare.apply(this,args);const value=effectSightRange(this.actor);if(!value)return;
  const scene=this.parent?.documentName==='Scene'?this.parent:canvas.scene,distance=Number.isFinite(value)?scene?convertRange(value,'ft',scene):value:Infinity,mode=this.detectionModes.seeInvisibility;
  if(mode){mode.enabled=true;mode.range=Math.max(mode.range??0,distance);}else this.detectionModes.seeInvisibility={enabled:true,range:distance};
 };
}
function specialSight(source,target){
 if(!source||!target)return false;
 const senses=source.actor.system.attributes.senses,distance=distanceAt(source,target);
 return ['blindsight','truesight'].some(k=>{const range=convertRange(Number(senses[k]??senses.ranges?.[k])||0,senses.units??'ft');return range>0&&range>=distance;});
}
export function saveOptions(activity,target,ability){
 const spell=spellLike(activity),magical=spell||activity.flags?.[ID]?.magical===true||activity.item.system.properties?.has('mgc');
 // Several books distinguish spells from other magical effects. The legacy
 // shared flag alone does not encode that distinction.
 const magicSave=rollRule(target.actor,'magicResistance.all','magicResistance.save.all')&&(spell||magical&&Array.from(target.actor.allApplicableEffects()).some(e=>e.active&&['spellguard-shield','robe-of-the-archmagi'].includes(identifier(e.parent))));
 return {advantage:magical&&target.actor.effects.some(e=>e.active&&e.getFlag(ID,'aura')?.ebonCircle)||hunterFearSave(activity,target)||spell&&target.actor.items.some(i=>profile(i).spellSaveAdvantage)||ability==='dex'&&dodging(target.actor)||rollRule(target.actor,'advantage.all','advantage.save.all',`advantage.save.${ability}`,'advantage.ability.save.all',`advantage.ability.save.${ability}`)||magicSave,
  disadvantage:castsSpell(activity)&&target.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.spellSaveDisadvantage&&e.getFlag(ID,'sourceActor')===activity.actor.uuid)||rollRule(target.actor,'disadvantage.all','disadvantage.save.all',`disadvantage.save.${ability}`,'disadvantage.ability.save.all',`disadvantage.ability.save.${ability}`)};
}
export function contextualDamage(actor,damages,options){
 const source=options.nativeFlowSource&&fromUuidSync(options.nativeFlowSource,{strict:false});
 const resistance=options.nativeFlowFamiliarResistance||spellLike(source)&&(actor.items.some(i=>profile(i).spellDamageResistance)||actor.effects.some(e=>e.active&&e.getFlag(ID,'aura')?.spellDamageResistance));
 const physical=actor.effects.filter(e=>e.active).map(e=>e.getFlag(ID,'recipe')?.nonmagicalResistance).filter(Boolean);
 if(!resistance&&!physical.length||options.ignore===true||options.ignore?.resistance===true)return;
 for(const d of damages){
  const magical=spellLike(source)||source?.item?.system.properties?.has('mgc')||d.properties?.has?.('mgc')||d.properties?.includes?.('mgc');
  if(!resistance&&(magical||!physical.some(r=>r==='all'||r.includes(d.type))))continue;
  if(!CONFIG.DND5E.damageTypes[d.type]||d.active?.all?.resistance||d.active?.type?.resistance||d.active?.spell?.resistance||options.ignore?.resistance?.has?.('ALL')||options.ignore?.resistance?.has?.(d.type))continue;
  const vulnerable=d.active?.all?.vulnerability||d.active?.type?.vulnerability;
  // Resistance is applied before vulnerability and never stacks with another
  // resistance. Preserve native damage reduction, saves, immunities and rounding.
  d.value=vulnerable?Math.trunc(d.value/4)*2:Math.trunc(d.value/2);
  d.active??={};d.active[resistance?'spell':'nonmagical']={resistance:true};d.active.multiplier=(d.active.multiplier??1)/2;
 }
 damages.amount=Math.trunc(damages.filter(d=>!['temphp','maximum'].includes(d.type)).reduce((sum,d)=>sum+d.value,0));
 if(damages.tempMax<0)damages.amount+=damages.tempMax;
 if(damages.amount>0&&damages.amount<(actor.system.attributes.hp.dt??0)&&!options.ignore?.threshold){damages.amount=0;for(const d of damages){if(CONFIG.DND5E.damageTypes[d.type]){d.value=0;d.active.threshold=true;}}}
}
export function rangeDistance(activity,long=false){
 const weapon=activity.type==='attack'&&activity.item.type==='weapon'&&!activity.range.override;
 const r=weapon?activity.item.system.range:activity.range,units=r?.units;
 // Activity.range.value is expanded to the weapon's maximum by dnd5e.
 // Read the weapon's original range to preserve the normal/long distinction.
 const melee=weapon&&activity.attack.type.value==='melee';
 let value=units==='touch'?5:Number(melee?r?.reach:long?r?.long:r?.value);
 if(!value||!['touch','ft','mi','m','km'].includes(units))return null;
 return convertRange(value,units==='touch'?'ft':units);
}
export function validateRange(activity,targets){
 if(absent(activity.actor)||targets.some(t=>absent(t.actor,t.parent.id)))throw new Error('Изгнанное существо отсутствует на этой сцене. Ресурсы не потрачены.');
 if(activity.target.template.type)return;
 if(activity.range.units==='self'&&targets.some(t=>t.actor?.uuid!==activity.actor.uuid))throw new Error('Эту способность можно использовать только на себя.');
 const source=activityOrigin(activity),limit=rangeDistance(activity,true)??rangeDistance(activity);
 if(source&&limit&&targets.some(t=>distanceAt(source,t)>limit+.05))throw new Error(`Цель вне дальности способности (${limit} ${canvas.scene.grid.units}). Ресурсы не потрачены.`);
}
export function areaOrigins(data,source){
 return data.flatMap(region=>region.shapes.filter(s=>!s.hole).map(shape=>{
  const s=shape.base??shape,tokenShape=s.type==='token',size=canvas.scene.grid.size;
  return {x:s.x+(tokenShape?s.width*size/2:0),y:s.y+(tokenShape?s.height*size/2:0),width:0,height:0,depth:0,elevation:region.flags?.['native-flow']?.areaElevation??source.elevation??0};
 }));
}
export function validateAreaRange(activity,data){
 const source=activity.getUsageToken()??canvas.scene.tokens.find(t=>t.actor?.uuid===activity.actor.uuid);
 if(!source)throw new Error('Для размещения области нужен токен источника.');
 const points=areaOrigins(data,source),limit=rangeDistance(activity);
 if(!points.length||points.some(p=>![p.x,p.y,p.elevation].every(Number.isFinite)))throw new Error('Некорректная точка размещения области.');
 if(activity.range.units==='self'){
  const size=canvas.scene.grid.size;
  if(points.some(p=>p.x<source.x-.1||p.x>source.x+source.width*size+.1||p.y<source.y-.1||p.y>source.y+source.height*size+.1||Math.abs(p.elevation-source.elevation)>.1))throw new Error('Область с дальностью «на себя» должна исходить от вашего токена.');
 }else if(limit&&points.some(p=>distanceAt(source,p)>limit+.05))throw new Error(`Центр или начало области вне дальности (${limit} ${canvas.scene.grid.units}). Ресурсы не потрачены.`);
}
// Several compendiums describe the choice in prose but store only the template.
// Laaru uses a translated slug followed by "--" and the original identifier.
const chosenAreas=new Set(['mass-cure-wounds','slow','destructive-wave','word-of-radiance','wither-and-bloom','holy-aura','pass-without-trace']);
const excludesUndead2014=new Set(['cure-wounds','healing-word','mass-cure-wounds','mass-healing-word','prayer-of-healing','heal','mass-heal','power-word-heal','healing-spirit','spare-the-dying','lay-on-hands','preserve-life']);
const corpseSpells=new Set(['revivify','raise-dead','resurrection','true-resurrection','reincarnate','reanimate','animate-dead','create-undead','gentle-repose','speak-with-dead','danse-macabre','soul-cage']);
const automaticAreas=new Set(['spellfire-storm','cacophonic-shield','spirit-guardians','sleep']);
const livingOnlyTypes=new Set(['attack','save','damage','heal']);
export function targetPolicy(a){
 const item=a.item, id=identifier(item).split('--').at(-1), legacy=edition(item)==='2014';
 const p=activityProfile(a),affects=a.target?.affects??{},template=!!a.target?.template?.type;
 const spell=item.type==='spell'||!!item.getFlag(ID,'storedSpell');
 const healOne=spell&&a.type==='heal'&&['healing-spirit','aura-of-vitality'].includes(id);
 const selectedArea=template&&!p.area&&!p.sleep&&!automaticAreas.has(id)&&(
  healOne||(spell&&(chosenAreas.has(id)||id==='weird'&&!legacy))||
  (affects.choice===true&&['creature','enemy','ally'].includes(affects.type))
 );
 let limit=0;
 if(healOne)limit=1;
 else if(spell&&['mass-cure-wounds','mass-healing-word','slow'].includes(id))limit=6;
 else if(spell&&id==='prayer-of-healing')limit=legacy?6:5;
 else if(selectedArea&&Number.isInteger(Number(affects.count))&&Number(affects.count)>0)limit=Number(affects.count);
 const corpse=corpseSpells.has(id)||!!p.revive||!!p.resurrect;
 const living=!corpse&&(selectedArea||livingOnlyTypes.has(a.type)||affects.type==='creature'||!!p.projectiles||!!p.sleep);
 return {selectedArea,limit,living,corpse,only:p.targetType,
  excludes:legacy&&excludesUndead2014.has(id)?['undead','construct']:p.excludedTypes,
  creature:selectedArea||(spell&&a.type==='heal'&&!corpse)};
}
// Zero HP can mean unconscious or stable. Both are valid healing targets.
export const deadActor=actor=>!!actor?.statuses?.has('dead');
export function invalidTarget(policy,actor){
 if(!actor)return 'Существо недоступно.';
 if(policy.living&&deadActor(actor))return 'Существо мертво.';
 if(policy.creature&&(nonCreatureSpellObject(actor)||cannonActor(actor)))return 'Нужно выбрать существо.';
 const type=actor.system.details?.type?.value;
 if((policy.only&&type!==policy.only)||policy.excludes?.includes(type))return 'Способность не действует на этот тип существа.';
 return null;
}
export function areaContains(activity,data,regions,token){
 if(nonCreatureSpellObject(token.actor)||cannonActor(token.actor)&&activity.target.affects.type==='creature')return false;
 if(absent(token.actor,token.parent.id))return false;
 if(!regions.some(r=>token.testInsideRegion(r)))return false;
 if(!['sphere','radius'].includes(activity.target.template.type))return true;
 const source=activity.getUsageToken()??canvas.scene.tokens.find(t=>t.actor?.uuid===activity.actor.uuid),size=canvas.scene.grid.size;
 return data.some(region=>region.shapes.some(shape=>shape.type==='circle'&&distanceAt(token,{x:shape.x,y:shape.y,width:0,height:0,depth:0,elevation:region.flags?.['native-flow']?.areaElevation??source.elevation})<=shape.radius/size*canvas.scene.grid.distance+.05));
}
export function visible(source,target){
 if(absent(source?.actor,source?.parent?.id)||absent(target?.actor,target?.parent?.id))return false;
 if(!source||!target)return true;
 if(hiddenFrom(target.actor,source))return false;
 const distance=distanceAt(source,target),s=source.actor.system.attributes.senses;
 const blind=convertRange(Number(s.blindsight??s.ranges?.blindsight)||0,s.units??'ft'),trueSight=convertRange(Number(s.truesight??s.ranges?.truesight)||0,s.units??'ft');
 const blindCovers=blind>0&&blind>=distance,invisibleRange=convertRange(effectSightRange(source.actor)),invisibleCovers=invisibleRange>0&&invisibleRange>=distance,trueCovers=trueSight>0&&trueSight>=distance;
 if(source.actor.statuses.has('blinded')&&!blindCovers)return false;
 if(target.actor.statuses.has('invisible')&&!effectRule(target.actor,'outlined')&&!effectRule(target.actor,'revealInvisible')&&!invisibleCovers&&!blindCovers&&!trueCovers)return false;
 if(fogObscures(source,target)&&!blindCovers)return false;
 const size=canvas.scene.grid.size;
 return !CONFIG.Canvas.polygonBackends.sight.testCollision({x:source.x+source.width*size/2,y:source.y+source.height*size/2,elevation:(source.elevation??0)+(source.depth??1)*canvas.scene.grid.distance/2},{x:target.x+target.width*size/2,y:target.y+target.height*size/2,elevation:(target.elevation??0)+(target.depth??1)*canvas.scene.grid.distance/2},{type:'sight',mode:'any'});
}
// A sourced frightened condition restricts rolls only while its source is
// visible. Anonymous native/manual conditions retain their declared disadvantage;
// they never invent a movement direction or a source actor.
function frightenedEffects(actor){return actor.statuses.has('frightened')&&!actor.system.traits.ci.value.has('frightened')?actor.effects.filter(e=>e.active&&e.statuses.has('frightened')):[];}
export function frightenedSources(actor){
 const effects=frightenedEffects(actor),uuids=new Set(effects.map(e=>e.getFlag(ID,'sourceActor')).filter(Boolean));
 return canvas.scene?.tokens.filter(t=>uuids.has(t.actor?.uuid)&&!absent(t.actor,canvas.scene.id))??[];
}
export function frightenedDisadvantage(actor){
 if(!actor.statuses.has('frightened')||actor.system.traits.ci.value.has('frightened'))return false;
 const effects=frightenedEffects(actor);if(!effects.length||effects.some(e=>!e.getFlag(ID,'sourceActor')))return true;
 const self=canvas.scene?.tokens.find(t=>t.actor?.uuid===actor.uuid);return !!self&&frightenedSources(actor).some(source=>visible(self,source));
}
export function frightenedMovementAllowed(token,path){
 const sources=frightenedSources(token.actor);if(!sources.length)return true;
 let from={x:token.x,y:token.y,elevation:token.elevation??0,width:token.width,height:token.height,depth:token.depth??1};
 for(const point of path){
  const to={...from,...point},forced=point.teleport||CONFIG.Token.movement.actions[point.action]?.teleport||['displace','fall','catForce','nativeFlowForced'].includes(point.action);
  if(!forced){
   const steps=Math.max(1,Math.ceil(Math.max(Math.hypot(to.x-from.x,to.y-from.y)/(canvas.scene.grid.size/4),Math.abs(to.elevation-from.elevation)/(canvas.scene.grid.distance/4))));let previous=from;
   for(let n=1;n<=steps;n++){const next={...to,x:from.x+(to.x-from.x)*n/steps,y:from.y+(to.y-from.y)*n/steps,elevation:from.elevation+(to.elevation-from.elevation)*n/steps};if(sources.some(source=>distanceAt(next,source)<distanceAt(previous,source)-.01))return false;previous=next;}
  }
  from=to;
 }
 return true;
}
export function dodging(actor,attacker,target){const controller=companionOwner(actor),beast=controller&&!incapacitated(controller)&&!economy(actor).action;return (activeAction(actor,'dodge')||beast)&&!incapacitated(actor)&&speed(actor)>0&&visible(target,attacker);}
export function featureAttackOptions(a){
 const actor=a.actor,effects=actor.effects.filter(e=>e.active).map(e=>e.getFlag(ID,'recipe')??{}),type=a.getActionType?.();
 const reckless=effects.some(r=>r.reckless)&&(a.ability==='str'||a.attack?.ability==='str')&&(edition(actor.classes?.barbarian??a.item)==='2024'||type==='mwak');
 const sorcererSpell=isSorcererSpell(a.item);
 return {advantage:!!(reckless||sorcererSpell&&effects.some(r=>r.innateSorcery)||rollRule(actor,'advantage.all','advantage.attack.all',`advantage.attack.${type}`)),disadvantage:frightenedDisadvantage(actor)||rollRule(actor,'disadvantage.all','disadvantage.attack.all',`disadvantage.attack.${type}`),minimum:Math.max(0,...effects.map(r=>Number(r.minimumD20)||0))};
}
export function attackOptions(activity,target,mode){
 const actor=activity.actor,source=activityOrigin(activity),near=source&&distanceAt(source,target)<=convertRange(5);
 const options={...featureAttackOptions(activity)},armorer=armorerAttackOptions(activity,target);if(armorer.advantage)options.advantage=true;if(armorer.disadvantage)options.disadvantage=true;if(!options.advantage)delete options.advantage;
 if(mode===1)options.advantage=true;if(mode===-1)options.disadvantage=true;
 if(target.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.distracted&&e.getFlag(ID,'sourceActor')!==actor.uuid))options.advantage=true;
 if(target.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.vow&&e.getFlag(ID,'sourceActor')===actor.uuid))options.advantage=true;
 if(source&&canvas.scene.tokens.some(t=>t.actor&&t.actor.uuid!==actor.uuid&&t.disposition*source.disposition>0&&t.disposition*target.disposition<0&&!incapacitated(t.actor)&&effectRule(t.actor,'animal')&&t.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.animal==='wolf')&&distanceAt(t,target)<=convertRange(5)))options.advantage=true;
 if(actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.goaded&&e.getFlag(ID,'sourceActor')!==target.actor.uuid))options.disadvantage=true;
 if(target.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.reckless))options.advantage=true;
 if(effectRule(actor,'nextAttackAdvantage'))options.advantage=true;
 if(actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.versatileTarget===target.uuid))options.advantage=true;
 if(actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.feint?.target===target.uuid))options.advantage=true;
 if(actor.items.some(i=>profile(i).assassination)){const c=combatFor(actor),index=c?.turns.findIndex(t=>t.actor?.uuid===target.actor.uuid);if(c?.started&&c.round===1&&index>c.turn)options.advantage=true;}
 if(source&&rangeDistance(activity,true)&&distanceAt(source,target)>(rangeDistance(activity)??Infinity))options.disadvantage=true;
 if(any(actor,['blinded','poisoned','prone','restrained'])||frightenedDisadvantage(actor))options.disadvantage=true;
 if(any(target.actor,['blinded','paralyzed','petrified','restrained','stunned','unconscious']))options.advantage=true;
 if(target.actor.statuses.has('prone'))options[near?'advantage':'disadvantage']=true;
 if(source&&!visible(source,target))options.disadvantage=true;
 if(source&&!visible(target,source))options.advantage=true;
 if(dodging(target.actor,source,target))options.disadvantage=true;
 const type=activity.getActionType?.();
 if(rollRule(target.actor,'grants.advantage.attack.all',`grants.advantage.attack.${type}`)||effectRule(target.actor,'outlined')&&visible(source,target))options.advantage=true;
 if(rollRule(target.actor,'grants.disadvantage.attack.all',`grants.disadvantage.attack.${type}`)||displacement(target.actor)||effectRule(target.actor,'blur')&&!specialSight(source,target))options.disadvantage=true;
 if(activity.getActionType?.().startsWith('r')&&source&&canvas.scene.tokens.some(t=>t.actor&&t.disposition*source.disposition===-1&&!incapacitated(t.actor)&&distanceAt(source,t)<=convertRange(5)&&visible(t,source)))options.disadvantage=true;
 if(target.actor.items.some(i=>profile(i).elusive)&&!incapacitated(target.actor)){options.advantage=false;options.nativeFlowNoAdvantage=true;}
 if(rollRule(target.actor,'grants.noAdvantage.attack.all',`grants.noAdvantage.attack.${type}`)){options.advantage=false;options.nativeFlowNoAdvantage=true;}
 return options;
}
export function attackArmorClass(activity,target){
 const ac=target.actor.system.attributes.ac,bonus=hunterArmorBonus(activity,target);
 if(!['msak','rsak'].includes(activity.getActionType?.())||!activity.actor.getFlag(ID,'ignoreHalfCoverSpells')||Number(ac.cover)!==2||Number.isFinite(ac.override))return ac.value+bonus;
 return Math.max(Number(ac.min)||0,ac.base+ac.shield+ac.bonus)+bonus;
}
export const automaticFailure=(actor,ability)=>['str','dex'].includes(ability)&&any(actor,['paralyzed','petrified','stunned','unconscious']);
export const criticalImmunity=actor=>rollRule(actor,'grants.noCritical.all')||!!actor.system.attributes.ac.equippedArmor?.system.properties?.has('ada');
export function criticalHit(activity,target){const source=activityOrigin(activity);return source&&distanceAt(source,target)<=convertRange(5)&&any(target.actor,['paralyzed','unconscious']);}

import {hiddenFrom} from './rogue.mjs';
