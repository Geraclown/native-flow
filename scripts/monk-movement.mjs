import {ID} from './rules.mjs';
import {monkFeature,monkFeatureRule} from './monk-2014.mjs';
import {onTurn,incapacitated,isRestoring,turn} from './state.mjs';
import {isGM} from './transport.mjs';
const flag='monkSurfaceRun',activityId='nfMonkRun0000000';
export const surfaceRunEnabled=actor=>!!actor?.getFlag(ID,flag)&&!!monkFeature(actor,'improved-unarmored-movement')&&onTurn(actor)&&!incapacitated(actor)&&!['grappled','restrained'].some(s=>actor.statuses.has(s));
export function adaptMonkMovement(source,identity){
 if(identity?.id!=='7vSrGc0MP5Vzm9Ac')return;
 const activities=source.system.activities??={};
 activities[activityId]??={_id:activityId,name:'Бег по стенам и воде · включить/отменить',type:'utility',activation:{type:'special',value:0},consumption:{targets:[],spellSlot:false},range:{units:'self'},target:{affects:{type:'self'}},effects:[],description:{chatFlavor:'Без действия. На один непрерывный путь в свой ход: «Лазание» вдоль стены или «Ходьба» по поверхности воды. Вода должна быть задана Region с непроходимой ходьбой и доступным плаванием; рисунок карты не распознаётся.'}};
}
export async function useMonkSurfaceRun(tx,a){
 if(a.id!==activityId||monkFeatureRule(a.item)?.key!=='improved-unarmored-movement')return false;
 const active=!!a.actor.getFlag(ID,flag);
 if(!active&&(!monkFeature(a.actor,'improved-unarmored-movement')||!onTurn(a.actor)))throw Error('Бег по стенам и воде доступен с 9-го уровня монаха 2014 в свой ход.');
 await a.actor.setFlag(ID,flag,!active);canvas.tokens?.recalculatePlannedMovementPaths();
 tx.results.push({name:a.actor.name,outcome:active?'Бег по поверхностям отменён':'Следующий путь: лазание вдоль стены или ходьба по поверхности воды · без действия'});return true;
}
export const liquidBehavior=b=>b?.type==='modifyMovementCost'&&!b.disabled&&!Number.isFinite(b.system?.difficulties.walk)&&Number.isFinite(b.system?.difficulties.swim)&&b.system.difficulties.swim>0;
const center=(token,p)=>({x:p.x+token.width*token.parent.grid.size/2,y:p.y+token.height*token.parent.grid.size/2});
export function liquidVolume(token,p=token._source){
 const c=center(token,p);return token.parent.regions.find(r=>Number.isFinite(r.elevation.top)&&p.elevation>=r.elevation.bottom&&p.elevation<=r.elevation.top&&(!r.levels.size||r.levels.has(p.level??token._source.level))&&r.behaviors.some(liquidBehavior)&&r.polygonTree.testPoint(c));
}
export function liquidSurface(token,p=token._source){
 const c=center(token,p);return token.parent.regions.find(r=>Number.isFinite(r.elevation.top)&&Math.abs(p.elevation-r.elevation.top)<.01&&(!r.levels.size||r.levels.has(p.level??token._source.level))&&r.behaviors.some(liquidBehavior)&&r.polygonTree.testPoint(c));
}
export function wallContact(token,p){
 const size=token.parent.grid.size,c=center(token,p),halfX=token.width*size/2+.5,halfY=token.height*size/2+.5;
 return token.parent.walls.some(w=>{
  if(!w.move||w.door&&w.ds===CONST.WALL_DOOR_STATES.OPEN||w.levels.size&&!w.levels.has(p.level??token._source.level))return false;
  const bounds=w.getFlag(ID,'stoneBounds')??w.getFlag(ID,'areaBounds')??token.parent.levels.get(p.level??token._source.level)?.elevation;
  if(bounds&&(p.elevation<bounds.bottom||p.elevation>=bounds.top))return false;
  const[x,y,u,v]=w.c,dx=u-x,dy=v-y,t=Math.max(0,Math.min(1,((c.x-x)*dx+(c.y-y)*dy)/(dx*dx+dy*dy||1)));
  return Math.abs(c.x-x-t*dx)<=halfX&&Math.abs(c.y-y-t*dy)<=halfY;
 });
}
const forced=p=>p.teleport||CONFIG.Token.movement.actions[p.action]?.teleport||['displace','fall','catForce','nativeFlowForced'].includes(p.action);
export function validSurfacePath(token,points){
 if(!surfaceRunEnabled(token.actor))return true;
 let from={...token._source};
 for(const point of points){const p={...from,...point},mode=p.action??token.movementAction??'walk';
  if(!forced(p)&&['walk','climb'].includes(mode)){
   const n=Math.max(1,Math.ceil(Math.hypot(p.x-from.x,p.y-from.y)/(token.parent.grid.size/4)),Math.ceil(Math.abs(p.elevation-from.elevation)/token.parent.grid.distance));
   for(let i=0;i<=n;i++){const t=i/n,q={...p,x:from.x+(p.x-from.x)*t,y:from.y+(p.y-from.y)*t,elevation:from.elevation+(p.elevation-from.elevation)*t};if(mode==='walk'){if(liquidVolume(token,q)&&!liquidSurface(token,q))return false;continue;}const floor=token._findSupportingSurface({position:q});if((!floor||floor.elevation<q.elevation)&&!wallContact(token,q))return false;}
  }
  from=p;
 }
 return true;
}
const paths=new WeakMap(),settling=new WeakSet();let queue,registered=false;
export function beginSurfacePath(token){const state=paths.get(token);if(state){state.depth++;return;}paths.set(token,{depth:1,moved:false});}
export function endSurfacePath(token){const state=paths.get(token);if(!state||--state.depth)return;paths.delete(token);if(state.moved)scheduleSettlement(token);}
function scheduleSettlement(token){
 if(!isGM()||settling.has(token)||!token.actor?.getFlag(ID,flag))return;
 settling.add(token);
 // The movement's transaction owns all intermediate area/OA steps. Queue the
 // separate fall only after the whole path and that action have completed.
 queue(async fall=>{try{
  await token.object?.movementAnimationPromise;await token.actor._falling;
  if(paths.has(token)||!token.actor.getFlag(ID,flag)||isRestoring())return;
  const water=liquidSurface(token),actor=token.actor;await actor.setFlag(ID,flag,false);canvas.tokens?.recalculatePlannedMovementPaths();
  if(water){await token.update({movementAction:'swim'},{nativeFlowRestore:true});if(actor.statuses.has('falling'))await actor.toggleStatusEffect('falling',{active:false});return;}
  await token.updateFalling();await actor._falling;
  if(actor.statuses.has('falling'))await fall({token:token.uuid,turn:turn(),origin:{x:token.x,y:token.y,elevation:token.elevation}},game.user);
 }finally{settling.delete(token);}});
}
export function registerMonkMovement({queueFall}){
 if(registered)return;registered=true;queue=queueFall;
 Hooks.once('ready',()=>{
  const Class=CONFIG.Token.documentClass,cost=Class.getMovementActionCostFunction,proto=Class.prototype,move=proto.move,falling=proto._isFalling;
  Class.getMovementActionCostFunction=function(type,token,...args){return cost.call(this,type==='climb'&&surfaceRunEnabled(token?.actor)?'walk':type,token,...args);};
  proto.move=async function(path,options={}){if(options.isUndo||options.nativeFlowRestore)return move.call(this,path,options);
   // Validate the requested route before native collision/path clipping. A
   // clipped intermediate waypoint must not legalize an impossible wall run.
   if(!validSurfacePath(this,Array.isArray(path)?path:[path])){ui.notifications.warn('Для бега нужен непрерывный контакт со стеной или поверхность воды. Под водой выберите плавание.');return false;}
   beginSurfacePath(this);try{return await move.call(this,path,options);}finally{endSurfacePath(this);}};
  proto._isFalling=function(options={}){if(this.movementAction==='swim'&&liquidVolume(this,options.position??this._source))return false;if(paths.get(this)?.moved&&surfaceRunEnabled(this.actor))return false;return falling.call(this,options);};
  const Terrain=CONFIG.RegionBehavior.dataModels.modifyMovementCost,terrain=Terrain.prototype._getTerrainEffects;
  Terrain.prototype._getTerrainEffects=function(token,segment,options){
   const region=this.parent?.parent;
   if(segment.action==='walk'&&surfaceRunEnabled(token?.actor)&&liquidBehavior(this.parent)&&region&&Number.isFinite(region.elevation.top)&&Math.abs(token.elevation-region.elevation.top)<.01){const difficulty=this.difficulties.swim;return difficulty===1?[]:[{name:'difficulty',difficulty}];}
   return terrain.call(this,token,segment,options);
  };
 });
 Hooks.on('preMoveToken',(token,movement,options)=>{
  if(!game.ready||options.isUndo||options.nativeFlowRestore||!surfaceRunEnabled(token.actor))return;
  const points=[...(movement.passed?.waypoints??[]),...(movement.pending?.waypoints??[])];
  if(!validSurfacePath(token,points)){ui.notifications.warn('Бег по стене требует непрерывного контакта с вертикальной поверхностью. Для обычного лазания отмените режим.');return false;}
 });
 Hooks.on('moveToken',(token,movement,options)=>{
  if(!game.ready||options.isUndo||options.nativeFlowRestore||!token.actor?.getFlag(ID,flag))return;
  const points=movement.passed?.waypoints??[];if(!points.length||points.every(forced))return;
  const state=paths.get(token);if(state)state.moved=true;else scheduleSettlement(token);
 });
}
