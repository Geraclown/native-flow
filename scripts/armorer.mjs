import {carriedCannonHands} from './artillerist.mjs';
import {ID} from './rules.mjs';
import {clone,combatFor,isRestoring,actors,onTurn,canSpend,incapacitated} from './state.mjs';
import {isGM} from './transport.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {visible} from './conditions.mjs';

const sources={XuCmFrKy2DQcORAM:'armor',FUSNyGJMz7YY5rDr:'model',S4YcAdv4noFtXf89:'modifications',kZw474QV6artlHkr:'perfected',hbXXrbjxoZEOYZ6i:'defense',bKmcVu6kJcKQeyLP:'guardian',mtEULk5Qnjkwemgz:'infiltrator','1tE1xBh8s8hi4qeU':'dampening',kAYwrxwvQTLxoKJo:'steps'};
const uuid=id=>'Compendium.laaru-dnd5-hw.classfeatures.Item.'+id;
const idOf=item=>(item._stats?.compendiumSource??item.flags?.[ID]?.laaruSource??item.flags?.dnd5e?.sourceId)?.split('.').at(-1)??item._id;
export const armorerKind=item=>item?.system?.source?.rules==='2014'?sources[idOf(item)]??null:null;
const level=actor=>Number(actor.classes?.artificer?.system.levels??0);
const active=armor=>!!armor?.system.equipped&&(armor.system.attunement!=='required'||armor.system.attuned);
const smith=actor=>actor.itemTypes.tool.some(i=>i.system.type.baseItem==='smith'&&!i.system.container&&i.system.quantity>0);
const feature=(actor,kind)=>actor.items.find(i=>armorerKind(i)===kind);
export const arcaneArmor=actor=>actor.items.find(i=>i.effects.some(e=>e.active&&e.getFlag(ID,'armorerArmor')?.owner===actor.uuid));
const armorEffect=armor=>armor?.effects.find(e=>e.active&&e.getFlag(ID,'armorerArmor'));
const record=actor=>armorEffect(arcaneArmor(actor))?.getFlag(ID,'armorerArmor');
const linked=(actor,armor,role)=>actor.items.find(i=>i.getFlag(ID,'armorerPart')?.armor===armor.uuid&&i.getFlag(ID,'armorerPart')?.role===role);
export const armorerModel=actor=>active(arcaneArmor(actor))?record(actor)?.model:null;
export const armorerPart=(item,actor=item.actor)=>!!actor&&!!feature(actor,'modifications')&&level(actor)>=9&&!!arcaneArmor(actor)&&(item.uuid===arcaneArmor(actor).uuid||item.getFlag(ID,'armorerPart')?.armor===arcaneArmor(actor).uuid&&['boots','helm','weapon'].includes(item.getFlag(ID,'armorerPart').role));
export const armorerExtraInfusions=actor=>feature(actor,'modifications')&&level(actor)>=9&&arcaneArmor(actor)?2:0;
export const armorerInfusionCapacity=(actor,effects,base)=>base+Math.min(armorerExtraInfusions(actor),effects.filter(e=>armorerPart(e.parent,actor)).length);
export const firstOrdinaryInfusion=(actor,effects)=>Math.max(0,effects.findIndex(e=>!armorerPart(e.parent,actor)));

/** Adapt only the exact installed Tasha sources. Other activities remain intact. */
export function adaptArmorerData(source){
 const kind=armorerKind(source);if(!kind)return;
 source.flags??={};source.flags[ID]??={};source.flags[ID].mechanics={...source.flags[ID].mechanics,native:true,armorer:kind};
 const activities=Object.values(source.system.activities??{}).filter(a=>a._id==='dnd5eactivity000'||a.flags?.[ID]?.armorerNative);
 for(const a of activities){a.flags??={};a.flags[ID]??={};a.flags[ID].armorerNative=true;}
 if(kind==='armor')for(const [id,name,cost,operation] of [['nfArmorDon000000','Надеть магический доспех','action','don'],['nfArmorDoff00000','Снять магический доспех','action','doff'],['nfArmorHelm00000','Сложить / раскрыть шлем','bonus','helmet']]){
  source.system.activities[id]??={_id:id,type:'utility',name,activation:{type:cost,override:true},consumption:{targets:[],spellSlot:false},range:{units:'self',override:true},target:{override:true,affects:{type:'self'},template:{},prompt:false},flags:{[ID]:{armorerUtility:operation}}};
  source.system.activities[id].flags[ID].independentActivity=true;
 }
 if(['armor','model'].includes(kind))for(const a of activities)if(a.type==='enchant'){
  a.activation={...a.activation,type:kind==='armor'?'action':'special',value:kind==='armor'?1:0,override:true};a.consumption={...a.consumption,targets:[],spellSlot:false};
  a.range={units:'self',override:true};a.target={override:true,affects:{type:'object',count:'1'},template:{},prompt:true};a.restrictions={...a.restrictions,allowMagical:true,type:'equipment'};
  if(kind==='model')for(const p of a.effects??[]){
   p.riders??={};const ids=(p.riders.item??[]).map(u=>u.split('.').at(-1)),model=ids.includes('hbXXrbjxoZEOYZ6i')?'guardian':ids.includes('1tE1xBh8s8hi4qeU')?'infiltrator':null,effect=source.effects?.find(e=>e._id===p._id);
   if(model&&effect){effect.flags??={};effect.flags[ID]??={};effect.flags[ID].armorerModelName=model;}
   p.riders.item=(p.riders.item??[]).filter(u=>!Object.hasOwn(sources,u.split('.').at(-1)));
  }
 }
 if(['armor','model'].includes(kind))for(const e of source.effects??[])if(e.type==='enchantment'){e.system.magical=false;for(const c of e.system.changes??[])if(c.key==='system.strength')c.value=0;}
 if(kind==='modifications')for(const e of source.effects??[])e.system.changes=e.system.changes.filter(c=>!(c.key==='system.scale.artificer.infusions'&&Number(c.value)===2));
 if(kind==='dampening'){
  source.effects??=[];
  if(!source.effects.some(e=>e.system?.changes?.some(c=>['flags.midi-qol.advantage.skill.ste','system.skills.ste.roll.mode'].includes(c.key))))source.effects.push({_id:'nfArmorStealth00',name:source.name,type:'base',transfer:true,system:{changes:[{key:'system.skills.ste.roll.mode',value:1,type:'add',phase:'initial'}]}});
  for(const e of source.effects)for(const c of e.system.changes??[])if(c.key==='flags.midi-qol.advantage.skill.ste'){c.key='system.skills.ste.roll.mode';c.value=1;c.type='add';}
 }
 if(kind==='guardian')source.flags[ID].mechanics.hitEffect={goaded:true,expiry:'sourceStart',seconds:6,replaceNative:true};
 if(['guardian','infiltrator'].includes(kind))for(const a of activities)if(a.type==='attack'){
  a.effects=[];
  // `abilities` is derived in dnd5e 6. Keep the persisted per-use choice;
  // registerWeaponAbilities adds the model's legal alternatives at preparation.
  if(!['int',kind==='guardian'?'str':'dex'].includes(a.attack.ability))a.attack.ability='';
  delete a.attack.abilities;
 }
 for(const a of activities)if(['defense','perfected','guardian','infiltrator'].includes(kind))a.consumption={...a.consumption,spellSlot:false};
 if(kind==='perfected')for(const a of activities)if(a.type==='save'){a.range={override:true,units:'ft',value:'30'};a.target={override:true,affects:{type:'creature',count:'1'},template:{},prompt:true};a.save={...a.save,ability:['str'],dc:{calculation:'int',formula:''}};a.damage={...a.damage,parts:[],onSave:'none'};}
}
export function validateArmorerActivity(a,{endOfTurn=false}={}){
 const kind=armorerKind(a.item);if(!kind)return;
 if(!a.flags?.[ID]?.armorerNative&&!a.flags?.[ID]?.armorerUtility)return;
 if(level(a.actor)<(['perfected'].includes(kind)?15:3))throw Error('Недостаточный уровень изобретателя для способности Бронника.');
 if(a.flags?.[ID]?.armorerUtility){if(!arcaneArmor(a.actor))throw Error('Сначала создайте магический доспех.');return;}
 if(['armor','model'].includes(kind)){if(!smith(a.actor))throw Error('Нужны инструменты кузнеца в инвентаре.');return;}
 if(['guardian','defense','infiltrator','perfected'].includes(kind)){
  const model=armorerModel(a.actor),required=kind==='infiltrator'?'infiltrator':'guardian';
  if(model!==required)throw Error('Нужна надетая подходящая модель магического доспеха.');
 }
 if(kind==='perfected'&&!endOfTurn)throw Error('Эта реакция предлагается, когда другое существо заканчивает ход в пределах 30 футов.');
 if(kind==='guardian'){
  const occupied=a.actor.items.filter(i=>i.type==='weapon'&&i.system.equipped&&!i.getFlag(ID,'armorerPart')&&!i.getFlag(ID,'propulsion')&&i.system.type.value!=='natural'&&i.system.identifier!=='unarmed-strike').reduce((n,i)=>n+(i.system.properties.has('two')?2:1),0)+Number(!!a.actor.system.attributes.ac.equippedShield);
  const grapples=canvas.scene.tokens.filter(t=>t.actor?.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.grapple&&e.getFlag(ID,'sourceActor')===a.actor.uuid)).length;
  if(occupied+grapples+carriedCannonHands(a.actor)>=2)throw Error('Для громовой перчатки нужна свободная рука.');
 }
}
export function armorerTargetError(a,item){
 const kind=armorerKind(a.item);if(!['armor','model'].includes(kind)||!a.flags?.[ID]?.armorerNative)return null;
 if(item.actor?.uuid!==a.actor.uuid||item.type!=='equipment'||!['light','medium','heavy'].includes(item.system.type?.value))return 'Выберите свой доспех.';
 if(kind==='armor'&&!item.system.equipped)return 'Сначала наденьте этот доспех.';
 if(kind==='armor'&&item.uuid===arcaneArmor(a.actor)?.uuid)return 'Этот доспех уже является вашим магическим доспехом.';
 if(kind==='model'){
  if(item.uuid!==arcaneArmor(a.actor)?.uuid)return 'Сначала превратите этот доспех в магический доспех Бронника.';
  if(combatFor(a.actor))return 'Модель доспеха меняется после отдыха вне боя.';
  const previous=record(a.actor);if(previous.model&&previous.changedRest===(a.actor.getFlag(ID,'armorerRest')??0))return 'Изменить модель снова можно после короткого или долгого отдыха.';
 }
 return null;
}
export async function armorerRest(actor){if(feature(actor,'model'))await actor.setFlag(ID,'armorerRest',(actor.getFlag(ID,'armorerRest')??0)+1);}

function nativeModel(a,profileId){
 return a.item.effects.get(profileId)?.getFlag(ID,'armorerModelName')??null;
}
async function ensureRider(actor,armor,effect,sourceId,role){
 let item=linked(actor,armor,role);if(item)return item;
 const source=await fromUuid(uuid(sourceId));if(!source)throw Error('Не найден родной предмет модели доспеха.');
 const data=game.items.fromCompendium(source);delete data._id;data.flags??={};data.flags[ID]??={};data.flags[ID].armorerPart={armor:armor.uuid,role};data.flags.dnd5e??={};data.flags.dnd5e.dependentOn=effect.uuid;data.system.equipped=true;
 [item]=await actor.createEmbeddedDocuments('Item',[data]);return item;
}
async function modelWeapon(actor,armor,effect,model){
 const sourceId=model==='guardian'?'bKmcVu6kJcKQeyLP':'mtEULk5Qnjkwemgz',original=await fromUuid(uuid(sourceId));if(!original)throw Error('Не найдено родное оружие модели доспеха.');
 let item=linked(actor,armor,'weapon');if(!item)return ensureRider(actor,armor,effect,sourceId,'weapon');
 if(armorerKind(item)===model)return item;
 const data=game.items.fromCompendium(original);adaptArmorerData(data);const source=Object.values(data.system.activities).find(a=>a.type==='attack'&&a.flags?.[ID]?.armorerNative),current=item.system.activities.find(a=>a.type==='attack'&&a.flags?.[ID]?.armorerNative);
 if(!source||!current)throw Error('Не удалось сохранить родную атаку при смене модели доспеха.');
 const mechanics={...item.getFlag(ID,'mechanics'),native:true,armorer:model};
 if(model==='guardian')mechanics.hitEffect={goaded:true,expiry:'sourceStart',seconds:6,replaceNative:true};else if(mechanics.hitEffect?.goaded)delete mechanics.hitEffect;
 const patch={name:data.name,img:data.img,'_stats.compendiumSource':uuid(sourceId),[`flags.${ID}.mechanics`]:foundry.utils.diffObject(item.getFlag(ID,'mechanics')??{},mechanics,{deletionKeys:true,bidirectional:true})};
 for(const key of ['type','damage','range','properties'])patch['system.'+key]=data.system[key];
 patch[`system.activities.${current.id}`]={...source,_id:current.id,effects:[]};await item.update(patch);return item;
}
async function ensureParts(actor,armor,effect){
 if(!armorerExtraInfusions(actor))return;
 for(const [role,name] of [['boots','Сапоги'],['helm','Шлем']])if(!linked(actor,armor,role))await actor.createEmbeddedDocuments('Item',[{name:`${name} · ${armor.name}`,img:armor.img,type:'equipment',system:{type:{value:'clothing'},equipped:!!armor.system.equipped,quantity:1,source:{rules:'2014'}},flags:{[ID]:{armorerPart:{armor:armor.uuid,role}},dnd5e:{dependentOn:effect.uuid}}}]);
}
export async function finishArmorerEnchantment(tx,a,effect,armor){
 const kind=armorerKind(a.item);if(!['armor','model'].includes(kind)||!a.flags?.[ID]?.armorerNative)return;
 if(kind==='armor'){
  for(const item of a.actor.items)for(const e of item.effects.filter(e=>e.id!==effect.id&&e.getFlag(ID,'armorerArmor')?.owner===a.actor.uuid))await e.delete();
  await effect.setFlag(ID,'armorerArmor',{owner:a.actor.uuid});await ensureParts(a.actor,armor,effect);return;
 }
 const original=armorEffect(armor),model=nativeModel(a,tx.enchantment.profile);if(!original||!model)throw Error('Не определена родная модель доспеха.');
 await effect.update({[`flags.${ID}.armorerModel`]:{armor:armor.uuid,model},'flags.dnd5e.dependentOn':original.id});
 await modelWeapon(a.actor,armor,original,model);await ensureRider(a.actor,armor,original,'hbXXrbjxoZEOYZ6i','defense');await ensureRider(a.actor,armor,original,'1tE1xBh8s8hi4qeU','dampening');await ensureRider(a.actor,armor,original,'kAYwrxwvQTLxoKJo','steps');
 await original.setFlag(ID,'armorerArmor',{...original.getFlag(ID,'armorerArmor'),model,changedRest:a.actor.getFlag(ID,'armorerRest')??0});await ensureParts(a.actor,armor,original);await reconcileArmorer(a.actor);
}
export async function reconcileArmorer(only){
 if(!isGM()||isRestoring())return;
 for(const actor of only?[only]:actors()){
  const pool=actor.items.find(i=>idOf(i)==='ycGcViEmhGpZrO2N');
  if(pool){const old=pool.getFlag(ID,'armorerUses'),current=pool._source.system.uses.max,base=old&&current===old.applied?old.base:current,extra=armorerExtraInfusions(actor),desired=extra?`(${base}) + ${extra}`:base;
   if(desired!==current)await pool.update({'system.uses.max':desired,[`flags.${ID}.armorerUses`]:extra?{base,applied:desired}:null});
  }
  const armor=arcaneArmor(actor),temp=actor.getFlag(ID,'armorerTemp');
  if(temp&&(!armor||!active(armor)||armor.uuid!==temp.armor)){await actor.update({'system.attributes.hp.temp':0,[`flags.${ID}.-=armorerTemp`]:null},{nativeFlowArmorerTemp:true});}
  if(!armor)continue;const effect=armorEffect(armor),model=record(actor)?.model;
  if(actor.statuses.has('dead')||actor.itemTypes.equipment.some(i=>i.uuid!==armor.uuid&&i.system.equipped&&['light','medium','heavy'].includes(i.system.type.value))){await effect.delete();continue;}
  await ensureParts(actor,armor,effect);
  for(const item of actor.items.filter(i=>i.getFlag(ID,'armorerPart')?.armor===armor.uuid)){
   const role=item.getFlag(ID,'armorerPart').role,enabled=!!armor.system.equipped&&(role==='defense'?model==='guardian':['dampening','steps'].includes(role)?model==='infiltrator':true);
   if(item.system.equipped!==enabled)await item.update({'system.equipped':enabled});
  }
 }
}

export function armorerActivityVisible(a){
 const kind=armorerKind(a.item),model=armorerModel(a.actor);
 const utility=a.flags?.[ID]?.armorerUtility,armor=arcaneArmor(a.actor);if(utility)return !!armor&&(utility==='don'?!armor.system.equipped:!!armor.system.equipped);
 if(['guardian','defense'].includes(kind))return model==='guardian';
 if(kind==='infiltrator')return model==='infiltrator';
 if(kind==='perfected')return false; // Offered at the precise end-of-turn trigger.
 return true;
}
/** Defensive Field explicitly replaces prior temporary HP. Other sources
 * retain native maximum/non-stacking behavior and relinquish this ownership. */
export function prepareArmorerTempHP(actor,_amount,updates,options){
 const a=options.nativeFlowSource&&fromUuidSync(options.nativeFlowSource,{strict:false});
 if(armorerKind(a?.item)!=='defense'||a.actor.uuid!==actor.uuid){if(a?.type==='heal'&&a.healing?.types.has('temphp')&&actor.getFlag(ID,'armorerTemp')&&updates['system.attributes.hp.temp']>=actor.system.attributes.hp.temp)updates[`flags.${ID}.-=armorerTemp`]=null;return;}
 updates['system.attributes.hp.temp']=level(actor);
 updates[`flags.${ID}.armorerTemp`]={armor:arcaneArmor(actor).uuid};
}
export async function resolveArmorerUtility(tx,a){
 const operation=a.flags?.[ID]?.armorerUtility;if(!operation)return false;
 const armor=arcaneArmor(a.actor);if(!armor)throw Error('Магический доспех больше не существует.');
 if(operation==='helmet'){await armor.setFlag(ID,'armorerHelmetFolded',!armor.getFlag(ID,'armorerHelmetFolded'));tx.results.push({name:armor.name,outcome:armor.getFlag(ID,'armorerHelmetFolded')?'Шлем сложен':'Шлем раскрыт'});return true;}
 if(operation==='don'&&a.actor.itemTypes.equipment.some(i=>i.uuid!==armor.uuid&&i.system.equipped&&['light','medium','heavy'].includes(i.system.type.value)))throw Error('Сначала снимите другой доспех.');
 await armor.update({'system.equipped':operation==='don'});await reconcileArmorer(a.actor);tx.results.push({name:armor.name,outcome:operation==='don'?'Доспех надет':'Доспех снят'});return true;
}
export function trackArmorerTempHP(actor,changes,options){
 if(!actor.getFlag(ID,'armorerTemp')||options.nativeFlowRestore||options.nativeFlowArmorerTemp)return;
 const expanded=foundry.utils.expandObject(changes),value=expanded.system?.attributes?.hp?.temp;
 if(expanded.flags?.[ID]?.armorerTemp)return;
 if(value!==undefined&&(Number(value)>actor.system.attributes.hp.temp||Number(value)<=0))foundry.utils.setProperty(changes,`flags.${ID}.-=armorerTemp`,null);
}
export async function armorerBonusDamage(tx,key,a,attack,{choose,roll,damageParts}){
 if(armorerKind(a.item)!=='infiltrator'||armorerModel(a.actor)!=='infiltrator')return [];
 const combat=combatFor(a.actor),stamp=combat?`${combat.id}:${combat.round}:${combat.turn}`:tx.id;
 if(combat&&!onTurn(a.actor)||a.actor.getFlag(ID,'armorerLightning')===stamp)return [];
 if(!await choose(tx,'armorer-lightning:'+key,a.actor,'Генератор молний',[{id:'extra',name:'Добавить 1d6 урона молнией',img:a.item.img,detail:'Один раз в свой ход'}]))return [];
 const rolls=await roll(tx,'damage:'+key+':armorer-lightning',{actor:a.actor.uuid,kind:'formula',formula:attack.critical?'2d6':'1d6',type:'lightning',label:'Генератор молний'});
 await a.actor.setFlag(ID,'armorerLightning',stamp);return damageParts(rolls);
}
export function armorerAttackOptions(a,target){
 return {advantage:target.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.armorerNextAttack),disadvantage:a.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.armorerLuminous&&e.getFlag(ID,'sourceActor')===target.actor.uuid)};
}
export async function consumeArmorerNextAttack(target){
 const effects=target.actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.armorerNextAttack);
 for(const effect of effects)await effect.update({[`flags.${ID}.recipe.armorerNextAttack`]:false});
 return effects.length>0;
}
export async function armorerHit(tx,a,target,outcome,{applyEffects}){
 const kind=armorerKind(a.item);
 if(kind==='guardian')await applyEffects(a,tx,[target.actor],{extra:{goaded:true,expiry:'sourceStart',seconds:6,replaceNative:true}});
 if(kind==='infiltrator'&&outcome.applied>0&&level(a.actor)>=15&&feature(a.actor,'perfected'))await applyEffects(a,tx,[target.actor],{extra:{featureSource:feature(a.actor,'perfected').uuid,armorerLuminous:true,armorerNextAttack:true,tokenDimLight:5,expiry:'sourceStart',seconds:6,replaceNative:true}});
}
export function perfectedArmorerCandidates(target){
 if(!target?.actor||['grg'].includes(target.actor.system.traits.size))return [];
 return canvas.scene.tokens.filter(t=>t.actor&&t.actor.uuid!==target.actor.uuid&&armorerModel(t.actor)==='guardian'&&level(t.actor)>=15&&!incapacitated(t.actor)&&canSpend(t.actor,'reaction')&&distanceAt(t,target)<=convertRange(30)+.01&&visible(t,target))
  .map(t=>feature(t.actor,'perfected')?.system.activities.find(a=>a.type==='save'&&a.flags?.[ID]?.armorerNative)).filter(a=>a?.canUse);
}
/** A pull can stop before another token; it never places the target inside an
 * occupied space. The caller still uses the shared displacement/area path. */
export function armorerVacantPull(target,destination){
 const size=canvas.scene.grid.size,dx=destination.x-target.x,dy=destination.y-target.y,n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/(size/10)));
 for(let step=n;step>0;step--){const at={...destination,x:target.x+dx*step/n,y:target.y+dy*step/n};
  const occupied=canvas.scene.tokens.some(t=>t.id!==target.id&&t.actor&&Math.abs((t.elevation??0)-(at.elevation??0))<canvas.scene.grid.distance&&at.x<t.x+t.width*size-.01&&at.x+target.width*size>t.x+.01&&at.y<t.y+t.height*size-.01&&at.y+target.height*size>t.y+.01);
  if(!occupied)return at;
 }
 return {...destination,x:target.x,y:target.y};
}
