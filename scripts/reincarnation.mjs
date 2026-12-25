import {ID} from './rules.mjs';
import {guardSnapshot,capture,captureActor,fingerprint,turn,restore,isRestoring} from './state.mjs';
import {choose,roll,persist} from './interaction.mjs';
import {rpc,owner} from './transport.mjs';
import {wildChoice} from './wild-magic.mjs';
import {reconcileEffects} from './effects.mjs';
import {projectRaceReplacement} from './race-projection.mjs';

export const REINCARNATION_RACES=[
 [1,4,'0HCV4tnAruXvkOW5'],[5,13,'PCV8xvPzcqdfOgdu'],[14,21,'E747R1vxUBwfYSOK'],
 [22,25,'yI44T2O8TgasvzC0'],[26,34,'4yk9mAhophyyUtiC'],[35,42,'DGSjzizPAmuivEvA'],
 [43,46,'gH7M8KXjTs8llVX5'],[47,52,'dN2EyCcyVvPLEStI'],[53,56,'NQ1NjcSIRYQ1h8JT'],
 [57,60,'xTHzKvt5lo0fpjgN'],[61,68,'RgiBueLLMjODjj0D'],[69,76,'6wwc9sIktpoJgITX'],
 [77,96,'T7IvTR9pSpX2O6Gw'],[97,100,'qGFyeb9mgTnq5dxi']
].map(([min,max,id])=>({min,max,uuid:'Compendium.laaru-dnd5-hw.races.Item.'+id}));
export const reincarnationRace=value=>Number.isInteger(value)?REINCARNATION_RACES.find(r=>value>=r.min&&value<=r.max)?.uuid:undefined;
export function wildReincarnationEffect(actor){
 return actor.effects.find(e=>e.active&&e.getFlag(ID,'recipe')?.wildReincarnation&&game.time.worldTime-Number(e.getFlag(ID,'started'))<60);
}
function unchanged(tx,before,expectedTurn){
 if(turn()!==expectedTurn||fingerprint(capture(tx.scope))!==before){const error=new Error('Участники изменились во время выбора нового тела.');error.nativeFlowConflict=true;throw error;}
}
/** Only owner decisions cross the socket. The GM recreates the native draft
 * from trusted compendium documents and native advancement validation. */
export async function chooseReincarnationTraits({actor:uuid,race:source}){
 const actor=fromUuidSync(uuid);if(!actor?.isOwner||actor.type!=='character'||!REINCARNATION_RACES.some(r=>r.uuid===source))throw new Error('Нет доступа к выбору расовых особенностей.');
 const race=await fromUuid(source),draft=await projectRaceReplacement(actor,race,{interactive:true,sourceRules:'2014',requiredGrants:true});
 return draft?{inputs:draft.inputs}:null;
}
export async function resolveWildReincarnation(tx,actor){
 if(!wildReincarnationEffect(actor)||!actor.statuses.has('dead'))return false;
 // Death ends Rage/concentration-dependent features before the new body exists.
 // Otherwise immediate rebirth could conceal the death from their lifecycle.
 await reconcileEffects();const effect=wildReincarnationEffect(actor);if(!effect||!actor.statuses.has('dead'))return false;
 if(actor.type!=='character')throw new Error('Реинкарнации нужен родной лист персонажа с расовыми особенностями.');
 const key=`reincarnate:${actor.id}:${effect.id}`,before=guardSnapshot(tx),expectedTurn=turn();
 const willing=await choose(tx,key+':soul',actor,'Вернуться к жизни в новом теле?',[{id:'accept',name:'Душа свободна и согласна вернуться',img:actor.img},{id:'decline',name:'Остаться мёртвым'}]);unchanged(tx,before,expectedTurn);
 if(willing!=='accept'){await effect.delete();tx.results.push({name:actor.name,outcome:'Реинкарнация отклонена'});return false;}
 const sources=(await Promise.all(REINCARNATION_RACES.map(r=>fromUuid(r.uuid)))).filter(Boolean);
 const selected=await wildChoice(tx,key+':race',actor,'Мастер · Новая раса 2014',[{id:'random',name:'Бросить к100 по таблице Реинкарнации'},...sources.map(s=>({id:s.uuid,name:s.name,img:s.img}))],{gmOnly:true,required:true});unchanged(tx,before,expectedTurn);
 if(!selected)throw new Error('Выбор нового тела отменён.');
 const source=selected==='random'?reincarnationRace((await roll(tx,key+':table',{actor:actor.uuid,kind:'formula',formula:'1d100',label:'Реинкарнация · новая раса'}))[0].total):selected;
 const race=sources.find(s=>s.uuid===source);if(!race)throw new Error('Раса из таблицы Реинкарнации отсутствует в компендиуме.');
 tx.reincarnations??={};let input=tx.reincarnations[key];
 if(input?.source!==source){
  const response=await rpc(owner(actor),'reincarnation-traits',{actor:actor.uuid,race:source});unchanged(tx,before,expectedTurn);
  if(!response){await effect.delete();tx.results.push({name:actor.name,outcome:'Создание нового тела отменено'});return false;}
  input=tx.reincarnations[key]={source,inputs:response.inputs};
 }
 const draft=await projectRaceReplacement(actor,race,{sourceRules:'2014',requiredGrants:true,inputs:input.inputs});unchanged(tx,before,expectedTurn);
 if(!draft)throw new Error('dnd5e не завершил создание нового тела.');
 const data=draft.data,projected=new CONFIG.Actor.documentClass(data),snapshot=captureActor(actor);
 snapshot.data={system:data.system,flags:data.flags??{},items:data.items,effects:data.effects.filter(e=>e._id!==effect.id&&!(e.statuses??[]).some(s=>['dead','unconscious','stable'].includes(s)))};
 snapshot.data.system.attributes.hp.value=projected.system.attributes.hp.max;snapshot.data.system.attributes.hp.temp=0;
 snapshot.data.system.attributes.death.failure=0;snapshot.data.system.attributes.death.success=0;
 await restore([snapshot]);tx.results.push({name:actor.name,outcome:'Возвращён к жизни · '+race.name,reincarnated:true,race:source});await persist(tx);return true;
}

/** Native/manual death creates one ordinary journal event. Managed damage calls
 * the same resolver directly inside its already-running action queue. */
export function registerWildReincarnation({isGM,isExecuting,enqueue,run}){
 const pending=new Set();
 Hooks.on('createActiveEffect',(effect,options={})=>{
  const actor=effect.parent;if(!game.ready||!isGM()||isExecuting()||isRestoring()||options.nativeFlowRestore||actor?.documentName!=='Actor'||!effect.statuses.has('dead')||!wildReincarnationEffect(actor)||pending.has(actor.uuid))return;
  pending.add(actor.uuid);enqueue(()=>run(actor.uuid)).catch(console.error).finally(()=>pending.delete(actor.uuid));
 });
}
