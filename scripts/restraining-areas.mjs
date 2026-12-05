import {ID} from './rules.mjs';
import {clone,actors,deleteEffects} from './state.mjs';
import {convertRange} from './opportunity.mjs';
import {activeAreas,areaContainsToken,areaRegions} from './areas.mjs';
const px=feet=>convertRange(feet)/canvas.scene.grid.distance*canvas.scene.grid.size;
const supported=new Set(['floor','ceiling','wall','anchors','unsupported']);
export const restrainingKind=kind=>['web','entangle'].includes(kind);
export async function webOptions(a){return foundry.applications.api.DialogV2.wait({modal:true,window:{title:a.item.name},content:'<p>Паутина заполняет куб 20 футов между опорами или слой толщиной 5 футов на поверхности. Выберите реальную опору на вашей сцене.</p><label>Опора <select name="support"><option value="floor">Пол · слой 5 футов</option><option value="ceiling">Потолок · слой 5 футов</option><option value="wall">Стена · вертикальный слой 5 футов</option><option value="anchors">Две опоры · полный куб</option><option value="unsupported">Без опоры · опадёт в начале следующего хода</option></select></label>',buttons:[{action:'continue',label:'Разместить',default:true,callback:(_e,b)=>({support:b.form.elements.support.value})},{action:'cancel',label:'Отмена',callback:()=>false}],close:()=>false,rejectClose:false});}
export function validateWebOptions(config={}){if(!supported.has(config.support??'floor'))throw Error('Выберите опору паутины.');}
export function restrainingPlacement(a,kind,config={}){return a.item.clone({[`system.activities.${a.id}.target.override`]:true,[`system.activities.${a.id}.target.template`]:{type:kind==='web'&&config.support==='wall'?'line':'cube',size:'20',width:'5',height:'20',units:'ft',count:'1'}},{keepId:true}).system.activities.get(a.id);}
export function restrainingGeometry(kind,source,data,config={}){
 const shapes=clone(data?.flatMap(d=>d.shapes)??[]),s=shapes[0],base=Number(data?.[0]?.flags?.[ID]?.areaElevation??source.elevation),support=config.support??'floor';if(shapes.length!==1||!Number.isFinite(s.rotation??0)||!Number.isFinite(base))throw Error('Нужна одна область 20 на 20 футов.');
 delete s.constraint;delete s.constraints;let depth=kind==='entangle'?.05:20,bottom=base;
 if(kind==='web'&&support==='wall'){
  if(s.type!=='line'||Math.abs(s.length-px(20))>1||Math.abs(s.width-px(5))>1)throw Error('Вертикальный слой: линия 20 футов, толщиной 5 футов.');
  const r=s.rotation*Math.PI/180,cx=s.x+Math.cos(r)*s.length/2,cy=s.y+Math.sin(r)*s.length/2;shapes[0]={type:'rectangle',x:cx-s.length/2,y:cy-s.width/2,width:s.length,height:s.width,rotation:s.rotation};
 }else if(s.type!=='rectangle'||Math.abs(s.width-px(20))>1||Math.abs(s.height-px(20))>1)throw Error('Нужен квадрат 20 на 20 футов.');
 if(kind==='web'){validateWebOptions(config);if(['floor','ceiling'].includes(support))depth=5;if(support==='ceiling')bottom-=convertRange(5);}
 return[{shapes,elevation:{bottom,top:bottom+convertRange(depth)},levels:[source._source.level],restriction:{enabled:false}}];
}
export function initializeWeb(area,config={}){if(area.kind==='web'){area.web={support:config.support??'floor',created:game.time.worldTime,castTurn:game.combat?.started?`${game.combat.id}:${game.combat.round}:${game.combat.turn}`:null,burns:{}};}}
export function webEntryAllowed(area,token){return area.kind!=='web'||area.edition==='2024'||!game.combat?.started||game.combat.combatant?.actor?.uuid===token.actor?.uuid;}
export function webCells(area){
 const g=area.geometry[0],s=g.shapes[0],step=px(5),height=convertRange(5),cx=s.x+s.width/2,cy=s.y+s.height/2,r=(s.rotation??0)*Math.PI/180,cos=Math.cos(r),sin=Math.sin(r),cells=[];
 for(let z=0;z<Math.ceil((g.elevation.top-g.elevation.bottom)/height);z++)for(let y=0;y<Math.ceil(s.height/step);y++)for(let x=0;x<Math.ceil(s.width/step);x++){
  const width=Math.min(step,s.width-x*step),length=Math.min(step,s.height-y*step),lx=x*step+width/2-s.width/2,ly=y*step+length/2-s.height/2,center={x:cx+lx*cos-ly*sin,y:cy+lx*sin+ly*cos};
  cells.push({id:`${x}:${y}:${z}`,shapes:[{type:'rectangle',x:center.x-width/2,y:center.y-length/2,width,height:length,rotation:s.rotation??0}],elevation:{bottom:g.elevation.bottom+z*height,top:Math.min(g.elevation.top,g.elevation.bottom+(z+1)*height)},levels:g.levels,restriction:{enabled:false}});
 }return cells;
}
export const webBurning=(area,cell)=>{const burn=area.web?.burns?.[cell.id];return !!burn&&game.time.worldTime-burn.started<6;};
export const webBurned=(area,cell)=>{const burn=area.web?.burns?.[cell.id];return !!burn&&game.time.worldTime-burn.started>=6;};
const documentFor=data=>{const r=new CONFIG.Region.documentClass({name:'Паутина',...data},{parent:canvas.scene});r.updateShapeConstraints();return r;};
export function webGeometry(area){
 const cells=webCells(area);if(!cells.some(c=>webBurned(area,c)))return clone(area.geometry);
 // Regions use native planar holes plus independent elevation layers, so a
 // burned 5-foot cube does not erase the entire vertical column of a tall web.
 const layers=new Map();for(const cell of cells){const z=cell.id.split(':')[2];if(!layers.has(z))layers.set(z,{...clone(area.geometry[0]),elevation:cell.elevation});if(webBurned(area,cell))layers.get(z).shapes.push({...cell.shapes[0],hole:true});}
 return [...layers.values()];
}
export function webFireContains(area,token){return webCells(area).some(c=>webBurning(area,c)&&token.testInsideRegion(documentFor(c),token._source));}
// Native Regions are planar prisms. Keep transient spherical contact metadata
// beside their native polygon, never in the journal or persisted Scene geometry.
const fireVolumes=new WeakMap();
function sphereCellContact(region,sphere){
 const cell=region._source.shapes?.find(s=>!s.hole);if(cell?.type!=='rectangle')return false;
 const angle=-(cell.rotation??0)*Math.PI/180,dx=sphere.x-cell.x-cell.width/2,dy=sphere.y-cell.y-cell.height/2;
 const x=dx*Math.cos(angle)-dy*Math.sin(angle),y=dx*Math.sin(angle)+dy*Math.cos(angle),scale=canvas.scene.grid.distance/canvas.scene.grid.size;
 const ox=Math.max(0,Math.abs(x)-cell.width/2)*scale,oy=Math.max(0,Math.abs(y)-cell.height/2)*scale;
 const z=Math.max(region.elevation.bottom,Math.min(region.elevation.top,sphere.elevation)),oz=sphere.elevation-z;
 return ox*ox+oy*oy+oz*oz<sphere.radius*sphere.radius-.000001;
}
export function regionIntersection(a,b){
 const al=a._source?.levels??[],bl=b._source?.levels??[];if(al.length&&bl.length&&!al.some(l=>bl.includes(l)))return false;
 if(Math.min(a.elevation.top,b.elevation.top)-Math.max(a.elevation.bottom,b.elevation.bottom)<=.00001)return false;
 if(![...a.polygonTree].filter(n=>!n.isHole).some(n=>b.polygonTree.intersectPolygon(n.polygon).area>.001))return false;
 const av=fireVolumes.get(a),bv=fireVolumes.get(b);
 return (!av||sphereCellContact(b,av))&&(!bv||sphereCellContact(a,bv));
}
/** Derive finite native fire geometry from this activity and its placed height.
 * Spheres additionally test the true sphere against each rotated web cell.
 */
export function fireAreaRegions(a,data){
 const source=a.getUsageToken?.()??canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor?.uuid),template=a.target?.template??{},units=template.units??'ft';
 const measure=value=>{try{return Number(Roll.safeEval(Roll.replaceFormulaData(String(value??0),a.getRollData(),{missing:0})));}catch{return Number(value)||0;}};
 const size=convertRange(measure(template.size),units),width=convertRange(measure(template.width),units),height=convertRange(measure(template.height),units),out=[];
 for(const row of data??[])for(const shape of row.shapes??[]){
  if(shape.hole)continue;
  const base=Number(row.flags?.[ID]?.areaElevation??source?.elevation??0);if(!Number.isFinite(base))throw Error('Не определена высота огненной области.');
  let sphere,bottom,top;
  if(['sphere','radius'].includes(template.type)&&shape.type==='circle'){
   const radius=shape.radius/canvas.scene.grid.size*canvas.scene.grid.distance;sphere={x:shape.x,y:shape.y,elevation:base,radius};bottom=base-radius;top=base+radius;
  }else if(Number.isFinite(row.elevation?.bottom)&&Number.isFinite(row.elevation?.top)){bottom=row.elevation.bottom;top=row.elevation.top;}
  else if(template.type==='cone'){bottom=base-(height||size);top=base+(height||size);}
  else {bottom=base;top=base+(height||(['cube','cylinder'].includes(template.type)?size:width)||convertRange(5));}
  if(!(top>bottom))throw Error('Некорректная высота огненной области.');
  const region=documentFor({...clone(row),shapes:[clone(shape)],elevation:{bottom,top},levels:row.levels?.length?row.levels:source?[(source._source??source).level]:[]});
  if(sphere)fireVolumes.set(region,sphere);out.push(region);
 }
 return out;
}
export async function igniteWebs(regions,{source}={}){
 if(!regions?.length)return [];
 const changed=[];for(const area of activeAreas().filter(a=>a.kind==='web')){const burns=clone(area.web?.burns??{});let count=0;
  for(const cell of webCells(area)){if(burns[cell.id])continue;const r=documentFor(cell);if(regions.some(other=>regionIntersection(r,other))){burns[cell.id]={started:game.time.worldTime,source};count++;}}
  if(count){await area.effect.setFlag(ID,'recipe.area.web.burns',burns);changed.push({area:area.effect.uuid,count});}
 }return changed;
}
export function fireTargetRegion(token){const size=canvas.scene.grid.size;return documentFor({shapes:[{type:'rectangle',x:token.x,y:token.y,width:token.width*size,height:token.height*size,rotation:0}],elevation:{bottom:token.elevation,top:token.elevation+Math.max(.05,token.depth??1)*canvas.scene.grid.distance},levels:[token._source.level]});}
export async function expireUnsupportedWebs(){
 for(const actor of actors())for(const effect of [...actor.effects]){const area=effect.getFlag(ID,'recipe')?.area;if(area?.kind!=='web'||area.web?.support!=='unsupported')continue;
  const clock=game.combat?.started?`${game.combat.id}:${game.combat.round}:${game.combat.turn}`:null,ended=clock?game.combat.combatant?.actor?.uuid===actor.uuid&&clock!==area.web.castTurn:game.time.worldTime-area.web.created>=6;if(!ended)continue;
  const concentration=fromUuidSync(effect.getFlag(ID,'concentration'),{strict:false});if(concentration)await concentration.delete();if(actor.effects.has(effect.id))await effect.delete();
 }
}
export async function reconcileRestraintAreas(areas){
 for(const actor of actors())for(const e of [...actor.effects]){const ref=e.getFlag(ID,'recipe')?.areaRestraint;if(!ref)continue;const effect=fromUuidSync(ref.area,{strict:false}),area=effect&&{effect,...clone(effect.getFlag(ID,'recipe')?.area)},token=fromUuidSync(ref.token,{strict:false});
  if(!area||!effect.active||effect.duration.expired||ref.kind==='web'&&(!token||token.parent===canvas.scene&&!areaContainsToken(area,token)))await deleteEffects(actor,[e.id]);
 }
 const desired=new Set();for(const area of areas.filter(a=>a.kind==='web'))for(const cell of webCells(area).filter(c=>webBurning(area,c))){const key=area.effect.uuid+':'+cell.id;desired.add(key);if(!canvas.scene.regions.some(r=>r.getFlag(ID,'webFire')===key))await canvas.scene.createEmbeddedDocuments('Region',[{...cell,name:area.effect.name+' · горящий участок',color:'#f06c24',visibility:CONST.REGION_VISIBILITY.ALWAYS,highlightMode:'coverage',flags:{[ID]:{webFire:key}}}]);}
 const stale=canvas.scene.regions.filter(r=>r.getFlag(ID,'webFire')&&!desired.has(r.getFlag(ID,'webFire')));if(stale.length)await canvas.scene.deleteEmbeddedDocuments('Region',stale.map(r=>r.id));
}
export function webSightBetween(observer,target){
 if(!observer||!target||observer.parent!==canvas.scene||target.parent!==canvas.scene)return false;
 const size=canvas.scene.grid.size,point=t=>({x:t.x+t.width*size/2,y:t.y+t.height*size/2,elevation:t.elevation+(t.depth??1)*canvas.scene.grid.distance/2}),a=point(observer),b=point(target),steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/px(.25)),Math.ceil(Math.abs(b.elevation-a.elevation)/convertRange(.25)));
 return activeAreas().filter(w=>w.kind==='web').some(w=>areaRegions(w).some(r=>{if(r.levels.size&&!r.levels.has(observer._source.level)&&!r.levels.has(target._source.level))return false;for(let i=0;i<=steps;i++){const t=i/steps;if(r.testPoint({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,elevation:a.elevation+(b.elevation-a.elevation)*t}))return true;}return false;}));
}
export function webPerceptionRelevant(actor){const tokens=canvas.scene.tokens.filter(t=>t.actor?.uuid===actor.uuid),targets=[...game.user.targets].map(t=>t.document??t);return activeAreas().filter(a=>a.kind==='web').some(a=>tokens.some(t=>areaContainsToken(a,t)))||tokens.some(t=>targets.some(other=>webSightBetween(t,other)));}
/** Only an explicitly visual observation gets the obscurity modifier. Native
 * advantage fields still resolve cancellation, suppression and overrides. */
export function webPassivePerception(observer,target,sightOnly=false){
 const actor=observer?.actor,base=Number(actor?.system.skills.prc.passive??0);if(!sightOnly||!webSightBetween(observer,target))return base;
 const skill=actor.system.skills.prc,ability=skill.ability??'wis',paths=[`abilities.${ability}.check.roll.mode`,'skills.prc.roll.mode','rolls.ability.check.mode','rolls.ability.skill.mode'],Field=dnd5e.dataModels.fields.AdvantageModeField,counts=dnd5e.documents.AppliedRules.collect('check:advantage',actor).filterWith(actor.getRollData()).toAdvantageCounts(),old=Field.combineFields(actor.system,paths,clone(counts))?.mode??0;
 counts.disadvantages.count++;if(actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.sightPerceptionAdvantage))counts.advantages.count++;
 const mode=Field.combineFields(actor.system,paths,counts)?.mode??0;return base+(mode-old)*CONFIG.DND5E.skillPassive.modifier;
}
export async function configureWebPerception(rolls,config,{choose}={}){
 const actor=config.subject?.documentName==='Actor'?config.subject:config.subject?.actor;if(config.skill!=='prc'||!actor||!rolls.length||!webPerceptionRelevant(actor))return;
 const selected=await choose({actor:actor.uuid,title:'Паутина · видимость',choices:[{id:'sight',name:'Восприятие основано на зрении в паутине',detail:'Слабая заслонённость · помеха'},{id:'other',name:'Другое чувство или объект вне паутины'}]});if(selected!=='sight')return;
 for(const r of rolls){if(r._evaluated)continue;r.options.disadvantage=true;delete r.options.advantageMode;r.configureModifiers();r.resetFormula();}
}

export function fireAreaCanAffectWeb(a,data){if(!data?.length||!a.target?.template?.type||!a.damage?.parts?.some(p=>p.types?.size===1&&p.types.has('fire')))return false;const fire=fireAreaRegions(a,data);return activeAreas().filter(w=>w.kind==='web').some(w=>webCells(w).filter(c=>!w.web?.burns?.[c.id]).some(c=>{const cell=documentFor(c);return fire.some(f=>regionIntersection(cell,f));}));}
