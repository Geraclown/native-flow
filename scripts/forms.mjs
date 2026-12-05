import {ID} from './rules.mjs';
import {spellEffectOrigin} from './library.mjs';
import {actors,capture,captureActor,restore,clone,isRestoring} from './state.mjs';

const tokenFields=['name','width','height','texture','sight','detectionModes','alpha','lockRotation','ring'];
const actorAppearance=actor=>Object.fromEntries(['name','img','prototypeToken'].map(k=>[k,clone(actor._source[k])]));
export const formState=actor=>actor?.getFlag(ID,'form');
export function formStack(actor){const result=[],seen=new Set();let form=formState(actor);while(form&&!seen.has(form.marker)){seen.add(form.marker);result.push(form);form=form.original?.data.flags?.[ID]?.form;}return result;}
export const formTokenAppearance=token=>Object.fromEntries(tokenFields.map(k=>[k,clone(token._source[k])]));
function enrich(entry,actor){
 entry.appearance=actorAppearance(actor);
 for(const token of entry.tokens??[]){const doc=fromUuidSync(token.uuid,{strict:false});if(doc)token.appearance=formTokenAppearance(doc);}
 return entry;
}
function journalAppearance(tx,actor){
 for(const field of ['before','paid','checkpoint'])for(const entry of tx[field]??[])if(entry.uuid===actor.uuid)enrich(entry,actor);
}
export function polymorphLimit(actor){return Math.max(0,Number(actor.type==='npc'?actor.system.details.cr:actor.system.details.level)||0);}
export function legacyPolymorphImmune(actor){
 const subtype=String(actor.system.details.type?.subtype??'').toLocaleLowerCase();
 return actor.system.attributes.hp.value<=0||actor.getFlag(ID,'shapechanger')===true||actor.items.some(i=>i.system.identifier==='shapechanger')||/(?:^|[,;\s])(shapechanger|перев[её]ртыш)(?:$|[,;\s])/.test(subtype);
}
export function validatePolymorphForm(actor,form){
 if(form?.documentName!=='Actor'||form.type!=='npc'||form.system.details.type?.value!=='beast')throw new Error('Для Превращения выберите родной блок характеристик зверя.');
 if(Number(form.system.details.cr)>polymorphLimit(actor))throw new Error('Опасность зверя превышает уровень или опасность цели.');
}
export async function selectPolymorphForm({actor,limit}){
 if(!fromUuidSync(actor)?.isOwner)throw new Error('Нет прав на выбор формы.');
 return dnd5e.applications.CompendiumBrowser.selectOne({filters:{locked:{documentClass:'Actor',types:new Set(['npc']),additional:{cr:{max:limit},type:{beast:1}}}}});
}
function transformationSettings(edition){
 return new dnd5e.dataModels.settings.TransformationSetting({
  effects:['otherOrigin','origin','spell'],keep:edition==='2024'?['hp','type']:[],merge:[],other:[],spellLists:[],
  tempFormula:edition==='2024'?'@source.attributes.hp.max':'',transformTokens:false
 });
}
/** Use the native 6.0.6 transformation builder without creating world documents.
 * A document-local Actor subclass captures the native create result in memory.
 * The native algorithm sees the original UUID, so effect-origin filtering remains
 * correct for linked and unlinked actors. No global method is replaced. */
async function buildNativeForm(actor,form,edition){
 let generated;const NativeActor=CONFIG.Actor.documentClass,uuid=actor.uuid;
 class FormProjection extends NativeActor {
  get uuid(){return uuid;}
  get isToken(){return false;}
  get sheet(){return null;}
  static async create(data){generated=new NativeActor(data);return generated;}
 }
 const host=new FormProjection(actor.toObject());
 await NativeActor.prototype.transformInto.call(host,form,transformationSettings(edition),{renderSheet:false});
 if(!generated)throw new Error('dnd5e не подготовил выбранную форму.');
 return generated.toObject();
}
export async function applyPolymorph(tx,{activity,targetToken,formActor,edition='2014',seconds=3600,concentration=null,keepTempHP=false}){
 const actor=targetToken.actor;if(!actor||!game.user.isGM)throw new Error('Превращение применяет активный мастер.');
 validatePolymorphForm(actor,formActor);
 journalAppearance(tx,actor);const original=enrich(captureActor(actor),actor),rendered=actor.sheet?.rendered;
 const data=await buildNativeForm(actor,formActor,edition),marker=foundry.utils.randomID();
 // Deleting an Item ends native concentration on it. Keep those origin Items
 // inactive in the new form so existing concentration/effect UUIDs remain valid.
 const retained=new Set([...(actor.concentration?.items??[])].map(i=>i.id));
 for(const item of original.data.items)if(retained.has(item._id)&&!data.items.some(i=>i._id===item._id)){
  const copy=clone(item);copy.flags??={};copy.flags[ID]??={};copy.flags[ID].formStored=true;for(const e of copy.effects??[])e.disabled=true;data.items.push(copy);
 }
 const flags=data.flags??={};flags.dnd5e??={};for(const key of ['originalActor','previousActorIds','isPolymorphed','transformOptions'])delete flags.dnd5e[key];
 const nativeEffects=new Set((data.effects??[]).map(e=>e._id)),originalEffectIds=new Set(original.data.effects.map(e=>e._id)),suppressed={};
 // Suppressed features remain as disabled documents so duration/concentration
 // cleanup can remove them while transformed, without reviving expired buffs.
 for(const effect of original.data.effects)if(!nativeEffects.has(effect._id)){
  const copy=clone(effect);suppressed[copy._id]=!!copy.disabled;copy.disabled=true;data.effects.push(copy);
 }
 const record={marker,original,edition,started:game.time.worldTime,seconds,concentration:concentration?.uuid??concentration,sourceActor:activity.actor.uuid,source:activity.item.uuid,
  nativeEffects:[...nativeEffects].filter(id=>!originalEffectIds.has(id)),suppressed,tempOwned:edition==='2024'&&!keepTempHP,form:formActor.uuid};
 flags[ID]??={};flags[ID].form=record;
 if(edition==='2014'||keepTempHP)data.system.attributes.hp.temp=original.data.system.attributes.hp.temp??0;
 // A new native Actor has defaulted missing fields. Preserve those defaults,
 // rather than overlaying beast data onto class statistics piecemeal.
 const snapshot={uuid:actor.uuid,data:{system:data.system,flags,items:data.items,effects:data.effects},appearance:{name:data.name,img:data.img,prototypeToken:data.prototypeToken},tokens:original.tokens.map(saved=>{
  const appearance=clone(saved.appearance);for(const key of tokenFields)if(data.prototypeToken?.[key]!==undefined)appearance[key]=clone(data.prototypeToken[key]);appearance.name=data.name;
  return {...saved,appearance};
 })};
 await restore([snapshot]);
 await actor.createEmbeddedDocuments('ActiveEffect',[{_id:marker,name:`${activity.item.name} · ${formActor.name}`,img:formActor.img,type:'base',system:{changes:[]},start:ActiveEffect.implementation.getEffectStart(),duration:{value:seconds,units:'seconds',expiry:'turnEnd'},flags:{[ID]:{managed:true,spellOrigin:spellEffectOrigin(activity),formMarker:true,sourceActor:activity.actor.uuid,source:activity.item.uuid,concentration:record.concentration,started:record.started,seconds}}}],{keepId:true});
 if(rendered)actor.sheet?.render(true);
 return {actor:actor.uuid,form:formActor.uuid,marker};
}
export async function revertPolymorph(actor,{overflow=0}={}){
 const record=formState(actor);if(!record)return false;
 const snapshot=clone(record.original),hp=actor.system.attributes.hp,flags=clone(actor.flags),oldForm=snapshot.data.flags?.[ID]?.form;
 flags[ID]??={};if(oldForm)flags[ID].form=oldForm;else delete flags[ID].form;
 snapshot.data.flags=flags;
 snapshot.data.system.spells=clone(actor._source.system.spells);
 snapshot.data.system.attributes.hp.value=record.edition==='2024'?hp.value:Math.max(0,snapshot.data.system.attributes.hp.value-overflow);
 snapshot.data.system.attributes.hp.temp=record.edition==='2024'&&record.tempOwned?0:hp.temp;
 snapshot.data.effects=actor.effects.filter(e=>e.id!==record.marker&&!record.nativeEffects.includes(e.id)).map(e=>{
  const data=e.toObject();if(Object.hasOwn(record.suppressed,data._id))data.disabled=record.suppressed[data._id];return data;
 });
 // Expiration/reversion changes appearance, never the position reached in this form.
 for(const saved of snapshot.tokens??[]){const token=fromUuidSync(saved.uuid,{strict:false});if(token)for(const key of ['x','y','elevation','hidden','light','movementHistory'])saved[key]=clone(token._source[key]);}
 await restore([snapshot]);
 if(record.concentration&&!actors().some(a=>formStack(a).some(f=>f.concentration===record.concentration))){const effect=fromUuidSync(record.concentration,{strict:false});if(effect)await effect.delete();}
 return true;
}
export async function reconcilePolymorph(actor){
 if(isRestoring())return;
 const visited=new Set();while(true){
  const form=formState(actor);if(!form)return;const marker=actor.effects.get(form.marker);
  if(visited.has(form.marker))throw new Error('Повторная ссылка формы: восстановление требует проверки мастера.');visited.add(form.marker);
  const expired=!marker||marker.disabled||form.seconds&&game.time.worldTime-form.started>=form.seconds||form.concentration&&!fromUuidSync(form.concentration,{strict:false});
  const empty=form.edition==='2024'?!(actor.system.attributes.hp.temp>0):!(actor.system.attributes.hp.value>0);
  if(!expired&&!empty&&!actor.statuses.has('dead'))return;
  await revertPolymorph(actor);
 }
}
export async function reconcileAllPolymorphs(){for(const actor of actors())await reconcilePolymorph(actor);}

const nativeDamagePending=new WeakSet();
export const polymorphDamagePending=actor=>nativeDamagePending.has(actor);
export function trackPolymorphTemporaryHP(actor,changes,options){
 const form=formState(actor);if(!form||form.edition!=='2024'||options.nativeFlowRestore)return;
 const value=changes['system.attributes.hp.temp']??foundry.utils.getProperty(changes,'system.attributes.hp.temp');
 if(Number(value)>actor.system.attributes.hp.temp)foundry.utils.setProperty(changes,`flags.${ID}.form.tempOwned`,false);
}
/** Native chat/sheet damage also reverts a form, through the existing GM queue.
 * Managed engine damage keeps its own damage/concentration journal and never
 * enters this RPC path (or recursively enqueues within an active engine job). */
export function registerNativePolymorphDamage({isExecuting,rpc,gm}){
 const ActorClass=CONFIG.Actor.documentClass,native=ActorClass.prototype.applyDamage;
 ActorClass.prototype.applyDamage=async function(damages,options={}){
  if(!formState(this)||isExecuting()||isRestoring())return native.call(this,damages,options);
  let applied=false;
  const before=Hooks.on('dnd5e.preApplyDamage',(actor,amount,updates,supplied)=>{
   if(actor!==this||supplied!==options)return;preparePolymorphDamage(actor,amount,updates,options);
   if(options.nativeFlowFormDamage)nativeDamagePending.add(actor);
  });
  const after=Hooks.on('dnd5e.applyDamage',(actor,_amount,supplied)=>{if(actor===this&&supplied===options)applied=true;});
  let result;
  try{result=await native.call(this,damages,options);}finally{Hooks.off('dnd5e.preApplyDamage',before);Hooks.off('dnd5e.applyDamage',after);nativeDamagePending.delete(this);}
  if(applied&&options.nativeFlowFormDamage){
   const response=await rpc(gm(),'polymorph-native-damage',{actor:this.uuid,change:options.nativeFlowFormDamage});
   if(response?.mortalityContext)options.nativeFlowMortalityContext=response.mortalityContext;
   if(response?.dc){const rolls=await this.rollConcentration({target:response.dc},{configure:game.settings.get(ID,'manualRolls')},{create:true});if(rolls?.[0]?.total<response.dc)await this.endConcentration();}
  }
  return result;
 };
}

/** Record damage before the native HP clamp discards excess damage. Keeping the
 * exhausted 2014 form at one HP until immediate reversion prevents a spurious
 * unconscious/dead transition and concentration loss on the temporary body. */
export function preparePolymorphDamage(actor,amount,updates,options){
 const form=formState(actor);if(!form||!(amount>0))return;
 const before=clone(actor.system.attributes.hp);before.temp=Number(before.temp)||0;
 if(form.edition==='2014'&&updates['system.attributes.hp.value']===0){
  options.nativeFlowFormDamage={marker:form.marker,before,overflow:Math.max(0,amount-before.value-(before.temp||0)),amount};
  updates['system.attributes.hp.value']=1;
 }else if(form.edition==='2024'&&updates['system.attributes.hp.temp']===0)options.nativeFlowFormDamage={marker:form.marker,before,overflow:0,amount};
}
export async function finishPolymorphDamage(actor,options){
 const change=options?.nativeFlowFormDamage,form=formState(actor);if(!change||!form||change.marker!==form.marker)return null;
 const priorOriginalHP=form.original.data.system.attributes.hp.value;
 await revertPolymorph(actor,{overflow:change.overflow});
 let mortality=form.edition==='2014'?{before:{value:priorOriginalHP,temp:0},amount:change.overflow}:{before:change.before,amount:change.amount};
 let applied=form.edition==='2014'?change.before.value+Math.max(0,(change.before.temp||0)-(actor.system.attributes.hp.temp||0))+Math.min(priorOriginalHP,change.overflow):Math.max(0,change.before.value-actor.system.attributes.hp.value)+Math.max(0,(change.before.temp||0)-(actor.system.attributes.hp.temp||0));
 // If a second polymorph was underneath, excess damage can exhaust that body too.
 let excess=change.overflow,exhaustedHP=priorOriginalHP;const visited=new Set([change.marker]);
 while(formState(actor)?.edition==='2014'&&actor.system.attributes.hp.value<=0){
  const next=formState(actor);if(visited.has(next.marker))break;visited.add(next.marker);
  excess=Math.max(0,excess-exhaustedHP);const originalHP=next.original.data.system.attributes.hp.value;await revertPolymorph(actor,{overflow:excess});applied+=Math.min(originalHP,excess);exhaustedHP=originalHP;mortality={before:{value:originalHP,temp:0},amount:excess};
 }
 return {applied,temp:(actor.system.attributes.hp.temp||0)-(change.before.temp||0),mortality};
}
