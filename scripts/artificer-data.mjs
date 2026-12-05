import {ID} from './rules.mjs';

// Exact installed Laaru sources; use native ItemChoice and class levels.
export const artificerInfusions={
 "Acth5L3WKO8Jb4Jp": {
  "mechanic": "homunculus-servant",
  "level": 2
 },
 "C0t0iLVcGPA7AQix": {
  "mechanic": "healing-salve",
  "level": 2
 },
 "DNilpEtroglRsacn": {
  "mechanic": "radiant-weapon",
  "level": 6
 },
 "FPny0wME7ZUQriJg": {
  "mechanic": "silent-weapon",
  "level": 2
 },
 "FqD8wBaZFX2fB3px": {
  "mechanic": "helm-of-awareness",
  "level": 10
 },
 "KbAUphTnsGrQFD6t": {
  "mechanic": "enhanced-arcane-focus",
  "level": 2
 },
 "N4sCbW7T84idcIMz": {
  "mechanic": "replicate-magic-item",
  "level": 2
 },
 "NVemMN1n19EOWy8i": {
  "mechanic": "repeating-shot",
  "level": 2
 },
 "Oo05tiJtVOM8HSwZ": {
  "mechanic": "armor-of-magical-strength",
  "level": 2
 },
 "OuU1bnymBUK8A0qm": {
  "mechanic": "spell-refueling-ring",
  "level": 6
 },
 "PUMHKWPWtk6rQoXi": {
  "mechanic": "strengthened-defense",
  "level": 6
 },
 "SEIlfNRQg5yDWBOO": {
  "mechanic": "arcane-propulsion-armor",
  "level": 14
 },
 "U3IYlzPyVKQzuqFL": {
  "mechanic": "energized-quiver",
  "level": 6
 },
 "VrQhzJBTgwhg1JDJ": {
  "mechanic": "enhanced-weapon",
  "level": 2
 },
 "W5AUYOnfQDlrbyeM": {
  "mechanic": "resistance-breaker",
  "level": 2
 },
 "Yp1o59ZH7rRRQ1I5": {
  "mechanic": "deadly-weapon",
  "level": 6
 },
 "bfVo1wIjPO6p5qIq": {
  "mechanic": "boots-of-the-winding-path",
  "level": 6
 },
 "qfdtlA7AM8DBMHGU": {
  "mechanic": "repulsion-shield",
  "level": 6
 },
 "rVa0I0sHG6vmIDpn": {
  "mechanic": "enhanced-defense",
  "level": 2
 },
 "tdtAfb8kT9efRSca": {
  "mechanic": "mind-sharpener",
  "level": 2
 },
 "x7FMA2qGBo4kqvZP": {
  "mechanic": "resistant-armor",
  "level": 6
 },
 "yBZXfwKvO1W7cFPD": {
  "mechanic": "returning-weapon",
  "level": 2
 }
};
export const infusionChoiceId='nfArtInfusions00';
export const mistaggedArtificerInfusions=new Set(['KbAUphTnsGrQFD6t','SEIlfNRQg5yDWBOO','x7FMA2qGBo4kqvZP']);
// dnd5e fills these three originally empty identifiers when it imports them.
// Keep their exact source identity valid after that native migration.
export const generatedArtificerIdentifiers={KbAUphTnsGrQFD6t:'uluchshennaya-magicheskaya-fokusirovka',SEIlfNRQg5yDWBOO:'dvizhimyj-magiej-dospeh',x7FMA2qGBo4kqvZP:'bronya-ustojchivosti'};
export const infusionUuid=id=>`Compendium.laaru-dnd5-hw.classfeatures.Item.${id}`;
export function adaptArtificerMaterials(source){
 const uuid=source._stats?.compendiumSource??source.flags?.dnd5e?.sourceId??'',id=uuid.split('.').at(-1)||source._id;
 const kind={GRSrDtwRL9dco8vZ:'staff',V8a3ovsnnypFzzVw:'rod'}[id];
 if(!kind||uuid&&!uuid.startsWith('Compendium.laaru-dnd5-hw.items.')||source.system?.source?.rules!=='2014'||source.system.source.book!=='PHB'||source.flags?.[ID]?.mundaneFocus)return;
 // These exact PHB adventuring-gear records are ordinary arcane foci. The
 // source pack incorrectly marks them magical, preventing every infusion.
 source.system.properties=(source.system.properties??[]).filter(p=>p!=='mgc');
 source.flags??={};source.flags[ID]??={};source.flags[ID].mundaneFocus=kind;
}
export function adaptArtificerData(source,identity){
 if(!identity)return false;
 const row=artificerInfusions[identity.id],s=source.system;
 if(mistaggedArtificerInfusions.has(identity.id))s.source.rules='2014';
 if(identity.id==='JrKZxVpwbAFQlGzm'){
  if(Array.isArray(s.advancement))s.advancement=Object.fromEntries(s.advancement.map(a=>[a._id,a]));
  s.advancement??={};
  if(!s.advancement[infusionChoiceId]){
   const choices={2:{count:4,replacement:false}};
   for(let level=3;level<=20;level++)choices[level]={count:[6,10,14,18].includes(level)?2:0,replacement:true};
   s.advancement[infusionChoiceId]={_id:infusionChoiceId,type:'ItemChoice',name:'Известные инфузии',configuration:{type:'feat',pool:Object.keys(artificerInfusions).map(id=>({uuid:infusionUuid(id)})),choices,allowDrops:false,restriction:{type:'',subtype:''}},value:{},hint:'Изученные инфузии. При каждом новом уровне изобретателя можно заменить одну; число действующих предметов учитывается отдельно.'};
  }
  return true;
 }
 if(row){
  s.prerequisites={...s.prerequisites,level:row.level,repeatable:identity.id==='N4sCbW7T84idcIMz'};
  source.flags??={};source.flags[ID]??={};source.flags[ID].infusion={source:identity.uuid,level:row.level};
  const riderIds=new Set(Object.values(s.activities??{}).filter(a=>a.type==='enchant').flatMap(a=>(a.effects??[]).flatMap(p=>p.riders?.effect??[])));
  if(identity.id==='KbAUphTnsGrQFD6t')for(const e of source.effects??[])if(e.type==='base'&&riderIds.has(e._id)&&e.system?.changes?.some(c=>['system.bonuses.msak.attack','system.rolls.attack.msak.bonus'].includes(c.key))){
   // This infusion improves spell attacks, never spell damage. Its rider must
   // follow the held, attuned item rather than the artificer who knows it.
   e.transfer=true;e.system.changes=e.system.changes.filter(c=>!['system.bonuses.msak.damage','system.bonuses.rsak.damage','system.rolls.damage.msak.bonus','system.rolls.damage.rsak.bonus'].includes(c.key));
   if(!e.system.changes.some(c=>c.key===`flags.${ID}.ignoreHalfCoverSpells`))e.system.changes.push({key:`flags.${ID}.ignoreHalfCoverSpells`,value:true,type:'override',phase:'initial',priority:20});
  }
  if(identity.id==='FqD8wBaZFX2fB3px'){
   const e=source.effects?.find(e=>e.type==='base'&&e.system?.changes?.some(c=>c.key==='system.traits.ci.value'&&c.value==='surprised'));
   if(e){e.transfer=true;for(const c of e.system.changes??[])if(c.key==='system.traits.ci.value'&&c.value==='surprised')c.conditions=JSON.stringify({o:'NOR',v:['incapacitated','paralyzed','stunned','unconscious','petrified','dead'].map(status=>({k:`statuses.${status}`,v:1,o:'exact'}))});}
   if(e)for(const a of Object.values(s.activities??{}))if(a.type==='enchant')for(const p of a.effects??[]){p.riders??={};p.riders.effect??=[];if(!p.riders.effect.includes(e._id))p.riders.effect.push(e._id);}
  }
  if(['KbAUphTnsGrQFD6t','FqD8wBaZFX2fB3px'].includes(identity.id)){
   // Native dnd5e stores this index on an activity edit, but import migration
   // does not run that edit hook. Source riders must never buff their creator.
   source.flags.dnd5e??={};source.flags.dnd5e.riders??={};
   source.flags.dnd5e.riders.effect=[...new Set([...(source.flags.dnd5e.riders.effect??[]),...Object.values(s.activities??{}).filter(a=>a.type==='enchant').flatMap(a=>(a.effects??[]).flatMap(p=>p.riders?.effect??[]))])];
  }
  // The actual Radiant Weapon reaction is the native rider item. Laaru also
  // contains an obsolete, empty save activity which points to a foreign pool.
  const obsolete=s.activities?.dnd5eactivity100;
  if(identity.id==='DNilpEtroglRsacn'&&obsolete?.type==='save'&&!obsolete.activation?.type&&!obsolete.effects?.length&&!obsolete.damage?.parts?.length&&obsolete.consumption?.targets?.every(t=>t.target==='Compendium.dnd-tashas-cauldron.tcoe-character-options.Item.tcoeartInfuseIte'))delete s.activities.dnd5eactivity100;
  for(const a of Object.values(s.activities??{}))if(a.type==='enchant'){
   if(row.mechanic==='enhanced-arcane-focus')a.restrictions={...a.restrictions,type:''};
   a.activation={...a.activation,type:'special',value:0,override:true};
   a.range={...a.range,units:'touch',override:true};
   a.target={...a.target,override:true,affects:{...a.target?.affects,type:'object',count:'1'}};
   for(const target of a.consumption?.targets??[])if(target.type==='itemUses'&&target.target==='Compendium.dnd-tashas-cauldron.tcoe-character-options.Item.tcoeartInfuseIte')target.target=infusionUuid('ycGcViEmhGpZrO2N');
  }
 }
 if(identity.id==='IyqsBfUhV6y2p97t'){
  source.effects??=[];
  // dnd5e already doubles proficient tools and leaves existing expertise alone.
  // A native transfer effect keeps add/remove and multiclass changes reversible.
  if(!source.effects.some(e=>(e.system?.changes??[]).some(c=>c.key==='flags.dnd5e.toolExpertise')))
   source.effects.push({_id:'nfToolExpert0000',name:source.name,img:source.img,type:'base',transfer:true,disabled:false,system:{changes:[{key:'flags.dnd5e.toolExpertise',value:true,type:'override',phase:'initial',priority:20}]},flags:{[ID]:{artificerAdapter:1}}});
 }
 if(identity.id==='i3ITD5tqOV0nLLCE'){
  for(const a of Object.values(s.activities??{}))if(a.type==='enchant')a.range={...a.range,units:'touch',override:true};
  for(const e of source.effects??[])for(const c of e.system?.changes??[])if(c.key==='system.description')c.key='system.description.value';
  s.activities??={};s.activities.nfTinkerEnd00000??={_id:'nfTinkerEnd00000',name:'Снять свойство',type:'utility',activation:{type:'action',value:1,override:true},range:{units:'touch',override:true},target:{override:true,affects:{count:'1',type:'object'}},consumption:{targets:[],spellSlot:false},flags:{[ID]:{mechanics:{tinkeringEnd:true}}}};
 }
 return !!row||['IyqsBfUhV6y2p97t','i3ITD5tqOV0nLLCE'].includes(identity.id);
}
export function registerArtificerPrerequisites(identityOf){
 const Feat=CONFIG.Item.dataModels.feat,validate=Feat.prototype.validatePrerequisites;
 Feat.prototype.validatePrerequisites=function(context={},options={}){
  const identity=identityOf(this.parent),row=identity&&artificerInfusions[identity.id];
  if(row&&context.actor){const level=Number(context.actor.classes?.artificer?.system.levels??0);context={...context,level:Math.min(Number(context.level??level),level)};}
  return validate.call(this,context,options);
 };
}
