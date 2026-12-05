import {ID} from './rules.mjs';
import {identifier,edition,castsSpell} from './library.mjs';
import {clone,canSpend,spend,incapacitated,combatFor,turn,capture,fingerprint} from './state.mjs';
import {setManagedSummonPocket,recordManagedSummon,syncManagedSummons,managedSummonOwnerUuid} from './summons.mjs';
import {validateNativeSummonPositions} from './native-summons.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {validateSlowAttack,recordAttackAttempt} from './slow.mjs';
import {isGM,gm} from './transport.mjs';
import {validateWarlockUsage} from './warlock-data.mjs';

const sourceToken=actor=>canvas.scene.tokens.find(t=>t.actor?.uuid===actor.uuid);
export const isFamiliarSpell=item=>identifier(item)==='find-familiar';
export const familiarFeature=(actor,id)=>actor.items.find(i=>{
 if(identifier(i)!==id||edition(i)!=='2014'||i.getFlag(ID,'formStored'))return false;
 if(id==='pact-of-the-chain'&&Number(actor.classes?.warlock?.system.levels??0)<3)return false;
 try{validateWarlockUsage({item:i,actor});return true;}catch{return false;}
});
export function activeFamiliar(actor){
 const effect=actor?.effects.find(e=>e.getFlag(ID,'familiar')&&e.active);if(!effect)return null;
 const rule=effect.getFlag(ID,'recipe').summon,record=rule.tokens.find(r=>!r.deleted);if(!record)return null;
 const scene=game.scenes.get(rule.scene),token=scene?.tokens.get(record.token._id);return {effect,rule,record,scene,token,actor:token?.actor,pocket:!!record.pocket};
}
export function familiarOwner(actor){
 const owner=managedSummonOwnerUuid(actor)&&fromUuidSync(managedSummonOwnerUuid(actor),{strict:false}),f=owner&&activeFamiliar(owner);return f?.token?.actor.uuid===actor.uuid?owner:null;
}
const chainForms=[
 ['nfChainYeTA9VxMZ','Бес / Imp','Compendium.laaru-dnd5-hw.monsters.Actor.YeTA9VxMZh9Ms2FB'],
 ['nfChainOhcv5MnrZ','Квазит / Quasit','Compendium.laaru-dnd5-hw.monsters.Actor.Ohcv5MnrZd4PQ9RM'],
 ['nfChaingIraHAm1y','Псевдодракон / Pseudodragon','Compendium.laaru-dnd5-hw.monsters.Actor.gIraHAm1yxg2nZhk'],
 ['nfChainKVl6ytsJK','Спрайт / Sprite','Compendium.laaru-dnd5-hw.monsters.Actor.KVl6ytsJK2DDV0Ii']
];
/** Preserve every authored base form and append exact native Pact Chain actors. */
export function familiarActivity(a){
 if(!isFamiliarSpell(a.item)||a.type!=='summon')return a;
 const profiles=clone(a.profiles.toObject?.()??Array.from(a.profiles,p=>p.toObject?.()??p));
 if(familiarFeature(a.actor,'pact-of-the-chain'))for(const[_id,name,uuid]of chainForms)if(!profiles.some(p=>p.uuid===uuid))profiles.push({_id,name,uuid,count:'1',level:{min:null,max:null},types:[]});
 const patch={[`system.activities.${a.id}.profiles`]:profiles,[`system.activities.${a.id}.match.disposition`]:true};
 if(familiarFeature(a.actor,'investment-of-chain-master'))patch[`system.activities.${a.id}.match.saves`]=true;
 return a.item.clone(patch,{keepId:true}).system.activities.get(a.id);
}
export async function beginFamiliarSummon(activity,tx,api){
 if(!isFamiliarSpell(activity.item))return;
 for(const effect of activity.actor.effects.filter(e=>e.getFlag(ID,'familiar')))await effect.delete();
 await syncManagedSummons();
 if(familiarFeature(activity.actor,'investment-of-chain-master')){
  const choice=await api.choose(tx,'familiar-speed',activity.actor,'Дар мастера цепи',[{id:'fly',name:'Скорость полёта 40 футов'},{id:'swim',name:'Скорость плавания 40 футов'}]);if(!['fly','swim'].includes(choice))throw Error('Выберите скорость фамильяра.');tx.familiarSpeed=choice;
 }
}
export async function finishFamiliarSummon(activity,tx,effect,tokens){
 if(!isFamiliarSpell(activity.item))return;
 if(tokens.length!==1)throw Error('Одновременно может существовать только один фамильяр.');
 const token=tokens[0];await effect.setFlag(ID,'familiar',{edition:edition(activity.item),source:activity.uuid});
 if(tx.familiarSpeed){
  await token.actor.createEmbeddedDocuments('ActiveEffect',[{name:'Дар мастера цепи',img:activity.item.img,type:'base',transfer:false,system:{changes:[{_id:'nfFamSpeed000001',key:`system.attributes.movement.speeds.${tx.familiarSpeed}`,value:'40',type:'upgrade',phase:'initial'}]},flags:{[ID]:{familiarInvestment:true}}}]);
  for(const item of token.actor.items.filter(i=>i.type==='weapon'))if(!item.system.properties.has('mgc'))await item.update({'system.properties':[...item.system.properties,'mgc']});
 }
 await recordManagedSummon(token);
 await activity.actor.createEmbeddedDocuments('Item',[{name:'Фамильяр · команды',img:activity.item.img,type:'feat',system:{identifier:'native-flow-familiar-control',activities:{nfFamiliarAction:{_id:'nfFamiliarAction',type:'utility',activation:{type:'special'},consumption:{targets:[],spellSlot:false},target:{affects:{type:'self'},template:{}},range:{units:'self'}}}},flags:{[ID]:{mechanics:{familiarControl:true,cost:'special'},grantedByEffect:effect.uuid},dnd5e:{dependentOn:effect.uuid}}}]);
}
export function familiarInRange(actor,feet=100){
 const f=activeFamiliar(actor),caster=sourceToken(actor);if(!f?.token||f.pocket||!caster||f.scene.id!==canvas.scene.id||incapacitated(f.actor))return null;
 return distanceAt(caster,f.token)<=convertRange(feet)+.01?f:null;
}
export const familiarVisionRange=actor=>familiarFeature(actor,'voice-of-chain-master')?Infinity:100;
export function canFamiliarAttack(activity){
 const owner=familiarOwner(activity.actor);if(!owner)return false;
 if(activity.type!=='attack')return true; // Find Familiar forbids attacks, not all non-attack abilities.
 return activity.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.familiarAttackCommand===owner.uuid);
}
export async function useFamiliarControl(tx,a,{choose,rpc,owner,recordAction,stage,consume}){
 if(!a.item.getFlag(ID,'mechanics')?.familiarControl)return false;
 const f=activeFamiliar(a.actor);if(!f)throw Error('Фамильяр исчез. Нужно снова сотворить Поиск фамильяра.');
 const modern=f.effect.getFlag(ID,'familiar').edition==='2024',range=familiarVisionRange(a.actor),near=f.token&&!incapacitated(f.actor)&&(!Number.isFinite(range)&&sameFamiliarPlane(canvas.scene,f.scene)!==false||familiarInRange(a.actor,range)),choices=[{id:'dismiss',name:'Отпустить навсегда · действие'}];
 if(f.pocket)choices.unshift({id:'return',name:'Вернуть в пределах 30 футов · действие'});
 else {choices.unshift({id:'pocket',name:'Временно отпустить · действие'});if(near)choices.push({id:'senses',name:`Смотреть и слышать через фамильяра · ${modern?'бонусное действие':'действие'}`});if(f.scene.id===canvas.scene.id&&familiarFeature(a.actor,'pact-of-the-chain')&&canSpend(f.actor,'reaction'))choices.push({id:'chain-attack',name:'Атака фамильяра · заменить одну свою атаку'});if(familiarFeature(a.actor,'investment-of-chain-master'))choices.push({id:'invest-command',name:'Приказать атаковать в свой ход · бонусное действие'});}
 const choice=await choose(tx,'familiar-command',a.actor,'Фамильяр',choices);if(!choice)return true;
 if(!choices.some(c=>c.id===choice))throw Error('Недопустимая команда фамильяру.');
 const cost=choice==='invest-command'||choice==='senses'&&modern?'bonus':'action',attack=choice==='chain-attack';if(!canSpend(a.actor,cost,{attack,magic:modern&&!attack}))throw Error('Для этой команды не осталось подходящего действия.');
 if(attack)validateSlowAttack({actor:a.actor,type:'attack'});
 if(choice==='senses'&&sameFamiliarPlane(canvas.scene,f.scene)===null){
  const key='familiar-plane',before=fingerprint(capture(tx.scope)),clock=turn(),answer=tx.choices[key]??await rpc(gm(),'choose',{actor:a.actor.uuid,title:'Голос мастера цепи · планы существования',choices:[{id:'same',name:'Заклинатель и фамильяр на одном плане'},{id:'different',name:'Они на разных планах'}]});
  if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const error=Error('Участники изменились во время проверки связи фамильяра.');error.nativeFlowConflict=true;throw error;}tx.choices[key]=answer;
  if(answer!=='same')throw Error('Голос мастера цепи действует только на одном плане существования.');
 }
 let destination;
 if(choice==='return'){
  const caster=sourceToken(a.actor),before=fingerprint(capture(tx.scope)),clock=turn();destination=tx.position??await rpc(owner(a.actor),'maneuver-destination',{token:caster.uuid,maximum:convertRange(30)});
  if(!destination)throw Error('Возвращение фамильяра отменено.');if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const error=Error('Участник или ход изменился во время выбора места фамильяра.');error.nativeFlowConflict=true;throw error;}
  const source=fromUuidSync(f.effect.getFlag(ID,'source'),{strict:false}),original=source?.system.activities.find(x=>x.type==='summon');if(!original)throw Error('Исходное заклинание фамильяра недоступно.');
  const activity=original.item.clone({[`system.activities.${original.id}.range`]:{override:true,units:'ft',value:30}},{keepId:true}).system.activities.get(original.id),template=game.actors.get(f.record.template);
  validateNativeSummonPositions(activity,template,[destination],1,null,{range:convertRange(30),unoccupied:true,clearPath:true});
 }
 await spend(a.actor,cost,{attack,magic:modern&&!attack});recordAction(tx,a.actor,cost);if(attack)await recordAttackAttempt({actor:a.actor,type:'attack'});
 if(choice==='dismiss')await f.effect.delete();
 else if(choice==='pocket')await setManagedSummonPocket(f.effect,f.record.token._id,{pocket:true});
 else if(choice==='return')await setManagedSummonPocket(f.effect,f.record.token._id,{pocket:false,position:destination});
 else if(choice==='senses'){
  for(const old of a.actor.effects.filter(e=>e.getFlag(ID,'recipe')?.familiarSenses))await old.delete();
  const combat=combatFor(a.actor),[effect]=await a.actor.createEmbeddedDocuments('ActiveEffect',[{name:'Чувства фамильяра',img:a.item.img,type:'base',transfer:false,statuses:modern?[]:['blinded','deafened'],start:ActiveEffect.implementation.getEffectStart(),duration:{value:null,units:'',expiry:null},system:{changes:[]},flags:{[ID]:{managed:true,source:a.item.uuid,sourceActor:a.actor.uuid,sourceTurn:combat?`${combat.round}:${combat.turn}`:null,started:game.time.worldTime,seconds:combat?null:6,recipe:{expiry:'sourceStart',familiarSenses:f.effect.uuid}},dnd5e:{dependentOn:f.effect.uuid}}}]);
  await rpc(owner(a.actor),'familiar-view',{actor:a.actor.uuid,effect:effect.uuid,token:f.token.uuid});
 }else if(choice==='invest-command')await f.actor.createEmbeddedDocuments('ActiveEffect',[{name:'Приказ атаковать',img:a.item.img,type:'base',transfer:false,start:ActiveEffect.implementation.getEffectStart(),duration:{value:null,units:'',expiry:null},system:{changes:[]},flags:{[ID]:{managed:true,source:a.item.uuid,sourceActor:a.actor.uuid,started:game.time.worldTime,seconds:combatFor(a.actor)?null:6,sourceTurn:`${game.combat?.round}:${game.combat?.turn}`,recipe:{expiry:'sourceStart',familiarAttackCommand:a.actor.uuid}}}}]);
 else if(choice==='chain-attack'){
  const attacks=f.actor.items.contents.flatMap(i=>i.system.activities.contents).filter(x=>x.type==='attack'),targets=canvas.scene.tokens.filter(t=>t.actor&&t.id!==f.token.id),targetId=await choose(tx,'familiar-attack-target',a.actor,'Цель атаки фамильяра',targets.map(t=>({id:t.uuid,name:t.name,img:t.texture.src}))),target=targets.find(t=>t.uuid===targetId);if(!target)throw Error('Цель атаки не выбрана.');
  const attackId=attacks.length===1?attacks[0].uuid:await choose(tx,'familiar-attack-weapon',a.actor,'Атака фамильяра',attacks.map(x=>({id:x.uuid,name:x.item.name,img:x.item.img}))),weapon=attacks.find(x=>x.uuid===attackId);if(!weapon)throw Error('Атака не выбрана.');
  const {validateRange}=await import('./conditions.mjs');validateRange(weapon,[target]);const used=await consume(weapon,{consume:{action:false}});await spend(f.actor,'reaction');recordAction(tx,f.actor,'reaction');await stage(tx,used.activity,[target],'familiar:attack');
 }
 await syncManagedSummons();tx.results.push({name:a.actor.name,outcome:choices.find(c=>c.id===choice).name});return true;
}
export async function familiarView({actor,effect,token}){
 const caster=fromUuidSync(actor,{strict:false}),link=fromUuidSync(effect,{strict:false}),f=activeFamiliar(caster);if(!caster?.isOwner||!link?.active||link.parent.uuid!==actor||f?.token?.uuid!==token)throw Error('Нет доступа к чувствам фамильяра.');
 views.set(effect,{actor,scene:canvas.scene.id});if(canvas.scene.id!==f.scene.id)await f.scene.view();f.token.object?.control({releaseOthers:true});await canvas.animatePan({x:f.token.object.center.x,y:f.token.object.center.y});return true;
}

/** Deliver a native touch activity from its real familiar. Spell statistics,
 * slots, concentration and the casting actor remain unchanged. */
export function prepareFamiliarTouch(a,targets,requested=false){
 const remembered=a.item.getFlag(ID,'familiarDelivery');
 if(!castsSpell(a)||a.range.units!=='touch'){if(requested||remembered)throw Error('Фамильяр передаёт только заклинания с дальностью «касание».');return a;}
 const caster=sourceToken(a.actor),outside=targets.some(t=>!caster||distanceAt(caster,t)>convertRange(5)+.01);
 if(!requested&&!remembered&&!outside)return a;
 const f=familiarInRange(a.actor);if(!f){if(requested||remembered)throw Error('Фамильяр должен находиться в пределах 100 футов от заклинателя.');return a;}
 if(!canSpend(f.actor,'reaction'))throw Error('У фамильяра нет реакции для передачи заклинания.');
 if(targets.some(t=>distanceAt(f.token,t)>convertRange(5)+.01)){if(!requested&&!remembered)return a;throw Error('Цель должна быть в пределах касания фамильяра.');}
 return a.item.clone({[`flags.${ID}.familiarDelivery`]:{token:f.token.uuid,owner:a.actor.uuid}},{keepId:true}).system.activities.get(a.id);
}
export function familiarDeliveryToken(a){
 const link=a.item.getFlag(ID,'familiarDelivery');if(!link)return null;
 const f=familiarInRange(a.actor);if(!f||link.owner!==a.actor.uuid||link.token!==f.token.uuid||a.range.units!=='touch'||!castsSpell(a))throw Error('Фамильяр больше не может передать это заклинание.');return f.token;
}
export async function payFamiliarTouch(tx,a,targets,{recordAction}){
 if(!a.item.getFlag(ID,'familiarDelivery'))return;
 const token=familiarDeliveryToken(a);if(!canSpend(token.actor,'reaction')||targets.some(t=>distanceAt(token,t)>convertRange(5)+.01))throw Error('Реакция или цель касания фамильяра недоступна.');
 await spend(token.actor,'reaction');recordAction(tx,token.actor,'reaction');
}
export async function familiarResistance(tx,key,target,{choose,recordAction}){
 const caster=familiarOwner(target.actor),feature=caster&&familiarFeature(caster,'investment-of-chain-master');
 if(!feature||!canSpend(caster,'reaction'))return false;
 const selected=await choose(tx,`familiar-resistance:${key}`,caster,feature.name,[{id:feature.uuid,name:'Сопротивление этому урону · реакция',img:feature.img}]);if(!selected)return false;if(selected!==feature.uuid)throw Error('Недопустимый выбор защиты фамильяра.');
 await spend(caster,'reaction');recordAction(tx,caster,'reaction');return true;
}
const views=new Map();let reconciling;
function sameFamiliarPlane(a,b){if(a?.id===b?.id)return true;const left=a?.getFlag(ID,'plane'),right=b?.getFlag(ID,'plane');return left&&right?left===right:null;}
export async function draftFamiliarTouch(a,options,{rpc,owner}){
 if(options.familiarTouch!==undefined)return options.familiarTouch===true;
 if(options.targetUuids||options.targetTokens||options.targeting==='existing'||!castsSpell(a)||a.range.units!=='touch')return false;
 const f=familiarInRange(a.actor);if(!f||!canSpend(f.actor,'reaction'))return false;
 const choice=await rpc(owner(a.actor),'choose',{actor:a.actor.uuid,title:'Откуда передать касание?',choices:[{id:'caster',name:a.actor.name,img:a.actor.img,detail:'Касание заклинателя'},{id:'familiar',name:f.token.name,img:f.token.texture.src,detail:'Касание фамильяра · его реакция'}]});
 if(choice==null)return null;if(!['caster','familiar'].includes(choice))throw Error('Недопустимый источник касания.');return choice==='familiar';
}
export async function syncFamiliarSenses(){
 if(!isGM())return;if(reconciling)return reconciling;
 reconciling=(async()=>{const owners=[...new Map([...game.actors,...game.scenes.contents.flatMap(s=>s.tokens.map(t=>t.actor))].filter(Boolean).map(a=>[a.uuid,a])).values()];for(const actor of owners)for(const e of actor.effects.filter(e=>e.getFlag(ID,'recipe')?.familiarSenses)){const f=activeFamiliar(actor),limit=familiarVisionRange(actor);if(!f?.token||f.pocket||incapacitated(f.actor)||Number.isFinite(limit)&&!familiarInRange(actor,limit))await e.delete();}})();try{await reconciling;}finally{reconciling=null;}
}
export function registerFamiliar(){
 Hooks.on('moveToken',()=>void syncFamiliarSenses());Hooks.on('deleteToken',()=>void syncFamiliarSenses());
 Hooks.on('deleteActiveEffect',effect=>{const view=views.get(effect.uuid);if(view){views.delete(effect.uuid);void(async()=>{const actor=fromUuidSync(view.actor,{strict:false}),scene=game.scenes.get(view.scene);if(scene&&canvas.scene.id!==scene.id)await scene.view();const token=canvas.scene.tokens.find(t=>t.actor?.uuid===actor?.uuid);token?.object?.control({releaseOthers:true});})();}if(effect.getFlag(ID,'familiar'))void syncFamiliarSenses();});
}
