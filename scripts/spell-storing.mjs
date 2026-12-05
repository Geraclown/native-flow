import {ID} from './rules.mjs';
import {identifier,edition,primaryActivity} from './library.mjs';
import {clone,combatFor,isRestoring} from './state.mjs';
import {enchantmentActors} from './enchantments.mjs';
import {isGM} from './transport.mjs';

export const isSpellStoring=a=>identifier(a?.item??a)==='spell-storing-item'&&edition(a?.item??a)==='2014';
export const storedSpell=item=>item?.getFlag?.(ID,'storedSpell');
const storedFlag=activity=>activity?.flags?.[ID]?.storedSpell;
const storedEffects=()=>enchantmentActors().flatMap(a=>a.items.contents.flatMap(i=>i.effects.filter(e=>!!e.getFlag(ID,'spellStoring'))));
export const storedScope=a=>isSpellStoring(a)?storedEffects().filter(e=>e.getFlag(ID,'spellStoring').creator===a.actor.uuid).map(e=>e.parent.actor.uuid):[];
export function storedUseObject(a){const record=storedSpell(a?.item);return !!record&&!record.baseMagical&&!record.retired;}

export function adaptSpellStoring(source){
 const uuid=source._stats?.compendiumSource??source.flags?.dnd5e?.sourceId??source.flags?.[ID]?.laaruSource;
 if((uuid?.split('.').at(-1)??source._id)!=='83KlDTqcNFvTbTT9'||source.system?.source?.rules!=='2014'||source.flags?.[ID]?.spellStoringAdapter===1)return;
 source.system.uses={max:'1',spent:source.system.uses?.spent??0,recovery:[{period:'lr',type:'recoverAll'}]};
 const enchantments=Object.values(source.system.activities??{}).filter(a=>a.type==='enchant');
 // Native imports can regenerate activity/effect IDs together. Follow the
 // original enchantment profile's current reference, not the compendium ID.
 const a=enchantments.find(a=>a._id==='dnd5eactivity000')??enchantments[0];
 if(a){a.restrictions={...a.restrictions,allowMagical:true};a.consumption={...a.consumption,spellSlot:false,targets:[{type:'itemUses',target:'',value:'1',scaling:{}}]};}
 // The feature does not turn a mundane object into a magic item (Sage Advice).
 const effect=(source.effects??[]).find(e=>e._id===a?.effects?.[0]?._id);if(effect)effect.system.magical=false;
 source.flags??={};source.flags[ID]??={};source.flags[ID].spellStoringAdapter=1;
}
export function storingTargetError(a,item){
 if(!isSpellStoring(a))return null;
 if(item.system.quantity!==undefined&&item.system.quantity!==1)return 'Отделите один предмет от стопки перед сохранением заклинания.';
 if(item.type==='weapon'&&['simpleM','simpleR','martialM','martialR'].includes(item.system.type.value))return null;
 if(item.effects.some(e=>e.getFlag(ID,'infusion')?.owner===a.actor.uuid||item.system.equipped&&e.getFlag(ID,'armorerArmor')?.owner===a.actor.uuid))return null;
 if(item.type==='tool'){
  const tool=new CONFIG.Item.documentClass(item.toObject(),{parent:a.actor});
  const type=tool.system.type,proficiency=Math.max(tool.system.proficiencyMultiplier,Number(a.actor.system.tools?.[type.baseItem]?.value)||0,Number(a.actor.system.tools?.[type.value]?.value)||0);
  if((type.value==='art'||type.baseItem==='thief')&&proficiency>=1)return null;
 }
 return 'Нужно простое/военное оружие, инструмент с вашим владением или предмет с вашей инфузией.';
}
async function storingSpells(){
 const registry=game.dnd5e?.registry??globalThis.dnd5e?.registry,list=registry?.spellLists.forType('class:artificer');
 if(!list)throw new Error('Родной список заклинаний изобретателя ещё не загружен.');
 const uuids=[...list.uuids],packs=[...new Set(uuids.filter(u=>u.startsWith('Compendium.')).map(u=>u.split('.').slice(1,3).join('.')))];
 await Promise.all(packs.map(id=>game.packs.get(id)?.getIndex({fields:['system.level']})));
 const eligible=[];
 for(const uuid of uuids){const index=fromUuidSync(uuid,{strict:false});if(!index||index.system?.level<1||index.system?.level>2)continue;const spell=await fromUuid(uuid);if(spell?.type==='spell'&&spell.system.source.rules==='2014'&&spell.system.activities.some(a=>a.activation.type==='action'))eligible.push(spell);}
 return eligible;
}
export async function prepareStoredSpell(tx,a,{choose}){
 if(!isSpellStoring(a))return;
 if((a.actor.classes?.artificer?.system.levels??0)<11)throw new Error('Хранящий заклинания предмет доступен с 11-го уровня изобретателя.');
 if(combatFor(a.actor))throw new Error('Заклинание сохраняется после долгого отдыха, вне боя.');
 const spells=await storingSpells();if(!spells.length)throw new Error('Нет подходящих заклинаний 2014 в списке изобретателя.');
 const selected=await choose(tx,'spell-storing:spell',a.actor,'Заклинание для предмета · 1-й или 2-й уровень',spells.map(i=>({id:i.uuid,name:i.name,img:i.img,detail:`${i.system.level}-й уровень · подготовка не требуется`})));
 const spell=spells.find(i=>i.uuid===selected);if(!spell)throw new Error('Заклинание не выбрано. Ресурсы не потрачены.');
 const modifier=a.actor.system.abilities.int.mod,proficiency=a.actor.system.attributes.prof;
 tx.enchantment.stored={creator:a.actor.uuid,source:a.item.uuid,spell:spell.uuid,modifier,proficiency,attack:modifier+proficiency,dc:8+modifier+proficiency,maximum:2*Math.max(1,modifier),id:tx.id};
}
/** Detach the hidden native cache before native rider deletion. Its existing
 * Item/Activity UUID keeps concentration and periodic effects valid. */
async function retireCache(cast){
 const cache=cast?.cachedSpell,record=cache&&storedSpell(cache);if(!cache||!record||record.retired)return;
 await cache.update({[`flags.${ID}.storedSpell.retired`]:true,'flags.dnd5e.cachedFor':`.Item.${cache.id}.Activity.nfRetiredStored00`});
}
async function removeStoredEffect(effect){
 for(const cast of effect.parent.system.activities.filter(a=>storedFlag(a)?.id===effect.getFlag(ID,'spellStoring')?.id))await retireCache(cast);
 await effect.delete();
}
export async function applyStoredSpell(tx,a,effect,item){
 const record=tx.enchantment?.stored;if(!record)return;
 for(const old of storedEffects().filter(e=>e.uuid!==effect.uuid&&e.getFlag(ID,'spellStoring').creator===a.actor.uuid))await removeStoredEffect(old);
 const id=tx.enchantment.storedActivity??=foundry.utils.randomID(),baseMagical=!!item.system.properties?.has('mgc'),flag={...record,baseMagical};
 await effect.setFlag(ID,'spellStoring',flag);
 const data={_id:id,type:'cast',name:'Использовать сохранённое заклинание',activation:{type:'action',override:true},consumption:{targets:[{type:'activityUses',target:'',value:'1',scaling:{}}],spellSlot:false,scaling:{allowed:false}},uses:{max:String(record.maximum),spent:0,recovery:[]},spell:{uuid:record.spell,level:0,ability:'int',challenge:{override:true,attack:String(record.attack),save:String(record.dc)},properties:['vocal','somatic','material'],spellbook:false},flags:{[ID]:{storedSpell:flag},dnd5e:{dependentOn:effect.id}}};
 await item.update({[`system.activities.${id}`]:data});
 const cast=item.system.activities.get(id);if(!cast?.cachedSpell){const cache=await cast.getCachedSpellData();if(!cache)throw new Error('Не удалось создать родную активность сохранённого заклинания.');await item.actor.createEmbeddedDocuments('Item',[cache]);}
 tx.results.push({name:item.name,outcome:`Сохранено заклинание · ${record.maximum} применений`});
}
export function validateStoredUse(a){
 const record=storedSpell(a.item);if(!record)return;
 const item=a.actor.items.get(record.itemId),cast=item?.system.activities.get(record.castId);
 if(record.retired||!cast||!storedFlag(cast)||!item.effects.some(e=>e.active&&e.getFlag(ID,'spellStoring')?.id===record.id))throw new Error('В предмете больше нет этого заклинания.');
 if(item.system.container||item.getFlag(ID,'dropped'))throw new Error('Сначала возьмите хранящий заклинание предмет в руку.');
 if(!cast.uses.value)throw new Error('Применения сохранённого заклинания закончились.');
}
export function storedUsage(a,usage={}){
 if(!storedSpell(a.item))return usage;
 validateStoredUse(a);
 return {...usage,scaling:0,spell:{...usage.spell},cause:{activity:a.item.getFlag('dnd5e','cachedFor'),resources:true},consume:{resources:false,spellSlot:false,action:false}};
}
export const storedObjectActivities=actor=>actor.items.filter(i=>storedUseObject({item:i})).map(i=>primaryActivity(i)??i.system.activities.contents.find(a=>a.canUse&&a.activation.type==='action')).filter(a=>a?.canUse&&a.activation.type==='action');
export async function finishStoredUses(tx){
 for(const effect of storedEffects().filter(e=>tx.scope?.includes(e.parent.actor.uuid))){const casts=effect.parent.system.activities.filter(a=>storedFlag(a)?.id===effect.getFlag(ID,'spellStoring').id);if(casts.length&&casts.every(a=>a.uses.value<=0))await removeStoredEffect(effect);}
}
/** Reclaim retired caches only after their native concentration and managed
 * effects finish. Never delete a referenced cache during undo or restoration. */
export async function reconcileStoredCaches(){
 if(!isGM()||isRestoring())return;
 const actors=enchantmentActors();
 for(const actor of actors)for(const item of actor.items.filter(i=>storedSpell(i)?.retired)){
  const referenced=actors.some(a=>a.effects.some(e=>e.system.origin?.activity?.startsWith(item.uuid+'.')||e.getFlag(ID,'source')===item.uuid||e.getFlag(ID,'recipe')?.area?.sourceItem===item.uuid));
  if(!referenced)await actor.deleteEmbeddedDocuments('Item',[item.id]);
 }
}
/** Native Cast refreshes its cached enchantment after a charge update. Keep
 * identities of existing changes; values, order and additions remain native
 * and still participate in the ordinary transaction conflict check. */
export function stableStoredChanges(changes,existing=[]){
 const byKey=new Map();
 for(const change of existing){const key=JSON.stringify([change.key,change.type]);if(!byKey.has(key))byKey.set(key,[]);byKey.get(key).push(change);}
 return changes.map(change=>{const previous=byKey.get(JSON.stringify([change.key,change.type]))?.shift();return previous?{...change,_id:previous._id}:change;});
}
let registered=false;
export function registerSpellStoring(){
 if(registered)return;registered=true;
 const Cast=CONFIG.DND5E.activityTypes.cast.documentClass,cached=Cast.prototype.getCachedSpellData;
 const spellChanges=Cast.prototype.getSpellChanges;
 Cast.prototype.getSpellChanges=function(...args){const result=spellChanges.apply(this,args);return storedFlag(this)?stableStoredChanges(result,this.cachedSpell?.effects.get(Cast.ENCHANTMENT_ID)?.system.changes??[]):result;};
 Cast.prototype.getCachedSpellData=async function(...args){const result=await cached.apply(this,args),record=storedFlag(this);if(result&&record){result.flags??={};result.flags[ID]??={};result.flags[ID].storedSpell={...clone(record),itemId:this.item.id,castId:this.id};result.system.prepared=2;}return result;};
 for(const {documentClass:Type} of Object.values(CONFIG.DND5E.activityTypes)){
  const original=Type.prototype.getRollData;if(typeof original!=='function')continue;
  Type.prototype.getRollData=function(...args){const data=original.apply(this,args),record=storedSpell(this.item);if(record){data.mod=record.modifier;data.prof=record.proficiency;data.abilities={...data.abilities,int:{...data.abilities?.int,mod:record.modifier}};}return data;};
 }
 const ItemClass=CONFIG.Item.documentClass,preDelete=ItemClass.prototype._preDelete,preUpdate=ItemClass.prototype._preUpdate;
 ItemClass.prototype._preDelete=async function(...args){for(const cast of this.system.activities?.filter(a=>storedFlag(a))??[])await retireCache(cast);return preDelete.apply(this,args);};
 ItemClass.prototype._preUpdate=async function(changes,...args){const expanded=foundry.utils.expandObject(changes);if(expanded.system?.activities){const next=this.clone(expanded,{keepId:true});for(const cast of this.system.activities?.filter(a=>storedFlag(a))??[])if(!next.system.activities.has(cast.id)||next.system.activities.get(cast.id)?.spell?.uuid!==cast.spell.uuid)await retireCache(cast);}return preUpdate.call(this,changes,...args);};
 const Effect=CONFIG.ActiveEffect.documentClass,preEffectDelete=Effect.prototype._preDelete;
 Effect.prototype._preDelete=async function(...args){if(this.getFlag(ID,'spellStoring'))for(const cast of this.parent.system.activities.filter(a=>storedFlag(a)?.id===this.getFlag(ID,'spellStoring').id))await retireCache(cast);return preEffectDelete.apply(this,args);};
}
