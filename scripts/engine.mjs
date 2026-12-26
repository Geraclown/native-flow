import {carryTurnReset} from './state.mjs';
import {alignFreshTurn} from './late-response.mjs';
import {chatChoice,registerReactionChat,beginResponse,finishResponse,authorizeResponse,replaying} from './reaction-chat.mjs';
import {talentKey,validateTalent,checkTalentCost,payTalent,switchElement,changeDamage,willToLive,tremorGround,offerRebuke,countElements,boltAdvantage,activateAvatar,resolveActivity,fangElementName} from './talents.mjs';
import {ebon,ebonAction,validateEbon,ebonAfterSave,ebonKill,ebonIgnore,ebonHit,ebonStrike,ebonRiderEffect,ebonSave,bloodGuard,ebonSummon} from './ebon-blade.mjs';
import {validateBardActivity,prepareBardUsage,superiorRecovery,validateBardGrant,bardicEffect,consumeOptionalDie,optionalD20Effects,optionalD20Failure} from './bard-base.mjs';
import {hunterFeature,hunterScope,hunterWeaponForShot,hunterVolley,hunterEligible,hunterRedirectTargets,hunterHit,hunterAfterAttack,prepareHunterMulti,resolveHunterMulti,validateHunterActivity} from './hunter-2014.mjs';
import {draftDispel,dispelGroups,dispelScope,resolveDispel} from './dispel-magic.mjs';
import {deflectEligible,finishDeflection} from './monk-deflect.mjs';
import {monkFeature} from './monk-2014.mjs';
import {useMonkSurfaceRun,registerMonkMovement,beginSurfacePath,endSurfacePath} from './monk-movement.mjs';
import {slowFallFeature,slowFallReduction,nativeFallSurface,fallActivity,performNativeFall,registerNativeFalls} from './monk-fall.mjs';
import {monkD20Rule,failedD20,deathResult,expectedDeathSnapshot,restoreNativeDeath} from './d20-reroll.mjs';
import {helpRollEffects,consumeHelpRoll} from './help.mjs';
import {validateAnimalActivity,animalScope,animalTurn,syncAnimalCombat,resolveAnimalCommand,reconcileAnimal,animalHit} from './animal-companion.mjs';
import {validateBeastMaster,beastMasterScope,payPrimalCommand,preparePrimalUsage,resolvePrimalUtility,beastMasterRest,shareBeastSpell,primalChargeDamage,primalHit,reconcilePrimal} from './beast-master.mjs';
import {validateBattleSmith,battleSmithScope,prepareSteelUsage,resolveSteelUtility,steelOwner,steelJoltFeature,resolveArcaneJolt,steelDeflectDamage,steelTurn,syncSteelCombat,battleSmithRest,reconcileSteel} from './battle-smith.mjs';
import {validateMonk2014,resolveMonkUtility,perfectSelfPool} from './monk-2014.mjs';
import {draftPhantasmal,phantasmalActivity} from './wizard-illusion.mjs';
import {wizardIllusionActivity,wizardMinorBonus,wizardMinorActivity,draftWizardIllusion,prepareWizardEye,finishWizardEye,prepareOverchannel,settleOverchannel,maximizesWizardSpell,canUseIllusorySelf,recoverDivinationSlot,potentCantrip,prepareSculpt,sculptSave,wizardWardFeature,wizardCombatKind,validateWizardCombat,prepareWardRecharge,finishWardRecharge,absorbLegacyWard,canProjectWard,wardDamageTotal,subtractWardDamage} from './wizard-combat.mjs';
import {validateArtillerist,artilleristScope,prepareCannonCreation,resolveCannonCreation,useCannon,cannonActor,arcaneFirearmBonus,artilleristRest,cannonConePicker,registerArtillerist} from './artillerist.mjs';
import {createManagedSummon} from './summons.mjs';
import {validateAlchemist,alchemistScope,prepareAlchemistUsage,resolveAlchemist,alchemicalSavant,alchemistRest} from './alchemist.mjs';
import {validateRestoration,resolveRestoration} from './restoration.mjs';
import {isAlterSelf,applyAlterSelf,useAlterSelf} from './alter-self.mjs';
import {readyRelease,validateReady,validateReadyRelease,readyUsage,readyTargetMetadata,holdReady,finishReadyRelease,readiedMovement} from './ready.mjs';
import {performCommonAction} from './facade.mjs';
import {hideOptions,managedJumpRules,rogueJumpAllowed} from './rogue.mjs';
import {wizardFreeOptions,wizardFreeUsage,draftWizardFree,validateWizardFree,configureWizardSpells,wizardFreeRest} from './wizard-spells.mjs';
import {improvedAbjuration,spellBreaker,spellSlotValues,spellSlotReceipt,validateSpellSlotLimit,refundSpellSlots,observableSpell,counteredSpellLevel} from './counterspell.mjs';
import {pactCommand,pactFeature,isPactWeapon,validatePactUse,preparePactCommand,resolvePactCommand} from './pact-blade.mjs';
import {wizardRest,validateWizardRestActivity} from './wizard-rest.mjs';
import {beginLevistus,finishLevistus,registerLevistus} from './tomb.mjs';
import {validateArmorerActivity,armorerRest,armorerKind,prepareArmorerTempHP,trackArmorerTempHP,armorerBonusDamage,armorerHit,consumeArmorerNextAttack,perfectedArmorerCandidates,armorerVacantPull,resolveArmorerUtility} from './armorer.mjs';
import {spellObjectKind,spellObjectActivity,useSpellObject,registerSpellObjects,intangibleSpellObject,nonCreatureSpellObject,invalidSpellObjectTarget,claimSpellObjectDamageBonus} from './spell-objects.mjs';
import {demonActivity,demonKind,validateDemonTargets,demonSaveOptions,releaseDemonAfterSave,resolveDemonRelease} from './demon-summons.mjs';
import {chooseSleepTargets,resolveSleep,finishSleepSave,sleepImmunity,registerSleepImmunity} from './sleep.mjs';
import {conjureActivity} from './controlled-summons.mjs';
import {wildReincarnationEffect,resolveWildReincarnation,chooseReincarnationTraits} from './reincarnation.mjs';
import {everLivingHealing,registerWarlockPassives} from './warlock-passives.mjs';
import {infusionPower,validateInfusionPower,infusionD20Rule,infusionProneActivity,prepareInfusionUsage,resolveInfusionUtility,windingPositionAllowed,bindInfusionPrevention,applyInfusionStatus,registerInfusionStatus} from './infusion-powers.mjs';
import {resolveDamageMortality} from './mortality.mjs';
import {takeMountedOpportunity} from './opportunity.mjs';
import {expandMountedScope,mountFor,riderFor,detachMovedRider,followMountedRider,reconcileMounts,settleMountedStatus,resolveMountedFall,mountedStatusEvents,registerMountedNative} from './mounted.mjs';
import {steedActivity,useSteedControl,steedLifeBond,shareSteedSpell,useSteedStep} from './steed.mjs';
import {familiarActivity,canFamiliarAttack,useFamiliarControl,familiarView,draftFamiliarTouch,prepareFamiliarTouch,payFamiliarTouch,familiarResistance,registerFamiliar} from './familiar.mjs';
import {activityOrigin,targetPolicy,invalidTarget,deadActor} from './conditions.mjs';
import {tracksCost} from './state.mjs';
import {validateSlowAttack,recordAttackAttempt,delayedCasting,delayedUsage,slowCasting,finishDelayedCasting} from './slow.mjs';
import {resolveWildComplex} from './wild-complex.mjs';
import {nativeSummonManaged} from './summon-rules.mjs';
import {validateSorceryActivity,prepareSorceryUsage,finishSorceryUsage,sorceryRest} from './sorcery-resources.mjs';
import {storedSpell,storedUseObject,validateStoredUse,storedUsage,finishStoredUses,reconcileStoredCaches} from './spell-storing.mjs';
import {nativeSummonSource,nativeSummonGroupSources,nativeSummonPlacement,prepareNativeSummons,resolveNativeSummons} from './native-summons.mjs';
import {managedSummonOwnerUuid,managedSummonHarmless} from './summons.mjs';
import {ID} from './rules.mjs';
import {restrainingKind,expireUnsupportedWebs,igniteWebs,fireTargetRegion,fireAreaCanAffectWeb,fireAreaRegions} from './restraining-areas.mjs';
import {infusionRule,enchantmentScope,prepareEnchantment,enchantmentUsage,applyEnchantment,resolveArtificerUtility,activeInfusions,reconcileInfusions} from './enchantments.mjs';
import {formState,formStack,applyPolymorph,polymorphLimit,legacyPolymorphImmune,validatePolymorphForm,selectPolymorphForm,preparePolymorphDamage,finishPolymorphDamage,polymorphDamagePending,trackPolymorphTemporaryHP} from './forms.mjs';
import {rpc,handle,gm,isGM,owner} from './transport.mjs';
import {resolutionHP,stageReactionHP,commitReactionHP,discardReactionHP,guardSnapshot,capture,restore,fingerprint,clone,isRestoring,snapshotActorData,turn,canSpend,spend,incapacitated,activeAction,actors,economy,deleteEffects,combatFor,companionOwner,onTurn,remainingMovement,speed,settleNativeStatuses} from './state.mjs';
import {profile,eventProfile,activityProfile,identifier,primaryActivity,projectileCount,adaptActivity,actionCost,mechanicConditions,edition,coverage,recordedActivity,equipped,readySpell,elementalDiscipline,validateElementalUsage,spellLike,magicAction,castsSpell,isWizardSpell} from './library.mjs';
import {applyEffects,recipes,reconcileEffects,syncAuras,durationSeconds,hasActiveSource,activeRage,rageAllowsCasting,validateRageAction,rageAction,maintainRage,applyBanishment} from './effects.mjs';
import {pushAway,pullToward,validateTeleportPoint} from './movement.mjs';
import {areaRule,areaOptions,validateAreaOptions,createArea,activeAreas,areaScope,syncAreas,areaContainsToken,movementAreaEvents,appearanceAreaEvents,turnAreaEvents,acceptAreaEvent,windPushSource} from './areas.mjs';
import {createCard,persist,interrupt,manualRollOptions,roll,choose,bindInteraction,transaction} from './interaction.mjs';
import {prepareUsage,pickTargets,isPicking,pickManeuverDestination} from './targeting.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {repairActorResources} from './resources.mjs';
import {surgeFeature,recordWildCast,finishWildCasts,resolveWildSurge,applyWildOutcome,prepareWildSpell,validateWildCasting,wildTeleport,wildLevitate} from './wild-magic.mjs';
import {validateWandUse,finishWandCharges,reconcileWandCaches,staffShieldAvailable,linkedSpell} from './wands.mjs';
import {bindingActivity,bindingSaveContext,bindingEligible,bindingAdvantage} from './binding-wand.mjs';
import {hasCunningStrike,prepareCunningStrike,resolveCunningStrike} from './cunning-strike.mjs';
import {metamagicData,draftMetamagic,applyMetamagic,configureMetamagicTargets,payMetamagic,finishMetamagicConcentration,seekingSpell,empoweredSpell,metamagicSave,withMetamagicData,validateMetamagicCasting,recordMetamagicCast,invalidateMetamagicRoll} from './metamagic.mjs';
import {preparedRiderDamage} from './prepared-rider.mjs';
import {attackOptions,attackArmorClass,saveOptions,rollRule,automaticFailure,criticalHit,criticalImmunity,dodging,validateRange,validateAreaRange,areaContains,visible,rangeDistance} from './conditions.mjs';
let queue=Promise.resolve(),executing=0;const inFlight=new Set();
export const isExecuting=()=>executing>0;
export const enqueue=job=>{const p=queue.then(job,job);queue=p.catch(()=>{});return p;};
const tokenOf=a=>canvas.scene.tokens.find(t=>t.actor?.uuid===a.uuid);
const rageHostile=(actor,target)=>!!target?.actor&&((tokenOf(actor)?.disposition??0)*target.disposition<0);
const safe=data=>JSON.parse(JSON.stringify(data,(key,value)=>key==='event'?undefined:value));
const descriptors=list=>list.map(uuid=>{const t=fromUuidSync(uuid);if(!t?.actor||t.parent.id!==canvas.scene.id)throw new Error('Цель недоступна на этой сцене.');return t;});
// Recheck selection on the GM before paying. Forced areas still affect every
// occupant, including creatures the caster did not see when placing the template.
function validatedTargets(a,requested,area){
 const policy=targetPolicy(a);
 let targets=requested;
 if(area){
  validateAreaRange(a,area);
  const regions=area.map(d=>{const r=new CONFIG.Region.documentClass({name:a.item.name,...d},{parent:canvas.scene});r.updateShapeConstraints();return r;});
  const inside=t=>t.actor&&areaContains(a,area,regions,t);
  if(policy.selectedArea){
   if(requested.some(t=>!inside(t)))throw Error('Одна из выбранных целей за пределами области. Ресурсы не потрачены.');
  }else targets=canvas.scene.tokens.filter(inside);
 }
 const valid=targets.filter(t=>!invalidTarget(policy,t.actor));
 if(!valid.length&&((policy.selectedArea&&area)||targets.length&&!area||policy.only)){
  const reason=targets.length===1&&invalidTarget(policy,targets[0].actor);
  throw Error((reason||'Нет подходящих целей.')+' Ресурсы не потрачены.');
 }
 if(policy.limit&&valid.length>policy.limit)throw Error('Можно выбрать не более '+policy.limit+' целей. Ресурсы не потрачены.');
 if((policy.selectedArea||policy.limit)&&new Set(valid.map(t=>t.actor.uuid)).size!==valid.length)throw Error('Выберите разных существ. Ресурсы не потрачены.');
 return valid;
}
function participants(a,targets){
 const wide=a.actor.items.some(i=>ebon(i)==='power')||canvas.scene.tokens.some(t=>t.actor?.items.some(i=>ebon(i)==='mastery'))||profile(a.item).fastHands||profile(a.item).mageHandControl||profile(a.item).familiarControl||profile(a.item).steedControl||profile(a.item).steedStep||profile(a.item).spellObjectCommand||spellObjectKind(a.item)||activeAreas().length||surgeFeature(a.actor)||hasCunningStrike(a.actor);
 const set=new Set([a.actor.uuid,...targets.map(t=>t.actor.uuid),...((wide||castsSpell(a)||targets.some(t=>monkFeature(t.actor,'deflect-missiles')))?canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid):[])]);for(const uuid of hunterScope(a,targets))set.add(uuid);for(const actor of [a.actor,...targets.map(t=>t.actor)]){const owner=managedSummonOwnerUuid(actor);if(owner)set.add(owner);}for(const actor of [a.actor,...targets.map(t=>t.actor)])for(const form of formStack(actor))if(form.sourceActor)set.add(form.sourceActor);if(a.actor.items.some(i=>{const p=profile(i);return p.secondaryHit||p.allyMovement||['command','evasiveMove'].includes(p.maneuverUse);}))for(const t of canvas.scene.tokens)if(t.actor)set.add(t.actor.uuid);for(const t of canvas.scene.tokens)if(t.actor?.items.some(i=>profile(i).counterspell||profile(i).passive==='portentRest'||profile(i).movementReaction||profile(i).nearbyDefeat||profile(i).protectOthers||profile(i).assistAttack||Object.values(profile(i).events??{}).some(e=>e.protectOthers)))set.add(t.actor.uuid);const burst=profile(a.item).burst;if(burst)for(const t of canvas.scene.tokens)if(t.actor&&targets.some(c=>distanceAt(c,t)<=convertRange(burst.radius)))set.add(t.actor.uuid);if([...set].some(uuid=>fromUuidSync(uuid)?.items.some(i=>profile(i).aura)))for(const t of canvas.scene.tokens)if(t.actor)set.add(t.actor.uuid);// Concentration replacement can remove a linked effect even after its target
 // leaves this scene. Close only actual source links, not every world actor.
 const candidates=[...new Map([...actors(),...game.scenes.contents.flatMap(scene=>scene.tokens.map(t=>t.actor))].filter(Boolean).map(actor=>[actor.uuid,actor])).values()];
 let size;do{size=set.size;for(const uuid of expandMountedScope(set))set.add(uuid);
  for(const actor of candidates)if(!set.has(actor.uuid)&&actor.effects.some(e=>set.has(e.getFlag(ID,'sourceActor'))||set.has(fromUuidSync(e.getFlag(ID,'aura')?.source??'',{strict:false})?.actor?.uuid)))set.add(actor.uuid);
 }while(set.size!==size);
 return [...set];
}
const normalizeRoll=r=>({value:Math.max(0,r.total),type:r.options.type,properties:new Set(r.options.properties??[])});
function communicates(source,target){return visible(target,source)||!target.actor.statuses.has('deafened')&&!source.actor.statuses.has('silenced')&&!CONFIG.Canvas.polygonBackends.sound.testCollision(source.object.center,target.object.center,{type:'sound',mode:'any'});}
function validateManeuverUse(a,targets){
 const p=profile(a.item),kind=p.maneuverUse,source=tokenOf(a.actor),target=targets[0];if(!kind)return;
 if(['feint','rally','swap','command','weapon'].includes(kind)&&targets.length!==1)throw new Error('Выберите одно существо.');
 if((['feint','swap','command','lunge','evasiveMove'].includes(kind)||p.replaceAttack)&&!onTurn(a.actor))throw new Error('Этот манёвр доступен только в свой ход.');
 if(kind==='feint'&&distanceAt(source,target)>convertRange(5))throw new Error('Для финта цель должна быть в пределах 5 футов.');
 if(['rally','command'].includes(kind)&&(target.actor.uuid===a.actor.uuid||!communicates(source,target)))throw new Error('Союзник должен видеть или слышать вас.');
 if(kind==='rally'&&edition(a.item)==='2024'&&distanceAt(source,target)>convertRange(30))throw new Error('Сплочение действует в пределах 30 футов.');
 if(['rally','command'].includes(kind)&&source.disposition*target.disposition<0)throw new Error('Выберите дружественное существо.');
 if(kind==='weapon'&&!maneuverWeapons(a,p,target).length)throw new Error('Нет подходящего оружия в пределах дальности этой атаки.');
 if(kind==='command'&&(!canSpend(target.actor,'reaction')||!counterWeapons(target.actor,source,{}).length&&!target.actor.items.some(i=>i.system.activities?.some(a=>a.type==='attack'&&mechanicConditions({weapon:true},a)))))throw new Error('Союзник сейчас не может атаковать реакцией.');
 if(kind==='swap'&&(target.actor.uuid===a.actor.uuid||incapacitated(target.actor)||distanceAt(source,target)>convertRange(5)||tracksCost(a.actor,'movement')&&remainingMovement(a.actor)<convertRange(5)))throw new Error('Для подмены нужен согласный дееспособный сосед в 5 футах и 5 футов перемещения.');
}
const maneuverFormula=(tx,a)=>(tx.activity===a.uuid?tx.maneuverDie:null)??profile(a.item).maneuverDie??'@scale.battle-master.superiority-dice';
function maneuverWeapons(a,p,target){
 const source=tokenOf(a.actor);if(!source||!target||target.actor.uuid===a.actor.uuid||!visible(source,target))return [];
 return a.actor.items.filter(i=>i.type==='weapon'&&identifier(i)!=='unarmed-strike'&&Number(i.system.quantity)>0&&(p.weaponMode==='thrown'?i.system.properties.has('thr'):equipped(i)))
  .flatMap(i=>i.system.activities.contents).filter(w=>w.type==='attack'&&(p.weaponMode==='thrown'||w.attack.type.value==='melee')).map(w=>{
   const base=adaptActivity(w),patch={},mode=p.weaponMode==='thrown'?'thrown':base.item.system.attackModes.find(m=>m.value&&!m.value.startsWith('thrown'))?.value;
   if(p.weaponMode==='thrown')patch[`system.activities.${w.id}.attack.type.value`]='ranged';
   if(p.reachBonus)patch[`system.activities.${w.id}.range`]={override:true,units:'ft',value:String((rangeDistance(base)??convertRange(5))/convertRange(1)+p.reachBonus)};
   patch[`system.activities.${w.id}.flags.${ID}.attackMode`]=mode;
   patch[`system.activities.${w.id}.flags.${ID}.weaponModes`]=p.weaponMode==='thrown'?[mode]:base.item.system.attackModes.filter(m=>m.value&&!m.value.startsWith('thrown')).map(m=>m.value);
   return base.item.clone(patch,{keepId:true}).system.activities.get(w.id);
  }).filter(w=>distanceAt(source,target)<=(rangeDistance(w,true)??rangeDistance(w)??convertRange(5))+.05);
}
function canGrapple(actor,target){
 const source=tokenOf(actor),sizes=['tiny','sm','med','lg','huge','grg'];
 const hands=actor.items.filter(i=>i.type==='weapon'&&equipped(i)&&identifier(i)!=='unarmed-strike'&&i.system.type?.value!=='natural').length+Number(!!actor.system.attributes.ac.equippedShield);
 const held=canvas.scene.tokens.filter(t=>t.actor?.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.grapple&&e.getFlag(ID,'sourceActor')===actor.uuid)).length;
 return source&&target&&distanceAt(source,target)<=convertRange(5)+.01&&hands+held<2&&!target.actor.system.traits.ci.value.has('grappled')&&sizes.indexOf(target.actor.system.traits.size)<=sizes.indexOf(actor.system.traits.size)+1;
}
export async function grappleContest(tx,key,initiator,defender,{bonus,escape=false}={}){
 const flexible=escape?initiator:defender;
 const selected=await chooseAbility(tx,`grapple-skill:${key}`,flexible,'Сопротивление захвату',[{id:'ath',name:'Сила (Атлетика)'},{id:'acr',name:'Ловкость (Акробатика)'}]);
 if(!selected)throw new Error('Проверка захвата отменена.');
 const checks=[{actor:initiator,skill:escape?selected:'ath',bonus},{actor:defender,skill:escape?'ath':selected}];
 const totals=[];
 for(const [index,c] of checks.entries()){
  const ability=c.skill==='ath'?'str':'dex',config={skill:c.skill,ability,...(escape&&index===0?{bindingContext:'grappleEscape'}:{})};
  if(c.bonus)config.rolls=[{parts:[CONFIG.Dice.BasicRoll.replaceFormulaData(c.bonus,initiator.getRollData(),{missing:0})]}];
  const rs=await roll(tx,`check:${key}:${index}`,{actor:c.actor.uuid,kind:'check',config,label:`${c.skill==='ath'?'Атлетика':'Акробатика'} · ${c.actor.name}`});totals.push(rs[0].total);
 }
 const success=totals[0]>totals[1];tx.results.push({name:initiator.name,outcome:success?(escape?'Захват разорван':'Захват успешен'):(escape?'Захват сохраняется':'Захват не удался')});return success;
}
function sweepTargets(a,target){const source=tokenOf(a.actor);return canvas.scene.tokens.filter(t=>t.actor&&t.actor.uuid!==a.actor.uuid&&t.id!==target?.id&&distanceAt(target,t)<=convertRange(5)&&distanceAt(source,t)<=(rangeDistance(a)??convertRange(5))&&visible(source,t));}
function straightMovement(path){
 const end=path.at(-1);if(!end||end.teleport||['displace','fall','catForce','nativeFlowForced'].includes(end.action))return 0;
 let start=path.at(-2);if(!start)return 0;const dx=end.x-start.x,dy=end.y-start.y;
 for(let n=path.length-3;n>=0;n--){const previous=path[n],next=path[n+1];if(next.teleport||['displace','fall','catForce','nativeFlowForced'].includes(next.action))break;const x=next.x-previous.x,y=next.y-previous.y;if(Math.abs(dx*y-dy*x)>.01||dx*x+dy*y<0)break;start=previous;}
 return canvas.grid.measurePath([start,end]).distance;
}
async function preparedManeuvers(tx,a,target,attack){
 const source=tokenOf(a.actor),path=source?.movementHistory??[],signature=JSON.stringify(path);
 attack.maneuverRiders=[];
 for(const recipe of recipes(a.actor)){
  if(recipe.feint?.target===target.uuid){
   attack.maneuverRiders.push({id:recipe.effect.id,name:recipe.effect.name,formula:recipe.feint.formula});
   tx.maneuvers[`${a.actor.uuid}:${attack.eventKey}`]=true;await recipe.effect.delete();
  }
  if(recipe.lunge&&a.type==='attack'&&tx.cost==='action'&&a.getActionType?.()==='mwak'&&signature!==a.actor.getFlag(ID,'lastAttackMovement')){
   if(straightMovement(path)>=convertRange(5)){
    attack.lunge={id:recipe.effect.id,name:recipe.effect.name,formula:recipe.lunge.formula};
   }
  }
 }
 if(recipes(a.actor).some(r=>r.lunge))await a.actor.setFlag(ID,'lastAttackMovement',signature);
}
async function maneuverMovement(tx,a,defender,key){
 const source=tokenOf(a.actor),allies=canvas.scene.tokens.filter(t=>t.actor&&t.id!==source.id&&canSpend(t.actor,'reaction')&&communicates(source,t)&&speed(t.actor)>0&&!['grappled','restrained'].some(s=>t.actor.statuses.has(s)));
 const selected=await chooseAbility(tx,`move-ally:${key}`,a.actor,'Кому дать перемещение',allies.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));if(!selected)return;
 const ally=allies.find(t=>t.uuid===selected),maximum=speed(ally.actor)/2;
 const accept=await chooseAbility(tx,`move-consent:${key}`,ally.actor,'Переместиться реакцией',[{id:'move',name:`До ${maximum} ${canvas.scene.grid.units}`,detail:`Без провоцированной атаки от ${defender.name}`}]);if(!accept)return;
 const expected=guardSnapshot(tx),expectedTurn=turn();
 tx.destinations??={};const destination=tx.destinations[key]??await rpc(owner(ally.actor),'maneuver-destination',{token:ally.uuid,maximum});if(!destination)return;
 if(turn()!==expectedTurn||fingerprint(capture(tx.scope))!==expected){const error=new Error('Участник или ход изменился во время выбора перемещения.');error.nativeFlowConflict=true;throw error;}
 tx.destinations[key]=destination;
 if(!['x','y','elevation'].every(k=>Number.isFinite(destination[k]))||destination.elevation!==ally.elevation)throw new Error('Недопустимая точка перемещения.');
 const center={x:destination.x+ally.object.w/2,y:destination.y+ally.object.h/2,elevation:ally.elevation};
 if(canvas.grid.measurePath([ally.object.center,center]).distance>maximum+.01||!canvas.dimensions.sceneRect.contains(center.x,center.y)||ally.object.checkCollision(center,{type:'move',mode:'any'}))throw new Error('Точка слишком далеко или путь перекрыт.');
 await spendResponse(tx,ally.actor,'reaction');
 // Reuse the existing OA detector. Resolve within this transaction so movement,
 // reactions and damage can be undone together, without nesting the GM queue.
 const opportunities=game.modules.get(ID).api.opportunities.opportunities(ally,[{...destination,action:'walk'}]).filter(o=>o.enemy.id!==defender.id),seen=new Set();
 for(const exit of opportunities){
  if(seen.has(exit.enemy.id)||!canSpend(exit.enemy.actor,'reaction'))continue;seen.add(exit.enemy.id);
  if(incapacitated(ally.actor)||speed(ally.actor)<=0)break;
  const choices=opportunities.filter(o=>o.enemy.id===exit.enemy.id),weaponId=await chooseAbility(tx,`move-oa:${key}:${exit.enemy.id}`,exit.enemy.actor,'Атака по возможности',choices.map(o=>({id:o.key,name:o.activity.item.name,img:o.activity.item.img})));if(!weaponId)continue;
  const chosen=choices.find(o=>o.key===weaponId);await moveThroughAreas(ally,[{...chosen.boundary,action:'nativeFlowForced'}],{animate:false},tx);
  const used=await consume(fromUuidSync(chosen.activity.uuid),{consume:{action:false}});await spendResponse(tx,exit.enemy.actor,'reaction');
  if(chosen.kind==='brace')await maneuverUse(tx,used.activity,[ally],`${key}:brace:${exit.enemy.id}`);else await stage(tx,used.activity,[ally],`${key}:movement-oa:${exit.enemy.id}`);
 }
 if(!incapacitated(ally.actor)&&speed(ally.actor)>0&&!ally.actor.statuses.has('grappled')&&!ally.actor.statuses.has('restrained'))await moveThroughAreas(ally,[{...destination,action:'nativeFlowForced'}],{animate:false},tx);
 tx.results.push({name:ally.name,token:ally.uuid,outcome:'Перемещение реакцией'});
}
async function maneuverUse(tx,a,targets,stageKey='weapon'){
 const p=profile(a.item),kind=p.maneuverUse,source=tokenOf(a.actor),target=targets[0],formula=maneuverFormula(tx,a);
 if(!kind&&p.trigger!=='check')return false;
 if(kind==='weapon'){
  const weapons=maneuverWeapons(a,p,target),selected=weapons.length===1?weapons[0].uuid:await chooseAbility(tx,`maneuver-weapon:${stageKey}`,a.actor,'Оружие для манёвра',weapons.map(w=>({id:w.uuid,name:w.item.name,img:w.item.img})));
  const weapon=weapons.find(w=>w.uuid===selected);if(!weapon)throw new Error('Выбор оружия отменён.');
  if(p.weaponMode==='thrown'&&!weapon.item.system.equipped)await a.actor.items.get(weapon.item.id).update({'system.equipped':true});
  validateRange(weapon,[target]);tx.extraRiders[stageKey]={formula,source:a.item.uuid};tx.maneuvers[`${a.actor.uuid}:${stageKey}`]=true;
  await stage(tx,weapon,[target],stageKey);return true;
 }
 if(kind==='evasiveMove'){
  const maximum=remainingMovement(a.actor);
  if(!onTurn(a.actor)||maximum<=0||['grappled','restrained'].some(s=>a.actor.statuses.has(s)))throw new Error('Сейчас нет доступного перемещения.');
  const expected=guardSnapshot(tx),expectedTurn=turn();tx.destinations??={};
  const destination=tx.destinations.evasive??await rpc(owner(a.actor),'maneuver-destination',{token:source.uuid,maximum});
  if(!destination)throw new Error('Перемещение отменено.');
  if(turn()!==expectedTurn||fingerprint(capture(tx.scope))!==expected){const e=new Error('Участник или ход изменился во время выбора перемещения.');e.nativeFlowConflict=true;throw e;}
  const center={x:destination.x+source.object.w/2,y:destination.y+source.object.h/2,elevation:destination.elevation};
  if(!['x','y','elevation'].every(k=>Number.isFinite(destination[k]))||destination.elevation!==source.elevation||canvas.grid.measurePath([source.object.center,center]).distance>maximum+.01||Math.hypot(destination.x-source.x,destination.y-source.y)<1||!canvas.dimensions.sceneRect.contains(center.x,center.y)||source.object.checkCollision(center,{type:'move',mode:'any'}))throw new Error('Недопустимая точка перемещения.');
  tx.destinations.evasive=destination;
  const rs=await roll(tx,'attackBonus:evasive',{actor:a.actor.uuid,kind:'formula',formula,rollData:a.getRollData(),label:a.item.name});
  const effects=await applyEffects(a,tx,[a.actor],{extra:{replaceNative:true,acBonus:rs[0].total,expiry:'currentEnd',seconds:6}});
  try{await maneuverWalk(tx,source,destination,'evasive');}finally{await deleteEffects(a.actor,effects.map(uuid=>uuid.split('.').at(-1)));}
  tx.results.push({name:a.actor.name,outcome:'Перемещение завершено · бонус КЗ снят'});return true;
 }
 if(kind==='feint')await applyEffects(a,tx,[a.actor],{extra:{replaceNative:true,feint:{target:target.uuid,formula},expiry:'currentEnd',seconds:6}});
 else if(kind==='lunge'){
  const budget=economy(a.actor);budget.combat=combatFor(a.actor)?.id;budget.dash++;await a.actor.setFlag(ID,'budget',budget);
  await applyEffects(a,tx,[a.actor],{extra:{replaceNative:true,lunge:{formula},expiry:'currentEnd',seconds:6}});
  await a.actor.setFlag(ID,'lastAttackMovement',JSON.stringify(source.movementHistory));
 }else if(kind==='evasive'){
  const rs=await roll(tx,'attackBonus:evasive',{actor:a.actor.uuid,kind:'formula',formula,rollData:a.getRollData(),label:a.item.name});
  await applyEffects(a,tx,[a.actor],{extra:{replaceNative:true,acBonus:rs[0].total,expiry:'sourceStart',seconds:6}});
  await a.actor.createEmbeddedDocuments('ActiveEffect',[{name:'Отход',img:a.item.img,type:'base',system:{changes:[]},start:ActiveEffect.implementation.getEffectStart(),duration:{value:null,units:'rounds',expiry:'turnEnd'},flags:{[ID]:{managed:true,commonAction:'disengage',sourceActor:a.actor.uuid,sourceTurn:`${game.combat?.round}:${game.combat?.turn}`,recipe:{expiry:'currentEnd'},seconds:6,started:game.time.worldTime}}}]);
 }else if(kind==='rally'){
  const rolls=await roll(tx,'damage:rally',{actor:a.actor.uuid,kind:'formula',formula:`${formula} + ${p.rallyBonus??'floor(@classes.fighter.levels / 2)'}`,type:'temphp',rollData:a.actor.getRollData(),label:a.item.name});
  tx.results.push({name:target.name,outcome:'effect',...await applyDamage(tx,'rally',a,target,damageParts(rolls))});return true;
 }else if(kind==='swap'){
  const consent=await chooseAbility(tx,'swap-consent',target.actor,'Согласиться на подмену',[{id:target.uuid,name:`Поменяться местами с ${source.name}`,img:source.texture.src}]);if(!consent)throw new Error('Подмена отменена.');
  const destination={x:target.x,y:target.y,elevation:target.elevation},origin={x:source.x,y:source.y,elevation:source.elevation};
  if(source.object.checkCollision(target.object.center,{type:'move',mode:'any'})||target.object.checkCollision(source.object.center,{type:'move',mode:'any'}))throw new Error('Между существами препятствие.');
  const chosen=await chooseAbility(tx,'swap-ac',a.actor,'Кому дать бонус КЗ',[source,target].map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));if(!chosen)throw new Error('Подмена отменена.');
  const rs=await roll(tx,'attackBonus:swap',{actor:a.actor.uuid,kind:'formula',formula,rollData:a.getRollData(),label:a.item.name});
  await moveThroughAreas(source,[{...destination,action:'nativeFlowForced'}],{animate:false},tx);await moveThroughAreas(target,[{...origin,action:'nativeFlowForced'}],{animate:false},tx);
  if(tracksCost(a.actor,'movement')){const budget=economy(a.actor);budget.combat=combatFor(a.actor)?.id;budget.movement+=convertRange(5);await a.actor.setFlag(ID,'budget',budget);}
  await applyEffects(a,tx,[fromUuidSync(chosen).actor],{extra:{replaceNative:true,acBonus:rs[0].total,expiry:'sourceStart',seconds:6}});
 }else if(kind==='command'){
  const weapons=target.actor.items.contents.flatMap(i=>[...i.system.activities??[]]).filter(w=>w.type==='attack'&&mechanicConditions({weapon:true},w)&&(w.item.type!=='weapon'||equipped(w.item)));
  const weaponId=await chooseAbility(tx,'command-weapon',target.actor,'Атака по приказу',weapons.map(w=>({id:w.uuid,name:w.item.name,img:w.item.img})));if(!weaponId)throw new Error('Союзник отказался от атаки.');
  const weapon=weapons.find(w=>w.uuid===weaponId),victims=canvas.scene.tokens.filter(t=>t.actor&&t.actor.uuid!==target.actor.uuid&&visible(target,t)&&distanceAt(target,t)<=(rangeDistance(weapon,true)??convertRange(5)));
  const victimId=await chooseAbility(tx,'command-target',target.actor,'Цель атаки по приказу',victims.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));if(!victimId)throw new Error('Цель не выбрана.');
  const victim=fromUuidSync(victimId);validateRange(weapon,[victim]);const used=await consume(weapon,{consume:{action:false}});await spendResponse(tx,target.actor,'reaction');
  tx.extraRiders.command={formula,source:a.item.uuid};tx.maneuvers[`${target.actor.uuid}:command`]=true;
  await stage(tx,used.activity,[victim],'command');return true;
 }else if(p.trigger==='check'){
  await roll(tx,'attackBonus:check',{actor:a.actor.uuid,kind:'formula',formula,rollData:a.getRollData(),label:a.item.name});
 }
 tx.results.push({name:target?.name??a.actor.name,outcome:'effect'});return true;
}
// Resolve movement reactions inside the current action journal. Reuse the normal
// detector and native movement/area steps, without nesting the GM action queue.
async function maneuverWalk(tx,token,destination,key,action='walk',{reaction=false}={}){
 if(action==='displace')action='nativeFlowForced';
 const detector=game.modules.get(ID).api.opportunities,ignored=new Set(),path=[{...destination,action}];
 const move=points=>moveThroughAreas(token,reaction?points.map(p=>({...p,action:'nativeFlowForced'})):points,{nativeFlowOpportunityResolved:true,nativeFlowAreasResolved:true,animate:true},tx);
 for(let n=0;n<100;n++){
  if(!['displace','nativeFlowForced','fall'].includes(action)&&(incapacitated(token.actor)||speed(token.actor)<=0||['grappled','restrained'].some(s=>token.actor.statuses.has(s))))return;
  const matches=detector.opportunities(token,path,ignored),first=matches[0];if(!first){await move(path);return;}
  if(Math.hypot(token.x-first.boundary.x,token.y-first.boundary.y)>.01&&!await move([first.boundary]))return;
  const matchesHere=matches.filter(m=>m.enemy.id===first.enemy.id&&m.index===first.index&&Math.abs(m.t-first.t)<.002);
  for(const choice of matchesHere)ignored.add(choice.key);
  const choices=[];for(const match of matchesHere)if(match.kind!=='brace'||await movementReactionAvailable(match.activity))choices.push(match);
  if(!choices.length)continue;
  const selected=await chooseAbility(tx,`move-reaction:${key}:${first.enemy.id}:${n}`,first.enemy.actor,'Реакция на перемещение',choices.map(o=>({id:o.key,name:o.activity.item.name,img:o.activity.item.img})));
  const chosen=choices.find(c=>c.key===selected);if(!chosen)continue;
  const used=await consume(fromUuidSync(chosen.activity.uuid),{consume:{action:false}});await spendResponse(tx,chosen.enemy.actor,'reaction');
  if(chosen.kind==='brace')await maneuverUse(tx,used.activity,[token],`${key}:brace:${chosen.enemy.id}`);else await stage(tx,used.activity,[token],`${key}:movement-oa:${chosen.enemy.id}`);
 }
 throw new Error('Слишком много реакций на перемещение.');
}
export async function movementReactionAvailable(activity){await repairActorResources(activity.actor);return !!await payableUsage(fromUuidSync(activity.uuid));}
const damageParts=rolls=>dnd5e.dice.aggregateDamageRolls(rolls.map(r=>Roll.fromData(r.data)),{respectProperties:true}).map(normalizeRoll);
const onceKey=tx=>game.combat?.started?turn().split(':').slice(0,3).join(':'):tx.id;
import {conflicts,panelOnly,useNative} from './runtime.mjs';
export {conflicts};
export function conflictWarning(){
 const names=conflicts().map(id=>game.modules.get(id).title||id);
 return names.length ? `Для автоматизации Native Flow отключите ${names.join(', ')}.` : '';
}

export async function useActivity(uuid,options={}){
 if(panelOnly())return useNative(uuid,options);
 let a=resolveActivity(uuid);if(!a?.actor?.isOwner)throw new Error('Нет доступа к способности.');
 if(talentKey(a)==='avatar')options={...options,configure:false,targetUuids:[tokenOf(a.actor)?.uuid].filter(Boolean)};
 checkTalentCost(a);
 const held=readyRelease(a);if(held){validateReadyRelease(a);if(!held.spell&&!held.common)return useActivity(held.source,{...options,readyRelease:a.item.uuid,activationOverride:'reaction'});options={...options,readyRelease:a.item.uuid,activationOverride:'reaction',usageConfig:readyUsage(a,options.usageConfig??{})};if(held.common==='hide'){const config=options.readyHide??await hideOptions(a.actor);if(config===false)return {cancelled:true};options.readyHide=config;}}
 validateReady(a,options.ready);
 if(monkD20Rule(a.item,{kind:'save'}))throw Error('Алмазная душа предлагается после проваленного спасброска. Начните с самого спасброска.');
 if(profile(a.item).metamagic)throw new Error('Этот вариант метамагии выбирается при сотворении заклинания; Усиленное и Ищущее — после соответствующего броска.');
 if(identifier(a.item)==='infuse-item'){
  const choices=a.actor.items.filter(i=>infusionRule(i)).flatMap(i=>i.system.activities.contents.filter(v=>v.type==='enchant'||v.type==='summon'));
  if(!choices.length)throw new Error('Сначала выберите известные инфузии при повышении уровня изобретателя.');
  const selected=await rpc(owner(a.actor),'choose',{actor:a.actor.uuid,title:'Известные инфузии',choices:choices.map(v=>({id:v.uuid,name:v.item.name,img:v.item.img}))});
  if(!selected)return {cancelled:true};if(!choices.some(v=>v.uuid===selected))throw new Error('Недопустимая инфузия.');return useActivity(selected,options);
 }
 if(profile(a.item).cunningStrike)throw new Error('Хитрый удар выбирается после попадания: добавьте Скрытую атаку, затем выберите эффект и его стоимость в d6.');
 validatePactUse(a);
 if(a.item.getFlag(ID,'dropped')&&!a.item.system.equipped)throw new Error('Оружие выбито. Сначала поднимите и экипируйте его в листе персонажа.');
 validateWandUse(a,options.usageConfig??{});
 if(a.type==='cast'){
  const spell=await linkedSpell(a);
  a=primaryActivity(spell)??spell.system.activities.contents[0];
 }
 if(a.type==='forward'){
  options={...options,usageConfig:{...options.usageConfig,cause:{activity:a.relativeUUID},consume:{resources:false,spellSlot:false}}};
  a=a.item.system.activities.get(a.activity.id);if(!a)throw new Error('Не найдена связанная активность.');
 }
 a=spellObjectActivity(conjureActivity(demonActivity(steedActivity(familiarActivity(a.flags?.[ID]?.independentActivity?a:primaryActivity(a.item)??a)))));if(profile(a.item).versatile2014||identifier(a.item)==='eldritch-blast')a=adaptActivity(a);validateStoredUse(a);
  if(managedSummonHarmless(a.actor)&&(a.type==='attack'||spellLike(a))&&!canFamiliarAttack(a))throw new Error('Этот магический объект не может атаковать или творить заклинания.');
 if(a.item.getFlag(ID,'formStored')||formState(a.actor)&&spellLike(a))throw new Error('В этой форме нельзя творить заклинания или использовать прежние способности.');
 if((castsSpell(a)||storedSpell(a.item)&&a.duration.concentration)&&!rageAllowsCasting(a.actor))throw new Error('Во время ярости нельзя творить заклинания или поддерживать концентрацию.');
 if(!['attack','save','damage','heal','utility','enchant'].includes(a.type)&&!profile(a.item).mageHand&&!nativeSummonManaged(a)){
  ui.notifications.info('Для этой механики открывается штатное применение dnd5e. Автоматический откат Native Flow для неё пока недоступен.');
  const result=await a.use({...options.usageConfig,nativeFlowBypass:true},{configure:options.configure!==false});
  return {status:result?'native':'cancelled'};
 }
 const resources=await repairActorResources(a.actor);
 if(resources.unresolved.some(r=>r.itemId===a.item.id))throw new Error(`В «${a.item.name}» не найдена ссылка на расходуемый ресурс.`);
 const warning=conflictWarning();
 if(warning)throw new Error(warning);
 if(inFlight.has(a.actor.uuid)||isPicking())throw new Error('Сначала завершите предыдущее действие.');
 inFlight.add(a.actor.uuid);
 try{
  if(activityProfile(a).freeResources)options={...options,usageConfig:{...options.usageConfig,consume:{...options.usageConfig?.consume,resources:false}}};
  let wizardUsage=readyRelease(a)?options.usageConfig??{}:await draftWizardFree(a,options.usageConfig??{});if(wizardUsage===null)return {cancelled:true};
  wizardUsage=await draftPhantasmal(a,wizardUsage,options);if(wizardUsage===null)return {cancelled:true};options={...options,usageConfig:wizardUsage};
  a=wizardIllusionActivity(phantasmalActivity(a,wizardUsage));
  const illusionAction=await draftWizardIllusion(a,options);if(illusionAction?.cancelled)return {cancelled:true};if(illusionAction){options={...options,activationOverride:illusionAction.cost};a=wizardMinorActivity(a,illusionAction.cost);}
  const prepared=options.ready&&!castsSpell(a)?{activity:a,usage:options.usageConfig??{}}:await prepareUsage(a,options.configure!==false&&!readyRelease(a),storedUsage(a,enchantmentUsage(a,{...options.usageConfig,...(freeManeuver(a.item,{})?{consume:{resources:false,spellSlot:false}}:{}),nativeFlowBypass:true})));
  if(!prepared)return {cancelled:true};
  if(a.type==='enchant')prepared.usage.nativeFlowEnchantmentSelected=options.configure!==false||Object.hasOwn(options.usageConfig??{},'enchantmentProfile');
  const metamagic=a.item.getFlag(ID,'slowCompletion')||readyRelease(a)?[]:await draftMetamagic(prepared.activity,{options:options.metamagic,decisions:options.decisions});prepared.activity=applyMetamagic(prepared.activity,metamagic);validateMetamagicCasting(prepared.activity);validateReady(prepared.activity,options.ready);
  const dispel=await draftDispel(prepared.activity,options);if(dispel?.cancelled)return {cancelled:true};if(dispel)options={...options,activationOverride:dispel.cost??options.activationOverride,dispelTarget:dispel.selection};
  const areaConfig=!options.ready&&areaRule(a)?options.areaConfig??await areaOptions(prepared.activity):undefined;if(areaConfig===false)return {cancelled:true};
  const familiarTouch=options.ready?false:await draftFamiliarTouch(prepared.activity,options,{rpc,owner});if(familiarTouch===null)return {cancelled:true};
  let selection,position=options.position,targets=options.ready||options.dispelTarget||a.type==='summon'?[]:options.targetUuids??options.targetTokens?.map(t=>(t.document??t).uuid);
  if(a.type==='enchant'&&a.enchant.self)targets=[tokenOf(a.actor)?.uuid].filter(Boolean);
  if(!options.ready&&profile(a.item).selfTeleport){
   if(position)targets=[prepared.activity.getUsageToken()?.uuid].filter(Boolean);
   else{
    selection=await pickTargets(prepared.activity);
    if(!selection)return {cancelled:true};
    position=selection.position;targets=selection.tokens.map(t=>t.uuid);
   }
  }
  if(!options.ready&&profile(a.item).mageHand){if(!position){selection=await pickTargets(prepared.activity);if(!selection)return {cancelled:true};position=selection.position;}targets=[tokenOf(a.actor).uuid];}
  if(!options.ready&&hunterVolley(a)&&!position){const source=tokenOf(a.actor);position=await pickManeuverDestination({token:source.uuid,maximum:Infinity,pointOnly:true,vertical:true,label:'Залп · выберите видимый центр области радиусом 10 футов'});if(!position)return {cancelled:true};}
  if(!targets){
   if(options.targeting==='existing')targets=[...game.user.targets].map(t=>t.document.uuid);
   else {selection=await pickTargets(prepared.activity,areaConfig);if(!selection)return {cancelled:true};targets=selection.tokens.map(t=>(t.document??t).uuid);}
  }
  if(!options.ready&&!targets.length&&prepared.activity.target.affects.type==='self')targets=[tokenOf(a.actor)?.uuid].filter(Boolean);
  return await rpc(gm(),'use',{activity:a.uuid,ready:options.ready,readyRelease:options.readyRelease,readyHide:options.readyHide,targets,dispelTarget:options.dispelTarget,position,area:selection?.regionData??options.areaData,areaConfig,allocation:options.allocation??selection?.allocation,forms:options.formUuids,familiarTouch,opportunity:!!options.opportunity,mountedAttempt:options.mountedAttempt,summonConfig:options.summonConfig,usage:safe(prepared.usage),metamagic,...manualRollOptions(options.interactive),rollMode:options.rollMode??0,cost:options.activationOverride,decisions:options.decisions});
 }finally{inFlight.delete(a.actor.uuid);Hooks.callAll('nativeFlowUpdated');}
}

async function consume(a,usage={}){
 checkTalentCost(a);
 usage=readyUsage(a,storedUsage(a,delayedUsage(a,enchantmentUsage(a,usage))));
 validateElementalUsage(a,usage);validateWarlockUsage(a,usage);validatePactUse(a,usage);validateWizardFree(a,usage);validateWandUse(a,usage);
 await validateSpellSlotLimit(a,usage,castsSpell(a));const slotsBefore=spellSlotValues(a.actor);
 const result=await a.use({...usage,nativeFlowBypass:true,subsequentActions:false,create:{...usage.create,measuredTemplate:false,summons:false},consume:usage.consume===false?false:{...usage.consume,action:false}},{configure:false},{create:false});
 if(result)await payTalent(a);
 if(!result)throw new Error(`Не удалось применить «${a.item.name}»: проверьте ячейки и связанные ресурсы.`);
 const source=result.message?.system??result.message?.data?.system??{},scaled=adaptActivity(a,source.scaling??usage.scaling??0);
 const consumed=a.createConsumedFlag(a.actor,source.deltas);if(consumed)scaled.item.updateSource({'flags.dnd5e.consumed':consumed});
 // The system returns both created and retired concentration effects.
 const concentration=result.effects?.find(e=>e.statuses?.has('concentrating')&&a.actor.effects.has(e.id))
  ??a.actor.concentration?.effects.find(e=>(e.getFlag('dnd5e','activity')?.uuid??e.system.origin?.activity)===a.uuid);
 if(usage.concentration?.begin&&!concentration)throw Error('Не удалось начать концентрацию. Проверьте действующие эффекты.');
 const seconds=durationSeconds(scaled.duration);
 if(concentration&&seconds)await concentration.setFlag(ID,'concentrationTimer',{started:game.time.worldTime,seconds});
 return {activity:scaled,concentration,result,slotReceipt:spellSlotReceipt(a.actor,slotsBefore)};
}

// Native status callbacks can outlive Actor.update. Journal boundaries must
// include their actual condition documents, not a transient HP/exhaustion value.
async function settleStatusScope(scope){
 await Promise.all((scope??[]).map(uuid=>fromUuidSync(uuid,{strict:false})).filter(Boolean).map(settleNativeStatuses));
}
async function run(data,user){
 await Promise.all(actors().map(settleNativeStatuses));
 await reconcileEffects();await syncAuras();await syncAreas();
 let a=resolveActivity(data.activity);if(!a?.actor?.testUserPermission(user,'OWNER'))throw new Error('Нет прав на применение.');
 if(identifier(a.item)==='infuse-item')throw new Error('Выберите известную инфузию в панели.');
 if(managedSummonHarmless(a.actor)&&(a.type==='attack'||spellLike(a))&&!canFamiliarAttack(a))throw new Error('Этот магический объект не может атаковать или творить заклинания.');
 if(a.item.getFlag(ID,'formStored')||formState(a.actor)&&spellLike(a))throw new Error('В этой форме нельзя творить заклинания или использовать прежние способности.');
 const held=validateReadyRelease(a,data.readyRelease);validateReady(a,data.ready);if(data.ready&&data.readyRelease)throw Error('Нельзя одновременно подготовить и выпустить действие.');
 if(data.cost&&data.cost!=='reaction'&&!user.isGM&&!((profile(a.item).dispelMagic&&spellBreaker(a.actor)||wizardMinorBonus(a))&&['action','bonus'].includes(data.cost)))throw new Error('Изменять расход действий может мастер.');
 if(identifier(a.item)==='unarmed-strike'||profile(a.item).versatile2014)a=adaptActivity(a);
 a=wizardMinorActivity(phantasmalActivity(spellObjectActivity(steedActivity(familiarActivity(a))),data.usage??{}),data.ready?null:data.cost);const nativeActivity=a,baseActivity=adaptActivity(a,data.usage?.scaling??0);a=applyMetamagic(baseActivity,data.metamagic??[]);validateReady(a,data.ready);
 validateHunterActivity(a);validateWandUse(a,data.usage??{});validateMonk2014(a);validateInfusionPower(a);validateArmorerActivity(a,{endOfTurn:!!data.armorerEnd&&user.isGM});validateStoredUse(nativeActivity);validateElementalUsage(nativeActivity,data.usage);validateSorceryActivity(nativeActivity);validateBardActivity(nativeActivity);validateWizardRestActivity(nativeActivity);validateMetamagicCasting(a);if(!held){validateRogueCasting(a);await validateWildCasting(a);}
 if(recipes(a.actor).some(r=>r.gaseous)&&(a.type==='attack'||spellLike(a)))throw new Error('В газообразной форме нельзя атаковать или творить заклинания. Ресурсы не потрачены.');
 let targets=descriptors(data.targets);if(new Set(data.targets).size!==data.targets.length)throw new Error('Выберите разные цели.');if(!data.ready&&metamagicData(a)?.options.some(o=>o.option==='twinned-spell'&&o.edition==='2014')&&targets.length!==2)throw new Error('Для Сдвоенного заклинания 2014 выберите два разных существа.');
 validateWarlockUsage(a,data.usage,targets);validatePactUse(a,data.usage);if(!data.ready)validateSlowAttack(a);delayedCasting(a);
 const mechanics=activityProfile(a);validateAreaOptions(a,data.areaConfig);if(!data.ready&&mechanics.mageHand)validateMageHandPosition(a,data.position);if(mechanics.mageHandControl&&!activeMageHand(a.actor))throw Error('Сначала призовите магическую руку.');if(mechanics.versatile2014&&!versatileEligible(a,targets[0]))throw Error('Нужна ваша магическая рука в пределах 5 футов от цели; способность используется только в свой ход.');
 if((castsSpell(a)||storedSpell(a.item)&&a.duration.concentration)&&!rageAllowsCasting(a.actor))throw new Error('Во время ярости нельзя творить заклинания. Ресурсы не потрачены.');
 if(identifier(a.item)==='fangs-of-the-fire-snake')throw new Error('Клыки огненной змеи выбираются при начале действия Атака и при попадании безоружным ударом.');
 if(mechanics.rageAction)validateRageAction(a.actor,mechanics.rageAction);
 if(mechanics.effect?.rage&&edition(a.item)==='2024'&&a.actor.system.attributes.ac.equippedArmor?.system.type.value==='heavy')throw new Error('В тяжёлых доспехах нельзя войти в ярость. Ресурс не потрачен.');
 if(mechanics.grapple)throw new Error('Атака с захватом выбирается после попадания в свой ход.');
 if(a.flags?.[ID]?.bindingAid)throw Error('Помощь в освобождении предлагается перед спасброском от паралича или опутывания и при освобождении из захвата.');
 if(mechanics.pactSmite)throw Error('Мистическая кара выбирается после попадания оружием договора.');
 if(mechanics.tomb)throw Error('Гробница Левистуса выбирается реакцией при получении урона.');
 if(mechanics.counterspell)throw Error('Контрзаклинание предлагается реакцией, когда другое существо творит видимое заклинание.');
 if(!data.ready&&mechanics.selfTeleport){
  if(targets.length!==1||targets[0].actor.uuid!==a.actor.uuid)throw Error('Для телепортации выберите токен самого заклинателя.');
  validateTeleportPoint(targets[0],data.position,mechanics.selfTeleport);
 }
 if(mechanics.spellThief)throw new Error('Вор заклинаний предлагается реакцией, когда другое существо направляет на вас заклинание.');
 if(mechanics.requiresFlurry)throw new Error('Эта способность выбирается после попадания атакой Града ударов.');
 if(!data.area&&!data.ready&&a.target.template.type&&!user.isGM)throw new Error('Сначала разместите область способности.');
 if(!data.ready){
  targets=validatedTargets(a,targets,data.area);data.targets=targets.map(t=>t.uuid);
 }
 validateTalent(a,targets,data.ready);
 if(talentKey(a)==='tremor'){targets=targets.filter(t=>t.actor.uuid!==a.actor.uuid);data.targets=targets.map(t=>t.uuid);}
 if(!data.ready&&!targets.length&&!['utility','summon'].includes(a.type)&&!mechanics.area&&!fireAreaCanAffectWeb(a,data.area))throw new Error('Не выбрана цель или в области нет существ. Ресурсы не потрачены.');
 if(targets.some(t=>invalidSpellObjectTarget(a,t.actor))||mechanics.sleep&&targets.some(t=>nonCreatureSpellObject(t.actor)))throw Error('Эта способность не может выбрать магическую силу своей целью.');
 const fangs=data.ready?null:await availableFireFangs(a,data.cost??actionCost(a));
 a=prepareFamiliarTouch(a,targets,data.familiarTouch);
 const mountedReach=takeMountedOpportunity(data.mountedAttempt,a,targets,data.cost);
 if(!data.ready&&!mechanics.area)validateRange(fangs?fireFangsActivity(a):a,mountedReach?[mountedReach]:targets);validateDemonTargets(a,targets);
 if(!data.ready&&mechanics.seeTarget&&(!targets.length||targets.some(t=>!visible(tokenOf(a.actor),t))))throw new Error('Нужно выбрать видимую цель. Ресурс не потрачен.');
 if(!data.ready&&mechanics.area?.kind!=='guardians'&&mechanics.area&&!data.area)throw new Error('Сначала разместите постоянную область.');
 if(!data.ready){validateBardGrant(a,targets);validateAlchemist(a,targets,data.usage);validateRestoration(a,targets);validateArtillerist(a,targets);validateBattleSmith(a,targets);validateBeastMaster(a,targets);validateAnimalActivity(a,targets);validateWizardCombat(a);}
 const cost=data.ready?'action':held?'reaction':data.cost??actionCost(a,targets),unarmed=identifier(a.item)==='unarmed-strike',attack=!data.ready&&(!!mechanics.replaceAttack||a.type==='attack'&&(a.item.type==='weapon'||unarmed));
 validateEbon(a);
 if(ebon(a.item)==='bone'){targets=targets.filter(t=>t.actor.uuid!==a.actor.uuid);data.targets=targets.map(t=>t.uuid);}
 validateManeuverUse(a,targets);
 if(mechanics.requiresAttackAction&&combatFor(a.actor)&&!economy(a.actor).attacks&&!economy(a.actor).usedAttackAction)throw new Error('Сначала совершите действие Атака в этом ходу. Ресурс не потрачен.');
 if(mechanics.once==='turn'&&game.combat?.started&&a.actor.getFlag(ID,'once')?.[identifier(a.item)]===onceKey({}))throw new Error('Эта способность уже использована в этом ходу.');
 if(!canSpend(a.actor,cost,{attack,unarmed,activity:a,weapon:a.item,magic:magicAction(a),haste:!data.ready&&storedUseObject(a)}))throw new Error('Действие сейчас недоступно.');
 if(!data.ready&&mechanics.extraCost&&!canSpend(a.actor,mechanics.extraCost))throw new Error('Для этого манёвра также нужно свободное бонусное действие.');
 if(profile(a.item).effect?.unarmored&&targets.some(t=>t.actor.system.attributes.ac.equippedArmor))throw new Error('Цель должна быть без брони.');
 if(mechanics.effect?.bladesong&&(a.actor.system.attributes.ac.equippedShield||['medium','heavy'].includes(a.actor.system.attributes.ac.equippedArmor?.system.type.value)))throw new Error('Песнь клинков недоступна со щитом, средним или тяжёлым доспехом.');
 const scope=held?.common||mechanics.coverZone||mechanics.area||mechanics.fastHands?canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid):participants(a,targets),controller=companionOwner(a.actor);if(controller&&!scope.includes(controller.uuid))scope.push(controller.uuid);
 for(const uuid of animalScope(a))if(!scope.includes(uuid))scope.push(uuid);
 for(const uuid of beastMasterScope(a))if(!scope.includes(uuid))scope.push(uuid);
 for(const uuid of battleSmithScope(a))if(!scope.includes(uuid))scope.push(uuid);
 for(const uuid of artilleristScope(a))if(!scope.includes(uuid))scope.push(uuid);
 for(const uuid of alchemistScope(a))if(!scope.includes(uuid))scope.push(uuid);
 if(mechanics.dispelMagic&&!data.ready)for(const uuid of dispelScope(dispelGroups(a,targets,data.dispelTarget)))if(!scope.includes(uuid))scope.push(uuid);
 if(a.type==='enchant'||pactCommand(a)||mechanics.artificerTool||mechanics.tinkeringEnd)for(const uuid of enchantmentScope(a))if(!scope.includes(uuid))scope.push(uuid);
 for(const uuid of [...scope]){const actor=fromUuidSync(uuid,{strict:false});if(actor?.items.some(i=>profile(i).sacrificeInfusion))for(const other of enchantmentScope({actor}))if(!scope.includes(other))scope.push(other);}
 if(targets.some(t=>t.getFlag(ID,'stonePanel')))for(const t of targets){const f=fromUuidSync(t.getFlag(ID,'stonePanel')?.effect??'',{strict:false});if(f?.parent&&!scope.includes(f.parent.uuid))scope.push(f.parent.uuid);}
 for(const uuid of scope){const actor=fromUuidSync(uuid);await repairActorResources(actor);await settleNativeStatuses(actor);}
 let tx=await createCard({id:foundry.utils.randomID(),status:'running',activity:a.uuid,opportunity:!!data.opportunity,ready:data.ready,readyRelease:data.readyRelease,readyHide:data.readyHide,actor:a.actor.uuid,name:talentKey(a)?a.name:a.item.name,img:talentKey(a)?a.img:a.item.img,notices:coverage(a.item).issues,targets:data.targets,dispelTarget:data.dispelTarget,position:data.position,area:data.area,areaConfig:data.areaConfig,allocation:data.allocation,usage:data.usage,manual:!!data.manual,manualDamage:data.manualDamage??!!data.manual,alchemistFree:!!data.alchemistFree&&user.isGM,rollMode:data.rollMode,cost,decisions:user.isGM?data.decisions:undefined,rolls:{},results:[],choices:{},requests:[],scope,before:capture(scope),turn:turn()});
 executing++;
 try{
  if(!data.ready)await prepareHunterMulti(tx,a,targets,{choose:chooseAbility});
  let cannonUsage;
  if(!data.ready&&a.flags?.[ID]?.cannonCreate)cannonUsage=await prepareCannonCreation(tx,a,data.usage??{},{prepareSummons:prepareNativeSummons,choose:chooseAbility,roll,rpc,owner},data.summonConfig??{});
  if(!data.ready&&pactCommand(a))await preparePactCommand(tx,a,{choose:chooseAbility});
  if(!data.ready&&mechanics.sleep){targets=await chooseSleepTargets(tx,a,targets,{choose:chooseAbility});tx.targets=targets.map(t=>t.uuid);}
  if(!data.ready&&a.type==='enchant')await prepareEnchantment(tx,a,targets,{choose:chooseAbility});
   if(!data.ready&&a.type==='summon'&&!profile(a.item).mageHand&&!a.flags?.[ID]?.cannonCreate)tx.summons=await prepareNativeSummons(a,tx,data.usage??{},{config:{...data.summonConfig,...(!user.isGM&&demonKind(a)==='lesser-demon'?{source:undefined,sources:undefined}:{})},choose:chooseAbility,roll,rpc,owner});
   if(!data.ready&&mechanics.transform==='polymorph'){
    tx.forms={};
    for(const target of targets){
     if(edition(a.item)==='2014'&&legacyPolymorphImmune(target.actor))throw new Error('Превращение 2014 не действует на перевёртышей и цели с 0 хитами.');
     const expected=guardSnapshot(tx),expectedTurn=turn();
     const uuid=data.forms?.[target.uuid]??await rpc(owner(a.actor),'polymorph-select',{actor:a.actor.uuid,limit:polymorphLimit(target.actor)});
     if(expectedTurn!==turn()||fingerprint(capture(tx.scope))!==expected){const error=new Error('Участник или ход изменился во время выбора формы.');error.nativeFlowConflict=true;throw error;}
     if(!uuid)throw new Error('Выбор формы отменён. Ресурсы не потрачены.');
     const form=await fromUuid(uuid);validatePolymorphForm(target.actor,form);tx.forms[target.uuid]=uuid;
    }
   }
  await payPrimalCommand(tx,a.actor,{attack,cost,choose:chooseAbility});
  if(fangs){
   const chosen=await chooseAbility(tx,'attackAction:fangs',a.actor,'Действие Атака',[{id:fangs.uuid,name:fangs.name,img:fangs.img,detail:'1 Ци · огонь до конца хода · досягаемость +10 футов'}]);
   if(chosen){const original=fangs.system.activities.find(x=>x.type==='damage')??fangs.system.activities.contents[0],activation=original.item.clone({['system.activities.'+original.id+'.type']:'utility',['system.activities.'+original.id+'.activation.type']:'special'},{keepId:true}).system.activities.get(original.id);const used=await consume(activation),fangElement=await switchElement(tx,original,chooseAbility,true);await applyEffects(used.activity,tx,[a.actor],{extra:{unarmedFire:true,fangElement,expiry:'sourceEnd',seconds:6,replaceNative:true}});}
   a=adaptActivity(a);validateRange(a,targets);
  }
  // Direct maneuvers use the same resource/Relentless path as attack riders.
  const metaConfig=data.ready?{options:data.metamagic??[],cast:tx.id+':main'}:await configureMetamagicTargets(tx,baseActivity,targets,held?.spell?metamagicData(a)?.options??[]:data.metamagic??[],{choose:chooseAbility});
  for(const entry of held?.spell?[]:metaConfig.options)await payMetamagic(tx,baseActivity,entry,'cast:'+entry.option,{consume});
  const sorcery=a.item.getFlag(ID,'slowCompletion')||held?.spell||data.ready&&!castsSpell(a)?null:(cannonUsage??await ebonSummon(tx,nativeActivity,data.usage??{},chooseAbility)??await prepareBardUsage(tx,nativeActivity,data.usage??{},{choose:chooseD20})??await prepareWizardEye(tx,nativeActivity,data.usage??{},{choose:chooseAbility})??await preparePrimalUsage(tx,nativeActivity,data.usage??{},{choose:chooseAbility})??await prepareSteelUsage(tx,nativeActivity,data.usage??{},{choose:chooseAbility})??await prepareWardRecharge(tx,nativeActivity,data.usage??{},{choose:chooseAbility})??await prepareAlchemistUsage(tx,nativeActivity,data.usage??{},{choose:chooseAbility})??await prepareInfusionUsage(tx,nativeActivity,data.usage??{},{choose:chooseAbility})??await prepareSorceryUsage(tx,nativeActivity,data.usage??{},{choose:chooseAbility}));
  const used=data.ready&&!castsSpell(a)?{activity:a}:mechanics.maneuver&&['use','check'].includes(mechanics.trigger)?await invoke(tx,a.item,'main',mechanics.trigger,'special'):await consume(sorcery?.activity??nativeActivity,sorcery?.usage??data.usage);
  if(used){used.activity=held?.spell?readyTargetMetadata(used.activity,metaConfig):applyMetamagic(used.activity,metaConfig.options,metaConfig);if(a.item.getFlag(ID,'familiarDelivery'))used.activity=prepareFamiliarTouch(used.activity,targets,true);await finishMetamagicConcentration(used.activity,used.concentration);}

  if(!used)throw new Error('Применение отменено. Ресурсы не потрачены.');
  if(!held&&!data.ready&&!used.countered){
   const chosenElement=await switchElement(tx,used.activity,chooseAbility);
   if(chosenElement)used.activity=changeDamage(used.activity,chosenElement);
  }
  tx.flurryAttack=unarmed&&cost==='action'&&economy(a.actor).flurry>0;
  await spend(a.actor,cost,{attack,unarmed,activity:a,weapon:a.item,magic:magicAction(a),haste:!data.ready&&storedUseObject(a)});tx.maneuverDie=used.freeDie;
  if(!data.ready&&mechanics.extraCost)await spend(a.actor,mechanics.extraCost);
  if(!data.ready&&mechanics.once==='turn')await a.actor.setFlag(ID,'once',{...(a.actor.getFlag(ID,'once')??{}),[identifier(a.item)]:onceKey(tx)});
  if(castsSpell(a)&&a.activation?.type==='action'&&cost==='bonus')await deleteEffects(a.actor,a.actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.quickened&&!e.getFlag(ID,'recipe')?.persistentQuickened).map(e=>e.id));
  await finishSorceryUsage(tx,a.actor);
  if(!held)await prepareRogueCast(tx,a,data.ready?canvas.scene.tokens.filter(t=>t.actor):targets);
  tx.slotReceipt=used.slotReceipt??[];if(!held)await recordMetamagicCast(tx,used.activity,'main',{slotReceipt:tx.slotReceipt});
  tx.itemData=used.activity.item.toObject();tx.concentration=held?.spell?(held.originalConcentration?held.concentration:undefined):delayedCasting(a)?.concentration.uuid??used.concentration?.uuid;if(held){tx.readied=clone(held.release.getFlag(ID,'readyRelease'));await finishReadyRelease(a,data.readyRelease);}await settleStatusScope(scope);tx.paid=capture(scope);
  await persist(tx);await resolve(tx);await settleMountedStatus(tx,mountedApi());await finishDelayedCasting(sourceActivity(tx));await drainAreaEvents(tx);for(const k of Object.keys(tx.rolls))if(!tx.usedRolls[k])delete tx.rolls[k];await reconcileEffects();await syncAuras();await syncAreas();
  await resolveDemonRelease(tx,{roll});await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);return {messageId:tx.message.id,status:tx.status,results:tx.results,rolls:tx.rolls};
 }catch(e){
  if(e.nativeFlowConflict){await interrupt(tx,e);throw e;}
  try{await restoreRogueWorld(tx);await restore(tx.before);await syncAreas();}catch(restoreError){tx.error=`${e.message} Откат требует проверки: ${restoreError.message}`;}
  tx.error??=e.message;tx.status='error';await persist(tx);throw e;
 }finally{executing--;}
}

function sourceActivity(tx){return recordedActivity(tx.activity,tx.itemData,fromUuidSync(tx.actor));}
const specFor=(a,kind,config={})=>({actor:a.actor.uuid,activity:a.uuid,itemData:a.item.toObject(),kind,config,...(kind==='damage'&&a.type==='heal'?{healing:true}:{}),...(kind==='attack'&&a.flags?.[ID]?.weaponModes?{allowedAttackModes:a.flags[ID].weaponModes}:{} )});
async function chooseAbility(tx,key,actor,title,choices,offer){
 if(!offer&&(/^(counter:|spell-thief:|familiar-resistance:|ebon:guard:|stoneEscape:|move-consent:|binding:)/.test(key)||key.endsWith(':reaction')))offer={};
 if(offer){
  const response=await chatChoice(tx,key,actor,title,choices,{...offer,slots:reactionPayments});
  if(response)return response.selected;
 }
 if(tx.decisions?.['*']==='skip'&&!Object.hasOwn(tx.decisions,key)){tx.choices[key]=null;return null;}
 return choose(tx,key,actor,title,choices);
}
const actionSpent=(tx,actor,cost)=>tracksCost(actor,cost)&&!!tx.actionCosts?.[actor.uuid]?.[cost];
// A previous reaction can survive recalculation after its owner's next
// turn has begun. It still costs its spell slot/die and belongs in the old
// action log, but must not consume the owner's newly refreshed reaction.
async function spendResponse(tx,actor,cost,noAction=false){
 if(!noAction&&!(cost==='reaction'&&tx.renewedReaction===actor.uuid))await spend(actor,cost);
 recordAction(tx,actor,cost);
}
function recordAction(tx,actor,cost){if(!['action','bonus','reaction'].includes(cost)||!tracksCost(actor,cost))return;tx.actionCosts??={};tx.actionCosts[actor.uuid]??={};tx.actionCosts[actor.uuid][cost]=1;}
async function payableUsages(a,firstOnly=false){
 // Ask dnd5e to calculate costs without applying updates or creating chat messages.
 const base=a._prepareUsageConfig({create:false,consume:{action:false}}),configs=[...wizardFreeOptions(a).map(o=>wizardFreeUsage(a,o)),base];
 if(base.consume?.spellSlot&&a.requiresSpellSlot&&!a.getLinkedActivity(base.cause?.activity)){
  for(const [key,slot] of Object.entries(a.actor.system.spells??{})){
   const level=slot.level??Number(key.replace('spell',''));if(!slot.value||!Number.isFinite(level)||level<a.item.system.level||key===base.spell?.slot)continue;
   configs.push({...clone(base),spell:{...base.spell,slot:key},scaling:level-a.item.system.level});
  }
 }
 if(a.item.type!=='spell'&&a.consumption.targets.some(t=>t.type==='spellSlots'&&t.scaling.mode==='level'))for(let scaling=1;scaling<9;scaling++)configs.push({...clone(base),scaling});
 const result=[],seen=new Set();
 if(ebon(a.item)==='strike'&&a.item.system.uses.value>0){
  result.push({usage:{...clone(base),consume:{action:false,spellSlot:false,resources:false},scaling:0,nativeFlowEbonFree:true}});
  if(firstOnly)return result;
 }
 for(const config of configs){try{await validateSpellSlotLimit(a,config,castsSpell(a));}catch{continue;}const updates=await a._prepareUsageUpdates(config,{returnErrors:true});if(!updates||Array.isArray(updates))continue;
  const actorUpdates=foundry.utils.flattenObject(updates.actor??{});
  const slot=Object.keys(actorUpdates).map(k=>/^system\.spells\.([^.]+)\.value$/.exec(k)?.[1]).find(k=>k&&actorUpdates[`system.spells.${k}.value`]<a.actor.system.spells[k]?.value);
  const key=JSON.stringify([slot,config.scaling,config.spell?.slot,config.cause?.activity]);if(seen.has(key))continue;seen.add(key);result.push({usage:config,slot});if(firstOnly)break;
 }
 return result;
}
async function reactionPayments(item,trigger){
 const a=primaryActivity(item,trigger)??item.system.activities.contents[0];
 if(!a)return [];
 const payments=await payableUsages(a);
 return payments.filter(p=>p.slot||p.usage.nativeFlowWizardFree||p.usage.nativeFlowEbonFree).map((p,i)=>{
  const slot=item.actor.system.spells[p.slot];
  return {id:String(i),name:slot?`Ячейка ${slot.level??p.slot.replace('spell','')} уровня`:'Без ячейки',img:item.img,detail:slot?`Осталось ${slot.value}/${slot.max}`:'Особое применение'};
 });
}
async function payableUsage(a){return (await payableUsages(a,true))[0]?.usage??null;}
async function prepareInvocation(tx,item,activity,key){
 const payments=await payableUsages(activity),slots=payments.filter(p=>p.slot||p.usage.nativeFlowWizardFree||p.usage.nativeFlowEbonFree);
 // A resource decision is independent of whether the dice are rolled automatically.
 if(slots.length){
  const selected=await chooseAbility(tx,`slot:${key}`,item.actor,`Стоимость · ${item.name}`,slots.map((p,index)=>{if(p.usage.nativeFlowEbonFree)return {id:String(index),name:'Без ячейки · 1-й уровень',img:item.img,detail:'Один раз до долгого отдыха'};if(p.usage.nativeFlowWizardFree){const source=fromUuidSync(p.usage.nativeFlowWizardFree);return {id:String(index),name:`${source.item.name} · без ячейки`,img:source.item.img,detail:`${item.system.level}-й уровень`};}const s=item.actor.system.spells[p.slot];return {id:String(index),name:`Ячейка ${s.level??p.slot.replace('spell','')} уровня`,detail:`${s.label??p.slot} · осталось ${s.value}/${s.max}`};}));
  if(selected==null)return null;
  if(slots[Number(selected)]?.usage.nativeFlowEbonFree)return {usage:slots[Number(selected)].usage};
  return rpc(owner(item.actor),'prepare',{activity:activity.uuid,configure:false,usage:slots[Number(selected)].usage});
 }
 return rpc(owner(item.actor),'prepare',{activity:activity.uuid,configure:tx.manual});
}
// A negative reaction affects the caster, attacker or roller. The creature
// being protected can be on the reactor's side even when the attacker is not.
function suppressHostileReaction(reactor,initiator){
 if(game.settings.get(ID,'hostileReactionsOnAllies'))return false;
 if(reactor.uuid===initiator.uuid)return true;
 const source=tokenOf(reactor),target=tokenOf(initiator);
 if(!source||!target||source.disposition!==target.disposition)return false;
 const {FRIENDLY,HOSTILE}=CONST.TOKEN_DISPOSITIONS;
 return source.disposition===FRIENDLY||source.disposition===HOSTILE;
}
function targetsInitiator(p){
 return p.hostileToInitiator||p.counterspell||p.spellThief||p.counterattack||p.retaliateSave||p.attackPenalty||p.attackDisadvantage;
}
async function available(actor,trigger,a,target,attack,tx){
 const result=[];
 for(const item of actor.items){const p=eventProfile(item,trigger),candidate=(p.smite?item.system.activities?.find(a=>a.consumption.spellSlot):null)??primaryActivity(item,trigger)??item.system.activities?.contents[0],cost=p.assistAttack&&actor.uuid!==a.actor.uuid?'reaction':p.cost??candidate?.activation.type;
   if(!offerRebuke(item,trigger,a))continue;
   if(p.trigger!==trigger||!readySpell(item)||(!candidate?.canUse&&!p.resourceFreeReaction)||!canSpend(actor,cost)||actionSpent(tx,actor,cost))continue;
   if(p.staffShield&&(!staffShieldAvailable(candidate)||formState(actor)||!rageAllowsCasting(actor)))continue;
   if(targetsInitiator(p)&&suppressHostileReaction(actor,a.actor))continue;
   try{validateWarlockUsage({item,actor});if(candidate)validateMetamagicCasting(candidate);}catch{continue;}
   if(formState(actor)&&item.type==='spell')continue;
  if(item.type==='spell'&&!rageAllowsCasting(actor))continue;
  if(p.assistOnly&&actor.uuid===a.actor.uuid)continue;
  if(p.maneuver&&tx.maneuvers?.[`${actor.uuid}:${attack?.eventKey}`])continue;
  if(p.requiresAttack&&!attack)continue;
  if(p.excludeSelf&&target?.actor.uuid===actor.uuid||p.steelJolt&&!steelJoltFeature(actor))continue;
  if(p.steelDeflect&&(target?.getFlag(ID,'stonePanel')||target?.actor.getFlag(ID,'artilleristCannon')||nonCreatureSpellObject(target?.actor)))continue;
  if(p.monkDeflect&&!deflectEligible(item,a,attack))continue;
  if(p.projectedWard&&!canProjectWard(item))continue;
  if(!hunterEligible(item,a,target))continue;
  if(p.wizardIllusorySelf&&!canUseIllusorySelf(item))continue;
  if(p.pactSmite&&!isPactWeapon(a.item,actor))continue;
  if(p.requiresFlurry&&!tx.flurryAttack)continue;
  if(p.requiresRecipe&&!recipes(actor).some(r=>r[p.requiresRecipe]))continue;
  if(p.requiresEffect&&!actor.effects.some(e=>e.active&&identifier(fromUuidSync(e.getFlag(ID,'source')??e.origin??'',{strict:false})??{system:{}})===p.requiresEffect))continue;
  if(p.ownTurn&&combatFor(actor)?.combatant?.actor?.uuid!==actor.uuid)continue;
  if(p.grapple&&!canGrapple(actor,target))continue;
  if(p.woundedTarget&&resolutionHP(target.actor).value>=target.actor.system.attributes.hp.max)continue;
  if(p.cancelAdvantage&&!!attack?.options?.advantage===!!attack?.options?.disadvantage)continue;
  const source=tokenOf(actor),attacker=tokenOf(a.actor);
  if(p.attackerRange&&(!source||!attacker||distanceAt(source,attacker)>convertRange(p.attackerRange)))continue;
  if(p.seeAttacker&&!visible(source,attacker))continue;
  if(p.attackerMustHear&&(!source||!attacker||a.actor.statuses.has('deafened')||actor.statuses.has('silenced')||CONFIG.Canvas.polygonBackends.sound.testCollision(source.object.center,attacker.object.center,{type:'sound',mode:'any'})))continue;
  if(p.charmImmunityBlocks&&a.actor.system.traits.ci.value.has('charmed'))continue;
  if(p.attackerImmuneCondition&&a.actor.system.traits.ci.value.has(p.attackerImmuneCondition))continue;
  if(p.defenderRange&&(!source||distanceAt(source,target)>convertRange(p.defenderRange)))continue;
  if(p.seeDefender&&!visible(source,target))continue;
  if(p.assistAttack&&actor.uuid!==a.actor.uuid&&(!source||!attacker||distanceAt(source,attacker)>convertRange(p.assistAttack)))continue;
  if(p.counterattack&&!counterWeapons(actor,attacker,p.counterattack).length)continue;
  if(p.sacrificeInfusion&&!activeInfusions(actor).length)continue;
  if(p.secondaryHit==='sweep'&&!sweepTargets(a,target).length)continue;
  if(p.rider&&!mechanicConditions(p.rider,a,target,attack))continue;
  if(p.once==='turn'&&actor.getFlag(ID,'once')?.[identifier(item)]===onceKey(tx))continue;
  if(p.rider?.sneak){
   if(attack?.options.disadvantage&&!attack?.options.advantage)continue;
   if(!attack?.options.advantage&&!canvas.scene.tokens.some(t=>t.actor&&t.actor.uuid!==a.actor.uuid&&t.disposition*target.disposition===-1&&!incapacitated(t.actor)&&distanceAt(t,target)<=convertRange(5)))continue;
  }
  if(p.resourceFreeReaction||candidate&&await payableUsage(candidate)||freeManeuver(item,tx))result.push(item);
 }
 return result;
}
function freeManeuver(item,tx){return profile(item).maneuver&&edition(item)==='2024'&&item.actor.items.some(i=>identifier(i)==='relentless')&&item.actor.getFlag(ID,'once')?.relentless!==onceKey(tx);}
function d20Rule(item,spec,result){
 const monk=monkD20Rule(item,spec);if(monk)return monk;
 const infusion=infusionD20Rule(item,spec);if(infusion)return infusion;
 const p=profile(item),kind=spec.kind==='concentration'?'save':spec.kind;
 if(p.postRoll?.kinds.includes(kind))return p.postRoll;
 // Managed skill checks do not enter the native pre-roll RPC wrapper. Reuse
 // the existing maneuver invocation here, without recursively queueing it.
 const skill=spec.config?.skill,ability=spec.config?.ability??fromUuidSync(spec.actor)?.system.skills?.[skill]?.ability;
 if(kind==='check'&&skill&&!result?.options?.nativeFlowManeuverChecked&&p.trigger==='check'&&p.checkSkills?.[skill]===ability)return {kinds:['check'],self:'only',formula:p.maneuverDie??'@scale.battle-master.superiority-dice',cost:'special',maneuver:true};
 return null;
}
function d20Eligible(source,item,spec,result){
 const rule=d20Rule(item,spec,result),roller=fromUuidSync(spec.actor);if(!rule||!roller)return false;
 if(rule.sign<0&&suppressHostileReaction(source,roller))return false;
 if(rule.failedOnly&&failedD20(spec,result)===false)return false;
 if(rule.setD20&&result?.dice?.find(d=>d.faces===20)?.results?.filter(d=>d.active!==false).some(d=>d.result>=rule.setD20))return false;
 const same=source.uuid===roller.uuid;if(rule.self==='only'&&!same||rule.self==='exclude'&&same)return false;
 const a=tokenOf(source),b=tokenOf(roller);
 if(!same&&(rule.range&&(!a||!b||distanceAt(a,b)>convertRange(rule.range))||rule.seeRoller&&(!a||!b||!visible(a,b))))return false;
 if(rule.rollerMustHear&&(roller.statuses.has('deafened')||source.statuses.has('silenced')||a&&b&&CONFIG.Canvas.polygonBackends.sound.testCollision(a.object.center,b.object.center,{type:'sound',mode:'any'})))return false;
 if(rule.charmImmunityBlocks&&roller.system.traits.ci.value.has('charmed'))return false;
 return true;
}
function d20Sources(spec){return ['attack','save','check','concentration'].includes(spec.kind)?actors().filter(a=>a.items.some(i=>d20Eligible(a,i,spec))):[];}
async function chooseD20(tx,key,actor,title,choices){
 if(/^d20:.*:\d+$/.test(key)||key.startsWith('bonus:')){
  if(tx.common==='d20-adjustment'&&!tx.nativeCheck&&game.settings.get(ID,'chatReactions')){
   // Never expose secret rolls, spend reactions on batch initiative or
   // change resolved death saves without the system's original workflow.
   choices=choices.filter(c=>!c.reaction&&actor.uuid===tx.actor);
   if(!choices.length)return null;
  }
  const response=await chatChoice(tx,key,actor,title,choices);
  if(response)return response.selected;
 }
 const scope=tx.scope??[tx.actor],before=guardSnapshot(tx),expectedTurn=turn();let selected;
 if(tx.message)selected=await chooseAbility(tx,key,actor,title,choices);
 else {selected=await rpc(owner(actor),'choose',{actor:actor.uuid,title,choices});if(selected===false||selected==='skip')selected=null;if(selected&&!choices.some(c=>c.id===selected))throw new Error('Недопустимый выбор способности.');tx.choices[key]=selected;}
 if(expectedTurn!==turn()||fingerprint(capture(scope))!==before){const error=new Error('Участник или ход изменился во время выбора модификатора броска.');error.nativeFlowConflict=true;throw error;}
 return selected;
}
async function adjustD20(tx,key,spec,raw){
 if(!['attack','save','check','concentration'].includes(spec.kind)||!raw?.length)return raw;
 await consumeHelpRoll(tx,spec,raw);
 const result=clone(raw),roller=fromUuidSync(spec.actor),used=new Set(spec.skipD20Features??[]);tx.d20Adjustments??={};tx.d20Adjustments[key]=[];
 tx.d20Replacements??={};delete tx.d20Replacements[key];
 for(const source of d20Sources(spec)){
  if(!(tx.scope??[]).includes(source.uuid))continue;
  await repairActorResources(source);
  let step=0;
  while(true){
   const choices=[];
   for(const item of source.items){if(used.has(item.uuid)||!d20Eligible(source,item,spec,result[0]))continue;const p=profile(item),rule=d20Rule(item,spec,result[0]),a=(rule.activityId?item.system.activities.get(rule.activityId):primaryActivity(item))??item.system.activities.contents[0],cost=rule.cost??p.cost??a?.activation.type;
    if(!a?.canUse||!(rule.allowIncapacitated&&cost==='special'||canSpend(source,cost))||actionSpent(tx,source,cost))continue;
    if(await payableUsage(a)||rule.maneuver&&freeManeuver(item,tx))choices.push(item);
   }
   if(!choices.length)break;
   const choiceKey=`d20:${key}:${source.id}:${step++}`,selected=await chooseD20(tx,choiceKey,source,`Изменить бросок · ${roller.name}`,choices.map(i=>({id:i.uuid,name:i.name,img:i.img,reaction:(d20Rule(i,spec,result[0]).cost??profile(i).cost??primaryActivity(i)?.activation.type)==='reaction'}))),item=choices.find(i=>i.uuid===selected);if(!item)break;
   used.add(item.uuid);const rule=d20Rule(item,spec,result[0]),cost=rule.cost??profile(item).cost??'special';let sign=rule.sign??1;
   if(rule.chooseSign&&!suppressHostileReaction(source,roller)){const selectedSign=await chooseD20(tx,choiceKey+':sign',source,item.name,[{id:'plus',name:'Добавить 1d4'},{id:'minus',name:'Вычесть 1d4'}]);if(!selectedSign)continue;sign=selectedSign==='minus'?-1:1;}
   if(!d20Eligible(source,item,spec,result[0])||!(rule.allowIncapacitated&&cost==='special'||canSpend(source,cost)))throw new Error('Способность больше недоступна для этого броска.');
   if(!tx.message)Object.assign(tx,await createCard(tx));
   const invocation=`d20:${key}:${source.id}:${item.id}`,invoked=await invoke(tx,item,invocation,rule.trigger??(rule.maneuver?'check':undefined),cost,rule.allowIncapacitated&&cost==='special');if(!invoked)continue;
   if(rule.reroll){
    const replacementKey=`${key}:reroll:${item.id}`,old=result[0],again=await roll(tx,replacementKey,{...spec,repeatData:clone(old.data),repeatExtra:old.total-Number(old.data.total),skipD20Features:[...used],label:item.name+' · новый спасбросок'});
    result[0]=again[0];tx.d20Replacements[key]=clone(result[0].data);tx.d20Adjustments[key].push({source:source.uuid,item:item.uuid,reroll:replacementKey,delta:result[0].total-old.total});
    for(const entry of tx.d20Adjustments[replacementKey]??[])used.add(entry.item);continue;
   }
   let delta;if(rule.setSuccess){delta=Math.max(0,spec.config.target-result[0].total);}else if(rule.setD20){const die=result[0].dice.find(d=>d.faces===20),active=die.results.find(d=>d.active!==false);delta=rule.setD20-active.result;}else{const bonus=await roll(tx,`attackBonus:${invocation}`,{actor:source.uuid,kind:'formula',formula:invoked.freeDie??rule.formula,rollData:item.getRollData(),label:item.name});delta=sign*bonus.reduce((n,r)=>n+r.total,0);} result[0].total+=delta;result[0].formula+=` ${delta<0?'-':'+'} ${Math.abs(delta)}`;
   tx.d20Adjustments[key].push({source:source.uuid,item:item.uuid,delta});
  }
 }
 await optionalD20(tx,key,spec,result[0]);
  if(tx.d20Adjustments[key].length){tx.rollOverrides??={};tx.rollOverrides[key]={total:result[0].total,formula:result[0].formula,...(tx.d20Replacements[key]?{html:result[0].html}:{})};}
 return result;
}
function markManeuver(tx,item,attack){if(!profile(item).maneuver)return;tx.maneuvers??={};tx.maneuvers[`${item.actor.uuid}:${attack.eventKey}`]=true;}
function counterWeapons(actor,target,rule){const source=tokenOf(actor);return target&&source?actor.items.contents.filter(i=>(i.type!=='weapon'||i.system.equipped)&&i.system.activities).flatMap(i=>i.system.activities.contents).filter(a=>a.type==='attack'&&mechanicConditions(rule,a,target)&&distanceAt(source,target)<=(rangeDistance(a)??convertRange(5))+.05&&visible(source,target)):[];}
async function invoke(tx,item,key,trigger,costOverride,noAction=false){
 const d20Guard=key.startsWith('d20:')||item.type==='spell'||elementalDiscipline(item)?.spell?{snapshot:guardSnapshot(tx),turn:turn()}:null;
 const p=eventProfile(item,trigger);let base=primaryActivity(item,trigger)??item.system.activities.contents[0];
 let staffUsage;
 if(p.staffShield){
  // Do not materialize a hidden spell just to list a possible reaction.
  const cast=base;
  if(!staffShieldAvailable(cast))throw Error('Щит посоха больше недоступен.');
  const spell=await linkedSpell(cast);
  base=primaryActivity(spell)??spell.system.activities.contents[0];
  if(!base||identifier(spell)!=='shield'||!spell.getFlag(ID,'wandSpell')?.defenseStaff)throw Error('Нарушена связь Щита с посохом.');
  staffUsage=base._prepareUsageConfig({create:false,scaling:0,consume:{action:false,resources:false,spellSlot:false},cause:{activity:cast.relativeUUID,resources:true}});
  validateWandUse(base,staffUsage);
 }
 if(p.smite)base=item.system.activities.find(a=>a.consumption.spellSlot)??base;
 if((p.hitVariants||p.riderVariants)&&item.system.activities.size>1){const selected=await chooseAbility(tx,`${key}:variant`,item.actor,item.name,item.system.activities.map(a=>({id:a.uuid,name:a.name,img:a.img??item.img})));if(!selected)return null;base=item.system.activities.find(a=>a.uuid===selected);if(!base)return null;}
 const cost=costOverride??p.cost??base?.activation.type;if(actionSpent(tx,item.actor,cost))throw new Error('Это действие уже потрачено в рамках текущей атаки.');
 if(p.resourceFreeReaction&&!base){await spendResponse(tx,item.actor,cost);return {activity:null};}
 const prior=tx.invocations?.[key];
 let free=false;
 if(freeManeuver(item,tx)){
  const payable=await payableUsage(base),choice=await chooseAbility(tx,`payment:${key}`,item.actor,'Кость превосходства',[
   {id:'free',name:`${item.actor.items.find(i=>identifier(i)==='relentless').name} · 1d8`,detail:'Без расхода кости, один раз за ход'},...(payable?[{id:'die',name:'Потратить кость превосходства',detail:'Использовать кость своего уровня'}]:[])]);
  if(!choice)return null;
  free=choice==='free';
 }
 let prepared=staffUsage?{usage:staffUsage}:p.slotReduction?{usage:base._prepareUsageConfig({create:false,consume:{action:false}})}:free?{usage:{consume:{resources:false,spellSlot:false}}}:prior?.item===item.uuid&&!prior.free?{usage:prior.usage}:await prepareInvocation(tx,item,base,key);
 if(!prepared)return null;
  if(d20Guard&&(d20Guard.turn!==turn()||d20Guard.snapshot!==fingerprint(capture(tx.scope)))){const error=new Error('Участник или ход изменился во время подготовки способности.');error.nativeFlowConflict=true;throw error;}
 if(p.slotReduction){const slots=Object.entries(item.actor.system.spells).filter(([id,s])=>/^spell[1-9]$/.test(id)&&s.value>0).map(([id,s])=>Number(id.slice(5)));const selected=await chooseAbility(tx,`slot:${key}`,item.actor,'Ячейка для защиты',slots.map(level=>({id:String(level),name:`Ячейка ${level} уровня`,detail:`Уменьшить урон на ${level*p.slotReduction}`})));if(!selected)return null;prepared={usage:{...base._prepareUsageConfig({create:false,consume:{action:false}}),scaling:Number(selected)-1}};}
 const metaBase=adaptActivity(base,prepared.usage?.scaling??0),metaKey='metamagic-invoke:'+key;
 tx.metamagicInvocations??={};let meta=tx.metamagicInvocations[metaKey];
 if(!meta){const options=await draftMetamagic(metaBase,{decisions:tx.decisions});meta=await configureMetamagicTargets(tx,metaBase,canvas.scene.tokens.filter(t=>t.actor&&tx.scope.includes(t.actor.uuid)),options,{choose:chooseAbility,key});tx.metamagicInvocations[metaKey]=meta;}
 validateMetamagicCasting(applyMetamagic(metaBase,meta.options,meta));
 if(d20Guard&&(d20Guard.turn!==turn()||d20Guard.snapshot!==fingerprint(capture(tx.scope)))){const error=new Error('Участник или ход изменился во время подготовки заклинания.');error.nativeFlowConflict=true;throw error;}
 for(const entry of meta.options)await payMetamagic(tx,metaBase,entry,metaKey+':'+entry.option,{consume});
 if(prepared.usage.nativeFlowEbonFree){
  if(ebon(item)!=='strike'||!item.system.uses.value)throw Error('Бесплатное применение Рунического удара уже потрачено.');
  await item.update({'system.uses.spent':item.system.uses.spent+1});
 }
 validateWarlockUsage(base,prepared.usage);validateInfusionPower(base);const result=await consume(infusionPower(base)?adaptActivity(base):base,prepared.usage);if(p.slotReduction)result.slotLevel=1+(Number(prepared.usage.scaling)||0);await spendResponse(tx,item.actor,cost,noAction);
 // Separate cast/resource and damage activities are stages of the same smite.
 if(p.smite){const damage=primaryActivity(item,trigger);if(damage&&damage.id!==base.id)result.activity=adaptActivity(damage,result.activity.item.getFlag('dnd5e','scaling')??prepared.usage.scaling??0);}
 result.activity=applyMetamagic(result.activity,meta.options,meta);await finishMetamagicConcentration(result.activity,result.concentration);
 tx.invocations??={};tx.invocations[key]={item:item.uuid,usage:prepared.usage,free,slotReceipt:result.slotReceipt??[],concentration:result.concentration?.uuid};
 await recordMetamagicCast(tx,result.activity,key,{slotReceipt:result.slotReceipt??[]});
 await prepareOverchannel(tx,result.activity,key,result.slotReceipt,{choose:chooseAbility});
 const countered=await counterspellCast(tx,result.activity,{slotReceipt:result.slotReceipt??[],concentration:result.concentration?.uuid},key);
 await castFeatures(tx,result.activity,prepared.usage,key);
 if(countered){if(p.counterspell&&spellBreaker(item.actor))await refundSpellSlots(tx,key,result.activity,result.slotReceipt);return null;}
 if(free){await item.actor.setFlag(ID,'once',{...(item.actor.getFlag(ID,'once')??{}),relentless:onceKey(tx)});result.freeDie='1d8';}
 tx.notices=[...new Set([...(tx.notices??[]),...coverage(item).issues.map(issue=>`${item.name}: ${issue}`)])];
 if(p.once==='turn'){const used=clone(item.actor.getFlag(ID,'once')??{});used[identifier(item)]=onceKey(tx);await item.actor.setFlag(ID,'once',used);}
 return result;
}

/** Counterspells are ordinary paid reaction invocations in this transaction.
 * A nested counter can be countered in turn; spent reaction costs bound the
 * recursion, including outside initiative where the per-transaction ledger applies. */
async function counterspellCast(tx,a,expense,key){
 if(!castsSpell(a)||tx.readyRelease&&key==='main'||!await observableSpell(a))return false;
 const caster=tokenOf(a.actor);if(!caster)return false;
 const sources=[...new Map(canvas.scene.tokens.filter(t=>t.actor&&t.actor.uuid!==a.actor.uuid&&tx.scope.includes(t.actor.uuid)).map(t=>[t.actor.uuid,t.actor])).values()];
 for(const reactor of sources){
  const choices=await available(reactor,'spellCast',a,caster,null,tx);if(!choices.length)continue;
  const expected=guardSnapshot(tx),clock=turn(),choiceKey=`counter:${key}:${reactor.id}`;
  const selected=await chooseAbility(tx,choiceKey,reactor,'Прервать сотворение · '+a.actor.name,choices.map(i=>({id:i.uuid,name:i.name,img:i.img,detail:'Реакция · '+a.item.name})),{trigger:'spellCast',subject:a.actor.name});if(clock!==turn()||expected!==fingerprint(capture(tx.scope))){const error=Error('Участники или ход изменились во время выбора контрзаклинания.');error.nativeFlowConflict=true;throw error;}
  const item=choices.find(i=>i.uuid===selected);if(!item)continue;
  const used=await invoke(tx,item,choiceKey,'spellCast');if(!used)continue;
  const counter=used.activity,mode=profile(item).counterspell,level=counteredSpellLevel(a),counterLevel=counteredSpellLevel(counter);let success=false,result;
  if(mode==='2014'){
   if(counterLevel>=level)success=true;
   else {
    const ability=counter.spellcastingAbility;if(!CONFIG.DND5E.abilities[ability])throw Error('Не определена заклинательная характеристика контрзаклинания.');
    const parts=improvedAbjuration(reactor)?[String(reactor.system.attributes.prof)]:[],rs=await roll(tx,'check:'+choiceKey,{actor:reactor.uuid,kind:'check',config:{ability,target:10+level,rolls:[{parts}]},label:counter.item.name+' · проверка характеристики'});
    result=await optionalBonus(tx,choiceKey,reactor,rs[0],'check');success=result.total>=10+level;
   }
  }else if(mode==='2024'){
   const dc=Number(counter.save?.dc.value);if(!Number.isFinite(dc))throw Error('Не определена сложность контрзаклинания.');
   const meta=await metamagicSave(counter,caster),options=saveOptions(counter,caster,'con');if(meta.disadvantage)options.disadvantage=true;
   if(!meta.automatic){const rs=await roll(tx,'save:'+choiceKey,{actor:a.actor.uuid,kind:'save',config:{ability:'con',target:dc,rolls:[{options}]},label:a.actor.name+' · сохранить заклинание'});result=await optionalBonus(tx,choiceKey,a.actor,rs[0],'save');success=automaticFailure(a.actor,'con')||result.total<dc;}
   await deleteEffects(a.actor,recipes(a.actor).filter(r=>r.spellSaveDisadvantage&&r.effect.getFlag(ID,'sourceActor')===reactor.uuid).map(r=>r.effect.id));
  }else throw Error('Неизвестная редакция контрзаклинания.');
  tx.counterAttempts??=[];tx.counterAttempts.push({key:choiceKey,actor:reactor.uuid,spell:a.item.uuid,edition:mode,success,total:result?.total,automatic:mode==='2014'&&counterLevel>=level});
  tx.results.push({name:reactor.name,outcome:success?'Контрзаклинание · заклинание прервано':'Контрзаклинание не прервало заклинание',spell:a.item.name,...(result?{[mode==='2024'?'save':'check']:result.total}:{})});
  if(!success){if(spellBreaker(reactor))await refundSpellSlots(tx,choiceKey,counter,used.slotReceipt);continue;}
  if(mode==='2024')await refundSpellSlots(tx,key,a,expense.slotReceipt);
  const concentration=expense.concentration&&fromUuidSync(expense.concentration,{strict:false});if(concentration?.parent?.uuid===a.actor.uuid&&(concentration.getFlag('dnd5e','activity')?.uuid??concentration.system.origin?.activity)===a.uuid)await concentration.delete();
  return true;
 }
 return false;
}
async function incoming(tx,key,a,target,attack,trigger,damage=[]){
 const response={multiplier:1,reduction:0,acBonus:0,wardAbsorbed:0};
 const defenders=[target.actor,...canvas.scene.tokens.filter(t=>t.actor&&t.actor.uuid!==target.actor.uuid).map(t=>t.actor)];
 for(const defender of new Map(defenders.map(d=>[d.uuid,d])).values()){
  if(trigger.startsWith('wardDamage')&&response.wardAbsorbed>=wardDamageTotal(damage))break;
  const items=(await available(defender,trigger,a,target,attack,tx)).filter(i=>{const p=eventProfile(i,trigger);return (defender===target.actor||p.protectOthers&&(p.protectAny||defender.uuid!==a.actor.uuid&&(tokenOf(defender)?.disposition??0)*target.disposition>=0))&&(!p.damageTypes||damage.some(d=>p.damageTypes.includes(d.type)));});
  const acEffects=trigger==='incomingHit'&&defender===target.actor&&!attack?.critical&&canSpend(defender,'reaction')&&!actionSpent(tx,defender,'reaction')?recipes(defender).filter(r=>r.optionalDie?.kinds.includes('ac')):[];
  if(!items.length&&!acEffects.length)continue;
  const choiceKey=defender===target.actor?key:`${key}:${defender.id}`;
  const selected=await chooseAbility(tx,choiceKey,defender,`${defender.name} · Реакция`,[...items.map(i=>eventProfile(i,trigger).staffShield?{id:i.uuid,name:'Щит · Посох защиты',img:primaryActivity(i,trigger).img,detail:'Реакция · +5 к КД',cost:'2 заряда посоха'}:i.flags[ID]?.talent==='adept'?{id:i.uuid,name:'Адское возмездие',img:primaryActivity(i,trigger)?.img,detail:'Реакция · 1 Ци · 2к10 огнём'}:{id:i.uuid,name:i.name,img:i.img}),...acEffects.map(r=>({id:r.effect.uuid,name:r.effect.name,img:r.effect.img,detail:'Реакция · бонус к КЗ против этой атаки'}))],{trigger,subject:target.name});if(!selected)continue;
  const inspiration=acEffects.find(r=>r.effect.uuid===selected);if(inspiration){const source=fromUuidSync(inspiration.effect.getFlag(ID,'source')),rs=await roll(tx,`attackBonus:${key}:ac`,{actor:defender.uuid,kind:'formula',formula:inspiration.optionalDie.formula,rollData:source?.getRollData(),label:'Вдохновение · защита'});await spendResponse(tx,defender,'reaction');await consumeOptionalDie(inspiration.effect);response.acBonus+=rs[0].total;continue;}
  const item=items.find(i=>i.uuid===selected);if(!item)continue;const p=eventProfile(item,trigger);
  let counterWeapon;
  if(p.counterattack){const weapons=counterWeapons(defender,tokenOf(a.actor),p.counterattack),selectedWeapon=weapons.length===1?weapons[0].uuid:await chooseAbility(tx,`${choiceKey}:weapon`,defender,'Ответная атака',weapons.map(w=>({id:w.uuid,name:w.item.name,img:w.item.img})));counterWeapon=weapons.find(w=>w.uuid===selectedWeapon);if(!counterWeapon)continue;}
  let redirected;
  if(p.hunterRedirect){const candidates=hunterRedirectTargets(a,target).filter(t=>tx.scope.includes(t.actor.uuid)),before=guardSnapshot(tx),clock=turn(),id=await chooseAbility(tx,choiceKey+':target',defender,'Направить промахнувшуюся атаку',candidates.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const e=Error('Участники изменились во время выбора цели реакции.');e.nativeFlowConflict=true;throw e;}redirected=candidates.find(t=>t.uuid===id);if(!redirected)continue;}
  let sacrificed;if(p.sacrificeInfusion){const infusions=activeInfusions(defender),id=await chooseAbility(tx,choiceKey+':infusion',defender,'Прекратить инфузию и остаться с 1 хитом',infusions.map(e=>({id:e.uuid,name:e.parent.name,img:e.parent.img,detail:e.parent.actor.name})));sacrificed=infusions.find(e=>e.uuid===id);if(!sacrificed)continue;}
  const used=await invoke(tx,item,choiceKey,trigger);if(!used)continue;
  if(redirected)await stage(tx,a,[redirected],choiceKey+':redirect');
  if(sacrificed){await sacrificed.delete();await reconcileInfusions();}
  if(attack)markManeuver(tx,item,attack);
  if(p.effect)await applyEffects(used.activity,tx,[defender],{concentration:used.concentration,extra:p.effect.absorb?{types:[...new Set(damage.map(d=>d.type).filter(t=>(p.allDamageTypes||p.damageTypes?.includes(t))))]}:undefined});
  if(p.reduction||p.slotReduction){const formula=p.slotReduction?String(used.slotLevel*p.slotReduction):used.freeDie?p.reduction.replaceAll('@scale.battle-master.superiority-dice',used.freeDie):p.reduction;const rs=await roll(tx,`damage:${key}:reduction:${item.id}`,{actor:defender.uuid,kind:'formula',formula,rollData:item.getRollData(),label:item.name});response.reduction+=Math.max(0,rs[0].total);if(p.monkDeflect)response.deflection={source:item.uuid,reduction:Math.max(0,rs[0].total)};}
  if(p.projectedWard){const ward=defender.getFlag(ID,'arcaneWard'),amount=Math.min(ward.value,Math.max(0,wardDamageTotal(damage)-response.wardAbsorbed));await defender.setFlag(ID,'arcaneWard',{...ward,value:ward.value-amount});response.wardAbsorbed+=amount;tx.results.push({name:defender.name,outcome:'Проекция оберега',absorbed:amount,target:target.name});}
  if(p.tomb)response.tomb=await beginLevistus(used.activity,applyHP);
  if(p.halve)response.multiplier*=.5;
  if(p.forceMiss)response.forceMiss=true;
  if(p.attackPenalty){const rs=await roll(tx,`attackBonus:${key}:${item.id}`,{actor:defender.uuid,kind:'formula',formula:p.attackPenalty,rollData:item.getRollData(),label:item.name});attack.total-=rs[0].total;attack.formula+=` - ${rs[0].total}`;}
  if(p.cancelAdvantage)response.cancelAdvantage=true;
  if(p.retaliateSave){const attacker=tokenOf(a.actor);if(attacker)await stage(tx,used.activity,[attacker],`${key}:retaliation-save:${item.id}`);}
  if(p.infusionPush){const choices=[5,10,15].filter(n=>n<=p.infusionPush),feet=await chooseAbility(tx,key+':infusion-push',defender,'Расстояние отталкивания',choices.map(n=>({id:String(n),name:`${n} футов`})));if(feet){const attacker=tokenOf(a.actor);if(attacker)await pushAway(tokenOf(defender),attacker,Number(feet),{move:destination=>maneuverWalk(tx,attacker,destination,key+':infusion-push','displace')});}}
  if(p.preventZero)response.survival=used.activity;
  if(p.reflectSave&&!suppressHostileReaction(defender,a.actor))response.reflect={source:item.uuid,ability:p.reflectSave};
  if(p.attackDisadvantage)response.disadvantage=true;
  if(p.steelDeflect&&tokenOf(a.actor))await steelDeflectDamage(tx,choiceKey,item,tokenOf(a.actor),{roll,applyDamage});
  if(p.counterattack){
   const attacker=tokenOf(a.actor),weapon=counterWeapon;if(weapon){
    const counterKey=`${key}:counter:${item.id}`;tx.extraRiders??={};if(used.freeDie??p.counterattack.formula)tx.extraRiders[counterKey]={formula:used.freeDie??p.counterattack.formula,source:item.uuid};
    if(p.maneuver){tx.maneuvers??={};tx.maneuvers[`${defender.uuid}:${counterKey}`]=true;}
    const prepared=profile(item).trigger==='afterAttack'?await consume(hunterWeaponForShot(weapon),{consume:{action:false,spellSlot:false}}):{activity:adaptActivity(weapon)};await stage(tx,prepared.activity,[attacker],counterKey);
   }
  }
 }
 await finishWildCasts(tx,wildApi,{reactionsOnly:true});return response;
}
async function attackCorrection(tx,key,a,target,attack){
 const source=tokenOf(a.actor),actors=[a.actor,...canvas.scene.tokens.filter(t=>t.actor&&t.actor.uuid!==a.actor.uuid&&t.disposition*source.disposition>=0).map(t=>t.actor)],usedIds=new Set();
 for(const actor of new Map(actors.map(d=>[d.uuid,d])).values()){
  const items=(await available(actor,'miss',a,target,attack,tx)).filter(i=>(actor===a.actor||profile(i).assistAttack)&&(!attack.fumble||profile(i).autoHit)&&!usedIds.has(identifier(i)));
  if(!items.length)continue;
  const choiceKey=actor===a.actor?`miss:${key}`:`miss:${key}:${actor.id}`;
  const selected=await chooseAbility(tx,choiceKey,actor,'После промаха',items.map(i=>({id:i.uuid,name:i.name,img:i.img,reaction:actor!==a.actor||profile(i).cost==='reaction'})),{trigger:'miss',subject:a.actor.name}),item=items.find(i=>i.uuid===selected);if(!item)continue;
  const p=profile(item),before=p.refundOnMiss?capture([actor.uuid]):null,used=await invoke(tx,item,choiceKey,'miss',actor===a.actor?undefined:'reaction');if(!used)continue;markManeuver(tx,item,attack);usedIds.add(identifier(item));
  if(p.autoHit){attack.forceHit=true;attack.fumble=false;tx.results.push({name:actor.name,outcome:'Промах заменён попаданием'});break;}
  const formula=used.freeDie??p.attackBonus;if(!formula)continue;
  const rs=await roll(tx,`attackBonus:${key}:${item.id}`,{actor:actor.uuid,kind:'formula',formula,rollData:item.getRollData(),label:item.name});
  attack.total+=rs[0].total;attack.formula+=` + ${rs[0].total}`;
  if(attack.total>=attackArmorClass(a,target))break;
  if(before)await restore(before);
 }
}
// Primed 2014 spells and post-hit casts share the same damage and effect stages.
// The save controls the rider's condition, never the damage from the weapon hit.
async function smiteDamage(tx,key,rider,target,attack,concentration){
 const damage=rider.type==='damage'?rider:rider.item.clone({[`system.activities.${rider.id}.type`]:'damage',[`system.activities.${rider.id}.damage.critical.allow`]:true},{keepId:true}).system.activities.get(rider.id);
 const rolls=damage.damage.parts.length?await roll(tx,key,specFor(damage,'damage',{isCritical:attack.critical})):[];
 const parts=damageParts(rolls),power=await ebonStrike(tx,key,rider,target,attack,parts,{roll,choose:chooseAbility});
 (attack.smiteEffects??=[]).push({activity:rider,concentration,power});
 return parts;
}
async function smiteEffects(tx,key,target,{activity:a,concentration,power}){
 await ebonRiderEffect(tx,key,a,target,power,{roll,applyDamage,tokenOf,distanceAt});
 const p=profile(a.item);
 if(p.banishment){
  if(resolutionHP(target.actor).value>50)return;
  if(edition(a.item)==='2024'){
   const save=a.item.system.activities.find(s=>s.type==='save'),dc=save?.save.dc.value??a.actor.system.attributes.spell.dc;
   const meta=await metamagicSave(a,target),options=saveOptions(save??a,target,'cha');if(meta.automatic){tx.results.push({name:target.name,token:target.uuid,outcome:'save',automaticSave:true});return;}if(meta.disadvantage)options.disadvantage=true;
   const rs=await roll(tx,`save:${key}:banish:${target.id}`,{actor:target.actor.uuid,kind:'save',config:{ability:'cha',target:dc,rolls:[{options}]},label:`Спасбросок · ${target.name}`});
   const result=await optionalBonus(tx,`${key}:banish:${target.id}`,target.actor,rs[0],'save'),saved=result.total>=dc;
   tx.results.push({name:target.name,token:target.uuid,outcome:saved?'save':'fail',save:result.total});if(saved)return;
  }
  await banishTarget(tx,key,a,target,concentration);return;
 }
 if(p.periodic)await applyEffects(a,tx,[target.actor],{concentration,extra:{periodic:p.periodic,seconds:metamagicData(a)?.extended?.seconds??60,replaceNative:true}});
 if(p.hitEffect)await applyEffects(a,tx,[target.actor],{concentration,extra:p.hitEffect});
 const source=a.item.system.activities.find(s=>s.type==='save');
 if(source&&!p.periodic&&!p.noInitialSave){
  const save=a.item.clone({[`system.activities.${source.id}.damage.parts`]:[],[`system.activities.${source.id}.damage.onSave`]:'none'},{keepId:true}).system.activities.get(source.id);
  await stage(tx,save,[target],`${key}:rider-save:${a.item.id}`,concentration);
 }
}
async function banishTarget(tx,key,a,target,concentration){
 const legacy=edition(a.item)==='2014',smite=identifier(a.item)==='banishing-smite';let foreign=false;
 if(legacy){
  const choiceKey=`banishment-plane:${key}:${target.id}`,choices=[{id:'local',name:'С текущего плана',detail:'Вернётся после окончания заклинания'},{id:'foreign',name:'С другого плана',detail:smite?'Вернётся на родной план сразу':'Останется на родном плане после полной минуты'}];
  let choice=tx.choices?.[choiceKey];
  if(choice===undefined){choice=tx.decisions?.[choiceKey]??await rpc(gm(),'choose',{actor:target.actor.uuid,title:`Мастер: родной план · ${target.name}`,choices});if(!choices.some(c=>c.id===choice))throw new Error('План происхождения не выбран. Применение отменено.');tx.choices??={};tx.choices[choiceKey]=choice;await persist(tx);}
  foreign=choice==='foreign';
 }
 const permanent=legacy&&smite&&foreign,permanentAfter=!smite&&(legacy?foreign:['aberration','celestial','elemental','fey','fiend'].includes(target.actor.system.details.type?.value));
 await applyBanishment(a,tx,target,{concentration,foreign:legacy&&foreign,permanentAfter,permanent});
 tx.results.push({name:target.name,token:target.uuid,outcome:permanent?'Изгнано на родной план':'Изгнано до окончания заклинания'});
}
async function bonusDamage(tx,key,a,target,attack,baseType,baseProperties=new Set()){
 const extras=await ebonHit(tx,key,a,target,attack,{roll,onceKey});
 if(isPactWeapon(a.item)&&pactFeature(a.actor,'lifedrinker'))extras.push({value:Math.max(1,a.actor.system.abilities.cha.mod),type:'necrotic',properties:new Set(['mgc'])});
 if(attack.lunge&&!tx.maneuvers[`${a.actor.uuid}:${attack.eventKey}`]){
  const choice=await chooseAbility(tx,`lunge:${key}`,a.actor,'Добавить кость выпада',[{id:attack.lunge.id,name:attack.lunge.name}]);
  if(choice){attack.maneuverRiders.push(attack.lunge);tx.maneuvers[`${a.actor.uuid}:${attack.eventKey}`]=true;}
 }
 for(const rider of attack.maneuverRiders??[]){const rs=await roll(tx,`damage:${key}:prepared:${rider.id}`,{actor:a.actor.uuid,kind:'formula',formula:rider.formula,type:baseType,critical:attack.critical,rollData:a.getRollData(),label:rider.name});extras.push(...damageParts(rs).map(d=>({...d,properties:new Set([...d.properties,...baseProperties])})));}
 const extra=tx.extraRiders?.[key];if(extra?.formula){const source=fromUuidSync(extra.source);const rs=await roll(tx,`damage:${key}:counter-bonus`,{actor:a.actor.uuid,kind:'formula',formula:extra.formula,type:baseType,critical:attack?.critical,rollData:source.getRollData(),label:source.name});extras.push(...damageParts(rs).map(d=>({...d,properties:new Set([...d.properties,...baseProperties])})));}
 const formula=async(rule,label,id,source=a)=>{
  if(!mechanicConditions(rule,a,target,attack))return;
  if(rule.requiresEffect&&!hasActiveSource(a.actor,rule.requiresEffect))return;
  const type=rule.type==='weapon'?baseType:rule.type;
  const result=await roll(tx,`damage:${key}:${id}`,{actor:a.actor.uuid,kind:'formula',formula:rule.formula,type,critical:attack?.critical,rollData:source.getRollData(),label});extras.push(...damageParts(result).map(d=>rule.type==='weapon'?{...d,properties:new Set([...d.properties,...baseProperties])}:d));
 };
 for(const feature of a.actor.items){const p=profile(feature);if(p.onHitEffect&&mechanicConditions(p.rider??{},a,target,attack))await applyEffects(a,tx,[target.actor],{extra:{...p.onHitEffect,featureSource:feature.uuid}});}
 for(const r of recipes(a.actor)){
  if(r.optionalDie?.kinds.includes('damage')){const choice=await chooseAbility(tx,`bonus:damage:${key}:${r.effect.id}`,a.actor,'Добавить вдохновение к урону',[{id:r.effect.uuid,name:r.effect.name,img:r.effect.img}]);if(choice){const source=fromUuidSync(r.effect.getFlag(ID,'source')),rs=await roll(tx,`damage:${key}:inspiration`,{actor:a.actor.uuid,kind:'formula',formula:r.optionalDie.formula,type:baseType,critical:attack.critical,rollData:source?.getRollData(),label:r.effect.name});extras.push(...damageParts(rs));await consumeOptionalDie(r.effect);}}
  if(r.rider&&(!r.rider.ownWeapon||r.effect.getFlag(ID,'source')===a.item.uuid))await formula(r.rider,r.effect.name,r.effect.id);
  if(r.rage&&a.actor.system.attributes.ac.equippedArmor?.system.type.value!=='heavy'&&(r.rageEdition==='2024'?(a.item.type==='weapon'||identifier(a.item)==='unarmed-strike'):a.getActionType?.()==='mwak')&&(attack.options.ability??a.ability)==='str')await formula({formula:String((a.actor.classes?.barbarian?.system.levels??0)>=16?4:(a.actor.classes?.barbarian?.system.levels??0)>=9?3:2),type:'weapon'},r.effect.name,r.effect.id);
 }
 if(recipes(a.actor).some(r=>r.rage)&&recipes(a.actor).some(r=>r.reckless)&&(attack.options.ability??a.ability)==='str'&&a.actor.items.some(i=>identifier(i)==='frenzy'&&edition(i)==='2024')&&a.actor.getFlag(ID,'once')?.frenzy!==onceKey(tx)){
  const level=a.actor.classes?.barbarian?.system.levels??0;
  await formula({formula:`${level>=16?4:level>=9?3:2}d6`,type:'weapon'},'Бешенство','frenzy');
  await a.actor.setFlag(ID,'once',{...(a.actor.getFlag(ID,'once')??{}),frenzy:onceKey(tx)});
 }
 for(const r of recipes(target.actor))if(r.mark&&r.effect.getFlag(ID,'sourceActor')===a.actor.uuid)await formula(r.mark,r.effect.name,r.effect.id);
 const appliedPassives=new Set();
 for(const item of a.actor.items){
  const p=profile(item);if(!p.passiveRider||p.passiveRider.ownWeapon&&item.id!==a.item.id)continue;
  const id=identifier(item);
  // The same feature imported twice is still a single passive. Separate
  // weapon bonuses and custom riders retain their individual sources.
  if(['improved-divine-smite','radiant-strikes','song-of-victory','agonizing-blast'].includes(id)){
   if(appliedPassives.has(id))continue;
   appliedPassives.add(id);
  }
  await formula(p.passiveRider,item.name,item.id);
 }
 const primed=a.actor.effects.filter(e=>e.active&&e.getFlag(ID,'primed'));
 for(const e of primed){const item=fromUuidSync(e.getFlag(ID,'primed')),p=item&&profile(item);if(!item||!mechanicConditions(p.rider,a,target,attack))continue;
  const stored=e.getFlag(ID,'itemData'),prepared=stored?new CONFIG.Item.documentClass(clone(stored),{parent:item.actor}):item;
  const baseRider=prepared.system.activities.find(x=>x.type==='damage')??prepared.system.activities.find(x=>x.type==='save')??primaryActivity(prepared),rider=stored?baseRider:adaptActivity(baseRider,e.getFlag(ID,'scaling')??0);
  const concentration=e.getFlag(ID,'concentration')&&fromUuidSync(e.getFlag(ID,'concentration'),{strict:false});
  if(rider&&p.smite)extras.push(...await smiteDamage(tx,`damage:${key}:primed:${item.id}`,rider,target,attack,concentration));
  else if(rider){const prepared=preparedRiderDamage(rider,target,baseType);const rs=await roll(tx,`damage:${key}:primed:${item.id}`,prepared?{actor:a.actor.uuid,kind:'formula',activity:rider.uuid,itemData:rider.item.toObject(),metamagicDamage:true,...prepared,rollData:rider.getRollData(),critical:attack.critical,label:item.name}:specFor(rider,'damage',{isCritical:attack.critical}));extras.push(...damageParts(rs));}
  await e.delete();
 }
 const usedItems=new Set();
 // Present all candidates together, then recompute eligibility after each choice.
 for(let index=0;index<40;index++){
  const choices=(await available(a.actor,'hit',a,target,attack,tx)).filter(i=>!usedItems.has(i.uuid));if(!choices.length)break;
  const legacy=choices.find(i=>tx.decisions?.[`hit:${key}:${i.id}`]===i.uuid||tx.choices?.[`hit:${key}:${i.id}`]===i.uuid);
  const selected=legacy?.uuid??await chooseAbility(tx,`hit-choice:${key}:${index}`,a.actor,'После попадания',choices.map(i=>{
   const option={id:i.uuid,name:i.name,img:i.img};
   if(identifier(i)!=='fangs-of-the-fire-snake')return option;
   const element=tx.flurryAttack?'fire':recipes(a.actor).find(r=>r.unarmedFire)?.fangElement;
   return {...option,name:i.name+' · усиление',detail:fangElementName(element)+' · дополнительный урон за 1 Ци. Пропустить — оставить обычный урон.'};
  }));if(!selected)break;
  const item=choices.find(i=>i.uuid===selected);if(!item)throw new Error('Способность больше недоступна.');usedItems.add(item.uuid);
  const choiceKey=`hit:${key}:${item.id}`;
  if(profile(item).steelJolt){extras.push(...await resolveArcaneJolt(tx,choiceKey,item,a,target,attack,{choose:chooseAbility,invoke,roll,applyDamage}));continue;}
  const used=await invoke(tx,item,choiceKey,'hit');if(!used)break;markManeuver(tx,item,attack);let rider=used.activity;
  if(!tx.flurryAttack&&identifier(item)==='fangs-of-the-fire-snake')rider=changeDamage(rider,recipes(a.actor).find(r=>r.unarmedFire)?.fangElement);
  if(profile(item).pactSmite&&['tiny','sm','med','lg','huge'].includes(target.actor.system.traits.size)){const topple=await chooseAbility(tx,`pact-smite-prone:${key}`,a.actor,'Мистическая кара · сбить с ног',[{id:'prone',name:'Сбить цель с ног',img:item.img}]);if(topple)attack.pactSmiteProne=true;}
  if(profile(item).smite){extras.push(...await smiteDamage(tx,`damage:${key}:rider:${item.id}`,rider,target,attack,used.concentration));continue;}
  if(profile(item).grapple){
   if(await grappleContest(tx,`${key}:${item.id}`,a.actor,target.actor,{bonus:profile(item).maneuverDie??'@scale.battle-master.superiority-dice'}))await applyEffects(rider,tx,[target.actor],{extra:{replaceNative:true,status:'grappled',grapple:{source:tokenOf(a.actor).uuid,target:target.uuid,reach:5},endOnSourceIncapacitated:true,seconds:null}});
   continue;
  }
  if(profile(item).hitVariants){await stage(tx,rider,[target],`${key}:variant:${item.id}`,used.concentration);continue;}
  if(profile(item).secondaryHit==='sweep'){
   const candidates=sweepTargets(a,target),choice=await chooseAbility(tx,`sweep:${key}`,a.actor,'Вторая цель размашистой атаки',candidates.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));
   if(!choice)throw new Error('Вторая цель не выбрана.');const secondary=candidates.find(t=>t.uuid===choice);
   const hit=!attack.fumble&&(attack.naturalCritical||attack.total>=attackArmorClass(a,secondary));
   const result={name:secondary.name,token:secondary.uuid,outcome:hit?'hit':'miss',attack:attack.total};
   if(hit){const rs=await roll(tx,`damage:${key}:sweep`,{actor:a.actor.uuid,kind:'formula',formula:used.freeDie??profile(item).maneuverDie??'@scale.battle-master.superiority-dice',type:baseType,rollData:item.getRollData(),label:item.name});Object.assign(result,await applyDamage(tx,`${key}:sweep`,rider,secondary,damageParts(rs).map(d=>({...d,properties:new Set([...d.properties,...baseProperties])}))));}
   tx.results.push(result);continue;
  }
  if(used.freeDie&&rider.damage?.parts?.length)rider=rider.item.clone({[`system.activities.${rider.id}.damage.parts`]:rider.damage.parts.map(part=>({...part.toObject(),custom:{enabled:true,formula:used.freeDie}}))},{keepId:true}).system.activities.get(rider.id);
  if(rider.type==='damage'&&rider.damage.parts.some(part=>!part.types.size))rider=rider.item.clone({[`system.activities.${rider.id}.damage.parts`]:rider.damage.parts.map(part=>({...part.toObject(),types:part.types.size?[...part.types]:[baseType]}))},{keepId:true}).system.activities.get(rider.id);
  if(identifier(item)==='sneak-attack')rider=await prepareCunningStrike(tx,key,rider,target,attack,{choose:chooseAbility});
  if(identifier(item)==='sneak-attack'&&game.combat?.round===1&&a.actor.items.some(i=>profile(i).assassination))extras.push({value:a.actor.classes.rogue?.system.levels??0,type:baseType,properties:new Set(baseProperties)});
  const preparedDamage=preparedRiderDamage(rider,target,baseType);
  if(preparedDamage){const rs=await roll(tx,`damage:${key}:rider:${item.id}`,{actor:a.actor.uuid,kind:'formula',activity:rider.uuid,itemData:rider.item.toObject(),metamagicDamage:true,...preparedDamage,rollData:rider.getRollData(),critical:attack.critical,label:item.name});extras.push(...damageParts(rs));}
  if(rider.type==='save'){await stage(tx,rider,[target],`${key}:rider:${item.id}`,used.concentration);continue;}
  if(rider.damage?.parts?.length){const rs=await roll(tx,`damage:${key}:rider:${item.id}`,specFor(rider,'damage',{isCritical:attack.critical}));extras.push(...damageParts(rs).map(d=>({...d,type:d.type||baseType,properties:profile(item).maneuver||identifier(item)==='sneak-attack'?new Set([...d.properties,...baseProperties]):d.properties})));}
  if(identifier(item)==='divine-smite'&&edition(item)==='2014'&&['undead','fiend'].includes(target.actor.system.details.type?.value)){const rs=await roll(tx,`damage:${key}:smite-creature`,{actor:a.actor.uuid,kind:'formula',formula:'1d8',type:'radiant',critical:attack.critical,rollData:item.getRollData(),label:item.name});extras.push(...damageParts(rs));}
  if(profile(item).hitMove){const move=profile(item).hitMove;let feet=move.feet;if(move.chooseDistance){const choice=await chooseAbility(tx,`hit-move:${key}:${item.id}`,a.actor,item.name,Array.from({length:move.feet},(_,i)=>move.feet-i).map(n=>({id:String(n),name:`${n} фут.`})));if(choice===null)continue;feet=Number(choice);} (attack.hitMoves??=[]).push({...move,feet,item:item.uuid});}
  if(profile(item).hitEffect)await applyEffects(rider,tx,[target.actor],{extra:profile(item).hitEffect});
  if(profile(item).allyMovement)await maneuverMovement(tx,rider,target,key);
  if(profile(item).periodic)await applyEffects(rider,tx,[target.actor],{concentration:used.concentration,extra:{periodic:profile(rider.item).periodic}});
  // A repeat save belongs to its periodic event, not the instant of the hit.
  const save=[...rider.item.system.activities].find(x=>x.type==='save'),max=profile(item).failedSave?.maxSize,sizes=['tiny','sm','med','lg','huge','grg'];if(save&&!profile(item).periodic&&(!max||sizes.indexOf(target.actor.system.traits.size)<=sizes.indexOf(max)))await stage(tx,save,[target],`${key}:rider-save:${item.id}`,used.concentration);
 }
 const controller=steelOwner(a.actor),jolt=steelJoltFeature(controller);
 if(jolt&&jolt.system.uses.value>0&&canSpend(controller,'special')&&controller.getFlag(ID,'once')?.[identifier(jolt)]!==onceKey(tx)){const selected=await chooseAbility(tx,'steel:jolt:'+key,controller,'После попадания защитника',[{id:jolt.uuid,name:jolt.name,img:jolt.img}]);if(selected===jolt.uuid)extras.push(...await resolveArcaneJolt(tx,'steel:jolt:'+key,jolt,a,target,attack,{choose:chooseAbility,invoke,roll,applyDamage}));}
 return extras;
}
// dnd5e starts bloodied/downed status writes during applyDamage, but may
// resolve before those writes finish. A follow-up roll (e.g. Vampiric Blood)
// must take its guarded snapshot after this same HP transition has settled.
async function applyHP(actor,damages,options={},calculated){
 if(stageReactionHP(actor,damages,options,calculated))return;
 await actor.applyDamage(damages,options);
 await settleNativeStatuses(actor);
}
async function applyDamage(tx,key,a,target,damages,{multiplier=1,attack,fall,ignore}={}){
 // A secondary hit or heal may refer to a creature killed earlier in this cast.
 if(deadActor(target.actor)&&!targetPolicy(a).corpse)return {applied:0,temp:0,calculated:0,skipped:true};
 ignore=ebonIgnore(a,ignore);
 const vampire=recipes(target.actor).find(r=>r.ebonVampire);
 if(vampire&&damages.some(d=>d.type==='healing'&&d.value>0)&&resolutionHP(target.actor).value<target.actor.system.attributes.hp.effectiveMax){
  const [bonus]=await roll(tx,key+':vampire:'+target.id,{actor:target.actor.uuid,kind:'formula',formula:vampire.ebonVampire+'d6',label:'Кровь вампира'});
  damages=[...damages,{value:bonus.total,type:'healing',properties:new Set()}];
 }
 const legacyWard=await absorbLegacyWard(target.actor,damages,multiplier);damages=legacyWard.damages;multiplier=legacyWard.multiplier;
 const legacyDamage=damages.map(d=>({...d,value:d.value*multiplier}));
 if(wardDamageTotal(legacyDamage)>0){const projected=await incoming(tx,`wardLegacy:${key}:${target.id}`,a,target,attack,'wardDamage2014',legacyDamage);if(projected.wardAbsorbed){damages=subtractWardDamage(legacyDamage,projected.wardAbsorbed);multiplier=1;legacyWard.absorbed+=projected.wardAbsorbed;}}
 const fallReduced=fall?Math.min(Math.max(0,fall.reduction??0),wardDamageTotal(damages)):0;
 if(fallReduced)damages=subtractWardDamage(damages,fallReduced);
 const wouldTake=target.actor.calculateDamage(damages,{multiplier,ignore,nativeFlowSource:a.uuid});
 const familiarResisted=wouldTake?.amount>0?await familiarResistance(tx,key,target,{choose:chooseAbility,recordAction}):false;
 const response=wouldTake?.amount>0?await incoming(tx,`incomingDamage:${key}:${target.id}`,a,target,attack,'incomingDamage',damages):{multiplier:1,reduction:0};multiplier*=response.multiplier;
 if(response.deflection)response.deflection.rawDamage=damages.filter(d=>CONFIG.DND5E.damageTypes[d.type]).reduce((n,d)=>n+d.value,0);
 let reduction=response.reduction+(attack&&wouldTake?.amount>0?await bloodGuard(tx,key,a,target,{choose:chooseAbility,visible,actionSpent,distanceAt,recordAction}):0);damages=damages.map(d=>{if(!CONFIG.DND5E.damageTypes[d.type]||!reduction)return d;const subtract=Math.min(d.value,reduction);reduction-=subtract;return {...d,value:d.value-subtract};});
 const before=clone(resolutionHP(target.actor)),retaliations=recipes(target.actor).filter(r=>r.retaliation&&(!r.retaliation.requiresTemp||before.temp>0)&&(!r.retaliation.melee||a.getActionType?.()==='mwak'));
 const damageOptions={multiplier,ignore,nativeFlowFamiliarResistance:familiarResisted,nativeFlowSource:a.uuid,nativeFlowMortalityManaged:true,nativeFlowCritical:!!attack?.critical};
 const calculated=target.actor.calculateDamage(damages,damageOptions);if(calculated===false)throw new Error('Расчёт урона отменён.');
 const ward=target.actor.getFlag(ID,'arcaneWard');let absorbed=ward?.active&&wizardCombatKind(wizardWardFeature(target.actor))?.edition!=='2014'?Math.min(ward.value,Math.max(0,calculated.amount)):0,actualDamage=Math.max(0,calculated.amount-absorbed);
 if(absorbed)await target.actor.setFlag(ID,'arcaneWard',{...ward,value:ward.value-absorbed});
 if(actualDamage>0){const projected=await incoming(tx,`wardModern:${key}:${target.id}`,a,target,attack,'wardDamage2024',[{value:actualDamage,type:'force',properties:new Set()}]);absorbed+=projected.wardAbsorbed;actualDamage-=projected.wardAbsorbed;}
 let survival;
 if(before.value>0&&actualDamage>=(before.value+(before.temp||0))&&actualDamage-(before.temp||0)-before.value<(before.effectiveMax??before.max))survival=(await incoming(tx,`zeroHP:${key}:${target.id}`,a,target,attack,'zeroHP',damages)).survival;
 const floorHook=survival||absorbed||formState(target.actor)?Hooks.on('dnd5e.preApplyDamage',(actor,_amount,updates,options)=>{if(actor.uuid!==target.actor.uuid||options!==damageOptions)return;if(absorbed){updates['system.attributes.hp.temp']=Math.max(0,(before.temp||0)-actualDamage);updates['system.attributes.hp.value']=Math.max(0,before.value-Math.max(0,actualDamage-(before.temp||0)));}if(survival)updates['system.attributes.hp.value']=Math.max(1,updates['system.attributes.hp.value']);preparePolymorphDamage(actor,actualDamage,updates,options);}):null;
 try{await applyHP(target.actor,damages,damageOptions,calculated);}finally{if(floorHook!==null)Hooks.off('dnd5e.preApplyDamage',floorHook);}
 if(damageOptions.nativeFlowDamageApplied===false)throw new Error('Применение урона отменено. Действие будет восстановлено.');
 const transformedDamage=await finishPolymorphDamage(target.actor,damageOptions);
 await finishLevistus(tx,response.tomb);
 const mortality=await resolveDamageMortality(target.actor,{...(transformedDamage?.mortality??{before,amount:actualDamage}),critical:!!attack?.critical});
 if(target.getFlag(ID,'stonePanel'))await recordStonePanelDamage(target);
 const after=resolutionHP(target.actor),applied=transformedDamage?.applied??((before.value-after.value)+Math.max(0,before.temp-after.temp)),temp=transformedDamage?.temp??(after.temp-before.temp);
 await ebonKill(a,before.value,after.value);
 if(after.value>before.value)await steedLifeBond(a,target,before);
 if(actualDamage>0)await maintainRage(target.actor,'damage');
 if(fall&&actualDamage>0)await applyInfusionStatus(tx,target.actor,'prone');
 let recovered=0;
 if(survival&&activityProfile(survival).preventZero!=='floor'){const rs=await roll(tx,`damage:${key}:survival`,{...specFor(survival,'damage'),label:survival.item.name}),healing=Math.max(0,rs.reduce((n,r)=>n+r.total,0)-1),hp=resolutionHP(target.actor).value;await applyHP(target.actor,[{value:healing,type:'healing',properties:new Set()}]);recovered=resolutionHP(target.actor).value-hp;}
 if(calculated.amount>0&&target.actor.items.some(i=>equipped(i)&&profile(i).displacement))await target.actor.setFlag(ID,'displacementSuppressed',{combat:combatFor(target.actor)?.id,started:game.time.worldTime});
 if(actualDamage>0)await deleteEffects(target.actor,recipes(target.actor).filter(r=>r.endOnDamage).map(r=>r.effect.id));
 const concentrationImmune=[...target.actor.concentration?.effects??[]].every(e=>{const source=fromUuidSync(e.system.origin?.activity??e.origin??'',{strict:false});return source&&target.actor.items.some(i=>profile(i).concentrationDamageImmune===identifier(source.item??source));});
 if(actualDamage>0&&target.actor.concentration?.effects.size&&!concentrationImmune){
  if(incapacitated(target.actor))await target.actor.endConcentration();
  else {const dc=target.actor.getConcentrationDC(actualDamage),rs=await roll(tx,`concentration:${key}:${target.id}`,{actor:target.actor.uuid,kind:'concentration',config:{target:dc},label:`Концентрация · ${target.name}`});if(rs[0].total<dc)await target.actor.endConcentration();}
 }
 if(attack&&!attack.fumble)for(const r of retaliations){
  const source=fromUuidSync(r.effect.getFlag(ID,'source'));if(!source)continue;
  const data={...source.getRollData(),item:{...source.getRollData().item,level:r.effect.getFlag(ID,'level')}};
  const rs=await roll(tx,`damage:${key}:retaliation:${r.effect.id}`,{actor:target.actor.uuid,kind:'formula',formula:r.retaliation.formula,type:r.retaliation.type,rollData:data,label:r.effect.name});
  const attacker=tokenOf(a.actor);if(attacker)await applyDamage(tx,`${key}:retaliation`,source.system.activities?.contents[0]??a,attacker,damageParts(rs));
 }
 if(!fall&&calculated.amount>0&&response.reflect){const source=fromUuidSync(response.reflect.source),attacker=tokenOf(a.actor),save=source?.system.activities.find(v=>v.type==='save');if(save&&attacker){const rs=await roll(tx,`save:${key}:reflection`,{actor:a.actor.uuid,kind:'save',config:{ability:response.reflect.ability,target:save.save.dc.value},label:source.name});if(rs[0].total<save.save.dc.value)await applyDamage(tx,`${key}:reflection`,save,attacker,[{value:calculated.amount,type:'psychic',properties:new Set()}]);}}
 await finishDeflection(tx,key,a,target,attack,response,damages.filter(d=>CONFIG.DND5E.damageTypes[d.type]).reduce((n,d)=>n+d.value,0),{choose:chooseAbility,consume,stage,validateRange,distanceAt,convertRange});
 if(actualDamage>0)await countElements(tx,a,target,calculated,actualDamage);
 if(actualDamage>0)await incoming(tx,`afterDamage:${key}:${target.id}`,a,target,attack,'afterDamage',damages);
 if(!fall&&actualDamage>0){await deleteEffects(a.actor,recipes(a.actor).filter(r=>r.endOnDealDamage).map(r=>r.effect.id));}
 if(before.value>0&&after.value===0)for(const token of canvas.scene.tokens){
  const actor=token.actor,feature=actor?.items.find(i=>profile(i).nearbyDefeat);if(!feature||token.disposition*target.disposition!==-1||incapacitated(actor)||profile(feature).ownDefeatOnly&&actor.uuid!==a.actor.uuid||actor.uuid!==a.actor.uuid&&distanceAt(token,target)>convertRange(profile(feature).nearbyDefeat))continue;
  const value=Math.max(1,(actor.classes?.warlock?.system.levels??0)+actor.system.abilities.cha.mod);await applyHP(actor,[{type:'temphp',value,properties:new Set()}]);
 }
 await reconcileAnimal();await reconcilePrimal();await reconcileSteel();
 await resolveWildReincarnation(tx,target.actor);
 return {applied,temp,calculated:calculated.amount,reduced:response.reduction+fallReduced,...(mortality?.dead?{dead:true,massive:!!mortality.massive}:{}),...((absorbed+legacyWard.absorbed)?{absorbed:absorbed+legacyWard.absorbed}:{}),...(survival?{survived:true,recovered}:{})};
}

async function optionalD20(tx,key,spec,result){
  if(result.options?.nativeFlowOptionalHandled)return;
  const actor=fromUuidSync(spec.actor);
  await ebonSave(tx,key,actor,spec.kind,result,roll);
  for(const effect of optionalD20Effects(actor,spec.kind)){
   const bardic=bardicEffect(effect),failed=optionalD20Failure(spec,result);if(bardic?.edition==='2024'&&(failed===false||spec.config?.initiative))continue;
   const r=effect.getFlag(ID,'recipe'),choiceKey=`bonus:${key}:${effect.id}`;
   const selected=await chooseD20(tx,choiceKey,actor,bardic?.edition==='2024'&&failed===null?'Если мастер объявил провал · Вдохновение':'Добавить бонус к броску',[{id:effect.uuid,name:effect.name,img:effect.img,reaction:false,detail:bardic?.edition==='2024'&&failed===null?'Подтвердить объявленный провал и потратить кость':r.optionalDie.formula}]);
   if(!selected)continue;if(!effect.active)throw Error('Кость больше недоступна.');
   if(!tx.message)Object.assign(tx,await createCard(tx));
   const source=fromUuidSync(effect.getFlag(ID,'source')??'',{strict:false}),bonus=await roll(tx,choiceKey,{actor:actor.uuid,kind:'formula',formula:r.optionalDie.formula,rollData:source?.getRollData()??actor.getRollData(),label:effect.name}),delta=bonus.reduce((n,r)=>n+r.total,0);
   result.total+=delta;result.formula+=` + ${delta}`;await consumeOptionalDie(effect);
   tx.d20Adjustments[key].push({effect:effect.uuid,source:actor.uuid,delta});
  }
  result.options??={};result.options.nativeFlowOptionalHandled=true;
}
async function optionalBonus(tx,key,actor,result,kind){
  if(result.options?.nativeFlowOptionalHandled)return result;
 await ebonSave(tx,key,actor,kind,result,roll);
 for(const r of recipes(actor).filter(r=>r.optionalDie?.kinds?.includes(kind))){
  const choice=await chooseAbility(tx,`bonus:${key}:${r.effect.id}`,actor,'Добавить бонус к броску',[{id:r.effect.uuid,name:r.effect.name}]);if(!choice)continue;
  const source=fromUuidSync(r.effect.getFlag(ID,'source'));
  const bonus=await roll(tx,`bonus:${key}:${r.effect.id}`,{actor:actor.uuid,kind:'formula',formula:r.optionalDie.formula,rollData:source?.getRollData()??actor.getRollData(),label:r.effect.name});
  result.total+=bonus[0].total;result.formula+=` + ${bonus[0].total}`;await consumeOptionalDie(r.effect);
 }
 return result;
}

const spellLevel=a=>Number(a.item.system.level||0)+Number(a.item.getFlag('dnd5e','scaling')||0);
async function castFeatures(tx,a,usage,key){
 if(storedSpell(a.item)||readyRelease(a))return;
 await recordMetamagicCast(tx,a,key);
 if(a.item.type==='spell'&&a.type!=='attack'){tx.wildCastInvisible??={};tx.wildCastInvisible[a.item.uuid]=a.actor.statuses.has('invisible');await deleteEffects(a.actor,recipes(a.actor).filter(r=>r.endOnAttackOrCast).map(r=>r.effect.id));}
 recordWildCast(tx,a,key);await prepareWildSpell(tx,a,key);
 if(a?.item.type!=='spell'||spellLevel(a)<1)return;
 tx.castEvents??={};if(tx.castEvents[key])return;tx.castEvents[key]=true;
 const ward=wizardWardFeature(a.actor),receipt=key==='main'?tx.slotReceipt:tx.invocations?.[key]?.slotReceipt,withSlot=receipt!==undefined?receipt.length>0:usage?.consume!==false&&usage?.consume?.spellSlot!==false;
 await settleOverchannel(tx,a,key,{roll,applyDamage});
 await recoverDivinationSlot(tx,a,key,receipt,{choose:chooseAbility});
 // Counterspell removes the spell's effect, not independent casting triggers.
 // A refunded slot was still the method used for this casting. Legacy Ward
 // also accepts ritual/free abjurations; modern Ward requires a slot.
 if(a.item.system.school==='abj'&&ward&&(edition(ward)==='2014'||withSlot)){
  const current=a.actor.getFlag(ID,'arcaneWard'),max=Math.max(0,2*(a.actor.classes.wizard?.system.levels??0)+a.actor.system.abilities.int.mod);
  await a.actor.setFlag(ID,'arcaneWard',{active:true,max,value:current?.active?Math.min(max,current.value+2*spellLevel(a)):max});
 }
}
async function linkedFeatures(tx,a,targets){
 const actor=a.actor,id=identifier(a.item),self=tokenOf(actor);
 for(const feature of actor.items){const on=profile(feature).onUse;if(on?.source!==id||!self)continue;
  if(on.tempHP){const rs=await roll(tx,`damage:linked:${feature.id}`,{actor:actor.uuid,kind:'formula',formula:on.tempHP,type:'temphp',rollData:feature.getRollData(),label:feature.name});tx.results.push({name:actor.name,outcome:'effect',...await applyDamage(tx,`linked:${feature.id}`,a,self,damageParts(rs))});}
 }
 if(id==='rage'){
  const feature=actor.items.find(i=>identifier(i)==='rage-of-the-wilds'&&profile(i).only2024),variants=feature?.system.activities.contents.filter(v=>v.type==='utility')??[];
  if(variants.length){const selected=await chooseAbility(tx,'rage-animal',actor,'Ярость дикой природы',variants.map(v=>({id:v.uuid,name:v.name,img:v.img||feature.img}))),variant=variants.find(v=>v.uuid===selected);if(variant){await stage(tx,variant,[self],'rage-animal');if(activityProfile(variant).grant){const budget=economy(actor);budget.dash=(budget.dash??0)+1;await actor.setFlag(ID,'budget',budget);await actor.createEmbeddedDocuments('ActiveEffect',[{name:'Отход · Орёл',type:'base',system:{changes:[]},start:ActiveEffect.implementation.getEffectStart(),duration:{value:6,units:'seconds',expiry:'turnEnd'},flags:{[ID]:{managed:true,commonAction:'disengage',sourceActor:actor.uuid,sourceTurn:`${game.combat?.round}:${game.combat?.turn}`,recipe:{expiry:'sourceEnd',seconds:6}}}}]);}}}
 }
 if(a.item.type==='spell'&&spellLevel(a)>0&&tx.usage?.consume!==false&&tx.usage?.consume?.spellSlot!==false&&actor.items.some(i=>profile(i).passive==='selfHealing')&&tx.results.some(r=>r.applied<0&&targets.some(t=>t.uuid===r.token&&t.actor.uuid!==actor.uuid))){
  const hp=resolutionHP(actor).value;await applyHP(actor,[{value:2+spellLevel(a),type:'healing',properties:new Set()}]);tx.results.push({name:actor.name,outcome:'effect',applied:hp-resolutionHP(actor).value});
 }
}
async function healingRider(tx,a,target,key){
 const items=await available(a.actor,'heal',a,target,null,tx);if(!items.length)return;
 const selected=await chooseAbility(tx,`heal:${key}:${target.id}`,a.actor,'Добавить к исцелению',items.map(i=>({id:i.uuid,name:i.name,img:i.img}))),item=items.find(i=>i.uuid===selected);if(!item)return;
 const used=await invoke(tx,item,`heal:${key}:${target.id}`,'heal');if(!used)return;
 const rs=await roll(tx,`damage:${key}:healing-rider:${target.id}`,specFor(used.activity,'damage'));
 const result=await applyDamage(tx,`${key}:healing-rider`,used.activity,target,damageParts(rs));await applyEffects(used.activity,tx,[target.actor]);tx.results.push({name:target.name,token:target.uuid,outcome:'effect',...result});
}

async function rotAura(target){
 if(!target?.actor)return;
 for(const t of canvas.scene.tokens){
  const actor=t.actor,ref=actor?.getFlag(ID,'ebonCaster');
  if(!ref||ref===target.actor.uuid||actor.uuid===target.actor.uuid||!actor.items.some(i=>ebon(i)==='rot')||distanceAt(t,target)>convertRange(5))continue;
  const summoner=fromUuidSync(ref,{strict:false}),source=actor.items.find(i=>ebon(i)==='rot')?.system.activities.contents[0];
  if(!source||!summoner)continue;
  const dc=8+summoner.system.attributes.prof+summoner.system.abilities.cha.mod,scope=participants(source,[target]);
  const tx=await createCard({id:foundry.utils.randomID(),name:'Гнилостная аура',img:source.item.img,actor:actor.uuid,status:'running',rolls:{},results:[],choices:{},requests:[],...manualRollOptions(),before:capture(scope),scope,turn:turn(),periodic:source.uuid});
  executing++;
  try{
   const [result]=await roll(tx,'save:rot:'+target.id,{actor:target.actor.uuid,kind:'save',config:{ability:'con',target:dc,rolls:[{options:saveOptions(source,target,'con')}]},label:'Гнилостная аура · '+target.name});
   const saved=(await optionalBonus(tx,'rot',target.actor,result,'save')).total>=dc;
   if(!saved)await applyEffects(source,tx,[target.actor],{extra:{status:'poisoned',ebonRotAura:true,replaceNative:true,seconds:12,expiry:'targetStart'}});
   tx.results.push({name:target.name,token:target.uuid,outcome:saved?'save':'fail',save:result.total});
   tx.after=capture(scope);tx.status='complete';await persist(tx);
  }catch(error){await restore(tx.before);tx.status='error';tx.error=error.message;await persist(tx);}
  finally{executing--;}
 }
}
export async function classTurn(combat){
 const actor=combat.combatant?.actor;if(!combat.started||!actor)return;
 const event=`${combat.id}:${combat.round}:${combat.turn}`;if(actor.getFlag(ID,'classTurn')===event)return;
 await actor.setFlag(ID,'classTurn',event);
 await rotAura(combat.combatant.token??tokenOf(actor));
 await animalTurn(actor,combat,{common:performCommonAction});await steelTurn(actor,combat,{common:performCommonAction});
 for(const item of actor.items){const p=profile(item).turnStart;if(!p)continue;
  if(p.inspiration&&!actor.system.attributes.inspiration)await actor.update({'system.attributes.inspiration':true});
  const hp=actor.system.attributes.hp;
  if(p.bloodiedHealing&&hp.value>0&&hp.value<=(hp.effectiveMax??hp.max)/2){const value=Math.max(0,Roll.safeEval(Roll.replaceFormulaData(p.bloodiedHealing,item.getRollData(),{missing:0})));await applyHP(actor,[{value,type:'healing',properties:new Set()}]);}
 }
}
export async function extraTurns(combat){
 if(!combat.started)return;
 const extra=combat.combatants.filter(c=>c.getFlag(ID,'extraTurn'));
 if(combat.round!==1){if(extra.length)await combat.deleteEmbeddedDocuments('Combatant',extra.map(c=>c.id));return;}
 for(const c of [...combat.combatants])if(!c.getFlag(ID,'extraTurn')&&c.actor?.items.some(i=>profile(i).passive==='extraFirstRoundTurn')&&Number.isFinite(c.initiative)&&!extra.some(e=>e.getFlag(ID,'extraTurn')===c.id)){
  let eligible=c.getFlag(ID,'reflexesEligible');if(eligible===undefined){eligible=!c.actor.items.some(i=>profile(i).passive==='extraFirstRoundTurn'&&edition(i)==='2014')||!c.actor.statuses.has('surprised');await c.setFlag(ID,'reflexesEligible',eligible);}if(!eligible)continue;
  await combat.createEmbeddedDocuments('Combatant',[{actorId:c.actorId,tokenId:c.tokenId,sceneId:c.sceneId,initiative:c.initiative-10,hidden:c.hidden,flags:{[ID]:{extraTurn:c.id}}}]);
 }
}
export async function syncCompanions(combat=game.combat){
 await syncAnimalCombat(combat);await syncSteelCombat(combat);
 if(!combat||combat.scene?.id!==canvas.scene?.id)return;
 for(const token of canvas.scene.tokens){
  const controller=companionOwner(token.actor);if(!controller)continue;
  const parent=combat.combatants.find(c=>c.actor?.uuid===controller.uuid);if(!parent)continue;
  const existing=combat.combatants.find(c=>c.tokenId===token.id);
  const data={initiative:parent.initiative,[`flags.${ID}.companionOwner`]:controller.uuid};
  if(!existing)await combat.createEmbeddedDocuments('Combatant',[{tokenId:token.id,actorId:token.actor.id,sceneId:canvas.scene.id,...data}]);
  else if(existing.initiative!==parent.initiative||existing.getFlag(ID,'companionOwner')!==controller.uuid)await existing.update(data);
 }
}
export async function classRest(actor,result){
 await beastMasterRest(actor,result);await battleSmithRest(actor,result);
 await sorceryRest(actor,result);await armorerRest(actor);
 await wizardRest(actor,result);
 await wizardFreeRest(actor,result);
 await alchemistRest(actor,result,{run});
 await artilleristRest(actor,result);
 if(!result.longRest)return;
 if(actor.getFlag(ID,'chainsCarceri'))await actor.unsetFlag(ID,'chainsCarceri');
 if(actor.getFlag(ID,'arcaneWard'))await actor.unsetFlag(ID,'arcaneWard');
 if(actor.getFlag(ID,'overchannelUses'))await actor.unsetFlag(ID,'overchannelUses');
 const feature=actor.items.find(i=>profile(i).passive==='portentRest');if(!feature)return;
 const count=actor.items.some(i=>identifier(i)==='greater-portent')?3:2,values=[];
 for(let n=0;n<count;n++){const r=await new CONFIG.Dice.D20Roll('1d20').evaluate();values.push({id:foundry.utils.randomID(),value:r.total,used:false});await r.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:feature.name});}
 await actor.setFlag(ID,'portent',{values,turn:null});
}

async function spellBombardment(tx,a,key,rolls){
 const feature=castsSpell(a)&&a.actor.items.find(i=>profile(i).passive==='spellBombardment');if(!feature)return [];
 const usage=onceKey(tx),previous=tx.bombardment;
 // A spell such as Magic Missile shares one damage roll across its projectiles.
 // Reuse the same additional die for that roll, without granting another use.
 if(previous?.key===key)return damageParts(await roll(tx,`damage:${key}:bombardment`,previous.spec)).map(d=>({...d,properties:new Set([...d.properties,...previous.properties])}));
 if(a.actor.getFlag(ID,'once')?.spellBombardment===usage)return [];
 const dice=rolls.flatMap((r,index)=>r.dice.filter(d=>d.results.some(v=>v.active&&v.result===d.faces)).map(d=>({id:`${index}:${d.faces}`,faces:d.faces,type:r.options.type,properties:r.options.properties??[]})));
 const choices=[...new Map(dice.filter(d=>CONFIG.DND5E.damageTypes[d.type]).map(d=>[d.id,d])).values()];if(!choices.length)return [];
 const selected=await chooseAbility(tx,`bombardment:${key}`,a.actor,feature.name,choices.map(d=>({id:d.id,name:`1d${d.faces}`,img:feature.img,detail:game.i18n.localize(CONFIG.DND5E.damageTypes[d.type].label)})));
 const die=choices.find(d=>d.id===selected);if(!die)return [];
 const spec={actor:a.actor.uuid,kind:'formula',formula:`1d${die.faces}`,type:die.type,label:feature.name};
 const result=damageParts(await roll(tx,`damage:${key}:bombardment`,spec)).map(d=>({...d,properties:new Set([...d.properties,...die.properties])}));
 tx.bombardment={key,spec,properties:die.properties};await a.actor.setFlag(ID,'once',{...(a.actor.getFlag(ID,'once')??{}),spellBombardment:usage});return result;
}
async function adjustSpellDamage(tx,key,spec,result){
 if(!spec.activity||spec.kind!=='damage'&&!spec.metamagicDamage)return result;
 const a=recordedActivity(spec.activity,spec.itemData,fromUuidSync(spec.actor));
 return empoweredSpell(tx,key.replace(/^damage:/,''),a,result,{choose:chooseAbility,roll,consume});
}
async function afterHunterAttack(tx,key,a,target,attack){
 await incoming(tx,'afterAttack:'+key,a,target,attack,'afterAttack');
 await hunterAfterAttack(tx,key,a,target,{choose:chooseAbility,invoke,consume,stage,onceKey,attack});
}
async function stage(tx,a,targets,key,concentration){
 const policy=targetPolicy(a);
 if(['attack','save','damage','heal'].includes(a.type)){targets=targets.filter(t=>!invalidTarget(policy,t.actor)&&!invalidSpellObjectTarget(a,t.actor));if(!targets.length&&!fireAreaCanAffectWeb(a,tx.activity===a.uuid?tx.area:null))return;}
 if(a.flags?.[ID]?.primalAttack)validateBeastMaster(a,targets);if(a.flags?.[ID]?.animalAttack)validateAnimalActivity(a,targets);
 if(a.flags?.[ID]?.steelAttack||a.flags?.[ID]?.steelRepair)validateBattleSmith(a,targets);
 validateDemonTargets(a,targets);
 // Temporary owned Items are not part of the actor's embedded preparation.
 // Finalize their native DC once instead of treating undefined as a failed save.
 if(a.type==='save'&&!Number.isFinite(a.save?.dc?.value))a.item.prepareFinalAttributes();
 if(a.type==='save'&&!Number.isFinite(a.save?.dc?.value))throw new Error('В данных способности не удалось вычислить сложность спасброска.');
 if(a.item.type==='spell')targets=targets.filter(t=>!tx.spellImmunities?.includes(t.actor?.uuid));
 const p=activityProfile(a),outcomes=[];let attack;
 if(a.type==='attack'){
  const target=targets[0];if(!target)return;
  await recordAttackAttempt(a);
  const options=attackOptions(a,target,tx.rollMode);if(boltAdvantage(a,target))options.advantage=true;if((tx.opportunity&&key==='main'||key.includes(':movement-oa:'))&&hunterFeature(target.actor,'escape-the-horde'))options.disadvantage=true;
  const before=await incoming(tx,`beforeAttack:${key}`,a,target,{eventKey:key,options},'beforeAttack');if(replaying(tx,'beforeAttack:'+key)&&(before.disadvantage||before.cancelAdvantage))delete tx.rolls['attack:'+key];
  if(before.disadvantage)options.disadvantage=true;if(before.cancelAdvantage){options.advantage=false;options.disadvantage=false;options.nativeFlowNoAdvantage=true;}
  const rs=await roll(tx,`attack:${key}`,specFor(a,'attack',{nativeFlowHelpTarget:target.uuid,target:attackArmorClass(a,target),...(a.flags?.[ID]?.attackMode?{attackMode:a.flags[ID].attackMode}:{}),rolls:[{options}]}));attack=await optionalBonus(tx,key,a.actor,rs[0],'attack');attack.eventKey=key;attack.armorerNext=await consumeArmorerNextAttack(target);
  await deleteEffects(a.actor,recipes(a.actor).filter(r=>r.endOnAttackOrCast).map(r=>r.effect.id));
  const mirror=recipes(target.actor).find(r=>r.mirrorImages>0),attackerToken=activityOrigin(a),senses=a.actor.system.attributes.senses;
  if(mirror&&visible(attackerToken,target)&&!['blindsight','truesight'].some(k=>convertRange(Number(senses[k]??senses.ranges?.[k])||0,senses.units??'ft')>=distanceAt(attackerToken,target))){
   const redirect=(await roll(tx,`mirror:${key}`,{actor:target.actor.uuid,kind:'formula',formula:'1d20',label:'Зеркальное отражение'}))[0].total;
   if(redirect>=(mirror.mirrorImages===3?6:mirror.mirrorImages===2?8:11)){
    const destroyed=!attack.fumble&&(attack.critical||attack.total>=10+target.actor.system.abilities.dex.mod);
    if(destroyed){if(mirror.mirrorImages===1)await mirror.effect.delete();else await mirror.effect.update({[`flags.${ID}.recipe.mirrorImages`]:mirror.mirrorImages-1});}
    tx.results.push({name:target.name,token:target.uuid,outcome:destroyed?'Зеркальное отражение уничтожено':'Промах по зеркальному отражению',attack:attack.total});await persist(tx);return;
   }
  }
  await revealHidden(a.actor);
  await maintainRage(a.actor,'attack',{hostile:rageHostile(a.actor,target)});
  if(attack.options.attackMode==='twoHanded')await deleteEffects(a.actor,recipes(a.actor).filter(r=>r.bladesong).map(r=>r.effect.id));
  await deleteEffects(a.actor,recipes(a.actor).filter(r=>r.nextAttackAdvantage).map(r=>r.effect.id));
  for(const e of target.actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.distracted&&e.getFlag(ID,'sourceActor')!==a.actor.uuid))await e.delete();
  await preparedManeuvers(tx,a,target,attack);
  let naturalCritical=attack.critical;const criticalImmune=criticalImmunity(target.actor);attack.naturalCritical=naturalCritical;
  if(criticalImmune)attack.critical=false;
  let reactionAC=0;
  let forcedMiss=!!before.forceMiss;const hits=()=>!forcedMiss&&!attack.fumble&&(attack.forceHit||naturalCritical||attack.total>=attackArmorClass(a,target)+reactionAC);
  if(!hits()&&!forcedMiss)await attackCorrection(tx,key,a,target,attack);
  let hitReaction=false;
  if(hits()){const response=await incoming(tx,`incomingHit:${key}`,a,target,attack,'incomingHit');forcedMiss=!!response.forceMiss;reactionAC=response.acBonus;hitReaction=true;}
  if(!hits()&&!forcedMiss){
   attack=await seekingSpell(tx,key,a,attack,{choose:chooseAbility,roll,consume});naturalCritical=attack.critical;attack.naturalCritical=naturalCritical;if(criticalImmune)attack.critical=false;
   if(hits()&&!hitReaction){const response=await incoming(tx,`incomingHit:${key}`,a,target,attack,'incomingHit');forcedMiss=!!response.forceMiss;reactionAC=response.acBonus;}
  }

  if(hits()&&!criticalImmune&&criticalHit(a,target))attack.critical=true;
  tx.rollOverrides??={};tx.rollOverrides[`attack:${key}`]={...tx.rollOverrides[`attack:${key}`],total:attack.total,formula:attack.formula};
  const outcome=!hits()?'miss':attack.critical?'critical':'hit';outcomes.push({name:target.name,token:target.uuid,outcome,attack:attack.total,privateAttack:!!attack.private});
  if(outcome!=='miss')await hunterHit(tx,a,target,{applyEffects});
  if(outcome==='miss'){await incoming(tx,`incomingMiss:${key}`,a,target,attack,'incomingMiss');if(potentCantrip(a,{miss:true})&&!cannonActor(target.actor)&&!nonCreatureSpellObject(target.actor))outcomes.at(-1).potentCantrip=true;else{tx.results.push(...outcomes);await afterHunterAttack(tx,key,a,target,attack);await persist(tx);return;}}
 }
 if(a.type==='save'){
  const ambush=castsSpell(a)&&(a.actor.statuses.has('invisible')||tx.wildCastInvisible?.[a.item.uuid])&&a.actor.items.some(i=>profile(i).passive==='invisibleSpellSaves');
  await deleteEffects(a.actor,recipes(a.actor).filter(r=>r.endOnForceSave).map(r=>r.effect.id));
  const abilities=[...a.save.ability];if(!abilities.length)throw new Error('В данных не указана характеристика спасброска.');
  for(const target of targets){
    if(policy.living&&deadActor(target.actor))continue;
    if(p.transform==='polymorph'&&!a.item.getFlag(ID,'wildSurgeForcedSave')&&edition(a.item)==='2014'&&await chooseAbility(tx,`form-willing:${key}:${target.id}`,target.actor,'Согласиться на превращение?',[{id:'accept',name:'Согласиться · без спасброска'}])){outcomes.push({name:target.name,token:target.uuid,outcome:'fail',willing:true});continue;}
   const ability=abilities.length===1?abilities[0]:await choose(tx,`saveAbility:${key}:${target.id}`,target.actor,'Характеристика спасброска',abilities.map(id=>({id,name:game.i18n.localize(CONFIG.DND5E.abilities[id].label)})));
   if(!ability)throw new Error('Выбор спасброска отменён.');
   if(sculptSave(tx,a,target)){outcomes.push({name:target.name,token:target.uuid,outcome:'save',automaticSave:true,sculpted:true});continue;}
   const metamagic=await metamagicSave(a,target);if(metamagic.automatic){outcomes.push({name:target.name,token:target.uuid,outcome:'save',automaticSave:true,metamagicNoDamage:metamagic.noDamage});continue;}
   const options=saveOptions(a,target,ability);if(metamagic.disadvantage)options.disadvantage=true;if(ambush||legacyAmbush(a,target,tx)||tx.wildModifiers?.[a.item.uuid]?.disadvantage)options.disadvantage=true;
   if(p.shatter){if(edition(a.item)==='2024'){if(target.actor.system.details.type?.value==='construct')options.disadvantage=true;}else{const material=target.actor.getFlag(ID,'material');if(material==='inorganic'||material==null&&await chooseAbility(tx,'shatterMaterial:'+key+':'+target.id,a.actor,'Громовой урон · '+target.name,[{id:'inorganic',name:'Тело из камня, кристаллов или металла · помеха'}]))options.disadvantage=true;}}
   const rs=await roll(tx,`save:${key}:${target.id}`,{actor:target.actor.uuid,kind:'save',config:{ability,target:a.save.dc.value,bindingContext:bindingSaveContext(a,activityProfile(a)),rolls:[{options}]},label:`Спасбросок · ${target.name}`});
   if(policy.living&&deadActor(target.actor))continue;
   await maintainRage(a.actor,'save',{hostile:rageHostile(a.actor,target)});
   const result=await optionalBonus(tx,`${key}:${target.id}`,target.actor,rs[0],'save');
   if(castsSpell(a))await deleteEffects(target.actor,recipes(target.actor).filter(r=>r.spellSaveDisadvantage&&r.effect.getFlag(ID,'sourceActor')===a.actor.uuid).map(r=>r.effect.id));
   outcomes.push({name:target.name,token:target.uuid,outcome:!automaticFailure(target.actor,ability)&&result.total>=a.save.dc.value?'save':'fail',save:result.total});
  }
 }
 if(!outcomes.length)outcomes.push(...targets.map(t=>({name:t.name,token:t.uuid,outcome:'Использовано'})));
 let damages=[],healingSpec;
 if(!p.effect?.hpBonus&&a.getDamageConfig?.().rolls?.length){
  let bonus=p.damageBonus??'';
  if(castsSpell(a)&&isWizardSpell(a.item)&&a.item.system.school==='evo'&&a.actor.items.some(i=>profile(i).passive==='evocationBonus')&&!tx.evocationApplied&&await claimSpellObjectDamageBonus(a,'evocation')){bonus=[bonus,String(a.actor.system.abilities.int.mod)].filter(Boolean).join(' + ');tx.evocationApplied=true;}
  if(a.type==='heal'&&a.healing?.types.has('healing')&&a.item.type==='spell'&&a.item.system.level>0&&tx.usage?.consume?.spellSlot!==false&&a.actor.items.some(i=>profile(i).passive==='lifeHealing'))bonus=[bonus,String(2+a.item.system.level+(Number(a.item.getFlag('dnd5e','scaling'))||0))].filter(Boolean).join(' + ');
  const damageKey=p.projectiles?.shared?(key.startsWith('wild:')?key.replace(/:projectile\d+$/,':shared'):'shared'):key;
  const alchemical=await alchemicalSavant(tx,damageKey,a,{choose:chooseAbility}),firearm=await arcaneFirearmBonus(tx,damageKey,a,{choose:chooseAbility,roll});
  healingSpec=specFor(a,'damage',{nativeFlowSeparateRiders:!!attack&&!outcomes.some(o=>o.potentCantrip),nativeFlowAlchemicalBonus:alchemical,nativeFlowFirearmBonus:firearm,isCritical:attack?.critical&&!outcomes.some(o=>o.potentCantrip),ability:attack?.options.ability,attackMode:attack?.options.attackMode,nativeFlowDamageBonus:bonus,nativeFlowMaximize:maximizesWizardSpell(a)||!!tx.wildModifiers?.[a.item.uuid]?.maximize});
  if(a.type==='heal'&&a.healing?.types?.has('healing'))healingSpec.label='Лечение';
  const original=await roll(tx,`damage:${damageKey}`,healingSpec);const rs=await empoweredSpell(tx,damageKey,a,original,{choose:chooseAbility,roll,consume});damages=damageParts(rs).map(d=>({...d,value:d.value*(p.healingMultiplier??1)}));
  damages.push(...await spellBombardment(tx,a,damageKey,rs));
  if(damages.some(d=>!d.type))throw new Error('В данных активности не указан тип урона/лечения.');
 }
 if(p.turnUndead&&outcomes.some(o=>o.outcome==='fail')){
  const sear=a.actor.items.find(i=>identifier(i)==='sear-undead'),damage=sear?.system.activities.find(v=>v.type==='damage');
  if(damage){const rs=await roll(tx,`damage:${key}:sear`,specFor(damage,'damage'));damages.push(...damageParts(rs));}
 }
 if(attack&&!outcomes.some(o=>o.potentCantrip)){
  damages.push(...await bonusDamage(tx,key,a,targets[0],attack,damages[0]?.type,damages[0]?.properties));
  damages.push(...await armorerBonusDamage(tx,key,a,attack,{choose:chooseAbility,roll,damageParts}));
  damages.push(...await primalChargeDamage(tx,key,a,targets[0],attack,{roll,straightMovement}));
  if(attack.armorerNext)damages.push(...damageParts(await roll(tx,'damage:'+key+':perfected-lightning',{actor:a.actor.uuid,kind:'formula',formula:attack.critical?'2d6':'1d6',type:'lightning',label:'Совершенная броня · молния'})));
 }
 await igniteFromDamage(tx,a,damages,targets.filter(t=>outcomes.some(o=>o.token===t.uuid&&o.outcome!=='miss')),key);
 let pool=p.healingPool?damages.filter(d=>d.type==='healing').reduce((n,d)=>n+d.value,0):Infinity;
 for(const outcome of outcomes){
  const target=targets.find(t=>t.uuid===outcome.token);let multiplier=outcome.outcome==='save'?(a.damage?.onSave==='half'?.5:a.damage?.onSave==='full'?1:0):1;
  if(policy.living&&deadActor(target.actor)){outcome.outcome='Цель погибла';continue;}
  const potent=outcome.potentCantrip||outcome.outcome==='save'&&potentCantrip(a)&&!cannonActor(target.actor)&&!nonCreatureSpellObject(target.actor);if(potent)multiplier=.5;
  if(a.type==='save'&&a.save.ability.has('dex')&&a.damage.onSave==='half'&&!incapacitated(target.actor)&&(target.actor.items.some(i=>profile(i).saveRule==='evasion')||rollRule(target.actor,'superSaver.dex')))multiplier=outcome.outcome==='save'?0:.5;
  if(a.type==='save'&&a.damage.onSave==='half'&&!incapacitated(target.actor)&&(a.item.type==='spell'||a.item.system.properties?.has('mgc')||a.flags?.[ID]?.magical)&&(recipes(target.actor).some(r=>r.spellEvasion)||target.actor.effects.some(e=>e.active&&e.getFlag(ID,'aura')?.ebonCircle)))multiplier=outcome.outcome==='save'?0:.5;
  if((outcome.metamagicNoDamage||outcome.sculpted)&&a.damage?.onSave==='half')multiplier=0;
  let appliedDamage=await everLivingHealing(tx,key,a,target,damages,healingSpec,{roll,multiplier:p.healingMultiplier??1});
  if(p.healingCap){const hp=target.actor.system.attributes.hp,amount=Math.min(pool,Math.max(0,Math.floor(hp.max*p.healingCap)-resolutionHP(target.actor).value));pool-=amount;appliedDamage=[{value:amount,type:'healing',properties:new Set()}];}
  if(appliedDamage.length){
   if(appliedDamage.every(d=>d.type==='healing'))outcome.healing=true;
   Object.assign(outcome,await applyDamage(tx,key,a,target,appliedDamage,{multiplier,attack:outcome.potentCantrip?null:attack}));
   if(outcome.dead||policy.living&&deadActor(target.actor))continue;
  }
  if(potent)continue;
  if(attack){await armorerHit(tx,a,target,outcome,{applyEffects});await primalHit(tx,key,a,target,attack,{roll,saveOptions,automaticFailure,optionalBonus,applyInfusionStatus});await animalHit(tx,key,a,target,{roll,straightMovement,saveOptions,automaticFailure,optionalBonus,applyInfusionStatus});}
  if(armorerKind(a.item)==='perfected'&&outcome.outcome==='fail')await perfectedArmorerPull(tx,key,a,target,outcome);
  for(const movement of attack?.hitMoves??[]){const fn=movement.kind==='pull'?pullToward:pushAway;outcome[movement.kind==='pull'?'pulled':'pushed']=await fn(tokenOf(a.actor),target,movement.feet,{move:destination=>maneuverWalk(tx,target,destination,`${key}:invocation:${movement.item}`,'displace')});}
  if(attack?.pactSmiteProne)await applyInfusionStatus(tx,target.actor,'prone');
  for(const rider of attack?.smiteEffects??[]){if(rider.power)rider.power.limit=Math.max(0,outcome.applied??0);await smiteEffects(tx,key,target,rider);}
  if(ebon(a.item))await ebonAfterSave(tx,key,a,target,outcome,{pullToward,walk:maneuverWalk,vacant:armorerVacantPull,tokenOf,distanceAt});
  await resolveCunningStrike(tx,key,target,attack,{choose:chooseAbility,roll,optionalBonus,move:moveThroughAreas});
  if(outcome.applied<0&&castsSpell(a))await healingRider(tx,a,target,key);
  await resolveRestoration(tx,key,a,target,{choose:chooseAbility});
  if(isAlterSelf(a.item))await applyAlterSelf(tx,a,target,{choose:chooseAbility,applyEffects,concentration});
  for(const status of p.removeStatuses??[])await target.actor.toggleStatusEffect(status,{active:false});
  const sizeOrder=['tiny','sm','med','lg','huge','grg'],sizeAllowed=!p.failedSave?.maxSize||sizeOrder.indexOf(target.actor.system.traits.size)<=sizeOrder.indexOf(p.failedSave.maxSize);
  if(outcome.outcome==='fail'&&p.failedSave&&sizeAllowed){
   if(p.failedSave.control)await elementalControl(tx,a,target,key,p.failedSave.control,outcome);
   if(p.failedSave.status)await applyInfusionStatus(tx,target.actor,p.failedSave.status);
   if(p.failedSave.push)outcome.pushed=await pushAway(tokenOf(a.actor),target,p.failedSave.push,{move:destination=>maneuverWalk(tx,target,destination,`${key}:push`,'displace')});
   if(p.failedSave.disarm){const held=target.actor.items.filter(i=>i.system.equipped&&i.type==='weapon');const id=held.length===1?held[0].uuid:await chooseAbility(tx,`disarm:${key}:${target.id}`,a.actor,'Выберите оружие для обезоруживания',held.map(i=>({id:i.uuid,name:i.name,img:i.img})));const weapon=held.find(i=>i.uuid===id);if(weapon){await weapon.update({'system.equipped':false,[`flags.${ID}.dropped`]:{scene:canvas.scene.id,x:target.x,y:target.y,elevation:target.elevation}});outcome.disarmed=weapon.name;}}
  }
  if(p.banishment&&!p.smite&&outcome.outcome==='fail')await banishTarget(tx,key,a,target,concentration);
  if(p.transform==='polymorph'&&outcome.outcome==='fail'){
   const form=await fromUuid(tx.forms[target.uuid]);validatePolymorphForm(target.actor,form);
   let keepTempHP=false;
   if(edition(a.item)==='2024'&&target.actor.system.attributes.hp.temp>0)keepTempHP=await chooseAbility(tx,`form-temp:${key}:${target.id}`,target.actor,'Временные хиты превращения',[{id:'keep',name:`Оставить текущие: ${target.actor.system.attributes.hp.temp}`},{id:'replace',name:`Получить хиты зверя: ${form.system.attributes.hp.max}`}])==='keep';
   await applyPolymorph(tx,{activity:a,targetToken:target,formActor:form,edition:edition(a.item),seconds:durationSeconds(a.duration)??3600,concentration,keepTempHP});outcome.form=form.name;
  }
  const hpBefore=target.actor.system.attributes.hp.value;
  const effects=p.areaEvent||p.banishment||p.transform||isAlterSelf(a.item)?[]:await applyEffects(a,tx,[target.actor],{concentration,saved:outcome.outcome==='save',extra:p.mark?{mark:p.mark}:a.type==='save'&&outcome.outcome==='fail'?p.saveEffect:undefined});
  if(p.effect?.hpBonus)outcome.applied=hpBefore-target.actor.system.attributes.hp.value;
  if(effects.length&&outcome.outcome==='Использовано')outcome.outcome='effect';
 }
 tx.results.push(...outcomes);if(attack)await afterHunterAttack(tx,key,a,targets[0],attack);await persist(tx);
}

async function chooseWildManual(tx,actor){
 if(Object.hasOwn(tx.choices,'wild-manual'))return tx.choices['wild-manual'];
 const value=tx.decisions?.['wild-manual']??await rpc(gm(),'choose',{actor:actor.uuid,title:'Мастер · Порыв дикой магии',choices:[{id:'surge',name:'Сделать бросок по таблице'}]});
 if(value&&value!=='surge'&&value!=='skip')throw new Error('Недопустимый выбор порыва.');
 tx.choices['wild-manual']=value==='surge';return value==='surge';
}
const wildApi={applyDamage,
 async surgeSpell(tx,feature,key,id,{targets,level,projectiles}={}){
  const uuid={fireball:'j2cNLHZYnbKl46gZ','magic-missile':'FgeTrsMqHnbTEIPl'}[id];
  let original=feature.actor.items.find(i=>identifier(i)===id&&edition(i)==='2014');
  if(!original&&uuid)original=await fromUuid(`Compendium.laaru-dnd5-hw.spells.Item.${uuid}`,{strict:false});
  // Resolve the installed source by its native identifier if a translated pack
  // version has changed the document ID. Do not copy imported executable flags.
  if(!original){const pack=game.packs.get('laaru-dnd5-hw.spells');if(pack){const index=await pack.getIndex({fields:['system.identifier']});const entry=index.find(i=>identifier({system:{identifier:i.system.identifier},getFlag:()=>null,_stats:{compendiumSource:i.uuid}})===id);if(entry)original=await pack.getDocument(entry._id);}}
  if(!original)throw new Error(`В установленном компендиуме не найдено заклинание порыва: ${id}.`);
  const data=original.toObject();data.effects=[];data.flags={'native-flow':{wildSurgeSpell:true},dnd5e:{scaling:Math.max(0,level-Number(data.system.level))}};data.system.sourceItem='class:sorcerer';
  for(const a of Object.values(data.system.activities??{})){a.activation={type:'special',override:true};a.consumption={spellSlot:false,targets:[]};a.duration={...a.duration,concentration:false,override:true};}
  const item=new CONFIG.Item.documentClass(data,{parent:feature.actor}),a=adaptActivity(primaryActivity(item)??item.system.activities.contents[0],Math.max(0,level-item.system.level));
  if(!projectiles){await stage(tx,a,targets??[],`wild:${key}:${id}`);return;}
  const source=tokenOf(feature.actor),candidates=canvas.scene.tokens.filter(t=>t.actor&&visible(source,t)&&distanceAt(source,t)<=convertRange(120));
  for(let n=0;n<projectiles;n++){
   const selected=await chooseAbility(tx,`wild-missile:${key}:${n}`,feature.actor,`Волшебная стрела · снаряд ${n+1}/${projectiles}`,candidates.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));if(!selected)throw new Error('Не выбрана цель волшебной стрелы.');
   const target=candidates.find(t=>t.uuid===selected);await incoming(tx,`wild-missile:${key}:${n}`,a,target,null,'incomingHit');
   if(target.actor.effects.some(e=>e.active&&(e.getFlag(ID,'key')?.startsWith('shield:')||e.getFlag(ID,'recipe')?.blockMagicMissile))){tx.results.push({name:target.name,outcome:'blocked'});continue;}
   await stage(tx,a,[target],`wild:${key}:${id}:projectile${n}`);
  }
 },
 async surgeComplex(tx,feature,value,key){
  if(await resolveWildComplex(tx,feature,value,key,{stage}))return;
  if([13,14,19,20,63,64].includes(value)){
   const type=value<15?'confusion':value<21?'grease':'fog-cloud',uuid={confusion:'C9fepAkODbp8wUjv',grease:'bbTImv4AXCPGNw8Q','fog-cloud':'2CzE8KsLIdmcvsy6'}[type],original=await fromUuid(`Compendium.laaru-dnd5-hw.spells.Item.${uuid}`),data=original.toObject();
   data.effects=[];data.flags={'native-flow':{wildSurgeSpell:true}};data.system.sourceItem='class:sorcerer';
   for(const a of Object.values(data.system.activities??{})){a.activation={type:'special',override:true};a.consumption={spellSlot:false,targets:[]};a.duration={...a.duration,concentration:false,override:true};a.range={override:true,units:'any'};}
   const item=new CONFIG.Item.documentClass(data,{parent:feature.actor});item.prepareFinalAttributes();
   const a=primaryActivity(item)??item.system.activities.contents[0],source=tokenOf(feature.actor),size=canvas.scene.grid.size,px=feet=>convertRange(feet)/canvas.scene.grid.distance*size,center={x:source.x+source.width*size/2,y:source.y+source.height*size/2};
   if(type==='confusion'){await stage(tx,a,canvas.scene.tokens.filter(t=>t.actor&&distanceAt(source,t)<=convertRange(10)),`wild:${key}:confusion`);for(const target of actors())for(const e of target.effects.filter(e=>e.getFlag(ID,'transaction')===tx.id&&e.getFlag(ID,'recipe')?.confusion&&e.getFlag(ID,'source')===a.item.uuid))await e.setFlag(ID,'source',feature.uuid);return;}
   const shapes=[type==='grease'?{type:'rectangle',x:center.x-px(5),y:center.y-px(5),width:px(10),height:px(10),rotation:0}:{type:'circle',...center,radius:px(20)}];
   const area=await createArea(a,{...tx,area:[{shapes,flags:{[ID]:{areaElevation:source.elevation}}}],concentration:null});
   if(type==='grease')await resolveAreaHit(tx,area,canvas.scene.tokens.filter(t=>t.actor&&areaContainsToken(area,t)),'initial');
   tx.results.push({name:a.item.name,outcome:'Область действует без концентрации'});return;
  }
  const [effect]=await applyEffects(primaryActivity(feature),tx,[feature.actor],{extra:{replaceNative:true,wildPending:{value,key},seconds:60}});
  tx.results.push({name:feature.name,outcome:`Результат ${value}: требуется завершить автоматизацию; мастер видит ожидающий эффект`});
 }
};
async function resolve(tx){await resolveCore(tx);await finishWildCasts(tx,wildApi);await finishStoredUses(tx);await finishWandCharges(tx,{roll});}
async function wildMagicTurn(combat,previous,phase){
 const current=combat.combatant?.actor,ended=combat.combatants.get(previous?.id)?.actor;
 const events=[];
 if((!phase||phase==='start')&&current)for(const r of recipes(current).filter(r=>r.wildRepeat))events.push({source:current,effect:r.effect,key:`${combat.id}:${combat.round}:${combat.turn}:start`,repeat:true});
 if((!phase||phase==='start')&&current)for(const r of recipes(current).filter(r=>r.confusion))events.push({source:fromUuidSync(r.effect.getFlag(ID,'sourceActor'),{strict:false}),target:tokenOf(current),effect:r.effect,key:`${combat.id}:${combat.round}:${combat.turn}:start`,confusion:true});
 if((!phase||phase==='end')&&ended&&previous?.key)for(const source of actors())for(const r of recipes(source).filter(r=>r.wildBlindingLight)){
  const s=tokenOf(source),target=tokenOf(ended);if(s&&target&&distanceAt(s,target)<=convertRange(5)&&!ended.system.traits.ci.value.has('blinded'))events.push({source,effect:r.effect,key:`${combat.id}:${previous.key}:end`,target});
 }
 for(const event of events){
  if(event.effect.getFlag(ID,'wildEvent')===event.key)continue;
  if(!event.source)continue;const feature=surgeFeature(event.source)??fromUuidSync(event.effect.getFlag(ID,'source'),{strict:false});if(!feature)continue;const scope=areaScope();
  const tx=await createCard({id:foundry.utils.randomID(),actor:event.source.uuid,name:event.effect.name,img:event.effect.img,status:'running',periodic:event.effect.uuid,scope,before:capture(scope),turn:turn(),rolls:{},results:[],choices:{},requests:[],...manualRollOptions()});executing++;
  try{
   await event.effect.setFlag(ID,'wildEvent',event.key);
   if(event.repeat)await resolveWildSurge(tx,feature,'periodic',wildApi,{repeat:true});
   else if(event.confusion)await confusionTurn(tx,event.target,event.effect);
   else {await applyEffects(primaryActivity(feature),tx,[event.target.actor],{extra:{replaceNative:true,status:'blinded',expiry:'targetNextEnd',seconds:12}});tx.results.push({name:event.target.name,outcome:'Ослеплён сиянием'});}
   await reconcileEffects();await syncAuras();await resolveDemonRelease(tx,{roll});await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);
  }catch(error){await restore(tx.before);tx.error=error.message;tx.status='error';await persist(tx);}finally{executing--;}
 }
}
async function confusionTurn(tx,target,effect){
 if(!target)return;const actor=target.actor,value=(await roll(tx,'confusion:behavior',{actor:actor.uuid,kind:'formula',formula:'1d10',label:'Поведение в замешательстве'}))[0].total;
 tx.results.push({name:target.name,outcome:`Замешательство · ${value}`});if(value>=9)return;
 if(value===1){
  const direction=(await roll(tx,'confusion:direction',{actor:actor.uuid,kind:'formula',formula:'1d8',label:'Случайное направление'}))[0].total-1,angle=direction*Math.PI/4-Math.PI/2,distance=remainingMovement(actor),size=canvas.scene.grid.size,pixels=distance/canvas.scene.grid.distance*size,origin=target.object.center;let travel=0;
  for(let step=Math.min(size/10,pixels);pixels>0&&step<=pixels+.001;step=Math.min(pixels,step+size/10)){
   const end={x:origin.x+Math.cos(angle)*step,y:origin.y+Math.sin(angle)*step};if(!canvas.dimensions.sceneRect.contains(end.x,end.y)||target.object.checkCollision(end,{origin,type:'move',mode:'any'}))break;
   const p={x:target.x+Math.cos(angle)*step,y:target.y+Math.sin(angle)*step};if(canvas.scene.tokens.some(t=>t.actor&&t.id!==target.id&&Math.abs(t.elevation-target.elevation)<canvas.scene.grid.distance&&p.x<t.x+t.width*size-.01&&p.x+target.width*size>t.x+.01&&p.y<t.y+t.height*size-.01&&p.y+target.height*size>t.y+.01))break;
   travel=step;if(step===pixels)break;
  }
  if(travel)await maneuverWalk(tx,target,{x:target.x+Math.cos(angle)*travel,y:target.y+Math.sin(angle)*travel,elevation:target.elevation},'confusion');
 }else if(value>=7){
  const attacks=actor.items.filter(i=>i.type!=='weapon'||equipped(i)).flatMap(i=>i.system.activities.contents).filter(a=>a.type==='attack'&&a.attack.type.value==='melee'&&a.item.type!=='spell'&&a.attack.type.classification!=='spell'),candidates=canvas.scene.tokens.filter(t=>t.actor&&t.id!==target.id&&attacks.some(a=>distanceAt(target,t)<=(rangeDistance(a)??convertRange(5))+.01));
  if(candidates.length){const random=(await roll(tx,'confusion:target',{actor:actor.uuid,kind:'formula',formula:`1d${candidates.length}`,label:'Случайная цель атаки'}))[0].total-1,victim=candidates[random],weapons=attacks.filter(a=>distanceAt(target,victim)<=(rangeDistance(a)??convertRange(5))+.01),chosen=weapons.length===1?weapons[0].uuid:await chooseAbility(tx,'confusion:weapon',actor,'Одна рукопашная атака',weapons.map(a=>({id:a.uuid,name:a.item.name,img:a.item.img}))),weapon=weapons.find(a=>a.uuid===chosen);if(weapon){const used=await consume(weapon,{consume:{action:false,spellSlot:false}});await stage(tx,used.activity,[victim],'confusion:attack');}}
 }
 const movements=['walk','fly','swim','climb','burrow'].map(k=>({_id:foundry.utils.randomID(),key:`system.attributes.movement.${k}`,value:'0',type:'override'}));
 await actor.createEmbeddedDocuments('ActiveEffect',[{name:'Замешательство · нет действий и перемещения',img:effect.img,type:'base',transfer:false,start:ActiveEffect.implementation.getEffectStart(),duration:{value:null,units:'rounds',expiry:'turnEnd'},system:{changes:movements},flags:{[ID]:{managed:true,sourceActor:actor.uuid,source:effect.getFlag(ID,'source'),sourceTurn:`${game.combat.round}:${game.combat.turn}`,recipe:{confusionTurn:true,expiry:'currentEnd',seconds:6}}}}]);
}
async function resolveCore(tx){
 if(await configureWizardSpells(tx,sourceActivity(tx),{choose:chooseAbility}))return;
 const a=sourceActivity(tx),p=activityProfile(a);let targets=descriptors(tx.targets);const concentration=tx.concentration&&fromUuidSync(tx.concentration,{strict:false});
 tx.bindingApplied={};tx.metamagicPaidNow=[];tx.metamagicDerived={};tx.results=[];tx.requests=[];tx.actionCosts={};tx.maneuvers={};tx.extraRiders={};tx.usedRolls={};tx.rollOverrides={};tx.evocationApplied=false;tx.alchemicalSavant={};tx.castEvents={};tx.overchannel={};tx.bombardment=null;tx.wildCasts=[];tx.wildModifiers={};tx.wildCastInvisible={};tx.counterRefunded={};tx.counterAttempts=[];recordAction(tx,a.actor,tx.cost);if(profile(a.item).extraCost)recordAction(tx,a.actor,profile(a.item).extraCost);
 tx.arcaneFirearm={};tx.sculpted={};
 if(tx.sorceryConversion){const c=tx.sorceryConversion;tx.results.push({name:a.actor.name,outcome:c.mode==='create'?`Создана ячейка ${c.level}-го уровня · ${c.points} очк.`:`Восстановлено ${c.points} очк. чародейства`});return;}
 if(a.flags?.[ID]?.sorceryIncarnate){const innate=a.actor.items.find(i=>identifier(i)==='innate-sorcery'&&edition(i)==='2024');await applyEffects(a,tx,[a.actor],{extra:{featureSource:innate.uuid,innateSorcery:true,seconds:60,replaceNative:true}});tx.results.push({name:a.actor.name,outcome:'Врождённое чародейство действует'});return;}
 const held=tx.readied??validateReadyRelease(a,tx.readyRelease);
 // A readied spell was cast and paid when held; release is a reaction, not another cast.
 if(!held){
  await recordMetamagicCast(tx,a,'main');
  await prepareOverchannel(tx,a,'main',tx.slotReceipt,{choose:chooseAbility});
  if(await counterspellCast(tx,a,{slotReceipt:tx.slotReceipt??[],concentration:tx.concentration},'main')){await castFeatures(tx,a,tx.usage,'main');if(p.dispelMagic&&spellBreaker(a.actor))await refundSpellSlots(tx,'main',a,tx.slotReceipt);return;}
  if(await slowCasting(tx,a,{roll}))return;
 }
 if(tx.ready){if(castsSpell(a)){tx.wildCastInvisible[a.item.uuid]=a.actor.statuses.has('invisible');await castFeatures(tx,a,tx.usage,'main');await deleteEffects(a.actor,recipes(a.actor).filter(r=>r.endOnAttackOrCast).map(r=>r.effect.id));}await holdReady(tx,a,{...tx.ready,ambushTargets:tx.hiddenSpellTargets?.[a.item.uuid],castInvisible:tx.wildCastInvisible[a.item.uuid]});return;}
 if(held?.spell){tx.hiddenSpellTargets??={};tx.hiddenSpellTargets[a.item.uuid]=held.ambushTargets??[];tx.wildCastInvisible[a.item.uuid]=!!held.castInvisible;}
 if(held?.common){if(held.common==='move')await readiedMovement(tx,a.actor,{move:maneuverWalk});else await performCommonAction(tx,a.actor,{kind:held.common,hide:tx.readyHide},{readied:true});return;}
 if(p.selfTeleport){
  await castFeatures(tx,a,tx.usage,'main');
  const source=targets[0],{x,y,elevation}=tx.position;
  validateTeleportPoint(source,tx.position,p.selfTeleport);
  await moveThroughAreas(source,[{x,y,elevation,action:'displace',teleport:true}],{animate:true},tx);
  tx.results.push({name:source.name,outcome:'Телепортация'});return;
 }
 targets=await shareBeastSpell(tx,a,targets,{choose:chooseAbility});targets=await shareSteedSpell(tx,a,targets,{choose:chooseAbility});
 if(!p.area)await prepareSculpt(tx,a,targets.filter(t=>!cannonActor(t.actor)&&!nonCreatureSpellObject(t.actor)),{choose:chooseAbility});
 await payFamiliarTouch(tx,a,targets,{recordAction});
 await recordWarlockCast(a,targets);
 if(p.wildMagicTeleport){await wildTeleport(tx,'wild-teleport',a.actor,p.wildMagicTeleport);tx.results.push({name:a.actor.name,outcome:'Телепортация'});return;}
 if(p.wildMagicLevitate){await wildLevitate(tx,a.actor);tx.results.push({name:a.actor.name,outcome:'Изменение высоты'});return;}
 if(p.wildMagic==='2014'){const chosen=await chooseWildManual(tx,a.actor);if(chosen)await resolveWildSurge(tx,a.item,'manual',wildApi);return;}
 if(await resolveCannonCreation(tx,a,{createSummon:createManagedSummon}))return;
 if(a.type==='summon'&&!profile(a.item).mageHand){await castFeatures(tx,a,tx.usage,'main');await resolveNativeSummons(a,tx,{choose:chooseAbility,roll,rpc,owner,stage,recordAction,areaHit:resolveAreaHit});return;}
 if(await maneuverUse(tx,a,targets))return;
 if(p.rageAction){await rageAction(a.actor,p.rageAction);tx.results.push({name:a.actor.name,outcome:p.rageAction==='extend-rage'?'Ярость продлена':'Ярость завершена'});return;}
 if(!p.area)await resolveSpellTheft(tx,a,targets);
 await castFeatures(tx,a,tx.usage,'main');
 if(await willToLive(tx,a)||await activateAvatar(tx,a))return;
 await tremorGround(tx,a,chooseAbility);
 if(ebon(a.item)&&await ebonAction(tx,a,targets,concentration,{choose:chooseAbility,roll,applyDamage,tokenOf,optionalBonus,saveOptions}))return;
 if(await resolveDispel(tx,a,targets,{roll,optionalBonus}))return;
 if(p.sleep){await resolveSleep(tx,a,targets.filter(t=>!tx.spellImmunities?.includes(t.actor.uuid)),{roll,optionalBonus,specFor});return;}
 if(await useSpellObject(tx,a,{choose:chooseAbility,rpc,owner,recordAction,stage,areaHit:resolveAreaHit}))return;
 if(await useSteedStep(tx,a,{move:moveThroughAreas}))return;
 if(await useSteedControl(tx,a,{choose:chooseAbility,recordAction}))return;
 if(await useFamiliarControl(tx,a,{choose:chooseAbility,rpc,owner,recordAction,stage,consume}))return;
 if(await finishWizardEye(tx,a,{applyEffects}))return;
 if(await finishWardRecharge(tx,a))return;
 if(await useMonkSurfaceRun(tx,a))return;
 if(await resolveMonkUtility(tx,a,{choose:chooseAbility,applyEffects,deleteEffects}))return;
 if(await rogueUtility(tx,a,targets))return;
 if(await resolveInfusionUtility(tx,a,{teleport:async(tx,a)=>{await wildTeleport(tx,'infusion-boots',a.actor,15,{validate:windingPositionAllowed});tx.results.push({name:a.actor.name,outcome:'Телепортация в ранее занятое место'});}}))return;
 if(await useCannon(tx,a,targets,{choose:chooseAbility,rpc,owner,roll,stage,applyDamage,damageParts,push:(source,target,feet,key)=>pushAway(source,target,feet,{move:destination=>maneuverWalk(tx,target,destination,key,'displace')})}))return;
 if(await useAlterSelf(tx,a,{choose:chooseAbility}))return;
 if(await resolveAlchemist(tx,a,targets,{roll,applyDamage,damageParts,applyEffects,alterSelf:(tx,a,target,options)=>applyAlterSelf(tx,a,target,{...options,choose:chooseAbility,applyEffects})}))return;
 if(await resolveHunterMulti(tx,a,targets,{consume,stage}))return;
 if(await resolveAnimalCommand(tx,a))return;
 if(await resolvePrimalUtility(tx,a))return;
 if(await resolveSteelUtility(tx,a,{roll,applyDamage}))return;
 if(await resolveArmorerUtility(tx,a))return;
 if(await resolvePactCommand(tx,a))return;
 if(await resolveArtificerUtility(tx,a,targets,{choose:chooseAbility}))return;
 if(a.type==='enchant'){await applyEnchantment(tx,a,{concentration,choose:chooseAbility});return;}
 if(p.area){if(p.area.kind==='stoneWall')await prepareStoneWall(tx,a);const sculptVisible=new Set(canvas.scene.tokens.filter(t=>t.actor&&visible(tokenOf(a.actor),t)).map(t=>t.uuid));const area=await createArea(a,tx,tx.areaConfig);await prepareSculpt(tx,a,canvas.scene.tokens.filter(t=>t.actor&&!cannonActor(t.actor)&&!nonCreatureSpellObject(t.actor)&&areaContainsToken(area,t)),{choose:chooseAbility,visibleTargets:sculptVisible});if(tx.sculpted?.[a.item.uuid]?.length){area.sculpted=tx.sculpted[a.item.uuid];await area.effect.setFlag(ID,'recipe.area.sculpted',area.sculpted);}await resolveSpellTheft(tx,a,canvas.scene.tokens.filter(t=>t.actor&&areaContainsToken(area,t)));if(tx.spellImmunities?.length){area.spellImmune=tx.spellImmunities;await area.effect.update({[`flags.${ID}.recipe.area.spellImmune`]:tx.spellImmunities});}if(['fireWall','grease','entangle','adeptStorm'].includes(area.kind)||area.kind==='gust'&&area.edition==='2024')await resolveAreaHit(tx,area,canvas.scene.tokens.filter(t=>t.actor&&areaContainsToken(area,t)),'initial',1);tx.results.push({name:a.item.name,outcome:area.kind==='environment'?area.environment.name+' · место отмечено на сцене':'Область действует'});return;}
 if(p.coverZone){
  const source=tokenOf(a.actor),size=canvas.scene.grid.size,scale=convertRange(15)/canvas.scene.grid.distance*size;
  const area=tx.area??[{name:a.item.name,shapes:[{type:'rectangle',x:targets[0]?.x??source.x,y:targets[0]?.y??source.y,width:scale,height:scale,rotation:0}]}];
  const previous=recipes(a.actor).find(r=>r.coverZone);
  if(p.coverZone==='move'){
   if(!previous)throw new Error('Сначала создайте Защиту природы.');
   const old=previous.coverZone[0].shapes[0],next=area[0].shapes[0];
   if(Math.hypot(next.x-old.x,next.y-old.y)/size*canvas.scene.grid.distance>convertRange(60)+.05)throw new Error('Область можно переместить не дальше 60 футов.');
   await previous.effect.update({[`flags.${ID}.recipe.coverZone`]:area});
  }else await applyEffects(a,tx,[a.actor],{extra:{coverZone:area}});
  await syncAuras();tx.results.push({name:a.item.name,outcome:'effect'});return;
 }
 if(p.effect?.vow)for(const actor of actors())await deleteEffects(actor,recipes(actor).filter(r=>r.vow&&r.effect.getFlag(ID,'sourceActor')===a.actor.uuid).map(r=>r.effect.id));
 if(p.grant){
  const budget=economy(a.actor);
  for(let n=0;n<(p.grant.action??0);n++)budget.extraActions.push({source:a.item.uuid,magic:!(identifier(a.item)==='action-surge'&&edition(a.item)==='2024'),withBase:!budget.action});
  budget.dash=(budget.dash??0)+(p.grant.dash??0);budget.unarmed=(budget.unarmed??0)+(p.grant.unarmed??0);
  if(identifier(a.item)==='flurry-of-blows'&&edition(a.item)==='2014')budget.flurry=(budget.flurry??0)+(p.grant.unarmed??0);
  await a.actor.setFlag(ID,'budget',budget);
  for(const kind of ['dodge','disengage'])if(p.grant[kind])await a.actor.createEmbeddedDocuments('ActiveEffect',[{name:a.item.name,img:a.item.img,type:'base',start:ActiveEffect.implementation.getEffectStart(),duration:{value:null,units:'rounds',expiry:kind==='dodge'?'turnStart':'turnEnd'},system:{changes:[]},flags:{[ID]:{managed:true,commonAction:kind,sourceActor:a.actor.uuid,sourceTurn:`${game.combat?.round}:${game.combat?.turn}`,recipe:{expiry:kind==='dodge'?'sourceStart':'sourceEnd'}}}}]);
  if(p.grant.tempHP){const rolls=await roll(tx,'damage:grant',{actor:a.actor.uuid,kind:'formula',formula:p.grant.tempHP,type:'temphp',rollData:a.getRollData(),label:'Временные хиты'}),target=tokenOf(a.actor);if(target)tx.results.push({name:target.name,outcome:'effect',...await applyDamage(tx,'grant',a,target,damageParts(rolls))});}
 }
 if(p.trigger==='prime'){
  await a.actor.createEmbeddedDocuments('ActiveEffect',[{name:a.item.name,img:a.item.img,type:'base',duration:a.duration.getEffectData(),start:ActiveEffect.implementation.getEffectStart(),flags:{[ID]:{managed:true,primed:a.item.uuid,itemData:a.item.toObject(),scaling:a.item.getFlag('dnd5e','scaling'),concentration:concentration?.uuid,sourceActor:a.actor.uuid}},system:{changes:[]}}]);
  tx.results.push({name:a.actor.name,outcome:'Подготовлено к следующему попаданию'});return;
 }
 if(p.sequence){
  for(let i=0;i<p.sequence.length;i++){
   const step=a.item.system.activities.contents.find(s=>s.type===p.sequence[i]);if(!step)throw new Error('В данных отсутствует этап составной способности.');
   const affected=i&&p.burst?canvas.scene.tokens.filter(t=>t.actor&&targets.some(center=>distanceAt(center,t)<=convertRange(p.burst.radius))):targets;
   await stage(tx,step,affected,`stage${i}`,concentration);
  }
 }else if(a.type==='attack'&&targets.length>1&&metamagicData(a)?.options.some(o=>o.option==='twinned-spell'&&o.edition==='2014')){for(let n=0;n<targets.length;n++)await stage(tx,a,[targets[n]],'twinned'+n,concentration);
 }else if(p.projectiles){
  const projectile=a.type==='utility'?(a.item.system.activities.contents.find(s=>['attack','damage'].includes(s.type))??a):a;
  const count=projectileCount(a),allocation=tx.allocation??(targets.length===1?Array(count).fill(targets[0].uuid):null);
  if(!allocation||allocation.length!==count||allocation.some(id=>!tx.targets.includes(id)))throw new Error(`Нужно распределить ${count} снарядов.`);
  for(let i=0;i<count;i++){
   const target=targets.find(t=>t.uuid===allocation[i]);if(!target||deadActor(target.actor)||tx.spellImmunities?.includes(target?.actor?.uuid))continue;
   if(p.blocks?.includes('shield')){
    // Simultaneous darts give each target a single opportunity to shield the whole volley.
    if(allocation.indexOf(target.uuid)===i)await incoming(tx,`incomingHit:projectile${i}`,a,target,null,'incomingHit');
    if(target.actor.effects.some(e=>e.active&&(e.getFlag(ID,'key')?.startsWith('shield:')||e.getFlag(ID,'recipe')?.blockMagicMissile))){tx.results.push({name:target.name,outcome:'blocked'});continue;}
   }
   await stage(tx,projectile,[target],`projectile${i}`,concentration);
  }
 }else await stage(tx,a,targets,'main',concentration);
 await linkedFeatures(tx,a,targets);
}

export async function correct(messageId,key){return rpc(gm(),'correct',{messageId,key});}
const pendingAreaEvents=[];
async function resolveAreaHit(tx,area,targets,reason,count=1){
 targets=targets.filter(t=>!deadActor(t.actor)&&!cannonActor(t.actor));
 if(!targets.length)return;
 const source=fromUuidSync(area.effect.getFlag(ID,'sourceActor'),{strict:false});if(!source)return;
 if(area.kind==='fog')return;
 if(restrainingKind(area.kind)){await resolveRestraintArea(tx,area,targets,reason);return;}
 if(area.kind==='grease'){const activity=new CONFIG.Item.documentClass(clone(area.itemData),{parent:source}).system.activities.get(area.activity.split('.').at(-1));for(const target of targets){const meta=await metamagicSave(activity,target),options=saveOptions(activity,target,'dex');if(meta.disadvantage)options.disadvantage=true;const rs=meta.automatic?[]:await roll(tx,`save:grease:${area.effect.id}:${target.id}:${reason}:${tx.areaSequence=(tx.areaSequence??0)+1}`,{actor:target.actor.uuid,kind:'save',config:{ability:'dex',target:area.dc,rolls:[{options}]},label:'Масло · спасбросок Ловкости'});const failed=!meta.automatic&&(automaticFailure(target.actor,'dex')||rs[0].total<area.dc);if(failed&&!target.actor.system.traits.ci.value.has('prone'))await applyInfusionStatus(tx,target.actor,'prone');tx.results.push({name:target.name,token:target.uuid,outcome:failed?'fail':'save',save:rs[0]?.total,automaticSave:meta.automatic});}return;}
 if(area.kind==='gust'){
  for(const target of targets){
   const data=clone(area.itemData),id=area.activity.split('.').at(-1);
   data.effects=[];data.flags??={};data.flags[ID]={...data.flags[ID],mechanics:{areaEvent:true}};
   data.system.activities={[id]:{_id:id,type:'save',name:area.effect.name,activation:{type:'special',override:true},consumption:{spellSlot:false,targets:[]},duration:{override:true,units:'inst',concentration:false},range:{override:true,units:'any'},target:{override:true,affects:{type:'creature'},template:{}},effects:[],damage:{parts:[],onSave:'none'},save:{ability:['str'],dc:{calculation:'',formula:String(area.dc)}}}};
   const a=new CONFIG.Item.documentClass(data,{parent:source}).system.activities.get(id),start=tx.results.length,key=`area:${area.effect.id}:${reason}:${tx.areaSequence=(tx.areaSequence??0)+1}`;
   await stage(tx,a,[target],key,null);
   const result=tx.results.slice(start).find(r=>r.token===target.uuid&&r.outcome==='fail');
   if(result)result.pushed=await pushAway(windPushSource(area,target),target,15,{move:destination=>maneuverWalk(tx,target,destination,key+':wind','displace')});
  }
  return;
 }
 const data=clone(area.itemData),id=area.activity.split('.').at(-1),save=['guardians','flamingSphere','adeptStorm'].includes(area.kind)||reason==='initial';
 // A short-lived native activity carries the recorded DC and spell level.
 // It never consumes a slot or creates a second concentration/effect.
 const native=area.kind==='adeptStorm'?data.system.activities[id]:Object.values(data.system.activities).find(a=>['save','damage'].includes(a.type)),fallback={number:area.kind==='spikes'?2:area.kind==='guardians'?3:5,denomination:area.kind==='spikes'?4:8,types:[area.damageType],bonus:'',custom:{enabled:false},scaling:{mode:area.kind==='spikes'?'':'whole',number:1}};
 const parts=clone(native?.damage?.parts?.length?native.damage.parts:[fallback]).map(p=>({...p,types:!p.types?.length||p.types.length>1?[area.damageType]:p.types}));
 // Some published activities encode the same upcast die both as a numeric
 // increment and as an extra formula. Keep one copy, without editing the item.
 for(const p of parts){const s=p.scaling;if(!p.custom?.enabled&&s?.mode==='whole'&&s.number>0&&new RegExp(`^(?:${s.number===1?'1?':s.number})d${p.denomination}$`,'i').test(s.formula?.trim()??''))s.formula='';}
 data.flags??={};data.flags[ID]={...data.flags[ID],spellAreaEffect:area.effect.uuid,mechanics:{areaEvent:true}};data.effects=[];
 data.system.activities={[id]:{_id:id,type:save?'save':'damage',name:area.effect.name,activation:{type:'special',override:true},consumption:{spellSlot:false,targets:[]},duration:{override:true,units:'inst',concentration:false},range:{override:true,units:'any'},target:{override:true,affects:{type:'creature'},template:{}},effects:[],damage:{includeBase:false,parts,onSave:native?.damage?.onSave??'half'},...(save?{save:{ability:native?.save?.ability??[area.kind==='guardians'?'wis':'dex'],dc:{calculation:'',formula:String(area.dc)}}}:{})}};
 const activity=new CONFIG.Item.documentClass(data,{parent:source}).system.activities.get(id);
 const parentEvocation=tx.evocationApplied;tx.evocationApplied=!!area.effect.getFlag(ID,'recipe')?.area.evocationApplied;
 for(let n=0;n<count;n++){if(n&&!activeAreas().some(a=>a.effect.uuid===area.effect.uuid))break;await stage(tx,activity,targets,`area:${area.effect.id}:${reason}:${tx.areaSequence=(tx.areaSequence??0)+1}`,null);}
 if(tx.evocationApplied&&fromUuidSync(area.effect.uuid,{strict:false}))await area.effect.update({[`flags.${ID}.recipe.area.evocationApplied`]:true});tx.evocationApplied=parentEvocation;
}
import {withMovement,recordMovementEffect} from './movement-undo.mjs';
async function applyAreaEvents(tx,events){
 for(const event of events){
  const areaEffect=event.pathId&&fromUuidSync(event.area,{strict:false});
  const ledger=areaEffect&&fingerprint(areaEffect.getFlag(ID,'recipe').area.ledger??{});
  const accepted=await acceptAreaEvent(event);
  if(areaEffect&&(accepted||ledger!==fingerprint(areaEffect.getFlag(ID,'recipe').area.ledger??{}))){
   const target=fromUuidSync(event.target,{strict:false});
   (tx.pathLabels??=[]).push('Область · '+areaEffect.name+' · '+(target?.name??'цель')+(accepted?'':' · учёт прохождения'));
  }
  if(!accepted)continue;
  await resolveAreaHit(tx,accepted.area,[accepted.target],event.reason,accepted.count);
  await reconcileEffects();await syncAreas();
 }
}
async function drainAreaEvents(tx){
 for(let n=0;n<100;n++){const batch=takeAreaEvents(undefined);if(!batch.length)return;await applyAreaEvents(tx,batch);}
 if(pendingAreaEvents.some(e=>!e.pathId))throw new Error('Слишком много последовательных событий областей.');
}
async function runAreaEvents(events){
 if(!events.length)return;
 const first=activeAreas().find(a=>events.some(e=>e.area===a.effect.uuid));if(!first)return;
 const scope=areaScope();
 let tx=await createCard({id:foundry.utils.randomID(),name:first.effect.name,img:first.effect.img,actor:first.effect.parent.uuid,status:'running',rolls:{},results:[],choices:{},requests:[],...manualRollOptions(),before:capture(scope),scope,turn:turn(),periodic:first.effect.uuid});executing++;
 tx.areaEvents=clone(events);tx.paid=tx.before;
 try{await applyAreaEvents(tx,events);await drainAreaEvents(tx);await finishWandCharges(tx,{roll});await syncAreas();await resolveDemonRelease(tx,{roll});await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);
  if(tx.pathLabels?.length)recordMovementEffect(events.find(e=>e.pathId)?.pathId,tx,[...new Set(tx.pathLabels)].join(', '),!!tx.results.length);
  if(!tx.results.length){await tx.message.delete();await game.messages.get(tx.vault)?.delete();}
 }catch(e){if(e.nativeFlowConflict){await interrupt(tx,e);}else{await restore(tx.before);await syncAreas();tx.status='error';tx.error=e.message;await persist(tx);}throw e;}
 finally{executing--;}
}
function takeAreaEvents(pathId){const batch=pendingAreaEvents.filter(e=>e.pathId===pathId);for(const e of batch)pendingAreaEvents.splice(pendingAreaEvents.indexOf(e),1);return batch;}
export const flushAreas=pathId=>enqueue(async()=>{await runAreaEvents(takeAreaEvents(pathId));await syncAreas();});
export async function areaTurnEvents(combat,previous,phase){if(phase==='start')await expireUnsupportedWebs();await runAreaEvents(turnAreaEvents(combat,previous,phase));}
const areaMoving=new Set();
const forcedPoint=p=>p.teleport||CONFIG.Token.movement.actions[p.action]?.teleport||['displace','fall','catForce','nativeFlowForced'].includes(p.action);
/** Follow the committed native waypoints, including constrained/partially
 * stopped moves, instead of carrying the rider through the requested remainder. */
async function moveMountedToken(token,path,options,transaction){
 if(!riderFor(token)){const moved=await token.move(path,options);await token.object?.movementAnimationPromise;return moved;}
 const id=options.id??foundry.utils.randomID(),travelled=[],hook=Hooks.on('moveToken',(changed,move)=>{if(changed.uuid===token.uuid&&move.id===id)for(const p of move.passed?.waypoints??[])travelled.push({x:p.x,y:p.y,elevation:p.elevation,action:p.action,teleport:p.teleport});});
 try{const moved=await token.move(path,{...options,id});await token.object?.movementAnimationPromise;if(travelled.length)await followMountedRider(token,{move:moveThroughAreas,tx:transaction,options,path:travelled});return moved;}
 finally{Hooks.off('moveToken',hook);}
}
export async function moveThroughAreas(token,path,options={},transaction){
 options={...options,nativeFlowMountResolved:true};
 const carried=riderFor(token),forced=carried&&path.some(p=>!(p.teleport??CONFIG.Token.movement.actions[p.action]?.teleport)&&['fall','catForce','nativeFlowForced'].includes(p.action));
 const fall=async()=>{if(forced&&transaction&&riderFor(token))await resolveMountedFall(transaction,{...carried,rider:carried.token,mount:token,reason:'forced'},mountedApi());};
 // 2024 resolves the save before an effect moves the mount. A failed rider
 // lands at departure and does not traverse the mount's forced path.
 if(forced&&carried.state.edition==='2024')await fall();
 const settle=async()=>{if(carried?.state.edition!=='2024')await fall();await detachMovedRider(token,options);};
 if(!options.nativeFlowJumpValidated&&managedJumpRules(token.actor)&&!rogueJumpAllowed(token,{passed:{waypoints:path}}))throw Error('Прыжок превышает доступную дистанцию или высоту.');
 options={...options,nativeFlowJumpValidated:true};
 beginSurfacePath(token);try{
 const flush=()=>transaction?drainAreaEvents(transaction):flushAreas(options.nativeFlowPathId);
 if(!activeAreas().length||path.every(forcedPoint)){const result=await moveMountedToken(token,path,options,transaction);await settle();await flush();return result;}
 const startTurn=turn();
 // Resolve ordinary movement in small native steps, so falling unconscious,
 // reduced Speed, concentration and reactions can stop the remaining route.
 for(const destination of path){
  const origin={x:token.x,y:token.y,elevation:token.elevation},length=Math.hypot(destination.x-origin.x,destination.y-origin.y),steps=forcedPoint(destination)?1:Math.max(1,Math.ceil(length/canvas.scene.grid.size));
  for(let n=1;n<=steps;n++){
   if(turn()!==startTurn||incapacitated(token.actor))return false;
   const waypoint={...destination,x:origin.x+(destination.x-origin.x)*n/steps,y:origin.y+(destination.y-origin.y)*n/steps,elevation:origin.elevation+((destination.elevation??origin.elevation)-origin.elevation)*n/steps};
   const before={x:token.x,y:token.y,elevation:token.elevation,_movementHistory:clone(token._source._movementHistory??[])};
   const moved=await moveMountedToken(token,waypoint,{...options,nativeFlowAreasResolved:true},transaction);
   // Both native animations have completed before resolving movement damage.
   try{await flush();}catch(error){if(!error.nativeFlowConflict){await token.update(before,{isUndo:true,nativeFlowRestore:true,animate:false});await syncAreas();}throw error;}
   if(!moved)return false;
  }
 }
 await settle();return true;
 }finally{
  endSurfacePath(token);
 }
}
const mountedApi=()=>({choose:chooseAbility,roll,optionalBonus,automaticFailure,saveOptions:(actor,rider)=>saveOptions(fallActivity(actor),rider,'dex'),move:moveThroughAreas});
async function nativeMountedEvent(movement){
 const events=mountedStatusEvents();if(!movement&&!events.length)return;
 const actor=events[0]?.actor??game.combat?.combatant?.actor??canvas.scene.tokens.find(t=>riderFor(t))?.actor;if(!actor)return;
 const scope=[...new Set(canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid))];await settleStatusScope(scope);const before=capture(scope),tx={id:foundry.utils.randomID(),actor:actor.uuid,name:'Верховая езда',img:actor.img,status:'running',common:'mounted-event',scope,before,turn:turn(),rolls:{},results:[],requests:[],choices:{},...manualRollOptions(),actionCosts:{},invocations:{},usedRolls:{},rollLabels:{}};
 executing++;
 try{Object.assign(tx,await createCard(tx));if(movement)await movement(tx);await settleMountedStatus(tx,mountedApi());await drainAreaEvents(tx);await reconcileEffects();await syncAreas();tx.turn=turn();await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);return {messageId:tx.message.id,status:tx.status,results:tx.results,rolls:tx.rolls};}
 catch(error){if(error.nativeFlowConflict){await interrupt(tx,error);}else{await restore(before);await reconcileMounts();await syncAreas();tx.status='error';tx.error=error.message;await persist(tx);}throw error;}finally{executing--;}
}
export function registerAreaEvents(){
 Hooks.on('updateToken',(token,_change,options)=>{
  if(!game.ready||!isGM()||!canvas.ready||token.parent!==canvas.scene||!token.actor||!options.nativeFlowArrival||options.nativeFlowRestore)return;
  pendingAreaEvents.push(...appearanceAreaEvents(token,options.nativeFlowArrival));
  if(!isExecuting())flushAreas().catch(e=>{console.error(e);ui.notifications.error(e.message);});
 });
 handle('area-move',async(data,user)=>{
  const token=fromUuidSync(data.token,{strict:false});
  if(!token?.actor?.testUserPermission(user,'OWNER')||token.parent!==canvas.scene||turn()!==data.turn||['x','y','elevation'].some(k=>token[k]!==data.origin[k])||!Array.isArray(data.path)||data.path.length>500||data.path.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.elevation)))throw new Error('Положение или ход изменились. Повторите перемещение.');
  const options={nativeFlowOpportunityResolved:true,animate:data.animate!==false};
  if(mountFor(token.actor)||riderFor(token)&&data.path.some(p=>!(p.teleport??CONFIG.Token.movement.actions[p.action]?.teleport)&&['fall','catForce','nativeFlowForced'].includes(p.action)))return enqueue(()=>nativeMountedEvent(tx=>moveThroughAreas(token,data.path,options,tx)));
  return withMovement(token,data.path,pathId=>moveThroughAreas(token,data.path,{...options,nativeFlowPathId:pathId}));
 },{authority:'owner'});
 Hooks.on('preMoveToken',(token,move,options)=>{
  if(!game.ready||options.isUndo||options.nativeFlowRestore||options.nativeFlowAreasResolved||options.nativeFlowMountResolved||!token.actor||!activeAreas().length&&!riderFor(token)&&!mountFor(token.actor))return;
  const path=[...(move.passed?.waypoints??[]),...(move.pending?.waypoints??[])];if(!path.length||path.every(forcedPoint)&&!riderFor(token)&&!mountFor(token.actor))return;
  // Ordinary rider walking is rejected by the movement guard; only its own
  // teleport/displacement is routed here. During a spell the existing action
  // owns the snapshot and settles this independent departure after resolution.
  if(mountFor(token.actor)&&!path.every(forcedPoint))return;
  if(isExecuting()&&mountFor(token.actor)&&path.every(forcedPoint))return;
  if(areaMoving.has(token.uuid))return false;
  if(isExecuting()){ui.notifications.warn('Дождитесь завершения действия.');return false;}
  areaMoving.add(token.uuid);const data={token:token.uuid,path:safe(path),origin:{x:token.x,y:token.y,elevation:token.elevation},turn:turn(),animate:options.animate};
  setTimeout(()=>rpc(gm(),'area-move',data).catch(e=>ui.notifications.warn(e.message)).finally(()=>areaMoving.delete(token.uuid)),0);return false;
 });
 Hooks.on('moveToken',(token,move,options)=>{
  if(!game.ready||!isGM()||options.isUndo||options.nativeFlowRestore||!token.actor||!canvas.ready)return;
  pendingAreaEvents.push(...movementAreaEvents(token,move).map(e=>({...e,pathId:options.nativeFlowPathId})));
  // Hooks cannot await. An action drains its own forced movement before its
  // after-snapshot; ordinary movement uses the same serialized GM queue.
  if(!isExecuting()&&!options.nativeFlowAreasResolved&&!options.nativeFlowPathId)flushAreas().catch(e=>{console.error(e);ui.notifications.error(e.message);});
 });
}
const demonTurnCheckpoints=new Map();
/** A demon's end-turn save is resolved before the next creature's turn reset.
 * Retain only that engine-owned budget/classTurn reset in BOTH journal snapshots:
 * undo reverses control, not the new turn's refreshed action/reaction. Every HP,
 * effect, item, position and other flag remains under the strict fingerprint.
 * Called synchronously inside the same turn queue before start-turn events. */
export async function checkpointDemonTurn(combat){
 const active=combat.combatant?.actor,clock=turn();
 for(const [id,tx]of demonTurnCheckpoints){
  demonTurnCheckpoints.delete(id);if(!active||tx.turn!==clock||!clock.startsWith(combat.id+':'))continue;
  for(const snapshot of [tx.before,tx.after])carryTurnReset(snapshot,active);
  await persist(tx);
 }
}
async function resolvePeriodic(tx,source,target,actor,effect,p){
    let saved=false,damage;
    const apply=async()=>{if(!p.formula)return;const rolls=await roll(tx,'damage:periodic',{actor:source.actor.uuid,activity:source.uuid,itemData:source.item.toObject(),metamagicDamage:true,kind:'formula',formula:p.formula,type:p.type,label:effect.name});damage=await applyDamage(tx,'periodic',source,target,damageParts(rolls));};
    if(p.damageBeforeSave)await apply();
    if(p.save){const meta=await metamagicSave(source,target),options=saveOptions(source,target,p.save);if(meta.disadvantage)options.disadvantage=true;Object.assign(options,await demonSaveOptions(tx,p,{choose:chooseAbility}));if(meta.automatic||p.sleepTransition&&sleepImmunity(actor,'2024'))saved=true;else{const rolls=await roll(tx,'save:periodic',{actor:actor.uuid,kind:'save',config:{ability:p.save,target:p.dc,bindingContext:bindingSaveContext(source,activityProfile(source)),rolls:[{options}]},label:`Спасбросок · ${actor.name}`});saved=(p.sleepTransition?(await optionalBonus(tx,'periodic',actor,rolls[0],'save')).total:rolls[0].total)>=p.dc;}}
    if(!saved&&!p.damageBeforeSave)await apply();await releaseDemonAfterSave(p,saved);
    if(saved&&p.endOnSave!==false){const concentration=p.endSpell&&effect.getFlag(ID,'concentration')&&fromUuidSync(effect.getFlag(ID,'concentration'),{strict:false});if(concentration)await concentration.delete();if(actor.effects.has(effect.id))await effect.delete();}
    if(p.sleepTransition)await finishSleepSave(effect,saved,tx);await finishWandCharges(tx,{roll});
    tx.results=[{name:actor.name,outcome:p.save?saved?'save':'fail':'effect',...damage}];
}
export async function periodicTurn(combat,previous,phase){
 await wildMagicTurn(combat,previous,phase);
 if(phase==='end')await perfectedArmorerTurn(combat,previous);
 for(const [actor,when,event] of [[combat.combatants.get(previous?.id)?.actor,'end',previous?.key],[combat.combatant?.actor,'start',`${combat.round}:${combat.turn}`]]){
  if(!actor||!event||phase&&phase!==when)continue;
  for(const effect of [...actor.effects]){
   const p=effect.getFlag(ID,'recipe')?.periodic,eventKey=`${combat.id}:${event}:${when}`;
   if(!effect.active||!p||p.when!==when||effect.getFlag(ID,'periodicEvent')===eventKey||p.nextTurn&&effect.getFlag(ID,'sourceTurn')===event)continue;
   let source=fromUuidSync(effect.getFlag(ID,'source'))?.system.activities.contents[0];const target=tokenOf(actor);if(!source||!target)continue;source=withMetamagicData(source,effect.getFlag(ID,'metamagic'));
   await effect.setFlag(ID,'periodicEvent',eventKey);
   const scope=participants(source,[target]);let tx=await createCard({id:foundry.utils.randomID(),name:effect.name,img:effect.img,actor:actor.uuid,status:'running',rolls:{},results:[],choices:{},requests:[],...manualRollOptions(),before:capture(scope),scope,turn:turn(),periodic:effect.uuid});executing++;
   try{
    tx.periodicTarget=target.uuid;tx.paid=tx.before;
    await resolvePeriodic(tx,source,target,actor,effect,p);
    await resolveDemonRelease(tx,{roll});await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);if(p.demonControl&&when==='end')demonTurnCheckpoints.set(tx.message.id,tx);
   }catch(e){if(e.nativeFlowConflict)await interrupt(tx,e);else{await restore(tx.before);tx.status='error';tx.error=e.message;await persist(tx);}}finally{executing--;}
  }
 }
}
async function replayCheck(tx){
 const {key,spec}=tx.nativeCheck;
 tx.usedRolls[key]=true;
 const adjusted=await adjustD20(tx,key,spec,clone(tx.rolls[key]));
 tx.nativeCheck.delta=adjusted[0].total-tx.rolls[key][0].total;
 tx.results=[{name:fromUuidSync(tx.actor).name,outcome:'Бросок изменён'}];
}
async function syncCheckBonus(tx,undo=false){
 const updates=[],marker=tx.common==='d20-adjustment'?'nativeFlowD20Message':'nativeFlowManeuverMessage';
 for(const message of game.messages){
  if(!message.rolls?.some(r=>r.options[marker]===tx.message.id))continue;
  const rolls=message.rolls.map(original=>{
   if(undo&&marker==='nativeFlowD20Message'&&original.options.nativeFlowD20Original)return Roll.fromData(original.options.nativeFlowD20Original);
   const r=Roll.fromData(original.toJSON()),index=r.terms.findIndex(t=>t.options?.[marker]===tx.message.id);if(index<1)return r;
   if(undo){r.terms.splice(index-1,2);delete r.options[marker];}else if(marker==='nativeFlowManeuverMessage')r.terms[index].number=tx.rolls['attackBonus:check'][0].total;
   else if(tx.nativeCheck)r.terms[index].number=tx.nativeCheck.delta;
   return r.constructor.fromTerms(r.terms,r.options);
  });
  const combatant=message.getFlag('core','initiativeRoll')&&game.combat?.combatants.find(c=>c.actor?.uuid===tx.actor);
  if(combatant&&combatant.initiative!==message.rolls[0].total)throw new Error('Инициатива уже изменена вручную. Переброс остановлен.');
  updates.push({message,rolls,combatant});
 }
 for(const {message,rolls,combatant} of updates){await message.update({rolls:rolls.map(r=>r.toJSON())});if(combatant)await combatant.update({initiative:rolls[0].total},{turnEvents:false});}
}
async function doCorrect({messageId,key},user,response=null,approvedLate=false){
 if(!response&&!user.isGM)throw new Error('Изменять результат может только мастер.');
 const message=game.messages.get(messageId),data=clone(await transaction(message));
 if(!data||!['complete','interrupted'].includes(data.status))throw new Error('Действие не завершено.');
 const offer=response?authorizeResponse(message,data,user,response,approvedLate):null;
 if(data.status==='interrupted'&&key!=='undo')throw new Error('Прерванное действие можно только отменить.');
  if(!offer&&['d20-adjustment','binding-aid'].includes(data.common)&&key!=='undo')throw new Error('Этот модификатор можно отменить; сам бросок повторяется в листе персонажа.');
 if(data.common==='mounted-event'&&key!=='undo')throw new Error('Событие верховой езды можно отменить целиком.');
 if(data.common==='web-fire'&&key!=='undo')throw Error('Отметку огня можно отменить целиком.');
 if(!offer&&data.common==='native-fall'&&!['undo','damage:fall'].includes(key))throw new Error('После падения можно перебросить урон самого падения или отменить событие целиком.');
 const latest=game.messages.filter(m=>['complete','interrupted'].includes(m.getFlag(ID,'core')?.status)).at(-1);
 if(latest?.id!==message.id)throw new Error('Сначала отмените более поздние действия.');
 await settleStatusScope(data.scope);
 const expected=data.after??data.checkpoint,current=capture(data.scope);
 // Older journal rows predate the optional native initiative snapshot. Keep
 // their former guard/restore contract; new rows guard these fields exactly.
 for(const entry of current)if(!Object.hasOwn(expected?.find(e=>e.uuid===entry.uuid)??{},'combatants'))delete entry.combatants;
 if(approvedLate)alignFreshTurn(data,current);
 if(turn()!==data.turn||fingerprint(current)!==fingerprint(expected))throw new Error('Состояние участников или ход уже изменились. Автоматический откат остановлен.');
 validateRogueWorld(data);
 // Only the GM replays the original journal. A client can select one fresh
 // opaque offer, never a correction key or an arbitrary actor/activity.
 const tx={...clone(data),message};
 if(offer){
  if(!tx.paid)throw Error('Нет снимка перед расчётом действия.');
  beginResponse(tx,offer,response.slot);tx.manual=false;tx.manualDamage=false;
   if(approvedLate){
    tx.lateApproved=true;
    const fresh=game.combat.combatant.actor.uuid;
    if(fresh!==offer.actor&&data.actionCosts?.[fresh]?.reaction)tx.renewedReaction=fresh;
   }
  tx.actionCosts={};tx.requests=[];tx.usedRolls={};tx.rollOverrides={};
 }else tx.reactionOffers=[];
 const reactionHP=new Map();
 executing++;
 try{
  await restoreRogueWorld(tx);await restore(key==='undo'?tx.before:tx.paid,offer?{reactionHP}:{});await reconcileMounts();await syncAreas();
  if(key==='undo'){await restoreNativeDeath(tx);await syncCheckBonus(tx,true);tx.status='undone';await persist(tx);return {status:'undone'};}
  if(!offer){
   if(tx.periodic)throw new Error('Для продолжительного эффекта пока доступна отмена события целиком.');
   if(!Object.hasOwn(tx.rolls,key))throw new Error('Бросок не найден.');
   delete tx.rolls[key];for(const k of Object.keys(tx.rolls))if(k.startsWith(key+':reroll:'))delete tx.rolls[k];invalidateMetamagicRoll(tx,key);if(key==='summon:demon-table'){delete tx.rolls['summon:count'];delete tx.summons;delete tx.demonGroup;}
   if(key.startsWith('wild-table:'))delete tx.choices['wild-result:'+key.slice('wild-table:'.length).replace(/:[01]$/,'')];
   if(tx.portents)delete tx.portents[key];for(const k of Object.keys(tx.choices??{}))if(k.startsWith('portent:'+key+':'))delete tx.choices[k];
   for(const k of Object.keys(tx.choices??{}))if(k.startsWith(`d20:${key}:`)||k.startsWith(`payment:d20:${key}:`))delete tx.choices[k];
   for(const k of Object.keys(tx.invocations??{}))if(k.startsWith(`d20:${key}:`))delete tx.invocations[k];
   for(const k of Object.keys(tx.rolls??{}))if(k.startsWith(`attackBonus:d20:${key}:`))delete tx.rolls[k];
   // Attack corrections can change critical dice, eligible riders and reactions.
   if(key.startsWith('attack:')){const part=key.slice(7);for(const k of Object.keys(tx.rolls))if(k.startsWith(`damage:${part}`))delete tx.rolls[k];}
  }
  tx.status='running';await persist(tx);
  if(tx.common==='native-fall')await resolveNativeFallDamage(tx);
  else if(tx.nativeCheck)await replayCheck(tx);
  else if(tx.areaEvents){
   tx.results=[];tx.areaSequence=0;tx.pathLabels=[];await applyAreaEvents(tx,tx.areaEvents);
   await finishWandCharges(tx,{roll});
  }else if(tx.periodicTarget){
   const effect=fromUuidSync(tx.periodic),target=fromUuidSync(tx.periodicTarget),actor=target.actor,p=effect.getFlag(ID,'recipe').periodic;
   const source=withMetamagicData(fromUuidSync(effect.getFlag(ID,'source')).system.activities.contents[0],effect.getFlag(ID,'metamagic'));
   await resolvePeriodic(tx,source,target,actor,effect,p);
  }else if(['hide','search'].includes(tx.common))await repeatRogueCommon(tx);
  else {await resolve(tx);await finishDelayedCasting(sourceActivity(tx));}
  await settleMountedStatus(tx,mountedApi());await drainAreaEvents(tx);
  for(const k of Object.keys(tx.rolls))if(!tx.usedRolls[k])delete tx.rolls[k];
  if(offer){finishResponse(tx);tx.manual=data.manual;tx.manualDamage=data.manualDamage??data.manual;if(approvedLate)tx.reactionOffers=[]}
  await commitReactionHP(reactionHP);
  await syncCheckBonus(tx);await reconcileEffects();await syncAuras();await syncAreas();
  tx.turn=turn();await resolveDemonRelease(tx,{roll});await settleStatusScope(tx.scope);
  tx.after=capture(tx.scope);tx.status='complete';await persist(tx);
  return offer?{status:'complete'}:{messageId,status:tx.status,results:tx.results,rolls:tx.rolls};
 }catch(e){discardReactionHP(reactionHP);if(e.nativeFlowConflict){await interrupt(tx,e,data);}else{await restoreRogueWorld(data,true);await restore(data.after??data.checkpoint);await syncAreas();await persist({...data,message});}throw e;}finally{executing--;}
}
async function resolveNativeFallDamage(tx){
 tx.results=clone(tx.fall.movementResults??[]);tx.usedRolls=Object.fromEntries((tx.fall.movementRolls??[]).map(k=>[k,true]));tx.rollOverrides={};
 const a=sourceActivity(tx),target=fromUuidSync(tx.fall.token,{strict:false});if(!target?.actor)throw Error('Упавший токен больше недоступен.');
 if(!tx.fall.formula){tx.results.push({name:target.name,outcome:'Падение короче расстояния, наносящего урон'});return;}
 const rs=await roll(tx,'damage:fall',{actor:a.actor.uuid,kind:'formula',formula:tx.fall.formula,type:tx.fall.type,label:'Урон падения'});
 const outcome=await applyDamage(tx,'fall',a,target,damageParts(rs),{fall:tx.fall});tx.results.push({name:target.name,token:target.uuid,outcome:'Падение',...outcome,...(tx.fall.reduction?{slowFall:tx.fall.reduction}:{})});
}
async function nativeFall({token:uuid,origin,turn:clock},user){
 const token=fromUuidSync(uuid,{strict:false}),actor=token?.actor;if(!actor?.testUserPermission(user,'OWNER')||token.parent!==canvas.scene||!actor.statuses.has('falling')||clock!==turn()||['x','y','elevation'].some(k=>token[k]!==origin?.[k]))throw Error('Положение или состояние падения изменилось.');
 const surface=nativeFallSurface(token);if(!surface)throw Error('Штатная поверхность приземления не найдена.');
 const a=fallActivity(actor),scope=participants(a,[token]),before=capture(scope),distance=token.elevation-surface.elevation;
 const tx={id:foundry.utils.randomID(),actor:actor.uuid,activity:a.uuid,itemData:a.item.toObject(),name:'Падение · '+actor.name,img:actor.img,status:'running',common:'native-fall',scope,before,turn:turn(),fall:{token:uuid,distance,reduction:0},rolls:{},results:[],requests:[],choices:{},...manualRollOptions(),actionCosts:{},invocations:{},usedRolls:{},rollLabels:{}};
 executing++;
 try{
  Object.assign(tx,await createCard(tx));const feature=slowFallFeature(actor),formula=dnd5e.rules.getFallDamageFormula(distance,canvas.grid.units);
  if(formula&&feature&&canSpend(actor,'reaction')){const selected=await chooseD20(tx,'fall-begins',actor,'Начало падения',[{id:feature.uuid,name:feature.name,img:feature.img,detail:'Реакция · уменьшить урон на '+slowFallReduction(actor)}]);if(selected===feature.uuid){const used=await invoke(tx,feature,'fall:slow','fall','reaction');if(used)tx.fall.reduction=slowFallReduction(actor);}}
  const rolls=await performNativeFall(token,tx,{move:moveThroughAreas});
  if(token._source.elevation!==surface.elevation)throw Error('Штатное падение не достигло поверхности.');
  tx.fall.movementRolls=Object.keys(tx.rolls);tx.fall.movementResults=clone(tx.results);
  if(rolls.length){tx.rolls['damage:fall']=rolls;tx.fall.formula=rolls.map(r=>r.formula).join(' + ');tx.fall.type=rolls[0].options.type;}
  else if(formula)throw Error('Штатный бросок урона падения отменён.');
  await settleStatusScope(scope);tx.paid=capture(scope);await resolveNativeFallDamage(tx);await drainAreaEvents(tx);await reconcileEffects();await syncAreas();await resolveDemonRelease(tx,{roll});await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);return {messageId:tx.message.id,status:tx.status,results:tx.results,rolls:tx.rolls};
 }catch(error){if(error.nativeFlowConflict){await interrupt(tx,error);}else{await restore(before);await syncAreas();tx.status='error';tx.error=error.message;await persist(tx);}throw error;}finally{executing--;}
}
async function completeBardInitiative({messageId,nativeCard,combat:combatId,combatants,attempt},user){
 const message=game.messages.get(messageId),tx=clone(await transaction(message)),actor=fromUuidSync(tx?.actor??'',{strict:false}),combat=game.combats.get(combatId),card=game.messages.get(nativeCard);
 if(!actor?.testUserPermission(user,'OWNER')||tx?.common!=='bard-superior'||tx.status!=='complete'||tx.initiativeCompleted)throw Error('Нет ожидающего восстановления вдохновения.');
 const nativeRoll=card?.rolls.find(r=>r.options.nativeFlowBardRecovery===messageId);
 if(!nativeRoll||!card.getFlag('core','initiativeRoll')||!combat||!combatants?.length||tx.initiativeClock?.id!==combat.id||tx.initiativeClock.round!==combat.round||(tx.initiativeClock.active??null)!==(combat.combatant?.id??null))throw Error('Инициатива или ход изменились вне этой попытки.');
 // The same native roll can legitimately spend a multiclass maneuver or an
 // optional D20 modifier after recovery. Follow only receipts on THIS roll.
 const journals=[tx];
 for(const id of [...new Set([nativeRoll.options.nativeFlowManeuverMessage,nativeRoll.options.nativeFlowD20Message].filter(id=>id&&id!==messageId))]){
  const linked=game.messages.get(id),next=clone(await transaction(linked)),previous=journals.at(-1);
  if(!next||next.actor!==actor.uuid||next.status!=='complete'||fingerprint(next.before?.find(e=>e.uuid===actor.uuid))!==fingerprint(previous.after?.find(e=>e.uuid===actor.uuid)))throw Error('Журнал модификатора не продолжает эту попытку инициативы.');
  next.message=linked;journals.push(next);
 }
 const final=journals.at(-1),now=capture(final.scope),expected=clone(final.after),changes=[],proof=card.getFlag(ID,'bardInitiativeAttempt');
 if(!attempt||proof?.id!==attempt||proof.combat!==combatId||!combatants.every(id=>proof.ids.includes(id)))throw Error('Нет родного подтверждения этой пакетной инициативы.');
 // Native Combat.rollInitiative updates the whole batch after evaluating all
 // D20s. A helper can be in this journal's scope and in that same exact batch.
 // Accept only initiatives proved by native cards carrying this call's nonce.
 for(const native of game.messages){const receipt=native.getFlag(ID,'bardInitiativeAttempt');if(receipt?.id!==attempt||receipt.combat!==combatId||!native.getFlag('core','initiativeRoll'))continue;
  const r=native.rolls[0];if(!Number.isFinite(r?.total))throw Error('Некорректный родной бросок инициативы.');
  for(const id of receipt.ids){const c=combat.combatants.get(id);if(!c?.actor||native.speaker.actor!==c.actorId||native.speaker.token&&native.speaker.token!==c.tokenId||native.speaker.scene&&native.speaker.scene!==combat.scene?.id)continue;
   const entry=expected.find(e=>e.uuid===c.actor.uuid),current=now.find(e=>e.uuid===c.actor.uuid);if(!entry)continue;
   const saved=entry.combatants?.find(c=>c.id===id&&c.combat===combatId),actual=current?.combatants?.find(c=>c.id===id&&c.combat===combatId);
   if(!saved||!actual||actual.initiative!==r.total)throw Error('Результат не соответствует родному броску инициативы.');
   saved.initiative=actual.initiative;changes.push({actor:c.actor.uuid,id,combat:combatId,initiative:actual.initiative,own:native.id===nativeCard&&combatants.includes(id)});
  }
 }
 if(!combatants.every(id=>changes.some(c=>c.own&&c.id===id)))throw Error('Не найдены участники исходного броска инициативы.');
 if(fingerprint(expected)!==fingerprint(now))throw Error('Персонаж изменился во время броска инициативы.');
 // Copy only the proven initiative to both snapshots. Undo returns each
 // feature's resources in reverse order, while preserving the native roll.
 const totals=Array(journals.length);totals[totals.length-1]=nativeRoll.total;
 for(let i=journals.length-1;i>0;i--){const journal=journals[i],raw=journal.common==='d20-adjustment'?Object.entries(journal.rolls).find(([key])=>key.endsWith(':native'))?.[1]?.[0]?.total:totals[i]-Number(journal.rolls?.['attackBonus:check']?.[0]?.total);if(!Number.isFinite(raw))throw Error('Не найден исходный результат модификатора инициативы.');totals[i-1]=raw;}
 for(const [index,journal]of journals.entries()){for(const field of ['before','after','paid'])for(const change of changes){const saved=journal[field]?.find(e=>e.uuid===change.actor)?.combatants?.find(c=>c.id===change.id&&c.combat===change.combat);if(saved)saved.initiative=change.own?totals[index]:change.initiative;}journal.turn=turn();journal.initiativeCompleted={card:nativeCard,combat:combatId,combatants};}
 tx.message=message;for(const journal of journals)await persist(journal);return true;
}
async function initiativeBardRecovery(actor){
 const recovery=superiorRecovery(actor);if(!recovery)return;const {pool,feature,amount}=recovery;
 const scope=[actor.uuid],before=capture(scope),tx={id:foundry.utils.randomID(),actor:actor.uuid,name:feature.name,img:feature.img,status:'running',common:'bard-superior',scope,before,paid:clone(before),turn:turn(),initiativeClock:game.combat?{id:game.combat.id,round:game.combat.round,active:game.combat.combatant?.id??null}:null,rolls:{},results:[],requests:[],choices:{},manual:false,actionCosts:{},invocations:{},usedRolls:{},rollLabels:{}};
 executing++;
 try{Object.assign(tx,await createCard(tx));await pool.update({'system.uses.spent':Math.max(0,Number(pool.system.uses.spent)-amount)});tx.results.push({name:actor.name,outcome:`Инициатива · восстановлено вдохновение: ${amount}`});await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);return {total:0,name:feature.name,message:tx.message.id,bardRecovery:tx.message.id};}
 catch(error){await restore(before);if(tx.message){tx.status='error';tx.error=error.message;await persist(tx);}throw error;}
 finally{executing--;}
}
async function initiativeMonkRecovery(actor){
 const pool=perfectSelfPool(actor);if(!pool)return;
 const scope=[actor.uuid],before=capture(scope),tx={id:foundry.utils.randomID(),actor:actor.uuid,name:'Высшее совершенство',img:pool.img,status:'running',common:'monk-perfect-self',scope,before,paid:clone(before),turn:turn(),rolls:{},results:[],requests:[],choices:{},manual:false,actionCosts:{},invocations:{},usedRolls:{},rollLabels:{}};
 executing++;
 try{Object.assign(tx,await createCard(tx));await pool.update({'system.uses.spent':Math.max(0,Number(pool.system.uses.spent)-4)});tx.results.push({name:actor.name,outcome:'Инициатива · восстановлено 4 очка ци'});await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);}
 catch(error){await restore(before);if(tx.message){tx.status='error';tx.error=error.message;await persist(tx);}throw error;}
 finally{executing--;}
}
async function initiativeRageRecovery(actor,user){
 const feature=actor.items.find(i=>identifier(i)==='persistent-rage'&&edition(i)==='2024'),rage=actor.items.find(i=>identifier(i)==='rage'&&edition(i)==='2024');
 if(!feature||!rage||!(rage.system.uses.spent>0))return;
 const activity=feature.system.activities.find(a=>a.activation.type==='encounter');
 if(!activity?.canUse||!await payableUsage(activity))return;
 const selected=await rpc(owner(actor),'choose',{actor:actor.uuid,title:'Непрерывная ярость · инициатива',choices:[{id:feature.uuid,name:'Восстановить все использования Ярости',img:feature.img,detail:'Один раз до следующего долгого отдыха'}]});
 if(selected!==feature.uuid)return;
 return run({activity:activity.uuid,targets:[tokenOf(actor)?.uuid].filter(Boolean),manual:false},user);
}
async function nativeD20Adjustment({actor,kind,config={},roll:raw},user){
 const roller=fromUuidSync(actor);if(!roller?.testUserPermission(user,'OWNER'))throw new Error('Нет доступа к броску персонажа.');
 if(!['attack','save','check','concentration'].includes(kind)||!Number.isFinite(raw?.total)||typeof raw.formula!=='string'||!raw.data||!raw.dice?.some(d=>d.faces===20))throw new Error('Некорректный бросок к20.');
 const spec={actor,kind,config:{skill:config.skill,tool:config.tool,ability:config.ability,target:config.target,saveType:config.saveType,initiative:!!config.initiative,nativeFlowHelpTarget:config.nativeFlowHelpTarget}},sources=d20Sources(spec),help=helpRollEffects(spec,[raw]);if(!sources.length&&!help.length&&!optionalD20Effects(roller,kind).length)return null;
 const scope=[...new Set([actor,...sources.map(a=>a.uuid),...help.map(e=>e.parent.uuid)])],before=capture(scope),key=`${kind}:native`;
 const tx={id:foundry.utils.randomID(),actor,name:'Способности к броску',img:roller.img,status:'running',common:'d20-adjustment',scope,before,paid:clone(before),turn:turn(),rolls:{[key]:[{...clone(raw),html:''}]},results:[],requests:[],choices:{},manual:false,actionCosts:{},invocations:{},usedRolls:{},rollLabels:{[key]:kind==='attack'?'Атака':kind==='check'?'Проверка':'Спасбросок'}};
 executing++;
 try{
  if(!raw.private&&!config.initiative&&!['death','concentration'].includes(config.saveType)&&kind!=='concentration')tx.nativeCheck={key,spec};
  const adjusted=await adjustD20(tx,key,spec,tx.rolls[key]);
  if((tx.helpConsumed?.length||tx.reactionOffers?.length)&&!tx.message)Object.assign(tx,await createCard(tx));
  if(!tx.message)return null;
  const delta=adjusted[0].total-raw.total;tx.results=[{name:roller.name,outcome:tx.d20Adjustments[key].length?'Бросок изменён':tx.helpConsumed?.length?'Помощь использована':tx.reactionOffers?.length?'Бросок выполнен':'Применение отменено'}];
  if(config.saveType==='death')tx.nativeDeath={original:clone(raw),final:clone(adjusted[0]),target:config.target??10,completed:false};
  await resolveDemonRelease(tx,{roll});await settleStatusScope(scope);tx.after=capture(scope);tx.status=tx.nativeDeath?'awaiting_native':'complete';await persist(tx);
  const replacement=tx.d20Replacements?.[key];return {delta:replacement?adjusted[0].total-Number(replacement.total):delta,replacement,messageId:tx.message.id};
 }catch(error){
  if(error.nativeFlowConflict){if(tx.message)await interrupt(tx,error);}
  else {await restore(before);if(tx.message){tx.status='error';tx.error=error.message;await persist(tx);}}
  throw error;
 }finally{executing--;}
}
async function nativeD20Complete({actor,messageId,completed,card},user){
 const roller=fromUuidSync(actor),message=game.messages.get(messageId),tx=clone(await transaction(message));
 if(!roller?.testUserPermission(user,'OWNER')||tx?.actor!==actor||tx.common!=='d20-adjustment'||!tx.nativeDeath||tx.status!=='awaiting_native')throw Error('Нет ожидающего журнала спасброска от смерти.');
 tx.message=message;const now=capture(tx.scope),result=completed?deathResult(snapshotActorData(tx.after,actor).system.attributes.death,tx.nativeDeath.final,tx.nativeDeath.target):{updates:{},outcome:null};
 const expected=completed?expectedDeathSnapshot(tx.after,now,actor,result):tx.after;
 if(turn()!==tx.turn||!expected||fingerprint(expected)!==fingerprint(now)){tx.status='interrupted';tx.error='Участники изменились во время завершения спасброска от смерти. Автоматический откат остановлен.';await persist(tx);throw Error(tx.error);}
 const nativeCard=card&&game.messages.get(card);if(nativeCard&&!nativeCard.rolls.some(r=>r.options.nativeFlowD20Message===messageId))throw Error('Карточка относится к другому броску.');
 tx.nativeDeath.completed=!!completed;tx.nativeDeath.card=nativeCard?.id;tx.nativeDeath.outcome=result.outcome;tx.after=now;tx.status='complete';await persist(tx);return {status:tx.status};
}
async function preventInfusionProne(tx,actor){
 const a=infusionProneActivity(actor);if(!a||actor.statuses.has('prone')||actor.system.traits.ci.value.has('prone')||incapacitated(actor)||!canSpend(actor,'reaction')||actionSpent(tx,actor,'reaction')||!await payableUsage(a))return false;
 const key='infusion-prone:'+actor.id,selected=await chooseD20(tx,key,actor,'Избежать падения',[{id:a.item.uuid,name:a.item.name,img:a.item.img,detail:'Реакция · 1 заряд'}]);if(selected!==a.item.uuid)return false;
 if(!tx.message)Object.assign(tx,await createCard(tx));
 if(!await invoke(tx,a.item,key,'infusionStrength','reaction'))return false;
 tx.results.push({name:actor.name,outcome:'Избежал падения · Доспех магической силы'});return true;
}
async function nativeInfusionProne({actor:uuid},user){
 const actor=fromUuidSync(uuid);if(!actor?.testUserPermission(user,'OWNER'))throw Error('Нет доступа к персонажу.');
 const scope=[uuid],before=capture(scope),tx={id:foundry.utils.randomID(),actor:uuid,name:'Избежать падения',img:actor.img,status:'running',common:'infusion-prone',scope,before,paid:clone(before),turn:turn(),rolls:{},results:[],requests:[],choices:{},manual:false,actionCosts:{},invocations:{},usedRolls:{},rollLabels:{}};
 executing++;
 try{const prevented=await preventInfusionProne(tx,actor);if(tx.message){await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);}return prevented;}
 catch(error){if(error.nativeFlowConflict){if(tx.message)await interrupt(tx,error);}else{await restore(before);if(tx.message){tx.status='error';tx.error=error.message;await persist(tx);}}throw error;}
 finally{executing--;}
}
const nativeDemonBefore=new Map();
export function registerEngine(){
 registerReactionChat({transaction,apply:(data,user,late=false)=>enqueue(()=>doCorrect({messageId:data.messageId},user,data,late))});
 Hooks.on('preDeleteActiveEffect',(effect,options={})=>{if(!isGM()||isExecuting()||isRestoring()||options.nativeFlowRestore||!effect.statuses.has('concentrating')||effect.parent?.documentName!=='Actor')return;const actor=effect.parent;if(actor.effects.some(e=>{const c=e.getFlag(ID,'recipe')?.summon?.control;return c?.kind==='greater-demon'&&c.released&&c.concentration===effect.uuid;}))nativeDemonBefore.set(effect.uuid,capture([actor.uuid])[0]);});
 let releaseQueued=false;Hooks.on('nativeFlowDemonRelease',()=>{if(!isGM()||releaseQueued)return;releaseQueued=true;enqueue(nativeDemonReleases).catch(console.error).finally(()=>{releaseQueued=false;});});
 bindInfusionPrevention(preventInfusionProne);registerInfusionStatus();
 handle('infusion-prone-native',(data,user)=>enqueue(()=>nativeInfusionProne(data,user)),{authority:'owner'});
 registerWarlockPassives();registerLevistus();registerSleepImmunity();
 handle('reincarnation-traits',chooseReincarnationTraits);
 registerMountedNative({enqueue,isExecuting,run:()=>nativeMountedEvent()});registerFamiliar();registerSpellObjects();registerArtillerist();handle('cannon-cone',cannonConePicker);handle('familiar-view',familiarView);
 handle('native-summon-source',nativeSummonSource);handle('native-summon-group',nativeSummonGroupSources);
 handle('native-summon-placement',nativeSummonPlacement);
 handle('polymorph-select',selectPolymorphForm);
 handle('polymorph-native-damage',({actor:uuid,change},user)=>enqueue(async()=>{
  const actor=fromUuidSync(uuid);if(!actor?.testUserPermission(user,'OWNER')||!change?.marker||!Number.isFinite(change.amount)||change.amount<=0||!Number.isFinite(change.overflow)||change.overflow<0||change.overflow>change.amount||!Number.isFinite(change.before?.value)||change.before.value<0||!Number.isFinite(change.before?.temp)||change.before.temp<0)throw new Error('Некорректный урон по превращённому существу.');
  if(formState(actor)&&formState(actor).marker!==change.marker)return null;
  executing++;
  try{const reverted=await finishPolymorphDamage(actor,{nativeFlowFormDamage:change}),mortalityContext=reverted?.mortality;if(incapacitated(actor)){if(actor.concentration?.effects.size)await actor.endConcentration();return {mortalityContext};}return {mortalityContext,dc:actor.concentration?.effects.size?actor.getConcentrationDC(change.amount):null};}finally{executing--;}
 }),{authority:'owner'});
 registerNativeFalls({isExecuting});
 registerMonkMovement({queueFall:fn=>enqueue(()=>fn(nativeFall)).catch(e=>{console.error(e);ui.notifications.error(e.message);})});
 handle('native-fall',(data,user)=>enqueue(()=>nativeFall(data,user)),{authority:'owner'});
 handle('binding-native-prepare',(data,user)=>enqueue(()=>nativeBindingPrepare(data,user)),{authority:'owner'});
 handle('binding-native-finish',(data,user)=>enqueue(()=>nativeBindingFinish(data,user)),{authority:'owner'});
 handle('web-fire',(data,user)=>enqueue(()=>manualWebFire(data,user)),{authority:'owner'});
 handle('bard-initiative-complete',(data,user)=>enqueue(()=>completeBardInitiative(data,user)),{authority:'owner'});
 handle('d20-native-adjust',(data,user)=>enqueue(()=>nativeD20Adjustment(data,user)),{authority:'owner'});
 handle('d20-native-complete',(data,user)=>enqueue(()=>nativeD20Complete(data,user)),{authority:'owner'});
 handle('check-maneuver',({actor,skill,ability,initiative},user)=>enqueue(async()=>{
  const source=fromUuidSync(actor);if(!source?.testUserPermission(user,'OWNER'))return null;
  await repairActorResources(source);
  if(initiative)await initiativeMonkRecovery(source);const bardRecovery=initiative?await initiativeBardRecovery(source):null;
  if(incapacitated(source))return bardRecovery;
  if(initiative)await initiativeRageRecovery(source,user);
  const choices=[];
  for(const item of source.items){const p=profile(item),a=primaryActivity(item);if(p.trigger!=='check'||!(initiative?p.initiative:p.checkSkills?.[skill]===ability))continue;if(a&&await payableUsage(a)||freeManeuver(item,{}))choices.push(item);}
  if(!choices.length)return bardRecovery;
  const id=await rpc(owner(source),'choose',{actor:source.uuid,title:initiative?'Кость к инициативе':'Кость к проверке',choices:choices.map(i=>({id:i.uuid,name:i.name,img:i.img}))});
  const item=choices.find(i=>i.uuid===id);if(!item)return bardRecovery;
  const result=await run({activity:primaryActivity(item).uuid,targets:[],manual:false},user),r=result.rolls['attackBonus:check']?.[0];
  return r?{total:r.total,name:item.name,message:result.messageId,bardRecovery:bardRecovery?.bardRecovery}:bardRecovery;
 }),{authority:'owner'});
 handle('prepare',async({activity,configure,usage:selected})=>{const a=fromUuidSync(activity);if(!a?.actor?.isOwner)throw new Error('Нет доступа.');const usage=selected??await payableUsage(a);if(!usage)throw new Error('Недостаточно ресурсов для способности.');const p=await prepareUsage(a,configure,{...usage,nativeFlowBypass:true});return p?{usage:safe(p.usage)}:null;});
 handle('stored-object-targets',async({activity})=>{const a=fromUuidSync(activity);if(!a?.actor?.isOwner||!storedUseObject(a))throw new Error('Нет доступа к предмету.');validateStoredUse(a);const areaConfig=areaRule(a)?await areaOptions(a):undefined;if(areaConfig===false)return null;const selection=await pickTargets(a,areaConfig);return selection?{targets:selection.tokens.map(t=>(t.document??t).uuid),area:selection.regionData,areaConfig,allocation:selection.allocation}:null;});
 handle('use',(data,user)=>enqueue(()=>run(data,user)),{authority:'owner'});
 handle('correct',(data,user)=>enqueue(()=>doCorrect(data,user)),{authority:'owner'});
 bindInteraction({correct,markWebFire,enqueue,d20Sources,adjustD20,prepareD20:prepareBindingD20,adjustDamage:adjustSpellDamage});
 Hooks.on('dnd5e.preApplyDamage',prepareArmorerTempHP);
 Hooks.on('preUpdateActor',(actor,changes,options)=>{trackPolymorphTemporaryHP(actor,changes,options);trackArmorerTempHP(actor,changes,options);if(isExecuting()||options.nativeFlowRestore||polymorphDamagePending(actor)){options.dnd5e??={};options.dnd5e.concentrationCheck=false;}});
}


function fireFangsActivity(a){
 if(identifier(a.item)!=='unarmed-strike')return a;
 return a.item.clone({['system.activities.'+a.id+'.range']:{...(a.range.toObject?.()??a.range),override:true,units:'ft',value:String((Number(a.item.system.range?.reach)||5)+10)}},{keepId:true}).system.activities.get(a.id);
}
async function availableFireFangs(a,cost){
 const budget=economy(a.actor);
 if(a.type!=='attack'||!['weapon','feat'].includes(a.item.type)||cost!=='action'||!onTurn(a.actor)||budget.attacks>0||budget.usedAttackAction||budget.unarmed>0||recipes(a.actor).some(r=>r.unarmedFire))return null;
 const item=a.actor.items.find(i=>identifier(i)==='fangs-of-the-fire-snake'),activity=item?.system.activities.find(x=>x.type==='damage');
 if(!activity)return null;
 try{validateElementalUsage(activity);return await payableUsage(activity)?item:null;}catch{return null;}
}
async function elementalControl(tx,a,target,key,kind,outcome){
 const air=kind==='air',options=air?[{id:'push',name:'Оттолкнуть на расстояние до 20 футов'},{id:'prone',name:'Сбить с ног'},{id:'both',name:'Оттолкнуть и сбить с ног'}]:[{id:'pull',name:'Притянуть на расстояние до 25 футов'},{id:'prone',name:'Сбить с ног'}];
 const selected=await chooseAbility(tx,'control:'+key+':'+target.id,a.actor,'Эффект дисциплины',options);if(!selected)return;
 if(['prone','both'].includes(selected))await applyInfusionStatus(tx,target.actor,'prone');
 if(['push','both','pull'].includes(selected)){
  const maximum=air?20:25,feet=await chooseAbility(tx,'controlDistance:'+key+':'+target.id,a.actor,'Расстояние',Array.from({length:maximum/5},(_,n)=>({id:String((n+1)*5),name:((n+1)*5)+' футов'})));if(!feet)return;
  const move=destination=>maneuverWalk(tx,target,destination,key+':control','displace');outcome[air?'pushed':'pulled']=await (air?pushAway:pullToward)(tokenOf(a.actor),target,Number(feet),{move});
 }
}

import {stoneGeometry,stoneEncloses,stoneIntersecting,recordStonePanelDamage} from './stone-wall.mjs';
async function prepareStoneWall(tx,a){
 const geometry=stoneGeometry(a,tx.area,tx.areaConfig),targets=canvas.scene.tokens.filter(t=>t.actor&&!t.getFlag(ID,'stonePanel'));
 if(tx.areaConfig.form==='bridge'){for(const token of targets)if(stoneIntersecting(token,geometry))throw new Error('Мост не может появиться в занятом существом пространстве. Выберите другую высоту.');return;}
 for(const token of targets){
  const directions=stoneIntersecting(token,geometry);
  if(directions){
   const valid=directions.filter(p=>!token.object.checkCollision({x:p.x+token.object.w/2,y:p.y+token.object.h/2},{type:'move',mode:'any'}));if(!valid.length)throw new Error('Стена не может появиться в занятом пространстве: '+token.name+' некуда вытолкнуть.');
   const chosen=valid.length===1?String(valid[0].side):await chooseAbility(tx,'stoneSide:'+token.id,a.actor,'На какую сторону вытолкнуть '+token.name,valid.map(p=>({id:String(p.side),name:p.side<0?'Первая сторона':'Вторая сторона'}))),destination=valid.find(p=>String(p.side)===chosen)??valid[0];
   await maneuverWalk(tx,token,destination,'stoneDisplace:'+token.id,'displace');tx.results.push({name:token.name,outcome:'Вытолкнут на сторону стены'});
  }
  if(!stoneEncloses(token,geometry)||!canSpend(token.actor,'reaction')||incapacitated(token.actor))continue;
  const dc=a.save?.dc.value??a.actor.system.attributes.spell.dc,rs=await roll(tx,'save:stoneEscape:'+token.id,{actor:token.actor.uuid,kind:'save',config:{ability:'dex',target:dc,rolls:[{options:saveOptions(a,token,'dex')}]},label:'Каменная стена · избежать окружения'}),result=await optionalBonus(tx,'stoneEscape:'+token.id,token.actor,rs[0],'save');
  if(automaticFailure(token.actor,'dex')||result.total<dc){tx.results.push({name:token.name,outcome:'Спасбросок провален · окружён стеной',save:result.total});continue;}
  const maximum=speed(token.actor),accept=maximum>0&&await chooseAbility(tx,'stoneEscape:'+token.id,token.actor,'Уйти до появления стены',[{id:'move',name:'Переместиться реакцией · до '+maximum+' '+canvas.scene.grid.units}]);if(!accept)continue;
  const expected=guardSnapshot(tx),expectedTurn=turn();tx.destinations??={};const destination=tx.destinations['stone:'+token.id]??await rpc(owner(token.actor),'maneuver-destination',{token:token.uuid,maximum});if(!destination)continue;
  if(turn()!==expectedTurn||fingerprint(capture(tx.scope))!==expected){const error=new Error('Участник или ход изменился во время выбора перемещения.');error.nativeFlowConflict=true;throw error;}
  const center={x:destination.x+token.object.w/2,y:destination.y+token.object.h/2};if(!['x','y','elevation'].every(k=>Number.isFinite(destination[k]))||destination.elevation!==token.elevation||canvas.grid.measurePath([token.object.center,center]).distance>maximum+.01||token.object.checkCollision(center,{type:'move',mode:'any'})||stoneEncloses({...token._source,...destination,actor:token.actor},geometry)||stoneIntersecting({...token._source,...destination,actor:token.actor},geometry))throw new Error('Нужно выбрать доступную точку вне будущей стены в пределах скорости.');
  tx.destinations['stone:'+token.id]=destination;await spendResponse(tx,token.actor,'reaction');await maneuverWalk(tx,token,destination,'stoneEscape:'+token.id,'walk',{reaction:true});tx.results.push({name:token.name,outcome:'Избежал окружения реакцией',save:result.total});
 }
}

import {prepareRogueCast,legacyAmbush,revealHidden} from './rogue.mjs';

import {validateRogueCasting,grantStolenSpell} from './rogue.mjs';
async function resolveSpellTheft(tx,a,targets){
 if(!castsSpell(a))return;tx.spellImmunities=[];
 for(const target of [...targets]){
  if(target.actor.uuid===a.actor.uuid)continue;
  const choices=(await available(target.actor,'incomingSpell',a,target,null,tx)).filter(i=>profile(i).spellThief);if(!choices.length)continue;
  const key='spell-thief:'+target.id,selected=await chooseAbility(tx,key,target.actor,'Вор заклинаний',choices.map(i=>({id:i.uuid,name:i.name,img:i.img}))),feature=choices.find(i=>i.uuid===selected);if(!feature)continue;
  const ability=[a.spellcastingAbility,a.actor.spellcastingAbility,a.save?.dc?.calculation,a.attack?.ability].find(id=>Object.hasOwn(CONFIG.DND5E.abilities,id??''));
  if(!ability)throw Error('У заклинателя '+a.actor.name+' не указана заклинательная характеристика. Выберите её в листе персонажа.');
  const used=await invoke(tx,feature,key,'incomingSpell');if(!used)continue;
  const dc=8+target.actor.system.attributes.prof+target.actor.system.abilities.int.mod,rolls=await roll(tx,'save:'+key,{actor:a.actor.uuid,kind:'save',config:{ability,target:dc},label:'Вор заклинаний · '+a.actor.name});
  if(rolls[0].total>=dc){tx.results.push({name:target.name,outcome:'Не удалось похитить заклинание'});continue;}
  tx.spellImmunities.push(target.actor.uuid);const spell=await grantStolenSpell(tx,a,target.actor,feature);tx.results.push({name:target.name,outcome:spell?'Заклинание похищено на 8 часов':'Воздействие заклинания отменено'});
 }
}

import {activeMageHand,castMageHand,syncMageHands,validateMageHandPosition,fastObjectActivities,versatileEligible,applyVersatile,restoreRogueWorld,validateRogueWorld} from './rogue.mjs';
async function rogueUtility(tx,a,targets){
 const p=activityProfile(a);
 if(p.mageHand){
  let invisible=false;if(a.actor.items.some(i=>profile(i).legerdemain)){const visibility=await chooseAbility(tx,'hand:visibility',a.actor,'Магическая рука',[{id:'invisible',name:'Невидимая рука'},{id:'visible',name:'Видимая рука'}]);if(!visibility)throw Error('Призыв руки отменён.');invisible=visibility==='invisible';}
  const hand=await castMageHand(a,tx,{invisible});tx.results.push({name:hand.token.name,outcome:'Магическая рука · 1 минута'});return true;
 }
 if(p.versatile2014){await applyVersatile(a,tx,targets[0]);return true;}
 if(p.mageHandDismiss){const hand=activeMageHand(a.actor);if(!hand)throw Error('Магическая рука уже исчезла.');await hand.effect.delete();tx.results.push({name:a.actor.name,outcome:'Магическая рука исчезла'});return true;}
 if(!p.fastHands&&!p.mageHandControl)return false;
 const hand=p.mageHandControl&&activeMageHand(a.actor);if(p.mageHandControl&&!hand)throw Error('Сначала призовите магическую руку.');
 const choices=[...(p.fastHands||p.legerdemain?[{id:'sleight',name:'Ловкость рук',detail:'Проверка Ловкости (Ловкость рук)'},{id:'tools',name:'Воровские инструменты',detail:'Проверка Ловкости с родным владением инструментами'}]:[]),{id:'door',name:'Открыть / закрыть незапертую дверь'},...(p.fastHands&&fastObjectActivities(a.actor).length?[{id:'object',name:'Использовать обычный предмет',detail:'Магические предметы сюда не входят'}]:[]),...(hand?[{id:'move',name:'Переместить руку',detail:'До 30 футов'},...(p.legerdemain?[{id:'concealed',name:'Незаметное действие рукой',detail:'Ловкость рук против Восприятия наблюдателя'}]:[])]:[])];
 const mode=await chooseAbility(tx,'rogue:action',a.actor,a.item.name,choices);if(!mode)throw Error('Действие отменено.');
 if(mode==='move'){
  tx.destinations??={};const to=tx.destinations.hand??await rpc(owner(a.actor),'maneuver-destination',{token:hand.token.uuid,maximum:convertRange(30)});if(!to)throw Error('Перемещение руки отменено.');
  const from=hand.token._source,size=canvas.scene.grid.size,center={x:to.x+hand.token.object.w/2,y:to.y+hand.token.object.h/2,elevation:to.elevation};
  if(!['x','y','elevation'].every(k=>Number.isFinite(to[k]))||!canvas.dimensions.sceneRect.contains(center.x,center.y)||canvas.grid.measurePath([{...hand.token.object.center,elevation:from.elevation},center]).distance>convertRange(30)+.01||hand.token.object.checkCollision(center,{type:'move',mode:'any'}))throw Error('Рука не может переместиться в выбранную точку.');
  tx.destinations.hand=to;await hand.token.move({...to,action:'nativeFlowForced'},{animate:true,nativeFlowHandControl:true});await hand.token.object.movementAnimationPromise;await syncMageHands();tx.results.push({name:a.actor.name,outcome:activeMageHand(a.actor)?'Магическая рука перемещена':'Рука исчезла за пределами 30 футов от владельца'});return true;
 }
 if(mode==='sleight'||mode==='tools'||mode==='concealed'){
  const config=mode==='tools'?{tool:'thief',ability:'dex'}:{skill:'slt',ability:'dex'},rs=await roll(tx,'check:rogue',{actor:a.actor.uuid,kind:'check',config,label:mode==='tools'?'Воровские инструменты':'Ловкость рук'});
  if(mode==='concealed'){
   const candidates=canvas.scene.tokens.filter(t=>t.actor&&t.actor.uuid!==a.actor.uuid&&t.id!==hand.token.id),selected=await chooseAbility(tx,'hand:observer',a.actor,'Наблюдатель',candidates.map(t=>({id:t.uuid,name:t.name,img:t.texture.src}))),observer=candidates.find(t=>t.uuid===selected);if(!observer)throw Error('Наблюдатель не выбран.');
   const opposed=await roll(tx,'check:hand-observer',{actor:observer.actor.uuid,kind:'check',config:{skill:'prc',ability:'wis'},label:'Восприятие · '+observer.name});tx.results.push({name:observer.name,outcome:rs[0].total>opposed[0].total?'Действие руки не замечено':'Действие руки замечено'});
  }else tx.results.push({name:a.actor.name,outcome:'Проверка выполнена',check:rs[0].total});
  return true;
 }
 if(mode==='door'){
  const source=hand?.token??tokenOf(a.actor),doors=canvas.scene.walls.filter(w=>w.door&&w.ds!==CONST.WALL_DOOR_STATES.LOCKED&&distanceAt(source,{x:(w.c[0]+w.c[2])/2,y:(w.c[1]+w.c[3])/2,width:0,height:0,elevation:source.elevation})<=convertRange(5)+.01);
  const selected=await chooseAbility(tx,'rogue:door',a.actor,'Дверь рядом',doors.map((d,i)=>({id:d.uuid,name:'Дверь '+(i+1),detail:d.ds===CONST.WALL_DOOR_STATES.OPEN?'Закрыть':'Открыть'}))),door=doors.find(d=>d.uuid===selected);if(!door)throw Error('Нет выбранной незапертой двери в пределах досягаемости.');
  tx.rogueDoors??=[];tx.rogueDoors.push({uuid:door.uuid,before:door.ds,after:door.ds===CONST.WALL_DOOR_STATES.OPEN?CONST.WALL_DOOR_STATES.CLOSED:CONST.WALL_DOOR_STATES.OPEN});await door.update({ds:tx.rogueDoors.at(-1).after});tx.results.push({name:a.actor.name,outcome:'Дверь '+(door.ds===CONST.WALL_DOOR_STATES.OPEN?'открыта':'закрыта')});return true;
 }
 const objects=fastObjectActivities(a.actor),selected=await chooseAbility(tx,'rogue:object',a.actor,'Обычный предмет',objects.map(a=>({id:a.uuid,name:a.item.name+' · '+a.name,img:a.item.img}))),object=objects.find(o=>o.uuid===selected);if(!object)throw Error('Предмет не выбран.');
 if(storedUseObject(object)){
  if(!tx.storedObjectSelection||tx.storedObjectSelection.activity!==object.uuid){
   const before=guardSnapshot(tx),atTurn=turn(),selection=await rpc(owner(a.actor),'stored-object-targets',{activity:object.uuid});
   if(before!==fingerprint(capture(tx.scope))||atTurn!==turn()){const error=new Error('Участники или ход изменились во время выбора цели.');error.nativeFlowConflict=true;throw error;}
   if(!selection)throw new Error('Использование предмета отменено.');tx.storedObjectSelection={...selection,activity:object.uuid};
  }
  const selection=tx.storedObjectSelection;let affected=descriptors(selection.targets);validateAreaOptions(object,selection.areaConfig);
  affected=validatedTargets(object,affected,selection.area);
  if(!selection.area){if(object.target.template.type||areaRule(object)&&areaRule(object).kind!=='guardians')throw new Error('Сначала разместите область предмета.');validateRange(object,affected);}
  const used=await consume(object),outer=Object.fromEntries(['activity','itemData','targets','concentration','usage','area','areaConfig','allocation','cost'].map(k=>[k,tx[k]]));
  Object.assign(tx,{activity:used.activity.uuid,itemData:used.activity.item.toObject(),targets:affected.map(t=>t.uuid),concentration:used.concentration?.uuid,usage:storedUsageSnapshot(object),area:selection.area,areaConfig:selection.areaConfig,allocation:selection.allocation,cost:tx.cost});
  try{await resolveCore(tx);}finally{Object.assign(tx,outer);}return true;
 }
 let affected=[];if(object.target.affects.type==='self')affected=[tokenOf(a.actor)];else if(object.target.affects.type){const options=canvas.scene.tokens.filter(t=>t.actor&&(rangeDistance(object)==null||distanceAt(tokenOf(a.actor),t)<=rangeDistance(object)+.01)),uuid=await chooseAbility(tx,'rogue:object-target',a.actor,'Цель предмета',options.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));affected=options.filter(t=>t.uuid===uuid);if(!affected.length)throw Error('Цель предмета не выбрана.');}
 validateRange(object,affected);const used=await consume(object);await stage(tx,used.activity,affected,'fast-hands-object',used.concentration);return true;
}

// Resolution reads only these usage fields; native payment has already happened.
function storedUsageSnapshot(a){return {scaling:0,consume:{resources:false,spellSlot:false},cause:{activity:a.item.getFlag('dnd5e','cachedFor')}};}

import {repeatRogueCommon} from './rogue.mjs';

import {validateWarlockUsage,recordWarlockCast} from './warlock-data.mjs';

export async function nativeWildReincarnation(uuid){
 const actor=fromUuidSync(uuid,{strict:false});if(!actor||!wildReincarnationEffect(actor)||!actor.statuses.has('dead'))return null;
 await reconcileEffects();const effect=wildReincarnationEffect(actor);if(!effect)return null;
 const scope=[...new Set([uuid,...areaScope()])],before=capture(scope);
 const tx=await createCard({id:foundry.utils.randomID(),actor:uuid,name:'Реинкарнация · дикая магия',img:actor.img,status:'running',common:'reincarnation',periodic:effect.uuid,scope,before,paid:clone(before),turn:turn(),rolls:{},requests:[],choices:{},results:[],...manualRollOptions()});executing++;
 try{
  await resolveWildReincarnation(tx,actor);await reconcileEffects();await syncAuras();await syncAreas();tx.turn=turn();await resolveDemonRelease(tx,{roll});await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);return {messageId:tx.message.id,status:tx.status};
 }catch(error){
  if(error.nativeFlowConflict)await interrupt(tx,error);else{await restore(before);tx.status='error';tx.error=error.message;await persist(tx);}throw error;
 }finally{executing--;}
}

async function nativeDemonReleases(){
 const all=[...new Map([...game.actors,...game.scenes.contents.flatMap(s=>s.tokens.map(t=>t.actor))].filter(Boolean).map(a=>[a.uuid,a])).values()],pending=all.filter(a=>a.effects.some(e=>e.getFlag(ID,'recipe')?.summon?.control?.awaitingRelease));if(!pending.length)return;
 const scope=pending.map(a=>a.uuid),before=capture(scope).map(row=>{const actor=fromUuidSync(row.uuid),link=actor.effects.map(e=>e.getFlag(ID,'recipe')?.summon?.control).find(c=>c?.awaitingRelease)?.concentration;const saved=nativeDemonBefore.get(link);nativeDemonBefore.delete(link);return saved??row;}),tx=await createCard({id:foundry.utils.randomID(),actor:pending[0].uuid,name:'Неконтролируемый демон · исчезновение',img:pending[0].img,status:'running',common:'demon-release',periodic:'demon-release',scope,before,turn:turn(),rolls:{},results:[],choices:{},requests:[],...manualRollOptions()});executing++;
 try{await resolveDemonRelease(tx,{roll});await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);}catch(error){await restore(tx.before);tx.error=error.message;tx.status='error';await persist(tx);}finally{executing--;}
}

async function perfectedArmorerTurn(combat,previous){
 const ended=combat.combatants.get(previous?.id);if(!ended?.actor)return;const target=ended.token??tokenOf(ended.actor);if(!target?.actor)return;
 const expected=turn();
 for(const a of perfectedArmorerCandidates(target)){
  if(!await payableUsage(a))continue;
  const selected=await rpc(owner(a.actor),'choose',{actor:a.actor.uuid,title:a.item.name+' · конец хода '+target.name,choices:[{id:a.uuid,name:a.item.name,img:a.item.img,detail:'Реакция · спасбросок Силы и притягивание до 25 футов'}]});
  if(expected!==turn())return;
  if(selected!==a.uuid||!perfectedArmorerCandidates(target).some(v=>v.uuid===a.uuid))continue;
  await run({activity:a.uuid,targets:[target.uuid],cost:'reaction',armorerEnd:true,...manualRollOptions()},game.user);
 }
}
async function perfectedArmorerPull(tx,key,a,target,outcome){
 if(!['tiny','sm','med','lg','huge'].includes(target.actor.system.traits.size))return;
 const selected=await chooseAbility(tx,'armorer-pull:'+key,a.actor,'Притянуть существо',[5,10,15,20,25].map(n=>({id:String(n),name:n+' футов'})));
 if(selected)outcome.pulled=await pullToward(tokenOf(a.actor),target,Number(selected),{move:destination=>maneuverWalk(tx,target,armorerVacantPull(target,destination),key+':armorer-pull','displace')});
 if(distanceAt(tokenOf(a.actor),target)>convertRange(5)+.01)return;
 const weapons=counterWeapons(a.actor,target,{weapon:true,melee:true}).filter(w=>{try{validateArmorerActivity(w);return true;}catch{return false;}});
 const id=await chooseAbility(tx,'armorer-followup:'+key,a.actor,'Совершенная броня · атака',weapons.map(w=>({id:w.uuid,name:w.item.name,img:w.item.img})));
 const weapon=weapons.find(w=>w.uuid===id);if(!weapon)return;
 const used=await consume(weapon,{consume:{spellSlot:false,action:false}});await stage(tx,used.activity,[target],key+':armorer-followup',used.concentration);
}

async function prepareBindingD20(tx,key,spec){
 if(!bindingEligible(spec))return spec;
 const actor=fromUuidSync(spec.actor),activity=bindingActivity(actor);tx.bindingApplied??={};
 if(tx.bindingApplied[key])return bindingAdvantage(spec);
 if(!activity||incapacitated(actor)||!canSpend(actor,'reaction')||actionSpent(tx,actor,'reaction'))return spec;
 const choiceKey='binding:'+key,selected=await chooseD20(tx,choiceKey,actor,'Помощь в освобождении',[{id:activity.item.uuid,name:activity.item.name,img:activity.item.img,detail:'Реакция · 1 заряд · преимущество на этот бросок'}]);
 if(selected!==activity.item.uuid)return spec;
 if(bindingActivity(actor)?.uuid!==activity.uuid||!canSpend(actor,'reaction')||incapacitated(actor))throw Error('Реакция жезла больше недоступна.');
 await consume(activity);await spendResponse(tx,actor,'reaction');tx.bindingApplied[key]=true;
 tx.results.push({name:actor.name,outcome:'Помощь в освобождении · преимущество'});return bindingAdvantage(spec);
}
const bindingReservations=new Map();
async function nativeBindingPrepare({actor,kind,config={}},user){
 const roller=fromUuidSync(actor);if(!roller?.testUserPermission(user,'OWNER'))throw Error('Нет доступа к броску персонажа.');
 if(!['save','check'].includes(kind)||config.saveType==='death')return null;
 const spec={actor,kind,config:{bindingContext:config.bindingContext,saveType:config.saveType}},activity=bindingActivity(roller);
 if(!activity||incapacitated(roller)||!canSpend(roller,'reaction')||[...bindingReservations.values()].some(p=>p.actor===actor))return null;
 const scope=[actor],before=capture(scope),tx={scope,actor,choices:{}},choices=[];
 if(kind==='save')for(const context of ['paralyzed','restrained'])if(!config.bindingContext||config.bindingContext===context)choices.push({id:context,name:context==='paralyzed'?'Спасбросок против паралича':'Спасбросок против опутывания',img:activity.item.img,detail:'Жезл сковывания · реакция · 1 заряд · преимущество'});
 if(kind==='check'&&(config.bindingContext==='grappleEscape'||roller.statuses.has('grappled')))choices.push({id:'grappleEscape',name:'Проверка освобождения из захвата',img:activity.item.img,detail:'Жезл сковывания · реакция · 1 заряд · преимущество'});
 if(!choices.length)return null;
 const selected=await chooseD20(tx,'binding-native',roller,'Помощь в освобождении',choices);if(!selected)return null;spec.config.bindingContext=selected;if(!bindingEligible(spec))return null;
 const reservation=foundry.utils.randomID(),entry={actor,user:user.id,activity:activity.uuid,spec,before,turn:turn(),timer:null};
 entry.timer=setTimeout(()=>bindingReservations.delete(reservation),600000);bindingReservations.set(reservation,entry);return{reservation,activity:activity.uuid,context:selected};
}
async function nativeBindingFinish({reservation,roll:raw},user){
 const entry=bindingReservations.get(reservation);if(!entry||entry.user!==user.id)throw Error('Ожидание реакции жезла завершено.');
 clearTimeout(entry.timer);bindingReservations.delete(reservation);if(!raw)return null;
 const actor=fromUuidSync(entry.actor),activity=bindingActivity(actor),scope=[entry.actor];
 if(!activity||activity.uuid!==entry.activity||incapacitated(actor)||!canSpend(actor,'reaction')||entry.turn!==turn()||fingerprint(entry.before)!==fingerprint(capture(scope)))throw Error('Участник или ход изменился до применения реакции жезла.');
 if(!raw.data||!Number.isFinite(raw.total)||!raw.dice?.some(d=>d.faces===20)||raw.options?.nativeFlowBinding?.reservation!==reservation)throw Error('Некорректный бросок реакции жезла.');
 const key=entry.spec.kind+':binding',tx={id:foundry.utils.randomID(),actor:entry.actor,name:'Помощь в освобождении',img:activity.item.img,status:'running',common:'binding-aid',scope,before:entry.before,paid:clone(entry.before),turn:entry.turn,rolls:{[key]:[raw]},results:[],requests:[],choices:{},manual:false,actionCosts:{},usedRolls:{},rollLabels:{[key]:entry.spec.kind==='save'?'Спасбросок':'Проверка'}};
 executing++;
 try{Object.assign(tx,await createCard(tx));await consume(activity);await spendResponse(tx,actor,'reaction');tx.results.push({name:actor.name,outcome:'Помощь в освобождении · преимущество'});await finishWandCharges(tx,{roll});await reconcileWandCaches([actor]);await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);return{messageId:tx.message.id};}
 catch(error){if(error.nativeFlowConflict){if(tx.message)await interrupt(tx,error);}else{await restore(entry.before);if(tx.message){tx.status='error';tx.error=error.message;await persist(tx);}}throw error;}
 finally{executing--;}
}

async function resolveRestraintArea(tx,area,targets,reason){
 const source=fromUuidSync(area.effect.getFlag(ID,'sourceActor'),{strict:false});if(!source)return;
 const data=clone(area.itemData),id=area.activity.split('.').at(-1),ability=area.kind==='web'?'dex':'str';
 data.effects=[];data.flags??={};data.flags[ID]={...data.flags[ID],spellAreaEffect:area.effect.uuid,mechanics:{areaEvent:true,effect:{status:'restrained'}}};
 data.system.activities={[id]:{_id:id,type:'save',name:area.effect.name,activation:{type:'special',override:true},consumption:{spellSlot:false,targets:[]},duration:{override:true,units:'',value:null,concentration:false},range:{override:true,units:'any'},target:{override:true,affects:{type:'creature'},template:{}},effects:[],damage:{parts:[],onSave:'none'},save:{ability:[ability],dc:{calculation:'',formula:String(area.dc)}}}};
 const activity=new CONFIG.Item.documentClass(data,{parent:source}).system.activities.get(id);
 if(reason==='webFire'){
  const rolls=await roll(tx,'damage:web-fire:'+area.effect.id+':'+(tx.areaSequence=(tx.areaSequence??0)+1),{actor:source.uuid,kind:'formula',formula:'2d4',type:'fire',label:'Горящая паутина'});
  for(const target of targets)tx.results.push({name:target.name,token:target.uuid,outcome:'Горящая паутина',...await applyDamage(tx,'web-fire:'+area.effect.id,activity,target,damageParts(rolls))});return;
 }
 targets=targets.filter(t=>!(reason==='initial'&&area.kind==='entangle'&&area.edition==='2024'&&t.actor.uuid===source.uuid));
 const start=tx.results.length,key='area:'+area.effect.id+':'+reason+':'+(tx.areaSequence=(tx.areaSequence??0)+1);await stage(tx,activity,targets,key,null);
 for(const outcome of tx.results.slice(start).filter(r=>r.outcome==='fail')){const target=targets.find(t=>t.uuid===outcome.token);if(!target||target.actor.system.traits.ci.value.has('restrained'))continue;
  const effects=await applyEffects(activity,tx,[target.actor],{concentration:area.effect,extra:{replaceNative:true,status:'restrained',seconds:null,breakAction:{ability:'str',...(area.edition==='2024'?{skill:'ath'}:{}),dc:area.dc},areaRestraint:{area:area.effect.uuid,token:target.uuid,kind:area.kind}}});outcome.effects=effects;
 }
}
async function igniteFromDamage(tx,a,damages,targets,key){
 if(!damages.some(d=>d.type==='fire'&&d.value>0)||a.item.getFlag(ID,'spellAreaEffect'))return;
 const geometry=tx.activity===a.uuid?tx.area:null,regions=geometry?.length?fireAreaRegions(a,geometry):targets.map(fireTargetRegion),changed=await igniteWebs(regions,{source:a.uuid});
 for(const entry of changed)tx.results.push({name:a.item.name,outcome:'Паутина загорелась · участков: '+entry.count});
 if(changed.length)await syncAreas();
}
async function markWebFire(messageId){
 if(!game.user.isGM)throw Error('Отметить внешний огонь может мастер.');
 const tx=await transaction(game.messages.get(messageId)),area=activeAreas().find(a=>a.kind==='web'&&a.effect.getFlag(ID,'transaction')===tx?.id);if(!area)throw Error('Эта паутина уже исчезла.');
 const actor=area.effect.parent,data=clone(area.itemData),id=area.activity.split('.').at(-1);data.name='Паутина · отметить настоящий огонь';data.effects=[];data.flags??={};data.flags[ID]={...data.flags[ID],mechanics:{area:null}};
 data.system.activities={[id]:{_id:id,type:'utility',activation:{type:'special'},consumption:{targets:[],spellSlot:false},range:{override:true,units:'any'},target:{override:true,affects:{type:'space'},template:{type:'cube',size:'5',height:'5',units:'ft',count:'1'}}}};
 const a=new CONFIG.Item.documentClass(data,{parent:actor}).system.activities.get(id),picked=await pickTargets(a);if(!picked)return;
 return rpc(gm(),'web-fire',{area:area.effect.uuid,geometry:picked.regionData,turn:turn()});
}
async function manualWebFire(data,user){
 if(!user.isGM||data.turn!==turn())throw Error('Для внешнего огня нужны права мастера и актуальный ход.');
 const area=activeAreas().find(a=>a.kind==='web'&&a.effect.uuid===data.area),s=data.geometry?.[0]?.shapes?.[0],step=convertRange(5)/canvas.scene.grid.distance*canvas.scene.grid.size;
 if(!area||data.geometry?.length!==1||data.geometry[0].shapes.length!==1||s?.type!=='rectangle'||Math.abs(s.width-step)>1||Math.abs(s.height-step)>1)throw Error('Отметьте один куб огня 5 футов.');
 const bottom=Number(data.geometry[0].flags?.[ID]?.areaElevation??fromUuidSync(area.token).elevation);if(!Number.isFinite(bottom))throw Error('Некорректная высота огня.');
 const region=new CONFIG.Region.documentClass({name:'Огонь · отметка мастера',shapes:[s],elevation:{bottom,top:bottom+convertRange(5)},levels:area.geometry[0].levels},{parent:canvas.scene});region.updateShapeConstraints();
 const scope=areaScope();await settleStatusScope(scope);const before=capture(scope);let tx;executing++;
 try{const changes=await igniteWebs([region],{source:'gm-marked-fire'});if(!changes.length)return{cancelled:true};tx=await createCard({id:foundry.utils.randomID(),actor:area.effect.parent.uuid,name:'Огонь в паутине',img:area.effect.img,status:'running',common:'web-fire',scope,before,turn:turn(),rolls:{},results:changes.map(c=>({name:'Паутина',outcome:'Отмечен внешний огонь · участков: '+c.count})),requests:[],choices:{}});await syncAreas();await settleStatusScope(scope);tx.after=capture(scope);tx.status='complete';await persist(tx);return{messageId:tx.message.id,status:tx.status};}
 catch(error){await restore(before);await syncAreas();if(tx){tx.status='error';tx.error=error.message;await persist(tx);}throw error;}finally{executing--;}
}
