import {ID} from './rules.mjs';
import {castingRules,counteredSpellLevel} from './counterspell.mjs';
import {identifier,edition,profile,projectileCount,adaptActivity,spellLike,castsSpell} from './library.mjs';
import {durationSeconds,recipes,change} from './effects.mjs';
import {clone,combatFor,onTurn,turn,capture,fingerprint,actors,allowMultipleSpells} from './state.mjs';
import {rpc,owner} from './transport.mjs';
import {rangeDistance} from './conditions.mjs';
import {convertRange} from './opportunity.mjs';

export const metamagicTypes=['careful-spell','distant-spell','empowered-spell','extended-spell','heightened-spell','quickened-spell','seeking-spell','subtle-spell','transmuted-spell','twinned-spell'];
const data=value=>value?.toObject?.()??clone(value??{});
const elemental=new Set(['acid','cold','fire','lightning','poison','thunder']);
const afterRoll=new Set(['seeking-spell','empowered-spell']);
const owned=(actor,id)=>actor.items.find(i=>identifier(i)===id);
const innate=actor=>recipes(actor).some(r=>r.innateSorcery);
const optionLimit=actor=>innate(actor)&&owned(actor,'sorcery-incarnate')?2:1;
const level=a=>Number(a.item.system.level)+(Number(a.item.getFlag('dnd5e','scaling'))||0);
const castTurn=actor=>{const c=combatFor(actor);return c?`${c.id}:${c.round}:${c.turn}`:null;};
export const metamagicData=a=>a?.item?.getFlag(ID,'metamagic');
export const knownMetamagic=actor=>actor.items.filter(i=>metamagicTypes.includes(identifier(i)));
const pools=actor=>actor.items.filter(i=>['font-of-magic','metamagic-adept'].includes(identifier(i))&&Number(i.system.uses.max)>0);
const points=actor=>pools(actor).reduce((n,i)=>n+Math.max(0,Number(i.system.uses.value)||0),0);
const apotheosis=actor=>innate(actor)&&owned(actor,'arcane-apotheosis')&&onTurn(actor)&&(!combatFor(actor)||actor.getFlag(ID,'once')?.arcaneApotheosis!==castTurn(actor));
export function metamagicCost(item,a){const id=identifier(item),legacy=edition(item)==='2014';return id==='quickened-spell'?2:id==='heightened-spell'?legacy?3:2:id==='seeking-spell'?legacy?2:1:id==='twinned-spell'&&legacy?Math.max(1,level(a)):1;}
const count=a=>{try{return Number(Roll.safeEval(Roll.replaceFormulaData(String(a.target.affects.count||'1'),a.getRollData(),{missing:0})));}catch{return NaN;}};
const numericRange=a=>{try{const value=Number(Roll.safeEval(Roll.replaceFormulaData(String(a.range.value??''),a.getRollData(),{missing:0})));return Number.isFinite(value)?value:null;}catch{return null;}};
const creatureTarget=a=>['creature','ally','enemy','humanoid'].includes(a.target.affects.type);
const spellSaves=a=>a.item.system.activities.some(x=>x.type==='save')||['guardians','grease','gust','fireWall','stoneWall'].includes(profile(a.item).area?.kind);
const damageTypes=a=>[...new Set(a.item.system.activities.contents.flatMap(x=>x.damage?.parts?.flatMap(p=>[...p.types])??[]))];
function eligible(item,a){
 if(!castsSpell(a)||a.item.getFlag(ID,'wildSurgeSpell'))return false;
 const id=identifier(item),p=profile(a.item);
 if(id==='distant-spell')return a.range.units==='touch'||['ft','mi','m','km'].includes(a.range.units)&&convertRange(numericRange(a)??0,a.range.units)>=convertRange(5);
 if(id==='extended-spell')return durationSeconds(a.duration)>=60;
 if(id==='quickened-spell')return a.activation.type==='action';
 if(['careful-spell','heightened-spell'].includes(id))return spellSaves(a);
 if(id==='transmuted-spell')return damageTypes(a).some(t=>elemental.has(t))||elemental.has(p.periodic?.type);
 if(id==='twinned-spell'){
  if(a.range.units==='self'||a.target.template.type||!creatureTarget(a))return false;
  if(edition(item)==='2014')return count(a)===1&&projectileCount(a)===1&&!p.burst;
  const scaled=a.item.scaledClone((Number(a.item.getFlag('dnd5e','scaling'))||0)+1).system.activities.get(a.id);
  return Number(a.item.system.level)>0&&level(a)<9&&count(scaled)>count(a);
 }
 return true;
}
function validateOptions(a,options){
 if(!Array.isArray(options)||options.length>2)throw new Error('Недопустимый список метамагии.');
 const seen=new Set(),normalized=[];
 for(const entry of options){const item=a.actor.items.find(i=>i.uuid===entry.feature),id=item&&identifier(item);if(!item||seen.has(id)||afterRoll.has(id)||!metamagicTypes.includes(id)||!eligible(item,a))throw new Error('Выбранная метамагия недоступна для этого заклинания.');seen.add(id);normalized.push({feature:item.uuid,option:id,edition:edition(item),cost:metamagicCost(item,a),parameters:clone(entry.parameters??{})});}
 if(normalized.length>optionLimit(a.actor))throw new Error('На это заклинание можно применить только один вариант метамагии.');
 for(const entry of normalized)if(entry.option==='transmuted-spell'&&(!elemental.has(entry.parameters.from)||!elemental.has(entry.parameters.to)||entry.parameters.from===entry.parameters.to||!damageTypes(a).includes(entry.parameters.from)&&profile(a.item).periodic?.type!==entry.parameters.from))throw new Error('Недопустимая замена типа урона.');
 return normalized;
}
/** Local preparation changes no resources; the GM independently validates it. */
export async function draftMetamagic(a,{options,decisions}={}){
 if(!castsSpell(a)||a.item.getFlag(ID,'wildSurgeSpell'))return [];
 if(options!==undefined)return validateOptions(a,options);
 const selected=[],expected=fingerprint(capture([a.actor.uuid])),expectedTurn=turn();
 const choose=async(key,title,choices)=>{
  let value;if(game.user.isGM&&Object.hasOwn(decisions??{},key))value=decisions[key];
  else if(game.user.isGM&&decisions?.['*']==='skip')return null;
  else value=await rpc(owner(a.actor),'choose',{actor:a.actor.uuid,title,choices});
  if(expectedTurn!==turn()||expected!==fingerprint(capture([a.actor.uuid])))throw new Error('Персонаж или ход изменился во время выбора метамагии. Повторите применение.');
  if(value==null||value===false||value==='skip')return null;if(!choices.some(c=>c.id===value))throw new Error('Недопустимый выбор метамагии.');return value;
 };
 for(let n=0;n<optionLimit(a.actor);n++){
  const candidates=knownMetamagic(a.actor).filter(i=>!afterRoll.has(identifier(i))&&!selected.some(s=>s.option===identifier(i))&&eligible(i,a));
  const spent=selected.reduce((sum,e)=>sum+e.cost,0)-(apotheosis(a.actor)?selected[0]?.cost??0:0),free=apotheosis(a.actor)&&!selected.length;
  const allowed=candidates.filter(i=>free||metamagicCost(i,a)<=points(a.actor)-spent);if(!allowed.length)break;
  const chosen=await choose(`metamagic:${n}`,'Метамагия · '+a.item.name,allowed.map(i=>({id:i.uuid,name:i.name,img:i.img,detail:free?'Апофеоз магии · без очков':`${metamagicCost(i,a)} очк. чародейства`})));if(!chosen)break;
  const item=allowed.find(i=>i.uuid===chosen),entry={feature:item.uuid,option:identifier(item),edition:edition(item),cost:metamagicCost(item,a),parameters:{}};
  if(entry.option==='transmuted-spell'){
   const types=damageTypes(a).filter(t=>elemental.has(t));if(!types.length&&elemental.has(profile(a.item).periodic?.type))types.push(profile(a.item).periodic.type);
   entry.parameters.from=types.length===1?types[0]:await choose(`metamagic:${n}:from`,'Какой тип урона заменить',types.map(t=>({id:t,name:game.i18n.localize(CONFIG.DND5E.damageTypes[t].label)})));
   if(!entry.parameters.from)break;
   entry.parameters.to=await choose(`metamagic:${n}:to`,'Новый тип урона',[...elemental].filter(t=>t!==entry.parameters.from).map(t=>({id:t,name:game.i18n.localize(CONFIG.DND5E.damageTypes[t].label)})));if(!entry.parameters.to)break;
  }
  selected.push(entry);
 }
 return selected;
}
/** Only the clone changes: original spell, its slots and source data are retained. */
export function applyMetamagic(a,options,{cast,careful=[],heightened,paid=false}={}){
 if(!options?.length)return cast&&castsSpell(a)?a.item.clone({[`flags.${ID}.metamagic`]:{cast,options:[],careful:[],paid}},{keepId:true}).system.activities.get(a.id):a;
 const entries=validateOptions(a,options),meta={cast,options:entries,careful,heightened,paid},patch={};
 const twin=entries.find(e=>e.option==='twinned-spell');
 if(twin?.edition==='2024')a=a.item.scaledClone((Number(a.item.getFlag('dnd5e','scaling'))||0)+1).system.activities.get(a.id);
 for(const entry of entries){
  const {option,edition:rules,parameters}=entry;
  if(option==='quickened-spell')patch[`system.activities.${a.id}.activation`]={...data(a.activation),override:true,type:'bonus'};
  if(option==='distant-spell'){
   const touch=a.range.units==='touch',range={...data(a.range),override:true,units:touch?'ft':a.range.units,value:touch?'30':String(numericRange(a)*2)};
   patch['system.range']={...data(a.item.system.range),units:range.units,value:range.value};
   for(const activity of a.item.system.activities)patch[`system.activities.${activity.id}.range`]=range;
  }
  if(option==='extended-spell'){
   const seconds=Math.min(86400,durationSeconds(a.duration)*2);meta.extended={seconds,advantage:rules==='2024'};
   patch['system.duration']={...data(a.item.system.duration),value:String(seconds/60),units:'minute'};
   for(const activity of a.item.system.activities)patch[`system.activities.${activity.id}.duration`]={...data(activity.duration),override:true,value:String(seconds/60),units:'minute'};
  }
  if(option==='subtle-spell'){
   const remove=['vocal','somatic'];if(rules==='2024'&&!a.item.system.materials?.consumed&&!Number(a.item.system.materials?.cost))remove.push('material');
   patch['system.properties']=[...a.item.system.properties].filter(p=>!remove.includes(p));
  }
  if(option==='transmuted-spell'){
   meta.transmuted={...parameters};for(const activity of a.item.system.activities)if(activity.damage?.parts?.length)patch[`system.activities.${activity.id}.damage.parts`]=activity.damage.parts.map(p=>({...data(p),types:[...new Set([...p.types].map(t=>t===parameters.from?parameters.to:t))]}));
  }
 }
 if(twin?.edition==='2014')patch[`system.activities.${a.id}.target`]={...data(a.target),override:true,affects:{...data(a.target.affects),count:'2'}};
 patch[`flags.${ID}.metamagic`]=meta;
 return a.item.clone(patch,{keepId:true}).system.activities.get(a.id);
}
export async function configureMetamagicTargets(tx,a,targets,options,{choose,key='main'}){
 if(profile(a.item).area)targets=canvas.scene.tokens.filter(t=>t.actor);
 const selected=a.item.getFlag(ID,'readyRelease')?clone(options):validateOptions(a,options),careful=[],heightenedEntry=selected.find(e=>e.option==='heightened-spell');let heightened;
 if(selected.some(e=>e.option==='careful-spell'))for(let n=0;n<Math.max(1,a.actor.system.abilities.cha.mod);n++){
  const candidates=targets.filter(t=>!careful.includes(t.uuid));if(!candidates.length)break;
  const value=await choose(tx,'metamagic:careful:'+key+':'+n,a.actor,'Аккуратное заклинание · защитить существо',candidates.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));if(!value)break;careful.push(value);
 }
 if(heightenedEntry){const value=await choose(tx,'metamagic:heightened:'+key,a.actor,'Непреодолимое заклинание · цель с помехой',targets.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));if(!value)throw new Error('Не выбрана цель Непреодолимого заклинания.');heightened=value;}
 return {options:selected,cast:tx.id+':'+key,careful,heightened};
}
export async function payMetamagic(tx,a,entry,key,{consume}){
 tx.metamagicPaidNow??=[];if(tx.metamagicPaidNow.includes(key))return;
 const item=a.actor.items.find(i=>i.uuid===entry.feature);if(!item||identifier(item)!==entry.option)throw new Error('Вариант метамагии больше не доступен.');
 const cost=metamagicCost(item,a),free=apotheosis(a.actor),event=castTurn(a.actor)??tx.id;
 tx.metamagicPayments??={};const prior=tx.metamagicPayments[key];
 if(prior?.free&&!free)throw new Error('Бесплатная метамагия уже потрачена в этом ходу.');
 if(free&&(!prior||prior.free)){
  await a.actor.setFlag(ID,'once',{...(a.actor.getFlag(ID,'once')??{}),arcaneApotheosis:event});tx.metamagicPayments[key]={free:true,feature:item.uuid,cost:0};tx.metamagicPaidNow.push(key);return;
 }
 let remaining=cost;const targets=[];
 // Native resource updates preserve recovery, advancement and owner references.
 for(const pool of pools(a.actor).sort((a,b)=>(identifier(a)==='metamagic-adept'?-1:0)-(identifier(b)==='metamagic-adept'?-1:0))){const value=Math.min(remaining,Math.max(0,Number(pool.system.uses.value)||0));if(value)targets.push({type:'itemUses',target:pool.id,value:String(value),scaling:{}});remaining-=value;if(!remaining)break;}
 if(remaining)throw new Error('Недостаточно очков чародейства.');
 const base=item.system.activities.contents[0];if(!base)throw new Error('В варианте метамагии отсутствует активность.');
 const activity=item.clone({[`system.activities.${base.id}.type`]:'utility',[`system.activities.${base.id}.activation`]:{type:'special',override:true},[`system.activities.${base.id}.consumption`]:{spellSlot:false,targets,scaling:{allowed:false}}},{keepId:true}).system.activities.get(base.id);
 await consume(activity,{consume:{action:false,spellSlot:false,resources:true}});tx.metamagicPayments[key]={free:false,feature:item.uuid,cost};tx.metamagicPaidNow.push(key);
}
export async function finishMetamagicConcentration(a,concentration){
 const meta=metamagicData(a);if(!meta?.extended||!concentration)return;
 const patch={duration:{value:meta.extended.seconds,units:'seconds',expiry:'turnStart'},[`flags.${ID}.concentrationTimer`]:{started:game.time.worldTime,seconds:meta.extended.seconds}};
 if(meta.extended.advantage)patch['system.changes']=[...concentration.system.changes.map(c=>c.toObject?.()??clone(c)),change('system.attributes.concentration.roll.mode',1,'add')];
 await concentration.update(patch);
}

/** Saving throw metadata survives in the existing effect/area document. The
 * source actor's bounded ledger distinguishes the first save of a 2014 cast. */
export async function metamagicSave(a,target){
 const meta=metamagicData(a),result={automatic:false,disadvantage:false,noDamage:false};if(!meta)return result;
 const careful=meta.options.find(e=>e.option==='careful-spell');
 if(careful&&meta.careful?.includes(target.uuid)){result.automatic=true;result.noDamage=careful.edition==='2024';}
 const heightened=meta.options.find(e=>e.option==='heightened-spell');
 if(heightened&&meta.heightened===target.uuid){
  if(heightened.edition==='2024')result.disadvantage=true;
  else {const ledger=clone(a.actor.getFlag(ID,'metamagicSaves')??{}),originalId=`${meta.cast}:${target.uuid}`,id=encodeURIComponent(originalId).replaceAll('.', '%2E');if(!Object.hasOwn(ledger,id)&&foundry.utils.getProperty(ledger,originalId)===undefined){result.disadvantage=true;ledger[id]=game.time.worldTime;const keys=Object.keys(ledger);for(const key of keys.slice(0,Math.max(0,keys.length-64)))delete ledger[key];await a.actor.setFlag(ID,'metamagicSaves',ledger);}}
 }
 return result;
}
export function withMetamagicData(a,meta){return meta?a.item.clone({[`flags.${ID}.metamagic`]:clone(meta)},{keepId:true}).system.activities.get(a.id):a;}
export function validateMetamagicCasting(a){ // An item effect or held release is not a spell cast.
 // Keep recording casts for refunds, undo and toggling the rule mid-turn.
 if(a.item.getFlag(ID,'readyRelease')||allowMultipleSpells())return;
 if(!castsSpell(a)||!combatFor(a.actor)||a.item.getFlag(ID,'wildSurgeSpell'))return;
 const history=a.actor.getFlag(ID,'spellTurn'),entries=history?.turn===castTurn(a.actor)?history.entries:[],meta=metamagicData(a),quick=meta?.options.find(e=>e.option==='quickened-spell'),leveled=counteredSpellLevel(a)>0;
 if(quick?.edition==='2024'&&entries.some(e=>e.leveled)||leveled&&entries.some(e=>e.quickened==='2024'))throw new Error('В этом ходу нельзя совместить Ускоренное заклинание с другим заклинанием 1-го уровня или выше.');
 const bonus=castingRules(a)==='2014'&&a.activation.type==='bonus';
 if(bonus&&entries.some(e=>e.leveled||e.activation!=='action')||entries.some(e=>e.legacyBonus)&&(leveled||a.activation.type!=='action'))throw new Error('После заклинания бонусным действием в этом ходу разрешён только заговор с действием.');
}
export async function recordMetamagicCast(tx,a,key,{slotReceipt}={}){ // Record only actual spellcasting.
 if(a.item.getFlag(ID,'readyRelease'))return;
 if(!castsSpell(a)||!combatFor(a.actor)||a.item.getFlag(ID,'wildSurgeSpell'))return;
 const current=castTurn(a.actor),old=a.actor.getFlag(ID,'spellTurn'),history=old?.turn===current?clone(old):{turn:current,entries:[]},id=`${tx.id}:${key}`;
 const existing=history.entries.find(e=>e.id===id);if(existing){if(slotReceipt!==undefined&&existing.slotSpent!==!!slotReceipt.length){existing.slotSpent=!!slotReceipt.length;await a.actor.setFlag(ID,'spellTurn',history);}return;}
 const quick=metamagicData(a)?.options.find(e=>e.option==='quickened-spell');
 history.entries.push({id,leveled:counteredSpellLevel(a)>0,activation:a.activation.type,quickened:quick?.edition,legacyBonus:castingRules(a)==='2014'&&a.activation.type==='bonus',slotSpent:!!slotReceipt?.length});await a.actor.setFlag(ID,'spellTurn',history);
}
export function invalidateMetamagicRoll(tx,key){
 const attack=key.startsWith('attack:'),damage=key.startsWith('damage:')&&!key.endsWith(':empowered');if(!attack&&!damage)return;
 const stage=key.slice(key.indexOf(':')+1),prefixes=attack?[`metamagic:seeking:${stage}`,`metamagic:seeking-die:${stage}`,`metamagic:empowered:${stage}:`]:[`metamagic:empowered:${stage}:`];
 for(const choice of Object.keys(tx.choices??{}))if(prefixes.some(prefix=>choice===prefix||choice.startsWith(prefix)))delete tx.choices[choice];
 if(attack)delete tx.rolls[`attackBonus:seeking:${stage}`];
 for(const name of Object.keys(tx.rolls??{}))if(name.startsWith(`damage:${stage}`)&&name.endsWith(':empowered'))delete tx.rolls[name];
 for(const name of Object.keys(tx.metamagicPayments??{}))if(name===`seeking:${stage}`||name.startsWith(`empowered:${stage}`))delete tx.metamagicPayments[name];
 // A changed damage/attack roll can change how the one CHA-sized Empowered
 // budget is distributed among later rays. Ask again for those allocations.
 for(const name of Object.keys(tx.choices??{}))if(name.startsWith('metamagic:empowered:'))delete tx.choices[name];
 for(const name of Object.keys(tx.rolls??{}))if(name.startsWith('damage:')&&name.endsWith(':empowered'))delete tx.rolls[name];
 for(const name of Object.keys(tx.metamagicPayments??{}))if(name.startsWith('post:'))delete tx.metamagicPayments[name];
}

const packed=async(original,r)=>({...clone(original),total:r.total,formula:r.formula,options:clone(r.options),critical:!!r.isCritical,fumble:!!r.isFumble,data:r.toJSON(),dice:r.dice.map(d=>({faces:d.faces,total:d.total,results:clone(d.results)})),html:await r.render()});
const optionsForPost=(actor,id,a)=>{const item=owned(actor,id);return item&&eligible(item,a)&&(apotheosis(actor)||points(actor)>=metamagicCost(item,a))?item:null;};
const postCast=(tx,a)=>metamagicData(a)?.cast??`${tx.id}:${a.item.uuid}`;
const postUsage=(tx,a,id)=>(a.actor.getFlag(ID,'metamagicUses')??[]).find(e=>e.cast===postCast(tx,a)&&e.option===id);
async function setPostUsage(tx,a,id,data){
 const cast=postCast(tx,a),all=clone(a.actor.getFlag(ID,'metamagicUses')??[]).filter(e=>e.cast!==cast||e.option!==id);all.push({cast,option:id,...data});
 const active=new Set(actors().flatMap(actor=>actor.effects.contents.flatMap(e=>[e.getFlag(ID,'metamagic')?.cast,e.getFlag(ID,'recipe')?.area?.itemData?.flags?.[ID]?.metamagic?.cast,e.getFlag(ID,'itemData')?.flags?.[ID]?.metamagic?.cast])).filter(Boolean));
 await a.actor.setFlag(ID,'metamagicUses',all.filter((entry,index)=>index>=all.length-128||active.has(entry.cast)));
}
/** Seeking rerolls exactly one d20; advantage/disadvantage still keeps the
 * appropriate result among both dice, and all bonus dice remain untouched. */
export async function seekingSpell(tx,key,a,attack,{choose,roll,consume}){
 if(!castsSpell(a)||a.item.getFlag(ID,'wildSurgeSpell'))return attack;
 if(postUsage(tx,a,'seeking-spell'))return attack;
 const item=optionsForPost(a.actor,'seeking-spell',a);if(!item)return attack;
 const r=Roll.fromData(attack.data),die=r.d20;if(!die)return attack;
 const selected=await choose(tx,'metamagic:seeking:'+key,a.actor,item.name,[{id:item.uuid,name:item.name,img:item.img,detail:`Перебросить одну к20 · ${metamagicCost(item,a)} очк. чародейства`}]);if(!selected)return attack;
 const candidates=die.results.map((result,index)=>({result,index})).filter(v=>!v.result.rerolled&&!v.result.exploded),choice=candidates.length===1?String(candidates[0].index):await choose(tx,'metamagic:seeking-die:'+key,a.actor,'Какую к20 перебросить',candidates.map(v=>({id:String(v.index),name:`к20: ${v.result.result}${v.result.active?' · выбранный результат':''}`,img:item.img})));
 if(choice==null)return attack;const index=Number(choice);if(!candidates.some(v=>v.index===index))throw new Error('Эту к20 нельзя перебросить.');
 await payMetamagic(tx,a,{feature:item.uuid,option:'seeking-spell'},'post:'+postCast(tx,a)+':seeking',{consume});
 const rolls=await roll(tx,'attackBonus:seeking:'+key,{actor:a.actor.uuid,kind:'formula',formula:'1d20',label:item.name}),newValue=rolls[0].dice[0].results.find(v=>v.active)?.result;
 if(!Number.isInteger(newValue)||newValue<1||newValue>20)throw new Error('Некорректный результат к20.');
die.results[index].active=false;die.results[index].rerolled=true;
 die.results.push({result:newValue,active:true});
 const eligibleResults=die.results.filter(v=>!v.rerolled&&!v.exploded),mode=Number(r.options.advantageMode)||0;
 const keep=mode===1?Math.max(...eligibleResults.map(v=>v.result)):mode===-1?Math.min(...eligibleResults.map(v=>v.result)):newValue;
 let kept=false;for(const value of eligibleResults){value.active=!kept&&value.result===keep;value.discarded=!value.active;if(value.active)kept=true;}
 r._total=r.constructor.fromTerms(r.terms,r.options).total;r.resetFormula();
 const modified=await packed(attack,r),delta=Number(attack.total)-Number(Roll.fromData(attack.data).total);
 modified.total+=delta;modified.formula=attack.formula;modified.eventKey=attack.eventKey;
 await setPostUsage(tx,a,'seeking-spell',{used:1});
 // Keep the unmodified cache for deterministic replay and display the final die.
 tx.rollOverrides??={};tx.rollOverrides['attack:'+key]={total:modified.total,formula:modified.formula,html:modified.html};
 return modified;
}
/** Empowered replaces chosen damage dice only, never bonuses or other dice. */
export async function empoweredSpell(tx,key,a,raw,{choose,roll,consume}){
 if(!castsSpell(a)||a.item.getFlag(ID,'wildSurgeSpell')||!raw?.length)return raw;
 const cached=tx.metamagicDerived?.['empowered:'+key];if(cached)return clone(cached);
 const usage=postUsage(tx,a,'empowered-spell'),limit=usage?.limit??Math.max(1,a.actor.system.abilities.cha.mod),remaining=limit-(usage?.used??0);
 const item=usage?owned(a.actor,'empowered-spell'):optionsForPost(a.actor,'empowered-spell',a);if(!item||remaining<=0)return raw;
 const parsed=raw.map(r=>Roll.fromData(r.data)),dice=[];
 for(let ri=0;ri<parsed.length;ri++)for(let di=0;di<parsed[ri].dice.length;di++){
  const die=parsed[ri].dice[di];if(!CONFIG.DND5E.damageTypes[parsed[ri].options.type])continue;
  die.results.forEach((value,index)=>{if(value.active&&!value.rerolled&&!value.discarded)dice.push({id:`${ri}:${di}:${index}`,ri,di,index,faces:die.faces,modifiers:die.modifiers.filter(m=>/^(?:min|max|r)/.test(m)),value:value.result,type:parsed[ri].options.type});});
 }
 if(!dice.length)return raw;const selected=[];
 for(let n=0;n<remaining;n++){
  const candidates=dice.filter(d=>!selected.some(s=>s.id===d.id));if(!candidates.length)break;
  const chosen=await choose(tx,`metamagic:empowered:${key}:${n}`,a.actor,`${item.name} · выбрать кости (${(usage?.used??0)+selected.length}/${limit})`,candidates.map(d=>({id:d.id,name:`d${d.faces}: ${d.value} · ${game.i18n.localize(CONFIG.DND5E.damageTypes[d.type].label)}`,img:item.img,detail:usage?'Остаток общего лимита этого заклинания · без повторного расхода':'Новый результат обязателен'})));if(!chosen)break;
  const die=candidates.find(d=>d.id===chosen);if(!die)throw new Error('Эту кость нельзя перебросить.');selected.push(die);
 }
 if(!selected.length)return raw;
 if(!usage)await payMetamagic(tx,a,{feature:item.uuid,option:'empowered-spell'},'post:'+postCast(tx,a)+':empowered',{consume});
 const fresh=await roll(tx,'damage:'+key+':empowered',{actor:a.actor.uuid,kind:'formula',formula:selected.map(d=>`1d${d.faces}${d.modifiers.join('')}`).join(' + '),label:item.name});
 for(let n=0;n<selected.length;n++){
  const d=selected[n],die=parsed[d.ri].dice[d.di],value=fresh[0].dice[n]?.results.find(v=>v.active)?.result;
  if(!Number.isInteger(value))throw new Error('Не получен результат переброса кости урона.');
  die.results[d.index].active=false;die.results[d.index].rerolled=true;die.results.push({result:value,active:true});
 }
 const result=[];for(let n=0;n<parsed.length;n++){const r=parsed[n];r._total=r.constructor.fromTerms(r.terms,r.options).total;result.push(await packed(raw[n],r));}
 await setPostUsage(tx,a,'empowered-spell',{used:(usage?.used??0)+selected.length,limit});
 tx.rollOverrides??={};tx.rollOverrides['damage:'+key]={total:result.reduce((n,r)=>n+r.total,0),formula:result.map(r=>r.formula).join(' + '),html:result.map(r=>r.html).join(''),rolls:result.map(r=>({total:r.total,formula:r.formula,html:r.html}))};tx.metamagicDerived??={};tx.metamagicDerived['empowered:'+key]=clone(result);return result;
}
