import {ID} from './rules.mjs';
import {mechanicIdentifier} from './compatibility.mjs';
import {guardSnapshot,capture,fingerprint,turn} from './state.mjs';

/** Exact installed 2014 features. Total character level never substitutes for monk level. */
export const monkSources={
 yrSFIGTaQOH2PFRI:{key:'step-of-the-wind',level:2},
 zCeqyQ8uIPNdYJSW:{key:'unarmored-movement',level:2},
 mzweVbnsJPQiVkAe:{key:'deflect-missiles',level:3},
 KQz9bqxVkXjDl8gK:{key:'slow-fall',level:4},
 '7flZKruSSu6dHg6D':{key:'ki-empowered-strikes',level:6},
 ZmC31XKS4YNENnoc:{key:'stillness-of-mind',level:7},
 '7vSrGc0MP5Vzm9Ac':{key:'improved-unarmored-movement',level:9},
 bqWA7t9pDELbNRkp:{key:'purity-of-body',level:10},
 '7D2EkLdISwShEDlN':{key:'diamond-soul',level:14},
 '3jwFt3hSqDswBlOH':{key:'empty-body',level:18},
 mQNPg89YIs7g5tG4:{key:'perfect-self',level:20}
};
const sourceId=item=>{const uuid=item?._stats?.compendiumSource??item?.flags?.dnd5e?.sourceId??item?.flags?.[ID]?.laaruSource;return uuid?.startsWith('Compendium.laaru-dnd5-hw.classfeatures.')?uuid.split('.').at(-1):item?.pack==='laaru-dnd5-hw.classfeatures'?item.id:null;};
export const monkFeatureRule=item=>item?.system?.source?.rules==='2014'?monkSources[sourceId(item)]:null;
export const monkLevel=actor=>Number(actor?.items?.find(i=>i.type==='class'&&i.system.identifier==='monk'&&i.system.source.rules==='2014')?.system.levels??0);
export const monkFeature=(actor,key)=>actor?.items?.find(i=>{const r=monkFeatureRule(i);return r?.key===key&&monkLevel(actor)>=r.level;});
const noArmor=actor=>!actor?.items?.some(i=>i.type==='equipment'&&i.system.equipped&&['light','medium','heavy','shield'].includes(i.system.type?.value));
// Test the actual Attack action, not hits, current targets or other weapons in the inventory.
export function martialArtsAttack(actor,activity){
 if(activity?.type!=='attack'||!actor?.classes?.monk||!monkLevel(actor))return false;
 const item=activity.item,{type,properties}=item.system;
 const monkWeapon=item.type==='weapon'&&(type?.baseItem==='shortsword'||
  type?.value==='simpleM'&&!properties?.has('hvy')&&!properties?.has('two'));
 if(!monkWeapon&&mechanicIdentifier(item)!=='unarmed-strike')return false;
 return noArmor(actor)&&actor.items.some(i=>i.type==='feat'&&i.system.source?.rules==='2014'&&mechanicIdentifier(i)==='martial-arts');
}
export function monkPassiveSuppressed(effect){
 const rule=effect?.getFlag(ID,'monkPassive');if(!rule)return false;
 const item=effect.parent,actor=item?.actor??(item?.documentName==='Actor'?item:null);
 return !actor||monkLevel(actor)<rule.level||rule.unarmored&&!noArmor(actor);
}
/** Repair only the native records authored by this exact feature. HB activities are retained. */
export function adaptMonk2014(source,identity){
 const r=monkSources[identity?.id];if(!r)return;
 const s=source.system,activities=s.activities??={};
 for(const a of Object.values(activities))if(['dnd5eactivity000','dnd5eactivity300'].includes(a._id)&&a.consumption)a.consumption.spellSlot=false;
 for(const e of source.effects??[]){
  if(!['Veg0vXI93A0qlxZn','JjH64T4YkNP1VTt4','v6jhyPoAYRIIXBG1'].includes(e._id))continue;
  e.flags??={};e.flags[ID]??={};e.flags[ID].monkPassive={level:r.level,...(r.key==='unarmored-movement'?{unarmored:true}:{})};
  for(const c of e.system?.changes??[]){
   if(r.key==='unarmored-movement'&&c.key==='system.attributes.movement.walk'&&c.value==='@scale.monk.unarmored-movement')c.key='system.attributes.movement.bonus';
   if(r.key==='diamond-soul'&&c.key==='flags.dnd5e.diamondSoul'&&c.type==='custom'){c.type='override';c.phase='initial';c.value=true;}
  }
  if(r.key==='purity-of-body'&&!e.system.changes.some(c=>c.key==='system.traits.di.value'&&c.value==='poison'))e.system.changes.push({_id:'nfMonkPoison2014',key:'system.traits.di.value',value:'poison',type:'add',phase:'initial'});
 }
}
export function validateMonk2014(a){
 const r=monkFeatureRule(a.item);if(r&&monkLevel(a.actor)<r.level)throw Error('Эта способность требует '+r.level+' уровней монаха 2014. Ресурсы не потрачены.');
}
export function patchMonkAttack(a,patch,identifier){
 if(a.type!=='attack'||!monkFeature(a.actor,'ki-empowered-strikes'))return;
 // Native Unarmed Strike weapons and features share this identity; no melee-weapon blanket bonus.
 if(identifier!=='unarmed-strike')return;
 patch['system.properties']=[...new Set([...(a.item.system.properties??[]),'mgc'])];
}
export async function resolveMonkUtility(tx,a,{choose,applyEffects,deleteEffects}){
 const r=monkFeatureRule(a.item);if(!r||a.id!=='dnd5eactivity000')return false;
 if(r.key==='stillness-of-mind'){
  const choices=a.actor.effects.filter(e=>e.active&&(e.statuses.has('charmed')||e.statuses.has('frightened')));
  if(!choices.length){tx.results.push({name:a.actor.name,outcome:'Нет действующего очарования или испуга'});return true;}
  const scope=tx.scope??[a.actor.uuid],before=guardSnapshot(tx,capture(scope)),expectedTurn=turn();
  const selected=await choose(tx,'stillness-effect',a.actor,'Покой разума · завершить один эффект',choices.map(e=>({id:e.uuid,name:e.name,img:e.img})));
  if(expectedTurn!==turn()||fingerprint(capture(scope))!==before){const error=Error('Участник или ход изменился во время выбора Покоя разума.');error.nativeFlowConflict=true;throw error;}
  if(!selected)throw Error('Покой разума отменён. Действие не потрачено.');
  if(selected){const effect=choices.find(e=>e.uuid===selected);if(!effect)throw Error('Недопустимый эффект для Покоя разума.');await deleteEffects(a.actor,[effect.id]);tx.results.push({name:a.actor.name,outcome:'Завершён эффект: '+effect.name});}
  return true;
 }
 if(r.key==='empty-body'){
  await applyEffects(a,tx,[a.actor],{extra:{replaceNative:true,status:'invisible',resistances:['acid','bludgeoning','cold','fire','lightning','necrotic','piercing','poison','psychic','radiant','slashing','thunder'],seconds:60,monkEmptyBody:true}});
  tx.results.push({name:a.actor.name,outcome:'Невидимость и сопротивление всему урону, кроме силового · 1 минута'});return true;
 }
 return false;
}
export function perfectSelfPool(actor){
 if(!monkFeature(actor,'perfect-self'))return null;
 const pool=actor.items.find(i=>(i._stats?.compendiumSource??i.flags?.[ID]?.laaruSource)?.endsWith('.10b6z2W1txNkrGP7'));
 return pool&&Number(pool.system.uses.value)===0&&Number(pool.system.uses.max)>=4?pool:null;
}
let registered=false;
export function registerMonkPassives(){
 if(registered)return;registered=true;
 // In 5.x DAE wraps the same document getter using libWrapper. Replacing
 // its locked property aborts the rest of the system's item migrations.
 const onDocument=Number.parseInt(game.system.version,10)<6;
 const proto=onDocument?CONFIG.ActiveEffect.documentClass.prototype:CONFIG.ActiveEffect.dataModels.base.prototype;
 if(onDocument&&game.modules.get('lib-wrapper')?.active&&globalThis.libWrapper?.register){
  globalThis.libWrapper.register(ID,'CONFIG.ActiveEffect.documentClass.prototype.isSuppressed',function(wrapped,...args){
   return wrapped(...args)||monkPassiveSuppressed(this);
  },'WRAPPER');
  return;
 }
 let cursor=proto,descriptor;
 while(cursor&&!descriptor){descriptor=Object.getOwnPropertyDescriptor(cursor,'isSuppressed');cursor=Object.getPrototypeOf(cursor);}
 if(!descriptor?.get||Object.getOwnPropertyDescriptor(proto,'isSuppressed')?.configurable===false){
  console.warn('Native Flow | Не удалось подключить проверку пассивных умений монаха к эффектам dnd5e.');
  return;
 }
 const original=descriptor.get;
 Object.defineProperty(proto,'isSuppressed',{configurable:true,get(){return monkPassiveSuppressed(onDocument?this:this.parent)||original.call(this);}});
}
