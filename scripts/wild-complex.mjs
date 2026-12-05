import {ID} from './rules.mjs';
import {primaryActivity} from './library.mjs';
import {capture,fingerprint,turn} from './state.mjs';
import {convertRange} from './opportunity.mjs';
import {applyEffects} from './effects.mjs';
import {roll,persist} from './interaction.mjs';
import {rpc,gm} from './transport.mjs';
import {wildChoice} from './wild-magic.mjs';
import {ensureSummonTemplate,createManagedSummon,assignSummonInitiative} from './summons.mjs';
import {validateNativeSummonPositions} from './native-summons.mjs';
import {legacyPolymorphImmune} from './forms.mjs';

// Exact native sources from the installed 2014 Monster Manual and SKT. No
// generated creature statistics or copied executable compendium macros.
export const WILD_CREATURES={
 modrons:['gq5bqI3IBE6AJc3a','aVsrETWka1LIoH57','TO46APSDzOTRZny0','0Yf50tcMRapd33W4','9YiAsrfM4OCv1NEq'].map(id=>'Compendium.laaru-dnd5-hw.monsters.Actor.'+id),
 flumph:'Compendium.laaru-dnd5-hw.monsters.Actor.JRsyEAn3W4rONCqY',
 unicorn:'Compendium.laaru-dnd5-hw.monsters.Actor.w54VQ7iHx7JQzgWI',
 sheep:'Compendium.laaru-dnd5-hw.monsters2.Actor.3YnjL57TmnjBhGLQ'
};
function unchanged(tx,before,expectedTurn){if(expectedTurn!==turn()||fingerprint(capture(tx.scope))!==before){const error=new Error('Участники изменились во время выбора результата дикой магии.');error.nativeFlowConflict=true;throw error;}}
/** Resolve only these source-confirmed table entries, within the calling journal. */
export async function resolveWildComplex(tx,feature,value,key,{stage}){
 if([91,92].includes(value)){
  await applyEffects(primaryActivity(feature),tx,[feature.actor],{extra:{replaceNative:true,wildReincarnation:true,seconds:60}});
  tx.results.push({name:feature.actor.name,outcome:'Реинкарнация при смерти · 1 минута'});return true;
 }
 if([77,78].includes(value)){
  const self=canvas.scene.tokens.find(t=>t.actor?.uuid===feature.actor.uuid);if(!self)throw new Error('Для превращения нужен токен чародея.');
  if(legacyPolymorphImmune(feature.actor)){tx.results.push({name:feature.actor.name,outcome:'Превращение не действует на эту цель'});return true;}
  const original=await fromUuid('Compendium.laaru-dnd5-hw.spells.Item.8qeo9ZE7VnkmVKcv'),data=original.toObject();
  data._stats??={};data._stats.compendiumSource=original.uuid;data.effects=[];data.flags={[ID]:{wildSurgeSpell:true,wildSurgeForcedSave:true}};data.system.sourceItem='class:sorcerer';
  for(const a of Object.values(data.system.activities??{})){a.activation={type:'special',override:true};a.consumption={spellSlot:false,targets:[]};a.duration={...a.duration,concentration:false,override:true};a.range={override:true,units:'self'};}
  const item=new CONFIG.Item.documentClass(data,{parent:feature.actor});item.prepareFinalAttributes();
  const activity=primaryActivity(item)??item.system.activities.contents[0];
  tx.forms??={};tx.forms[self.uuid]=WILD_CREATURES.sheep;
  await stage(tx,activity,[self],`wild:${key}:sheep`);return true;
 }
 if(![5,6,37,38,47,48].includes(value))return false;
 const flumph=value===37||value===38,modron=value===5||value===6,actor=feature.actor,a=primaryActivity(feature),event=`${key}:${Math.ceil(value/2)}`;
 let uuid=flumph?WILD_CREATURES.flumph:WILD_CREATURES.unicorn;
 if(modron){
  const before=fingerprint(capture(tx.scope)),expectedTurn=turn(),sources=(await Promise.all(WILD_CREATURES.modrons.map(uuid=>fromUuid(uuid,{strict:false})))).filter(Boolean);
  uuid=await wildChoice(tx,`wild-modron:${key}`,actor,'Мастер · Выберите модрона',sources.map(s=>({id:s.uuid,name:s.name,img:s.img})),{gmOnly:true,required:true});unchanged(tx,before,expectedTurn);
  if(!uuid)throw new Error('Выбор модрона отменён. Действие будет восстановлено.');
 }
 const source=await fromUuid(uuid),count=flumph?(await roll(tx,`wild-flumph-count:${key}`,{actor:actor.uuid,kind:'formula',formula:'1d6',label:'Число фламфов'}))[0].total:1;
 if(!Number.isInteger(count)||count<1||count>6)throw new Error('Недопустимое число существ дикой магии.');
 const template=await ensureSummonTemplate(source,null),before=fingerprint(capture(tx.scope)),expectedTurn=turn();tx.wildSummons??={};
 let saved=tx.wildSummons[event];
 if(!saved||saved.source!==uuid||saved.positions.length!==count){
  const positions=await rpc(gm(),'native-summon-placement',{actor:actor.uuid,template:template.uuid,count});unchanged(tx,before,expectedTurn);
  if(!positions?.length)throw new Error('Размещение дикой магии отменено. Действие будет восстановлено.');
  saved=tx.wildSummons[event]={source:uuid,positions};
 }
 validateNativeSummonPositions(a,template,saved.positions,count,undefined,{range:convertRange(flumph?60:5),unoccupied:flumph||modron,seePlacement:false,clearPath:false});
 let effect;const tokens=[];
 for(const position of saved.positions){
  const created=await createManagedSummon(a,tx,{source,position,seconds:60,controller:null,casterEffect:effect});effect=created.effect;tokens.push(created.token);
  if(flumph&&!created.actor.system.traits.ci.value.has('frightened'))await applyEffects(a,tx,[created.actor],{extra:{replaceNative:true,status:'frightened',seconds:60}});
  tx.results.push({name:created.token.name,token:created.token.uuid,outcome:'Под контролем мастера · 1 минута',summoned:true});
 }
 await assignSummonInitiative(tokens,actor,flumph?'group':'roll',tx);await persist(tx);return true;
}
