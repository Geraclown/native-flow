import {ID} from './rules.mjs';
import {addBindingAid} from './binding-wand.mjs';
import {snapshotActorData,isRestoring} from './state.mjs';
import {enchantmentActors} from './enchantments.mjs';
import {stableStoredChanges} from './spell-storing.mjs';
import {isGM} from './transport.mjs';

// Exact installed Laaru 2014 records. Reuse the native CastActivity and its
// source spell; no text parser or second spell/charge implementation.
export const wandSources={
 hiypw8OG1ewouQcC:{remove:['dnd5eactivity000'],spells:[{id:'dnd5eactivity000',spell:'FgeTrsMqHnbTEIPl',level:1,charges:1,upcast:true}]},
 IU4HEyPEtyvWaAPi:{remove:['dnd5eactivity000','dnd5eactivity200','dnd5eactivity300'],spells:[{id:'dnd5eactivity000',spell:'j2cNLHZYnbKl46gZ',level:3,charges:1,upcast:true,dc:15}]},
 rzAH5e5tF3QYIBTp:{remove:['dnd5eactivity000','dnd5eactivity200','dnd5eactivity300'],spells:[{id:'dnd5eactivity000',spell:'u7CxcAjfversxKAl',level:3,charges:1,upcast:true,dc:15}]},
 Dl26fPuazWt0mxeh:{remove:['dnd5eactivity000','dnd5eactivity300'],spells:[{id:'dnd5eactivity000',spell:'hHdE2G8F8VR08bxF',level:2,charges:2,dc:17},{id:'nfWandHoldMon000',spell:'VsdwrXXgpElVReQm',level:5,charges:5,dc:17}]},
 LStztn2JVIMIdyIY:{remove:['dnd5eactivity000','dnd5eactivity200','dnd5eactivity300'],spells:[{id:'dnd5eactivity000',spell:'8qeo9ZE7VnkmVKcv',level:4,charges:1,dc:15}]},
 QGq6qzOxbHXSTbyq:{remove:['dnd5eactivity000','dnd5eactivity100','dnd5eactivity200'],spells:[{id:'dnd5eactivity000',spell:'UJeW7iSqWn2q3pxM',level:2,charges:1,dc:15}]},
 IpZtBSj42To91Jgs:{remove:['dnd5eactivity000'],spells:[{id:'dnd5eactivity000',spell:'dG8ddfpg5fOIkJ4h',level:1,charges:1,dc:13}]},
 a4Mwxgsuj6UTdkel:{remove:['dnd5eactivity000'],maximum:3,recovery:'1d3',destroy:false,spells:[{id:'dnd5eactivity000',spell:'O5tFJkuBe4IhqKEw',level:1,charges:1}]}
};
const authoredOrigins={"Dl26fPuazWt0mxeh":{"origin":"Compendium.world.dmgitems.wMnbNqahNMqQldAF","identifier":"zhezl-skovyvaniya--wand-of-binding"},"IU4HEyPEtyvWaAPi":{"origin":"Compendium.world.dmgitems.GzoMlgpfltR0VYZS","identifier":"zhezl-ognennyh-sharov--wand-of-fireballs"},"IpZtBSj42To91Jgs":{"origin":"Compendium.world.yawitem.doJRNlqc227MDxxh","identifier":"zhezl-oputyvaniya--wand-of-entangle"},"LStztn2JVIMIdyIY":{"origin":"Compendium.world.dmgitems.DXzQPaW5vsb9WTQ8","identifier":"zhezl-polimorfa--wand-of-polymorph"},"QGq6qzOxbHXSTbyq":{"origin":"Item.GpDjfRddMBU5Osye","identifier":"zhezl-pautiny--wand-of-web"},"a4Mwxgsuj6UTdkel":{"origin":"Item.Hgs9tV0cIQUwM8o6","identifier":"zhezl-obnaruzheniya-magii--wand-of-magic-detection"},"hiypw8OG1ewouQcC":{"origin":"Item.hiypw8OG1ewouQcC","identifier":"zhezl-volshebnyh-strel--wand-of-magic-missiles"},"rzAH5e5tF3QYIBTp":{"origin":"Compendium.world.dmgitems.GewIBiRDUxdJE5Ix","identifier":"zhezl-molnij--wand-of-lightning-bolts"}};
// Native Flow's standalone item already includes native Cast activities.
// Identify it by its own flag, including copies imported as JSON.
const defenseStaff='nfStaffDefense01';
const staffRule={id:defenseStaff,pack:'dnd5e.spells',spells:[
 {id:'nfStaffMageArmor',spell:'CKZTpZlxj7hjjo2H',charges:1},
 {id:'nfStaffShield000',spell:'z1mx84ONwkXKUZd7',charges:2}
]};
function wandSource(item){
 if(item?.type==='weapon'&&item.flags?.[ID]?.defenseStaff===true)return staffRule;
 const uuid=item?._stats?.compendiumSource??item?.flags?.dnd5e?.sourceId??item?.flags?.[ID]?.laaruSource;
 const rawId=item?._id??item?.id,authored=authoredOrigins[rawId],canonical=uuid?.startsWith('Compendium.laaru-dnd5-hw.items.');
 if(uuid&&!canonical&&!(authored?.origin===uuid&&authored.identifier===item.system?.identifier))return null;
 const id=canonical?uuid.split('.').at(-1):rawId;
 return item?.system?.source?.rules==='2014'&&wandSources[id]?{id,...wandSources[id]}:null;
}
export function adaptWandData(source){
 const rule=wandSource(source);if(!rule||rule===staffRule)return;if(source.flags?.[ID]?.wandAdapter===1){
  if(rule.id==='Dl26fPuazWt0mxeh'){
   // Repair only the pre-release generated 17-character ID. Foundry replaces
   // invalid IDs, which made the native cached spell fail its exact link guard.
   const entries=source.system.activities??{};
   for(const [key,a] of Object.entries(entries))if(a.flags?.[ID]?.wandCast?.id==='nfWandHoldMon0000'&&a.flags[ID].wandCast.source===rule.id){delete entries[key];a._id='nfWandHoldMon000';a.flags[ID].wandCast.id=a._id;entries[a._id]=a;}
   if(!source.flags?.[ID]?.bindingAdapter)addBindingAid(source,rule);
  }return;
 }
 const s=source.system;s.activities??={};
 // Only the authored, audited placeholders are replaced. Keep new HB IDs.
 for(const id of rule.remove)delete s.activities[id];
 for(const entry of rule.spells)s.activities[entry.id]={_id:entry.id,type:'cast',name:'',activation:{type:'action',value:1,override:true},consumption:{targets:[{type:'itemUses',target:'',value:String(entry.charges),scaling:{mode:entry.upcast?'amount':'',formula:entry.upcast?'1':''}}],spellSlot:false,scaling:{allowed:!!entry.upcast,max:entry.upcast?`min(@item.uses.value, ${10-entry.level})`:''}},spell:{uuid:'Compendium.laaru-dnd5-hw.spells.Item.'+entry.spell,level:entry.level,properties:['vocal','somatic','material'],spellbook:false,challenge:{override:!!entry.dc,save:entry.dc?String(entry.dc):'',attack:''}},flags:{[ID]:{wandCast:{source:rule.id,...entry},independentActivity:true}}};
 s.properties=[...new Set([...(s.properties??[]),'mgc'])];
 // Native autoDestroy means unconditional deletion at zero; these items
// require a separate d20, except Magic Detection which never breaks this way.
 s.uses={...s.uses,max:String(rule.maximum??7),autoDestroy:false,spent:s.uses?.spent??0,recovery:[{period:'dawn',type:'formula',formula:rule.recovery??'1d6 + 1'}]};
 source.flags??={};source.flags[ID]??={};source.flags[ID].wandAdapter=1;addBindingAid(source,rule);
}
export function wandUse(a){
 const record=a?.item?.getFlag?.(ID,'wandSpell');
 const item=record?a.actor.items.get(record.itemId):a?.flags?.[ID]?.wandCast?a.item:null;
 const cast=record?item?.system.activities.get(record.castId):item?a:null;
 return record||cast?{record,item,cast,rule:wandSource(item),entry:cast?.flags?.[ID]?.wandCast}:null;
}
export const staffCast=a=>a?.flags?.[ID]?.wandCast?.source===defenseStaff?a.flags[ID].wandCast:null;
// Offer the weapon itself, even on an existing actor without a cached spell.
// The linked spell remains the single source for the effect and its lifetime.
export function staffShieldCast(item){
 if(item?.type!=='weapon'||!item.flags?.[ID]?.defenseStaff)return;
 const cast=item.system.activities.get('nfStaffShield000');
 if(cast?.type==='cast'&&staffCast(cast))return cast;
}
export function staffShieldAvailable(cast){
 if(!cast?.canUse||staffShieldCast(cast.item)!==cast)return false;
 if(cast.actor.effects.some(e=>e.active&&e.getFlag(ID,'key')?.startsWith('shield:')))return false;
 try{validateWandUse(cast);return true;}catch{return false;}
}
export async function linkedSpell(cast){
 if(cast.cachedSpell)return cast.cachedSpell;
 const data=await cast.getCachedSpellData();
 if(!data)throw Error('Не найдено связанное заклинание магического предмета.');
 const [spell]=await cast.actor.createEmbeddedDocuments('Item',[data]);
 return spell;
}
export function staffRestriction(a){
 const entry=staffCast(a);if(!entry)return '';
 const item=a.item,s=item.system;
 if(!s.equipped||s.container||item.getFlag(ID,'dropped'))return 'Сначала возьмите Посох защиты в руку.';
 if(!s.attuned)return 'Сначала настройтесь на Посох защиты.';
 if(s.magicAvailable===false)return 'Магия посоха недоступна.';
 if(s.quantity!==1)return 'Отделите один посох от стопки.';
 if(s.uses.value<entry.charges)return `Недостаточно зарядов посоха. Нужно ${entry.charges}, осталось ${s.uses.value}.`;
 return '';
}
export function validateWandUse(a,usage={}){
 const use=wandUse(a);if(!use)return;
 if(a.item.getFlag(ID,'readyRelease')?.spell||a.item.getFlag(ID,'slowCompletion'))return; // Already paid at the original cast.
 const {record,item,cast,rule,entry}=use;
 if(rule?.id===defenseStaff||record?.defenseStaff){
  const expected=rule?.spells.find(s=>s.id===cast?.id);
  if(!expected||staffCast(cast)?.charges!==expected.charges||record?.retired||cast.spell.uuid!==`Compendium.${rule.pack}.Item.${expected.spell}`||
     record&&(a.item.getFlag('dnd5e','cachedFor')!==cast.relativeUUID||usage.cause?.activity&&usage.cause.activity!==cast.relativeUUID))
   throw Error('Заклинание больше не связано с Посохом защиты.');
  const why=staffRestriction(cast);if(why)throw Error(why);
  if(Number(usage.scaling??0)!==0||usage.consume===false||usage.consume?.spellSlot||usage.cause?.resources===false)
   throw Error('Заклинания посоха используют только его заряды, без усиления.');
  return;
 }
 if(!rule||!cast||!entry||record?.retired||entry.source!==rule.id||!rule.spells.some(s=>s.id===cast.id&&s.spell===entry.spell))throw Error('Заклинание больше не связано с этой волшебной палочкой.');
 if(!item.system.equipped||item.system.container||item.getFlag(ID,'dropped'))throw Error('Сначала возьмите волшебную палочку в руку.');
 if(item.system.attunement==='required'&&!item.system.attuned)throw Error('Сначала настройтесь на волшебную палочку.');
 if(item.system.magicAvailable===false)throw Error('Магические свойства волшебной палочки недоступны.');
 if(item.system.quantity!==1)throw Error('Перед применением отделите одну волшебную палочку от стопки.');
 const scaling=Number(usage.scaling??0);
 if(!Number.isInteger(scaling)||scaling<0||!entry.upcast&&scaling!==0||entry.level+scaling>9)throw Error('Недопустимый уровень заклинания волшебной палочки.');
}
/** Check the actual before/after native charge pool, so cancelled/free casts and
 * paid Ready releases cannot roll destruction again. Corrections reuse the die. */
export async function finishWandCharges(tx,{roll}){
 for(const uuid of tx.scope??[]){
  const actor=fromUuidSync(uuid,{strict:false}),before=snapshotActorData(tx.before,uuid);if(!actor||!before)continue;
  for(const old of before.items??[]){const rule=wandSource(old),item=actor.items.get(old._id);if(!rule||rule.destroy===false||!item)continue;
   const maximum=Number(item.system.uses.max),spent=Number(item.system.uses.spent),previous=Number(old.system.uses.spent)||0;
   if(!(maximum>0&&spent>=maximum&&previous<maximum&&spent>previous))continue;
   const dice=await roll(tx,'wand:depletion:'+item.uuid,{actor:actor.uuid,kind:'formula',formula:'1d20',label:item.name+' · последний заряд'}),destroyed=dice[0].total===1;
   const outcome=rule.id===defenseStaff?(destroyed?'посох рассыпался':'посох сохранился'):(destroyed?'палочка рассыпалась':'палочка сохранилась');
   tx.results.push({name:item.name,outcome:'Последний заряд · '+outcome});
   if(!destroyed)continue;
   // Native onDeleteActivities deletes linked caches. Detach first, retaining
   // the exact Item/Activity UUID for an ongoing spell or held Ready spell.
   for(const cast of item.system.activities.filter(a=>a.flags?.[ID]?.wandCast))if(cast.cachedSpell){const cache=cast.cachedSpell;await cache.update({[`flags.${ID}.wandSpell.retired`]:true,'flags.dnd5e.cachedFor':`.Item.${cache.id}.Activity.nfRetiredWand0000`});}
   await item.delete();
  }
 }
}
export async function reconcileWandCaches(scope){
 if(!isGM()||isRestoring())return;const actors=enchantmentActors();
 for(const actor of scope??actors)for(const item of actor.items.filter(i=>i.getFlag(ID,'wandSpell')?.retired)){
  const referenced=actors.some(a=>a.effects.some(e=>e.getFlag(ID,'source')===item.uuid||e.system?.origin?.activity?.startsWith(item.uuid+'.')||e.getFlag(ID,'recipe')?.area?.sourceItem===item.uuid)||a.items.some(i=>i.getFlag(ID,'readyRelease')?.source?.startsWith(item.uuid+'.')));
  if(!referenced)await item.delete();
 }
}
let registered=false;
export function registerWandCasts(){
 if(registered)return;registered=true;const Cast=CONFIG.DND5E.activityTypes.cast.documentClass,cached=Cast.prototype.getCachedSpellData,changes=Cast.prototype.getSpellChanges;
 Cast.prototype.getCachedSpellData=async function(...args){
  const result=await cached.apply(this,args);
  if(result&&this.flags?.[ID]?.wandCast){
   result.flags??={};result.flags[ID]??={};
   const link=result.flags[ID].wandSpell={itemId:this.item.id,castId:this.id};
   result.system.prepared=2;
   const entry=staffCast(this);
   if(entry){link.defenseStaff=true;result.name=this.name+' · Посох защиты';}
  }
  return result;
 };
 Cast.prototype.getSpellChanges=function(...args){const result=changes.apply(this,args);return this.flags?.[ID]?.wandCast?stableStoredChanges(result,this.cachedSpell?.effects.get(Cast.ENCHANTMENT_ID)?.system?.changes??[]):result;};
}
