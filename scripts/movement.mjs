import {mountedMovementAllowed} from './mounted.mjs';
import {demonMovementAllowed} from './demon-summons.mjs';
import {frightenedMovementAllowed} from './conditions.mjs';
import {combatFor,economy,speed,incapacitated,onTurn,dazedMovementAllowed,tracksCost} from './state.mjs';
import {convertRange} from './opportunity.mjs';
import {absent} from './state.mjs';
import {fogRayBlocked} from './areas.mjs';

export function validateTeleportPoint(token,point,feet,{see=true,ignoreTokens=[]}={}){
 if(!token?.object||!point||!['x','y','elevation'].every(k=>Number.isFinite(point[k])))throw Error('Выберите точку на сцене.');
 const scene=token.parent,size=scene.grid.size,rect=scene.dimensions.sceneRect;
 const w=token.width*size,h=token.height*size,depth=(token.depth??1)*scene.grid.distance;
 const center=p=>({x:p.x+w/2,y:p.y+h/2,elevation:p.elevation+depth/2});
 const start=center(token),end=center(point),distance=scene.grid.measurePath([start,end]).distance;
 if(point.x===token.x&&point.y===token.y&&point.elevation===token.elevation)throw Error('Выберите новую точку для телепортации.');
 if(distance>convertRange(feet)+.01)throw Error('Точка за пределами дистанции телепортации.');
 if(!rect.contains(point.x,point.y)||!rect.contains(point.x+w-.01,point.y+h-.01))throw Error('Выберите место внутри сцены.');
 const occupied=scene.tokens.some(t=>t.id!==token.id&&t.level===token.level&&t.actor&&!absent(t.actor)&&!ignoreTokens.includes(t.id)
  &&point.elevation<t.elevation+(t.depth??1)*scene.grid.distance&&point.elevation+depth>t.elevation
  &&point.x<t.x+t.width*size-.01&&point.x+w>t.x+.01&&point.y<t.y+t.height*size-.01&&point.y+h>t.y+.01);
 if(occupied)throw Error('Место для телепортации занято.');
 if(!see)return;
 const senses=token.actor.system.attributes.senses,blindRange=convertRange(Number(senses.blindsight??senses.ranges?.blindsight)||0,senses.units??'ft');
 const blindSight=blindRange>0&&distance<=blindRange;
 if(CONFIG.Canvas.polygonBackends.sight.testCollision(start,end,{type:'sight',mode:'any'})
   ||!blindSight&&(token.actor.statuses.has('blinded')||fogRayBlocked(start,end)))throw Error('Заклинатель не видит место назначения.');
 const vision=token.object.vision;
 if(scene.tokenVision&&vision?.active&&!blindSight){
  const level=scene.levels.get(token.level),test={object:null,level,tests:[{point:end,level,los:new Map()}]};
  const sees=['basicSight','lightPerception'].some(id=>token.detectionModes[id]&&CONFIG.Canvas.detectionModes[id].testVisibility(vision,token.detectionModes[id],test));
  if(!sees)throw Error('Заклинатель не видит место назначения.');
 }
}
/** Foundry 14's built-in displace is always teleportation and strips waypoint
 * teleport overrides. Register a native physical action before Foundry freezes
 * the registry; the existing movement/areas/OA paths still own execution. */
function registerForcedMovementAction(){
 CONFIG.Token.movement.actions.nativeFlowForced={label:'Принудительное перемещение',icon:'fa-solid fa-arrows-up-down-left-right',teleport:false,measure:false,walls:'move',terrainAction:null,costMultiplier:0,canSelect:()=>game.user.isGM};
}
/** Push stops at a wall/boundary without spending movement or provoking OA. */
export async function pushAway(source,target,feet,{move}={}){
 if(!source||!target||feet<=0)return 0;
 const size=canvas.scene.grid.size,gridDistance=canvas.scene.grid.distance;
 const a={x:source.x+source.width*size/2,y:source.y+source.height*size/2},b={x:target.x+target.width*size/2,y:target.y+target.height*size/2};
 const length=Math.hypot(b.x-a.x,b.y-a.y);if(!length)return 0;
 const pixels=convertRange(feet)/gridDistance*size,dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
 let travel=0;
 for(let step=Math.min(size/10,pixels);step<=pixels+.001;step=Math.min(pixels,step+size/10)){
  const end={x:b.x+dx*step,y:b.y+dy*step};
  if(!canvas.dimensions.sceneRect.contains(end.x,end.y))break;
  const blocked=target.object?.checkCollision(end,{origin:b,type:'move',mode:'any'})??CONFIG.Canvas.polygonBackends.move.testCollision(b,end,{type:'move',mode:'any'});
  if(blocked)break;travel=step;if(step===pixels)break;
 }
 if(travel){const destination={x:target.x+dx*travel,y:target.y+dy*travel,elevation:target.elevation,action:'nativeFlowForced'};if(move)await move(destination);else await target.move(destination,{animate:false});}
 return travel/size*gridDistance;
}
export function registerMovement(){
 registerForcedMovementAction();
 Hooks.on('preMoveToken',(token,move,options)=>{
  if(token.actor?.getFlag('native-flow','banishment')?.scene===token.parent.id&&!options.isUndo&&!options.nativeFlowBanishment){ui.notifications.warn('Изгнанное существо отсутствует на этой сцене.');return false;}
  if(!game.ready||options.isUndo||options.nativeFlowRestore||!token.actor)return;
  const points=[...(move.passed?.waypoints??[]),...(move.pending?.waypoints??[])];
  if(!options.nativeFlowMountResolved&&!mountedMovementAllowed(token,points)){ui.notifications.warn('В седле перемещайте скакуна или сначала спешьтесь.');return false;}
  if(!demonMovementAllowed(token,points)){ui.notifications.warn('Призванный демон не может пересечь кровавый круг.');return false;}
  if(!frightenedMovementAllowed(token,points)){ui.notifications.warn('Испуг: нельзя добровольно приближаться к источнику страха.');return false;}
  if(!combatFor(token.actor))return;
  if(!points.length||points.every(p=>p.teleport||CONFIG.Token.movement.actions[p.action]?.teleport||['displace','fall','catForce','nativeFlowForced'].includes(p.action)))return;
  const a=token.actor,c=combatFor(a),e=economy(a);
  let spent=Number(move.history?.cost??0)+Number(e.movement??0),overBudget=false;
  for(const p of points){
   spent+=Number(p.cost??0);
   if(p.teleport||CONFIG.Token.movement.actions[p.action]?.teleport||['displace','fall','catForce','nativeFlowForced'].includes(p.action))continue;
   const maximum=speed(a,p.action??token.movementAction)*(1+(e.dash??0));
   if(!maximum||tracksCost(a,'movement')&&spent>maximum+.01){overBudget=true;break;}
  }
  let message;
  if(incapacitated(a)||a.statuses.has('restrained')||a.statuses.has('grappled'))message='Персонаж сейчас не может перемещаться.';
  else if(!dazedMovementAllowed(a))message='Шок: в этот ход уже выбрано действие. Перемещение недоступно.';
  else if(!onTurn(a,c))message='Сейчас ход другого участника. Для принудительного переноса используйте перемещение без затрат.';
  else if(overBudget)message='Недостаточно перемещения выбранным способом. Можно использовать рывок или выбрать более короткий путь.';
  if(message){ui.notifications.warn(message);return false;}
 });
}

/** Forced pull follows the same collision and displacement rules as push. */
export async function pullToward(source,target,feet,{move}={}){
 if(!source||!target||feet<=0)return 0;
 const size=canvas.scene.grid.size,unit=canvas.scene.grid.distance,a={x:source.x+source.width*size/2,y:source.y+source.height*size/2},b={x:target.x+target.width*size/2,y:target.y+target.height*size/2},length=Math.hypot(a.x-b.x,a.y-b.y);
 if(!length)return 0;
 const dx=(a.x-b.x)/length,dy=(a.y-b.y)/length,edge=Math.min(Math.abs(dx)>0?(source.width+target.width)*size/2/Math.abs(dx):Infinity,Math.abs(dy)>0?(source.height+target.height)*size/2/Math.abs(dy):Infinity),pixels=Math.max(0,Math.min(convertRange(feet)/unit*size,length-edge));let travel=0;
 for(let step=Math.min(size/10,pixels);pixels>0&&step<=pixels+.001;step=Math.min(pixels,step+size/10)){
  const end={x:b.x+dx*step,y:b.y+dy*step};if(!canvas.dimensions.sceneRect.contains(end.x,end.y))break;
  if(target.object?.checkCollision(end,{origin:b,type:'move',mode:'any'})??CONFIG.Canvas.polygonBackends.move.testCollision(b,end,{type:'move',mode:'any'}))break;
  travel=step;if(step===pixels)break;
 }
 if(travel){const destination={x:target.x+dx*travel,y:target.y+dy*travel,elevation:target.elevation,action:'nativeFlowForced'};if(move)await move(destination);else await target.move(destination,{animate:false});}
 return travel/size*unit;
}
