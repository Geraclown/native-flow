import {firearmTargetError,finishFirearm} from './artillerist.mjs';
import {pactCommand,pactScope,pactEnchantError,finishPactEnchantment} from './pact-blade.mjs';
import {armorerTargetError,finishArmorerEnchantment,reconcileArmorer,armorerExtraInfusions,armorerInfusionCapacity,firstOrdinaryInfusion} from './armorer.mjs';
import {installInfusionPowers,infusionItemLight} from './infusion-powers.mjs';
import {ID} from './rules.mjs';
import {isSpellStoring,storedScope,storingTargetError,prepareStoredSpell,applyStoredSpell} from './spell-storing.mjs';
import {activityProfile,spellEffectOrigin} from './library.mjs';
import {actors,combatFor,isRestoring} from './state.mjs';
import {laaruIdentity,mechanicIdentifier,canonicalUuid} from './compatibility.mjs';
import {artificerInfusions} from './artificer-data.mjs';
import {isGM} from './transport.mjs';

export const infusionRule=item=>artificerInfusions[laaruIdentity(item)?.id]??null;
const infusionFlag=effect=>effect?.getFlag(ID,'infusion');
export const enchantmentActors=()=>[...new Map([...actors(),...game.scenes.contents.flatMap(s=>s.tokens.filter(t=>!t.actorLink).map(t=>t.actor))].filter(Boolean).map(a=>[a.uuid,a])).values()];
const applied=()=>enchantmentActors().flatMap(a=>a.items.contents.flatMap(i=>i.effects.filter(e=>!!infusionFlag(e))));
const tinkered=()=>enchantmentActors().flatMap(a=>a.items.contents.flatMap(i=>i.effects.filter(e=>!!e.getFlag(ID,'tinkering'))));
const isTinkering=a=>mechanicIdentifier(a.item)==='magical-tinkering';
export const artificerTools=actor=>actor.itemTypes.tool.filter(i=>i.system.quantity>0&&(i.system.type.value==='art'||i.system.identifier==='thief'||canonicalUuid(i._stats.compendiumSource??'')==='Compendium.laaru-dnd5-hw.items.Item.9puye1cmnzZ4x2rM'));
export function tinkeringLight(actor){const radiant=infusionItemLight(actor);if(radiant)return radiant;return actor.items.some(i=>!i.system.container&&!i.getFlag(ID,'dropped')&&i.effects.some(e=>e.active&&e.getFlag(ID,'tinkering')?.light))?{bright:5,dim:10}:null;}
export const activeInfusions=actor=>applied().filter(e=>infusionFlag(e).owner===actor.uuid);
export const infusionLevel=actor=>Number(actor.classes?.artificer?.system.levels??0);
export function infusionMaximum(actor){
 const source=actor.items.find(i=>mechanicIdentifier(i)==='infuse-item');
 if(!source)return 0;
 const formula=String(source.system.enchant?.max||source.system.uses.max||'0');
 const result=Number(Roll.safeEval(Roll.replaceFormulaData(formula,source.getRollData(),{missing:'0'})));
 return Number.isFinite(result)?Math.max(0,Math.floor(result))+armorerExtraInfusions(actor):0;
}
export const enchantmentScope=a=>[...new Set([...activeInfusions(a.actor),...tinkered().filter(e=>e.getFlag(ID,'tinkering').owner===a.actor.uuid)].map(e=>e.parent.actor?.uuid).concat(enchantmentActors().filter(actor=>actor.items.some(i=>i.getFlag(ID,'createdTool')?.owner===a.actor.uuid)).map(actor=>actor.uuid),storedScope(a),pactScope(a)).filter(Boolean))];
const recordOrder=(a,b)=>Number(infusionFlag(a).order??a._stats.createdTime)-Number(infusionFlag(b).order??b._stats.createdTime)||a.id.localeCompare(b.id);
function nativeProfile(a){
 const row=infusionRule(a.item),all=a.effects.filter(p=>a.item.effects.has(p._id)||p.uuid);
 if(row&&['enhanced-defense','enhanced-weapon','enhanced-arcane-focus'].includes(row.mechanic))return [all[infusionLevel(a.actor)>=10?1:0]].filter(Boolean);
 return a.availableEnchantments??all;
}
function targetError(a,item){
 if(!item?.actor)return 'Предмет должен находиться в инвентаре участника.';
 const firearmError=firearmTargetError(a,item);if(firearmError)return firearmError;
 const armorError=armorerTargetError(a,item);if(armorError)return armorError;
 const pactError=pactEnchantError(a,item);if(pactError)return pactError;
 const storedError=storingTargetError(a,item);if(storedError)return storedError;
 const row=infusionRule(a.item),previous=item.effects.find(e=>infusionFlag(e));
 if(row&&previous&&infusionFlag(previous).source!==a.item.uuid)return 'В предмете уже действует другая инфузия.';
 const otherSame=item.effects.filter(e=>e.system.origin?.activity===a.uuid);
 const candidate=otherSame.length?item.clone({effects:item.toObject().effects.filter(e=>!otherSame.some(v=>v.id===e._id))},{keepId:true}):item;
 const errors=a.canEnchant(candidate);
 if(errors!==true&&errors?.length)return errors.map(e=>e.message).join(' ');
 if(!row)return null;
 const type=item.system.type?.value;
 if(row.mechanic==='enhanced-arcane-focus'&&!['rod','wand'].includes(type)&&!['rod','wand','staff','quarterstaff'].includes(item.system.identifier)&&item.system.type?.baseItem!=='quarterstaff'&&!item.getFlag(ID,'mundaneFocus'))return 'Нужен немагический жезл, палочка или посох.';
 if(['enhanced-weapon','radiant-weapon','deadly-weapon','resistance-breaker','silent-weapon','returning-weapon','repeating-shot'].includes(row.mechanic)&&!['simpleM','simpleR','martialM','martialR'].includes(type))return 'Нужно простое или военное оружие.';
 if(row.mechanic==='returning-weapon'&&!item.system.properties?.has('thr'))return 'Оружие должно иметь свойство «метательное».';
 if(row.mechanic==='repeating-shot'&&!item.system.properties?.has('amm'))return 'Оружие должно использовать боеприпасы.';
 if(row.mechanic==='silent-weapon'&&!['simpleR','martialR'].includes(type))return 'Нужно дистанционное оружие.';
 if(['enhanced-defense','repulsion-shield','resistant-armor','armor-of-magical-strength','strengthened-defense','arcane-propulsion-armor'].includes(row.mechanic)&&!(row.mechanic==='repulsion-shield'?type==='shield':['light','medium','heavy',...(row.mechanic==='enhanced-defense'?['shield']:[])].includes(type)))return 'Нужен подходящий доспех или щит.';
 return null;
}
/** Record item/profile decisions before native consumption. The same journal
 * owns the inventory mutation, resource changes, reapplication and undo. */
export async function prepareEnchantment(tx,a,targets,{choose}){
 if(a.type!=='enchant')return;
 const rule=infusionRule(a.item);
 if(isTinkering(a)&&!artificerTools(a.actor).length)throw new Error('Для Магического мастерового нужны воровские инструменты или инструменты ремесленника в инвентаре.');
 if(rule){
  if(infusionLevel(a.actor)<rule.level||infusionMaximum(a.actor)<1)throw new Error('Недостаточный уровень изобретателя для этой инфузии.');
  if(combatFor(a.actor))throw new Error('Инфузии предметов подготавливаются после долгого отдыха, вне боя.');
 }
 const profiles=nativeProfile(a);if(!profiles.length)throw new Error('Нет подходящего варианта зачарования.');
 // dnd5e defaults to the first profile even without presenting its dialog.
 // Only retain an actual configured selection; otherwise route our own choice.
 let selected=tx.usage?.nativeFlowEnchantmentSelected?tx.usage.enchantmentProfile:undefined;
 if(!profiles.some(p=>p._id===selected))selected=profiles.length===1?profiles[0]._id:await choose(tx,'enchant-profile',a.actor,'Вариант зачарования',profiles.map(p=>{const effect=a.item.effects.get(p._id);return {id:p._id,name:effect?.name??p._id,img:effect?.img??a.item.img};}));
 if(!selected)throw new Error('Зачарование отменено. Ресурсы не потрачены.');
 const inventory=a.enchant.self?[a.item]:[...new Map(targets.flatMap(t=>t.actor.items.filter(i=>a.enchantableTypes.has(i.type))).map(i=>[i.uuid,i])).values()];
 const valid=inventory.filter(i=>!targetError(a,i));
 if(!valid.length)throw new Error('У выбранного участника нет подходящего предмета для зачарования.');
 const uuid=valid.length===1?valid[0].uuid:await choose(tx,'enchant-item',a.actor,'Предмет для зачарования',valid.map(i=>({id:i.uuid,name:i.name,img:i.img,detail:i.actor.name})));
 const item=valid.find(i=>i.uuid===uuid);if(!item)throw new Error('Предмет не выбран. Ресурсы не потрачены.');
 const error=targetError(a,item);if(error)throw new Error(error);
 tx.enchantment={item:item.uuid,profile:selected,infusion:!!rule};
 await prepareStoredSpell(tx,a,{choose});
}
export function enchantmentUsage(a,usage={}){
 if(!infusionRule(a.item))return usage;
 // This native pool displays active objects, not a daily expenditure. At the
 // limit an infusion replaces the oldest object instead of failing payment.
 if(usage.consume===false||usage.consume?.resources===false)return usage;
 const pool=a.actor.items.find(i=>mechanicIdentifier(i)==='infuse-item'),targets=a.consumption.targets;
 const selected=Array.isArray(usage.consume?.resources)?usage.consume.resources:[...targets.keys()];
 const resources=selected.filter(index=>{const t=targets[index];return !(t?.type==='itemUses'&&[pool?.id,pool?.uuid,'Compendium.laaru-dnd5-hw.classfeatures.Item.ycGcViEmhGpZrO2N'].filter(Boolean).includes(canonicalUuid(t.target)));});
 return {...usage,consume:{...(typeof usage.consume==='object'?usage.consume:{}),resources}};
}
export async function applyEnchantment(tx,a,{concentration,choose}){
 const selection=tx.enchantment,item=selection&&fromUuidSync(selection.item,{strict:false});
 if(!item||!nativeProfile(a).some(p=>p._id===selection.profile))throw new Error('Предмет или вариант зачарования больше недоступен.');
 const existing=item.effects.find(e=>e.system.origin?.activity===a.uuid&&e.system.origin.profile===selection.profile);
 if(existing?.getFlag(ID,'enchantmentTransaction')===tx.id){tx.results.push({name:item.name,outcome:'Эффект уже действует'});return existing;}
 const error=targetError(a,item);if(error)throw new Error(error);
 const rule=infusionRule(a.item),remove=[];let order=1;
 if(isTinkering(a)){
  const active=tinkered().filter(e=>e.getFlag(ID,'tinkering').owner===a.actor.uuid).sort((a,b)=>Number(a.getFlag(ID,'tinkering').order??a._stats.createdTime)-Number(b.getFlag(ID,'tinkering').order??b._stats.createdTime));
  order=Math.max(0,...active.map(e=>Number(e.getFlag(ID,'tinkering').order)||0))+1;
  for(const effect of active)if(effect.parent.uuid===item.uuid)remove.push(effect);
  const retained=active.filter(e=>!remove.includes(e));while(retained.length>=Math.max(1,a.actor.system.abilities.int.mod))remove.push(retained.shift());
 }
 if(rule){
  const active=activeInfusions(a.actor).sort(recordOrder);
  order=Math.max(0,...active.map(e=>Number(infusionFlag(e).order)||0))+1;
  for(const effect of active)if(infusionFlag(effect).source===a.item.uuid)remove.push(effect);
  const retained=active.filter(e=>!remove.includes(e)),base=infusionMaximum(a.actor)-armorerExtraInfusions(a.actor);while(retained.length+1>armorerInfusionCapacity(a.actor,[...retained,{parent:item}],base))remove.push(...retained.splice(firstOrdinaryInfusion(a.actor,retained),1));
 }
 const same=item.effects.filter(e=>e.system.origin?.activity===a.uuid);for(const e of same)if(!remove.includes(e))remove.push(e);
 for(const effect of remove)await effect.delete();
 const effect=await a.applyEnchantment(selection.profile,item,{concentration,strict:true});
 if(!effect)throw new Error('Система dnd5e не смогла применить зачарование.');
 const spellOrigin=spellEffectOrigin(a);await effect.update({[`flags.${ID}.enchantmentTransaction`]:tx.id,...(spellOrigin?{[`flags.${ID}.spellOrigin`]:spellOrigin}:{})});
 if(pactCommand(a)==='bind')await finishPactEnchantment(a,effect,item);
 if(isSpellStoring(a))await applyStoredSpell(tx,a,effect,item);
 if(isTinkering(a))await effect.setFlag(ID,'tinkering',{owner:a.actor.uuid,source:a.item.uuid,created:game.time.worldTime,order,light:selection.profile==='2kP7DFG4S1Qagr1V'});
 if(rule){
  await effect.setFlag(ID,'infusion',{owner:a.actor.uuid,source:a.item.uuid,created:game.time.worldTime,sequence:tx.id,order,level:infusionLevel(a.actor)});
  await installInfusionPowers(a,effect,item);
  const attunement=a.actor.system.attributes.attunement;
  if(item.actor.uuid===a.actor.uuid&&item.system.attunement==='required'&&!item.system.attuned&&attunement.value<attunement.max){
   const yes=await choose(tx,'enchant-attune',a.actor,'Настройка на созданный предмет',[{id:'attune',name:'Настроиться сейчас',img:item.img}]);if(yes)await item.update({'system.attuned':true});
  }
  await reconcileInfusions();
 }
 await finishArmorerEnchantment(tx,a,effect,item);
 await finishFirearm(a,effect);
 tx.results.push({name:item.name,outcome:'Зачарование применено'});return effect;
}

/** Ordinary native inventory items remain ordinary items, including transfer,
 * proficiency and tool checks. The action journal restores their exact IDs. */
export async function resolveArtificerUtility(tx,a,targets,{choose}){
 const p=activityProfile(a);
 if(p.tinkeringEnd){
  const choices=targets.flatMap(t=>t.actor.items.contents.flatMap(i=>i.effects.filter(e=>e.getFlag(ID,'tinkering')?.owner===a.actor.uuid)));
  if(!choices.length)throw new Error('У цели нет предметов со свойством вашего Магического мастерового.');
  const id=choices.length===1?choices[0].uuid:await choose(tx,'tinkering-end',a.actor,'Снять свойство',choices.map(e=>({id:e.uuid,name:e.parent.name,img:e.parent.img})));
  const effect=choices.find(e=>e.uuid===id);if(!effect)throw new Error('Снятие свойства отменено.');const name=effect.parent.name;await effect.delete();tx.results.push({name,outcome:'Магическое свойство снято'});return true;
 }
 if(!p.artificerTool)return false;
 if(!artificerTools(a.actor).length)throw new Error('Для работы нужны воровские инструменты или инструменты ремесленника.');
 if(combatFor(a.actor))throw new Error('Создание подходящих инструментов требует часа непрерывной работы вне боя.');
 const pack=game.packs.get('laaru-dnd5-hw.items');if(!pack)throw new Error('Не найден компендиум с инструментами Laaru.');
 const index=await pack.getIndex({fields:['system.type.value','system.properties']}),tools=index.filter(i=>i.type==='tool'&&i.system.type.value==='art'&&!i.system.properties?.includes('mgc'));
 const id=await choose(tx,'artificer-tool',a.actor,'Создать инструменты · 1 час работы',tools.map(i=>({id:i.uuid??`${pack.collection}.Item.${i._id}`,name:i.name,img:i.img})));
 const selected=tools.find(i=>(i.uuid??`${pack.collection}.Item.${i._id}`)===id);if(!selected)throw new Error('Инструменты не выбраны.');
 const source=await pack.getDocument(selected._id),data=game.items.fromCompendium(source);delete data._id;data.system.quantity=1;data.flags??={};data.flags[ID]??={};data.flags[ID].createdTool={owner:a.actor.uuid,source:a.item.uuid};
 for(const actor of enchantmentActors()){const old=actor.items.filter(i=>i.getFlag(ID,'createdTool')?.owner===a.actor.uuid);if(old.length)await actor.deleteEmbeddedDocuments('Item',old.map(i=>i.id));}
 const [item]=await a.actor.createEmbeddedDocuments('Item',[data]);tx.results.push({name:item.name,outcome:'Созданы после часа работы · предыдущий набор исчез'});return true;
}

let reconciling=false;
export async function reconcileInfusions(){
 if(!isGM()||isRestoring()||reconciling)return;reconciling=true;
 try{
  await reconcileArmorer();
  for(const effect of applied()){
   const record=infusionFlag(effect),owner=fromUuidSync(record.owner,{strict:false}),source=fromUuidSync(record.source,{strict:false});
   if(!owner||!source||!infusionRule(source)||infusionLevel(owner)<infusionRule(source).level){await effect.delete();continue;}
   if(owner.statuses.has('dead')&&!record.deathExpiry){await effect.setFlag(ID,'infusion',{...record,deathExpiry:game.time.worldTime+Math.max(1,owner.system.abilities.int.mod)*86400});continue;}
   if(record.deathExpiry&&game.time.worldTime>=record.deathExpiry){await effect.delete();continue;}
   const powerActivity=source.system.activities.find(a=>a.type==='enchant');if(powerActivity)await installInfusionPowers(powerActivity,effect,effect.parent);
   const mechanic=infusionRule(source).mechanic;
   if(['enhanced-defense','enhanced-weapon','enhanced-arcane-focus'].includes(mechanic)&&record.level!==infusionLevel(owner)){
    const level=infusionLevel(owner),activity=source.system.activities.find(a=>a.type==='enchant'),profile=nativeProfile(activity)[0],template=source.effects.get(profile?._id);
    if(template){const changes=await ActiveEffect.implementation.forApplication(template.system.changes,activity,effect.parent);await effect.update({'system.changes':changes,[`flags.${ID}.infusion.level`]:level,'system.origin.profile':profile._id,'flags.dnd5e.enchantmentProfile':profile._id});
     if(mechanic==='enhanced-arcane-focus'){
      const rider=source.effects.get([...profile.riders.effect][0]);
      if(rider)for(const child of effect.parent.effects.filter(e=>e.getFlag('dnd5e','dependentOn')===effect.id&&e.type==='base'))await child.update({'system.changes':await ActiveEffect.implementation.forApplication(rider.system.changes,activity,effect.parent),transfer:true});
     }
    }
   }
  }
  for(const actor of enchantmentActors()){
   const pool=actor.items.find(i=>mechanicIdentifier(i)==='infuse-item');if(!pool)continue;
   const effects=activeInfusions(actor).sort(recordOrder),base=infusionMaximum(actor)-armorerExtraInfusions(actor);
   while(effects.length>armorerInfusionCapacity(actor,effects,base))await effects.splice(firstOrdinaryInfusion(actor,effects),1)[0].delete();
   if(Number(pool.system.uses.spent)!==effects.length)await pool.update({'system.uses.spent':effects.length});
  }
 }finally{reconciling=false;}
}
