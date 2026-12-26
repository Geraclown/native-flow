import {talentHooks} from './talents.mjs';
import {ebonHooks,ebonRest} from './ebon-blade.mjs';
import './settings-save.mjs';
import {registerBardRecovery,superiorRecovery} from './bard-base.mjs';
import {registerHelpRolls} from './help.mjs';
import {registerAnimal,reconcileAnimal} from './animal-companion.mjs';
import {registerBeastMaster,reconcilePrimal} from './beast-master.mjs';
import {endWizardEyeAtRest} from './wizard-combat.mjs';
import {registerBattleSmith,reconcileSteel} from './battle-smith.mjs';
import {registerWildReincarnation} from './reincarnation.mjs';
import {nativeWildReincarnation} from './engine.mjs';
import {registerNativeMortality} from './mortality.mjs';
import {registerNativeD20Completion} from './d20-reroll.mjs';
import {registerManagedSummons} from './summons.mjs';
import {ID} from './rules.mjs';
import {registerNativePolymorphDamage} from './forms.mjs';
import {registerTransport,isGM,rpc,gm,handle} from './transport.mjs';
import {conflicts,registerEngine,useActivity,correct,isExecuting,enqueue,periodicTurn,checkpointDemonTurn,classTurn,extraTurns,classRest,syncCompanions,registerAreaEvents,areaTurnEvents,flushAreas,moveThroughAreas,movementReactionAvailable} from './engine.mjs';
import {configureWebPerception} from './restraining-areas.mjs';
import {registerInteraction,submit,transaction,persist,configurePortentRolls,finishNativePortent,configureBindingRolls,configureD20Adjustments,finishNativeD20} from './interaction.mjs';
import {renderPanel,togglePanel,openPanel} from './hotbar.mjs';
import {renderDisciplineScaling} from './targeting.mjs';
import {renderCombat,openCombatSetup,prepareCombat} from './combat.mjs';
import {registerCommonActions,commonAction} from './facade.mjs';
import {resetTurn,economy,canSpend,incapacitated,actors,isRestoring,deleteEffects,registerNativeRestorationGuards} from './state.mjs';
import {syncAuras,reconcileEffects,expireAtTurn,maintainRage,recordBanishmentEnd,recipes} from './effects.mjs';
import {library,coverage,profile,identifier,primaryActivity,registerWeaponAbilities} from './library.mjs';
import {choiceDialog} from './choice-dialog.mjs';
import {registerOpportunities} from './opportunity.mjs';
import {registerMovement} from './movement.mjs';
import {registerGhostlyStride} from './steed.mjs';
import {registerMovementJournal} from './movement-undo.mjs';
import {syncAreas,registerWindMovement,registerFogVision} from './areas.mjs';
import {registerLegacy} from './legacy.mjs';
import {registerCompatibility} from './compatibility.mjs';
import {featureAttackOptions,attackArmorClass,rollRule,contextualDamage,frightenedDisadvantage} from './conditions.mjs';
import {configureMode,panelOnly,modeName,modeHint,useNative} from './runtime.mjs';
import {inspectActor,analyzeCharacter} from './inspection.mjs';
import {registerStoneWall} from './stone-wall.mjs';

import {registerRoguePassives} from './rogue.mjs';
registerLegacy();
Hooks.once('init',()=>{
 configureMode();
 for(const [key,name,scope,def,hint] of [
  ['showPanel','Панель действий','client',true],
  ['manualRolls','Игроки бросают кубики вручную','world',true,'Атаки, проверки, спасброски и лечение. Для урона есть отдельная настройка.'],
  ['manualDamageRolls','Игроки бросают урон вручную','world',false,'Включите, чтобы подтверждать бросок урона в чате. Если выключено, Native Flow сам бросает урон после попадания или спасброска.'],
  ['showCombat','Лента инициативы','client',true],
  ['compactChat','Компактный чат','client',true]
 ])game.settings.register(ID,key,{name,scope,hint:hint??'',config:key==='showPanel'||!panelOnly(),type:Boolean,default:def,onChange:()=>{if(game.ready){renderPanel();if(!panelOnly())renderCombat();}}});
 game.settings.register(ID,'bonusPotions',{name:'Зелья бонусным действием',hint:'Выпить зелье самому можно бонусным действием. Для другого существа применяется стоимость из предмета.',scope:'world',config:!panelOnly(),type:Boolean,default:false,onChange:renderPanel});
 game.settings.register(ID,'allowMultipleSpells',{name:'Разрешить несколько магических действий за ход',hint:'Можно тратить несколько ячеек за ход, сочетать заклинания за действие и бонусное действие, в том числе с «Ускоренным заклинанием», и применять магию за «Всплеск действий». Действия, ячейки и очки чародейства расходуются как обычно.',scope:'world',config:!panelOnly(),type:Boolean,default:false,onChange:renderPanel});
 game.settings.register(ID,'panelLayout',{scope:'client',config:false,type:Object,default:{},onChange:renderPanel});
 game.settings.register(ID,'hostileReactionsOnAllies',{name:'Предлагать враждебные реакции против союзников',hint:'Разрешает контрзаклинания, штрафы к броскам и ответные удары по существам той же стороны. Сторона определяется отношением токенов на сцене.',scope:'world',config:!panelOnly(),type:Boolean,default:false});
 game.settings.register(ID,'legacySmitesOnHit',{name:'Кары 2014 после попадания',hint:'Домашнее правило: выбирать заклинания-кары 2014 после попадания. Расход бонусного действия, ячейки и концентрация сохраняются.',scope:'world',config:!panelOnly(),type:Boolean,default:false,onChange:renderPanel});
 game.keybindings.register(ID,'togglePanel',{name:'Панель Native Flow',editable:[{key:'KeyN',modifiers:['Control']}],onDown:()=>{togglePanel();return true;}});
 if(panelOnly()){
  Hooks.once('ready',()=>{
   const api=game.modules.get(ID).api=Object.freeze({open:openPanel,use:useNative,pick:useNative,coverage,inspectActor,analyzeCharacter,
    diagnostics:()=>({engine:'panel-only',version:game.modules.get(ID).version,activeModules:game.modules.filter(m=>m.active).map(m=>m.id),mode:modeName(),reason:modeHint()})});
   renderPanel();Hooks.callAll('nativeFlowReady',api);
  });
  return;
 }
 registerAutomation();
});
let queued=false;
function queuePanel(){
 if(queued||!game.ready)return;
 queued=true;
 requestAnimationFrame(()=>{queued=false;renderPanel()});
}
for(const hook of ['createActiveEffect','updateActiveEffect','deleteActiveEffect','updateWorldTime','updateToken'])Hooks.on(hook,queuePanel);
for(const hook of ['canvasReady','controlToken','targetToken','updateActor','updateItem','createItem','deleteItem','createCombat','updateCombat','deleteCombat','createCombatant','updateCombatant','deleteCombatant','nativeFlowUpdated'])Hooks.on(hook,()=>{if(game.ready){renderPanel();if(!panelOnly())renderCombat();}});

// Keep native sheet rolls intact. For a managed weapon hit, the engine
// rolls these passives separately (damage type, crit and conditions).
// Only remove a matching contribution from the actor's melee bonus part.
function separatePassiveDamage(process,roll,index){
 if(index!==0||!process.nativeFlowRoll||!process.nativeFlowSeparateRiders)return;
 const activity=process.subject,actor=activity?.actor;
 if(!actor||activity.getActionType?.()!=='mwak')return;
 const bonus=roll.data.rolls?.damage?.mwak?.bonus??roll.data.bonuses?.mwak?.damage;
 if(!bonus)return;
 const pos=roll.parts.findIndex((part,i)=>i>0&&part===bonus);
 if(pos<0)return;
 const normalize=s=>String(s).replace(/\s/g,'').replace(/^\+/,'').toLowerCase();
 const terms=bonus.split(/\s+\+\s+/);
 for(const item of actor.items){
  const key=identifier(item);
  if(!['improved-divine-smite','radiant-strikes','song-of-victory'].includes(key)||!profile(item).passiveRider)continue;
  const expected=key==='song-of-victory'?'max(1,@abilities.int.mod)':'1d8[radiant]';
  for(const effect of item.effects){
   if(!effect.transfer||!effect.active)continue;
   for(const c of effect.system.changes??[]){
    if(c.type!=='add'||!['system.bonuses.mwak.damage','system.rolls.damage.mwak.bonus'].includes(c.key)||normalize(c.value)!==expected)continue;
    const n=terms.findIndex(term=>normalize(term)===expected);
    if(n>=0)terms.splice(n,1);
   }
  }
 }
 if(!terms.length)roll.parts.splice(pos,1);
 else roll.parts[pos]=terms.join(' + ');
}
function registerAutomation(){
registerCompatibility();
Hooks.on('renderActivityUsageDialog',renderDisciplineScaling);
registerMovement();
registerMovementJournal();
registerWindMovement();
const opportunities=registerOpportunities({move:moveThroughAreas,isExecuting,canUse:movementReactionAvailable,choose:choiceDialog,movementReactions:a=>a.items.filter(i=>profile(i).movementReaction==='enterReach').map(i=>primaryActivity(i)).filter(a=>a?.canUse),reactionAvailable:a=>canSpend(a,'reaction'),attack:async(a,target,mountedAttempt,opportunity)=>{const r=await useActivity(a,{configure:false,targetUuids:[target],activationOverride:'reaction',mountedAttempt,opportunity});return {completed:r.status==='complete',messageId:r.messageId};}});
 registerWeaponAbilities();
registerEngine();registerInteraction();registerCommonActions();registerAreaEvents();
const consumedD20=new Set();
function onceD20(actor,config){
 const effect=actor.effects.find(e=>e.active&&e.getFlag(ID,'recipe')?.nextD20Advantage&&!consumedD20.has(e.uuid));if(!effect)return;
 for(const r of config.rolls??[]){r.options??={};r.options.advantage=true;r.options.nativeFlowOnceEffect=effect.uuid;r.options.nativeFlowManaged=!!config.nativeFlowRoll;}
}
// Also preserve class advantages when a user rolls directly from the sheet.
Hooks.on('dnd5e.preRollAttackV2',(config,_dialog,message)=>{
 const a=config.subject;if(!a?.actor)return;
 if(!config.nativeFlowRoll){
  const targets=message?.data?.system?.targets??[];
  for(const entry of targets){const actor=fromUuidSync(entry.actor,{strict:false});if(!actor||entry.ac===null)continue;const adjusted=attackArmorClass(a,{actor});if(targets.length===1&&config.target===entry.ac)config.target=adjusted;entry.ac=adjusted;}
 }
 onceD20(a.actor,config);
 const extra=featureAttackOptions(a);
 for(const r of config.rolls??[]){r.options??={};for(const key of ['advantage','disadvantage'])if(extra[key]&&!(key==='advantage'&&r.options.nativeFlowNoAdvantage))r.options[key]=true;if(extra.minimum)r.options.minimum=Math.max(extra.minimum,r.options.minimum??0);}
});
Hooks.on('dnd5e.preRollD20TestV2',config=>{
 const actor=config.subject?.documentName==='Actor'?config.subject:config.subject?.actor;if(!actor)return;
 onceD20(actor,config);
 const kinds=(config.hookNames??[]).map(name=>name.toLowerCase()),save=kinds.includes('savingthrow'),ability=config.ability;
 const check=kinds.some(name=>['abilitycheck','skill','tool','toolcheck','initiativedialog'].includes(name));
 const dragon=actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.dragonMinimum)&&(config.isConcentration||check&&['int','wis'].includes(ability));
 const minimum=Math.max(dragon?10:0,...actor.effects.filter(e=>e.active).map(e=>Number(e.getFlag(ID,'recipe')?.minimumD20)||0));
 for(const r of config.rolls??[]){r.options??={};if(check&&frightenedDisadvantage(actor))r.options.disadvantage=true;if(minimum)r.options.minimum=Math.max(minimum,r.options.minimum??0);for(const mode of ['advantage','disadvantage']){
  const paths=[`${mode}.all`];
  if(save)paths.push(`${mode}.save.all`,`${mode}.save.${ability}`,`${mode}.ability.save.all`,`${mode}.ability.save.${ability}`);
  if(check)paths.push(`${mode}.ability.check.all`,`${mode}.ability.check.${ability}`);
  if(config.skill)paths.push(`${mode}.skill.all`,`${mode}.skill.${config.skill}`);
  if(!(mode==='advantage'&&r.options.nativeFlowNoAdvantage)&&rollRule(actor,...paths))r.options[mode]=true;
 }}
});
for(const hook of ['dnd5e.rollAttackV2','dnd5e.rollAbilityCheck','dnd5e.rollSavingThrow','dnd5e.rollSkill','dnd5e.rollToolCheck','dnd5e.rollDeathSaveV2'])Hooks.on(hook,rolls=>{
 for(const r of Array.isArray(rolls)?rolls:[rolls]){const uuid=r?.options?.nativeFlowOnceEffect;if(!uuid||r.options.nativeFlowManaged||consumedD20.has(uuid)||!r._evaluated)continue;const effect=fromUuidSync(uuid,{strict:false});if(!effect?.isOwner)continue;consumedD20.add(uuid);effect.delete().catch(console.error);}
});
Hooks.on('createActiveEffect',e=>consumedD20.delete(e.uuid));
Hooks.on('dnd5e.postDamageRollConfiguration',(rolls,config)=>{
 const a=config.subject;if(config.nativeFlowMaximize){for(const r of rolls){for(const die of r.dice)die.modifiers.push(`min${die.faces}`);r.resetFormula();}return;}
 if(!a?.actor||!a.actor.items.some(i=>profile(i).passive==='maximizeHealing')||!(a.item.type==='spell'||['channel-divinity','preserve-life'].includes(a.item.system.identifier)))return;
 for(const r of rolls)if(r.options.type==='healing'){for(const die of r.dice)die.modifiers.push(`min${die.faces}`);r.resetFormula();}
});
Hooks.on('dnd5e.calculateDamage',contextualDamage);
Hooks.on('dnd5e.postBuildDamageRollConfig',separatePassiveDamage);
Hooks.on('dnd5e.applyDamage',(actor,amount)=>{if(game.ready&&isGM()&&!isExecuting()&&!isRestoring()&&amount>0)enqueue(async()=>{await maintainRage(actor,'damage');await deleteEffects(actor,recipes(actor).filter(r=>r.endOnDamage).map(r=>r.effect.id));await reconcileEffects();}).catch(console.error);});
Hooks.on('dnd5e.postBuildDamageRollConfig',(process,roll,index)=>{
 if(index!==0||!process.nativeFlowDamageBonus)return;
 roll.data.nativeFlowDamageBonus=process.nativeFlowDamageBonus;
 if(!roll.parts.includes('@nativeFlowDamageBonus'))roll.parts.push('@nativeFlowDamageBonus');
});
Hooks.on('dnd5e.postBuildDamageRollConfig',(process,roll,index)=>{
 const extra=process.nativeFlowAlchemicalBonus;if(!extra||index!==extra.index)return;
 roll.data.nativeFlowAlchemicalBonus=extra.bonus;if(!roll.parts.includes('@nativeFlowAlchemicalBonus'))roll.parts.push('@nativeFlowAlchemicalBonus');
});
Hooks.on('dnd5e.postBuildDamageRollConfig',(process,roll,index)=>{
 const extra=process.nativeFlowFirearmBonus;if(!extra||index!==extra.index)return;
 roll.data.nativeFlowFirearmBonus=extra.bonus;if(!roll.parts.includes('@nativeFlowFirearmBonus'))roll.parts.push('@nativeFlowFirearmBonus');
});
Hooks.once('ready',async()=>{
 registerNativeRestorationGuards();registerBardRecovery();
 registerGhostlyStride();
 registerFogVision();
 registerStoneWall();
 registerRoguePassives();registerHelpRolls();
 registerTransport();
 registerManagedSummons();registerNativePolymorphDamage({isExecuting,rpc,gm});registerNativeMortality();registerNativeD20Completion();
 registerWildReincarnation({isGM,isExecuting,enqueue,run:nativeWildReincarnation});
 // Native skill and initiative rolls retain their own dialogs, chat and dice.
 // Add the selected maneuver only after the roll dialog was accepted.
 const addCheckManeuver=async(actor,rolls,context)=>{
  if(!actor||!rolls.length||rolls[0].options.nativeFlowManeuverChecked)return;
  for(const r of rolls)r.options.nativeFlowManeuverChecked=true;
  if(!(context.initiative&&superiorRecovery(actor))&&!actor.items.some(i=>{const p=profile(i);return context.initiative&&(identifier(i)==='persistent-rage'&&i.system.source.rules==='2024'||identifier(i)==='perfect-self'&&i.system.source.rules==='2014')||p.trigger==='check'&&(context.initiative?p.initiative:p.checkSkills?.[context.skill]===context.ability);}))return;
  const bonus=await rpc(gm(),'check-maneuver',{actor:actor.uuid,...context});if(!bonus)return;
   if(bonus.bardRecovery)rolls[0].options.nativeFlowBardRecovery=bonus.bardRecovery;
   if(!bonus.total)return;
  // The bonus die has already been rolled in the transaction (and in Dice So Nice).
  const r=rolls[0];r.terms.push(new foundry.dice.terms.OperatorTerm({operator:'+'}),new foundry.dice.terms.NumericTerm({number:bonus.total,options:{flavor:bonus.name,nativeFlowManeuverMessage:bonus.message}}));r.resetFormula();r.options.nativeFlowManeuverMessage=bonus.message;
 };
 const Dice=CONFIG.Dice.D20Roll,configure=Dice.buildConfigure;
 Dice.buildConfigure=async function(config={},dialog={},message={}){
  const rolls=await configure.call(this,config,dialog,message),actor=config.subject?.documentName==='Actor'?config.subject:config.subject?.actor;
  if(!config.nativeFlowRoll&&(config.skill||config.hookNames?.includes('initiativeDialog')))await addCheckManeuver(actor,rolls,{skill:config.skill,ability:config.ability??actor?.system.skills[config.skill]?.ability,initiative:!!config.hookNames?.includes('initiativeDialog')});
  if(config.skill==='prc'&&rolls.length&&actor?.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.sightPerceptionAdvantage)){const selected=await choiceDialog({actor:actor.uuid,title:'Третий глаз · Восприятие',choices:[{id:'sight',name:'Проверка основана на зрении'},{id:'other',name:'Слух или другое чувство'}]});if(selected==='sight')for(const r of rolls){r.options.advantage=true;delete r.options.advantageMode;r.configureModifiers?.();r.resetFormula();}}
  await configureBindingRolls(rolls,config,message);
  await configureWebPerception(rolls,config,{choose:choiceDialog});
  await configurePortentRolls(rolls,config,{message});
  configureD20Adjustments(rolls,config,message);
  return rolls;
 };
 const CombatClass=CONFIG.Combat.documentClass,rollInitiative=CombatClass.prototype.rollInitiative;
  CombatClass.prototype.rollInitiative=async function(ids,options={}){
   ids=typeof ids==='string'?[ids]:ids;const attempt={id:foundry.utils.randomID(),combat:this.id,ids:[...ids]};
   const messageOptions=foundry.utils.mergeObject(options.messageOptions??{}, {flags:{[ID]:{bardInitiativeAttempt:attempt}}},{inplace:false});
   const result=await rollInitiative.call(this,ids,{...options,messageOptions});
   for(const card of game.messages){if(card.getFlag(ID,'bardInitiativeAttempt')?.id!==attempt.id||!card.getFlag('core','initiativeRoll'))continue;const roll=card.rolls.find(r=>r.options.nativeFlowBardRecovery);if(!roll)continue;
    const messageId=roll.options.nativeFlowBardRecovery,ref=game.messages.get(messageId)?.getFlag(ID,'core'),actorUuid=ref?.actor;
    const combatants=ids.filter(id=>{const c=this.combatants.get(id);return c?.actor?.uuid===actorUuid&&(!card.speaker.token||c.tokenId===card.speaker.token);});if(!combatants.length)continue;
    await rpc(gm(),'bard-initiative-complete',{messageId,nativeCard:card.id,combat:this.id,combatants,attempt:attempt.id});
   }return result;
  };
  const ActorClass=CONFIG.Actor.documentClass,getInitiative=ActorClass.prototype.getInitiativeRoll;
 ActorClass.prototype.getInitiativeRoll=function(...args){
  const roll=getInitiative.apply(this,args);if(!roll||roll._nativeFlowInitiative)return roll;
  const actor=this,evaluate=roll.evaluate;roll._nativeFlowInitiative=true;
  roll.evaluate=async function(...opts){
   if(frightenedDisadvantage(actor)){this.options.disadvantage=true;delete this.options.advantageMode;this.configureModifiers?.();this.resetFormula();}
   await addCheckManeuver(actor,[this],{initiative:true});
   const portent=await configurePortentRolls([this],{subject:actor,hookNames:['initiativeDialog']},{wrap:false});
   try{const result=await evaluate.apply(this,opts);await finishNativePortent(portent,this);await finishNativeD20(this,{subject:actor,hookNames:['initiativeDialog']});return result;}catch(e){await finishNativePortent(portent,null).catch(()=>{});throw e;}
  };return roll;
 };
 game.modules.get(ID).api=Object.freeze({use:useActivity,pick:(uuid,opts={})=>useActivity(uuid,{...opts,targeting:'pick'}),open:openPanel,inspectActor,analyzeCharacter,correct,reroll:correct,roll:submit,commonAction,combatSetup:openCombatSetup,prepareCombat,opportunities,syncAuras,syncAreas,flushAreas,coverage,library,diagnostics:()=>({engine:'native-flow-core',version:game.modules.get(ID).version,embeddedModules:[],activeModules:game.modules.filter(m=>m.active).map(m=>m.id),mechanics:Object.keys(library).length})});
 if(isGM()){
  for(const m of game.messages){const ref=m.getFlag(ID,'core');if(!ref||!['running','awaiting_rolls'].includes(ref.status))continue;const tx=await transaction(m);if(tx)await persist({...tx,message:m,status:'interrupted',error:'Сеанс прервался. Мастер может отменить действие, если состояние участников не изменилось.'});}
  await reconcileAnimal();await reconcilePrimal();await reconcileSteel();await reconcileEffects();await syncCompanions();await syncAuras();await syncAreas();
 }
 registerBattleSmith({enqueue,isGM});registerBeastMaster({enqueue,isGM});registerAnimal({enqueue,isGM});
 renderPanel();renderCombat();Hooks.callAll('nativeFlowReady',game.modules.get(ID).api);
});
Hooks.on('dnd5e.preUseActivity',(a,usage,dialog)=>{
 // When a second workflow runs combat, leave the character sheet to it.
 if(!game.ready||usage.nativeFlowBypass||conflicts().length)return;
 useActivity(a.uuid,{configure:dialog.configure,targeting:'pick',usageConfig:usage}).catch(e=>ui.notifications.warn(e.message));return false;
});
const previousTurns=new Map();
Hooks.on('deleteCombat',combat=>{
 previousTurns.delete(combat.id);
 if(game.ready&&isGM())enqueue(()=>reconcileEffects()).catch(console.error);
});
const turnSnapshot=c=>({id:c.combatant?.id,key:`${c.round}:${c.turn}`});
Hooks.on('preUpdateCombat',c=>previousTurns.set(c.id,turnSnapshot(c)));
Hooks.on('updateCombat',(c,changes,options={})=>{
 if(!('round' in changes||'turn' in changes))return;
 // preUpdateCombat runs on the initiating client only. The GM also needs
 // the turn that just ended when a player advances combat from their UI.
 const p=c.previous,now=turnSnapshot(c);
 const previous=p?.combatantId&&Number.isInteger(p.round)&&Number.isInteger(p.turn)
  ?{id:p.combatantId,key:`${p.round}:${p.turn}`}:previousTurns.get(c.id);
 previousTurns.set(c.id,now);
 if(!isGM()||options.nativeFlowRestore||options.nativeFlowMounted)return;
 if(previous?.id===now.id&&previous?.key===now.key)return;
 enqueue(async()=>{
  await syncCompanions(c);await extraTurns(c);
  await periodicTurn(c,previous,'end');await areaTurnEvents(c,previous,'end');
  await expireAtTurn(c,previous);await resetTurn(c);await classTurn(c);await checkpointDemonTurn(c);
  await periodicTurn(c,null,'start');await areaTurnEvents(c,null,'start');
  await syncAuras();await syncAreas();
 });
});
for(const hook of ['dnd5e.postSummon','createToken','createCombatant','updateCombatant'])Hooks.on(hook,()=>{if(game.ready&&isGM())enqueue(async()=>{await syncCompanions();await syncAuras();});});
handle('class-rest-start',({actor},user)=>enqueue(async()=>{const a=fromUuidSync(actor);if(!a?.testUserPermission(user,'OWNER'))throw Error('Нет доступа к отдыху.');await endWizardEyeAtRest(a);await reconcileEffects();return true;}),{authority:'owner'});
for(const hook of ['dnd5e.shortRest','dnd5e.longRest'])Hooks.on(hook,actor=>{if(game.ready&&actor.isOwner)rpc(gm(),'class-rest-start',{actor:actor.uuid}).catch(console.error);});
handle('class-rest',({actor,result},user)=>enqueue(async()=>{const a=fromUuidSync(actor);if(!a?.testUserPermission(user,'OWNER'))throw new Error('Нет доступа к отдыху.');await classRest(a,result);await ebonRest(a,result);return true;}),{authority:'owner'});
ebonHooks();
talentHooks(isGM,enqueue);
Hooks.on('dnd5e.restCompleted',(actor,result)=>{if(game.ready&&actor.isOwner)rpc(gm(),'class-rest',{actor:actor.uuid,result:{longRest:result.longRest}}).catch(console.error);});
Hooks.on('updateWorldTime',()=>{if(isGM())enqueue(async()=>{await reconcileAnimal();await reconcilePrimal();await reconcileSteel();await reconcileEffects();await syncAreas();});});
Hooks.on('deleteActiveEffect',(effect,options)=>{if(isGM()&&!options.nativeFlowBanishment)recordBanishmentEnd(effect);});
let auraTimer;
for(const hook of ['canvasReady','updateToken','createToken','deleteToken','updateActor','createItem','updateItem','deleteItem','createActiveEffect','deleteActiveEffect','updateActiveEffect'])Hooks.on(hook,()=>{
 if(!game.ready||!isGM()||isExecuting()||isRestoring())return;clearTimeout(auraTimer);auraTimer=setTimeout(()=>enqueue(async()=>{await reconcileEffects();await syncAuras();await syncAreas();}).catch(console.error),120);
});
Hooks.on('preCreateActiveEffect',(effect,data,options)=>{
 const actor=effect.parent;if(actor?.documentName!=='Actor')return;
 // Restore recreates only missing IDs. Its snapshot can contain multiple
 // effects from one feature (e.g. an ongoing storm and the Adept's flight).
 if(options?.nativeFlowRestore&&isRestoring())return;
 if(data.flags?.[ID]?.adeptFlight){
  if(actor.effects.some(e=>e.getFlag(ID,'adeptFlight')))return false;
  return;
 }
 const statuses=data.statuses??[];if(statuses.length&&statuses.every(s=>actor.system.traits.ci.value.has(s)))return false;
 // dnd5e creates the new concentration *before* retiring its predecessor.
 // Neither is a duplicate of the spell's own ongoing effects.
 if(data.flags?.[ID]?.managed||effect.statuses?.has('concentrating'))return;
 const origin=data.system?.origin?.activity??data.origin,source=origin&&fromUuidSync(origin,{strict:false});
 const mechanic=identifier(source?.item??source);
 if(mechanic&&actor.effects.some(e=>e.getFlag(ID,'key')?.startsWith(mechanic+':')))return false;
});
}
