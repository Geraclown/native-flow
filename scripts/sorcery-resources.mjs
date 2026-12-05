import {ID} from './rules.mjs';
import {identifier,edition} from './library.mjs';
import {capture,fingerprint,turn,combatFor,onTurn} from './state.mjs';
import {rpc,owner} from './transport.mjs';

const fontIds=new Set(['uRTnMYGNgpGK8lUU','phbscrFontOfMagi','LBKChJY5n02Afhnq']);
const restIds=new Set(['19Z3eVbUnQnq1220','phbscrSorcerousR','F2lEKSmOY0NUruzY']);
const incarnateIds=new Set(['p0pIWgk63FCmooXn','phbscrSorceryInc']);
const replacedActivities={F2lEKSmOY0NUruzY:['dnd5eactivity000'],FhO0bbl06RGhrRwY:['dnd5eactivity000'],LBKChJY5n02Afhnq:['dnd5eactivity000'],'19Z3eVbUnQnq1220':['dnd5eactivity000','UBb05q9ajUWcmnm1'],p0pIWgk63FCmooXn:['SKj6Am7tUBHXY7Kl'],uRTnMYGNgpGK8lUU:['dnd5eactivity000','L4FlbfodvQYzJN9Z','b1VBjIliLUBsLGLx','undefined'],phbscrFontOfMagi:['rYDgagyWjp6f3jtO','qAphJay1yKd7VWxH'],phbscrSorcerousR:['H8hZYUmd4BHU3mek'],phbscrSorceryInc:['qSLk2DaH21SNZxve']};
const costs=[0,2,3,5,6,7],levels=[0,2,3,5,7,9];
const sourceId=s=>(s._stats?.compendiumSource??s.flags?.dnd5e?.sourceId??s.flags?.[ID]?.laaruSource)?.split('.').at(-1)??s._id;
const poolFor=actor=>actor.items.find(i=>identifier(i)==='font-of-magic'&&Number(i.system.uses.max)>0);
const sorcererLevel=actor=>Number(actor.classes.sorcerer?.system.levels)||0;
const utility=(id,name,type)=>({_id:id.padEnd(16,'0'),name,type:'utility',activation:{type,override:true},consumption:{targets:[],spellSlot:false,scaling:{allowed:false}},duration:{units:'inst'},range:{units:'self'},target:{affects:{type:'self'},prompt:false},effects:[]});

/** Adapt only verified source records, retaining descriptions and native pools. */
export function adaptSorceryResources(source){
 const id=sourceId(source),legacy=source.system?.source?.rules==='2014';if(!source.system||source.flags?.[ID]?.sorceryAdapter===1)return;
 if(!fontIds.has(id)&&!restIds.has(id)&&!incarnateIds.has(id)&&id!=='FhO0bbl06RGhrRwY')return;
 const kept=Object.fromEntries(Object.entries(source.system.activities??{}).filter(([activity])=>!replacedActivities[id]?.includes(activity)));
 // The Laaru pool is a counter, while its separate Font feature owns the choices.
 if(id==='FhO0bbl06RGhrRwY')source.system.activities=kept;
 if(fontIds.has(id)){
  const create=utility('nfFontCreate0000','Создать ячейку заклинания','bonus'),convert=utility('nfFontConvert000','Ячейку в очки чародейства',legacy?'bonus':'special');
  create.flags={[ID]:{sorceryConversion:'create'}};convert.flags={[ID]:{sorceryConversion:'convert'}};
  source.system.activities={...kept,[create._id]:create,[convert._id]:convert};
  if(!legacy)source.system.uses={...source.system.uses,max:'@classes.sorcerer.levels'};
 }
 if(restIds.has(id)){
  const a=utility('nfSorceryRest000','Восстановление чародейства','shortRest');a.flags={[ID]:{sorceryRest:true}};
  source.system.activities={...kept,[a._id]:a};
  source.system.uses={...source.system.uses,max:legacy?'':'1',recovery:legacy?[]:[{period:'lr',type:'recoverAll'}]};
 }
 if(incarnateIds.has(id)&&!legacy){
  const a=utility('nfIncarnate00000','Активировать Врождённое чародейство за 2 очка','bonus');a.flags={[ID]:{sorceryIncarnate:true}};
  source.system.activities={...kept,[a._id]:a};
 }
 source.flags??={};source.flags[ID]??={};source.flags[ID].sorceryAdapter=1;
}
export function validateSorceryActivity(a){
 if(a.flags?.[ID]?.sorceryRest)throw new Error('Восстановление чародейства предлагается автоматически после короткого отдыха.');
 if(!a.flags?.[ID]?.sorceryIncarnate)return;
 const innate=a.actor.items.find(i=>identifier(i)==='innate-sorcery'&&edition(i)==='2024');
 if(!innate||sorcererLevel(a.actor)<7)throw new Error('Нужны Врождённое чародейство и 7-й уровень Чародея.');
 if(Number(innate.system.uses.value)>0)throw new Error('У вас ещё есть обычные использования Врождённого чародейства.');
 if((poolFor(a.actor)?.system.uses.value??0)<2)throw new Error('Нужно 2 очка чародейства.');
}
/** Concrete native consumption targets are calculated after a routed choice.
 * Existing transaction snapshots own payment, action cost and undo. */
export async function prepareSorceryUsage(tx,a,usage,{choose}){
 const mode=a.flags?.[ID]?.sorceryConversion,incarnate=a.flags?.[ID]?.sorceryIncarnate;if(!mode&&!incarnate)return null;
 const pool=poolFor(a.actor);if(!pool)throw new Error('Не найден родной ресурс очков чародейства.');
 if(incarnate){validateSorceryActivity(a);return {activity:a.item.clone({[`system.activities.${a.id}.consumption.targets`]:[{type:'itemUses',target:pool.id,value:'2',scaling:{}}]},{keepId:true}).system.activities.get(a.id),usage:{consume:{resources:true,spellSlot:false,action:false}}};}
 if(sorcererLevel(a.actor)<2)throw new Error('Источник магии доступен со 2-го уровня Чародея.');
 if(edition(a.item)==='2014'&&combatFor(a.actor)&&!onTurn(a.actor))throw new Error('Преобразование доступно бонусным действием в свой ход.');
 let choices=[];
 if(mode==='create')for(let level=1;level<=5;level++){
  if(costs[level]>pool.system.uses.value||edition(a.item)==='2024'&&sorcererLevel(a.actor)<levels[level])continue;
  choices.push({id:'spell'+level,name:`Создать ячейку ${level}-го уровня`,detail:`${costs[level]} очк. чародейства`,level,points:costs[level]});
 }
 else for(const [slot,data] of Object.entries(a.actor.system.spells)){
  const level=Number(data.level)||Number(slot.replace('spell',''));if(!data.value||!data.max||!level||level>9||!pool.system.uses.spent)continue;
  choices.push({id:slot,name:`${slot==='pact'?'Ячейка Договора':'Ячейка'} ${level}-го уровня → очки`,detail:`+${Math.min(level,pool.system.uses.spent)} очк. чародейства`,level,points:Math.min(level,pool.system.uses.spent)});
 }
 if(!choices.length)throw new Error(mode==='create'?'Недостаточно очков для доступных ячеек.':'Нет доступной ячейки или очки чародейства уже полны.');
 const selected=await choose(tx,'sorcery:conversion',a.actor,a.name,choices),choice=choices.find(c=>c.id===selected);if(!choice)throw new Error('Преобразование отменено. Ресурсы не потрачены.');
 const target=choice.id,targets=[{type:'itemUses',target:pool.id,value:String(mode==='create'?choice.points:-choice.points),scaling:{}},{type:'attribute',target:`spells.${target}.value`,value:mode==='create'?'-1':'1',scaling:{}}];
 const activity=a.item.clone({[`system.activities.${a.id}.consumption`]:{targets,spellSlot:false,scaling:{allowed:false}}},{keepId:true}).system.activities.get(a.id);
 tx.sorceryConversion={mode,slot:target,level:choice.level,points:choice.points,temporary:mode==='create'&&!a.actor.system.spells[target].max};
 return {activity,usage:{...usage,scaling:0,consume:{resources:true,spellSlot:false,action:false}}};
}
export async function finishSorceryUsage(tx,actor){
 if(!tx.sorceryConversion?.temporary)return;
 await actor.setFlag(ID,'fontSlots',{...(actor.getFlag(ID,'fontSlots')??{}),[tx.sorceryConversion.slot]:true});
}

/** Native slot selection hides levels with max=0. Expose only actual created
 * slots, without overriding class progression or changing permanent maxima. */
export function registerSorcerySlotView(){
 const model=CONFIG.DND5E.spellcasting.spell;
 // dnd5e instantiates these models during i18nInit, after module init.
 if(typeof model?.prepareSlots!=='function'){Hooks.once('i18nInit',registerSorcerySlotView);return;}
 const prototype=Object.getPrototypeOf(model),original=prototype.prepareSlots;if(original.nativeFlowFontSlots)return;
 prototype.prepareSlots=function(spells,actor,progression){
  const result=original.call(this,spells,actor,progression);
  // Advancement also asks the native model to project class slots without an actor.
  for(const key of Object.keys(actor?.getFlag?.(ID,'fontSlots')??{}))if(spells[key]&&!spells[key].max&&spells[key].value>0)spells[key].max=spells[key].value;
  return result;
 };
 prototype.prepareSlots.nativeFlowFontSlots=true;
}
export async function sorceryRest(actor,result){
 if(result.longRest){
  const slots=Object.keys(actor.getFlag(ID,'fontSlots')??{});if(slots.length){await actor.unsetFlag(ID,'fontSlots');await actor.update(Object.fromEntries(slots.map(slot=>[`system.spells.${slot}.value`,actor.system.spells[slot].max])));}
  return;
 }
 const feature=actor.items.find(i=>identifier(i)==='sorcerous-restoration'),pool=poolFor(actor);if(!feature||!pool?.system.uses.spent)return;
 const legacy=edition(feature)==='2014',level=sorcererLevel(actor);if(level<(legacy?20:5)||!legacy&&!feature.system.uses.value)return;
 const amount=Math.min(pool.system.uses.spent,legacy?4:Math.floor(level/2));
 if(!legacy){
  const before=fingerprint(capture([actor.uuid])),event=turn(),selected=await rpc(owner(actor),'choose',{actor:actor.uuid,title:'Короткий отдых · Восстановление чародейства',choices:[{id:feature.uuid,name:feature.name,img:feature.img,detail:`Восстановить ${amount} очк. · один раз до долгого отдыха`}]});
  if(!selected)return;if(selected!==feature.uuid||before!==fingerprint(capture([actor.uuid]))||event!==turn())throw new Error('Состояние персонажа изменилось во время выбора восстановления.');
 }
 const a=feature.system.activities.contents[0],targets=[{type:'itemUses',target:pool.id,value:String(-amount),scaling:{}},...(!legacy?[{type:'itemUses',target:feature.id,value:'1',scaling:{}}]:[])];
 const activity=feature.clone({[`system.activities.${a.id}.consumption`]:{targets,spellSlot:false,scaling:{allowed:false}}},{keepId:true}).system.activities.get(a.id);
 const used=await activity.use({nativeFlowBypass:true,consume:{action:false,spellSlot:false,resources:true}},{configure:false});if(!used)throw new Error('Не удалось восстановить очки чародейства.');
}
