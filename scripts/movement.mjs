import {mountedMovementAllowed} from './mounted.mjs';
import {demonMovementAllowed} from './demon-summons.mjs';
import {frightenedMovementAllowed} from './conditions.mjs';
import {combatFor,economy,speed,incapacitated,onTurn,dazedMovementAllowed,tracksCost} from './state.mjs';
import {convertRange} from './opportunity.mjs';
/** Forced movement uses Foundry's displacement action: no movement cost or OA.
 * Stop at a wall/boundary instead of teleporting through it. */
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
 if(travel){const destination={x:target.x+dx*travel,y:target.y+dy*travel,elevation:target.elevation,action:'displace'};if(move)await move(destination);else await target.move(destination,{animate:false});}
 return travel/size*gridDistance;
}
export function registerMovement(){
 Hooks.on('preMoveToken',(token,move,options)=>{
  if(token.actor?.getFlag('native-flow','banishment')?.scene===token.parent.id&&!options.isUndo&&!options.nativeFlowBanishment){ui.notifications.warn('Изгнанное существо отсутствует на этой сцене.');return false;}
  if(!game.ready||options.isUndo||options.nativeFlowRestore||!token.actor)return;
  const points=[...(move.passed?.waypoints??[]),...(move.pending?.waypoints??[])];
  if(!options.nativeFlowMountResolved&&!mountedMovementAllowed(token,points)){ui.notifications.warn('В седле перемещайте скакуна или сначала спешьтесь.');return false;}
  if(!demonMovementAllowed(token,points)){ui.notifications.warn('Призванный демон не может пересечь кровавый круг.');return false;}
  if(!frightenedMovementAllowed(token,points)){ui.notifications.warn('Испуг: нельзя добровольно приближаться к источнику страха.');return false;}
  if(!combatFor(token.actor))return;
  if(!points.length||points.every(p=>p.teleport||CONFIG.Token.movement.actions[p.action]?.teleport||['displace','fall','catForce'].includes(p.action)))return;
  const a=token.actor,c=combatFor(a),e=economy(a);
  let spent=Number(move.history?.cost??0)+Number(e.movement??0),overBudget=false;
  for(const p of points){
   spent+=Number(p.cost??0);
   if(p.teleport||CONFIG.Token.movement.actions[p.action]?.teleport||['displace','fall','catForce'].includes(p.action))continue;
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
 if(travel){const destination={x:target.x+dx*travel,y:target.y+dy*travel,elevation:target.elevation,action:'displace'};if(move)await move(destination);else await target.move(destination,{animate:false});}
 return travel/size*unit;
}
