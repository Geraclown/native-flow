import {ID} from './rules.mjs';
import {nativeSummonRule} from './summon-rules.mjs';
import {capture,fingerprint,turn,incapacitated} from './state.mjs';
import {gm,isGM} from './transport.mjs';
import {releaseManagedSummonControl,syncManagedSummons,recordManagedSummon} from './summons.mjs';

const copy=x=>foundry.utils.deepClone(x);
export const demonKind=a=>nativeSummonRule(a.item)?.control;
export const isDemonSummon=a=>['greater-demon','lesser-demon'].includes(demonKind(a));
export function demonActivity(activity,group=null){
 if(activity.type!=='summon'||!isDemonSummon(activity))return activity;
 const kind=demonKind(activity),id=activity.id,level=Number(activity.getRollData({deterministic:true}).item.level),greater=kind==='greater-demon';
 const count=greater?1:(group?.count??2)*(level>=8?3:level>=6?2:1),cr=greater?level+1:group?.cr??1;
 return activity.item.clone({[`system.activities.${id}.summon.mode`]:'cr',[`system.activities.${id}.profiles`]:[{_id:'nfDemonChoice001',name:'Демон',count:String(count),cr:String(cr),types:['fiend'],level:{min:null,max:null}}],[`system.activities.${id}.match.disposition`]:true},{keepId:true}).system.activities.get(id);
}
function unchanged(tx,before,clock){if(turn()!==clock||fingerprint(capture(tx.scope))!==before){const error=Error('Участники изменились во время выбора демона.');error.nativeFlowConflict=true;throw error;}}
export async function prepareDemonSummon(activity,tx,{choose,roll,rpc}){
 if(!isDemonSummon(activity))return activity;
 if(demonKind(activity)==='lesser-demon'){
  const value=(await roll(tx,'summon:demon-table',{actor:activity.actor.uuid,kind:'formula',formula:'1d6',label:'Призыв низших демонов · группа'}))[0].total;
  tx.demonGroup=value<=2?{count:2,cr:1}:value<=4?{count:4,cr:.5}:{count:8,cr:.25};
 }
 if(!tx.summonDemon){
  const before=fingerprint(capture(tx.scope)),clock=turn(),circle=await choose(tx,'summon:blood-circle',activity.actor,'Начертить защитный круг кровью?',[{id:'yes',name:'Начертить круг · кровь будет израсходована'},{id:'no',name:'Без круга'}]);unchanged(tx,before,clock);
  let confirmed=false;if(circle==='yes'){
   const answer=await rpc(gm(),'choose',{actor:activity.actor.uuid,title:'Мастер · кровь гуманоида, умершего за последние 24 часа, имеется?',choices:[{id:'yes',name:'Да, реагент использован для круга'},{id:'no',name:'Нет'}]});unchanged(tx,before,clock);if(answer!=='yes')throw Error('Для круга нужен указанный в заклинании реагент. Ресурсы не потрачены.');confirmed=true;
  }
  const token=canvas.scene.tokens.find(t=>t.actor?.uuid===activity.actor.uuid),grid=canvas.scene.grid;if(!token)throw Error('Для призыва нужен токен заклинателя.');
  tx.summonDemon={circle:confirmed?{id:foundry.utils.randomID(),scene:canvas.scene.id,x:token.x+token.width*grid.size/2,y:token.y+token.height*grid.size/2,radius:Math.hypot(token.width,token.height)*grid.size/2,elevation:token.elevation}:null};
 }
 return demonActivity(activity,tx.demonGroup);
}
export async function validateDemonSource(activity,source,tx,{rpc}){
 if(!isDemonSummon(activity))return;
 const subtype=source.system.details.type.subtype?.trim().toLowerCase();if(['demon','демон','демоны'].includes(subtype))return;
 // Type fiend alone includes devils, yugoloths and other non-demons. Only the
 // source's structured subtype or explicit GM confirmation authorizes a demon.
 const key='summon:demon-type:'+source.uuid,before=fingerprint(capture(tx.scope)),clock=turn();let answer=tx.choices[key];
 if(!answer){answer=await rpc(gm(),'choose',{actor:activity.actor.uuid,title:'Мастер · '+source.name+' является демоном?',choices:[{id:'yes',name:'Да, это демон'},{id:'no',name:'Нет'}]});unchanged(tx,before,clock);tx.choices[key]=answer;}
 if(answer!=='yes')throw Error('Это заклинание призывает только демонов. Ресурсы не потрачены.');
}
export function demonControl(activity,tx,concentration){
 const kind=demonKind(activity);if(!isDemonSummon(activity))return null;
 const dc=activity.item.system.activities.find(a=>a.type==='save')?.save.dc.value??activity.actor.system.attributes.spell.dc;if(kind==='greater-demon'&&!Number.isFinite(dc))throw Error('Не удалось вычислить сложность контроля демона.');
 return {kind,concentration:concentration?.uuid,released:kind==='lesser-demon',dc,circle:tx.summonDemon?.circle??null};
}
export async function finishDemonSummon(activity,tx,effect,tokens){
 if(!isDemonSummon(activity))return;const control=effect.getFlag(ID,'recipe').summon.control;
 if(demonKind(activity)==='greater-demon')for(const token of tokens){
  await token.actor.createEmbeddedDocuments('ActiveEffect',[{name:'Контроль демона · спасбросок Харизмы',img:activity.item.img,type:'base',transfer:false,system:{changes:[]},start:ActiveEffect.implementation.getEffectStart(),duration:{value:null,units:'',expiry:null},flags:{[ID]:{managed:true,source:activity.item.uuid,sourceActor:activity.actor.uuid,demonControl:effect.uuid,recipe:{periodic:{when:'end',save:'cha',dc:control.dc,endOnSave:false,demonControl:effect.uuid}}}}}]);await recordManagedSummon(token);
 }
 if(control.circle)tx.results.push({name:activity.actor.name,outcome:'Кровавый круг защищает находящихся внутри; использованная кровь расходуется',bloodCircle:true});
}
export async function demonSaveOptions(tx,p,{choose}){
 if(!p.demonControl)return {};
 const effect=fromUuidSync(p.demonControl,{strict:false}),caster=effect?.parent;if(!effect||!caster||incapacitated(caster))return {};
 const answer=await choose(tx,'demon:true-name',caster,'Произнести истинное имя демона?',[{id:'name',name:'Произнести известное истинное имя · помеха спасброску'},{id:'normal',name:'Обычный спасбросок'}]);return {disadvantage:answer==='name'};
}
export async function releaseDemonAfterSave(p,saved){
 if(!saved||!p.demonControl)return;
 const effect=fromUuidSync(p.demonControl,{strict:false});if(!effect)return;
 const rule=effect.getFlag(ID,'recipe').summon;
 for(const r of rule.tokens){const actor=game.scenes.get(rule.scene)?.tokens.get(r.token._id)?.actor,ids=actor?.effects.filter(e=>e.getFlag(ID,'demonControl')===effect.uuid).map(e=>e.id);if(ids?.length)await actor.deleteEmbeddedDocuments('ActiveEffect',ids);}
 await releaseManagedSummonControl(effect);await syncManagedSummons();
}
export async function resolveDemonRelease(tx,{roll}){
 for(const uuid of new Set((tx.before??capture(tx.scope)).map(row=>row.uuid))){const actor=fromUuidSync(uuid,{strict:false});if(!actor)continue;
  for(const effect of [...actor.effects]){const rule=effect.getFlag(ID,'recipe')?.summon;if(!rule?.control?.awaitingRelease)continue;
   const token=game.scenes.get(rule.scene)?.tokens.get(rule.tokens.find(r=>!r.deleted)?.token._id);if(!token)continue;
   const value=(await roll(tx,'summon:release:'+effect.id,{actor:token.actor.uuid,kind:'formula',formula:'1d6',label:'Неконтролируемый демон · раундов до исчезновения'}))[0].total;
   const seconds=value*6,next=copy(rule);next.control.awaitingRelease=false;next.control.releaseExpiresAt=game.time.worldTime+seconds;
   // This is a new 1d6-round delay from concentration ending, not the original
   // spell's remaining duration or the original caster's later end-of-turn.
   await effect.update({[`flags.${ID}.recipe.summon`]:next,[`flags.${ID}.started`]:game.time.worldTime,[`flags.${ID}.seconds`]:seconds,start:ActiveEffect.implementation.getEffectStart(),duration:{value:seconds,units:'seconds',expiry:null,expired:false}},{nativeFlowSummonSync:true});
   tx.results.push({name:token.name,outcome:`Неконтролируемый демон исчезнет через ${value} раунд.`,releaseRounds:value});
  }
 }
}
function activeCircle(actor){
 const link=actor?.token?.getFlag(ID,'managedSummon'),effect=link&&fromUuidSync(link.effect,{strict:false}),rule=effect?.getFlag(ID,'recipe')?.summon;
 return rule?.control?.circle&&rule.control.concentration&&fromUuidSync(rule.control.concentration,{strict:false})?rule.control.circle:null;
}
function inside(circle,token){const size=game.scenes.get(circle.scene).grid.size;return Math.abs((token.elevation??0)-circle.elevation)<.01&&Math.hypot(token.x+token.width*size/2-circle.x,token.y+token.height*size/2-circle.y)+Math.hypot(token.width,token.height)*size/2<=circle.radius+.1;}
export function validateDemonTargets(activity,targets){
 if(!['attack','save','damage'].includes(activity.type))return;
 const circle=activeCircle(activity.actor);if(circle&&targets.some(t=>t.parent.id===circle.scene&&inside(circle,t)))throw Error('Призванный демон не может атаковать находящихся внутри кровавого круга.');
}
export function demonMovementAllowed(token,path){
 const circle=activeCircle(token.actor);if(!circle||circle.scene!==token.parent.id||!path.length)return true;const grid=token.parent.grid.size,radius=circle.radius+Math.hypot(token.width,token.height)*grid/2;
 let start={x:token.x+token.width*grid/2,y:token.y+token.height*grid/2,elevation:token.elevation};
 for(const point of path){const end={x:point.x+token.width*grid/2,y:point.y+token.height*grid/2,elevation:point.elevation??start.elevation};if(Math.abs(end.elevation-circle.elevation)<.01||Math.abs(start.elevation-circle.elevation)<.01){
  const dx=end.x-start.x,dy=end.y-start.y,t=point.teleport?1:Math.max(0,Math.min(1,((circle.x-start.x)*dx+(circle.y-start.y)*dy)/(dx*dx+dy*dy||1))),distance=Math.hypot(start.x+t*dx-circle.x,start.y+t*dy-circle.y);
  if(distance<radius-.1)return false;
 }start=end;}return true;
}
export async function syncDemonCircles(effects){
 if(!isGM())return;const circles=new Map();for(const effect of effects){const control=effect.getFlag(ID,'recipe')?.summon?.control,circle=control?.circle;if(circle&&control.concentration&&fromUuidSync(control.concentration,{strict:false}))circles.set(effect.uuid,{effect,circle});}
 for(const scene of game.scenes){
  const stale=scene.regions.filter(r=>r.getFlag(ID,'demonCircle')&&!circles.has(r.getFlag(ID,'demonCircle')));if(stale.length)await scene.deleteEmbeddedDocuments('Region',stale.map(r=>r.id),{nativeFlowSummonSync:true});
  for(const [uuid,{effect,circle}]of circles)if(circle.scene===scene.id&&!scene.regions.some(r=>r.getFlag(ID,'demonCircle')===uuid))await scene.createEmbeddedDocuments('Region',[{_id:circle.id,name:effect.name+' · кровавый круг',color:'#b52a31',visibility:CONST.REGION_VISIBILITY.ALWAYS,shapes:[{type:'ellipse',x:circle.x,y:circle.y,radiusX:circle.radius,radiusY:circle.radius,rotation:0}],elevation:{bottom:circle.elevation,top:circle.elevation+scene.grid.distance},flags:{[ID]:{demonCircle:uuid}}}],{keepId:true,nativeFlowSummonSync:true});
 }
}
