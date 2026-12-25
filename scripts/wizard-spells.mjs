import {ID} from './rules.mjs';
import {guardSnapshot,capture,fingerprint,turn,combatFor,actors,isRestoring} from './state.mjs';
import {rpc,owner,isGM} from './transport.mjs';
import {wizardBookSpell} from './wizard-rest.mjs';
import {phantasmalOptions,phantasmalLinked} from './wizard-illusion.mjs';

const sources={MF05vGbl2rrV3vfq:'mastery',JfFfHTeIszx1hNRx:'mastery',JloiuoXflTQcylPT:'signature',nUrZDi6QN1YjwAr6:'signature'};
const sourceId=item=>(item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??item.flags?.[ID]?.laaruSource)?.split('.').at(-1)??item.id??item._id;
export const wizardFreeKind=item=>sources[sourceId(item)]??null;
const legacy=item=>item.system.source.rules==='2014';
const requiredLevel=kind=>kind==='mastery'?18:20;
const active=feature=>!feature.getFlag(ID,'formStored')&&Number(feature.actor?.classes?.wizard?.system.levels)>=requiredLevel(wizardFreeKind(feature));
const selection=feature=>feature.getFlag(ID,'wizardSpells')??[];
const paymentId=slot=>slot===0?'nfWizardFree0001':'nfWizardFree0002';
const roleLevel=(kind,slot)=>kind==='signature'?3:slot+1;
const utility=(id,name)=>({_id:id,name,type:'utility',activation:{type:'special'},range:{units:'self'},target:{affects:{type:'self'},prompt:false},consumption:{targets:[],spellSlot:false,scaling:{allowed:false}},effects:[]});

export function adaptWizardSpells(source){
 const kind=wizardFreeKind(source);if(!kind||source.flags?.[ID]?.wizardFreeAdapter===1)return;
 const s=source.system;s.activities??={};
 const config=utility('nfWizardConfig01','Выбрать заклинания');config.flags={[ID]:{wizardSpellSelection:true}};s.activities[config._id]=config;
 for(let slot=0;slot<2;slot++){
  const a=utility(paymentId(slot),`${source.name} · заклинание ${slot+1}`);a.flags={[ID]:{wizardFreePayment:slot}};
  if(kind==='signature'){a.uses={max:'1',spent:0,recovery:[{period:'sr',type:'recoverAll'}]};a.consumption.targets=[{type:'activityUses',target:'',value:'1',scaling:{}}];}
  s.activities[a._id]=a;
 }
 // The legacy source incorrectly shared one use across both signature spells.
 if(kind==='signature')s.uses={max:'',spent:0,recovery:[]};
 source.flags??={};source.flags[ID]??={};source.flags[ID].wizardFreeAdapter=1;
 source.flags[ID].mechanics={native:true,activityId:config._id,...source.flags[ID].mechanics};
}
function eligible(feature,spell,slot){
 const kind=wizardFreeKind(feature);return !!spell&&wizardBookSpell(spell)&&spell.actor===feature.actor&&spell.system.level===roleLevel(kind,slot)&&(kind!=='mastery'||legacy(feature)||spell.system.activities.some(a=>a.activation.type==='action'&&!['forward','cast'].includes(a.type)));
}
export function wizardFreeOptions(a){
 const phantasmal=a?.item?phantasmalOptions(a):[];
 if(!a?.item||!wizardBookSpell(a.item)||Number(a.item.system.prepared)<1)return phantasmal;
 return phantasmal.concat(a.actor.items.contents.flatMap(feature=>{
  if(!wizardFreeKind(feature)||!active(feature))return [];
  return selection(feature).flatMap(({slot,spell})=>{
   const payment=feature.system.activities.get(paymentId(slot));
   if(spell!==a.item.id||!eligible(feature,a.item,slot)||!payment||wizardFreeKind(feature)==='signature'&&!payment.uses.value)return [];
   return [{feature,payment,slot,name:feature.name,kind:wizardFreeKind(feature)}];
  });
 }));
}
export const wizardFreeUsage=(a,option)=>a._prepareUsageConfig({nativeFlowWizardFree:option.payment.uuid,cause:{activity:option.payment.relativeUUID,resources:option.kind!=='mastery'},scaling:0,consume:{action:false,spellSlot:false},create:false});
export function validateWizardFree(a,usage={}){
 if(a.item.getFlag(ID,'readyRelease')||a.item.getFlag(ID,'slowCompletion'))return; // Their original cast has already paid; engine validates the held transaction.
 const tagged=usage.nativeFlowWizardFree,linked=a.getLinkedActivity?.(usage.cause?.activity);
 if(a.flags?.[ID]?.wizardFreePayment!==undefined)throw Error('Это использование выбирается при сотворении соответствующего заклинания.');
 if(!tagged&&linked?.flags?.[ID]?.wizardFreePayment===undefined&&linked?.flags?.[ID]?.phantasmalPayment===undefined)return;
 const option=wizardFreeOptions(a).find(o=>o.payment.uuid===(tagged??linked?.uuid));
 if(!option||linked?.uuid!==option.payment.uuid||Number(usage.scaling??0)!==0||option.kind!=='mastery'&&(usage.cause?.resources!==true||usage.consume===false))throw Error('Бесплатное применение этого заклинания недоступно. Для повышения уровня нужна ячейка.');
}
/** Use the native linked-consumption path: the spell remains the actor's own
 * book entry; independent Signature uses live on the owning feature activity. */
export async function draftWizardFree(a,usage={}){
 const options=wizardFreeOptions(a);if(!options.length){if(usage.nativeFlowWizardFree)validateWizardFree(a,usage);return usage;}
 if(usage.nativeFlowWizardFree){const option=options.find(o=>o.payment.uuid===usage.nativeFlowWizardFree);if(!option)throw Error('Бесплатное применение недоступно.');return wizardFreeUsage(a,option);}
 const linked=phantasmalLinked(a);if(linked){const option=options.find(o=>o.payment.uuid===linked.uuid);if(!option)throw Error('Это бесплатное призрачное существо уже призвано до долгого отдыха.');return wizardFreeUsage(a,option);}
 if(usage.cause?.activity)return usage;
 const before=fingerprint(capture([a.actor.uuid])),clock=turn(),choice=await rpc(owner(a.actor),'choose',{actor:a.actor.uuid,title:`${a.item.name} · способ применения`,choices:[...options.map(o=>({id:o.payment.uuid,name:`${o.name} · без ячейки`,img:o.feature.img,detail:`${a.item.system.level}-й уровень${o.kind==='signature'?' · один раз до отдыха':o.kind==='phantasmal'?' · половина хитов · 1/долгий отдых':''}`})),{id:'slot',name:'Обычное применение',detail:'Выбрать ячейку, в том числе повышенного уровня'}]});
 if(before!==fingerprint(capture([a.actor.uuid]))||clock!==turn())throw Error('Персонаж изменился во время выбора способа применения.');
 if(choice==null||choice===false||choice==='skip')return null;if(choice==='slot')return usage;
 const option=options.find(o=>o.payment.uuid===choice);if(!option)throw Error('Неизвестный способ применения.');return wizardFreeUsage(a,option);
}
async function guardChoose(tx,key,feature,title,choices,choose){
 const before=guardSnapshot(tx),clock=turn(),value=await choose(tx,key,feature.actor,title,choices);
 if(before!==fingerprint(capture(tx.scope))||clock!==turn()){const error=Error('Персонаж изменился во время выбора заклинаний.');error.nativeFlowConflict=true;throw error;}return value;
}
async function installPreparation(feature,selected){
 const actor=feature.actor,always=wizardFreeKind(feature)==='signature'||!legacy(feature);
 for(const spell of actor.itemTypes.spell){
  const old=spell.effects.filter(e=>e.getFlag(ID,'wizardPreparation')?.feature===feature.uuid),wanted=always&&selected.some(s=>s.spell===spell.id);
  if(old.length&&!wanted)await spell.deleteEmbeddedDocuments('ActiveEffect',old.map(e=>e.id));
  if(wanted&&!old.length)await spell.createEmbeddedDocuments('ActiveEffect',[{name:feature.name,img:feature.img,type:'enchantment',transfer:true,system:{origin:{item:feature.uuid},magical:false,changes:[{key:'system.prepared',value:2,type:'override',phase:'initial',priority:50}]},flags:{[ID]:{wizardPreparation:{feature:feature.uuid}}}}]);
 }
}
export async function configureWizardSpells(tx,a,{choose}){
 if(!a.flags?.[ID]?.wizardSpellSelection)return false;
 const feature=a.item,kind=wizardFreeKind(feature);if(!kind||!active(feature))throw Error(`Нужен ${requiredLevel(kind)}-й уровень волшебника.`);
 if(combatFor(a.actor))throw Error('Выберите заклинания вне боя.');
 const old=selection(feature),valid=old.filter(s=>eligible(feature,a.actor.items.get(s.spell),s.slot));let slots=[0,1].filter(slot=>!valid.some(s=>s.slot===slot));
 if(!slots.length){
  if(kind==='signature')throw Error('Фирменные заклинания уже выбраны. Их независимые применения восстанавливаются после отдыха.');
  if(legacy(feature)){
   const yes=await guardChoose(tx,'wizard:mastery:study',feature,'Мастерство заклинаний · изучение 8 часов',[{id:'studied',name:'Изучение завершено',detail:'Заменить одно или оба освоенных заклинания после 8 часов изучения'}],choose);if(!yes)return true;slots=[0,1];
  }else{
   if(!feature.getFlag(ID,'wizardReplacement'))throw Error('Заменить одно освоенное заклинание можно после долгого отдыха.');
   const slot=await guardChoose(tx,'wizard:mastery:replace',feature,'Заменить одно освоенное заклинание',valid.map(s=>({id:String(s.slot),name:a.actor.items.get(s.spell).name,img:a.actor.items.get(s.spell).img})),choose);if(slot==null)return true;slots=[Number(slot)];
  }
 }
 let next=valid.filter(s=>!slots.includes(s.slot));
 for(const slot of slots){
  const spells=a.actor.itemTypes.spell.filter(s=>eligible(feature,s,slot)&&!next.some(p=>p.spell===s.id));if(!spells.length)throw Error(`В книге нет подходящего заклинания ${roleLevel(kind,slot)}-го уровня.`);
  const chosen=await guardChoose(tx,`wizard:select:${slot}`,feature,`${feature.name} · ${roleLevel(kind,slot)}-й уровень`,spells.map(s=>({id:s.id,name:s.name,img:s.img})),choose);if(!chosen)return true;next.push({slot,spell:chosen});
 }
 await feature.setFlag(ID,'wizardSpells',next);if(!legacy(feature)&&kind==='mastery'&&valid.length===2)await feature.unsetFlag(ID,'wizardReplacement');
 await installPreparation(feature,next);tx.results.push({name:a.actor.name,outcome:`Выбрано: ${next.map(s=>a.actor.items.get(s.spell).name).join(', ')}`});return true;
}
export async function wizardFreeRest(actor,result){
 if(!result.longRest)return;
 for(const feature of actor.items)if(wizardFreeKind(feature)==='mastery'&&!legacy(feature)&&active(feature)&&selection(feature).length===2)await feature.setFlag(ID,'wizardReplacement',true);
}
export async function reconcileWizardPreparation(){
 if(!isGM()||isRestoring())return;
 for(const actor of actors())for(const spell of actor.itemTypes.spell){
  const stale=spell.effects.filter(e=>{const link=e.getFlag(ID,'wizardPreparation');if(!link)return false;const feature=fromUuidSync(link.feature,{strict:false});return !feature||!active(feature)||!selection(feature).some(s=>s.spell===spell.id);});
  if(stale.length)await spell.deleteEmbeddedDocuments('ActiveEffect',stale.map(e=>e.id));
 }
}
