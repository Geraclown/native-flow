import {ID} from './rules.mjs';
import {identifier,edition} from './library.mjs';
import {deleteEffects} from './state.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {visible} from './conditions.mjs';

const sources={
 hpLNiGq7y67d2EHA:['inspiration','2014'], '5n52ynFcWaf12CqU':['inspiration','2024'],
 '3VDZGs5Ug3hIE322':['font','2014'], I42EXeQqDT7vjVF6:['font','2024'],
 GBYN5rH4nh1ocRlY:['superior','2014'], oVIyrU6Uu62evNlb:['superior','2024']
};
const sourceId=s=>(s._stats?.compendiumSource??s.flags?.dnd5e?.sourceId??s.flags?.[ID]?.laaruSource)?.split('.').at(-1)??s.id??s._id;
export const bardRule=item=>sources[sourceId(item)];
const level=actor=>Number(actor?.classes?.bard?.system.levels)||0;
const feature=(actor,kind,rules)=>actor?.items.find(i=>bardRule(i)?.[0]===kind&&(!rules||bardRule(i)[1]===rules));
export const bardPool=actor=>feature(actor,'inspiration');

// Item.clone re-runs source migration. Preserve only the exact payment shape
// produced below; never retain the compendium's fixed level-1/shared target.
function fontPayment(a){
 const p=a.flags?.[ID]?.bardFontPayment,t=a.consumption?.targets;
 return !!p&&/^[A-Za-z0-9]{16}$/.test(p.pool)&&/^(pact|spell[1-9])$/.test(p.slot)&&a.consumption.spellSlot===false&&t?.length===2&&t[0].type==='itemUses'&&t[0].target===p.pool&&t[0].value==='-1'&&t[1].type==='attribute'&&t[1].target===`spells.${p.slot}.value`&&t[1].value==='1';
}
/** Correct only verified native records. Recovery still uses the native Item
 * pool; Font's flexible slot selection is resolved by the existing journal. */
export function adaptBardBase(source){
 const rule=bardRule(source);if(!rule||!source.system)return;const [kind,rules]=rule;
 source.system.identifier={inspiration:'bardic-inspiration',font:'font-of-inspiration',superior:'superior-inspiration'}[kind];
 if(kind==='font'&&rules==='2024')for(const a of Object.values(source.system.activities??{})){
  a.activation={...a.activation,type:'special',override:true};if(!fontPayment(a))a.consumption={targets:[],spellSlot:false,scaling:{allowed:false}};
  a.flags??={};a.flags[ID]={...a.flags[ID],bardFont:true};
 }
 if(kind==='superior')for(const a of Object.values(source.system.activities??{})){
  a.consumption={targets:[],spellSlot:false,scaling:{allowed:false}};
  a.flags??={};a.flags[ID]={...a.flags[ID],bardInitiative:true};
 }
}
export function validateBardActivity(a){
 if(a.flags?.[ID]?.bardInitiative)throw Error('Высшее вдохновение восстанавливается автоматически при броске инициативы.');
 if(!a.flags?.[ID]?.bardFont)return;
 if(bardRule(a.item)?.[0]!=='font'||bardRule(a.item)[1]!=='2024'||level(a.actor)<5)throw Error('Нужен Источник вдохновения Барда 2024 и 5-й уровень Барда.');
 if(!(bardPool(a.actor)?.system.uses.spent>0))throw Error('Все использования Бардовского вдохновения уже восстановлены.');
}
export async function prepareBardUsage(tx,a,usage,{choose}){
 if(!a.flags?.[ID]?.bardFont)return null;validateBardActivity(a);const pool=bardPool(a.actor),choices=[];
 for(const [id,s] of Object.entries(a.actor.system.spells)){
  const rank=Number(s.level)||Number(id.replace('spell',''));if(!s.value||!s.max||!rank||rank>9)continue;
  choices.push({id,name:`${id==='pact'?'Ячейка Договора':'Ячейка'} ${rank}-го уровня`,detail:'Восстановить 1 использование вдохновения'});
 }
 if(!choices.length)throw Error('Нет доступных ячеек для восстановления вдохновения.');
 const selected=await choose(tx,'bard:font:slot',a.actor,'Источник вдохновения',choices);
 if(!choices.some(c=>c.id===selected))throw Error('Восстановление отменено. Ресурсы не потрачены.');
 validateBardActivity(a);
 if(!(a.actor.system.spells[selected]?.value>0))throw Error('Выбранная ячейка уже недоступна.');
 const targets=[{type:'itemUses',target:pool.id,value:'-1',scaling:{}},{type:'attribute',target:`spells.${selected}.value`,value:'1',scaling:{}}];
 const activity=a.item.clone({[`system.activities.${a.id}.flags.${ID}.bardFontPayment`]:{pool:pool.id,slot:selected},[`system.activities.${a.id}.consumption`]:{targets,spellSlot:false,scaling:{allowed:false}}},{keepId:true}).system.activities.get(a.id);
 if(!fontPayment(activity))throw Error('Родная активность потеряла выбранный расход ячейки. Ресурсы не потрачены.');
 return {activity,usage:{...usage,scaling:0,consume:{resources:true,spellSlot:false,action:false}}};
}
/** Font changes the native recovery period, not the pool or the rest workflow.
 * Evaluate the actual class/feature each rest, including respec and multiclass. */
export function registerBardRecovery(){
 const proto=CONFIG.Item.dataModels.feat.prototype,native=proto.recoverUses;if(native.nativeFlowBard)return;
 proto.recoverUses=function(periods,data){
  // Keep the system's native type (array on 5.x, counts in a Map on 6.x).
  const item=this.parent,rule=bardRule(item);
  if(rule?.[0]==='inspiration'&&level(item.actor)>=5&&feature(item.actor,'font',rule[1])){
   if(periods instanceof Map&&periods.has('sr')&&!periods.has('lr'))periods=new Map(periods).set('lr',periods.get('sr'));
   else if(Array.isArray(periods)&&periods.includes('sr')&&!periods.includes('lr'))periods=[...periods,'lr'];
  }
  return native.call(this,periods,data);
 };proto.recoverUses.nativeFlowBard=true;
}
export function superiorRecovery(actor){
 const pool=bardPool(actor);if(!pool)return null;const rules=bardRule(pool)[1],f=feature(actor,'superior',rules),threshold=rules==='2014'?20:18,minimum=rules==='2014'?1:2;
 if(!f||level(actor)<threshold||pool.system.uses.value>=minimum)return null;
 // "Regain expended uses" cannot exceed the actual native pool maximum.
 const amount=Math.min(Number(pool.system.uses.spent)||0,minimum-pool.system.uses.value);
 return amount>0?{pool,feature:f,amount}:null;
}
export function bardicEffect(effect){
 const f=effect.getFlag(ID,'recipe')?.bardicInspiration;if(f)return f;
 if(!effect.getFlag(ID,'key')?.startsWith('bardic-inspiration:'))return null;
 const source=fromUuidSync(effect.getFlag(ID,'source')??'',{strict:false});return {edition:source?edition(source):'2024'};
}
const liveBardic=actor=>actor.effects.filter(e=>(e.active||e.getFlag(ID,'stackSuppressed'))&&!e.duration?.expired&&bardicEffect(e));
export function validateBardGrant(a,targets){
 if(identifier(a.item)!=='bardic-inspiration')return;
 if(targets.length!==1||targets[0].actor.uuid===a.actor.uuid)throw Error('Бардовское вдохновение даётся одному другому существу.');
 const source=canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid),target=targets[0];
 if(!source||distanceAt(source,target)>convertRange(60)+.01)throw Error('Бардовское вдохновение действует в пределах 60 футов.');
 const hears=!target.actor.statuses.has('deafened')&&!a.actor.statuses.has('silenced')&&!CONFIG.Canvas.polygonBackends.sound.testCollision(source.object.center,target.object.center,{type:'sound',mode:'any'});
 if(!hears&&(edition(a.item)==='2014'||!visible(target,source)))throw Error(edition(a.item)==='2014'?'Цель должна слышать барда.':'Цель должна видеть или слышать барда.');
 if(liveBardic(target.actor).length)throw Error('У цели уже есть Кость бардовского вдохновения.');
}
export function bardicRecipe(a,recipe){
 if(identifier(a.item)!=='bardic-inspiration'||!recipe.optionalDie)return;
 recipe.bardicInspiration={edition:edition(a.item)};
 recipe.optionalDie={...recipe.optionalDie,formula:CONFIG.Dice.BasicRoll.replaceFormulaData(recipe.optionalDie.formula,a.getRollData(),{missing:0})};
}
export async function consumeOptionalDie(effect){
 // Old worlds may contain suppressed duplicates from different bards. Once a
 // die is rolled they must not spring back into a second die.
 const actor=effect.parent,ids=bardicEffect(effect)?liveBardic(actor).map(e=>e.id):[effect.id];
 if(ids.length)await deleteEffects(actor,ids);
}
export function optionalD20Effects(actor,kind){
 kind=kind==='concentration'?'save':kind;
 return actor.effects.filter(e=>e.active&&e.getFlag(ID,'managed')&&e.getFlag(ID,'recipe')?.optionalDie?.kinds.includes(kind));
}
export function optionalD20Failure(spec,result){
 if(spec.kind==='attack'||spec.config?.saveType==='death'){if(result.fumble)return true;if(result.critical)return false;}
 return Number.isFinite(spec.config?.target)?result.total<spec.config.target:null;
}
