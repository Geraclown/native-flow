import {bardicRecipe} from './bard-base.mjs';
import {reconcileWizardPreparation} from './wizard-spells.mjs';
import {reconcilePactWeapons} from './pact-blade.mjs';
import {reconcileLevistus} from './tomb.mjs';
import {guardInfusionStatuses} from './infusion-powers.mjs';
import {reconcileSlowCasting} from './slow.mjs';
import {reconcileReady} from './ready.mjs';
import {reconcileAdept,fangElementName} from './talents.mjs';
import {reconcileMounts} from './mounted.mjs';
import {syncManagedSummons} from './summons.mjs';
import {reconcileStoredCaches} from './spell-storing.mjs';
import {reconcileWandCaches} from './wands.mjs';
import {reconcileInfusions,tinkeringLight} from './enchantments.mjs';
import {reconcileCannons} from './artillerist.mjs';
import {ID} from './rules.mjs';
import {reconcilePolymorph} from './forms.mjs';
import {spellEffectOrigin,profile,identifier,activityProfile,edition} from './library.mjs';
import {actors,incapacitated,combatFor,onTurn,clone,deleteEffects,updateEffects,isRestoring} from './state.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {rollRulePath,areaContains} from './conditions.mjs';
import {normalizeLegacyTraitChange,applicationChanges} from './compatibility.mjs';
export const change=(key,value,type='add')=>({_id:foundry.utils.randomID(),key,value:String(value),type});
export function durationSeconds(duration){
 const units={second:1,seconds:1,round:6,rounds:6,minute:60,minutes:60,hour:3600,hours:3600,day:86400,days:86400};
 return Number(duration?.value)*units[duration?.units]||null;
}
async function reconcileStacks(actor){
 const groups=new Map();
 for(const e of actor.effects){const f=e.flags[ID];if(!f?.key||!f.managed||e.disabled&&!f.stackSuppressed)continue;const list=groups.get(f.key)??[];list.push(e);groups.set(f.key,list);}
 const updates=[];
 for(const list of groups.values()){
  const winner=[...list].sort((a,b)=>(b.flags[ID].level??0)-(a.flags[ID].level??0)||(b.flags[ID].started??0)-(a.flags[ID].started??0)||list.indexOf(b)-list.indexOf(a))[0];
  for(const e of list){const suppressed=e!==winner;if(e.disabled!==suppressed||!!e.flags[ID].stackSuppressed!==suppressed)updates.push({_id:e.id,disabled:suppressed,[`flags.${ID}.stackSuppressed`]:suppressed});}
 }
 if(updates.length)await updateEffects(actor,updates);
}
export function normalize(changes=[]){
 return changes.flatMap(original=>{
  const c=normalizeLegacyTraitChange(original);
  if(c.key.startsWith('flags.midi-qol.')){const path=c.key.slice('flags.midi-qol.'.length);return rollRulePath(path)?[{...c,key:`flags.${ID}.rollRules.${path}`}]:[];}
  const all=c.key.match(/^system\.rolls\.(attack|damage)\.bonus$/);
  if(all||c.key==='system.bonuses.All-Attacks')return ['mwak','rwak','msak','rsak'].map(kind=>({...c,_id:foundry.utils.randomID(),key:`system.bonuses.${kind}.${all?.[1]??'attack'}`}));
  const kind=c.key.match(/^system\.rolls\.(attack|damage)\.(mwak|rwak|msak|rsak)\.bonus$/);
  if(kind)return [{...c,key:`system.bonuses.${kind[2]}.${kind[1]}`}];
  const target={'system.rolls.ability.save.bonus':'system.bonuses.abilities.save','system.attributes.concentration.roll.bonus':'system.attributes.concentration.bonuses.save','system.attributes.ac.calcs':'system.attributes.ac.calc'}[c.key];
  return [{...c,key:target??c.key,...(target==='system.attributes.ac.calc'?{type:'override'}:{})}];
 });
}
export async function applyEffects(a,tx,targets,{extra,concentration,saved=false}={}){
 const p=activityProfile(a),recipe=saved?{}:{...p.effect,...extra},native=extra?.featureSource?[]:(a.applicableEffects??[]).filter(e=>!saved||e.onSave).map(e=>e.effect).filter(e=>e&&!e.getFlag(ID,'foreignAura'));
 bardicRecipe(a,recipe);
  if(p.steedGlare)recipe.expiryActor=a.actor.getFlag(ID,'steed')?.owner;
 const effectSource=extra?.featureSource&&fromUuidSync(extra.featureSource,{strict:false})||a.item;
 const level=(Number(a.item.system.level)||0)+(Number(a.item.getFlag('dnd5e','scaling'))||0);
 if(recipe.hpBonus){const data=a.getRollData();data.item={...data.item,level};recipe.hpBonusValue=Roll.safeEval(Roll.replaceFormulaData(recipe.hpBonus,data,{missing:0}));}
 if(recipe.periodic){recipe.periodic={...recipe.periodic,dc:recipe.periodic.dc??a.save?.dc.value??a.item.system.activities.contents.find(x=>x.type==='save')?.save.dc.value??a.actor.system.attributes.spell.dc};if(recipe.periodic.formula)recipe.periodic.formula=CONFIG.Dice.BasicRoll.replaceFormulaData(recipe.periodic.formula,a.getRollData(),{missing:0});}
 if(recipe.breakAction)recipe.breakAction={...recipe.breakAction,dc:recipe.breakAction.dc??a.save?.dc.value??a.item.system.activities.contents.find(x=>x.type==='save')?.save.dc.value??a.actor.system.attributes.spell.dc};
 const ownsNumeric=recipe.replaceNative||recipe.acBonus||recipe.acFormula||recipe.bonuses||recipe.rider||recipe.rage||recipe.absorb||recipe.hpBonus;
 const templates=ownsNumeric||!native.length&&Object.keys(recipe).length?[{name:effectSource.name,img:effectSource.img,type:'base',system:{changes:[]},statuses:[]}]:native.map(e=>e.toObject());
 const results=[];
 for(const actor of new Map(targets.map(t=>[t.uuid,t])).values()){
  if(recipe.rage&&actor.concentration?.effects.size)await actor.endConcentration();
  if(recipe.unarmored&&actor.system.attributes.ac.equippedArmor)throw new Error('На цели надета броня: доспехи мага не применяются.');
  for(let i=0;i<templates.length;i++){
   const data=clone(templates[i]);delete data._id;delete data._stats;
   if(recipe.status)data.statuses=[...new Set([...(data.statuses??[]),recipe.status])];
   await guardInfusionStatuses(tx,actor,data);
   data.system??={};data.system.changes??=[];
   if(recipe.outlined)data.system.changes=data.system.changes.filter(c=>!(c.key==='system.traits.ci.value'&&c.value==='invisible'));
   if(recipe.blur)data.system.changes=data.system.changes.filter(c=>c.key!==`flags.${ID}.rollRules.grants.disadvantage.attack.all`);
   if(recipe.ebonVampire)data.system.changes.push(change('system.attributes.hp.tempmax',10));
   if(recipe.ebonWinter)for(const m of Object.keys(CONFIG.DND5E.movementTypes))if(actor.system.attributes.movement[m]>10)data.system.changes.push(change('system.attributes.movement.'+m,10,'downgrade'));
   if(recipe.hpBonusValue)data.system.changes.push(change('system.attributes.hp.tempmax',recipe.hpBonusValue));
   for(const [path,value] of Object.entries(recipe.rollRules??{}))if(rollRulePath(path))data.system.changes.push(change(`flags.${ID}.rollRules.${path}`,value,'override'));
   for(const type of recipe.vulnerabilities??[])data.system.changes.push(change('system.traits.dv.value',type));
   if(recipe.size)data.system.changes.push(change('system.traits.size',recipe.size,'override'));
   // Both the legacy flat calculation and a numeric dnd5e 6 override skip
   // ac.bonus. Apply the modifier only once, after the derived AC is set.
   if(recipe.acBonus)data.system.changes.push((actor.system.attributes.ac.calc==='flat'||Number.isFinite(actor.system.attributes.ac.override))
    ?{...change('system.attributes.ac.value',recipe.acBonus),phase:'final'}
    :change('system.attributes.ac.bonus',recipe.acBonus));
   if(recipe.concentrationBonus)data.system.changes.push(change('system.attributes.concentration.roll.bonus',recipe.concentrationBonus));
   if(recipe.acFormula)data.system.changes.push(change('system.attributes.ac.calcs','mage'));
   for(const [kind,value] of Object.entries(recipe.bonuses??{}))data.system.changes.push(change(kind==='save'?'system.rolls.ability.save.bonus':`system.rolls.${kind}.bonus`,value));
   if(recipe.absorb)for(const type of recipe.types??[])data.system.changes.push(change('system.traits.dr.value',type));
   if(recipe.rage)for(const type of ['bludgeoning','piercing','slashing'])data.system.changes.push(change('system.traits.dr.value',type));
   for(const type of recipe.resistances??[])data.system.changes.push(change('system.traits.dr.value',type));
   for(const status of recipe.immunities??[])data.system.changes.push(change('system.traits.ci.value',status));
   if(recipe.unarmedFire)data.name=effectSource.name+' · '+fangElementName(recipe.fangElement);
   if(recipe.adeptIce){data.name='Сковывающий лёд Раймы';data.img=a.img;}
   if(recipe.adeptIce)data.system.changes.push({...change('system.attributes.movement.multiplier',0,'multiply'),phase:'initial'});
   if(recipe.speedMultiplier)data.system.changes.push({...change('system.attributes.movement.multiplier',recipe.speedMultiplier,'multiply'),phase:'initial'});
   for(const [ability,value] of Object.entries(recipe.saveBonuses??{}))data.system.changes.push(change(`system.abilities.${ability}.save.roll.bonus`,value));
   if(recipe.movementBonus)data.system.changes.push(change('system.attributes.movement.bonus',recipe.movementBonus));
   if(recipe.speedBonus)data.system.changes.push(change('system.attributes.movement.walk',recipe.speedBonus));
   for(const [sense,value] of Object.entries(recipe.senses??{}))if(Object.hasOwn(CONFIG.DND5E.senses,sense))data.system.changes.push({...change(`system.attributes.senses.ranges.${sense}`,value,'upgrade'),phase:'initial'});
   if(recipe.flightWalk)data.system.changes.push(change('system.attributes.movement.fly',actor.system.attributes.movement.walk,'upgrade'));
   if(recipe.flight)data.system.changes.push(change('system.attributes.movement.fly',recipe.flight,'upgrade'));
   if(recipe.hover)data.system.changes.push(change('system.attributes.movement.hover',true,'override'));
   for(const [kind,value] of Object.entries(recipe.movement??{}))data.system.changes.push(change(`system.attributes.movement.${kind}`,value,'override'));
   if(recipe.coverHalf)data.statuses=[...new Set([...(data.statuses??[]),'coverHalf'])];
   data.system.changes=applicationChanges(normalize(data.system.changes),a,actor);
   data.system.origin={activity:a.uuid,effect:concentration?.uuid,message:tx?.message?.uuid};
   data.origin=effectSource.uuid;data.disabled=false;data.transfer=false;data.start=ActiveEffect.implementation.getEffectStart();
   data.duration=recipe.grapple?{value:null,units:'',expiry:null}:recipe.expiry&&combatFor(a.actor)?{value:null,units:'rounds',expiry:recipe.expiry}:a.duration?.getEffectData?.()??data.duration??{};
   if(recipe.seconds&&!recipe.expiry)data.duration={value:recipe.seconds,units:'seconds',expiry:'turnStart'};
   else if(!data.duration.units&&recipe.seconds)data.duration={value:recipe.seconds,units:'seconds',expiry:'turnStart'};
   // Banishment owns its return/promotion deadline, so native duration deletion
   // must not race the decision to return a creature or leave it on its home plane.
   // The turn handler retires Fangs. A second native expiry can try to update
   // the embedded effect after it has already been removed.
   if(recipe.banishment||recipe.unarmedFire&&combatFor(a.actor))data.duration={value:null,units:'',expiry:null};
   const key=`${identifier(effectSource)||effectSource.uuid}:${i}`+(recipe.adeptIce?':ice':'')+(recipe.ebonRotAura?':aura':'');
   data.flags={...data.flags,[ID]:{managed:true,key,spellOrigin:effectSource===a.item?spellEffectOrigin(a):undefined,source:effectSource.uuid,sourceActor:a.actor.uuid,transaction:tx?.id,concentration:concentration?.uuid,recipe,metamagic:clone(a.item.getFlag(ID,'metamagic')),level,started:game.time.worldTime,seconds:recipe.seconds,sourceTurn:game.combat?`${game.combat.round}:${game.combat.turn}`:null},dnd5e:{...data.flags?.dnd5e,dependentOn:concentration?.uuid,scaling:a.item.getFlag('dnd5e','scaling')??0}};
   if(recipe.rage){const recent=actor.getFlag(ID,'rageRecent'),combat=combatFor(actor),qualified=recent&&(combat?recent.combat===combat.id:!recent.combat&&game.time.worldTime-recent.time<=6);data.flags[ID].rageState={ownEnds:0,expiresAfterEnds:combat&&onTurn(actor)?2:1,maintained:!!qualified,lastEnd:null,deadlineTime:game.time.worldTime+12};}
   // Replace a reapplication from the same source, retain other casters so their
   // effect resumes when the stronger/newer source ends.
   const existing=actor.effects.filter(e=>e.getFlag(ID,'key')===key&&e.getFlag(ID,'source')===effectSource.uuid);
   if(existing.length)await deleteEffects(actor,existing.map(e=>e.id));
   const [effect]=await actor.createEmbeddedDocuments('ActiveEffect',[data]);if(effect)results.push(effect.uuid);
  }
  await reconcileStacks(actor);
  await reconcileHitPoints(actor);
 }
 return results;
}
export function recipes(actor){return actor.effects.filter(e=>e.active&&e.getFlag(ID,'managed')).map(e=>({effect:e,...e.getFlag(ID,'recipe')}));}
const banishmentEnds=new Map();
export async function applyBanishment(a,tx,target,{concentration,foreign=false,permanentAfter=false,permanent=false}={}){
 if(target.actor.getFlag(ID,'banishment'))throw new Error('Цель уже отсутствует на этом плане.');
 const actor=target.actor,tokens=canvas.scene.tokens.filter(t=>t.actor?.uuid===actor.uuid).map(t=>({uuid:t.uuid,x:t._source.x,y:t._source.y,elevation:t._source.elevation,hidden:t._source.hidden}));
 const links=await applyEffects(a,tx,[actor],{concentration:permanent?undefined:concentration,extra:{replaceNative:true,banishment:true,...(!foreign&&!actor.system.traits.ci.value.has('incapacitated')?{status:'incapacitated'}:{}),seconds:null}});
 const effect=links[0];if(!effect)throw new Error('Не удалось создать эффект Изгнания.');
 await actor.setFlag(ID,'banishment',{effect,template:fromUuidSync(effect).toObject(),scene:target.parent.id,concentration:permanent?null:concentration?.uuid,started:game.time.worldTime,endsAt:game.time.worldTime+(durationSeconds(a.duration)||60),permanentAt:game.time.worldTime+60,permanentAfter,permanent,foreign,tokens});
 for(const saved of tokens){const token=fromUuidSync(saved.uuid,{strict:false});if(token&&!token.hidden)await token.update({hidden:true},{nativeFlowBanishment:true});}
 return effect;
}
/** Record the event clock, even when reconciliation waits behind another action. */
export function recordBanishmentEnd(effect,at=game.time.worldTime){
 if(isRestoring())return;
 if(actors().some(actor=>{const state=actor.getFlag(ID,'banishment');return state&&[state.effect,state.concentration].includes(effect.uuid);}))banishmentEnds.set(effect.uuid,at);
}
function returnPosition(token,saved){
 const scene=token.parent,size=scene.grid.size,width=token.width*size,height=token.height*size,rect=scene.dimensions.sceneRect;
 const others=scene.tokens.filter(t=>t.id!==token.id&&t.actor&&t.actor.getFlag(ID,'banishment')?.scene!==scene.id&&Math.abs((t.elevation??0)-(saved.elevation??0))<scene.grid.distance);
 const vacant=p=>rect.contains(p.x,p.y)&&rect.contains(p.x+width-.01,p.y+height-.01)&&!others.some(t=>p.x<t.x+t.width*size-.01&&p.x+width>t.x+.01&&p.y<t.y+t.height*size-.01&&p.y+height>t.y+.01);
 if(vacant(saved))return {x:saved.x,y:saved.y,elevation:saved.elevation};
 const candidates=[];
 for(let x=rect.x;x+width<=rect.right+.01;x+=size)for(let y=rect.y;y+height<=rect.bottom+.01;y+=size){const p=token.object?.getSnappedPosition({x,y})??{x,y};if(vacant(p))candidates.push(p);}
 const measure=p=>scene===canvas.scene?canvas.grid.measurePath([{x:saved.x,y:saved.y},p]).distance:Math.hypot(p.x-saved.x,p.y-saved.y);
 candidates.sort((a,b)=>measure(a)-measure(b)||Math.hypot(a.x-saved.x,a.y-saved.y)-Math.hypot(b.x-saved.x,b.y-saved.y)||a.y-b.y||a.x-b.x);
 return candidates[0]?{...candidates[0],elevation:saved.elevation}:null;
}
async function reconcileBanishment(actor){
 const state=actor.getFlag(ID,'banishment');if(!state)return;
 const effect=fromUuidSync(state.effect,{strict:false}),conc=state.concentration&&fromUuidSync(state.concentration,{strict:false});
 const ends=[banishmentEnds.get(state.effect),banishmentEnds.get(state.concentration)].filter(Number.isFinite),endedAt=ends.length?Math.min(...ends):state.endedAt;
 const removed=!effect||effect.disabled||endedAt!==undefined,deadline=game.time.worldTime>=state.endsAt;
 const promotion=state.permanentAfter&&game.time.worldTime>=(state.permanentAt??state.endsAt);
 if(!removed&&(state.permanent||!deadline&&!promotion&&(!state.concentration||conc)))return;
 const fullMinute=(endedAt??game.time.worldTime)>=(state.permanentAt??state.endsAt);
 if(!state.permanent&&state.permanentAfter&&fullMinute&&!effect?.disabled){
  const patch={statuses:[],duration:{value:null,units:'',expiry:null},'system.origin.effect':null,[`flags.${ID}.concentration`]:null,'flags.dnd5e.dependentOn':null};
  if(effect)await effect.update(patch);else await actor.createEmbeddedDocuments('ActiveEffect',[foundry.utils.mergeObject(clone(state.template),foundry.utils.expandObject(patch),{inplace:false})],{keepId:true});
  banishmentEnds.delete(state.effect);banishmentEnds.delete(state.concentration);
  const next={...clone(state),permanent:true,concentration:null};delete next.endedAt;await actor.setFlag(ID,'banishment',next);return;
 }
 const returning=[];
 for(const saved of state.tokens){const token=fromUuidSync(saved.uuid,{strict:false});if(!token)continue;const position=returnPosition(token,saved);if(!position){ui.notifications.warn(`Для возвращения ${actor.name} нет свободного места. Освободите место и повторите обновление эффектов.`);return;}returning.push({token,saved,position});}
 if(effect)await deleteEffects(actor,[effect.id],{nativeFlowBanishment:true});
 banishmentEnds.delete(state.effect);banishmentEnds.delete(state.concentration);
 await actor.unsetFlag(ID,'banishment');
 for(const {token,saved,position} of returning)await token.update({...position,hidden:saved.hidden},{nativeFlowBanishment:true,nativeFlowArrival:state.effect,animate:false,isUndo:true});
}
const rageEdition=r=>r.rageEdition??edition(fromUuidSync(r.effect.getFlag(ID,'source'),{strict:false})??{system:{source:{rules:'2014'}}});
const persistentRage=(actor,r)=>actor.items.some(i=>identifier(i)==='persistent-rage'&&edition(i)===rageEdition(r));
const heavyArmor=actor=>actor.system.attributes.ac.equippedArmor?.system.type.value==='heavy';
export function activeRage(actor){return recipes(actor).filter(r=>r.rage);}
export function rageAllowsCasting(actor){return activeRage(actor).length===0;}
export function validateRageAction(actor,action){
 const active=activeRage(actor);if(!active.length)throw new Error('Сначала войдите в ярость.');
 if(!onTurn(actor))throw new Error('Продлить или завершить ярость можно только в свой ход.');
 if(action==='extend-rage'&&!active.some(r=>rageEdition(r)==='2024'))throw new Error('Ярость 2014 не продлевается бонусным действием.');
 if(action==='end-rage'&&!active.some(r=>rageEdition(r)==='2014'))throw new Error('Эта активность относится к Ярости 2014.');
}
// Store upkeep beside the effect so native snapshots, undo and rerolls restore
// it with the original effect. The small recent-event flag also remembers an
// attack made earlier in the turn, before the character entered Rage (2014).
export async function maintainRage(actor,kind,{hostile=false}={}){
 if((kind==='damage'||kind==='attack'&&hostile)&&actor.items.some(i=>profile(i).effect?.rage))await actor.setFlag(ID,'rageRecent',{combat:combatFor(actor)?.id??null,time:game.time.worldTime});
 for(const r of activeRage(actor)){
  const legacy=rageEdition(r)==='2014',qualifies=legacy?kind==='damage'||kind==='attack'&&hostile:onTurn(actor)&&(kind==='extend'||hostile&&['attack','save'].includes(kind));
  if(!qualifies)continue;
  const state={ownEnds:0,expiresAfterEnds:2,maintained:false,...r.effect.getFlag(ID,'rageState')};
  if(legacy)state.maintained=true;
  else {state.expiresAfterEnds=state.ownEnds+(combatFor(actor)?2:1);state.deadlineTime=game.time.worldTime+12;}
  await r.effect.setFlag(ID,'rageState',state);
 }
}
export async function rageAction(actor,action){
 validateRageAction(actor,action);
 if(action==='extend-rage')await maintainRage(actor,'extend');
 else await deleteEffects(actor,activeRage(actor).filter(r=>rageEdition(r)==='2014').map(r=>r.effect.id));
}
export function rageMustEnd(actor,r){
 const legacy=rageEdition(r)==='2014',persistent=persistentRage(actor,r);
 if(actor.statuses.has('unconscious')||actor.statuses.has('dead'))return true;
 if(!legacy&&(heavyArmor(actor)||!persistent&&incapacitated(actor)))return true;
 if(game.time.worldTime-r.effect.getFlag(ID,'started')>=(legacy?60:600))return true;
 const deadline=r.effect.getFlag(ID,'rageState')?.deadlineTime;
 return !legacy&&!persistent&&!combatFor(actor)&&Number.isFinite(deadline)&&game.time.worldTime>=deadline;
}
export async function rageTurnEnd(actor,key){
 for(const r of activeRage(actor)){
  const state={ownEnds:0,expiresAfterEnds:2,maintained:false,...r.effect.getFlag(ID,'rageState')};
  if(state.lastEnd===key)continue;
  state.ownEnds++;state.lastEnd=key;
  const expired=!persistentRage(actor,r)&&(rageEdition(r)==='2014'?!state.maintained:state.ownEnds>=state.expiresAfterEnds);
  if(expired||rageMustEnd(actor,r))await deleteEffects(actor,[r.effect.id]);
  else {state.maintained=false;await r.effect.setFlag(ID,'rageState',state);}
 }
 if(actor.getFlag(ID,'rageRecent'))await actor.unsetFlag(ID,'rageRecent');
}
async function reconcileRageArmor(actor){
 for(const r of activeRage(actor).filter(r=>rageEdition(r)==='2014')){
  const saved=r.effect.getFlag(ID,'rageArmorChanges'),heavy=heavyArmor(actor);
  if(heavy&&!saved){
   const changes=r.effect.system.changes.filter(c=>c.key==='system.traits.dr.value'||[`flags.${ID}.rollRules.advantage.ability.check.str`,`flags.${ID}.rollRules.advantage.ability.save.str`].includes(c.key));
   await r.effect.update({'system.changes':r.effect.system.changes.filter(c=>!changes.includes(c)),[`flags.${ID}.rageArmorChanges`]:clone(changes)});
  }else if(!heavy&&saved)await r.effect.update({'system.changes':[...r.effect.system.changes,...saved],[`flags.${ID}.-=rageArmorChanges`]:null});
 }
}
export function hasActiveSource(actor,id){
 return [...actor.effects,...actor.items.contents.flatMap(i=>i.effects.contents)].some(e=>{
  if(e.disabled||e.duration.expired||e.getFlag(ID,'dependentFeature'))return false;
  const uuid=e.getFlag(ID,'source')??e.system.origin?.activity??e.origin;
  const source=uuid&&fromUuidSync(uuid,{strict:false});return source&&identifier(source.item??source)===id;
 });
}
async function dependentEffects(actor){
 const feature=actor.items.find(i=>profile(i).passive==='elementFlight'),wanted=feature&&hasActiveSource(actor,'elemental-attunement');
 const existing=actor.effects.filter(e=>e.getFlag(ID,'dependentFeature')==='stride-of-the-elements');
 if(!wanted){if(existing.length)await deleteEffects(actor,existing.map(e=>e.id));return;}
 const speed=actor.system.attributes.movement.walk;
 if(existing.length&&existing[0].getFlag(ID,'linkedSpeed')===speed)return;
 if(existing.length)await deleteEffects(actor,existing.map(e=>e.id));
 await actor.createEmbeddedDocuments('ActiveEffect',[{name:feature.name,img:feature.img,type:'base',transfer:false,system:{changes:['fly','swim'].map(k=>change(`system.attributes.movement.${k}`,speed,'upgrade'))},flags:{[ID]:{dependentFeature:'stride-of-the-elements',linkedSpeed:speed}}}]);
}
async function reconcileHitPoints(actor){
 const current=recipes(actor).reduce((sum,r)=>sum+(Number(r.hpBonusValue)||0),0),previous=Number(actor.getFlag(ID,'hpGrant'))||0;
 if(current===previous)return;
 // Source HP is not clamped by preparation after an effect expires. Adjust only
 // the change in the active grant, so recasting cannot repeatedly heal a target.
 const hp=actor.system.attributes.hp,value=Math.max(0,Math.min(hp.effectiveMax??hp.max,(actor._source.system.attributes.hp.value??hp.value)+current-previous));
 await actor.update({'system.attributes.hp.value':value,[`flags.${ID}.hpGrant`]:current});
}
function grappleEnded(rule){
 const source=fromUuidSync(rule.source,{strict:false}),target=fromUuidSync(rule.target,{strict:false});
 return !source||!target||source.parent!==target.parent||distanceAt(source,target)>convertRange(rule.reach)+.01;
}
let reconciliation;
export function reconcileEffects(){if(isRestoring())return Promise.resolve();return reconciliation??=(doReconcileEffects().then(()=>reconcileWizardPreparation()).then(()=>reconcilePactWeapons()).then(()=>reconcileInfusions()).then(()=>reconcileStoredCaches()).then(()=>reconcileWandCaches()).then(()=>syncManagedSummons()).then(()=>reconcileMounts()).finally(()=>{reconciliation=null;}));}
async function doReconcileEffects(){
 await reconcileCannons();
 for(const actor of actors()){
  if(isRestoring())return;
  await reconcilePolymorph(actor);
  await reconcileBanishment(actor);
  await reconcileRageArmor(actor);
  await reconcileSlowCasting(actor);await reconcileReady(actor);await reconcileAdept(actor);
  await dependentEffects(actor);
  const lights=recipes(actor).filter(r=>r.tokenLight||r.tokenDimLight).map(r=>({bright:r.tokenLight??0,dim:r.tokenLight??r.tokenDimLight})),tinkerLight=tinkeringLight(actor);if(tinkerLight)lights.push(tinkerLight);
  let savedLight=actor.getFlag(ID,'wildLight');
  if(lights.length){
   const tokens=canvas.scene.tokens.filter(t=>t.actor?.uuid===actor.uuid),saved=[...(savedLight??[])];for(const token of tokens)if(!saved.some(s=>s.uuid===token.uuid))saved.push({uuid:token.uuid,light:clone(token._source.light)});
   if(!savedLight||saved.length!==savedLight.length){await actor.setFlag(ID,'wildLight',saved);savedLight=saved;}
   for(const token of tokens){const base=savedLight.find(s=>s.uuid===token.uuid).light,bright=Math.max(Number(base.bright)||0,...lights.map(l=>convertRange(l.bright))),dim=Math.max(Number(base.dim)||0,...lights.map(l=>convertRange(l.dim)));if(token._source.light.bright!==bright||token._source.light.dim!==dim)await token.update({'light.bright':bright,'light.dim':dim});}
  }else if(savedLight){for(const saved of savedLight){const t=fromUuidSync(saved.uuid,{strict:false});if(t)await t.update({light:saved.light});}await actor.unsetFlag(ID,'wildLight');}
  for(const item of actor.items.filter(i=>profile(i).requiresUnarmored)){
   const blocked=!!(actor.system.attributes.ac.equippedArmor||actor.system.attributes.ac.equippedShield);
   const changes=item.effects.filter(e=>e.type==='base'&&(blocked&&!e.disabled||!blocked&&e.getFlag(ID,'equipmentSuppressed'))).map(e=>({_id:e.id,disabled:blocked,[`flags.${ID}.equipmentSuppressed`]:blocked}));
   if(changes.length)await updateEffects(item,changes);
  }
  // Native concentration has its own timer (often minutes, not seconds).
  // Deleting it on the same clock update races dnd5e's expiration callback.
  const ended=Array.from(actor.concentration?.effects??[]).filter(e=>{const f=e.getFlag(ID,'concentrationTimer');return f&&!durationSeconds(e.duration)&&game.time.worldTime-f.started>=f.seconds;});
  if(ended.length)await deleteEffects(actor,ended.map(e=>e.id));
  const expired=actor.effects.filter(e=>{
   const f=e.flags[ID];if(!f?.managed)return false;
   // A combat can be deleted without a final turnEnd. Only expire our
   // short actions for that particular combat, including on reconnect.
   const startCombat=e._source.start?.combat;
   if(startCombat&&(f.recipe?.unarmedFire||['disengage','dodge'].includes(f.commonAction))&&!game.combats.has(startCombat))return true;
   // Repair effects left on the sheet by a missed end of turn in older builds.
   // A rest can advance the clock without changing the combat turn.
   if((f.recipe?.unarmedFire||f.commonAction==='disengage')&&f.sourceTurn){
    const combat=combatFor(actor);
    if(combat?.combatant&&(startCombat&&startCombat!==combat.id||f.sourceTurn!==`${combat.round}:${combat.turn}`))return true;
   }
   if(f.recipe?.rage&&rageMustEnd(actor,{effect:e,...f.recipe}))return true;
   // Foundry/dnd5e expire native timed effects themselves. Deleting on the same
   // clock update races dnd5e's asynchronous _onUpdate deletion. Keep our clock
   // fallback only for older records without a native duration.
   const nativeTimed=durationSeconds(e.duration)>0;
   return e.duration.expired&&!nativeTimed||(f.concentration&&!fromUuidSync(f.concentration,{strict:false}))||
    f.recipe?.unarmored&&actor.system.attributes.ac.equippedArmor||
    f.recipe?.grapple&&grappleEnded(f.recipe.grapple)||
    f.recipe?.endOnZeroHP&&actor.system.attributes.hp.value<=0||
    f.recipe?.endOnTargetUnconscious&&(actor.statuses.has('unconscious')||actor.system.attributes.hp.value<=0)||
    f.recipe?.bladesong&&(actor.system.attributes.ac.equippedShield||['medium','heavy'].includes(actor.system.attributes.ac.equippedArmor?.system.type.value))||
    !nativeTimed&&f.seconds&&game.time.worldTime-f.started>=f.seconds||
    f.recipe?.endOnSourceIncapacitated&&incapacitated(fromUuidSync(f.sourceActor,{strict:false}))||f.recipe?.dependsOn&&!hasActiveSource(fromUuidSync(f.sourceActor,{strict:false})??actor,f.recipe.dependsOn);
  });
  if(expired.length)await deleteEffects(actor,expired.map(e=>e.id));
  await reconcileLevistus(actor);await reconcilePolymorph(actor);
  const activeRecipes=recipes(actor),suspended=activeRecipes.flatMap(r=>r.suspendStatuses??[]);
  if(activeRecipes.some(r=>r.revealInvisible||r.outlined))suspended.push('invisible');
  for(const e of actor.effects.filter(e=>e.statuses.size)){
   if([...e.statuses].some(s=>suspended.includes(s))&&!e.disabled)await e.update({disabled:true,[`flags.${ID}.suspendedCondition`]:true});
   else if(e.getFlag(ID,'suspendedCondition')&&![...e.statuses].some(s=>suspended.includes(s)))await e.update({disabled:false,[`flags.${ID}.-=suspendedCondition`]:null});
  }
  await reconcileStacks(actor);
  await reconcileHitPoints(actor);
  if(incapacitated(actor)&&actor.concentration?.effects.size)await actor.endConcentration();
  // Expiry/concentration above can remove the granting effect in this pass.
  // Its dependent action must disappear before this reconciliation resolves.
  const granted=actor.items.filter(i=>{const uuid=i.getFlag(ID,'grantedByEffect');if(!uuid)return false;const effect=fromUuidSync(uuid,{strict:false});return !effect||effect.duration?.expired;});if(granted.length)await actor.deleteEmbeddedDocuments('Item',granted.map(i=>i.id));
 }
}
export async function expireAtTurn(combat,previous){
 const actor=combat.combatant?.actor;if(!actor)return;
 const endedActor=combat.combatants.get(previous?.id)?.actor;
 if(endedActor&&previous?.key)await rageTurnEnd(endedActor,`${combat.id}:${previous.key}`);
 for(const target of actors()){
  const ids=target.effects.filter(e=>{const f=e.flags[ID];return f?.sourceActor===actor.uuid&&f.recipe?.expiry==='sourceStart'&&f.sourceTurn!==`${combat.round}:${combat.turn}`||f?.recipe?.expiry==='targetStart'&&target.uuid===actor.uuid&&f.sourceTurn!==`${combat.round}:${combat.turn}`||f?.recipe?.expiry==='targetNextEnd'&&target.uuid===combat.combatants.get(previous?.id)?.actor?.uuid&&f.sourceTurn!==previous?.key||f?.recipe?.expiry==='sourceEnd'&&f.sourceActor===combat.combatants.get(previous?.id)?.actor?.uuid&&f.sourceTurn===previous?.key||f?.recipe?.expiry==='sourceNextEnd'&&(f.recipe.expiryActor??f.sourceActor)===combat.combatants.get(previous?.id)?.actor?.uuid&&f.sourceTurn!==previous?.key||f?.recipe?.expiry==='currentEnd'&&f.sourceTurn===previous?.key;}).map(e=>e.id);
  if(ids.length)await deleteEffects(target,ids);
 }
 await reconcileEffects();
}
// Count only the save change transferred by this very feature. An unrelated
// bonus with the same value (e.g. a magic item) must continue to stack.
const auraSaveKeys=new Set(['system.bonuses.abilities.save','system.rolls.ability.save.bonus']);
const auraSavePath='system.bonuses.abilities.save';
function currentAura(effect,wanted){
 const f=effect.getFlag(ID,'aura');
 if(!wanted||effect.disabled||wanted.value!==f.value||wanted.source!==f.source)return false;
 if(wanted.aura.coverHalf&&!effect.statuses.has('coverHalf'))return false;
 if(!wanted.aura.saveAbility)return true;
 // A transferred world can still have a managed bonus written to the
 // other dnd5e version's field. Checking the flags alone misses that.
 const changes=effect.system.changes??[],c=changes[0];
 return changes.length===1&&c.key===auraSavePath&&c.type==='add'&&Number(c.value)===wanted.value;
}
function nativeProtection(actor){
 let bonus=0;
 for(const item of actor.items){
  if(identifier(item)!=='aura-of-protection')continue;
  for(const effect of item.effects){
   if(!effect.transfer||!effect.active||effect.type==='auraeffects.aura')continue;
   for(const c of effect.system.changes??[]){
    if(!auraSaveKeys.has(c.key)||c.type!=='add')continue;
    const formula=String(c.value).replace(/\s/g,''),mod=actor.system.abilities.cha.mod;
    if(formula==='@abilities.cha.mod')bonus+=mod;
    else if(['max(@abilities.cha.mod,1)','max(1,@abilities.cha.mod)'].includes(formula))bonus+=Math.max(1,mod);
   }
  }
 }
 return bonus;
}
let auraTask,auraPresence=new Set();
export function syncAuras(){if(!canvas.ready||isRestoring())return Promise.resolve();return auraTask??=(doSyncAuras().finally(()=>{auraTask=null;}));}
async function doSyncAuras(){
 try{
  const allTokens=[...canvas.scene.tokens].filter(t=>t.actor),tokens=allTokens.filter(t=>t.actor.getFlag(ID,'banishment')?.scene!==canvas.scene.id),desired=new Map(),presence=new Set(),zones=new Set();
  for(const source of tokens)for(const recipe of recipes(source.actor).filter(r=>r.coverZone&&!incapacitated(source.actor))){
   const item=fromUuidSync(recipe.effect.getFlag(ID,'source'),{strict:false}),a=item?.system.activities.contents.find(a=>a.activation.type==='action');if(!a)continue;
   const regions=recipe.coverZone.map(d=>{const region=new CONFIG.Region.documentClass(d,{parent:canvas.scene});region.updateShapeConstraints();return region;});
   zones.add(recipe.effect.uuid);
   for(let index=0;index<recipe.coverZone.length;index++){
    const data=recipe.coverZone[index],existing=canvas.scene.regions.find(r=>r.getFlag(ID,'coverZone')===recipe.effect.uuid&&r.getFlag(ID,'index')===index);
    if(!existing)await canvas.scene.createEmbeddedDocuments('Region',[{...clone(data),name:item.name,visibility:CONST.REGION_VISIBILITY.ALWAYS,color:'#5aab67',flags:{[ID]:{coverZone:recipe.effect.uuid,index}}}]);
    else if(JSON.stringify(existing._source.shapes)!==JSON.stringify(new CONFIG.Region.documentClass(data,{parent:canvas.scene})._source.shapes))await existing.update({shapes:data.shapes,elevation:data.elevation});
   }
   for(const target of tokens)if(source.disposition*target.disposition>=0&&areaContains(a,recipe.coverZone,regions,target))desired.set(`${target.actor.uuid}:half-cover`,{actor:target.actor,id:'half-cover',source:item.uuid,aura:{coverHalf:true},value:2});
  }
  const removed=canvas.scene.regions.filter(r=>r.getFlag(ID,'coverZone')&&!zones.has(r.getFlag(ID,'coverZone')));if(removed.length)await canvas.scene.deleteEmbeddedDocuments('Region',removed.map(r=>r.id));
  for(const cannon of tokens){
   const origin=cannon.actor.flags.dnd5e?.summon?.origin,source=origin&&fromUuidSync(origin,{strict:false}),owner=source?.actor;
   const feature=owner?.items.find(i=>profile(i).passive==='cannonCover');
   if(!feature||identifier(source)!=='eldritch-cannon'&&profile(source).artillerist!=='cannon'||incapacitated(cannon.actor)||profile(source).artillerist==='cannon'&&(owner.classes?.artificer?.system.levels??0)<15)continue;
   for(const target of tokens)if(!target.actor.getFlag(ID,'artilleristCannon')&&cannon.disposition*target.disposition>=0&&distanceAt(cannon,target)<=convertRange(10))desired.set(`${target.actor.uuid}:half-cover`,{actor:target.actor,id:'half-cover',source:feature.uuid,aura:{coverHalf:true},value:2});
  }
  for(const source of tokens){if(incapacitated(source.actor))continue;
   for(const item of source.actor.items){let aura=profile(item).aura;if(!aura)continue;
    if(aura.ebonCircle&&!recipes(source.actor).some(r=>r.ebonCircle&&r.effect.getFlag(ID,'source')===item.uuid))continue;
    if(aura.selectedResistance){const manual=item.effects.find(e=>!e.disabled&&e.getFlag(ID,'foreignAura')),effect=manual??item.effects.find(e=>e.getFlag(ID,'foreignAura')?.disabled===false),types=(effect?.getFlag(ID,'foreignAura')?.system.changes??[]).filter(c=>c.key==='system.traits.dr.value'&&['acid','cold','fire','lightning','thunder'].includes(c.value)).map(c=>c.value);if(!types.length)continue;aura={...aura,resistances:types};}
    const level=source.actor.classes?.paladin?.system.levels??0,radius=level>=(aura.highLevel??Infinity)?aura.highRadius:aura.radius;
    for(const target of tokens){if(source.disposition*target.disposition<0||distanceAt(source,target)>convertRange(radius))continue;
     if(aura.speedOnEntry){
      if(target.actor.uuid===source.actor.uuid)continue;
      const key=`glory:${item.uuid}`,event=game.combat?.started?`${game.combat.id}:${game.combat.round}:${game.combat.turn}`:`time:${Math.floor(game.time.worldTime/6)}`,presenceKey=`${source.id}:${target.id}:${item.id}`;
      presence.add(presenceKey);
      if((!auraPresence.has(presenceKey)||game.combat?.combatant?.actor?.uuid===target.actor.uuid)&&target.actor.getFlag(ID,'auraEntries')?.[item.id]!==event){
       const old=target.actor.effects.filter(e=>e.getFlag(ID,'key')===key);if(old.length)await deleteEffects(target.actor,old.map(e=>e.id));
       await target.actor.createEmbeddedDocuments('ActiveEffect',[{name:item.name,img:item.img,type:'base',transfer:false,start:ActiveEffect.implementation.getEffectStart(),duration:{value:12,units:'seconds',expiry:'turnEnd'},system:{changes:[change('system.attributes.movement.walk',aura.speedOnEntry)]},flags:{[ID]:{managed:true,key,source:item.uuid,sourceActor:source.actor.uuid,sourceTurn:`${game.combat?.round}:${game.combat?.turn}`,recipe:{expiry:'targetNextEnd',seconds:12}}}}]);
       await target.actor.setFlag(ID,'auraEntries',{...(target.actor.getFlag(ID,'auraEntries')??{}),[item.id]:event});
      }continue;
     }
     const key=`${target.actor.uuid}:${identifier(item)}`,value=aura.saveAbility?Math.max(1,source.actor.system.abilities[aura.saveAbility].mod):JSON.stringify(aura.resistances??aura.immune??true);
     if((desired.get(key)?.value??0)>=value)continue;desired.set(key,{actor:target.actor,id:identifier(item),source:item.uuid,aura,value});
    }
   }
  }
  for(const actor of new Map(allTokens.map(t=>[t.actor.uuid,t.actor])).values()){
   // Compare full strengths before accounting for the owner's passive.
   // A stronger ally supplies only the difference. Old full-value copies
   // and duplicate managed records are removed on the first reconciliation.
   const protectionKey=`${actor.uuid}:aura-of-protection`,protection=desired.get(protectionKey);
   if(protection){
    protection.value-=nativeProtection(actor);
    if(!protection.value)desired.delete(protectionKey);
   }
   const kept=new Set(),stale=[];
   for(const effect of actor.effects.filter(e=>e.getFlag(ID,'aura'))){
    const f=effect.getFlag(ID,'aura'),wanted=desired.get(`${actor.uuid}:${f.id}`);
    if(kept.has(f.id)||!currentAura(effect,wanted))stale.push(effect.id);
    else kept.add(f.id);
   }
   if(stale.length)await deleteEffects(actor,stale);
   for(const want of [...desired.values()].filter(w=>w.actor===actor)){
    if(kept.has(want.id))continue;
    const changes=want.aura.coverHalf||want.aura.ebonCircle||want.aura.spellDamageResistance?[]:want.aura.saveAbility?[change(auraSavePath,want.value)]:want.aura.resistances?want.aura.resistances.map(t=>change('system.traits.dr.value',t)):[change('system.traits.ci.value',want.aura.immune)];
    await actor.createEmbeddedDocuments('ActiveEffect',[{name:fromUuidSync(want.source).name,type:'base',img:fromUuidSync(want.source).img,transfer:false,statuses:want.aura.coverHalf?['coverHalf']:[],system:{changes},flags:{[ID]:{aura:{id:want.id,value:want.value,source:want.source,ebonCircle:!!want.aura.ebonCircle,spellDamageResistance:!!want.aura.spellDamageResistance}}}}]);
   }
   // Preserve the condition record while it is suppressed; restore on leaving the aura.
   for(const e of actor.effects.filter(e=>e.statuses.size)){
    const suppressed=[...desired.values()].some(w=>w.actor===actor&&w.aura.immune&&e.statuses.has(w.aura.immune));
    if(suppressed&&!e.disabled)await e.update({disabled:true,[`flags.${ID}.auraSuppressed`]:true});
    else if(!suppressed&&e.getFlag(ID,'auraSuppressed'))await e.update({disabled:false,[`flags.${ID}.-=auraSuppressed`]:null});
   }
  }
  auraPresence=presence;
 }finally{}
}

