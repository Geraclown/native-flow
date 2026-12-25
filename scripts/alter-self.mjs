import {ID} from './rules.mjs';
import {guardSnapshot,clone,capture,fingerprint,turn} from './state.mjs';
import {durationSeconds} from './effects.mjs';
import {identifier} from './library.mjs';

const sourceId=item=>(item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??item.flags?.[ID]?.laaruSource)?.split('.').at(-1)??item.id??item._id;
export const isAlterSelf=item=>item?.type==='spell'&&['AQW1B1EaeUeRALF4','phbsplAlterSelf0'].includes(sourceId(item));
const state=actor=>actor.effects.find(e=>e.active&&e.getFlag(ID,'recipe')?.alterSelf);
const options=[{id:'aquatic',name:'Адаптация к воде',detail:'Дыхание под водой и скорость плавания'},{id:'slashing',name:'Когти · рубящий урон'},{id:'piercing',name:'Клыки / рога · колющий урон'},{id:'bludgeoning',name:'Копыта / естественное оружие · дробящий урон'},{id:'appearance',name:'Изменение внешности',detail:'Внешность и голос; размер и игровые характеристики прежние'}];
async function pick(tx,key,actor,choose){
 const before=guardSnapshot(tx),clock=turn(),value=await choose(tx,key,actor,'Иной облик · форма',options);
 if(before!==fingerprint(capture(tx.scope))||clock!==turn()){const error=Error('Персонаж изменился во время выбора формы.');error.nativeFlowConflict=true;throw error;}
 if(!value)throw Error('Форма не выбрана. Действие отменено.');return value;
}
// Movement speeds are native FormulaFields. Apply before prepareMovement:
// it resolves walking bonuses, then applies conditions/multipliers once to both.
function nativeChanges(actor,option){return option==='aquatic'?[{key:'system.attributes.movement.speeds.swim',value:'@attributes.movement.speeds.walk',type:'upgrade',phase:'initial'}]:[];}
export async function applyAlterSelf(tx,a,target,{choose,applyEffects,seconds=durationSeconds(a.duration)??3600,concentration,edition=a.item.system.source.rules}={}){
 const option=await pick(tx,'alter-self:'+target.id,target.actor,choose),ability=a.spellcasting?.ability??a.ability??a.actor.system.attributes.spellcasting;
 const [uuid]=await applyEffects(a,tx,[target.actor],{extra:{alterSelf:{option,edition,ability},underwaterBreathing:option==='aquatic',seconds,replaceNative:true},concentration});
 const effect=fromUuidSync(uuid);if(!effect)throw Error('Не удалось создать эффект иной формы.');
 await effect.update({'system.changes':nativeChanges(target.actor,option)});
 const old=target.actor.items.find(i=>i.getFlag(ID,'grantedByEffect')===effect.uuid&&i.getFlag(ID,'alterSelfControl'));
 if(!old){const created=await target.actor.createEmbeddedDocuments('Item',[{name:'Иной облик · изменить форму',img:a.item.img,type:'feat',system:{identifier:'alter-self-change',source:{rules:edition},activities:{nfAlterSelfForm1:{_id:'nfAlterSelfForm1',name:'Изменить форму',type:'utility',activation:{type:'action'},consumption:{targets:[],spellSlot:false},range:{units:'self'},target:{affects:{type:'self'},prompt:false}}}},flags:{[ID]:{grantedByEffect:effect.uuid,alterSelfControl:true,mechanics:{native:true,magicAction:edition==='2024'}}}}]);if(!created.length)throw Error('Не удалось создать управление иной формой.');}
 tx.results.push({name:target.name,outcome:options.find(o=>o.id===option).name});return effect;
}
export async function useAlterSelf(tx,a,{choose}){
 if(!a.item.getFlag(ID,'alterSelfControl'))return false;
 const effect=fromUuidSync(a.item.getFlag(ID,'grantedByEffect'),{strict:false});if(!effect?.active||effect.parent.uuid!==a.actor.uuid)throw Error('Иная форма больше не действует.');
 const option=await pick(tx,'alter-self:change',a.actor,choose),recipe=clone(effect.getFlag(ID,'recipe'));
 recipe.alterSelf.option=option;recipe.underwaterBreathing=option==='aquatic';
 await effect.update({'system.changes':nativeChanges(a.actor,option),[`flags.${ID}.recipe`]:recipe});
 tx.results.push({name:a.actor.name,outcome:options.find(o=>o.id===option).name});return true;
}
/** Change only the selected use clone of an actual unarmed attack. Native
 * Martial Arts' larger die remains available; no duplicate natural weapon. */
export function alterSelfAttackPatch(a,patch){
 if(a.type!=='attack'||identifier(a.item)!=='unarmed-strike')return;
 const r=state(a.actor)?.getFlag(ID,'recipe')?.alterSelf;if(!r||!['slashing','piercing','bludgeoning'].includes(r.option))return;
 const legacy=r.edition==='2014',prefix=`system.activities.${a.id}`,base=a.item.type==='weapon'?'system.damage.base':`${prefix}.damage.parts.0`;
 const current=a.item.type==='weapon'?a.item.system.damage.base:a.damage.parts[0];if(!current)return;
 patch[`${base}.number`]=1;patch[`${base}.denomination`]=Math.max(6,Number(patch[`${base}.denomination`]??current.denomination)||0);patch[`${base}.custom.enabled`]=false;
 if(!a.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.unarmedFire))patch[`${base}.types`]=[r.option];
 if(legacy){
  patch[`${prefix}.attack.bonus`]=[a.attack.bonus,'1'].filter(Boolean).join(' + ');
  patch[`${base}.bonus`]=[current.bonus,'1'].filter(Boolean).join(' + ');
  patch['system.properties']=[...new Set([...(a.item.system.properties??[]),'mgc'])];
 }else if(CONFIG.DND5E.abilities[r.ability]){
  // abilities is derived, non-persisted native data; clones rebuild it from ability.
  patch[`${prefix}.attack.ability`]=r.ability;patch[`flags.dnd5e.last.${a.id}.ability`]=r.ability;
 }
}
