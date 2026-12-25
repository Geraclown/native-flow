import {nonCreatureSpellObject} from './spell-objects.mjs';
import {webOptions,validateWebOptions,restrainingKind,restrainingGeometry,restrainingPlacement,initializeWeb,webEntryAllowed,webGeometry,webFireContains,expireUnsupportedWebs,reconcileRestraintAreas,igniteWebs,fireTargetRegion} from './restraining-areas.mjs';
import {ID,escapeHTML as esc} from './rules.mjs';
import {actors,clone,isRestoring,deleteEffects} from './state.mjs';
import {spellEffectOrigin,profile,edition,identifier} from './library.mjs';
import {convertRange,distanceAt} from './opportunity.mjs';
import {durationSeconds,change} from './effects.mjs';
import {visible,deadActor} from './conditions.mjs';
import {stoneOptions,validateStoneOptions,stonePlacement,stoneGeometry,syncStoneAreas} from './stone-wall.mjs';

// Persistent geometry is derived from an effect on the caster. Its choices,
// timers and event ledger therefore share the existing transaction/undo model.
export const areaRule=a=>a.flags?.[ID]?.mechanics?.area??profile(a.item).area;
const px=feet=>convertRange(feet)/canvas.scene.grid.distance*canvas.scene.grid.size;
const sourceToken=a=>a.getUsageToken()??canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid);
const live=e=>e.active&&!e.duration.expired&&(!e.getFlag(ID,'concentration')||fromUuidSync(e.getFlag(ID,'concentration'),{strict:false}))&&!(durationSeconds(e.duration)===null&&e.getFlag(ID,'seconds')&&game.time.worldTime-e.getFlag(ID,'started')>=e.getFlag(ID,'seconds'));
export function activeAreas(){return actors().flatMap(a=>a.effects.filter(e=>e.getFlag(ID,'recipe')?.area&&live(e)).map(effect=>({effect,...clone(effect.getFlag(ID,'recipe').area)}))).filter(a=>a.scene===canvas.scene?.id&&fromUuidSync(a.token,{strict:false})&&!(a.kind==='guardians'&&a.effect.parent.getFlag(ID,'banishment')?.scene===canvas.scene.id));}
export const areaScope=()=>canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid);
/** Ordinary sight, including truesight, cannot see through opaque fog. */
export function fogObscures(source,target){
 if(!source||!target)return false;const size=canvas.scene.grid.size;
 const point=t=>({x:t.x+t.width*size/2,y:t.y+t.height*size/2,elevation:t.elevation+(t.depth??1)*canvas.scene.grid.distance/2});
 return fogRayBlocked(point(source),point(target));
}
let fogRevision=0,fogCache;
function fogVolumes(){
 const key=`${canvas.scene?.id}:${game.time.worldTime}:${fogRevision}`;if(fogCache?.key===key)return fogCache.volumes;
 const volumes=activeAreas().filter(a=>a.kind==='fog').map(a=>{const g=a.geometry[0],s=g.shapes[0];return {x:s.x,y:s.y,radius:s.radius,elevation:(g.elevation.bottom+g.elevation.top)/2};});fogCache={key,volumes};return volumes;
}
export function fogRayBlocked(a,b){
 if(!canvas.scene)return false;const scale=canvas.scene.grid.size/canvas.scene.grid.distance,az=(a.elevation??0)*scale,bz=(b.elevation??a.elevation??0)*scale,dx=b.x-a.x,dy=b.y-a.y,dz=bz-az,length=dx*dx+dy*dy+dz*dz;
 return fogVolumes().some(s=>{const z=s.elevation*scale,t=length?Math.max(0,Math.min(1,((s.x-a.x)*dx+(s.y-a.y)*dy+(z-az)*dz)/length)):0;return Math.hypot(a.x+dx*t-s.x,a.y+dy*t-s.y,az+dz*t-z)<s.radius-.01;});
}
/** A radial visibility mask is intersected with the native wall/level polygon. */
function fogVisionConstraint(source){
 const scale=canvas.scene.grid.size/canvas.scene.grid.distance,origin=source.origin,z=(origin.elevation??0)*scale,max=canvas.dimensions.maxR;
 const circles=fogVolumes().flatMap(v=>{const squared=v.radius**2-(z-v.elevation*scale)**2;return squared>0?[{x:v.x,y:v.y,radius:Math.sqrt(squared)}]:[];});
 if(!circles.length)return null;
 if(circles.some(c=>Math.hypot(c.x-origin.x,c.y-origin.y)<c.radius-.01))return new PIXI.Circle(origin.x,origin.y,.1);
 const angles=Array.from({length:256},(_,n)=>n*Math.PI/128),full=Math.PI*2;
 for(const c of circles){const dx=c.x-origin.x,dy=c.y-origin.y,d=Math.hypot(dx,dy),center=Math.atan2(dy,dx),spread=Math.asin(Math.min(1,c.radius/d));for(const tangent of [center-spread,center+spread])for(const offset of [-.000001,0,.000001])angles.push(((tangent+offset)%full+full)%full);for(let n=0;n<64;n++)angles.push(((center-spread+2*spread*n/63)%full+full)%full);}
 angles.sort((a,b)=>a-b);const points=[];
 for(const angle of angles){const dx=Math.cos(angle),dy=Math.sin(angle);let reach=max;
  for(const c of circles){const x=c.x-origin.x,y=c.y-origin.y,projection=x*dx+y*dy,perpendicular=x*x+y*y-projection*projection,disc=c.radius*c.radius-perpendicular;if(projection>0&&disc>0)reach=Math.min(reach,Math.max(.1,projection-Math.sqrt(disc)-.02));}
  points.push(origin.x+dx*reach,origin.y+dy*reach);
 }return new PIXI.Polygon(points);
}
export function registerFogVision(){
 const Vision=CONFIG.Canvas.visionSourceClass,Detection=foundry.canvas.perception.DetectionMode;
 if(Vision.prototype._nativeFlowFog)return;Object.defineProperty(Vision.prototype,'_nativeFlowFog',{value:true});
 const shapes=Vision.prototype._createShapes,point=Detection.prototype._testPoint;
 Vision.prototype._createShapes=function(...args){const result=shapes.apply(this,args);if(canvas.ready){const mask=fogVisionConstraint(this);if(mask){this.shape=this.shape.applyConstraint(mask);this.light=this.light.applyConstraint(mask);}}return result;};
 Detection.prototype._testPoint=function(source,mode,target,test){if(this.type===Detection.DETECTION_TYPES.SIGHT&&fogRayBlocked(source.origin,test.point))return false;return point.call(this,source,mode,target,test);};
 const invalidate=()=>{fogRevision++;if(canvas.ready)canvas.perception.update({initializeVision:true,refreshVision:true});};
 for(const hook of ['createActiveEffect','updateActiveEffect','deleteActiveEffect'])Hooks.on(hook,(effect)=>{if(effect.getFlag(ID,'recipe')?.area?.kind==='fog')invalidate();});
 Hooks.on('canvasReady',invalidate);Hooks.on('updateWorldTime',()=>{if(fogCache?.volumes.length)invalidate();});
}
export const areaTurn=()=>game.combat?.started?`${game.combat.id}:${game.combat.round}:${game.combat.turn}`:`time:${Math.floor(game.time.worldTime/6)}`;
const stronger=(other,area)=>other.effect.uuid!==area.effect.uuid&&identifier(other.itemData)===identifier(area.itemData)&&(other.level>area.level||other.level===area.level&&(other.effect.getFlag(ID,'started')>area.effect.getFlag(ID,'started')||other.effect.getFlag(ID,'started')===area.effect.getFlag(ID,'started')&&other.effect.uuid>area.effect.uuid));

export async function areaOptions(a){
 const rule=areaRule(a);if(!rule)return {};
 if(rule.kind==='environment')return environmentOptions(a);
 if(rule.kind==='stoneWall')return stoneOptions(a);
 if(rule.kind==='web')return webOptions(a);
 if(['spikes','gust','fog','grease','entangle','adeptStorm'].includes(rule.kind))return {};
 const token=sourceToken(a);if(!token)throw new Error('Выберите токен заклинателя.');
 const guardians=rule.kind==='guardians';
 const choices=canvas.scene.tokens.filter(t=>t.actor&&t.id!==token.id&&(!t.hidden||game.user.isGM)&&visible(token,t));
 const content=guardians?`<p>Выберите существ, на которых стражи не действуют. Заклинатель исключён автоматически.</p><div class="nf-area-exclusions">${choices.map(t=>`<label><input type="checkbox" name="exclude" value="${esc(t.uuid)}" ${t.disposition===token.disposition?'checked':''}><img src="${esc(t.texture.src)}" width="28" height="28"> ${esc(t.name)}</label>`).join('')}</div><label>Урон <select name="damageType"><option value="radiant">Излучение</option><option value="necrotic">Некротический</option></select></label>`:
 '<p>После выбора формы разместите шаблон на карте. Для прямой стены сторона определяется относительно направления от начала к концу.</p><label>Форма <select name="form"><option value="line">Стена · 60 футов</option><option value="ring">Кольцо · диаметр 20 футов</option></select></label><label>Горячая сторона <select name="side"><option value="left">Слева / внутри кольца</option><option value="right">Справа / снаружи кольца</option></select></label>';
 return foundry.applications.api.DialogV2.wait({classes:['native-flow-area-options'],modal:true,position:{width:480},window:{title:a.item.name},content,buttons:[{action:'confirm',label:'Продолжить',default:true,callback:(_e,button)=>{const form=button.form;return guardians?{excluded:[...form.querySelectorAll('[name="exclude"]:checked')].map(e=>e.value),damageType:form.elements.damageType.value}:{form:form.elements.form.value,side:form.elements.side.value};}},{action:'cancel',label:'Отмена',callback:()=>false}],close:()=>false,rejectClose:false});
}
export function validateAreaOptions(a,config={}){
 const rule=areaRule(a),source=sourceToken(a);if(!rule)return;
 if(!source)throw new Error('Для постоянной области нужен токен заклинателя.');
 if(rule.kind==='environment')validateEnvironment(a,config);
 if(rule.kind==='stoneWall')validateStoneOptions(config);
 if(rule.kind==='web')validateWebOptions(config);
 if(rule.kind==='guardians'){
  if(!['radiant','necrotic'].includes(config.damageType??'radiant')||!Array.isArray(config.excluded??[])||(config.excluded??[]).some(uuid=>{const t=fromUuidSync(uuid,{strict:false});return !t?.actor||t.parent!==canvas.scene||edition(a.item)==='2014'&&!visible(source,t);}))throw new Error('Некорректный выбор исключений или типа урона.');
 }
 if(rule.kind==='fireWall'&&(!['line','ring'].includes(config.form??'line')||!['left','right'].includes(config.side??'left')))throw new Error('Некорректная форма или сторона стены.');
}
export function areaPlacementActivity(a,config={}){
 if(areaRule(a)?.kind==='environment')return environmentPlacement(a,config);
 if(restrainingKind(areaRule(a)?.kind))return restrainingPlacement(a,areaRule(a).kind,config);
 if(areaRule(a)?.kind==='stoneWall')return stonePlacement(a,config);
 if(areaRule(a)?.kind==='gust')return a.item.clone({[`system.activities.${a.id}.target.override`]:true,[`system.activities.${a.id}.target.template`]:{type:'line',size:'60',width:'10',height:'10',units:'ft',count:'1'}},{keepId:true}).system.activities.get(a.id);
 const kind=areaRule(a)?.kind;if(['fog','grease'].includes(kind))return a.item.clone({[`system.activities.${a.id}.target.override`]:true,[`system.activities.${a.id}.target.template`]:{type:kind==='fog'?'sphere':'cube',size:kind==='fog'?String(20*(Number(a.item.system.level||1)+Number(a.item.getFlag('dnd5e','scaling')||0))):'10',units:'ft',count:'1'}},{keepId:true}).system.activities.get(a.id);
 if(kind!=='fireWall')return a;
 return a.item.clone({[`system.activities.${a.id}.target.override`]:true,[`system.activities.${a.id}.target.template`]:{type:config.form==='ring'?'sphere':'line',size:config.form==='ring'?'10':'60',width:'1',height:'20',units:'ft',count:'1'}},{keepId:true}).system.activities.get(a.id);
}
function normalGeometry(a,data,config){
 if(areaRule(a)?.kind==='environment')return environmentGeometry(a,data,config);
 if(restrainingKind(areaRule(a)?.kind))return restrainingGeometry(areaRule(a).kind,sourceToken(a),data,config);
 if(areaRule(a)?.kind==='stoneWall')return stoneGeometry(a,data,config);
 const rule=areaRule(a),source=sourceToken(a),elevation=Number(rule.kind==='gust'?source._source.elevation:data?.[0]?.flags?.[ID]?.areaElevation??source.elevation),shapes=clone(data?.flatMap(d=>d.shapes)??[]);
 if(rule.kind==='guardians')return [];
 if(shapes.length!==1)throw new Error('Для этого заклинания нужна одна цельная область.');
 const s=shapes[0];delete s.constraint;delete s.constraints;
 if(rule.kind==='fog'){if(s.type!=='circle'||Math.abs(s.radius-px(20*(Number(a.item.system.level||1)+Number(a.item.getFlag('dnd5e','scaling')||0))))>1)throw new Error('Облако тумана: неверный радиус.');}
 else if(rule.kind==='grease'){if(s.type!=='rectangle'||Math.abs(s.width-px(10))>1||Math.abs(s.height-px(10))>1)throw new Error('Масло: нужен квадрат 10 на 10 футов.');}
 else if(rule.kind==='gust'){
  if(s.type!=='line'||!Number.isFinite(s.rotation))throw new Error('Порыв ветра: разместите линию от своего токена.');
  const size=canvas.scene.grid.size;Object.assign(s,{x:source._source.x+source.width*size/2,y:source._source.y+source.height*size/2,length:px(60),width:px(10)});
 }else if(rule.kind==='adeptStorm'){
  if(s.type!=='circle'||Math.abs(s.radius-px(20))>1)throw new Error('Сфера бури требует радиус 20 футов.');
  return [{shapes,elevation:{bottom:elevation-convertRange(20),top:elevation+convertRange(20)},levels:[source._source.level],restriction:{enabled:false}}];
 }else if(rule.kind==='spikes'){
  if(s.type!=='circle'||Math.abs(s.radius-px(20))>1)throw new Error('Поросль шипов: нужен круг радиусом 20 футов.');
 }else if(config.form==='ring'){
  if(s.type!=='circle'||s.radius>px(10)+1)throw new Error('Кольцо стены: диаметр не более 20 футов.');
  Object.assign(s,{type:'ring',outerWidth:px(1),innerWidth:0});
 }else if(s.type!=='line'||s.length>px(60)+1||s.length<=0)throw new Error('Огненная стена: нужна линия длиной до 60 футов.');
 else s.width=px(1);
 return [{shapes,elevation:{bottom:rule.kind==='fog'?elevation-shapes[0].radius/canvas.scene.grid.size*canvas.scene.grid.distance:elevation,top:elevation+(['spikes','grease'].includes(rule.kind)?convertRange(.05):rule.kind==='fog'?shapes[0].radius/canvas.scene.grid.size*canvas.scene.grid.distance:convertRange(rule.kind==='gust'?10:20))},levels:[source._source.level],restriction:{enabled:false}}];
}
export async function createArea(a,tx,config={}){
 validateAreaOptions(a,config);const rule=areaRule(a),token=sourceToken(a),seconds=rule.kind==='environment'?validateEnvironment(a,config).seconds:durationSeconds(a.duration)||rule.seconds;
 const area={scene:canvas.scene.id,token:token.uuid,activity:a.uuid,itemData:a.item.toObject(),kind:rule.kind,edition:edition(a.item),geometry:normalGeometry(a,tx.area,config),excluded:[token.uuid,...(config.excluded??[])],damageType:config.damageType??rule.damageType,side:config.side??'left',level:Number(a.item.system.level||0)+Number(a.item.getFlag('dnd5e','scaling')||0),dc:a.save?.dc?.value??a.item.system.activities.contents.find(x=>x.type==='save')?.save.dc.value??a.actor.system.attributes.spell.dc,ledger:{},spellImmune:[...(tx.spellImmunities??[])]};
 if(rule.kind==='gust'){area.anchor={x:token._source.x,y:token._source.y,elevation:token._source.elevation};if(game.combat?.started)area.castTurn=`${game.combat.id}:${game.combat.round}:${game.combat.turn}`;}
 if(rule.kind==='stoneWall'){area.thickness=config.thickness??6;area.bridge=config.form==='bridge';area.panels=area.geometry.map(()=>({hp:area.thickness*30}));}
 initializeWeb(area,config);
 if(rule.kind==='environment')area.environment={...validateEnvironment(a,config),effect:config.effect,change:config.change};
 tx.areaKind=rule.kind;
 const key=`${a.item.system.identifier}:area`,old=a.actor.effects.filter(e=>e.getFlag(ID,'key')===key&&e.getFlag(ID,'source')===a.item.uuid);if(old.length)await deleteEffects(a.actor,old.map(e=>e.id));
 const [effect]=await a.actor.createEmbeddedDocuments('ActiveEffect',[{name:rule.kind==='adeptStorm'?a.name:a.item.name,img:rule.kind==='adeptStorm'?a.img:a.item.img,type:'base',transfer:false,start:ActiveEffect.implementation.getEffectStart(),duration:{value:seconds,units:'seconds',expiry:'turnStart'},system:{changes:[]},flags:{[ID]:{managed:true,key,spellOrigin:spellEffectOrigin(a),source:a.item.uuid,sourceActor:a.actor.uuid,transaction:tx.id,concentration:tx.concentration,recipe:{area},started:game.time.worldTime,seconds,level:area.level},dnd5e:{dependentOn:tx.concentration}}}]);
 await syncAreas();return {effect,...area};
}
function geometries(area,sourcePosition){
 if(area.kind==='web')return webGeometry(area);
 if(area.kind==='gust'){
  const token=fromUuidSync(area.token,{strict:false});if(!token)return [];
  const p={...token._source,...sourcePosition},anchor=area.anchor??p,data=clone(area.geometry);
  for(const d of data){for(const s of d.shapes){s.x+=p.x-anchor.x;s.y+=p.y-anchor.y;}d.elevation.bottom+=p.elevation-anchor.elevation;d.elevation.top+=p.elevation-anchor.elevation;d.levels=[p.level];}
  return data;
 }
 if(!['guardians','flamingSphere'].includes(area.kind))return clone(area.geometry);
 const token=fromUuidSync(area.token,{strict:false});if(!token)return [];
 const p={...token._source,...sourcePosition},feet=area.kind==='flamingSphere'?5:15,r=convertRange(feet);
 return [{shapes:[{type:'emanation',base:{type:'token',x:p.x,y:p.y,width:p.width,height:p.height,shape:p.shape,rotation:0},radius:px(feet)}],elevation:{bottom:p.elevation-r,top:p.elevation+p.depth*canvas.scene.grid.distance+r},levels:[p.level],restriction:{enabled:true,type:'move'}}];
}
export function areaRegions(area,{hot=false,sourcePosition}={}){
 const data=geometries(area,sourcePosition);
 if(hot&&area.kind==='fireWall')for(const d of data){const s=d.shapes[0],w=px(10);
  if(s.type==='ring'){if(area.side==='left')d.shapes=[{type:'circle',x:s.x,y:s.y,radius:s.radius+px(1)}];else Object.assign(s,{outerWidth:px(11),innerWidth:0});}
  else {const r=s.rotation*Math.PI/180,dx=Math.cos(r),dy=Math.sin(r),sign=area.side==='left'?-1:1,near=-sign*s.width/2,far=sign*(w+s.width/2);const point=(along,across)=>[s.x+dx*along-dy*across,s.y+dy*along+dx*across];d.shapes=[{type:'polygon',points:[...point(0,near),...point(s.length,near),...point(s.length,far),...point(0,far)],hole:false}];}
 }
 return data.map(d=>{const r=new CONFIG.Region.documentClass({name:area.effect?.name??'Область',...d},{parent:canvas.scene});r.updateShapeConstraints();return r;});
}
export function windPushSource(area,target){
 const angle=area.geometry[0].shapes[0].rotation*Math.PI/180,size=canvas.scene.grid.size;
 // pushAway measures centre-to-centre. A virtual point immediately behind the
 // target gives a parallel push along the line, rather than a radial push.
 return {x:target._source.x-Math.cos(angle)*size,y:target._source.y-Math.sin(angle)*size,width:target.width,height:target.height};
}
export async function redirectWind(area,geometry){
 if(area.kind!=='gust'||!live(area.effect))throw new Error('Порыв ветра уже закончился.');
 if(area.edition==='2024'&&area.castTurn===`${game.combat?.id}:${game.combat?.round}:${game.combat?.turn}`)throw new Error('Направление порыва ветра можно изменить со следующего хода.');
 const source=fromUuidSync(area.effect.getFlag(ID,'sourceActor'),{strict:false}),native=fromUuidSync(area.activity,{strict:false});
 const activity=native??new CONFIG.Item.documentClass(area.itemData,{parent:source}).system.activities.get(area.activity.split('.').at(-1));
 const token=sourceToken(activity),data=normalGeometry(activity,geometry,{});
 await area.effect.update({[`flags.${ID}.recipe.area.geometry`]:data,[`flags.${ID}.recipe.area.anchor`]:{x:token._source.x,y:token._source.y,elevation:token._source.elevation}});
 await syncAreas();
}
export function registerWindMovement(){
 {
  const TokenClass=CONFIG.Token.objectClass,base=TokenClass.prototype._getMovementCostFunction;
  TokenClass.prototype._getMovementCostFunction=function(options){
   const calculate=base.call(this,options),winds=canvas.ready?activeAreas().filter(a=>a.kind==='gust').map(area=>({area,regions:areaRegions(area)})):[];
   if(!winds.length)return calculate;
   return (from,to,distance,segment)=>{
    const cost=calculate?.(from,to,distance,segment)??distance;
    if(!distance||segment.teleport||segment.actionConfig?.teleport||['displace','fall','catForce','nativeFlowForced'].includes(segment.action))return cost;
    const point=o=>canvas.grid.isGridless?{...o,elevation:o.elevation??0}:canvas.grid.getCenterPoint(o),a=point(from),b=point(to);
    let portion=0;
    for(let n=0;n<16;n++){
     const t=(n+.5)/16,p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,elevation:a.elevation+(b.elevation-a.elevation)*t};
     if(winds.some(({area,regions})=>{const origin=geometries(area)[0].shapes[0];return Math.hypot(b.x-origin.x,b.y-origin.y)<Math.hypot(a.x-origin.x,a.y-origin.y)-.001&&regions.some(r=>r.testPoint(p));}))portion+=1/16;
    }
    return cost+distance*portion;
   };
  };
 }
}
export function areaContainsToken(area,token,{position,sourcePosition,hot=false,regions}={}){
 if(deadActor(token.actor)||nonCreatureSpellObject(token.actor)||area.kind==='guardians'&&token.actor?.getFlag(ID,'artilleristCannon'))return false;
 if(area.spellImmune?.includes(token.actor?.uuid))return false;
 if(token.actor?.getFlag(ID,'banishment')?.scene===token.parent.id)return false;
 if(['guardians','gust'].includes(area.kind)&&area.excluded.includes(token.uuid))return false;
 const data=position??token._source,rs=regions??areaRegions(area,{hot,sourcePosition});
 if(!rs.some(r=>token.testInsideRegion(r,data)))return false;
 if(['guardians','flamingSphere'].includes(area.kind)){
  const source=fromUuidSync(area.token,{strict:false}),p={...source._source,...sourcePosition};
  if(distanceAt({...token._source,...data},p)>convertRange(area.kind==='flamingSphere'?5:15)+.01)return false;
 }
 return true;
}

// Native geometry and token containment determine intersections. Subdivision
// detects crossings even when both endpoints are outside; bisection locates
// the boundary. Distances retain the scene's diagonal/grid measurement rule.
export function areaPath(area,token,path,{sourcePosition}={}){
 const regions=areaRegions(area,{sourcePosition});let distance=0,entered=false;
 const rivals=activeAreas().filter(other=>stronger(other,area)).map(other=>({other,regions:areaRegions(other)}));
 const inside=p=>areaContainsToken(area,token,{position:p,sourcePosition,regions})&&!rivals.some(({other,regions})=>areaContainsToken(other,token,{position:sourcePosition?undefined:p,regions}));
 for(let k=1;k<path.length;k++){
  const a=path[k-1],b=path[k],teleport=b.teleport??CONFIG.Token.movement.actions[b.action]?.teleport;
  if(teleport){if(!inside(a)&&inside(b))entered=true;continue;}
  const physical=Math.hypot(b.x-a.x,b.y-a.y,((b.elevation??0)-(a.elevation??0))/canvas.scene.grid.distance*canvas.scene.grid.size);
  if(!physical)continue;
  const length=canvas.grid.measurePath([a,b]).distance,n=Math.max(1,Math.ceil(physical/Math.max(1,px(.25)))),at=t=>({...a,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,elevation:a.elevation+(b.elevation-a.elevation)*t});
  let previous=inside(a);
  for(let j=1;j<=n;j++){
   const lo=(j-1)/n,hi=j/n,current=inside(at(hi));let portion=previous?hi-lo:0;
   if(current!==previous){let l=lo,h=hi;for(let s=0;s<16;s++){const m=(l+h)/2;if(inside(at(m))===previous)l=m;else h=m;}const boundary=(l+h)/2;portion=previous?boundary-lo:hi-boundary;if(current)entered=true;}
   distance+=portion*length;previous=current;
  }
 }
 return {distance,entered};
}
export function movementAreaEvents(token,move){
 const path=[clone(move.origin),...move.passed.waypoints.map(p=>({x:p.x,y:p.y,elevation:p.elevation,action:p.action,teleport:p.teleport,level:p.level}))],events=[];
 if(path.length<2)return events;
 const key=`${move.id}:${JSON.stringify(path)}`;
 for(const area of activeAreas()){
  if(area.kind==='environment')continue;
  if(['stoneWall','fog','entangle'].includes(area.kind)||!webEntryAllowed(area,token))continue;
  if(['gust','flamingSphere','adeptStorm','adeptRubble'].includes(area.kind))continue; // These have turn triggers, not entry damage. Sphere ramming is a command.
  if(area.kind==='guardians'&&area.token===token.uuid){
   if(area.edition!=='2024')continue;
   for(const target of canvas.scene.tokens.filter(t=>t.actor&&!area.excluded.includes(t.uuid))){
    const origin=path[0],relative=path.map(p=>({...target._source,x:target.x-(p.x-origin.x),y:target.y-(p.y-origin.y),elevation:target.elevation-(p.elevation-origin.elevation),action:p.action,teleport:p.teleport}));
    if(areaPath(area,target,relative,{sourcePosition:origin}).entered)events.push({area:area.effect.uuid,target:target.uuid,reason:'entry',key,turn:areaTurn()});
   }
  }else {
   const hit=areaPath(area,token,path);
   if(area.kind==='spikes'&&hit.distance>.001)events.push({area:area.effect.uuid,target:token.uuid,reason:'distance',distance:hit.distance,key,turn:areaTurn()});
   else if(area.kind!=='spikes'&&hit.entered)events.push({area:area.effect.uuid,target:token.uuid,reason:'entry',key,turn:areaTurn()});
  }
 }
 return events;
}
// Reappearing is an entry even when the token returns to the same coordinates.
// It covers no distance, so Spike Growth cannot deal movement damage here.
export function appearanceAreaEvents(token,key){
 const events=[];
 for(const area of activeAreas()){
  if(!['guardians','fireWall','grease','web'].includes(area.kind)||!webEntryAllowed(area,token))continue;
  const targets=area.kind==='guardians'&&area.token===token.uuid?(area.edition==='2024'?canvas.scene.tokens.filter(t=>t.actor):[]):[token];
  for(const target of targets)if(areaContainsToken(area,target))events.push({area:area.effect.uuid,target:target.uuid,reason:'entry',key:`arrival:${key}:${token.uuid}`,turn:areaTurn()});
 }
 return events;
}
export function turnAreaEvents(combat,previous,phase){
 const c=phase==='end'?combat.combatants.get(previous?.id):combat.combatant,event=phase==='end'?previous?.key:`${combat.round}:${combat.turn}`;
 if(!c?.actor||!event)return [];
 const token=c.token??canvas.scene.tokens.find(t=>t.actor?.uuid===c.actor.uuid);if(!token)return [];
 const events=activeAreas().filter(a=>['fireWall','grease','flamingSphere','adeptStorm'].includes(a.kind)?phase==='end':a.kind==='web'?phase==='start':['guardians','gust'].includes(a.kind)&&phase===(a.edition==='2024'?'end':'start')).filter(a=>areaContainsToken(a,token,{hot:a.kind==='fireWall'})).map(a=>({area:a.effect.uuid,target:token.uuid,reason:phase,key:`turn:${combat.id}:${event}:${phase}`,turn:`${combat.id}:${event}`}));
 if(phase==='start')for(const a of activeAreas().filter(a=>a.kind==='web'&&webFireContains(a,token)))events.unshift({area:a.effect.uuid,target:token.uuid,reason:'webFire',key:`turn:${combat.id}:${event}:webFire`,turn:`${combat.id}:${event}`});return events;
}
export async function acceptAreaEvent(event){
 const area=activeAreas().find(a=>a.effect.uuid===event.area),target=fromUuidSync(event.target,{strict:false});if(!area||!target?.actor||deadActor(target.actor))return null;
 if(event.reason!=='distance'&&activeAreas().some(other=>stronger(other,area)&&(event.reason!=='webFire'||webFireContains(other,target))&&areaContainsToken(other,target,{hot:event.reason==='end'&&other.kind==='fireWall'})))return null;
 const ledger=area.ledger??{},record=ledger[target.id]??{seen:[],distance:0};
 if(record.seen.includes(event.key))return null;
 record.seen=[...record.seen.slice(-49),event.key];
 let count=1;
 if(area.kind==='spikes'){const distance=record.distance+event.distance;count=Math.floor((distance+.005)/convertRange(5));record.distance=Math.max(0,distance-count*convertRange(5));}
 else if(area.kind!=='grease'&&!(area.kind==='web'&&area.edition==='2014'&&event.reason==='entry')){const once=area.kind==='guardians'&&area.edition==='2024'?'save':event.reason;if(record[once]===event.turn)count=0;record[once]=event.turn;}
 ledger[target.id]=record;await area.effect.update({[`flags.${ID}.recipe.area.ledger`]:ledger});
 return count?{area,target,count}:null;
}

let syncTask;
export function syncAreas(){if(!canvas.ready||isRestoring())return Promise.resolve();return syncTask??=(doSync().finally(()=>{syncTask=null;}));}
async function doSync(){
 await expireUnsupportedWebs();
 let areas=activeAreas();const desired=new Set(),desiredRegions=new Set(),stoneRegions=new Set(),slow=new Map();
 const fire=areas.filter(a=>['fireWall','flamingSphere'].includes(a.kind)).flatMap(a=>a.kind==='fireWall'?areaRegions(a):fromUuidSync(a.token,{strict:false})?[fireTargetRegion(fromUuidSync(a.token))]:[]);if(fire.length)await igniteWebs(fire,{source:'persistent-fire'});areas=activeAreas();await reconcileRestraintAreas(areas);
 await syncStoneAreas(areas);
 for(const area of areas){
  desired.add(area.effect.uuid);
  if(area.kind==='stoneWall'){stoneRegions.add(area.effect.uuid);continue;}
  const geometry=geometries(area);if(area.kind==='fireWall')geometry.push(...areaRegions(area,{hot:true}).map(r=>({shapes:r.toObject().shapes,elevation:r.toObject().elevation,levels:r.toObject().levels,restriction:{enabled:false}})));
  const data=geometry.map((d,index)=>({...d,name:area.effect.name+(index?(area.kind==='web'?' · слой '+(index+1):' · горячая сторона'):''),color:area.kind==='adeptStorm'?'#8497e4':area.kind==='adeptRubble'?'#bf9056':area.kind==='web'?'#b8bac5':area.kind==='entangle'?'#5c9748':area.kind==='fog'?'#9ca8af':area.kind==='grease'?'#a1a462':area.kind==='spikes'?'#6d973c':area.kind==='guardians'?'#dfc26f':index?'#9f442e':'#ec632d',visibility:CONST.REGION_VISIBILITY.ALWAYS,highlightMode:'coverage',flags:{[ID]:{persistentArea:area.effect.uuid,index}},behaviors:['spikes','grease','web','entangle','adeptStorm','adeptRubble'].includes(area.kind)?[{type:'dnd5e.difficultTerrain',system:{magical:true,types:[],ignoredDispositions:[]}}]:[]}));
  for(const [index,d] of data.entries()){
   desiredRegions.add(area.effect.uuid+':'+index);
   const old=canvas.scene.regions.find(r=>r.getFlag(ID,'persistentArea')===area.effect.uuid&&r.getFlag(ID,'index')===index);
   if(!old)await canvas.scene.createEmbeddedDocuments('Region',[d]);
   else if(JSON.stringify(old._source.shapes)!==JSON.stringify(new CONFIG.Region.documentClass(d,{parent:canvas.scene})._source.shapes)||old.elevation.bottom!==d.elevation.bottom||old.elevation.top!==d.elevation.top)await old.update({shapes:d.shapes,elevation:d.elevation});
  }
  if(area.kind==='guardians')for(const t of canvas.scene.tokens)if(t.actor&&areaContainsToken(area,t))slow.set(t.actor.uuid,area);
  if(area.kind==='fireWall'){
   const s=area.geometry[0].shapes[0],segments=[];
   if(s.type==='ring')for(let n=0;n<48;n++){const a=n*Math.PI/24,b=(n+1)*Math.PI/24;segments.push([s.x+s.radius*Math.cos(a),s.y+s.radius*Math.sin(a),s.x+s.radius*Math.cos(b),s.y+s.radius*Math.sin(b)]);}
   else {const angle=s.rotation*Math.PI/180;segments.push([s.x,s.y,s.x+s.length*Math.cos(angle),s.y+s.length*Math.sin(angle)]);}
   for(const [index,c] of segments.entries()){
    const old=canvas.scene.walls.find(w=>w.getFlag(ID,'persistentArea')===area.effect.uuid&&w.getFlag(ID,'index')===index),bounds=area.geometry[0].elevation;
    if(!old)await canvas.scene.createEmbeddedDocuments('Wall',[{c:c.map(Math.round),levels:area.geometry[0].levels,move:0,sight:CONST.EDGE_SENSE_TYPES.NORMAL,light:CONST.EDGE_SENSE_TYPES.NORMAL,sound:0,flags:{[ID]:{persistentArea:area.effect.uuid,index,areaBounds:bounds}}}]);
    else if(JSON.stringify(old.getFlag(ID,'areaBounds'))!==JSON.stringify(bounds))await old.setFlag(ID,'areaBounds',bounds);
   }
  }
 }
 const stale=canvas.scene.regions.filter(r=>{const effect=r.getFlag(ID,'persistentArea');return effect&&!stoneRegions.has(effect)&&!desiredRegions.has(effect+':'+r.getFlag(ID,'index'));});if(stale.length)await canvas.scene.deleteEmbeddedDocuments('Region',stale.map(r=>r.id));
 const walls=canvas.scene.walls.filter(w=>w.getFlag(ID,'persistentArea')&&!desired.has(w.getFlag(ID,'persistentArea')));if(walls.length)await canvas.scene.deleteEmbeddedDocuments('Wall',walls.map(w=>w.id));
 for(const actor of actors()){
  const effects=actor.effects.filter(e=>e.getFlag(ID,'areaSlow')),want=slow.get(actor.uuid);
  if(!want){if(effects.length)await deleteEffects(actor,effects.map(e=>e.id));continue;}
  if(effects.length===1)continue;
  if(effects.length)await deleteEffects(actor,effects.map(e=>e.id));
  await actor.createEmbeddedDocuments('ActiveEffect',[{name:`${want.effect.name} · скорость ÷2`,img:want.effect.img,type:'base',transfer:false,system:{changes:['walk','fly','swim','climb','burrow'].map(k=>change(`system.attributes.movement.${k}`,0.5,'multiply'))},flags:{[ID]:{areaSlow:true}}}]);
 }
}

import {environmentOptions,validateEnvironment,environmentPlacement,environmentGeometry} from './environment.mjs';
