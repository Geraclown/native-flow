import {ID} from './rules.mjs';
import {equipped} from './library.mjs';
import {artificerInfusions} from './artificer-data.mjs';
import {clone,combatFor,onTurn,isRestoring} from './state.mjs';
import {rpc,gm} from './transport.mjs';
import {convertRange,distanceAt} from './opportunity.mjs';

const keys={tdtAfb8kT9efRSca:'mind',DNilpEtroglRsacn:'radiant',qfdtlA7AM8DBMHGU:'repulsion',Oo05tiJtVOM8HSwZ:'strength',bfVo1wIjPO6p5qIq:'boots',OuU1bnymBUK8A0qm:'refuel'};
const rules={mind:{max:4,recovery:'1d4'},radiant:{max:4,recovery:'1d4'},repulsion:{max:4,recovery:'1d4'},strength:{max:6,recovery:'1d6'},refuel:{max:1}};
const sourceId=s=>(s._stats?.compendiumSource??s.flags?.[ID]?.laaruSource??s.flags?.dnd5e?.sourceId)?.split('.').at(-1)??s._id;
/** Remove only obsolete item-wide fields from audited enchantment profiles.
 * Modern uses belong to the added activity, not the underlying weapon's pool. */
export function adaptInfusionPowers(source){
 const id=sourceId(source);if(!artificerInfusions[id])return;
 if(id==='SEIlfNRQg5yDWBOO'&&!Object.values(source.system.activities??{}).some(a=>a.type==='enchant')){
  // This exact installed source contains an incomplete activity with no type.
  // Restore a native Enchant activity from its existing effect documents.
  const enchantment=source.effects?.find(e=>e.type==='enchantment');
  if(enchantment){source.system.activities??={};const old=source.system.activities.dnd5eactivity000??{};source.system.activities.dnd5eactivity000={...old,_id:'dnd5eactivity000',type:'enchant',activation:{type:'special',value:0,override:true},range:{units:'touch',override:true},target:{override:true,affects:{type:'object',count:'1'},template:{},prompt:true},consumption:{targets:old.consumption?.targets??[{type:'itemUses',target:'Compendium.laaru-dnd5-hw.classfeatures.Item.ycGcViEmhGpZrO2N',value:'1',scaling:{}}],spellSlot:false},enchant:{self:false},restrictions:{allowMagical:false,type:'equipment',categories:[],properties:[]},effects:[{_id:enchantment._id,level:{min:null,max:null},riders:{item:[],effect:[],activity:[]}}]};}
 }
 if(keys[id])for(const effect of source.effects??[])if(effect.type==='enchantment')effect.system.changes=effect.system.changes.filter(c=>!c.key.startsWith('system.activation.')&&!c.key.startsWith('system.uses.')&&c.key!=='');
 if(id==='DNilpEtroglRsacn')for(const a of Object.values(source.system.activities??{}))if(a.type==='enchant')for(const effect of a.effects??[])if(effect.riders?.item)effect.riders.item=effect.riders.item.filter(u=>!u.endsWith('.p1NEaQ6Rvw6A7fxi'));
 if(id==='SEIlfNRQg5yDWBOO')for(const e of source.effects??[]){if(e.type==='base'&&e.system.changes.some(c=>c.key==='system.attributes.movement.walk'&&Number(c.value)===5))e.transfer=true;if(e.type==='enchantment')for(const c of e.system.changes)if(c.key==='system.attunement'&&Number(c.value)===1)c.value='required';}
 if(id==='SEIlfNRQg5yDWBOO'){
  const movement=source.effects?.find(e=>e.type==='base'&&e.system.changes.some(c=>c.key==='system.attributes.movement.walk'&&Number(c.value)===5));
  for(const a of Object.values(source.system.activities??{}))if(a.type==='enchant')for(const e of a.effects??[]){e.riders??={};e.riders.effect??=[];if(movement&&!e.riders.effect.includes(movement._id))e.riders.effect.push(movement._id);e.riders.item??=[];if(!e.riders.item.some(u=>u.endsWith('.aZyJGBJdD5wD9IqP')))e.riders.item.push('Compendium.laaru-dnd5-hw.classfeatures.Item.aZyJGBJdD5wD9IqP');}
  source.flags??={};source.flags.dnd5e??={};source.flags.dnd5e.riders??={};
  source.flags.dnd5e.riders.effect=[...new Set([...(source.flags.dnd5e.riders.effect??[]),...Object.values(source.system.activities??{}).filter(a=>a.type==='enchant').flatMap(a=>(a.effects??[]).flatMap(e=>e.riders?.effect??[]))])];
 }
 if(id==='x7FMA2qGBo4kqvZP'){
  // All ten native profiles omit the magical item property. dnd5e's
  // EnchantmentTemplate.prepareDerivedData then clears required attunement,
  // after its initial suppression has already withheld the resistance rider.
  for(const effect of source.effects??[]){
   effect.system.magical=true;
   if(effect.type==='enchantment'&&!effect.system.changes.some(c=>c.key==='system.properties'&&c.value==='mgc'))effect.system.changes.push({key:'system.properties',value:'mgc',type:'add',phase:'initial',priority:20});
  }
  source.flags??={};source.flags.dnd5e??={};source.flags.dnd5e.riders??={};
  source.flags.dnd5e.riders.effect=[...new Set([...(source.flags.dnd5e.riders.effect??[]),...Object.values(source.system.activities??{}).filter(a=>a.type==='enchant').flatMap(a=>(a.effects??[]).flatMap(e=>e.riders?.effect??[]))])];
 }
}
export function infusionPower(a){return a?.flags?.[ID]?.infusionPower;}
function infusionEffect(item,power){const f=power??item.system.activities.find(a=>infusionPower(a))?.flags[ID].infusionPower;return f&&item.effects.find(e=>e.active&&e.getFlag(ID,'infusion')&&(e.id===f.effect||f.source&&e.getFlag(ID,'infusion').source===f.source));}
export function powerReady(a){const flag=infusionPower(a);return !!flag&&!!infusionEffect(a.item,flag)&&equipped(a.item)&&!a.item.system.container&&!a.item.getFlag(ID,'dropped');}
export function validateInfusionPower(a){
 if(infusionPower(a)&&!powerReady(a))throw Error('Нужно надеть или держать предмет с действующей инфузией и настроиться, если это требуется.');
 const propulsion=a.item.getFlag(ID,'propulsion');if(!propulsion)return;
 const effect=fromUuidSync(propulsion.effect,{strict:false}),armor=effect?.parent;
 if(!effect?.active||armor?.actor?.uuid!==a.actor.uuid||!equipped(armor))throw Error('Нужно надеть движимый магией доспех и настроиться на него.');
 const held=a.actor.items.filter(i=>i.type==='weapon'&&equipped(i)&&!i.getFlag(ID,'propulsion')&&i.system.identifier!=='unarmed-strike'&&i.system.type.value!=='natural').reduce((n,i)=>n+(i.system.properties.has('two')?2:1),0)+Number(!!a.actor.system.attributes.ac.equippedShield);
 const grapples=canvas.scene.tokens.filter(t=>t.actor?.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.grapple&&e.getFlag(ID,'sourceActor')===a.actor.uuid)).length;
 if(held+grapples>=2)throw Error('Для атаки перчаткой нужна свободная рука.');
}
const findPower=(item,kind)=>item.system.activities?.find(a=>infusionPower(a)?.kind===kind&&powerReady(a));
export function infusionEvents(item,p){
 const radiant=findPower(item,'radiant'),repulsion=findPower(item,'repulsion'),strength=findPower(item,'strength'),mind=findPower(item,'mind');
 const events={...p.events};
 if(radiant)events.incomingHit={trigger:'incomingHit',cost:'reaction',activityId:radiant.id,retaliateSave:true,attackerImmuneCondition:'blinded',infusion:true};
 if(repulsion)events.incomingHit={trigger:'incomingHit',cost:'reaction',activityId:repulsion.id,rider:{weapon:true,melee:true},infusionPush:15,infusion:true};
 if(strength)events.infusionStrength={cost:'special',activityId:strength.id,infusion:true};
 if(mind)events.infusionMind={cost:'reaction',activityId:mind.id,infusion:true};
 return Object.keys(events).length?{...p,events,native:true}:p;
}
export function infusionD20Rule(item,spec){
 const mind=findPower(item,'mind');if(mind&&spec.kind==='concentration'&&(spec.config?.ability??item.actor.system.attributes.concentration?.ability??'con')==='con'&&Number.isFinite(spec.config?.target))return {kinds:['save'],self:'only',failedOnly:true,setSuccess:true,cost:'reaction',trigger:'infusionMind',activityId:mind.id};
 const strength=findPower(item,'strength'),ability=spec.config?.ability??item.actor.system.skills?.[spec.config?.skill]?.ability;
 if(strength&&['save','check'].includes(spec.kind)&&ability==='str')return {kinds:['save','check'],self:'only',formula:String(item.actor.system.abilities.int.mod),cost:'special',trigger:'infusionStrength',activityId:strength.id};
 return null;
}
function activity(name,kind,effect,{type='utility',cost='special',max=null,recovery,dc}={}){
 const id=foundry.utils.randomID(),record=effect.getFlag(ID,'infusion'),owner=fromUuidSync(record.owner),power={kind,effect:effect.id,source:record.source,creator:record.owner,modifier:owner.system.abilities.int.mod};
 const a={_id:id,name,type,activation:{type:cost,override:true},range:{override:true,units:kind==='radiant'?'any':'self'},target:{override:true,affects:{type:kind==='radiant'?'creature':'self',count:'1'},template:{},prompt:false},consumption:{targets:max?[{type:'activityUses',target:'',value:'1',scaling:{}}]:[],spellSlot:false},uses:{max:max?String(max):'',spent:0,recovery:max?[{period:'dawn',type:recovery?'formula':'recoverAll',...(recovery?{formula:recovery}:{})}]:[]},duration:{override:true,units:'inst'},effects:[],flags:{dnd5e:{dependentOn:effect.id},[ID]:{infusionPower:power,mechanics:{native:true}}}};
 if(type==='save'){a.save={ability:['con'],dc:{calculation:'',formula:String(dc)}};a.damage={parts:[],onSave:'none'};a.flags[ID].mechanics.saveEffect={status:'blinded',expiry:'targetNextEnd',seconds:12,replaceNative:true};}
 return a;
}
export async function installInfusionPowers(a,effect,item){
 if(sourceId(a.item)==='SEIlfNRQg5yDWBOO'){
  // Native createWithContents preserves the explicit enchantment dependency
  // but may omit compendiumSource. Resolve the profile's actual native item,
  // then identify only its linked weapon, never an unrelated inventory entry.
  const native=await fromUuid('Compendium.laaru-dnd5-hw.classfeatures.Item.aZyJGBJdD5wD9IqP');
  for(const rider of item.actor.items.filter(i=>i.getFlag('dnd5e','dependentOn')===effect.uuid&&i.type==='weapon'&&(sourceId(i)==='aZyJGBJdD5wD9IqP'||native&&i.system.identifier===native.system.identifier)))if(rider.getFlag(ID,'propulsion')?.effect!==effect.uuid)await rider.update({'system.equipped':true,[`flags.${ID}.propulsion`]:{effect:effect.uuid}});
  for(const rider of item.effects.filter(e=>e.getFlag('dnd5e','dependentOn')===effect.id&&e.type==='base'&&e.system.changes.some(c=>c.key==='system.attributes.movement.walk')))if(!rider.transfer)await rider.update({transfer:true});
 }
 const kind=keys[sourceId(a.item)];if(!kind)return;
 const old=effect.system.changes.filter(c=>c.key.startsWith('system.activation.')||c.key.startsWith('system.uses.')||c.key==='');
 const migratedSpent=old.some(c=>c.key.startsWith('system.uses.'))?Number(item.system.uses?.spent)||0:0;
 if(old.length)await effect.update({'system.changes':effect.system.changes.filter(c=>!old.includes(c)).map(c=>c.toObject?.()??clone(c))});
 if(item.system.activities.some(x=>infusionPower(x)?.effect===effect.id||infusionPower(x)?.source===effect.getFlag(ID,'infusion').source))return;
 const data=[];
 if(kind==='radiant'){
  data.push(activity('Ослепить атакующего','radiant',effect,{type:'save',cost:'reaction',...rules.radiant,dc:a.actor.system.abilities.int.dc}));
  data.push(activity('Включить / погасить свет','radiant-light',effect,{cost:'bonus'}));
 }else data.push(activity({mind:'Сохранить концентрацию',strength:'Сила доспеха',repulsion:'Оттолкнуть атакующего',boots:'Вернуться по извилистому пути',refuel:'Восстановить ячейку'}[kind],kind,effect,{...rules[kind],cost:{mind:'reaction',strength:'special',repulsion:'reaction',boots:'bonus',refuel:'action'}[kind]}));
 for(const a of data)if(a.uses.max)a.uses.spent=Math.min(Number(a.uses.max),migratedSpent);
 await item.update(Object.fromEntries(data.map(a=>[`system.activities.${a._id}`,a])));
 const obsolete=item.actor.items.filter(i=>i.getFlag('dnd5e','dependentOn')===effect.uuid&&sourceId(i)==='p1NEaQ6Rvw6A7fxi');if(obsolete.length)await item.actor.deleteEmbeddedDocuments('Item',obsolete.map(i=>i.id));
}
export function infusionItemLight(actor){
 return actor.items.some(i=>i.system.activities?.some(a=>infusionPower(a)?.kind==='radiant-light'&&powerReady(a)&&infusionPower(a).on))?{bright:30,dim:60}:null;
}
export async function prepareInfusionUsage(tx,a,usage,{choose}){
 const power=infusionPower(a);if(!power)return null;validateInfusionPower(a);
 if(['mind','radiant','repulsion','strength'].includes(power.kind))throw Error('Эта инфузия предлагается в подходящий момент броска или атаки.');
 if(power.kind!=='refuel')return null;
 const options=Object.entries(a.actor.system.spells).map(([id,s])=>({id,level:Number(s.level)||Number(id.replace('spell','')),max:s.max,value:s.value})).filter(s=>s.level>=1&&s.level<=3&&s.max>s.value);
 if(!options.length)throw Error('Нет израсходованной ячейки 1–3-го уровня.');
 const selected=await choose(tx,'infusion-refuel:slot',a.actor,'Восстановить ячейку',options.map(s=>({id:s.id,name:`${s.id==='pact'?'Ячейка договора':'Ячейка'} ${s.level}-го уровня`}))),slot=options.find(s=>s.id===selected);if(!slot)throw Error('Восстановление ячейки отменено.');
 tx.infusionRefuel={slot:slot.id,level:slot.level};const activity=a.item.clone({[`system.activities.${a.id}.consumption.targets`]:[...a.consumption.targets.map(t=>t.toObject()),{type:'attribute',target:`spells.${slot.id}.value`,value:'-1',scaling:{}}]},{keepId:true}).system.activities.get(a.id);
 return {activity,usage:{...usage,consume:{resources:true,spellSlot:false}}};
}
export async function resolveInfusionUtility(tx,a,{teleport}){
 const kind=infusionPower(a)?.kind;if(!kind)return false;validateInfusionPower(a);
 if(kind==='radiant-light'){const power=infusionPower(a),on=!power.on;await a.item.update({[`system.activities.${a.id}.flags.${ID}.infusionPower.on`]:on});tx.results.push({name:a.item.name,outcome:on?'Яркий свет 30 футов · тусклый до 60 футов':'Свет погашен'});return true;}
 if(kind==='refuel'){tx.results.push({name:a.actor.name,outcome:`Восстановлена ячейка ${tx.infusionRefuel.level}-го уровня`});return true;}
 if(kind==='boots'){await teleport(tx,a);return true;}
 return false;
}
export function windingPositionAllowed(token,point){
 if(!combatFor(token.actor)||!onTurn(token.actor))return false;
 const path=token.movementHistory??[],size=canvas.scene.grid.size,at={...point,width:token.width,height:token.height};
 if(!path.length||distanceAt(token,at)>convertRange(15)+.01)return false;
 // Foundry records traversed waypoints, including turn origin. Test the actual
 // path segments, rather than permitting every square inside the radius.
 for(let n=0;n<path.length;n++){
  const a=path[n],b=path[n+1]??a,dx=b.x-a.x,dy=b.y-a.y,dz=(b.elevation??0)-(a.elevation??0),length=dx*dx+dy*dy;
  const t=length?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/length)):0;
  if((b.teleport||CONFIG.Token.movement.actions[b.action]?.teleport)&&t>0&&t<1)continue;
  if(Math.hypot(point.x-a.x-t*dx,point.y-a.y-t*dy)<=size*.05&&Math.abs((point.elevation??0)-(a.elevation??0)-t*dz)<.01)return true;
 }
 return false;
}
export function infusionProneActivity(actor){return actor.items.map(i=>findPower(i,'strength')).find(a=>a?.uses.value>0);}

let pronePrevention;
export function bindInfusionPrevention(fn){pronePrevention=fn;}
export async function guardInfusionStatuses(tx,actor,data){if(data.statuses?.includes('prone')&&pronePrevention&&await pronePrevention(tx,actor))data.statuses=data.statuses.filter(s=>s!=='prone');}
export async function applyInfusionStatus(tx,actor,status){if(status==='prone'&&pronePrevention&&await pronePrevention(tx,actor))return false;return actor.toggleStatusEffect(status,{active:true,nativeFlowInfusionChecked:true});}
export function registerInfusionStatus(){
 const ActorClass=CONFIG.Actor.documentClass,original=ActorClass.prototype.toggleStatusEffect;
 ActorClass.prototype.toggleStatusEffect=async function(status,options={}){
  if(status==='prone'&&!options.nativeFlowInfusionChecked&&!isRestoring()&&options.active!==false&&!this.statuses.has('prone')&&infusionProneActivity(this)){
   if(await rpc(gm(),'infusion-prone-native',{actor:this.uuid}))return null;
  }
  return original.call(this,status,options);
 };
}
export function infusionActivityAdjustment(a){
 if(infusionPower(a)?.kind!=='radiant')return {};
 const owner=fromUuidSync(infusionPower(a).creator,{strict:false});return owner?{[`system.activities.${a.id}.save.dc.formula`]:String(owner.system.abilities.int.dc)}:{};
}
