import {nativeSummonRule} from './summon-rules.mjs';
import {capture,fingerprint,turn} from './state.mjs';
import {gm} from './transport.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';

/** Confirmed legacy Conjure rules use a native CR picker. Retain the activity
 * ID, source Item, slot scaling and metamagic-adjusted range/duration. */
export function conjureActivity(activity){
 const rule=nativeSummonRule(activity.item);if(!rule?.control||activity.type!=='summon')return activity;
 const kind=rule.control,level=Number(activity.getRollData({deterministic:true}).item.level),id=activity.id;
 if(!['fey','elemental'].includes(kind))return activity;
 return activity.item.clone({[`system.activities.${id}.summon.mode`]:'cr',
  [`system.activities.${id}.profiles`]:[{_id:'nfConjureChoice1',name:kind==='fey'?'Фея или животное':'Элементаль',count:'1',cr:String(level),types:kind==='fey'?['fey','beast']:['elemental'],level:{min:null,max:null}}],
  [`system.activities.${id}.creatureTypes`]:[kind==='fey'?'fey':'elemental'],[`system.activities.${id}.match.disposition`]:true
 },{keepId:true}).system.activities.get(id);
}
function unchanged(tx,before,clock){if(turn()!==clock||fingerprint(capture(tx.scope))!==before){const error=Error('Участники изменились во время выбора области стихии.');error.nativeFlowConflict=true;throw error;}}
/** Foundry has no universal terrain/material data. A real selected source area
 * and an explicit GM confirmation replace guessing from a map image. */
export async function prepareConjureOrigin(activity,tx,{config={},rpc,owner}={}){
 if(nativeSummonRule(activity.item)?.control!=='elemental')return null;
 const caster=canvas.scene.tokens.find(t=>t.actor?.uuid===activity.actor.uuid);if(!caster)throw Error('Для призыва нужен токен заклинателя.');
 const before=fingerprint(capture(tx.scope)),clock=turn(),maximum=convertRange(Number(activity.range.value)||0,activity.range.units),saved=tx.summonElement;
 const point=config.elementOrigin??saved?.point??await rpc(owner(activity.actor),'maneuver-destination',{token:caster.uuid,maximum});unchanged(tx,before,clock);
 validateConjureOrigin(activity,point);
 let element=saved?.element;
 if(!element){element=await rpc(gm(),'choose',{actor:activity.actor.uuid,title:'Мастер · область стихии объёмом с 10-футовый куб',choices:[{id:'air',name:'Воздух'},{id:'earth',name:'Земля'},{id:'fire',name:'Огонь'},{id:'water',name:'Вода'},{id:'cancel',name:'Подходящей области здесь нет'}]});unchanged(tx,before,clock);}
 if(!['air','earth','fire','water'].includes(element))throw Error('Мастер не подтвердил область стихии. Ресурсы не потрачены.');
 return tx.summonElement={point:{x:point.x,y:point.y,elevation:point.elevation??0},element};
}
export function validateConjureOrigin(activity,point){
 if(!point||!['x','y','elevation'].every(k=>Number.isFinite(point[k])))throw Error('Укажите область стихии.');
 const caster=canvas.scene.tokens.find(t=>t.actor?.uuid===activity.actor.uuid),target={...point,width:2,height:2,depth:2},maximum=convertRange(Number(activity.range.value)||0,activity.range.units);
 if(!caster||distanceAt(caster,target)>maximum+.01)throw Error('Область стихии вне дистанции заклинания.');
 const grid=canvas.scene.grid,center=t=>({x:t.x+t.width*grid.size/2,y:t.y+t.height*grid.size/2,elevation:(t.elevation??0)+grid.distance/2});
 if(CONFIG.Canvas.polygonBackends.move.testCollision(center(caster),center(target),{type:'move',mode:'any'}))throw Error('Область стихии закрыта сплошной преградой.');
 const bounds=canvas.dimensions.sceneRect;if(point.x<bounds.x||point.y<bounds.y||point.x+2*grid.size>bounds.right||point.y+2*grid.size>bounds.bottom)throw Error('Область стихии должна целиком находиться на сцене.');
}
// Exact PHB native elemental sources. Unknown additional statblocks are checked
// by the GM rather than classifying an elemental by a translated name.
const ELEMENT_SOURCES={
 'Compendium.laaru-dnd5-hw.monsters.Actor.gjHtJBqTBE8FGOll':'water',
 'Compendium.laaru-dnd5-hw.monsters.Actor.Y9UnzitcFp76rhQt':'air',
 'Compendium.laaru-dnd5-hw.monsters.Actor.GvwIu2ijVKLJ8rFB':'earth',
 'Compendium.laaru-dnd5-hw.monsters.Actor.TlvQWedVV0VongAK':'fire'
};
export async function validateConjureSource(activity,source,tx,{rpc}={}){
 if(nativeSummonRule(activity.item)?.control!=='elemental')return;
 const chosen=tx.summonElement;if(!chosen)throw Error('Не выбрана область стихии.');
 const element=ELEMENT_SOURCES[source.uuid];if(element){if(element!==chosen.element)throw Error('Элементаль не соответствует выбранной стихии.');return;}
 const key='summon-element-source:'+source.uuid,before=fingerprint(capture(tx.scope)),clock=turn();let answer=tx.choices[key];
 if(!answer){answer=await rpc(gm(),'choose',{actor:activity.actor.uuid,title:'Мастер · '+source.name+' соответствует выбранной стихии?',choices:[{id:'yes',name:'Да, соответствует'},{id:'no',name:'Нет'}]});unchanged(tx,before,clock);tx.choices[key]=answer;}
 if(answer!=='yes')throw Error('Мастер не подтвердил соответствие элементаля. Ресурсы не потрачены.');
}
export function validateConjurePlacement(activity,positions,origin,template,size){
 if(nativeSummonRule(activity.item)?.control!=='elemental')return;
 validateConjureOrigin(activity,origin?.point);const cube={...origin.point,width:2,height:2,depth:2},dimension=CONFIG.DND5E.actorSizes[size]?.token;
 for(const point of positions){const token={...point,width:dimension??template.prototypeToken.width,height:dimension??template.prototypeToken.height,depth:dimension??template.prototypeToken.depth??1};if(distanceAt(cube,token)>convertRange(10)+.01)throw Error('Элементаль должен появиться в пределах 10 футов от выбранной области.');}
}
