import {ID,escapeHTML} from './rules.mjs';
import {webSightBetween,webPassivePerception} from './restraining-areas.mjs';
import {profile,edition,castsSpell} from './library.mjs';
import {storedObjectActivities} from './spell-storing.mjs';
import {combatFor,incapacitated,speed} from './state.mjs';
import {convertRange} from './opportunity.mjs';
export const rogueRule=(actor,key)=>actor?.items.some(i=>profile(i)[key]);
export const rogueTurn=actor=>{const c=combatFor(actor);return c?`${c.id}:${c.round}:${c.turn}`:null;};
export function voluntaryDistance(actor){
 const token=canvas.scene?.tokens.find(t=>t.actor?.uuid===actor.uuid),history=token?.movementHistory??[];let value=0;
 for(let n=1;n<history.length;n++){const a=history[n-1],b=history[n];if(['displace','teleport','fall'].includes(b.action)||!b.cost)continue;value+=canvas.grid.measurePath([a,b]).distance;}
 return value;
}
export function supremeSneak(actor){return rogueRule(actor,'supremeSneak')&&!incapacitated(actor)&&(!combatFor(actor)||voluntaryDistance(actor)<=speed(actor,'walk')/2+.001);}
export async function recordSupremeSneak(actor,rolls){
 const active=rolls.some(r=>r.options?.nativeFlowSupremeSneak&&r.options.advantage&&!r.options.disadvantage),turn=rogueTurn(actor);
 if(active&&turn&&supremeSneak(actor))await actor.setFlag(ID,'supremeSneak',{turn,maximum:speed(actor,'walk')/2});
}
/** Conditions care about sight; Blindsense only reveals location, not vision. */
export const knowsHiddenLocation=(observer,target)=>rogueRule(observer?.actor,'blindsense')&&!observer.actor.statuses.has('deafened')&&canvas.grid.measurePath([{x:observer.x,y:observer.y,elevation:observer.elevation},{x:target.x,y:target.y,elevation:target.elevation}]).distance<=convertRange(10);
let registered=false;
export function registerRoguePassives(){
 if(registered)return;registered=true;
 // Movement action records are frozen by Foundry 14. The native delegates
 // resolve this public static method at invocation time.
 const TokenDocumentClass=CONFIG.Token.documentClass,cost=TokenDocumentClass.getMovementActionCostFunction;
 TokenDocumentClass.getMovementActionCostFunction=function(type,token,...args){return cost.call(this,type==='climb'&&rogueRule(token?.actor,'secondStory')?'walk':type,token,...args);};
 Hooks.on('dnd5e.preRollD20TestV2',config=>{const actor=config.subject?.documentName==='Actor'?config.subject:config.subject?.actor;if(config.skill!=='ste'||!supremeSneak(actor))return;for(const r of config.rolls??[]){r.options??={};r.options.advantage=true;r.options.nativeFlowSupremeSneak=true;}});
 const proto=CONFIG.Actor.documentClass.prototype,rollSkill=proto.rollSkill;
 proto.rollSkill=async function(config={},...args){const result=await rollSkill.call(this,config,...args);if(!config.nativeFlowRoll&&config.skill==='ste'&&result?.length)await recordSupremeSneak(this,result);return result;};
 Hooks.on('preMoveToken',(token,move,options)=>{
  if(!token.actor||options.isUndo||options.nativeFlowRestore)return;
  if(!options.nativeFlowJumpValidated&&managedJumpRules(token.actor)&&!rogueJumpAllowed(token,move)){ui.notifications.warn('Прыжок превышает доступную дистанцию или высоту. Для прыжка с разбега сначала пройдите 10 футов пешком.');return false;}
  const hand=token.getFlag(ID,'managedSummon'),owner=hand&&fromUuidSync(hand.owner,{strict:false});
  if(owner&&activeMageHand(owner)?.token?.uuid===token.uuid&&!options.nativeFlowHandControl){ui.notifications.warn('Управляйте магической рукой через способность владельца.');return false;}
  const cap=token.actor?.getFlag(ID,'supremeSneak');if(cap?.turn!==rogueTurn(token.actor))return;
  const points=[...(move.passed?.waypoints??[]),...(move.pending?.waypoints??[])];let distance=voluntaryDistance(token.actor),from=token._source;
  for(const p of points){if(!['displace','fall','catForce','nativeFlowForced'].includes(p.action)&&!p.teleport)distance+=canvas.grid.measurePath([from,p]).distance;from=p;}
  if(distance>cap.maximum+.01){ui.notifications.warn('В этом ходу использовано преимущество Высочайшей скрытности: можно пройти не больше половины скорости.');return false;}
 });
 const dismiss=()=>{if(!isGM()||isRestoring())return;queueMicrotask(()=>syncMageHands().catch(console.error));};
 Hooks.on('moveToken',dismiss);Hooks.on('updateToken',dismiss);
}
import {roll,choose} from './interaction.mjs';
import {deleteEffects} from './state.mjs';
import {visible} from './conditions.mjs';
const tokenFor=actor=>canvas.scene.tokens.find(t=>t.actor?.uuid===actor.uuid);
const hideEffects=actor=>actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.hidden);
export function hiddenFrom(actor,observer){return hideEffects(actor).some(e=>e.getFlag(ID,'recipe').hidden.observers.includes(observer.uuid));}
export async function revealHidden(actor){const effects=hideEffects(actor);if(effects.length)await deleteEffects(actor,effects.map(e=>e.id));}
export async function hideOptions(actor){
 const source=tokenFor(actor);if(!source)throw Error('Для скрытности нужен токен.');const observers=canvas.scene.tokens.filter(t=>t.actor&&t.id!==source.id&&t.disposition*source.disposition<=0);
 const content='<p>Выберите существ, от которых обстоятельства позволяют спрятаться: подходящее укрытие, темнота или другие условия, подтверждённые мастером. Бросок сравнивается автоматически.</p>'+observers.map(t=>'<label><input type="checkbox" name="observer" value="'+t.uuid+'" '+(!visible(t,source)?'checked':'')+'> '+escapeHTML(t.name)+'</label>'+(webSightBetween(t,source)?'<label><input type="checkbox" name="sightOnly" value="'+t.uuid+'"> '+escapeHTML(t.name)+' наблюдает только зрением · помеха из-за паутины</label>':'' )).join('');
 return foundry.applications.api.DialogV2.wait({modal:true,window:{title:'Спрятаться'},content,buttons:[{action:'continue',label:'Проверка скрытности',default:true,callback:(_e,b)=>({observers:[...b.form.querySelectorAll('[name="observer"]:checked')].map(e=>e.value),sightOnly:[...b.form.querySelectorAll('[name="sightOnly"]:checked')].map(e=>e.value)})},{action:'cancel',label:'Отмена',callback:()=>false}],close:()=>false,rejectClose:false});
}
export async function performHide(tx,actor,config={}){
 const source=tokenFor(actor),observers=(config.observers??[]).map(uuid=>fromUuidSync(uuid,{strict:false}));if(observers.some(t=>!t?.actor||t.parent!==canvas.scene||t.id===source?.id))throw Error('Некорректный наблюдатель.');
 const rolls=await roll(tx,'check:hide',{actor:actor.uuid,kind:'check',config:{skill:'ste',ability:'dex'},label:'Скрытность'}),total=rolls[0].total,legacy=edition(actor.classes?.rogue??actor.itemTypes.class[0]??{system:{}})==='2014';
 const hidden=observers.filter(t=>legacy?total>webPassivePerception(t,source,config.sightOnly?.includes(t.uuid)):total>=15).map(t=>t.uuid);await revealHidden(actor);
 if(hidden.length||!legacy&&total>=15)await actor.createEmbeddedDocuments('ActiveEffect',[{name:'Спрятался',img:'icons/svg/invisible.svg',type:'base',statuses:legacy?[]:['invisible'],duration:{value:null,units:'seconds',expiry:null},start:ActiveEffect.implementation.getEffectStart(),system:{changes:[]},flags:{[ID]:{managed:true,recipe:{hidden:{observers:hidden,dc:total,legacy}},sourceActor:actor.uuid}}}]);
 for(const target of observers)tx.results.push({name:target.name,outcome:hidden.includes(target.uuid)?knowsHiddenLocation(target,source)?'Не виден, но позиция известна благодаря Слепому чутью':'Спрятался':'Замечен'});if(!observers.length)tx.results.push({name:actor.name,outcome:legacy?'Скрытность проверена':total>=15?'Спрятался':'Скрытность не удалась'});
}
export async function performSearch(tx,actor){
 const observer=tokenFor(actor),rolls=await roll(tx,'check:search',{actor:actor.uuid,kind:'check',config:{skill:'prc',ability:'wis'},label:'Поиск'}),total=rolls[0].total;
 for(const token of canvas.scene.tokens)if(token.actor&&token.actor.uuid!==actor.uuid)for(const effect of hideEffects(token.actor)){const h=effect.getFlag(ID,'recipe').hidden;if(!h.observers.includes(observer.uuid)||total<h.dc)continue;if(h.legacy){const observers=h.observers.filter(id=>id!==observer.uuid);if(observers.length)await effect.update({['flags.'+ID+'.recipe.hidden.observers']:observers});else await effect.delete();}else await effect.delete();tx.results.push({name:token.name,outcome:'Обнаружен'});}
 if(!tx.results.length)tx.results.push({name:actor.name,outcome:'Скрытые существа не обнаружены'});
}
export async function prepareRogueCast(tx,a,targets){ // Exclude effects produced by a stored item.
 if(!castsSpell(a))return;
 if(rogueRule(a.actor,'legacyAmbush')){const hidden=targets.filter(t=>hiddenFrom(a.actor,t)).map(t=>t.uuid);tx.hiddenSpellTargets??={};tx.hiddenSpellTargets[a.item.uuid]=hidden;if(hidden.length)await a.actor.setFlag(ID,'ambushSpell',{spell:a.item.uuid,targets:hidden,turn:rogueTurn(a.actor),time:game.time.worldTime});}
 if(a.item.system.properties?.has('vocal'))await revealHidden(a.actor);
}
export function legacyAmbush(a,target,tx){
 if(!castsSpell(a)||!rogueRule(a.actor,'legacyAmbush'))return false;
 const recorded=tx?.hiddenSpellTargets?.[a.item.uuid];if(recorded)return recorded.includes(target.uuid);
 const prior=a.actor.getFlag(ID,'ambushSpell');return prior?.spell===a.item.uuid&&prior.targets.includes(target.uuid)&&(prior.turn?prior.turn===rogueTurn(a.actor):game.time.worldTime-prior.time<6);
}
import {identifier} from './library.mjs';
export function validateRogueCasting(a){ // Spell Thief prevents actual spellcasting.
 if(!castsSpell(a))return;
 if(a.actor.effects.some(e=>e.active&&!e.duration.expired&&e.getFlag(ID,'recipe')?.stolenSpell===identifier(a.item)))throw Error('Это заклинание похищено Вором заклинаний и пока недоступно.');
}
export async function grantStolenSpell(tx,a,thief,feature){
 const level=Number(a.item.system.level),cap=Math.max(0,...Object.entries(thief.system.spells).filter(([,s])=>s.max>0).map(([id,s])=>Number(s.level??id.replace('spell',''))||0));if(level<1||level>cap)return null;
 const source=a.item,stamp=ActiveEffect.implementation.getEffectStart(),effectData={name:feature.name+' · '+source.name,img:source.img,type:'base',transfer:false,start:stamp,duration:{value:28800,units:'seconds',expiry:'turnStart'},system:{changes:[]},flags:{[ID]:{managed:true,source:feature.uuid,sourceActor:thief.uuid,transaction:tx.id,started:game.time.worldTime,seconds:28800,recipe:{stolenKnowledge:true}}}};
 const [effect]=await thief.createEmbeddedDocuments('ActiveEffect',[effectData]);
 const data=source.toObject();delete data._id;data.name=source.name+' · похищено';data.system.sourceItem='class:rogue';data.system.ability='int';data.system.prepared=2;data.system.method='spell';data.system.uses={max:'',spent:0,recovery:[]};data.effects=(data.effects??[]).filter(e=>!e.transfer);data.flags??={};data.flags.dnd5e={...(data.flags.dnd5e??{}),dependentOn:effect.uuid};data.flags[ID]={...data.flags[ID],stolenFrom:source.uuid};
 for(const a of Object.values(data.system.activities??{})){a.consumption={...a.consumption,targets:[],spellSlot:true};a.uses={max:'',spent:0,recovery:[]};if(a.attack){a.attack.ability='int';a.attack.flat=false;a.attack.bonus='';}if(a.save?.dc)a.save.dc={calculation:'int',formula:''};}
 const [spell]=await thief.createEmbeddedDocuments('Item',[data]);
 await a.actor.createEmbeddedDocuments('ActiveEffect',[{...effectData,flags:{[ID]:{...effectData.flags[ID],recipe:{stolenSpell:identifier(source)}}}}]);return spell;
}

import {createManagedSummon} from './summons.mjs';
import {isGM} from './transport.mjs';
import {isRestoring} from './state.mjs';
import {distanceAt} from './opportunity.mjs';
export function activeMageHand(actor){
 for(const effect of actor?.effects??[]){if(!effect.active||!effect.getFlag(ID,'recipe')?.mageHand)continue;const record=effect.getFlag(ID,'recipe').summon?.tokens?.find(r=>!r.deleted),token=record&&game.scenes.get(effect.getFlag(ID,'recipe').summon.scene)?.tokens.get(record.token._id);if(token)return {effect,token,actor:token.actor};}
 return null;
}
export function validateMageHandPosition(a,position){
 const source=tokenFor(a.actor),size=canvas.scene.grid.size;
 if(!source||!position||!['x','y','elevation'].every(k=>Number.isFinite(position[k]))||!canvas.dimensions.sceneRect.contains(position.x+size/2,position.y+size/2))throw Error('Выберите допустимое место для магической руки.');
 const target={...position,width:1,height:1,depth:0};if(distanceAt(source,target)>convertRange(30)+.01)throw Error('Магическая рука должна появиться в пределах 30 футов.');
 const origin={...source.object.center,elevation:source.elevation},end={x:position.x+size/2,y:position.y+size/2,elevation:position.elevation};
 if(CONFIG.Canvas.polygonBackends.move.testCollision(origin,end,{type:'move',mode:'any',level:canvas.level}))throw Error('Место магической руки закрыто полным укрытием.');
}
export async function castMageHand(a,tx,{invisible=false}={}){
 validateMageHandPosition(a,tx.position);
 const prior=a.actor.effects.filter(e=>e.getFlag(ID,'recipe')?.mageHand);if(prior.length)await deleteEffects(a.actor,prior.map(e=>e.id));
 const hand=await createManagedSummon(a,tx,{source:'Compendium.laaru-dnd5-hw.monsters.Actor.trEnkRFNJZyju6Qv',position:{...tx.position,level:tokenFor(a.actor).level},seconds:60,controller:a.actor,harmless:true,initiative:'none'});
 await hand.effect.update({[`flags.${ID}.recipe.mageHand`]:true});
 if(invisible)await hand.actor.toggleStatusEffect('invisible',{active:true});
 if(!rogueRule(a.actor,'mageHandControl'))await a.actor.createEmbeddedDocuments('Item',[{
  name:'Управление магической рукой',type:'feat',img:a.item.img,
  system:{identifier:'native-flow-mage-hand-control',source:{rules:edition(a.item)},activities:{nfhandcontrol001:{_id:'nfhandcontrol001',type:'utility',activation:{type:'action'},consumption:{targets:[],spellSlot:false},target:{affects:{type:'self'},template:{}},range:{units:'self'}}}},
  flags:{[ID]:{mechanics:{mageHandControl:true,cost:'action'}},dnd5e:{dependentOn:hand.effect.uuid}}
 }]);
 await a.actor.createEmbeddedDocuments('Item',[{name:'Прекратить магическую руку',type:'feat',img:a.item.img,system:{identifier:'native-flow-mage-hand-dismiss',source:{rules:edition(a.item)},activities:{nfhanddismiss001:{_id:'nfhanddismiss001',type:'utility',activation:{type:'action'},consumption:{targets:[],spellSlot:false},target:{affects:{type:'self'},template:{}},range:{units:'self'}}}},flags:{[ID]:{mechanics:{mageHandDismiss:true,cost:'action'}},dnd5e:{dependentOn:hand.effect.uuid}}}]);
 return hand;
}
let handsTask=null,handsDirty=false;
export async function syncMageHands(){
 if(!isGM()||isRestoring())return;handsDirty=true;if(handsTask)return handsTask;
 handsTask=(async()=>{do{handsDirty=false;const actors=new Map([...game.actors,...game.scenes.contents.flatMap(scene=>scene.tokens.contents.map(t=>t.actor).filter(Boolean))].map(a=>[a.uuid,a]));
  for(const actor of actors.values()){const hand=activeMageHand(actor);if(!hand)continue;const owner=hand.token.parent.tokens.find(t=>t.actor?.uuid===actor.uuid);
   // Authoritative coordinates are already final while the placeable animates.
   if(!owner||distanceAt(owner._source,hand.token._source,hand.token.parent)>convertRange(30,'ft',hand.token.parent)+.01)await hand.effect.delete();}
 }while(handsDirty&&!isRestoring());})().finally(()=>{handsTask=null;});return handsTask;
}
export const fastObjectActivities=actor=>[...actor.items.filter(i=>['consumable','equipment','loot'].includes(i.type)&&!i.system.properties?.has('mgc')&&!['potion','scroll'].includes(i.system.type?.value)).flatMap(i=>i.system.activities?.contents??[]).filter(a=>a.canUse&&a.activation.type==='action'&&['attack','save','damage','heal','utility'].includes(a.type)),...storedObjectActivities(actor)];
export function versatileEligible(a,target){const hand=activeMageHand(a.actor);if(!hand||!target?.actor)return false;const combat=combatFor(a.actor);return (!combat||combat.combatant?.actor?.uuid===a.actor.uuid)&&distanceAt(hand.token,target)<=convertRange(5)+.01;}
export async function applyVersatile(a,tx,target){
 if(!versatileEligible(a,target))throw Error('Нужна ваша магическая рука в пределах 5 футов от цели; способность используется только в свой ход.');
 const prior=a.actor.effects.filter(e=>e.getFlag(ID,'recipe')?.versatileTarget);if(prior.length)await deleteEffects(a.actor,prior.map(e=>e.id));
 await a.actor.createEmbeddedDocuments('ActiveEffect',[{name:a.item.name,img:a.item.img,type:'base',transfer:false,start:ActiveEffect.implementation.getEffectStart(),duration:{value:null,units:'rounds',expiry:'turnEnd'},system:{changes:[]},flags:{[ID]:{managed:true,source:a.item.uuid,sourceActor:a.actor.uuid,sourceTurn:`${game.combat?.round}:${game.combat?.turn}`,started:game.time.worldTime,seconds:6,recipe:{versatileTarget:target.uuid,expiry:'currentEnd',seconds:6}}}}]);
 tx.results.push({name:target.name,outcome:'Отвлечён магической рукой · преимущество ваших атак до конца хода'});
}
export function validateRogueWorld(tx){for(const door of tx.rogueDoors??[]){const d=fromUuidSync(door.uuid,{strict:false});if(!d||d.ds!==door.after)throw Error('Дверь уже изменилась после действия. Автоматический откат остановлен.');}}
export async function restoreRogueWorld(tx,after=false){for(const door of tx.rogueDoors??[]){const d=fromUuidSync(door.uuid,{strict:false});if(d)await d.update({ds:after?door.after:door.before});}if(!after)tx.rogueDoors=[];}
export const managedJumpRules=actor=>rogueRule(actor,'secondStory')||actor.items.some(i=>profile(i).jumpRules)||actor.effects.some(e=>e.active&&Number(e.getFlag(ID,'recipe')?.jumpMultiplier)>1);
export function jumpMultiplier(actor){const groups=new Map();for(const e of actor.effects){const r=e.active&&e.getFlag(ID,'recipe');if(r?.jumpMultiplier>1)groups.set(r.jumpKind??e.getFlag(ID,'source'),Math.max(groups.get(r.jumpKind??e.getFlag(ID,'source'))??1,r.jumpMultiplier));}return [...groups.values()].reduce((n,v)=>n*v,1);}
export function rogueJumpLimits(actor,running){const str=actor.system.abilities.str,dex=rogueRule(actor,'secondStory')?actor.system.abilities.dex.mod:0,multiplier=jumpMultiplier(actor);return {long:convertRange(Math.max(0,running?str.value+dex:str.value/2)*multiplier),high:convertRange(Math.max(0,running?3+str.mod+dex:(3+str.mod)/2)*multiplier)};}
export function rogueJumpAllowed(token,move){
 const next=[...(move.passed?.waypoints??[]),...(move.pending?.waypoints??[])];if(!next.some(p=>p.action==='jump'&&!p.teleport))return true;
 const old=token.movementHistory??[];let grounded=0,jump=null;
 // Prior jumps have already happened, possibly under an expired buff. Only
 // their final grounded run-up matters for a NEW native movement operation.
 for(let i=1;i<old.length;i++){const a=old[i-1],b=old[i],flat=canvas.grid.measurePath([{...a,elevation:0},{...b,elevation:0}]).distance;grounded=b.action==='walk'&&b.cost!==0&&!b.teleport?grounded+flat:0;}
 let from={...token._source};
 for(const point of next){const to={...from,...point},flat=canvas.grid.measurePath([{...from,elevation:0},{...to,elevation:0}]).distance;
  if(to.action==='jump'&&!to.teleport){
   if(!jump){jump={origin:from,points:[{...from,elevation:0}],limits:rogueJumpLimits(token.actor,grounded>=convertRange(10)-.01)};grounded=0;}
   jump.points.push({...to,elevation:0});
   if(canvas.grid.measurePath(jump.points).distance>jump.limits.long+.01||to.elevation-jump.origin.elevation>jump.limits.high+.01)return false;
  }else {jump=null;grounded=to.action==='walk'&&to.cost!==0&&!to.teleport?grounded+flat:0;}
  from=to;
 }
 return true;
}
export async function repeatRogueCommon(tx){tx.results=[];if(tx.common==='hide')await performHide(tx,fromUuidSync(tx.actor),tx.hide);else await performSearch(tx,fromUuidSync(tx.actor));}
