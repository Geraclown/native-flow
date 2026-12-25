import {ID} from './rules.mjs';
import {guardSnapshot,actors,clone,incapacitated,onTurn,speed,remainingMovement,economy,canSpend,spend,capture,fingerprint,turn,isRestoring} from './state.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {tracksCost} from './state.mjs';
import {recordManagedSummon} from './summons.mjs';
import {isGM,gm,owner,rpc} from './transport.mjs';

const tokenOf=actor=>canvas.scene?.tokens.find(t=>t.actor?.uuid===actor?.uuid);
const sizes=['tiny','sm','med','lg','huge','grg'];
export const mountedState=actor=>actor?.getFlag(ID,'mounted');
export function mountFor(actor){const r=mountedState(actor),mount=r&&fromUuidSync(r.mount,{strict:false});return mount?.actor?mount:null;}
/** An independent rider teleport/push does not carry its mount. Native actions
 * settle this relation before recording their after-snapshot. */
export async function detachMovedRider(token,options={}){
 if(options.nativeFlowMountedFollow||options.nativeFlowMountTransition)return false;
 const mount=mountFor(token?.actor);if(!mount)return false;const size=mount.parent.grid.size,point={x:mount.x+(mount.width-token.width)*size/2,y:mount.y+(mount.height-token.height)*size/2,elevation:mount.elevation};
 if(['x','y','elevation'].every(k=>Math.abs(token[k]-point[k])<.1))return false;
 await token.actor.unsetFlag(ID,'mounted');await reconcileMounts();return true;
}
export function riderFor(mount){if(!mount?.uuid)return null;return actors().map(actor=>({actor,state:mountedState(actor),token:tokenOf(actor)})).find(r=>r.state?.mount===mount.uuid&&r.token);}
export function mountedTurnOwner(actor){
 const token=tokenOf(actor),r=riderFor(token);if(!r||r.state.mode!=='controlled'||incapacitated(r.actor))return null;
 return r.actor;
}
export function mountedActionAllowed(actor,cost,{common}={}){return cost!=='action'||!mountedTurnOwner(actor)||['dash','disengage','dodge'].includes(common);}
export function mountedMovementAllowed(token,path){return !mountFor(token.actor)||path.every(p=>p.teleport||CONFIG.Token.movement.actions[p.action]?.teleport||['displace','fall','catForce','nativeFlowForced'].includes(p.action));}
function rules(actor){const original=actor.system.details.originalClass,cls=actor.items.get(original)??Object.values(actor.classes??{})[0];return cls?.system.source?.rules??game.settings.get('dnd5e','rulesVersion')??'2024';}
function unchanged(tx,before,clock){if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const e=Error('Участники изменились во время выбора скакуна.');e.nativeFlowConflict=true;throw e;}}
function mountable(rider,mount){return mount.actor&&!mountFor(mount.actor)&&mount.id!==rider.id&&mount.parent.id===rider.parent.id&&!incapacitated(mount.actor)&&sizes.indexOf(mount.actor.system.traits.size)>sizes.indexOf(rider.actor.system.traits.size)&&distanceAt(rider,mount)<=convertRange(5)+.01&&!riderFor(mount);}
const mountMovementCost=actor=>{const factor=convertRange(1,actor.system.attributes.movement.units??'ft');return Math.floor(speed(actor)/factor/2)*factor;};
const mountTurnKey=()=>game.combat?.started?`${game.combat.id}:${game.combat.round}:${game.combat.combatant?.id}`:null;
export function mountAvailable(actor){const rider=tokenOf(actor);return !!rider&&(!!mountFor(actor)||canvas.scene.tokens.some(t=>mountable(rider,t)));}
export function mountReady(actor){return !incapacitated(actor)&&onTurn(actor)&&speed(actor)>0&&(!tracksCost(actor,'movement')||remainingMovement(actor)>=mountMovementCost(actor))&&!(rules(actor)==='2014'&&mountTurnKey()&&actor.getFlag(ID,'mountedThisTurn')===mountTurnKey());}
function spendMovement(actor,amount){if(!tracksCost(actor,'movement'))return;const budget=economy(actor);budget.movement+=amount;return actor.setFlag(ID,'budget',budget);}
function pointAllowed(rider,point,mount){
 if(!point||!['x','y','elevation'].every(k=>Number.isFinite(point[k])))return false;
 const size=canvas.scene.grid.size,w=rider.width*size,h=rider.height*size,rect=canvas.dimensions.sceneRect;
 if(!rect.contains(point.x,point.y)||!rect.contains(point.x+w-.01,point.y+h-.01)||distanceAt(mount,{...point,width:rider.width,height:rider.height})>convertRange(5)+.01)return false;
 return !canvas.scene.tokens.some(t=>t.actor&&t.id!==rider.id&&Math.abs(t.elevation-point.elevation)<canvas.scene.grid.distance&&point.x<t.x+t.width*size-.01&&point.x+w>t.x+.01&&point.y<t.y+t.height*size-.01&&point.y+h>t.y+.01);
}
export async function dismountPosition(tx,key,rider,mount){
 const before=guardSnapshot(tx),clock=turn();tx.destinations??={};
 let point=tx.destinations[key]??await rpc(owner(rider.actor),'maneuver-destination',{token:mount.uuid,maximum:convertRange(5)});unchanged(tx,before,clock);
 if(!pointAllowed(rider,point,mount))throw Error('Для спешивания выберите свободное место в пределах 5 футов от скакуна.');tx.destinations[key]=point;return point;
}
export async function performMount(tx,actor,{choose,move},data={}){
 const rider=tokenOf(actor),mount=mountFor(actor),edition=rules(actor);if(!rider||incapacitated(actor)||!onTurn(actor))throw Error('Сесть в седло или спешиться можно в свой ход при доступном перемещении.');
 const cost=mountMovementCost(actor);if(!cost||tracksCost(actor,'movement')&&remainingMovement(actor)<cost)throw Error('Для посадки или спешивания требуется половина скорости.');
 if(edition==='2014'&&mountTurnKey()&&actor.getFlag(ID,'mountedThisTurn')===mountTurnKey())throw Error('В правилах 2014 посадка или спешивание доступны один раз за перемещение в этот ход.');
 if(mount){
  if(data.position){tx.destinations??={};tx.destinations['mount:dismount']=data.position;}const point=await dismountPosition(tx,'mount:dismount',rider,mount);
  await actor.unsetFlag(ID,'mounted');await spendMovement(actor,cost);if(edition==='2014'&&mountTurnKey())await actor.setFlag(ID,'mountedThisTurn',mountTurnKey());
  await move(rider,[{...point,action:'nativeFlowForced'}],{nativeFlowMountResolved:true,animate:true},tx);await reconcileMounts();tx.results.push({name:actor.name,outcome:'Спешился',movement:cost});return;
 }
 const candidates=canvas.scene.tokens.filter(t=>mountable(rider,t)),before=guardSnapshot(tx),clock=turn();if(!candidates.length)throw Error('Рядом нет доступного существа подходящего размера.');
 const selected=data.mount??await choose(tx,'mount:target',actor,'Выбрать скакуна',candidates.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));unchanged(tx,before,clock);const target=candidates.find(t=>t.uuid===selected);if(!target||!mountable(rider,target))throw Error('Выбор скакуна отменён или стал недоступен.');
 const spirit=target.actor.getFlag(ID,'steed'),known=spirit?.owner===actor.uuid;
 if(!known){const confirmed=await rpc(gm(),'choose',{actor:actor.uuid,title:'Мастер · существо согласно и его тело подходит для верховой езды?',choices:[{id:'yes',name:'Да'},{id:'no',name:'Нет'}]});unchanged(tx,before,clock);if(confirmed!=='yes')throw Error('Существо не подходит для верховой езды.');}
 let mode=known&&spirit.edition==='2024'?'controlled':data.mode??await choose(tx,'mount:control',actor,'Управление скакуном',[{id:'controlled',name:'Управляемый · только рывок, отход и уклонение'},{id:'independent',name:'Независимый · свои действия и ход'}]);unchanged(tx,before,clock);
 if(!['controlled','independent'].includes(mode))throw Error('Выбор управления скакуном отменён.');
 if(mode==='controlled'&&!known){const trained=await rpc(gm(),'choose',{actor:actor.uuid,title:edition==='2014'?'Мастер · скакун обучен и допускает управление? Разумные самостоятельные существа действуют независимо.':'Мастер · скакун обучен принимать всадника и подчиняться управлению?',choices:[{id:'yes',name:'Да'},{id:'no',name:'Нет'}]});unchanged(tx,before,clock);if(trained!=='yes')throw Error('Этот скакун действует независимо.');}
 await actor.setFlag(ID,'mounted',{mount:target.uuid,actor:target.actor.uuid,mode,edition});await spendMovement(actor,cost);if(edition==='2014'&&mountTurnKey())await actor.setFlag(ID,'mountedThisTurn',mountTurnKey());
  const size=canvas.scene.grid.size;await move(rider,[{x:target.x+(target.width-rider.width)*size/2,y:target.y+(target.height-rider.height)*size/2,elevation:target.elevation,action:'nativeFlowForced'}],{nativeFlowMountResolved:true,nativeFlowMountTransition:true,animate:true},tx);await reconcileMounts();await recordManagedSummon(target);tx.results.push({name:actor.name,outcome:mode==='controlled'?'В седле · скакун управляемый':'В седле · скакун независимый',movement:cost});
}
/** Use the existing native companion-turn projection, without granting beast
 * class features or a second action bank to a controlled mount. */
export function orderMountedTurns(combat){
 for(const c of [...combat.turns]){const source=c.actor?.getFlag(ID,'steed'),ownerId=source?.edition==='2024'?source.owner:null;if(!ownerId||mountedTurnOwner(c.actor))continue;const parent=combat.turns.find(t=>t.actor?.uuid===ownerId);if(!parent)continue;const i=combat.turns.indexOf(c);combat.turns.splice(i,1);combat.turns.splice(combat.turns.indexOf(parent)+1,0,c);}return combat.turns;
}
let reconciling;
export async function reconcileMounts(){
 if(!isGM()||isRestoring())return;if(reconciling)return reconciling;
 reconciling=(async()=>{
  for(const actor of actors()){const r=mountedState(actor);if(r&&!fromUuidSync(r.mount,{strict:false}))await actor.unsetFlag(ID,'mounted');}
  for(const combat of game.combats){if(combat.scene?.id!==canvas.scene?.id)continue;const changes=[];
   for(const c of combat.combatants){const actor=c.actor,driver=actor&&mountedTurnOwner(actor),steed=actor?.getFlag(ID,'steed'),caster=steed?.edition==='2024'&&combat.combatants.find(t=>t.actor?.uuid===steed.owner),driverTurn=driver&&combat.combatants.find(t=>t.actor?.uuid===driver.uuid),prior=c.getFlag(ID,'mountedOwner');
    if(driverTurn){const update={_id:c.id};if(prior!==driver.uuid)update[`flags.${ID}.mountedOwner`]=driver.uuid;if(c.getFlag(ID,'companionOwner')!==driver.uuid)update[`flags.${ID}.companionOwner`]=driver.uuid;if(c.initiative!==driverTurn.initiative)update.initiative=driverTurn.initiative;if(Object.keys(update).length>1)changes.push(update);}
    else {const update={_id:c.id};if(prior){update[`flags.${ID}.-=mountedOwner`]=null;if(c.getFlag(ID,'companionOwner')===prior)update[`flags.${ID}.-=companionOwner`]=null;}if(caster&&c.initiative!==caster.initiative)update.initiative=caster.initiative;if(Object.keys(update).length>1)changes.push(update);}
   }
   const active=combat.combatant?.id;if(changes.length){await combat.updateEmbeddedDocuments('Combatant',changes,{turnEvents:false,nativeFlowMounted:true});combat.setupTurns();const index=combat.turns.findIndex(c=>c.id===active);if(index>=0&&combat.turn!==index)await combat.update({turn:index},{turnEvents:false,nativeFlowMounted:true});}
  }
 })();try{await reconciling;}finally{reconciling=null;}
}
/** Rider displacement is deliberate: no second movement cost or separate OA.
 * It still traverses the existing area event pipeline in the same journal. */
export async function followMountedRider(token,{move,tx,options={},path=[]}){
 const rider=riderFor(token);if(!rider)return;const size=token.parent.grid.size,point={x:token.x+(token.width-rider.token.width)*size/2,y:token.y+(token.height-rider.token.height)*size/2,elevation:token.elevation,action:'nativeFlowForced'};
 if(['x','y','elevation'].every(k=>Math.abs(rider.token[k]-point[k])<.01))return;
 const translated=path.length?path.map(p=>({...p,x:p.x+(token.width-rider.token.width)*size/2,y:p.y+(token.height-rider.token.height)*size/2,elevation:p.elevation??token.elevation,action:(p.teleport??CONFIG.Token.movement.actions[p.action]?.teleport)?'displace':'nativeFlowForced'})):[point];
  await move(rider.token,translated,{...options,nativeFlowMountResolved:true,nativeFlowMountedFollow:true,nativeFlowAreasResolved:true,animate:options.animate!==false},tx);
}
export const mountedOpportunityTarget=token=>{const r=riderFor(token);return r?.state.edition==='2014'?r.token:null;};
export function expandMountedScope(scope){const set=new Set(scope);for(const actor of actors()){const mount=mountFor(actor);if(!mount||!set.has(actor.uuid)&&!set.has(mount.actor.uuid))continue;set.add(actor.uuid);set.add(mount.actor.uuid);const owner=mount.getFlag(ID,'managedSummon')?.owner;if(owner)set.add(owner);}return [...set];}
export function mountedStatusEvents(){
 const events=[];
 for(const actor of actors()){const state=mountedState(actor),mount=mountFor(actor),rider=tokenOf(actor);if(!state||!mount||!rider)continue;const seen=state.proneSeen??{};
  if(mount.actor.statuses.has('prone')&&!seen.mount)events.push({actor,rider,mount,reason:'mount-prone'});
  else if(actor.statuses.has('prone')&&!seen.rider)events.push({actor,rider,mount,reason:'rider-prone'});
 }
 return events;
}
export async function resolveMountedFall(tx,event,{choose,roll,optionalBonus,automaticFailure,saveOptions,move}){
 const {actor,rider,mount,reason}=event,state=mountedState(actor);if(!state||state.mount!==mount.uuid)return;
 tx.mountFalls??=0;const key=`mounted:${++tx.mountFalls}:${actor.id}`;let falls=true,standing=false;
 if(reason==='mount-prone'&&state.edition==='2014'){
  if(canSpend(actor,'reaction')){const picked=await choose(tx,key+':reaction',actor,'Скакун сбит с ног',[{id:'dismount',name:'Спешиться на ноги · реакция'}]);if(picked==='dismount'){await spend(actor,'reaction');standing=true;}}
 }else {
   const rolls=await roll(tx,'save:'+key,{actor:actor.uuid,kind:'save',config:{ability:'dex',target:10,rolls:[{options:saveOptions(actor,rider)}]},label:'Удержаться в седле · Ловкость'}),result=await optionalBonus(tx,key,actor,rolls[0],'save');falls=automaticFailure(actor,'dex')||result.total<10;
  tx.results.push({name:actor.name,outcome:falls?'Потерял седло':'Удержался в седле',save:result.total});
 }
 if(!falls){await actor.setFlag(ID,'mounted',{...state,proneSeen:{mount:mount.actor.statuses.has('prone'),rider:actor.statuses.has('prone')}});return;}
 const point=await dismountPosition(tx,key+':landing',rider,mount);await actor.unsetFlag(ID,'mounted');
 await move(rider,[{...point,action:'nativeFlowForced'}],{nativeFlowMountResolved:true,animate:true},tx);if(!standing)await actor.toggleStatusEffect('prone',{active:true,nativeFlowInfusionChecked:true});
 await reconcileMounts();tx.turn=turn();tx.results.push({name:actor.name,outcome:standing?'Спешился на ноги · реакция':'Упал со скакуна'});
}
export async function settleMountedStatus(tx,api){
 for(const actor of actors())if(tx.scope.includes(actor.uuid)){const token=tokenOf(actor);if(token)await detachMovedRider(token);}
 for(const event of mountedStatusEvents())if(tx.scope.includes(event.actor.uuid))await resolveMountedFall(tx,event,api);
 for(const actor of actors()){if(!tx.scope.includes(actor.uuid))continue;const state=mountedState(actor),mount=mountFor(actor);if(!state?.proneSeen||!mount)continue;const seen={mount:mount.actor.statuses.has('prone'),rider:actor.statuses.has('prone')};if(JSON.stringify(state.proneSeen)!==JSON.stringify(seen))await actor.setFlag(ID,'mounted',{...state,proneSeen:seen});}
}
export function registerMountedNative({enqueue,isExecuting,run}){
 let scheduled=false;
 const changed=()=>{if(!game.ready||!isGM()||isRestoring()||isExecuting()||scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;enqueue(async()=>{if(mountedStatusEvents().length)await run();await reconcileMounts();}).catch(error=>{console.error(error);ui.notifications.error(error.message);});});};
 for(const hook of ['createActiveEffect','updateActiveEffect','deleteActiveEffect','updateActor'])Hooks.on(hook,changed);
}
