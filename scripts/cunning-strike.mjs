import {ID} from './rules.mjs';
import {identifier,edition} from './library.mjs';
import {applyEffects} from './effects.mjs';
import {saveOptions,automaticFailure} from './conditions.mjs';
import {guardSnapshot,capture,fingerprint,turn,speed,incapacitated,dazedMovementAllowed} from './state.mjs';
import {rpc,owner} from './transport.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';

const feature=(actor,id)=>actor.items.find(i=>identifier(i)===id&&edition(i)==='2024');
const tokenOf=actor=>canvas.scene.tokens.find(t=>t.actor?.uuid===actor.uuid);
const rules=[
 {id:'poison',name:'Отравление',cost:1,save:'con',status:'poisoned',seconds:60,repeat:true},
 {id:'trip',name:'Опрокидывание',cost:1,save:'dex',status:'prone'},
 {id:'withdraw',name:'Отступление',cost:1},
 {id:'daze',name:'Шок',cost:2,save:'con',devious:true,expiry:'targetNextEnd',seconds:12,dazed:true},
 {id:'knockout',name:'Нокаут',cost:6,save:'con',devious:true,status:'unconscious',seconds:60,repeat:true,endOnDamage:true},
 {id:'obscure',name:'Ослепление',cost:3,save:'dex',devious:true,status:'blinded',expiry:'targetNextEnd',seconds:12}
];
const tripSize=target=>['tiny','sm','med','lg'].includes(target.actor.system.traits.size);
export const hasCunningStrike=actor=>!!feature(actor,'cunning-strike');
const hasKit=actor=>actor.items.some(i=>i.type==='tool'&&Number(i.system.quantity)>0&&(identifier(i)==='poisoners-kit'||i.system.type?.baseItem==='pois'));
/** Deduct native Sneak Attack dice, not item uses or an unrelated action. */
export async function prepareCunningStrike(tx,key,activity,target,attack,{choose}){
 const actor=activity.actor,base=feature(actor,'cunning-strike');if(!base||identifier(activity.item)!=='sneak-attack')return activity;
 const parts=activity.damage.parts,partIndex=parts.findIndex(p=>/d6\b/.test(Roll.replaceFormulaData(p.formula,activity.getRollData(),{missing:0})));
 if(partIndex<0)return activity;
 const formula=Roll.replaceFormulaData(parts[partIndex].formula,activity.getRollData(),{missing:0}),match=formula.match(/^\s*\(?\s*(\d+)\s*\)?\s*d6\s*$/i);
 if(!match)throw new Error('В Скрытой атаке не удалось определить число d6 для Хитрого удара. Проверьте формулу урона способности.');
 let remaining=Number(match[1]);const selected=[],maximum=feature(actor,'improved-cunning-strike')?2:1,advanced=feature(actor,'devious-strikes');
 for(let n=0;n<maximum;n++){
  const choices=rules.filter(r=>r.cost<=remaining&&!selected.some(s=>s.id===r.id)&&(!r.devious||advanced)&&(r.id!=='poison'||hasKit(actor))&&(r.id!=='trip'||tripSize(target))&&(r.id!=='withdraw'||speed(actor)>0&&!['grappled','restrained'].some(s=>actor.statuses.has(s))&&dazedMovementAllowed(actor)));
  if(!choices.length)break;
  const choice=await choose(tx,`cunning:${key}:${n}`,actor,`Хитрый удар · ${remaining}d6 Скрытой атаки`,choices.map(r=>({id:r.id,name:r.name,img:(r.devious?advanced:base).img,detail:`Цена ${r.cost}d6 · останется ${remaining-r.cost}d6`})));if(!choice)break;
  const rule=choices.find(r=>r.id===choice);if(!rule)throw new Error('Этот эффект Хитрого удара сейчас недоступен.');
  remaining-=rule.cost;selected.push({...rule,source:(rule.devious?advanced:base).uuid});
 }
 if(!selected.length)return activity;
 attack.cunningStrike=selected;
 tx.results.push({name:actor.name,outcome:`Хитрый удар: ${selected.map(r=>r.name).join(', ')} · Скрытая атака ${remaining}d6`});
 return activity.item.clone({[`system.activities.${activity.id}.damage.parts`]:parts.map((p,n)=>n===partIndex?{...p.toObject(),custom:{enabled:true,formula:remaining?`${remaining}d6`:'0'}}:p.toObject())},{keepId:true}).system.activities.get(activity.id);
}
async function saveEffect(tx,key,source,target,rule,{roll,optionalBonus}){
 if(rule.id==='trip'&&!tripSize(target))return;
 const base=source.system.activities.contents.find(a=>a.type==='save')??source.system.activities.contents[0];if(!base)throw new Error('У Хитрого удара отсутствует активность.');
 // Separate effect keys allow two selected effects from one feature to coexist.
 // The owned source UUID remains unchanged for periodic saves and undo.
 const patch={name:`${source.name} · ${rule.name}`,'system.identifier':`${identifier(source)}-${rule.id}`};
 if(rule.id==='trip')patch[`system.activities.${base.id}.duration`]={override:true,units:'',value:'',concentration:false};
 const item=source.clone(patch,{keepId:true}),a=item.system.activities.get(base.id),dc=8+Number(source.actor.system.abilities.dex.mod)+Number(source.actor.system.attributes.prof);
 const rolls=await roll(tx,`save:cunning:${key}:${rule.id}:${target.id}`,{actor:target.actor.uuid,kind:'save',config:{ability:rule.save,target:dc,rolls:[{options:saveOptions(a,target,rule.save)}]},label:`${rule.name} · ${target.name}`});
 const result=await optionalBonus(tx,`cunning:${key}:${rule.id}:${target.id}`,target.actor,rolls[0],'save'),saved=!automaticFailure(target.actor,rule.save)&&result.total>=dc;
 tx.results.push({name:target.name,token:target.uuid,outcome:saved?'save':'fail',save:result.total,detail:rule.name});
 if(saved)return;
 await applyEffects(a,tx,[target.actor],{extra:{replaceNative:true,...(rule.status?{status:rule.status}:{}),...(rule.expiry?{expiry:rule.expiry}:{}),seconds:rule.seconds??null,...(rule.repeat?{periodic:{when:'end',save:rule.save,dc,endOnSave:true}}:{}),...(rule.endOnDamage?{endOnDamage:true}:{}),...(rule.dazed?{dazed:true}:{}),cunningStrike:rule.id}});
}
function handTargets(actor,original){
 if(!feature(actor,'versatile-trickster'))return [];
 const hands=canvas.scene.tokens.filter(t=>{const origin=t.actor?.flags.dnd5e?.summon?.origin,doc=origin&&fromUuidSync(origin,{strict:false}),item=doc?.item??doc;return item?.actor?.uuid===actor.uuid&&identifier(item)==='mage-hand';});
 return canvas.scene.tokens.filter(t=>t.actor&&t.uuid!==original.uuid&&!hands.some(hand=>hand.id===t.id)&&tripSize(t)&&!t.actor.getFlag(ID,'banishment')&&hands.some(hand=>distanceAt(hand,t)<=convertRange(5)+.01));
}
async function withdraw(tx,key,actor,{move}){
 const token=tokenOf(actor),maximum=speed(actor)/2;
 if(!token||!maximum||incapacitated(actor)||['grappled','restrained'].some(s=>actor.statuses.has(s))||!dazedMovementAllowed(actor))return;
 const expected=guardSnapshot(tx),expectedTurn=turn();tx.destinations??={};
 const destination=Object.hasOwn(tx.destinations,key)?tx.destinations[key]:await rpc(owner(actor),'maneuver-destination',{token:token.uuid,maximum});
 if(expectedTurn!==turn()||expected!==fingerprint(capture(tx.scope))){const error=new Error('Участники изменились во время выбора Отступления.');error.nativeFlowConflict=true;throw error;}
 tx.destinations[key]=destination;if(!destination)return;
 const origin={x:token.x,y:token.y,elevation:token.elevation,action:'walk'},size=canvas.scene.grid.size,w=token.width*size,h=token.height*size,center={x:destination.x+w/2,y:destination.y+h/2};
 const path=[origin,{...destination,action:'walk'}],cost=token.object.measureMovementPath(path,{preview:false}).cost;
 const occupied=canvas.scene.tokens.some(t=>t.id!==token.id&&t.actor&&!t.actor.getFlag(ID,'banishment')&&Math.abs(t.elevation-destination.elevation)<canvas.scene.grid.distance&&destination.x<t.x+t.width*size-.1&&destination.x+w>t.x+.1&&destination.y<t.y+t.height*size-.1&&destination.y+h>t.y+.1);
 if(!['x','y','elevation'].every(k=>Number.isFinite(destination[k]))||destination.elevation!==token.elevation||!Number.isFinite(cost)||cost>maximum+.01||occupied||!canvas.dimensions.sceneRect.contains(center.x,center.y)||token.object.checkCollision(center,{type:'move',mode:'any'}))throw new Error('Для Отступления нужна свободная точка в пределах половины скорости с учётом труднопроходимой местности.');
 const steps=Math.max(1,Math.ceil(Math.hypot(destination.x-origin.x,destination.y-origin.y)/size));
 for(let n=1;n<=steps;n++){
  if(incapacitated(actor)||['grappled','restrained'].some(s=>actor.statuses.has(s))||!dazedMovementAllowed(actor)||speed(actor)<=0)break;
  const point={...destination,x:origin.x+(destination.x-origin.x)*n/steps,y:origin.y+(destination.y-origin.y)*n/steps,action:'walk'};
  if(token.object.measureMovementPath([origin,point],{preview:false}).cost>Math.min(maximum,speed(actor)/2)+.01)break;
  // Displacement is solely the native no-cost/OA transport. Each small step
  // still enters the ordinary area journal, including Spike Growth damage.
  if(!await move(token,[{...point,action:'nativeFlowForced'}],{nativeFlowOpportunityResolved:true,nativeFlowAreasResolved:true,animate:true},tx))break;
 }
 tx.results.push({name:actor.name,outcome:'Отступление без провоцированных атак'});
}
/** Resolve only after the combined weapon and Sneak Attack damage. */
export async function resolveCunningStrike(tx,key,target,attack,api){
 for(const rule of attack?.cunningStrike??[]){
  const source=fromUuidSync(rule.source,{strict:false});if(!source)continue;
  if(rule.id==='withdraw'){await withdraw(tx,'cunning-withdraw:'+key,source.actor,api);continue;}
  await saveEffect(tx,key,source,target,rule,api);
  if(rule.id==='trip'){
   const candidates=handTargets(source.actor,target);if(!candidates.length)continue;
   const choice=await api.choose(tx,'cunning-trickster:'+key,source.actor,'Универсальный обманщик · вторая цель у Волшебной руки',candidates.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));
   const secondary=candidates.find(t=>t.uuid===choice);if(secondary)await saveEffect(tx,key+':trickster',source,secondary,rule,api);
  }
 }
}
