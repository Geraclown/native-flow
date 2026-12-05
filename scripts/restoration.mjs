import {ID} from './rules.mjs';
import {capture,fingerprint,turn,clone,deleteEffects} from './state.mjs';
import {rpc,gm} from './transport.mjs';

const sources={SbBquXD3ciRsDLsk:'lesser',lFqzcFBz3F0u96i1:'greater',Ppe5e5OG42FL2kEH:'heal',phbsplLesserRest:'lesser',phbsplGreaterRes:'greater',phbsplHeal000000:'heal'};
const sourceId=item=>(item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??item.flags?.[ID]?.laaruSource)?.split('.').at(-1)??item.id??item._id;
export const restorationKind=item=>item?.type==='spell'?sources[sourceId(item)]??null:null;
const legacy=item=>item.system.source.rules==='2014';
const applied=actor=>[...actor.effects,...actor.items.contents.flatMap(i=>i.effects.contents)].filter(e=>e.active&&!e.disabled);
const isDisease=e=>!!e.getFlag(ID,'recipe')?.disease||e.statuses?.has('diseased');
const isCurse=e=>!!e.getFlag(ID,'recipe')?.curse||e.statuses?.has('cursed');
const rawChanges=e=>e.system.changes??[];
const negative=c=>['add','downgrade'].includes(c.type)&&Number.isFinite(Number(c.value))&&Number(c.value)<0;
const reduction=(e,path)=>rawChanges(e).some(c=>c.key===path&&negative(c));
const hpReduction=e=>reduction(e,'system.attributes.hp.max')||reduction(e,'system.attributes.hp.tempmax');
const label=id=>game.i18n.localize(CONFIG.statusEffects.find(s=>s.id===id)?.name??id);
function guard(tx,before,clock){if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const error=Error('Цель изменилась во время выбора восстанавливаемого эффекта.');error.nativeFlowConflict=true;throw error;}}
async function select(tx,key,actor,title,choices,choose){const before=fingerprint(capture(tx.scope)),clock=turn(),value=await choose(tx,key,actor,title,choices);guard(tx,before,clock);return value;}

/** A cured condition is removed without deleting unrelated conditions, bonuses,
 * damage or duration carried by the same native ActiveEffect. */
export async function clearRestoredCondition(actor,status){
 for(const effect of applied(actor).filter(e=>e.statuses.has(status))){
  const recipe=clone(effect.getFlag(ID,'recipe')??{}),changes={statuses:[...effect.statuses].filter(s=>s!==status)};
  if(recipe.status===status){delete recipe.status;changes[`flags.${ID}.recipe`]=foundry.utils.diffObject(effect.getFlag(ID,'recipe')??{},recipe,{deletionKeys:true,bidirectional:true});}
  await effect.update(changes);
 }
}
async function removeEffect(effect,{curse=false}={}){
 if(curse&&effect.parent?.documentName==='Item'){
  const item=effect.parent;
  if(!['required','optional'].includes(item.system.attunement))throw Error('Проклятие находится на самом предмете без связи настройки. Мастер должен выбрать эффект проклятия на персонаже; свойства предмета не удалены.');
  await item.update({'system.attuned':false});return;
 }
 if(curse&&effect.parent?.documentName==='Actor'){
  const origin=fromUuidSync(effect.system.origin?.activity??effect.origin??effect.getFlag(ID,'source')??'',{strict:false}),item=origin?.item??origin;
  if(item?.documentName==='Item'&&item.actor?.uuid===effect.parent.uuid&&item.system.attuned)await item.update({'system.attuned':false});
 }
 if(effect.parent?.documentName==='Actor')await deleteEffects(effect.parent,[effect.id]);else await effect.delete();
}
export function restorationChoices(actor,kind,{edition='2014'}={}){
 const all=applied(actor),rows=[];
 if(kind==='lesser'){
  for(const status of ['blinded','deafened','paralyzed','poisoned'])if(all.some(e=>e.statuses.has(status)))rows.push({id:'status:'+status,name:label(status),status});
  if(edition==='2014')for(const effect of all.filter(isDisease))rows.push({id:'disease:'+effect.uuid,name:effect.name,img:effect.img,effects:[effect.uuid]});
 }else if(kind==='greater'){
  if(Number(actor.system.attributes.exhaustion)>0)rows.push({id:'exhaustion',name:'Снять один уровень истощения'});
  for(const status of ['charmed','petrified']){
   const effects=all.filter(e=>e.statuses.has(status));
   if(edition==='2014')for(const effect of effects)rows.push({id:'effect:'+effect.uuid,name:effect.name,img:effect.img,effects:[effect.uuid]});
   else if(effects.length)rows.push({id:'status:'+status,name:label(status),status});
  }
  for(const effect of all.filter(isCurse))rows.push({id:'curse:'+effect.uuid,name:effect.name,img:effect.img,effects:[effect.uuid],curse:true});
  for(const ability of ['str','dex','con','int','wis','cha']){
   const effects=all.filter(e=>reduction(e,`system.abilities.${ability}.value`));
   if(effects.length)rows.push({id:'ability:'+ability,name:'Восстановить '+game.i18n.localize(CONFIG.DND5E.abilities[ability].label),ability,effects:effects.map(e=>e.uuid)});
  }
  const reduced=all.filter(hpReduction);
  if(edition==='2014')for(const effect of reduced)rows.push({id:'hp:'+effect.uuid,name:'Максимум хитов · '+effect.name,img:effect.img,effects:[effect.uuid]});
  else if(reduced.length)rows.push({id:'hp',name:'Восстановить максимум хитов',effects:reduced.map(e=>e.uuid)});
 }
 return rows;
}
/** Disease/curse type and former ability scores are not native fields. For an
 * untyped effect ask the GM to identify the actual effect; never infer its
 * nature from a translated name, nor invent a former score. */
async function adjudicatedEffect(tx,key,a,target,kind){
 const effects=applied(target).filter(e=>!e.statuses.has('concentrating'));
 if(!effects.length)return null;
 const before=fingerprint(capture(tx.scope)),clock=turn();let answer;
 if(Object.hasOwn(tx.choices,key))answer=tx.choices[key];
 else {answer=await rpc(gm(),'choose',{actor:target.uuid,title:`Мастер · ${kind==='lesser'?'болезнь':'проклятие или снижение характеристики / максимума хитов'}: выберите соответствующий эффект`,choices:effects.map(e=>({id:e.uuid,name:e.name,img:e.img,detail:e.parent.name}))});tx.choices[key]=answer??null;}
 guard(tx,before,clock);if(answer==null||answer===false||answer==='skip')return null;
 const effect=effects.find(e=>e.uuid===answer);if(!effect)throw Error('Выбранный эффект больше недоступен.');return effect;
}
export function validateRestoration(a,targets){
 if(restorationKind(a.item)==='heal'&&legacy(a.item)&&targets.some(t=>['construct','undead'].includes(t.actor?.system.details.type?.value)))throw Error('Излечение 2014 не действует на конструкции и нежить.');
}
export async function resolveRestoration(tx,key,a,target,{choose}){
 const kind=restorationKind(a.item);if(!kind)return;
 if(kind==='heal'){
  for(const status of ['blinded','deafened',...(!legacy(a.item)?['poisoned']:[])])await clearRestoredCondition(target.actor,status);
  if(legacy(a.item))for(const effect of applied(target.actor).filter(isDisease))await removeEffect(effect);
  return;
 }
 const choices=restorationChoices(target.actor,kind,{edition:a.item.system.source.rules});
 if((kind==='greater'||legacy(a.item))&&applied(target.actor).some(e=>!e.statuses.has('concentrating')))choices.push({id:'gm',name:'Эффект без технической отметки · выбор мастера',detail:kind==='lesser'?'Указать болезнь':'Указать проклятие или снижение характеристики / максимума хитов'});
 if(!choices.length){tx.results.push({name:target.name,outcome:'Подходящих состояний или эффектов не найдено'});return;}
 const id=await select(tx,`restoration:${key}:${target.id}`,a.actor,a.item.name,choices,choose);
 if(!id)throw Error('Восстановление отменено. Ресурсы возвращены.');
 if(id==='gm'){const effect=await adjudicatedEffect(tx,`restoration-gm:${key}:${target.id}`,a,target.actor,kind);if(!effect)throw Error('Мастер не выбрал эффект. Восстановление отменено.');await removeEffect(effect,{curse:kind==='greater'});return;}
 const selected=choices.find(c=>c.id===id);if(!selected)throw Error('Недопустимый вариант восстановления.');
 if(selected.status)await clearRestoredCondition(target.actor,selected.status);
 else if(id==='exhaustion')await target.actor.update({'system.attributes.exhaustion':Math.max(0,Number(target.actor.system.attributes.exhaustion)-1)});
 else for(const uuid of selected.effects??[]){
  const effect=fromUuidSync(uuid,{strict:false});if(!effect)continue;
  if(selected.ability){const path=`system.abilities.${selected.ability}.value`;await effect.update({'system.changes':rawChanges(effect).filter(c=>!(c.key===path&&negative(c)))});}
  else await removeEffect(effect,{curse:selected.curse});
 }
 tx.results.push({name:target.name,outcome:selected.name});
}
