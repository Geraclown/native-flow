import {ID} from './rules.mjs';
import {capture,fingerprint,turn} from './state.mjs';
import {rpc,owner} from './transport.mjs';

const featureId='iOXO2uYNGk18FRYw';
const spells={
 phbsplSummonBeas:{slot:0,level:2,payment:'yyFdBBiV1I0JZ0AO',name:'Вызов зверя'},
 phbsplSummonFey0:{slot:1,level:3,payment:'RComyOtAHNSs9pPR',name:'Вызов феи'}
};
const legacySpells={niAor8tMV2uAOIEH:spells.phbsplSummonBeas,gtJIzFtbXhu8GrEL:spells.phbsplSummonFey0};
const sourceId=item=>(item?._stats?.compendiumSource??item?.flags?.dnd5e?.sourceId??item?.flags?.[ID]?.laaruSource)?.split('.').at(-1)??item?.id??item?._id;
const phantasmalFeature=item=>sourceId(item)===featureId&&item.system.source?.rules==='2024';
const active=item=>phantasmalFeature(item)&&!item.getFlag(ID,'formStored')&&Number(item.actor?.classes?.wizard?.system.levels)>=6;
const feature=actor=>actor.items.find(active);
function spellRule(item){
 if(item.type!=='spell'||item.getFlag(ID,'storedSpell')||item.getFlag(ID,'formStored')||item.getFlag(ID,'readyRelease')||item.getFlag(ID,'slowCompletion'))return null;
 const rule=(item.system.source.rules==='2024'?spells:item.system.source.rules==='2014'?legacySpells:{})[sourceId(item)];return rule&&item.system.level===rule.level?rule:null;
}
/** Native Cast activities retain their UUIDs and separate native LR counters.
 * Concentration is not an ignored property of either spell. */
export function adaptPhantasmalCreatures(source){
 if(!phantasmalFeature(source)||source.flags?.[ID]?.phantasmalAdapter===1)return;
 source.system.activities??={};
 for(const [id,rule]of Object.entries(spells)){
  const old=source.system.activities[rule.payment]??{},spent=Math.max(Number(old.uses?.spent)||0,Number(source.system.uses?.spent)||0);
  source.system.activities[rule.payment]={...old,_id:rule.payment,type:'cast',name:rule.name+' · без ячейки',activation:{type:'action',override:false},consumption:{targets:[{type:'activityUses',target:'',value:'1',scaling:{}}],spellSlot:false,scaling:{allowed:false}},uses:{max:'1',spent,recovery:[{period:'lr',type:'recoverAll'}]},spell:{...old.spell,uuid:'Compendium.fifthpendium.spells.Item.'+id,level:rule.level,ability:'int',properties:[],spellbook:false},flags:{...old.flags,[ID]:{...old.flags?.[ID],independentActivity:true,phantasmalPayment:rule.slot}}};
 }
 source.system.uses={max:'',spent:0,recovery:[]};source.flags??={};source.flags[ID]??={};source.flags[ID].phantasmalAdapter=1;source.flags[ID].mechanics={...source.flags[ID].mechanics,native:true};
}
export function phantasmalOptions(a){
 const rule=spellRule(a?.item??{}),f=rule&&feature(a.actor);if(!f)return [];
 const payment=f.system.activities.get(rule.payment);if(!payment?.uses.value)return [];
 const cached=a.getLinkedActivity?.();if(cached?.flags?.[ID]?.phantasmalPayment!==undefined&&cached.uuid!==payment.uuid)return [];
 return [{feature:f,payment,slot:rule.slot,name:f.name,kind:'phantasmal'}];
}
export function phantasmalLinked(a){const linked=a.getLinkedActivity?.();return linked?.flags?.[ID]?.phantasmalPayment!==undefined?linked:null;}
function paymentFor(a,usage){
 const linked=a.getLinkedActivity?.(usage.cause?.activity),tagged=usage.nativeFlowWizardFree;
 if(linked?.flags?.[ID]?.phantasmalPayment===undefined&&!tagged)return null;
 return phantasmalOptions(a).find(o=>o.payment.uuid===(tagged??linked?.uuid)&&o.payment.uuid===linked?.uuid)??null;
}
export async function draftPhantasmal(a,usage,options={}){
 if(a.item.getFlag(ID,'readyRelease')||a.item.getFlag(ID,'slowCompletion')||!spellRule(a.item)||!feature(a.actor))return usage;
 const payment=paymentFor(a,usage);if(payment)return {...usage,nativeFlowPhantasmal:'ill'};
 if(usage.nativeFlowPhantasmal!==undefined)return usage;
 const before=fingerprint(capture([a.actor.uuid])),clock=turn(),key='wizard:phantasmal:school';
 const school=game.user.isGM&&Object.hasOwn(options.decisions??{},key)?options.decisions[key]:game.user.isGM&&options.decisions?.['*']==='skip'?'con':await rpc(owner(a.actor),'choose',{actor:a.actor.uuid,title:a.item.name+' · школа заклинания',choices:[{id:'con',name:'Вызов',detail:'Обычное заклинание · полные хиты'},{id:'ill',name:'Иллюзия',detail:'Призрачный облик · полные хиты при расходовании ячейки'}]});
 if(clock!==turn()||before!==fingerprint(capture([a.actor.uuid])))throw Error('Заклинатель изменился во время выбора школы.');
 if(school==null||school===false||school==='skip')return null;
 return {...usage,nativeFlowPhantasmal:school};
}
/** Rebuilt authoritatively from the owned feature and native linked cost before
 * consumption. Recorded Ready/Slow casts already contain this validated clone. */
export function phantasmalActivity(a,usage={}){
 if(a.item.getFlag(ID,'readyRelease')||a.item.getFlag(ID,'slowCompletion'))return a;
 const linked=a.getLinkedActivity?.(usage.cause?.activity),school=usage.nativeFlowPhantasmal??(linked?.flags?.[ID]?.phantasmalPayment!==undefined?'ill':undefined);if(school===undefined)return a;
 const rule=spellRule(a.item),f=rule&&feature(a.actor);if(!f||!['con','ill'].includes(school))throw Error('Изменение школы Призрачными существами недоступно.');
 const payment=paymentFor(a,usage);
 if(linked?.flags?.[ID]?.phantasmalPayment!==undefined&&(!payment||school!=='ill'||usage.cause?.resources!==true||usage.consume===false||usage.consume?.spellSlot===true||Number(usage.scaling??0)!==0))throw Error('Для бесплатного призыва нужны доступное применение, школа Иллюзии и базовый уровень заклинания.');
 const patch={'system.school':school,[`flags.${ID}.phantasmalCast`]:{feature:f.uuid,free:!!payment,school}};
 // Existing cached spells may still contain the old native enchantment that
 // removed concentration. Repair only that exact Cast origin on this clone.
 if(linked?.item.uuid===f.uuid){patch.effects=a.item.effects.map(e=>{const data=e.toObject();if(data.type==='enchantment'&&data.system?.origin?.activity===linked.uuid)for(const holder of [data.system,data])if(Array.isArray(holder.changes))holder.changes=holder.changes.filter(c=>!(c.key==='system.properties'&&c.value==='-concentration'));return data;});}
 return a.item.clone(patch,{keepId:true}).system.activities.get(a.id);
}
/** Applied to native getTokenData output before a Token appears, so arrival
 * damage, healing, and maximum HP all see the same halved starting value. */
export function patchPhantasmalSummon(a,actorData){
 const cast=a.item.getFlag(ID,'phantasmalCast');if(!cast?.free)return;
 const hp=actorData.system.attributes.hp,maximum=Math.floor(Number(hp.max)/2);
 if(!Number.isFinite(maximum)||maximum<1)throw Error('В родном блоке призыва отсутствуют максимальные хиты.');
 hp.max=maximum;hp.value=Math.min(maximum,Math.floor(Number(hp.value)/2));
 actorData.flags??={};actorData.flags[ID]??={};actorData.flags[ID].phantasmalCreature={feature:cast.feature,spell:a.item.uuid};
}
