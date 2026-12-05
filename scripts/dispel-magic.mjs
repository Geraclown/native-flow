import {ID} from './rules.mjs';
import {clone,canSpend,capture,fingerprint,turn,deleteEffects} from './state.mjs';
import {profile} from './library.mjs';
import {activeAreas,areaRegions} from './areas.mjs';
import {rangeDistance,visible} from './conditions.mjs';
import {distanceAt} from './opportunity.mjs';
import {improvedAbjuration,spellBreaker,counteredSpellLevel,refundSpellSlots} from './counterspell.mjs';
import {pickManeuverDestination} from './targeting.mjs';
import {rpc,owner} from './transport.mjs';
import {syncManagedSummons} from './summons.mjs';

const tokenOf=actor=>canvas.scene.tokens.find(t=>t.actor?.uuid===actor?.uuid);
const sourceDocument=effect=>fromUuidSync(effect.getFlag(ID,'source')??effect.system?.origin?.activity??effect.origin??'',{strict:false});
const effectActor=effect=>effect.parent?.documentName==='Actor'?effect.parent:effect.parent?.actor;
/** A spell marker is immutable cast data, not a guess based on an effect name.
 * Older effects fall back only to a resolvable native spell/activity source. */
function origin(effect){
 const saved=effect.getFlag(ID,'spellOrigin');if(saved)return saved;
 const document=sourceDocument(effect),activity=document?.item?document:null,item=activity?.item??document;
 if(item?.type!=='spell')return null;
 const duration=activity?.duration??item.system.duration;
 return {source:item.uuid,name:item.name,level:Number(effect.getFlag(ID,'level')??Number(item.system.level)+Number(effect.getFlag('dnd5e','scaling')??0)),duration:clone(duration.toObject?.()??duration)};
}
function ongoing(effect){
 if(!effect||effect.disabled&&!effect.getFlag(ID,'stackSuppressed')||effect.duration.expired||effect.statuses.has('concentrating'))return null;
 const spell=origin(effect);if(!spell||!Number.isFinite(spell.level)||!spell.duration||['inst','instantaneous'].includes(spell.duration.units))return null;
 return spell;
}
function castKey(effect){return `${origin(effect)?.source}:${effect.getFlag(ID,'transaction')??effect.getFlag(ID,'concentration')??effect.system?.origin?.message??effect.getFlag(ID,'started')??effect.start?.time??effect.id}`;}
function groupEffects(effects){
 const groups=new Map();for(const effect of effects){const spell=ongoing(effect);if(!spell)continue;const key=castKey(effect),existing=groups.get(key);if(existing)existing.effects.push(effect);else groups.set(key,{key,spell,effects:[effect]});}return [...groups.values()];
}
function creatureEffects(token){
 const actor=token.actor,effects=actor.effects.filter(e=>!e.getFlag(ID,'recipe')?.area&&!e.getFlag(ID,'recipe')?.summon),groups=groupEffects(effects);
 const link=token.getFlag(ID,'managedSummon'),effect=link&&fromUuidSync(link.effect,{strict:false}),spell=effect&&ongoing(effect);
 if(spell){const record=effect.getFlag(ID,'recipe')?.summon?.tokens.find(r=>r.token._id===token.id&&!r.deleted);if(record)groups.push({key:castKey(effect)+':'+token.id,spell,effects:[effect],summon:token.id});}
 return groups;
}
const pointOf=token=>({x:token._source.x+token.width*canvas.scene.grid.size/2,y:token._source.y+token.height*canvas.scene.grid.size/2,elevation:token._source.elevation+(token.depth??1)*canvas.scene.grid.distance/2});
function validatePoint(a,point){
 const source=tokenOf(a.actor);if(!source||!point||!['x','y','elevation'].every(k=>Number.isFinite(point[k])))throw Error('Выберите доступную цель рассеивания на текущей сцене.');
 const limit=rangeDistance(a),target={...point,width:0,height:0,depth:0};if(limit&&distanceAt(source,target)>limit+.05)throw Error('Цель рассеивания за пределами дальности. Ресурсы не потрачены.');
 if(CONFIG.Canvas.polygonBackends.move.testCollision(pointOf(source),point,{type:'move',mode:'any'}))throw Error('Цель рассеивания закрыта сплошной преградой. Ресурсы не потрачены.');
}
function selectedEffect(a,selection){
 const effect=fromUuidSync(selection?.effect??'',{strict:false});if(effect?.documentName!=='ActiveEffect'||!ongoing(effect))throw Error('Выбранное действующее заклинание уже недоступно.');
 const area=activeAreas().find(v=>v.effect.uuid===effect.uuid);let point;
 if(area){point=selection.point;if(!point||!areaRegions(area).some(region=>region.testPoint(point)))throw Error('Выберите точку внутри рассеиваемой области. Ресурсы не потрачены.');}
 else {if(effect.getFlag(ID,'recipe')?.summon)throw Error('Выберите отдельное призванное существо или объект на сцене.');const token=tokenOf(effectActor(effect));if(!token)throw Error('Цель рассеивания находится на другой сцене.');point=pointOf(token);}
 validatePoint(a,point);return effect;
}
export function dispelGroups(a,targets,selection){
 if(selection){const effect=selectedEffect(a,selection);return groupEffects(effect.parent.effects.filter(e=>castKey(e)===castKey(effect)));}
 if(targets.length!==1)throw Error('Рассеивание магии выбирает одно существо или объект.');validatePoint(a,pointOf(targets[0]));return creatureEffects(targets[0]);
}
/** The source's concentration can change, even if it is on another scene.
 * Keep it in the existing journal before any selected effect is removed. */
export function dispelScope(groups){
 const set=new Set();for(const group of groups)for(const effect of group.effects){const actor=effectActor(effect);if(actor)set.add(actor.uuid);const concentration=fromUuidSync(effect.getFlag(ID,'concentration')??effect.getFlag('dnd5e','dependentOn')??'',{strict:false});if(concentration?.parent?.documentName==='Actor')set.add(concentration.parent.uuid);}return [...set];
}
export async function draftDispel(a,options){
 if(!profile(a.item).dispelMagic||options.ready)return null;
 let cost=options.activationOverride,selection=options.dispelTarget;
 const choose=async(key,title,choices)=>{
  if(game.user.isGM&&Object.hasOwn(options.decisions??{},key))return options.decisions[key];
  if(game.user.isGM&&options.decisions?.['*']==='skip')return null;
  return rpc(owner(a.actor),'choose',{actor:a.actor.uuid,title,choices});
 };
 const before=fingerprint(capture([a.actor.uuid])),clock=turn();
 if(!cost&&!a.item.getFlag(ID,'readyRelease')&&spellBreaker(a.actor)){
  const choices=[...(canSpend(a.actor,'bonus')?[{id:'bonus',name:'Бонусное действие · Разрушитель заклинаний'}]:[]),...(canSpend(a.actor,'action')?[{id:'action',name:'Действие'}]:[])];
  cost=choices.length===1?choices[0].id:game.user.isGM&&options.decisions?.['*']==='skip'&&!Object.hasOwn(options.decisions,'dispel:action')?'action':await choose('dispel:action','Рассеивание магии · действие',choices);if(cost==null||cost==='skip')return {cancelled:true};if(!['action','bonus'].includes(cost))throw Error('Недопустимый расход действия.');
 }
 if(!selection&&!options.targetUuids&&!options.targetTokens){
  const candidates=[];for(const token of canvas.scene.tokens){if(!token.actor||!game.user.isGM&&!token.object?.visible)continue;for(const parent of [token.actor,...token.actor.items])for(const effect of parent.effects??[]){if(!ongoing(effect)||effect.getFlag(ID,'recipe')?.summon)continue;const area=activeAreas().find(x=>x.effect.uuid===effect.uuid);if(!area&&!visible(tokenOf(a.actor),token))continue;candidates.push({id:effect.uuid,name:effect.name,img:effect.img,detail:parent.documentName==='Item'?parent.name:area?'Область заклинания':token.name});}}
  const id=await choose('dispel:target','Что рассеять?',[{id:'creature',name:'Выбрать существо или призванный объект на сцене'},...candidates]);
  if(!id||id==='skip')return {cancelled:true};if(id!=='creature'){if(!candidates.some(c=>c.id===id))throw Error('Недопустимая цель рассеивания.');selection={effect:id};if(activeAreas().some(x=>x.effect.uuid===id)){const token=tokenOf(a.actor);selection.point=await pickManeuverDestination({token:token.uuid,maximum:rangeDistance(a),pointOnly:true,vertical:true,label:'Выберите точку внутри рассеиваемой области'});if(!selection.point)return {cancelled:true};}}
 }
 if(clock!==turn()||before!==fingerprint(capture([a.actor.uuid])))throw Error('Заклинатель или ход изменился во время выбора рассеивания.');
 return {cost,selection};
}
async function removeGroup(group){
 const concentrations=new Map();for(const effect of group.effects){const c=fromUuidSync(effect.getFlag(ID,'concentration')??effect.getFlag('dnd5e','dependentOn')??'',{strict:false});if(c?.statuses?.has('concentrating'))concentrations.set(c.uuid,c);}
 if(group.summon){
  const effect=group.effects[0],rule=clone(effect.getFlag(ID,'recipe').summon),record=rule.tokens.find(r=>r.token._id===group.summon);record.deleted=true;
  if(rule.tokens.some(r=>!r.deleted))await effect.setFlag(ID,'recipe.summon',rule);else await deleteEffects(effect.parent,[effect.id]);await syncManagedSummons();
 }else for(const parent of new Set(group.effects.map(e=>e.parent)))await deleteEffects(parent,group.effects.filter(e=>e.parent===parent).map(e=>e.id));
 for(const concentration of concentrations.values()){
  const owners=[...new Map([...game.actors,...game.scenes.contents.flatMap(scene=>scene.tokens.map(t=>t.actor))].filter(Boolean).map(a=>[a.uuid,a])).values()];
  const native=concentration.getDependents().some(d=>d.documentName==='ActiveEffect'&&!d.duration.expired),managed=owners.some(actor=>actor.effects.some(e=>e.getFlag(ID,'concentration')===concentration.uuid&&!e.duration.expired));
  if(fromUuidSync(concentration.uuid,{strict:false})&&!native&&!managed)await deleteEffects(concentration.parent,[concentration.id]);
 }
}
export async function resolveDispel(tx,a,targets,{roll,optionalBonus}){
 if(!profile(a.item).dispelMagic)return false;
 const groups=dispelGroups(a,targets,tx.dispelTarget),level=counteredSpellLevel(a),ability=a.spellcastingAbility;if(!CONFIG.DND5E.abilities[ability])throw Error('Не определена заклинательная характеристика рассеивания.');
 let ended=0;for(const group of groups){
  let success=group.spell.level<=Math.max(3,level),result;
  if(!success){const key='dispel:'+group.key,parts=improvedAbjuration(a.actor)||spellBreaker(a.actor)?[String(a.actor.system.attributes.prof)]:[],rs=await roll(tx,'check:'+key,{actor:a.actor.uuid,kind:'check',config:{ability,target:10+group.spell.level,rolls:[{parts}]},label:group.spell.name+' · рассеивание'});result=await optionalBonus(tx,key,a.actor,rs[0],'check');success=result.total>=10+group.spell.level;}
  if(success){await removeGroup(group);ended++;}tx.results.push({name:group.spell.name,outcome:success?'Заклинание рассеяно':'Рассеивание не удалось',...(result?{check:result.total}:{})});
 }
 if(!groups.length)tx.results.push({name:targets[0]?.name??a.item.name,outcome:'На цели нет действующих заклинаний для рассеивания'});
 if(!ended&&spellBreaker(a.actor))await refundSpellSlots(tx,'main',a,tx.readied?.slotReceipt??tx.slotReceipt,{castTransaction:tx.readied?.castTransaction});return true;
}
