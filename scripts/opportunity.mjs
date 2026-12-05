import {mountedOpportunityTarget} from './mounted.mjs';
import {nonCreatureSpellObject} from './spell-objects.mjs';
import {effectSightRange} from './conditions.mjs';
/** Native Flow movement reactions. Foundry documents/UI/socket only.
 * Combat execution is injected so the rules are independent of the roll engine.
 */
import {beginSurfacePath,endSurfacePath} from './monk-movement.mjs';
import {managedJumpRules,rogueJumpAllowed} from './rogue.mjs';
import {ID,escapeHTML} from './rules.mjs';
import {mechanicIdentifier} from './compatibility.mjs';
import {combatantOnScene} from './state.mjs';
let runtime,queue=Promise.resolve();
const requests=new Map(),moving=new Set(),processing=new Set(),mountedAttempts=new Map();
const channel=`module.${ID}`;
const incapacitated=actor=>!actor||['incapacitated','unconscious','stunned','paralyzed','petrified','dead'].some(s=>actor.statuses.has(s))||
  (actor.system.attributes.hp.max>0&&actor.system.attributes.hp.value<=0);
const position=t=>({x:t.x,y:t.y,elevation:t.elevation??0,width:t.width,height:t.height,depth:t.depth??1,level:t.level});
const samePosition=(a,b)=>['x','y','elevation'].every(k=>Math.abs((a[k]??0)-(b[k]??0))<.1);
const turnKey=()=>`${game.combat?.id}:${game.combat?.round}:${game.combat?.turn}`;
const activeGM=()=>game.users.activeGM;
const isGM=()=>game.user.id===activeGM()?.id;
const inCombat=token=>game.combat?.started&&game.combat.combatants.some(c=>c.tokenId===token.id&&combatantOnScene(c,token.parent));
const noOpportunity=actor=>actor.statuses.has('disengage')||actor.effects.some(e=>e.active&&
  (e.getFlag(ID,'commonAction')==='disengage'||e.getFlag(ID,'opportunity.prevent')===true));
const involuntary=point=>point.teleport||['displace','catForce','fall'].includes(point.action)||CONFIG.Token.movement.actions[point.action]?.teleport;

export function meleeActivities(actor){
  if(nonCreatureSpellObject(actor))return [];
  return actor.items.contents.flatMap(item=>[...item.system.activities??[]]).filter(a=>{
    if(a.type!=='attack'||a.attack?.type?.value!=='melee'||a.attack?.type?.classification==='spell'||a.item.type==='spell')return false;
    if(a.canUse===false)return false;
    const item=a.item;
    return item.type!=='weapon'||actor.type==='npc'||item.system.equipped||item.system.type?.value==='natural'||mechanicIdentifier(item)==='unarmed-strike';
  });
}
export function convertRange(value,units='ft',scene=canvas.scene){
  const target=/^(m|м|meters?|metres?|метр(?:а|ов|ы)?)$/i.test(scene.grid.units??'')?'m':'ft';
  return Number(value)*(CONFIG.DND5E.movementUnits[units]?.conversion??1)/CONFIG.DND5E.movementUnits[target].conversion;
}
export function reach(activity){
  const value=activity.range?.units==='touch'?5:Number(activity.range?.value)||Number(activity.item.system.range?.reach)||5;
  return convertRange(value,activity.range?.units==='touch'?'ft':activity.range?.units);
}

/** Closest occupied cell centers, using the scene's own diagonal rules. */
export function distanceAt(a,b,scene=canvas.scene){
  const grid=scene.grid,size=scene.grid.size;
  const inner=t=>({left:t.x+Math.min(t.width,1)*size/2,right:t.x+(t.width-Math.min(t.width,1)/2)*size,
    top:t.y+Math.min(t.height,1)*size/2,bottom:t.y+(t.height-Math.min(t.height,1)/2)*size});
  const aa=inner(a),bb=inner(b),clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const pa={x:clamp((bb.left+bb.right)/2,aa.left,aa.right),y:clamp((bb.top+bb.bottom)/2,aa.top,aa.bottom)};
  const pb={x:clamp(pa.x,bb.left,bb.right),y:clamp(pa.y,bb.top,bb.bottom)};
  const unit=scene.grid.distance,da=a.depth??1,db=b.depth??1;
  const za=[a.elevation??0,(a.elevation??0)+Math.max(0,da-1)*unit];
  const zb=[b.elevation??0,(b.elevation??0)+Math.max(0,db-1)*unit];
  pa.elevation=clamp((zb[0]+zb[1])/2,...za);pb.elevation=clamp(pa.elevation,...zb);
  return grid.measurePath([pa,pb]).distance;
}

function sees(source,target,at){
  const actor=source.actor,senses=actor.system.attributes.senses,dist=distanceAt(source,at);
  const blind=convertRange(Number(senses.blindsight??senses.ranges?.blindsight)||0,senses.units??'ft'),trueSight=convertRange(Number(senses.truesight??senses.ranges?.truesight)||0,senses.units??'ft'),invisibleRange=convertRange(effectSightRange(actor));
  if(actor.statuses.has('blinded')&&!(blind>0&&blind>=dist))return false;
  if(target.actor.statuses.has('invisible')&&![blind,trueSight,invisibleRange].some(range=>range>0&&range>=dist))return false;
  if(target.hidden)return false;
  const size=canvas.scene.grid.size;
  const a={x:source.x+source.width*size/2,y:source.y+source.height*size/2};
  const b={x:at.x+at.width*size/2,y:at.y+at.height*size/2};
  return !CONFIG.Canvas.polygonBackends.sight.testCollision(a,b,{type:'sight',mode:'any'});
}

function interpolate(a,b,t){return {...a,...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,elevation:(a.elevation??0)+((b.elevation??0)-(a.elevation??0))*t};}

/** Finds even an enter-and-exit crossing within one long drag. */
export function firstExit(source,target,path,weaponReach,enter=false){
  let start=position(target);
  for(let index=0;index<path.length;index++){
    const end={...start,...path[index]};
    if(enter?!end.teleport&&(end.action==='displace'||!CONFIG.Token.movement.actions[end.action]?.teleport):!involuntary(end)){
      const steps=Math.max(1,Math.ceil(Math.max(Math.hypot(end.x-start.x,end.y-start.y)/(canvas.scene.grid.size/3),
        Math.abs(end.elevation-start.elevation)/(canvas.scene.grid.distance/3))));
      let previous=start,previousT=0;
      for(let n=1;n<=steps;n++){
        const t=n/steps,next=interpolate(start,end,t);
        if(enter?distanceAt(source,previous)>weaponReach+.001&&distanceAt(source,next)<=weaponReach+.001:distanceAt(source,previous)<=weaponReach+.001&&distanceAt(source,next)>weaponReach+.001){
          let lo=previousT,hi=t;
          for(let j=0;j<15;j++){const mid=(lo+hi)/2,inside=distanceAt(source,interpolate(start,end,mid))<=weaponReach+.001;if(enter?!inside:inside)lo=mid;else hi=mid;}
          const crossingT=enter?hi:lo,boundary=interpolate(start,end,crossingT);
          if(sees(source,target,boundary))return {index,t:crossingT,boundary};
        }
        previous=next;previousT=t;
      }
    }
    start=end;
  }
  return null;
}

export function opportunities(token,path,ignored=new Set()){
  if(!inCombat(token)||incapacitated(token.actor)&&!path.every(involuntary))return [];
  const results=[];
  for(const enemy of token.parent.tokens){
    if(enemy.id===token.id||enemy.disposition*token.disposition!==-1||!inCombat(enemy)||incapacitated(enemy.actor)||!runtime.reactionAvailable(enemy.actor))continue;
    for(const activity of meleeActivities(enemy.actor)){
      const key=`${enemy.id}:${activity.uuid}`;
      if(!ignored.has(key)&&!noOpportunity(token.actor)&&!enemy.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.noOpportunity)){
        const exit=firstExit(enemy,token,path,reach(activity));const flyby=exit&&token.actor.getFlag(ID,'primalBeast')?.form==='sky'&&(path[exit.index]?.action??token.movementAction)==='fly';if(exit&&!flyby)results.push({enemy,activity,key,...exit});
      }
      if(activity.item.type!=='weapon'||mechanicIdentifier(activity.item)==='unarmed-strike'||!activity.item.system.equipped)continue;
      for(const reaction of runtime.movementReactions?.(enemy.actor)??[]){
        const key=`${enemy.id}:${reaction.uuid}:${activity.uuid}`;if(ignored.has(key))continue;
        const entry=firstExit(enemy,token,path,reach(activity),true);
        if(entry)results.push({enemy,activity:reaction,weapon:activity,key,kind:'brace',...entry});
      }
    }
  }
  return results.sort((a,b)=>a.index-b.index||a.t-b.t||a.enemy.id.localeCompare(b.enemy.id));
}

function controller(actor){
  const players=game.users.filter(u=>u.active&&!u.isGM&&actor.testUserPermission(u,'OWNER'));
  return players.find(u=>u.character?.uuid===actor.uuid)??players[0]??activeGM();
}

function send(to,type,data,id){
  const packet={nativeFlowOpportunity:1,to,type,data,id};
  if(to===game.user.id)queueMicrotask(()=>receive(packet,game.user.id));
  else game.socket.emit(channel,packet);
}
function rpc(user,type,data,timeout=180000){
  const id=foundry.utils.randomID();
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{requests.delete(id);reject(new Error('Время ожидания реакции истекло; перемещение остановлено.'));},timeout);
    requests.set(id,{user:user.id,resolve,reject,timer});send(user.id,type,data,id);
  });
}

async function choose(data){
  const actor=fromUuidSync(data.actorUuid);
  if(!actor?.isOwner||!runtime.reactionAvailable(actor)||incapacitated(actor))return null;
  const choices=data.choices.filter(c=>fromUuidSync(c.activity)?.actor?.uuid===actor.uuid);
  if(!choices.length)return null;
  return runtime.choose({actor:actor.uuid,title:`Реакция на перемещение · ${data.targetName}`,choices:choices.map(c=>{const a=fromUuidSync(c.activity);return {id:c.key,name:a.item.name,img:a.item.img,detail:c.kind==='brace'?'Готовность · вход в досягаемость · реакция и кость превосходства':`Атака по возможности · реакция${c.targetName?' · '+c.targetName:''}`};})});
}

async function receive(packet,senderId){
  if(packet?.nativeFlowOpportunity!==1||packet.to!==game.user.id)return;
  const user=game.users.get(senderId);if(!user)return;
  if(packet.type==='response'){
    const pending=requests.get(packet.id);if(!pending||pending.user!==senderId)return;
    clearTimeout(pending.timer);requests.delete(packet.id);
    if(packet.data.error)pending.reject(new Error(packet.data.error));else pending.resolve(packet.data.result);
    return;
  }
  try{
    let result;
    if(packet.type==='movement'){
      if(!isGM())return;
      const run=()=>resolveMovement(packet.data,user);
      const task=queue.then(run,run);queue=task.catch(()=>{});result=await task;
    }else{
      if(senderId!==activeGM()?.id)return;
      if(packet.type==='choose')result=await choose(packet.data);
      else if(packet.type==='attack'){
        const activity=fromUuidSync(packet.data.activity),target=fromUuidSync(packet.data.target);
        if(!activity?.actor?.isOwner||!target||incapacitated(activity.actor)||!runtime.reactionAvailable(activity.actor))throw new Error('Реакция больше недоступна.');
        result=await runtime.attack(activity.uuid,target.uuid,packet.data.mountedAttempt,!!packet.data.opportunity);
      }else return;
    }
    send(senderId,'response',{result},packet.id);
  }catch(error){console.error('Native Flow | opportunity',error);send(senderId,'response',{error:error.message},packet.id);}
}

import {withMovement,recordOpportunity} from './movement-undo.mjs';
async function resolveMovement(data,user){
  const token=fromUuidSync(data.tokenUuid);
  if(token?.actor?.getFlag(ID,'banishment')?.scene===token?.parent.id&&!!token?.actor?.getFlag(ID,'banishment'))throw new Error('Изгнанное существо отсутствует на этой сцене.');
  if(!token||token.documentName!=='Token'||!token.actor?.testUserPermission(user,'OWNER')||!inCombat(token)||token.parent.id!==canvas.scene?.id)throw new Error('Перемещение недоступно в текущем бою.');
  if(!samePosition(token,data.origin)||turnKey()!==data.turn)throw new Error('Положение токена или ход уже изменились. Повторите перемещение.');
  if(processing.has(token.uuid))throw new Error('Предыдущее перемещение ещё не завершено.');
  if(!Array.isArray(data.path)||!data.path.length||data.path.length>500||data.path.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.elevation??0)))throw new Error('Некорректный путь.');
  if(managedJumpRules(token.actor)&&!rogueJumpAllowed(token,{passed:{waypoints:data.path}}))throw Error('Прыжок превышает доступную дистанцию или высоту.');
  return withMovement(token,data.path,async pathId=>{
  processing.add(token.uuid);beginSurfacePath(token);
  const ignored=new Set();let path=data.path;
  const move=async points=>(runtime.move??((token,path,options)=>token.move(path,options)))(token,points,{nativeFlowPathId:pathId,nativeFlowOpportunityResolved:true,nativeFlowJumpValidated:true,animate:data.animate!==false,showRuler:false});
  try{
    for(let step=0;step<100;step++){
      if(turnKey()!==data.turn||incapacitated(token.actor)&&!path.every(involuntary))return {stopped:true};
      const matches=opportunities(token,path,ignored),first=matches[0];
      if(!first)return {completed:await move(path)};
      // Advance only to the last point still inside reach, resolve the reaction,
      // then continue through the remaining original waypoints.
      const approach=[...path.slice(0,first.index),first.boundary];
      if(!samePosition(token,first.boundary)&&!await move(approach))return {stopped:true};
      path=path.slice(first.index);
      const currentPosition=position(token);
      const matchesHere=matches.filter(m=>m.enemy.id===first.enemy.id&&m.index===first.index&&Math.abs(m.t-first.t)<.002);
      for(const choice of matchesHere)ignored.add(choice.key);
      const choices=[],rider=mountedOpportunityTarget(token);for(const match of matchesHere)if(match.kind!=='brace'||await runtime.canUse(match.activity)){choices.push({...match,target:token,targetName:token.name});if(rider&&match.kind!=='brace'&&sees(match.enemy,rider,position(rider)))choices.push({...match,key:match.key+':rider',target:rider,targetName:rider.name,mounted:true});}
      if(!choices.length)continue;
      const owner=controller(first.enemy.actor);if(!owner)throw new Error('Нет подключённого мастера или владельца для реакции.');
      const selected=await rpc(owner,'choose',{actorUuid:first.enemy.actor.uuid,targetName:token.name,choices:choices.map(c=>({key:c.key,activity:c.activity.uuid,kind:c.kind,targetName:c.targetName}))});
      if(!samePosition(token,currentPosition)||turnKey()!==data.turn)return {stopped:true};
      if(selected){
        const choice=choices.find(c=>c.key===selected);
        if(!choice||incapacitated(choice.enemy.actor)||!runtime.reactionAvailable(choice.enemy.actor)||
          distanceAt(choice.enemy,token)>reach(choice.weapon??choice.activity)+.05||!sees(choice.enemy,token,position(token)))continue;
        let attempt,result;try{if(choice.mounted){if(mountedOpportunityTarget(token)?.uuid!==choice.target.uuid)continue;attempt=foundry.utils.randomID();mountedAttempts.set(attempt,{activity:choice.activity.uuid,target:choice.target.uuid,mount:token.uuid,turn:turnKey(),position:position(token),path:structuredClone(path)});}result=await rpc(owner,'attack',{activity:choice.activity.uuid,target:choice.target.uuid,mountedAttempt:attempt,opportunity:choice.kind!=='brace'},660000);}finally{if(attempt)mountedAttempts.delete(attempt);}
        await recordOpportunity(pathId,result,choice.enemy.actor,choice.activity,choice.target);
        if(!result?.completed)return {stopped:true};
        if(!samePosition(token,currentPosition)||incapacitated(token.actor)||token.actor.statuses.has('restrained')||token.actor.statuses.has('grappled')||token.actor.system.attributes.movement.max===0)return {stopped:true};
      }
    }
    throw new Error('Слишком много пересечений зон атаки; перемещение остановлено.');
  }finally{processing.delete(token.uuid);endSurfacePath(token);}
  });
}

/** A one-attempt reach context minted only by the active GM's verified path.
 * Client flags cannot grant it; failure/cancellation consumes and clears it. */
export function takeMountedOpportunity(attempt,activity,targets,cost){
 if(!attempt)return null;const grant=mountedAttempts.get(attempt);mountedAttempts.delete(attempt);
 const mount=grant&&fromUuidSync(grant.mount,{strict:false}),rider=mount&&mountedOpportunityTarget(mount),source=canvas.scene.tokens.find(t=>t.actor?.uuid===activity.actor.uuid);
 if(!isGM()||!grant||grant.activity!==activity.uuid||targets.length!==1||grant.target!==targets[0].uuid||rider?.uuid!==grant.target||grant.turn!==turnKey()||!processing.has(grant.mount)||!samePosition(mount,grant.position)||cost!=='reaction'||activity.type!=='attack'||activity.attack.type.value!=='melee'||activity.attack.type.classification==='spell'||!source||!firstExit(source,mount,grant.path,reach(activity))||distanceAt(source,mount)>reach(activity)+.05)throw Error('Атака по возможности против всадника больше недоступна.');
 return mount;
}
function preMove(token,move,options){
  if(!game.ready||options.isUndo||options.nativeFlowOpportunityResolved||!inCombat(token)||!token.actor)return;
  if(game.messages.some(m=>Date.now()-(m.getFlag(ID,'rerollBusy')??0)<300000)){
    ui.notifications.warn('Дождитесь завершения переброса мастером.');return false;
  }
  const path=[...(move.passed?.waypoints??[]),...(move.pending?.waypoints??[])].map(p=>foundry.utils.deepClone(p));
  if(!path.length||path.every(p=>p.teleport||p.action!=='displace'&&CONFIG.Token.movement.actions[p.action]?.teleport)||incapacitated(token.actor)&&!path.every(involuntary))return;
  if(runtime.isExecuting?.())return path.every(involuntary)?undefined:false;
  if(isGM()&&!opportunities(token,path).length)return;
  if(moving.has(token.uuid))return false;
  const gm=activeGM();if(!gm){ui.notifications.warn('Для атак по возможности нужен подключённый мастер.');return false;}
  moving.add(token.uuid);
  const data={tokenUuid:token.uuid,origin:position(token),path,turn:turnKey(),animate:options.animate};
  // Let Foundry finish cancelling this update before the GM resumes the path.
  setTimeout(()=>rpc(gm,'movement',data,900000).catch(e=>ui.notifications.warn(e.message)).finally(()=>moving.delete(token.uuid)),0);
  return false;
}

export function registerOpportunities(bridge){
  runtime=bridge;
  Hooks.once('ready',()=>game.socket.on(channel,receive));
  Hooks.on('preMoveToken',preMove);
  return Object.freeze({opportunities,meleeActivities,reach,distanceAt,pending:()=>({moving:[...moving],processing:[...processing]})});
}
