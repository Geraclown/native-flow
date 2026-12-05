import {ID} from './rules.mjs';
import {capture,restore,fingerprint,turn} from './state.mjs';
import {createCard,persist,choose} from './interaction.mjs';

const recoveryIds=new Set(['e0uTcFPpgxjIyUW9','MBpsNkQ4wxUtRA6u']);
const memorizeId='e6trwjLLWU9l2G6J';
const sourceId=item=>(item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??item.flags?.[ID]?.laaruSource)?.split('.').at(-1)??item.id??item._id;
const restKind=item=>recoveryIds.has(sourceId(item))?'recovery':sourceId(item)===memorizeId?'memorize':null;
const wizardLevel=actor=>Number(actor.classes?.wizard?.system.levels)||0;
export const wizardBookSpell=item=>item.type==='spell'&&item.system.classIdentifier==='wizard'&&item.system.canPrepare&&!item.getFlag(ID,'storedSpell')&&!item.getFlag(ID,'formStored');

/** Repair only the audited source documents. Native advancement still owns
 * class levels, expertise, spellbook choices and preparation limits. */
export function adaptWizardRest(source){
 const id=sourceId(source),s=source.system;if(!s)return;
 // These four native Savant choices already grant the correct number of
 // spells, but their published data omits the required school restriction.
 const savantSchool={zSqHLuqtuNGLPVOD:'abj',JcuDVmYHgphjCFSj:'evo',TbwN3B7wp11FJm4l:'div',tE1Nl6K7FwTpxvnR:'ill'}[id];
 if(source.type==='subclass'&&savantSchool&&s.source?.rules==='2024')for(const a of Object.values(s.advancement??{}))if(a._id==='UKyDgyokh2YCnF6Q'&&a.type==='ItemChoice'&&!a.configuration?.restriction?.school?.length)a.configuration.restriction.school=[savantSchool];
 if(id==='koxoIBr4KmLMfIGC')for(const a of Object.values(s.advancement??{}))if(a.type==='Trait'&&a.level===1){
  for(const choice of a.configuration?.choices??[])if(choice.pool?.includes('skills:arc')&&!choice.pool.includes('skills:his'))choice.pool.push('skills:his');
  if([...(a.configuration?.grants??[]),...(a.configuration?.choices??[]).flatMap(c=>c.pool??[])].some(k=>['skills:','saves:','weapon:'].some(prefix=>k.startsWith(prefix))))a.classRestriction='primary';
 }
 const kind=restKind(source);if(!kind)return;
 if(source.flags?.[ID]?.wizardRestAdapter===1)return;
 const originalIds=kind==='memorize'?['rfrzXf8H1NbDarw0']:id==='MBpsNkQ4wxUtRA6u'?['4GtCPEgwUSWnQaeh']:['dnd5eactivity000'];
 s.activities??={};
 for(const [key,a] of Object.entries(s.activities))if(originalIds.includes(key)||a.flags?.[ID]?.wizardRest){delete s.activities[key];}
 const activityId=kind==='recovery'?'nfWizardRecover0':'nfWizardMemorize';
 s.activities[activityId]={_id:activityId,type:'utility',name:source.name,activation:{type:'shortRest'},consumption:{targets:[],spellSlot:false},range:{units:'self'},target:{affects:{type:'self'},prompt:false},effects:[],flags:{[ID]:{wizardRest:kind}}};
 if(kind==='recovery')s.uses={...s.uses,max:s.uses?.max||'1',recovery:[{period:s.source?.rules==='2014'?'day':'lr',type:'recoverAll'}]};
 source.flags??={};source.flags[ID]??={};source.flags[ID].wizardRestAdapter=1;
}
export function validateWizardRestActivity(a){if(a.flags?.[ID]?.wizardRest)throw Error('Это умение предлагается после завершения короткого отдыха.');}

export function recoveryChoices(actor,remaining,selected={}){
 return Object.entries(actor.system.spells).flatMap(([slot,data])=>{
  if(!/^spell[1-5]$/.test(slot))return [];
  const level=Number(slot.slice(5)),missing=Math.max(0,Number(data.max)-Number(data.value)-(selected[slot]??0));
  return level<=remaining&&missing>0?[{id:slot,name:`Ячейка ${level}-го уровня`,detail:`Восстановить 1 · осталось потраченных: ${missing}`,level}]:[];
 });
}
async function guardedChoice(tx,key,actor,title,choices){
 const before=fingerprint(capture(tx.scope)),at=turn(),selected=await choose(tx,key,actor,title,choices);
 if(before!==fingerprint(capture(tx.scope))||at!==turn()){const error=Error('Персонаж или ход изменился во время выбора после отдыха.');error.nativeFlowConflict=true;throw error;}
 return selected;
}
async function recover(tx,actor,feature){
 const limit=Math.ceil(wizardLevel(actor)/2),selected={};let remaining=limit,index=0;
 while(remaining>0){
  const choices=recoveryChoices(actor,remaining,selected);if(!choices.length)break;
  if(remaining<limit)choices.push({id:'done',name:'Восстановить выбранные ячейки',detail:`Суммарный уровень: ${limit-remaining} из ${limit}`});
  const choice=await guardedChoice(tx,`wizard:recovery:${index++}`,actor,`${feature.name} · осталось ${remaining}`,choices);
  if(choice==null)return false;if(choice==='done')break;
  selected[choice]=(selected[choice]??0)+1;remaining-=Number(choice.slice(5));
 }
 if(!Object.keys(selected).length)return false;
 const original=feature.system.activities.find(a=>a.flags?.[ID]?.wizardRest==='recovery');
 const targets=[{type:'itemUses',target:'',value:'1',scaling:{}},...Object.entries(selected).map(([slot,n])=>({type:'attribute',target:`spells.${slot}.value`,value:String(-n),scaling:{}}))];
 const activity=feature.clone({[`system.activities.${original.id}.consumption`]:{targets,spellSlot:false}},{keepId:true}).system.activities.get(original.id);
 tx.mutationStarted=true;
 const used=await activity.use({nativeFlowBypass:true,consume:{action:false,spellSlot:false,resources:true}},{configure:false},{create:false});
 if(!used)throw Error('Не удалось восстановить ячейки.');
 tx.results.push({name:actor.name,outcome:'Восстановлены ячейки: '+Object.entries(selected).map(([slot,n])=>`${slot.slice(5)}-й уровень ×${n}`).join(', ')});
 return true;
}
async function memorize(tx,actor,feature){
 const book=actor.items.filter(wizardBookSpell).filter(i=>i.system.level>0),prepared=book.filter(i=>i.system.prepared===1),unprepared=book.filter(i=>i.system.prepared===0);
 if(!prepared.length||!unprepared.length)return false;
 const rows=items=>items.map(i=>({id:i.id,name:i.name,img:i.img,detail:`${i.system.level}-й уровень`}));
 const remove=await guardedChoice(tx,'wizard:memorize:remove',actor,'Какое заклинание заменить',rows(prepared));if(!remove)return false;
 const add=await guardedChoice(tx,'wizard:memorize:add',actor,'Подготовить из книги заклинаний',rows(unprepared));if(!add)return false;
 tx.mutationStarted=true;await actor.updateEmbeddedDocuments('Item',[{_id:remove,'system.prepared':0},{_id:add,'system.prepared':1}]);
 tx.results.push({name:actor.name,outcome:`Подготовлено: ${actor.items.get(add).name} · вместо ${actor.items.get(remove).name}`});return true;
}
/** Invoked by the existing serialized native rest hook. This journal begins
 * after resting, so undo reverts only the optional feature, never the rest. */
export async function wizardRest(actor,result){
 if(result.longRest||!wizardLevel(actor))return [];
 const completed=[];
 for(const feature of actor.items){
  const kind=restKind(feature);if(!kind||kind==='recovery'&&(!feature.system.uses.value||!recoveryChoices(actor,Math.ceil(wizardLevel(actor)/2)).length)||kind==='memorize'&&wizardLevel(actor)<5)continue;
  const scope=[actor.uuid],tx=await createCard({id:foundry.utils.randomID(),actor:actor.uuid,name:feature.name,img:feature.img,status:'running',common:'wizard-rest',scope,before:capture(scope),turn:turn(),rolls:{},results:[],requests:[],choices:{}});
  try{
   const changed=kind==='recovery'?await recover(tx,actor,feature):await memorize(tx,actor,feature);
   tx.status=changed?'complete':'cancelled';tx.after=capture(scope);if(!changed)tx.results.push({name:actor.name,outcome:'Пропущено'});await persist(tx);completed.push({messageId:tx.message.id,kind,status:tx.status});
  }catch(error){
   if(tx.mutationStarted&&!error.nativeFlowConflict)await restore(tx.before);
   tx.status=error.nativeFlowConflict?'interrupted':'error';tx.error=error.message;await persist(tx);throw error;
  }
 }
 return completed;
}
