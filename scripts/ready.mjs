import {ID,escapeHTML as esc} from './rules.mjs';
import {clone,combatFor,onTurn,speed,incapacitated} from './state.mjs';
import {castsSpell,profile,readySpell,equipped} from './library.mjs';
import {frightenedMovementAllowed} from './conditions.mjs';
import {demonMovementAllowed} from './demon-summons.mjs';
import {metamagicData,withMetamagicData} from './metamagic.mjs';
import {rpc,owner} from './transport.mjs';

export const readyRelease=a=>a?.item?.getFlag(ID,'readyRelease');
export const readyCommonKinds=new Set(['move','dash','disengage','dodge','hide','search','wake','escape','break-effect']);
const tokenOf=actor=>actor.getActiveTokens(false,true)[0];
const holdOf=a=>{const r=readyRelease(a);return r&&fromUuidSync(r.effect,{strict:false});};
export function validateReady(a,request){
 if(!request)return;
 if(readyRelease(a)||a.item.getFlag(ID,'slowCompletion'))throw Error('Это уже удерживаемое или задержанное действие.');
 if(a.activation?.type!=='action'||a.activation.value>1)throw Error('Подготовить можно способность со временем применения «Действие».');
 if(combatFor(a.actor)&&!onTurn(a.actor))throw Error('Подготовить действие можно только в свой ход.');
 if(typeof request.trigger!=='string'||!request.trigger.trim()||request.trigger.length>2000)throw Error('Опишите воспринимаемое условие готовности.');
 if(metamagicData(a)?.options.some(o=>o.option==='quickened-spell'))throw Error('Для готовности заклинание должно твориться действием, без Ускоренного заклинания.');
 if(profile(a.item).trigger&&!['prime','use','check'].includes(profile(a.item).trigger))throw Error('Эта особенность добавляется к другому действию, её нельзя подготовить отдельно.');
}
export function validateReadyRelease(a,uuid){
 const release=uuid?fromUuidSync(uuid,{strict:false}):a.item,r=release?.getFlag(ID,'readyRelease');if(!r){if(uuid)throw Error('Готовность уже прекращена или использована.');return null;}
 const effect=fromUuidSync(r.effect,{strict:false}),rule=effect?.getFlag(ID,'ready');
 if(!effect?.active||effect.parent.uuid!==a.actor.uuid||release.actor?.uuid!==a.actor.uuid||rule?.release!==release.uuid)throw Error('Готовность уже прекращена или использована.');
 if(r.source&&!r.spell&&r.common==null){
  const source=!uuid&&a.item.uuid===release.uuid?fromUuidSync(r.source,{strict:false}):a;
  if(source?.uuid!==r.source||source.actor?.uuid!==a.actor.uuid||rule.source!==r.source)throw Error('Это не подготовленная способность.');
 }
 if(r.spell&&!fromUuidSync(r.concentration,{strict:false})?.active)throw Error('Концентрация на подготовленном заклинании прервана.');
 return {...r,effect,release};
}
export function readyUsage(a,usage={}){
 const r=readyRelease(a);if(!r?.spell)return usage;
 validateReadyRelease(a);return {...usage,scaling:r.scaling,consume:false};
}
export function readyTargetMetadata(a,meta){
 const current=metamagicData(a);return current?withMetamagicData(a,{...current,...meta,paid:true}):a;
}
/** Local choice only. The GM validates the exact action and consumes its costs. */
export async function draftReady(actor,commonActions,options={}){
 if(options.activity||options.common)return {activity:options.activity,common:options.common,trigger:options.trigger};
 const choices=actor.items.filter(i=>!i.getFlag(ID,'formStored')&&!i.getFlag(ID,'readyRelease')&&readySpell(i)&&(i.type!=='weapon'||equipped(i))).flatMap(i=>i.system.activities.contents.filter(a=>a.activation.type==='action'&&!(a.activation.value>1)&&(!profile(i).trigger||['prime','use','check'].includes(profile(i).trigger))).map(a=>({id:a.uuid,name:i.name+(i.system.activities.size>1?' · '+a.name:''),img:i.img})));
 choices.push(...commonActions.filter(c=>readyCommonKinds.has(c.id)).map(c=>({id:'common:'+c.id,name:c.name})),{id:'common:move',name:'Переместиться на расстояние до своей скорости'});
 const selected=await rpc(owner(actor),'choose',{actor:actor.uuid,title:'Подготовить действие',choices});if(!selected)return null;if(!choices.some(c=>c.id===selected))throw Error('Недопустимый выбор действия.');
 const trigger=await foundry.applications.api.DialogV2.prompt({window:{title:'Когда сработает готовность?'},content:'<p>Опишите воспринимаемое событие. После него нажмите появившуюся способность «Реакция». Событие можно проигнорировать, сохранив готовность до начала своего следующего хода.</p><input name="trigger" type="text" placeholder="Когда противник войдёт в дверной проём" maxlength="2000" required>',ok:{label:'Подготовить',callback:(_event,button)=>button.form.elements.trigger.value.trim()}});
 if(!trigger)return null;return selected.startsWith('common:')?{common:selected.slice(7),trigger}:{activity:selected,trigger};
}
function releaseData(a,actor,name,request,effect,concentration){
 const spell=a&&castsSpell(a),data=spell?a.item.toObject():{name,img:a?.item.img??actor.img,type:'feat',system:{source:{rules:actor.system.source?.rules??'2014'},activities:{nfReadyRelease01:{_id:'nfReadyRelease01',type:'utility',activation:{type:'reaction',value:1},consumption:{targets:[],spellSlot:false},target:{affects:{type:'self'}},range:{units:'self'},duration:{units:'inst'},effects:[]}}},effects:[],flags:{}};
 delete data._id;data.name='Реакция · '+(data.type==='spell'?name:name.replace(/\[.*?\]/g,'').trim());data.system.description={...data.system.description,value:`<p><b>Условие:</b> ${esc(request.trigger)}</p><p>Примените после завершения события, до начала своего следующего хода. Можно проигнорировать событие и сохранить готовность.</p>`};
 const id=spell?a.id:'nfReadyRelease01';if(spell){data.system.activities={[id]:clone(data.system.activities[id])};data.system.method='atwill';data.system.prepared=2;data.system.uses={max:'',spent:0,recovery:[]};data.effects=(data.effects??[]).filter(e=>!e.transfer);}
 const activity=data.system.activities[id];activity.activation={type:'reaction',value:1,override:true};activity.consumption={spellSlot:false,targets:[],scaling:{allowed:false}};activity.duration={...activity.duration,override:true,concentration:false};
 data.flags??={};data.flags[ID]={...data.flags[ID],grantedByEffect:effect.uuid,readyRelease:{slotReceipt:clone(request.slotReceipt??[]),castTransaction:request.castTransaction??null,source:a?.uuid??null,common:request.common??null,effect:effect.uuid,spell,concentration:concentration?.uuid,originalConcentration:!!a?.duration.concentration,scaling:Number(a?.item.getFlag('dnd5e','scaling'))||0,spellDuration:a?clone(a.duration.toObject?.()??a.duration):null,ambushTargets:request.ambushTargets??[],castInvisible:!!request.castInvisible}};data.flags.dnd5e={...data.flags.dnd5e,dependentOn:effect.uuid};
 // The held action belongs to its Ready effect, not to the source item's
 // native Cast cache. Losing the paid wand must not delete this separate action.
 delete data.flags.dnd5e.cachedFor;return data;
}
/** Called only after the current transaction has paid the Ready action and, for
 * spells, the native cast. No attack, damage or target effect happens here. */
export async function holdReady(tx,a,request,{actor=a?.actor,name=a?.item.name}={}){
 let concentration=tx.concentration&&fromUuidSync(tx.concentration,{strict:false});
 if(a&&castsSpell(a)&&!concentration){
  if(actor.concentration?.effects.size)await actor.endConcentration();
  const held=a.item.clone({[`system.activities.${a.id}.duration`]:{override:true,concentration:true,units:'round',value:1}},{keepId:true}).system.activities.get(a.id);
  concentration=await actor.beginConcentrating(held,{duration:{value:null,units:'',expiry:null}});
  if(!concentration)throw Error('Не удалось начать концентрацию на удерживаемом заклинании.');
 }
 const combat=combatFor(actor),[effect]=await actor.createEmbeddedDocuments('ActiveEffect',[{name:'Готовность · '+name,img:a?.item.img??actor.img,type:'base',transfer:false,start:ActiveEffect.implementation.getEffectStart(),duration:{value:null,units:'',expiry:null},system:{changes:[]},flags:{[ID]:{managed:true,source:a?.item.uuid,sourceActor:actor.uuid,sourceTurn:combat?`${combat.round}:${combat.turn}`:null,started:game.time.worldTime,...(!combat?{seconds:6}:{}),concentration:concentration?.uuid,ready:{trigger:request.trigger,source:a?.uuid,common:request.common},recipe:{expiry:'sourceStart'}},...(concentration?{dnd5e:{dependentOn:concentration.uuid}}:{})}}]);
 if(concentration){await concentration.setFlag(ID,'readyPending',effect.uuid);await concentration.unsetFlag(ID,'concentrationTimer');}
 const [release]=await actor.createEmbeddedDocuments('Item',[releaseData(a,actor,name,{...request,slotReceipt:tx.slotReceipt,castTransaction:tx.id},effect,concentration)]);await effect.setFlag(ID,'ready',{...effect.getFlag(ID,'ready'),release:release.uuid});
 tx.results.push({name:actor.name,outcome:`Готовность: ${request.trigger}. После события — «${release.name}»; до начала следующего хода.`});
 return effect;
}
export async function finishReadyRelease(a,uuid){
 const r=validateReadyRelease(a,uuid);if(!r)return;
 const concentration=r.concentration&&fromUuidSync(r.concentration,{strict:false});
 if(concentration)await concentration.unsetFlag(ID,'readyPending');
 await r.effect.delete();
 if(concentration&&!r.originalConcentration)await a.actor.endConcentration(concentration);
 else if(concentration){
  await concentration.update({start:ActiveEffect.implementation.getEffectStart(),duration:r.spellDuration});
  const n=Number(r.spellDuration?.value),seconds=n*({second:1,seconds:1,round:6,rounds:6,minute:60,hour:3600,day:86400}[r.spellDuration?.units]??0);if(seconds)await concentration.setFlag(ID,'concentrationTimer',{started:game.time.worldTime,seconds});
 }
}
export async function reconcileReady(actor){
 for(const c of Array.from(actor.concentration?.effects??[])){const pending=c.getFlag(ID,'readyPending');if(pending&&!fromUuidSync(pending,{strict:false}))await actor.endConcentration(c);}
}
export async function readiedMovement(tx,actor,{move}){
 const token=tokenOf(actor),action=token?.movementAction??'walk',maximum=speed(actor,action);if(!token||!maximum||incapacitated(actor)||['grappled','restrained'].some(s=>actor.statuses.has(s)))throw Error('Сейчас переместиться нельзя.');
 tx.destinations??={};const destination=tx.destinations.ready??await rpc(owner(actor),'maneuver-destination',{token:token.uuid,maximum,vertical:action==='fly'});if(!destination)throw Error('Перемещение отменено.');
 const center={x:destination.x+token.object.w/2,y:destination.y+token.object.h/2,elevation:destination.elevation};
 if(!['x','y','elevation'].every(k=>Number.isFinite(destination[k]))||action!=='fly'&&destination.elevation!==token.elevation||!canvas.dimensions.sceneRect.contains(center.x,center.y)||token.object.checkCollision(center,{type:'move',mode:'any'}))throw Error('Недопустимая точка перемещения.');
 if(!frightenedMovementAllowed(token,[{...destination,action}])||!demonMovementAllowed(token,[{...destination,action}]))throw Error('Действующий эффект запрещает этот путь.');
 const measured=token.object.measureMovementPath([{x:token.x,y:token.y,elevation:token.elevation,action},{...destination,action}]);if(measured.cost>maximum+.01)throw Error('Путь превышает скорость с учётом труднопроходимой местности.');
 tx.destinations.ready=destination;await move(tx,token,destination,'ready',action,{reaction:true});tx.results.push({name:actor.name,outcome:'Перемещение реакцией'});
}
