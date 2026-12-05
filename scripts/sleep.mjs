import {ID} from './rules.mjs';
import {identifier,edition,castsSpell} from './library.mjs';
import {familiarFeature} from './familiar.mjs';
import {applyEffects,durationSeconds} from './effects.mjs';
import {saveOptions} from './conditions.mjs';
import {metamagicSave} from './metamagic.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {applyInfusionStatus} from './infusion-powers.mjs';

const legacyFeatures={
 cnTbpPPeGW7vGjOV:{identifier:'nasledie-fej',magic:true},
 zZNREMmWOz2TMcLH:{identifier:'trans',noSleep:true},
 JePsnH4tUBVL6QUt:{identifier:'trans',magic:true,noSleep:true},
 lVfUDQurdLAuxpze:{identifier:'trans',magic:true,noSleep:true},
 tDfk4Kj9w1BGwhAB:{identifier:'astralnyj-trans',magic:true,noSleep:true},
 pLyFMHOMwx4lUrZj:{identifier:'ustojchivost-konstrukcii',magic:true,noSleep:true},
 a3RwCDSq0pzSm4M6:{identifier:'priroda-nezhiti',magic:true,noSleep:true}
};
function sleepFeature(item){
 if(item.getFlag(ID,'formStored'))return null;
 const ref=item._stats?.compendiumSource??item.flags.dnd5e?.sourceId??item.getFlag(ID,'laaruSource')??'',source=ref.split('.').at(-1),row=legacyFeatures[source];
 if(ref.startsWith('Compendium.laaru-dnd5-hw.classfeatures.')&&row&&item.system.identifier===row.identifier&&edition(item)==='2014')return row;
 const id=identifier(item);if(id==='fey-ancestry'&&edition(item)==='2014')return {magic:true};
 if(['trance','astral-trance','constructed-resilience','deathless-nature'].includes(id))return {noSleep:true,magic:id!=='trance'||edition(item)==='2024'};
 const explicit=item.getFlag(ID,'mechanics');return explicit?.noSleep||explicit?.magicSleepImmunity?{noSleep:!!explicit.noSleep,magic:!!explicit.magicSleepImmunity}:null;
}
export function sleepImmunity(actor,revision){
 if(familiarFeature(actor,'aspect-of-moon'))return true;
 const traits=actor.system.traits.ci.value;if(traits.has('sleeping'))return true;
 if(revision==='2014'&&(actor.system.details.type?.value==='undead'||traits.has('charmed')))return true;
 if(revision==='2024'&&traits.has('exhaustion'))return true;
 return actor.items.some(i=>{const r=sleepFeature(i);return r?.magic||revision==='2024'&&r?.noSleep;});
}
/** Correct only exact, authored mistakes; ordinary native/HB overrides remain intact. */
export function adaptSleepData(source){
 const ref=source._stats?.compendiumSource??source.flags?.dnd5e?.sourceId??'',id=ref.split('.').at(-1)||source._id;
 if(id!=='phbsplSleep00000'||source.system?.identifier!=='sleep'||source.system.source?.rules!=='2024')return;
 source.flags??={};source.flags[ID]??={};if(source.flags[ID].sleepAdapter===1)return;
 const s=source.system;if(Number(s.range?.value)===90)s.range.value='60';
 if(s.target?.template?.type==='circle'&&Number(s.target.template.size)===5)s.target.template.type='sphere';
 s.target.affects.choice=true;if(!s.properties.includes('vocal'))s.properties.push('vocal');source.flags[ID].sleepAdapter=1;
}
export async function chooseSleepTargets(tx,a,targets,{choose}){
 if(edition(a.item)!=='2024')return targets;
 const selected=new Set(targets.map(t=>t.uuid));
 for(let n=0;n<128;n++){
  const choice=await choose(tx,'sleep-targets:'+n,a.actor,'Кого усыпить?',[{id:'apply',name:`Применить к выбранным (${selected.size})`},...targets.map(t=>({id:t.uuid,name:(selected.has(t.uuid)?'✓ ':'○ ')+t.name,img:t.texture.src}))]);
  if(choice==='apply')return targets.filter(t=>selected.has(t.uuid));if(!targets.some(t=>t.uuid===choice))throw Error('Выбор целей сна отменён.');selected.has(choice)?selected.delete(choice):selected.add(choice);
 }
 throw Error('Выбор целей сна не завершён.');
}
async function condition(a,tx,target,{phase,concentration}){
 const wanted=phase==='asleep'?'unconscious':'incapacitated',immune=target.actor.system.traits.ci.value.has(wanted);if(phase==='asleep'&&immune)return null;
 const status=immune?undefined:wanted;
 const recipe={replaceNative:true,status,endOnDamage:true,seconds:durationSeconds(a.duration)||60,sleep:{edition:edition(a.item),phase},...(phase==='drowsy'?{periodic:{when:'end',save:'wis',dc:a.save.dc.value,sleepTransition:true,nextTurn:true}}:{})};
 const effects=(await applyEffects(a,tx,[target.actor],{extra:recipe,concentration})).map(uuid=>fromUuidSync(uuid));
 for(const effect of effects)if(phase==='asleep')await effect.update({statuses:['sleeping','unconscious','incapacitated']});
 if(phase==='asleep'&&!target.actor.statuses.has('prone'))await applyInfusionStatus(tx,target.actor,'prone');
 return effects[0];
}
export function sleepPoolSpec(a){
 const data=a.getRollData(),parts=a.damage.parts.map(p=>p.scaledFormula(data.scaling,{modifiers:false})).filter(Boolean);
 if(!parts.length)throw Error('В данных заклинания отсутствует формула запаса ПЗ сна.');
 return {actor:a.actor.uuid,kind:'formula',nonDamage:true,formula:parts.map(p=>'('+p+')').join(' + '),rollData:data,label:'Сон · запас ПЗ'};
}
export async function resolveSleep(tx,a,targets,{roll,optionalBonus}){
 const revision=edition(a.item),concentration=tx.concentration&&fromUuidSync(tx.concentration,{strict:false});
 if(revision==='2014'){
  const rolls=await roll(tx,'sleep:pool',sleepPoolSpec(a));let remaining=rolls.reduce((n,r)=>n+r.total,0);
  for(const target of [...targets].sort((a,b)=>a.actor.system.attributes.hp.value-b.actor.system.attributes.hp.value)){
   const hp=target.actor.system.attributes.hp.value;
   if(target.actor.statuses.has('unconscious')||hp<=0)continue;
   if(sleepImmunity(target.actor,revision)||target.actor.system.traits.ci.value.has('unconscious')){tx.results.push({name:target.name,token:target.uuid,outcome:'Невосприимчивость ко сну'});continue;}
   if(hp>remaining){tx.results.push({name:target.name,token:target.uuid,outcome:'Недостаточно запаса ПЗ сна'});continue;}
   remaining-=hp;await condition(a,tx,target,{phase:'asleep'});tx.results.push({name:target.name,token:target.uuid,outcome:'Магический сон',remaining});
  }return;
 }
 if(!Number.isFinite(a.save.dc.value))throw Error('Не вычислена сложность спасброска сна.');
 for(const target of targets){
  if(sleepImmunity(target.actor,revision)){tx.results.push({name:target.name,token:target.uuid,outcome:'save',automaticSave:true});continue;}
  const meta=await metamagicSave(a,target),options=saveOptions(a,target,'wis');if(meta.disadvantage)options.disadvantage=true;
  let success=meta.automatic,total;
  if(!success){const key='sleep:'+target.id,rs=await roll(tx,'save:'+key,{actor:target.actor.uuid,kind:'save',config:{ability:'wis',target:a.save.dc.value,rolls:[{options}]},label:'Усыпление · '+target.name}),result=await optionalBonus(tx,key,target.actor,rs[0],'save');total=result.total;success=total>=a.save.dc.value;}
  if(!success)await condition(a,tx,target,{phase:'drowsy',concentration});tx.results.push({name:target.name,token:target.uuid,outcome:success?'save':'fail',save:total});
 }
}
export async function finishSleepSave(effect,saved,tx){
 const recipe=effect.getFlag(ID,'recipe');if(!recipe?.periodic?.sleepTransition||saved||!effect.parent.effects.has(effect.id))return;
 const actor=effect.parent;if(actor.system.traits.ci.value.has('unconscious')){await effect.delete();return;}
 const next=foundry.utils.deepClone(recipe);delete next.periodic;next.sleep.phase='asleep';next.status='unconscious';
 await effect.update({statuses:['sleeping','unconscious','incapacitated'],[`flags.${ID}.recipe`]:next});if(!actor.statuses.has('prone'))await applyInfusionStatus(tx,actor,'prone');
}
export function sleepingNearby(actor){
 const self=canvas.scene?.tokens.find(t=>t.actor?.uuid===actor.uuid);if(!self)return [];
 return canvas.scene.tokens.filter(t=>t.actor&&t.actor.uuid!==actor.uuid&&distanceAt(self,t)<=convertRange(5)+.01&&t.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.sleep));
}
export async function wakeSleeper(tx,actor,{choose}){
 const targets=sleepingNearby(actor),id=targets.length===1?targets[0].uuid:await choose(tx,'wake-target',actor,'Кого разбудить?',targets.map(t=>({id:t.uuid,name:t.name,img:t.texture.src}))),target=targets.find(t=>t.uuid===id);
 if(!target||!sleepingNearby(actor).some(t=>t.uuid===id))throw Error('В пределах 5 футов нет выбранного существа под действием сна.');
 await target.actor.deleteEmbeddedDocuments('ActiveEffect',target.actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.sleep).map(e=>e.id));tx.results.push({name:target.name,token:target.uuid,outcome:'Разбужен'});
}
export function registerSleepImmunity(){
 Hooks.on('preCreateActiveEffect',(effect,data)=>{
  const actor=effect.parent;if(actor?.documentName!=='Actor'||!data.statuses?.includes('sleeping'))return;
  if(familiarFeature(actor,'aspect-of-moon'))return false;
  const uuid=data.system?.origin?.activity??data.origin,source=uuid&&fromUuidSync(uuid,{strict:false});if(source?.item&&castsSpell(source)&&sleepImmunity(actor,'2014'))return false;
 });
}
