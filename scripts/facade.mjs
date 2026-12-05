import {performHelp} from './help.mjs';
import {performMount,reconcileMounts,expandMountedScope} from './mounted.mjs';
import {moveThroughAreas} from './engine.mjs';
import {payPrimalCommand} from './beast-master.mjs';
import {sleepingNearby,wakeSleeper} from './sleep.mjs';
import {draftReady,holdReady,readyCommonKinds} from './ready.mjs';
import {ID,escapeHTML as esc} from './rules.mjs';
import {useActivity,conflicts,conflictWarning,enqueue,grappleContest} from './engine.mjs';
import {finishWandCharges} from './wands.mjs';
import {profile,coverage,primaryActivity,projectileCount,actionCost} from './library.mjs';
import {capture,restore,turn,canSpend,spend,economy,remainingMovement,combatFor,speed,companionOwner,tracksCost} from './state.mjs';
import {rpc,gm,handle} from './transport.mjs';
import {createCard,persist,choose,roll} from './interaction.mjs';
import {activeAreas,redirectWind,syncAreas} from './areas.mjs';
import {pickTargets} from './targeting.mjs';
export {useActivity,conflicts,conflictWarning,coverage,primaryActivity,projectileCount,actionCost,canSpend,economy,remainingMovement,combatFor};
export const mechanism=item=>profile(item);
export const proxySource=actor=>{const uuid=actor?.getFlag(ID,'controller');return uuid?fromUuidSync(uuid):null;};
export const automationProfile=item=>{const p=profile(item);return p.trigger?p:null;};
export async function configureAutomation(item){
 const c=coverage(item);return foundry.applications.api.DialogV2.prompt({window:{title:`Механика · ${item.name}`},content:`<p>${esc(c.mechanism)} · ${esc(c.edition)}</p>${c.issues.length?`<p>${c.issues.map(esc).join('<br>')}</p>`:'<p>Используются данные способности и общая библиотека механик Native Flow.</p>'}`,ok:{label:'Закрыть'}});
}
export async function inspectActor(actor){
 const rows=actor.items.map(item=>({item,...coverage(item)})).filter(r=>r.issues.length);
 return foundry.applications.api.DialogV2.prompt({window:{title:`Проверка автоматизации · ${actor.name}`},position:{width:720},content:`<p>Проверка технических данных и известных особых правил. Это не проверка всех возможных взаимодействий.</p>${rows.length?`<p>Записи, требующие внимания: <b>${rows.length}</b></p><div style="max-height:55vh;overflow:auto"><table><tbody>${rows.map(r=>`<tr><td><strong>${esc(r.item.name)}</strong><br>${esc(r.edition)}</td><td>${r.issues.map(esc).join('<br>')}</td></tr>`).join('')}</tbody></table></div>`:'<p>В данных не обнаружены известные пробелы. Особенности произвольного хоумбрю всё равно требуют описания механики.</p>'}`,ok:{label:'Закрыть'}});
}
export const COMMON_ACTIONS=[{id:'help',name:'Помощь',icon:'fa-handshake-angle',hint:'Помочь проверке союзника или отвлечь цель в 5 футах'},{id:'ready',name:'Подготовить',icon:'fa-hourglass-half',hint:'Действие сейчас; реакция после выбранного события до следующего хода'},{id:'wake',name:'Разбудить',icon:'fa-hand',hint:'Действие: разбудить существо в пределах 5 футов'},{id:'hide',name:'Спрятаться',icon:'fa-user-secret',hint:'Проверка скрытности; нужны подходящие условия'},{id:'search',name:'Поиск',icon:'fa-magnifying-glass',hint:'Проверка Восприятия, чтобы обнаружить скрытых существ'},{id:'reveal',name:'Показаться',icon:'fa-eye',hint:'Прекратить скрываться без расхода действия'},{id:'break-effect',name:'Преодолеть эффект',icon:'fa-hand-sparkles',hint:'Действие: попытаться прекратить действующий эффект'},{id:'escape',name:'Вырваться',icon:'fa-link-slash',hint:'Действие: освободиться от захвата 2014'},{id:'dash',name:'Рывок',icon:'fa-person-running',hint:'Дополнительное перемещение'},{id:'disengage',name:'Отход',icon:'fa-person-walking-arrow-right',hint:'Без атак по возможности до конца хода'},{id:'dodge',name:'Уклонение',icon:'fa-shield-halved',hint:'Защита до начала следующего хода'},{id:'prone',name:'Лечь / встать',icon:'fa-person-falling',hint:'Подъём тратит половину скорости'}];
COMMON_ACTIONS.unshift({id:'mount',name:'В седло / спешиться',icon:'fa-horse',hint:'Посадка или спешивание стоят половину скорости'});
COMMON_ACTIONS.unshift({id:'redirect-wind',name:'Направить ветер',icon:'fa-wind',hint:'Бонусное действие: изменить направление действующего порыва ветра'});
COMMON_ACTIONS.splice(COMMON_ACTIONS.findIndex(a=>a.id==='disengage')+1,0,
 {id:'disengage-hb',name:'Отход ХБ',icon:'fa-person-walking-arrow-right',hint:'Бонусное действие. Когда рядом один противник — это определяет игрок.'});
export const bonusCommonKinds=actor=>new Set(actor.items.contents.flatMap(i=>profile(i).commonActions?.actions??[]));
export function commonCost(actor,kind,payment){
 if(['reveal','mount','prone'].includes(kind))return 'special';
 if(['redirect-wind','disengage-hb'].includes(kind))return 'bonus';
 if(payment==='action')return 'action';
 const canUseBonus=bonusCommonKinds(actor).has(kind);
 if(payment==='bonus'&&!canUseBonus)throw Error('У персонажа нет бонусного варианта этого действия.');
 return canUseBonus&&(payment==='bonus'||canSpend(actor,'bonus'))?'bonus':'action';
}
export const commonBudget=kind=>({commonKind:kind,dodge:kind==='dodge',haste:['dash','disengage','hide','utilize'].includes(kind)});
export async function commonAction(actor,kind,options={}){
 if(kind==='ready'){const selected=await draftReady(fromUuidSync(actor),COMMON_ACTIONS,options);if(!selected)return {cancelled:true};return selected.activity?useActivity(selected.activity,{...options,ready:{trigger:selected.trigger}}):rpc(gm(),'common',{actor,kind,ready:selected});}
 if(kind==='hide'){const config=options.hide??await hideOptions(fromUuidSync(actor));if(config===false)return {cancelled:true};return rpc(gm(),'common',{actor,kind,hide:config,payment:options.payment});}
 if(kind!=='redirect-wind')return rpc(gm(),'common',{actor,kind,payment:options.payment,...(kind==='mount'?{mount:options.mount,mode:options.mode,position:options.position,decisions:options.decisions}:{})});
 const area=activeAreas().find(a=>a.kind==='gust'&&a.effect.parent.uuid===actor);if(!area)throw new Error('Порыв ветра уже закончился.');
 const now=turn(),source=fromUuidSync(actor),activity=fromUuidSync(area.activity,{strict:false})??new CONFIG.Item.documentClass(area.itemData,{parent:source}).system.activities.get(area.activity.split('.').at(-1));
 const picked=await pickTargets(activity);if(!picked)return {cancelled:true};
 return rpc(gm(),'common',{actor,kind,area:area.effect.uuid,geometry:picked.regionData,turn:now});
}
export function registerCommonActions(){handle('common',(data,user)=>enqueue(async()=>{
 const actor=fromUuidSync(data.actor);if(!actor?.testUserPermission(user,'OWNER')||!COMMON_ACTIONS.some(a=>a.id===data.kind))throw new Error('Действие недоступно.');
 if(data.kind==='ready'&&(!readyCommonKinds.has(data.ready?.common)||typeof data.ready.trigger!=='string'||!data.ready.trigger.trim()||data.ready.trigger.length>2000))throw Error('Выберите действие и условие готовности.');
 const name=COMMON_ACTIONS.find(a=>a.id===data.kind).name,cost=commonCost(actor,data.kind,data.payment);
 if(data.kind==='disengage-hb')data={...data,kind:'disengage'};
 const grapples=actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.grapple),breakable=actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.breakAction),affected=data.kind==='escape'?grapples:data.kind==='break-effect'?breakable:[],scope=[...new Set([actor.uuid,...affected.map(e=>e.getFlag(ID,'sourceActor')).filter(Boolean)])];
 const controller=companionOwner(actor);if(controller&&!scope.includes(controller.uuid))scope.push(controller.uuid);
 if(data.kind==='wake'){const targets=sleepingNearby(actor);if(!targets.length)throw Error('В пределах 5 футов нет существа под действием сна.');for(const t of targets)if(!scope.includes(t.actor.uuid))scope.push(t.actor.uuid);}
 if(data.kind==='escape'&&!grapples.length)throw new Error('Нет захвата, из которого можно освободиться.');
 if(data.kind==='break-effect'&&!breakable.length)throw new Error('Нет эффекта, который можно прекратить этим действием.');
 const wind=data.kind==='redirect-wind'&&activeAreas().find(a=>a.kind==='gust'&&a.effect.uuid===data.area&&a.effect.parent===actor);
 if(data.kind==='redirect-wind'&&(!wind||data.turn!==turn()))throw new Error('Порыв ветра или ход изменились. Повторите выбор.');
 if(data.kind==='disengage'&&actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.noDisengage))throw new Error('Действие «Отход» недоступно под Изморозью охотника.');
 if(!['prone','mount'].includes(data.kind)&&!canSpend(actor,cost,commonBudget(data.kind)))throw new Error('Нет доступного действия.');
 if(['hide','search','help','mount'].includes(data.kind))for(const t of canvas.scene.tokens)if(t.actor&&!scope.includes(t.actor.uuid))scope.push(t.actor.uuid);
 for(const uuid of expandMountedScope(scope))if(!scope.includes(uuid))scope.push(uuid);
 const tx=await createCard({id:foundry.utils.randomID(),actor:actor.uuid,name,img:actor.img,status:'running',common:data.kind,hide:data.hide,decisions:data.decisions,scope,before:capture(scope),turn:turn(),manual:game.settings.get(ID,'manualRolls'),rolls:{},results:[],choices:{},requests:[]});
 try{
 if(data.kind==='mount'){await performMount(tx,actor,{choose,move:moveThroughAreas},data);tx.turn=turn();}
 else if(data.kind==='prone'){
  if(actor.statuses.has('prone')&&tracksCost(actor,'movement')){const e=economy(actor);if(remainingMovement(actor)<speed(actor)/2)throw new Error('Недостаточно перемещения, чтобы встать.');e.movement+=speed(actor)/2;await actor.setFlag(ID,'budget',e);}
  await actor.toggleStatusEffect('prone',{active:!actor.statuses.has('prone'),nativeFlowInfusionChecked:true});
 }else{
  await payPrimalCommand(tx,actor,{kind:data.kind,cost,choose});await spend(actor,cost,commonBudget(data.kind));if(['hide','search'].includes(data.kind))tx.paid=capture(scope);
  if(data.kind==='ready')await holdReady(tx,null,data.ready,{actor,name:data.ready.common==='move'?'Перемещение':COMMON_ACTIONS.find(a=>a.id===data.ready.common).name});else await performCommonAction(tx,actor,data,{wind});
 }
 await finishWandCharges(tx,{roll});tx.after=capture(scope);tx.status='complete';if(!tx.results.length)tx.results=[{name:actor.name,outcome:cost==='bonus'?'Выполнено · бонусное действие':'Выполнено'}];await persist(tx);return {messageId:tx.message.id};
 }catch(e){if(!e.nativeFlowConflict){await restore(tx.before);await reconcileMounts();await syncAreas();}tx.status=e.nativeFlowConflict?'interrupted':'error';tx.error=e.message;await persist(tx);throw e;}
}),{authority:'owner'});}

import {hideOptions,performHide,performSearch,revealHidden} from './rogue.mjs';


const ruleDC=e=>Number(e.getFlag(ID,'recipe')?.grapple?.dc)||0;
export async function performCommonAction(tx,actor,data,{readied=false,wind}={}){
 const grapples=actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.grapple),breakable=actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.breakAction);
 if(data.kind==='disengage'&&actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.noDisengage))throw Error('Действие «Отход» сейчас недоступно.');
  if(data.kind==='help')await performHelp(tx,actor,{choose});
  else if(data.kind==='hide')await performHide(tx,actor,data.hide);
  else if(data.kind==='search')await performSearch(tx,actor);
  else if(data.kind==='wake')await wakeSleeper(tx,actor,{choose});
  else if(data.kind==='reveal')await revealHidden(actor);
  else if(data.kind==='redirect-wind')await redirectWind(wind,data.geometry);
  else if(data.kind==='break-effect'){
   const selected=breakable.length===1?breakable[0].uuid:await choose(tx,'break-effect',actor,'Какой эффект преодолеть',breakable.map(e=>({id:e.uuid,name:e.name,img:e.img})));
   const effect=breakable.find(e=>e.uuid===selected);if(!effect)throw new Error('Выбор эффекта отменён.');
   const rule=effect.getFlag(ID,'recipe').breakAction;
   const rolls=await roll(tx,'check:break-effect',{actor:actor.uuid,kind:rule.kind==='save'?'save':'check',config:{ability:rule.ability,...(rule.skill?{skill:rule.skill}:{}),target:rule.dc},label:effect.name});
   const success=rolls[0].total>=rule.dc;
   if(success){const concentration=effect.getFlag(ID,'concentration')&&fromUuidSync(effect.getFlag(ID,'concentration'),{strict:false});if(rule.endSpell&&concentration)await concentration.delete();if(actor.effects.has(effect.id))await effect.delete();}
   tx.results.push({name:actor.name,outcome:success?'Эффект прекращён':'Эффект сохраняется'});
  }else if(data.kind==='escape'){
   const selected=grapples.length===1?grapples[0].uuid:await choose(tx,'escape-source',actor,'Из какого захвата вырваться',grapples.map(e=>({id:e.uuid,name:fromUuidSync(e.getFlag(ID,'sourceActor')).name,img:e.img})));
   if(!selected)throw new Error('Освобождение отменено.');
   const effect=grapples.find(e=>e.uuid===selected),source=fromUuidSync(effect.getFlag(ID,'sourceActor'));
   if(ruleDC(effect)){const selected=await choose(tx,'grapple-escape-ability',actor,'Освобождение из захвата',[{id:'ath',name:'Сила (Атлетика)'},{id:'acr',name:'Ловкость (Акробатика)'}]);if(!['ath','acr'].includes(selected))throw Error('Освобождение отменено.');const rs=await roll(tx,'check:escape',{actor:actor.uuid,kind:'check',config:{skill:selected,ability:selected==='ath'?'str':'dex',target:ruleDC(effect),bindingContext:'grappleEscape'},label:'Освобождение из захвата'}),success=rs[0].total>=ruleDC(effect);if(success)await effect.delete();tx.results.push({name:actor.name,outcome:success?'Захват разорван':'Захват сохраняется'});}else if(await grappleContest(tx,'escape',actor,source,{escape:true}))await effect.delete();
  }else if(data.kind==='dash'){const e=economy(actor);e.dash++;await actor.setFlag(ID,'budget',e);}
  else if(data.kind==='disengage'&&actor.effects.some(e=>e.active&&e.getFlag(ID,'commonAction')==='disengage'&&
    e.getFlag(ID,'recipe')?.expiry===(readied?'currentEnd':'sourceEnd')&&e.getFlag(ID,'sourceTurn')===`${game.combat?.round}:${game.combat?.turn}`))return;
  else await actor.createEmbeddedDocuments('ActiveEffect',[{name:tx.name,img:data.kind==='dodge'?'icons/svg/shield.svg':'icons/svg/wingfoot.svg',type:'base',duration:{value:null,units:'rounds',expiry:data.kind==='dodge'?'sourceStart':readied?'currentEnd':'sourceEnd'},start:ActiveEffect.implementation.getEffectStart(),system:{origin:{actor:actor.uuid},changes:[]},flags:{[ID]:{managed:true,commonAction:data.kind,sourceActor:actor.uuid,sourceTurn:`${game.combat?.round}:${game.combat?.turn}`,recipe:{expiry:data.kind==='dodge'?'sourceStart':readied?'currentEnd':'sourceEnd'}}}}]);
}
