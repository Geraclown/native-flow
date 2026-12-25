import {ID} from './rules.mjs';
import {combatFor,clone,allowMultipleSpells} from './state.mjs';

const sources={
 'Compendium.dnd5e.spells.Item.Ek45cBpVXvJdv1Qy':'2014',
 'Compendium.dnd5e.spells24.Item.phbsplCounterspe':'2024',
 'Compendium.laaru-dnd5-hw.spells.Item.1O6y4k82pDW5Kh3N':'2014',
 'Compendium.fifthpendium.spells.Item.phbsplCounterspe':'2024'
};
const source=item=>(item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??item.flags?.[ID]?.laaruSource??(item.pack?item.uuid:''))?.replace(/^(Compendium\.[^.]+\.[^.]+)\.([^.]+)$/,'$1.Item.$2');
export function counterspellProfile(item){
 const edition=String(item.system.source?.rules);
 const custom=item.type==='spell'&&item.system.identifier==='counterspell'&&item.system.level===3&&['2014','2024'].includes(edition)
  &&item.system.activities?.some(a=>a.activation.type==='reaction'&&(edition==='2014'||a.type==='save'));
 const rules=sources[source(item)]??(custom?edition:null);
 if(!rules||edition!==rules)return null;
 return {counterspell:rules,trigger:'spellCast',activity:rules==='2014'?'check':'save',cost:'reaction',attackerRange:60,seeAttacker:true};
}
export function dispelMagicProfile(item){const rules={'Compendium.laaru-dnd5-hw.spells.Item.ZdDJVUlzYudd4nHO':'2014','Compendium.fifthpendium.spells.Item.phbsplDispelMagi':'2024'}[source(item)];return rules&&String(item.system.source?.rules)===rules?{dispelMagic:true,activity:'utility'}:null;}
export const improvedAbjuration=actor=>(actor.classes?.wizard?.system.levels??0)>=10&&actor.items.some(i=>source(i)==='Compendium.laaru-dnd5-hw.classfeatures.Item.0EIP2OFxGgNbhvFZ'&&i.system.source.rules==='2014');
export const spellBreaker=actor=>(actor.classes?.wizard?.system.levels??0)>=10&&actor.items.some(i=>source(i)==='Compendium.fifthpendium.classes.Item.8xDhFPsuHDObwOMZ'&&i.system.source.rules==='2024');

/** Native original class defines the actor's casting rules, independently of
 * whether a prepared spell came from an older translated spellbook. */
export function castingRules(activity){
 const actor=activity.actor,original=actor.items.get(actor.system.details.originalClass),spellClass=actor.classes?.[activity.item.system.classIdentifier];
 return String(original?.system.source.rules??spellClass?.system.source.rules??activity.item.system.source?.rules??(dnd5e.settings.rulesVersion==='modern'?'2024':'2014'));
}
export const slotTurn=actor=>{const c=combatFor(actor);return c?`${c.id}:${c.round}:${c.turn}`:null;};
export const spellSlotValues=actor=>Object.fromEntries(Object.entries(actor.system.spells??{}).filter(([,s])=>Number.isFinite(s.value)).map(([key,s])=>[key,s.value]));
export function spellSlotReceipt(actor,before){
 return Object.entries(before).filter(([key,value])=>value>actor.system.spells[key]?.value).map(([key,value])=>({key,before:value,after:actor.system.spells[key].value,amount:value-actor.system.spells[key].value}));
}
/** Ask the system for actual expenses. At-will/mastered/innate casts and item
 * charges do not use the single-slot allowance, even for leveled spells. */
export async function validateSpellSlotLimit(activity,usage,casting){
 if(!casting||castingRules(activity)!=='2024'||!slotTurn(activity.actor)||allowMultipleSpells())return;
 const history=activity.actor.getFlag(ID,'spellTurn');if(history?.turn!==slotTurn(activity.actor)||!history.entries.some(e=>e.slotSpent))return;
 const config=activity._prepareUsageConfig({...usage,create:false,consume:usage.consume===false?false:{...usage.consume,action:false}}),updates=await activity._prepareUsageUpdates(config,{returnErrors:true});
 if(!updates||Array.isArray(updates))return;
 const actorUpdates=foundry.utils.flattenObject(updates.actor??{});
 if(Object.entries(actorUpdates).some(([path,value])=>{const key=/^system\.spells\.([^.]+)\.value$/.exec(path)?.[1];return key&&Number(value)<activity.actor.system.spells[key]?.value;}))throw Error('За один ход можно потратить только одну ячейку на сотворение заклинания.');
}
/** Refund exactly this cast's own slot delta. Nested reactions, charges, ki,
 * components and the spent action remain unchanged. The caller owns the journal. */
export async function refundSpellSlots(tx,key,activity,receipt,{castTransaction=tx.id}={}){
 tx.counterRefunded??={};if(tx.counterRefunded[key]||!receipt?.length)return false;
 const updates={};for(const r of receipt){const current=activity.actor.system.spells[r.key];if(!current||!Number.isFinite(r.amount)||r.amount<=0)throw Error('Не удалось определить исходную ячейку контрзаклинания.');updates[`system.spells.${r.key}.value`]=current.value+r.amount;}
 await activity.actor.update(updates);tx.counterRefunded[key]=true;
 const history=clone(activity.actor.getFlag(ID,'spellTurn'));if(history?.turn===slotTurn(activity.actor)){const entry=history.entries.find(e=>e.id===`${castTransaction}:${key}`);if(entry?.slotSpent){entry.slotSpent=false;await activity.actor.setFlag(ID,'spellTurn',history);}}
 return true;
}
export async function observableSpell(activity){
 if(activity.item.getFlag(ID,'storedSpell')||activity.item.getFlag(ID,'spellObjectAttack')||activity.item.getFlag(ID,'mechanics')?.areaEvent||activity.item.getFlag(ID,'slowCompletion'))return false;
 if(activity.flags?.[ID]?.monkSpell)return true;
 const discipline=activity.item.getFlag(ID,'elementalDiscipline');let properties=activity.item.system.properties;
 if(discipline?.spell){const native=await fromUuid(discipline.spell);properties=new Set(native?.system.properties??[]);if(discipline.noMaterialComponents)properties.delete('material');const subtle=activity.item.getFlag(ID,'metamagic')?.options.find(o=>o.option==='subtle-spell');if(subtle){properties.delete('vocal');properties.delete('somatic');}}
 return ['vocal','somatic','material'].some(p=>properties?.has?.(p));
}
export const counteredSpellLevel=activity=>Number(activity.flags?.[ID]?.monkSpell??activity.item.getFlag(ID,'elementalDiscipline')?.spellLevel??activity.item.system.level??0)+Number(activity.item.getFlag('dnd5e','scaling')??0);
