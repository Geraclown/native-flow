import {adaptAnimalCompanionData,orderAnimalTurns} from './animal-companion.mjs';
import {orderMountedTurns} from './mounted.mjs';
import {adaptBeastMasterData} from './beast-master.mjs';
import {adaptBattleSmithData,orderSteelTurns} from './battle-smith.mjs';
import {adaptMonk2014,registerMonkPassives} from './monk-2014.mjs';
import {adaptMonkMovement} from './monk-movement.mjs';
import {adaptWandData,registerWandCasts} from './wands.mjs';
import {adaptArtilleristData} from './artillerist.mjs';
import {adaptAlchemistData} from './alchemist.mjs';
import {adaptWizardSpells} from './wizard-spells.mjs';
import {adaptBardBase} from './bard-base.mjs';
import {adaptWizardCombat} from './wizard-combat.mjs';
import {registerEffectSight} from './conditions.mjs';
import {adaptPactBlade} from './pact-blade.mjs';
import {adaptLegacyWeaponBonus} from './legacy-weapon-bonus.mjs';
import {adaptWizardRest} from './wizard-rest.mjs';
import {adaptLevistus} from './tomb.mjs';
import {adaptSleepData} from './sleep.mjs';
import {adaptHunterData} from './hunter-2014.mjs';
import {adaptArmorerData} from './armorer.mjs';
import {adaptInfusionPowers} from './infusion-powers.mjs';
import {ID} from './rules.mjs';
import {adaptSpellStoring,registerSpellStoring} from './spell-storing.mjs';
import {adaptSorceryResources,registerSorcerySlotView} from './sorcery-resources.mjs';
import {adaptArtificerData,adaptArtificerMaterials,registerArtificerPrerequisites,mistaggedArtificerInfusions,generatedArtificerIdentifiers} from './artificer-data.mjs';
import {laaruIdentities,laaruManeuvers,laaruObsoleteSpellLists,laaruElementalDisciplines} from './laaru-data.mjs';

export const canonicalUuid=uuid=>uuid?.replace(/^(Compendium\.[^.]+\.[^.]+)\.([^.]+)$/,'$1.Item.$2');
export function laaruIdentity(item){
 if(!item?.system)return null;
 const source=canonicalUuid(item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??item.flags?.[ID]?.laaruSource);
 if(source&&!source.startsWith('Compendium.laaru-dnd5-hw.'))return null;
 if(item.pack&&!item.pack.startsWith('laaru-dnd5-hw.'))return null;
 const id=source?.split('.').at(-1)??item.id??item._id,row=laaruIdentities[id];
 if(item.system.source?.rules!=='2014'&&!(mistaggedArtificerInfusions.has(id)&&item.system.identifier===''&&['TCoE','TCE'].includes(item.system.source?.book)))return null;
 return row&&(row.identifier===item.system.identifier||generatedArtificerIdentifiers[id]===item.system.identifier)?{...row,id,uuid:`Compendium.laaru-dnd5-hw.${row.pack}.Item.${id}`} : null;
}
// An owned copy may have lost its pack link or acquired a new identifier
// during import. Recover only the spell identity, never edit the sheet.
const paladinSpellSources=new Map([
 ['Compendium.laaru-dnd5-hw.spells.Item.jYsMCeg6AbSHzq1F','bless'],
 ['Compendium.laaru-dnd5-hw.spells.Item.WO8AgSsdM8ZaqWBD','divine-favor'],
 ['Compendium.dnd5e.spells.Item.8dzaICjGy6mTUaUr','bless'],
 ['Compendium.dnd5e.spells.Item.8MICCMeOXT3aJUy9','divine-favor'],
 ...['dnd5e.spells24','fifthpendium.spells'].flatMap(pack=>[
  ['Compendium.'+pack+'.Item.phbsplBless00000','bless'],
  ['Compendium.'+pack+'.Item.phbsplDivineFavo','divine-favor']
 ])
]);
export function mechanicIdentifier(item){
 const known=laaruIdentity(item)?.mechanic,id=item?.system?.identifier??'';
 if(known||item?.type!=='spell'||item.system?.level!==1||id==='bless'||id==='divine-favor')return known??id;
 const source=canonicalUuid(item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??item.flags?.[ID]?.laaruSource);
 const linked=paladinSpellSources.get(source);
 if(linked)return linked;
 if(/^blagoslovenie-+bless$/i.test(id))return 'bless';
 if(/^(?:milost-bozhestva|bozhestvennoe-blagovolenie)-+divine-favor$/i.test(id))return 'divine-favor';
 // Last resort for unlinked, localized copies. Avoid substring matches
 // such as Blessing of the Forge and similarly named homebrew attacks.
 const name=item.name?.trim().replace(/\s+/g,' ')??'';
 if(item.system.school==='enc'&&/^(?:bless|благословение(?:\s*(?:\/\s*bless|\[bless\]|\(bless\)))?)$/i.test(name))return 'bless';
 if(['evo','trs'].includes(item.system.school)&&/^(?:divine favor|(?:милость божества|божественное благоволение)(?:\s*(?:\/\s*divine favor|\[divine favor\]|\(divine favor\)))?)$/i.test(name))return 'divine-favor';
 return id;
}

function divineSmiteSlotCost(){
 return {spellSlot:false,scaling:{allowed:true,max:'8'},targets:[{type:'spellSlots',target:'1',value:'1',scaling:{mode:'level',formula:'1'}}]};
}

function adaptRageActions(source){
 if(mechanicIdentifier(source)!=='rage')return;
 const legacy=source.system.source?.rules==='2014',variant=legacy?'end-rage':'extend-rage',id=legacy?'nfRageEnd0000000':'nfRageExtend0000';
 const activities=source.system.activities??={};
 if(activities[id])return;
 activities[id]={_id:id,name:legacy?'Завершить ярость':'Продлить ярость',type:'utility',activation:{type:'bonus',value:1},consumption:{targets:[],spellSlot:false},range:{units:'self'},target:{affects:{type:'self'}},effects:[],flags:{[ID]:{variant}}};
}

function adaptLaaru(source){
 adaptWandData(source);
 adaptLegacyWeaponBonus(source);
 adaptSleepData(source);
 if(source.flags?.[ID]?.slowCompletion||source.flags?.[ID]?.readyRelease)return; // A paid, scaled cast awaiting its next-turn action.
 adaptWarlockGrantedSpell(source);
 adaptLaaruElementalData(source);
 repairElementalEnvironmentDescription(source);
 const identity=laaruIdentity(source);if(!identity)return;
 adaptMonk2014(source,identity);adaptMonkMovement(source,identity);
 adaptArtificerData(source,identity);
 adaptWarlockData(source,identity);adaptLevistus(source,identity);adaptPactBlade(source,identity);
 source.flags??={};source.flags[ID]??={};source.flags[ID].laaruSource=identity.uuid;
 if(identity.mechanic==='metamagic-adept')source.system.uses={...source.system.uses,max:'2',recovery:[{period:'lr',type:'recoverAll'}]};
 // Exact source documents omit or misstate their native pools. Run this small
 // repair before the historical adapter guard, including previously imported actors.
 if(['ywX8u1qxGSVxDEv7','WAwJ9J9ctHOQD9sc','pquwueEMweRhiWaq'].includes(identity.id)){
  if(identity.id==='WAwJ9J9ctHOQD9sc')source.system.uses.max='max(1, @abilities.int.mod)';
  for(const a of Object.values(source.system.activities??{}))if(a.type==='utility'){
   const target=identity.id==='ywX8u1qxGSVxDEv7'?'Compendium.laaru-dnd5-hw.classfeatures.Item.FhO0bbl06RGhrRwY':identity.id==='pquwueEMweRhiWaq'?'Compendium.laaru-dnd5-hw.classfeatures.Item.hpLNiGq7y67d2EHA':'';
   const old=a.consumption?.targets?.[0],linked=old?.type==='itemUses'&&old.target&&!old.target.startsWith('Compendium.');
   a.consumption={...a.consumption,spellSlot:false,targets:[{type:'itemUses',target:linked?old.target:target,value:identity.id==='ywX8u1qxGSVxDEv7'?'2':'1',scaling:{}}]};
   a.activation={...a.activation,type:identity.id==='pquwueEMweRhiWaq'?'special':'reaction',value:1};
  }
 }
 // Hunter's published Uncanny Dodge is the same defensive reaction as Rogue's.
 // Repair this exact source even on actors already migrated by adapter v6.
 if(identity.id==='7pyZjz5vlUWV01qQ')for(const a of Object.values(source.system.activities??{}))if(a.type==='utility'){
  a.activation={...a.activation,type:'reaction',value:1,condition:'Когда видимый атакующий попадает по вам атакой'};
  a.consumption={...a.consumption,targets:[],spellSlot:false};
 }
 // This exact Laaru feature is already resolved as separate radiant damage by
 // the shared rider handler. Its legacy transfer bonus otherwise adds a second
 // d8 inside the weapon's damage roll, with the weapon's damage type.
 if(identity.mechanic==='improved-divine-smite')for(const e of source.effects??[]){
  const changes=e.system?.changes??[];
  if(changes.length===1&&['system.bonuses.mwak.damage','system.rolls.damage.mwak.bonus'].includes(changes[0].key)&&/^\+?1d8\[radiant\]$/i.test(String(changes[0].value).replace(/\s/g,''))){e.disabled=true;e.flags??={};e.flags[ID]={...e.flags[ID],managedByProfile:true};}
 }
 // Laaru's legacy custom flag change depended on DAE; native v6 accepts the
 // same boolean as an ordinary override without a third-party effect handler.
 if(identity.id==='YN9xm6MCvse4Y60u')for(const e of source.effects??[])for(const c of e.system?.changes??[])if(c.key==='flags.dnd5e.reliableTalent'&&c.type==='custom'){c.type='override';c.phase='initial';c.value=true;}
 if(source.flags[ID].laaruAdapter===6)return;
 const s=source.system,id=identity.mechanic,activities=s.activities??={};
 const first=Object.values(activities)[0];
 if(id==='battle-master'&&!Object.values(s.advancement??{}).some(a=>a.type==='ItemChoice'&&a.configuration?.pool?.some(p=>canonicalUuid(p.uuid)===laaruManeuvers[0]))){
  s.advancement??={};s.advancement.nf2014maneuver00={_id:'nf2014maneuver00',type:'ItemChoice',name:'Манёвры',configuration:{type:'feat',pool:laaruManeuvers.map(uuid=>({uuid})),choices:{3:{count:3,replacement:false},7:{count:2,replacement:true},10:{count:2,replacement:true},15:{count:2,replacement:true}},allowDrops:false,restriction:{type:'',subtype:''}},value:{}};
 }
 for(const effect of source.effects??[])for(const c of effect.system?.changes??[]){
  if(c.key==='system.attributes.ac.calc'){c.key='system.attributes.ac.calcs';c.type='add';}
 }
 const utility=()=>({_id:'nf2014utility000',type:'utility',activation:{type:'special'},range:{units:'self'},target:{affects:{type:'self'}},consumption:{targets:[],spellSlot:false},effects:[]});
 const cost=(a,target,value='1')=>{a.consumption??={};a.consumption.targets=[{type:'itemUses',target,value,scaling:{}}];a.consumption.spellSlot=false;};
 const pool='Compendium.laaru-dnd5-hw.classfeatures.Item.ngtqrIFUqjs53pQs';
 const maneuver=new Set(['trip-attack','pushing-attack','goading-attack','menacing-attack','disarming-attack','distracting-strike','precision-attack','parry','riposte','feinting-attack','sweeping-attack','maneuvering-attack','bait-and-switch','ambush','commanding-presence','tactical-assessment']);
 if(maneuver.has(id)){
  const hit=['trip-attack','pushing-attack','goading-attack','menacing-attack','disarming-attack','distracting-strike','sweeping-attack','maneuvering-attack'].includes(id);
  const a=hit?{...utility(),_id:'nf2014damage0000',type:'damage',range:{units:'ft',value:'60'},target:{affects:{type:'creature',count:'1'}},damage:{critical:{allow:true},parts:[{custom:{enabled:true,formula:'@scale.battle-master.dice'},types:[]}]}}:first??utility();
  cost(a,pool);activities[a._id]=a;
  if(['feinting-attack','bait-and-switch'].includes(id)){a.range={units:'ft',value:'5'};a.target.affects={type:'creature',count:'1'};}
  for(const save of Object.values(activities).filter(x=>x.type==='save')){
   save.save.dc={calculation:'',formula:'8 + @prof + max(@abilities.str.mod, @abilities.dex.mod)'};save.damage={onSave:'none',parts:[]};save.consumption={targets:[],spellSlot:false};
  }
 }
 if(id==='stunning-strike'&&first){first.save.dc={calculation:'wis'};first.range={units:'ft',value:'5'};first.target.affects={type:'creature',count:'1'};}
 if(id==='open-hand-technique'){
  for(const key of Object.keys(activities))delete activities[key];
  for(const [variant,ability,name] of [['push','str','Толчок'],['topple','dex','Подсечка'],['addle',null,'Запрет реакций']]){
   const a={...utility(),_id:`nf2014oh${variant.padEnd(8,'0')}`,name,type:ability?'save':'utility',range:{units:'ft',value:'5'},target:{affects:{type:'creature',count:'1'}},flags:{[ID]:{variant}}};
   if(ability){a.save={ability:[ability],dc:{calculation:'wis'}};a.damage={onSave:'none',parts:[]};}activities[a._id]=a;
  }
 }
 if(id==='unarmed-strike'){
  s.equipped=true;s.range={...(s.range??{}),reach:5,units:'ft'};
  for(const a of Object.values(activities)){a.range={units:'ft',value:'5'};a.target??={};a.target.affects={type:'creature',count:'1'};}
 }
 if(['sneak-attack','hand-of-harm','arcane-jolt'].includes(id))for(const a of Object.values(activities))if(a.type==='damage'){
  a.damage.critical={allow:true};if(id==='hand-of-harm')for(const part of a.damage.parts)part.types=['necrotic'];
 }
 if(id==='step-of-the-wind'&&first){
  first.name='Шаг ветра · Рывок';first.flags??={};first.flags[ID]={variant:'dash'};
  const other=foundry.utils.deepClone(first);other._id='nf2014wind000000';other.name='Шаг ветра · Отход';other.flags[ID].variant='disengage';activities[other._id]=other;
 }
 if(id==='divine-smite'&&first){
  first.consumption=divineSmiteSlotCost();
  first.damage={critical:{allow:true},parts:[{number:2,denomination:8,types:['radiant'],scaling:{mode:'whole',number:1}}]};
  // The secondary undead/fiend die is resolved once against the struck target.
  for(const key of Object.keys(activities))if(key!==first._id)delete activities[key];
 }
 if(id==='cutting-words'&&first)cost(first,'Compendium.laaru-dnd5-hw.classfeatures.Item.hpLNiGq7y67d2EHA');
 if(['divine-strike','colossus-slayer'].includes(id))for(const a of Object.values(activities))if(a.type==='damage'){
  a.damage.critical={allow:true};a.consumption={targets:[],spellSlot:false};
  if(id==='divine-strike')for(const part of a.damage.parts)part.custom={enabled:true,formula:'(1 + floor(@classes.cleric.levels / 14))d8'};
 }
 if(id==='song-of-victory')for(const e of source.effects??[])if(e.system?.changes?.some(c=>c.key==='system.bonuses.mwak.damage')){e.disabled=true;e.flags??={};e.flags[ID]={...e.flags[ID],managedByProfile:true};}
 if(['bladesong','fighting-spirit'].includes(id)&&first){first.target??={};first.target.affects={type:'self'};first.range={units:'self'};}
 if(id==='vow-of-enmity'&&first){first.target??={};first.target.affects={type:'creature',count:'1'};}
 const legacyCosts={'lunging-attack':'action','quick-toss':'bonus',brace:'reaction','evasive-footwork':'special',rally:'bonus','commanders-strike':'action','grappling-strike':'bonus'};
 if(legacyCosts[id]){
  const a=first??utility();a.type='utility';a.activation={type:legacyCosts[id],value:1};a.effects=[];
  a.range={units:id==='evasive-footwork'?'self':'any'};a.target={affects:{type:id==='evasive-footwork'?'self':'creature',count:'1'}};
  cost(a,pool);for(const key of Object.keys(activities))delete activities[key];activities[a._id]=a;
 }
 source.flags[ID].laaruAdapter=6;
}

const damageTypes=new Set(['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison','psychic','radiant','slashing','thunder']);
const conditionTypes=new Set(['blinded','charmed','deafened','exhaustion','frightened','grappled','incapacitated','invisible','paralyzed','petrified','poisoned','prone','restrained','stunned','unconscious']);
export function normalizeLegacyTraitChange(change){
 const match=change.key?.match(/^system\.traits\.(dr|di|dv|ci)\.value$/);
 if(change.type!=='custom'||!match||!(match[1]==='ci'?conditionTypes:damageTypes).has(change.value))return change;
 // Old DAE custom mode added a single value to a trait Set. Native dnd5e 6
 // already implements this as "add"; no foreign expression is evaluated.
 return {...change,type:'add'};
}

// Data adapters only. External aura scripts/macros are never executed. The
// original payload is retained so unsupported auras remain inspectable.
function adaptEffects(source){
 for(const effect of source.effects??[]){
  if(effect.system?.changes)effect.system.changes=effect.system.changes.map(normalizeLegacyTraitChange);
  if(effect.type!=='auraeffects.aura'||game.modules.get('auraeffects')?.active)continue;
  effect.flags??={};effect.flags[ID]??={};
  effect.flags[ID].foreignAura={type:effect.type,system:foundry.utils.deepClone(effect.system),transfer:effect.transfer,disabled:effect.disabled};
  effect.type='base';effect.system={changes:[]};effect.transfer=false;effect.disabled=true;
 }
}
export function registerCompatibility(){
 // This release advertises nine deleted journals in addition to its live
 // class lists. Exclude only these verified dead references at registration,
 // before the native registry marks them as permanently pending.
 const SpellLists=globalThis.dnd5e?.registry?.spellLists,register=SpellLists?.register;
 if(register)SpellLists.register=function(uuid,...args){
  const laaru=game.modules?.get('laaru-dnd5-hw');
  if(laaru?.active&&laaru.version==='3.72.5'&&laaruObsoleteSpellLists.includes(uuid))return Promise.resolve();
  return register.call(this,uuid,...args);
 };
 {
  registerMonkPassives();registerEffectSight();
  registerLaaruElementalAdvancement();
  registerSorcerySlotView();
  registerSpellStoring();registerWandCasts();
  registerArtificerPrerequisites(laaruIdentity);
  registerWarlockPrerequisites(laaruIdentity);
  const Page=CONFIG.JournalEntryPage.documentClass,pageMigration=Page.migrateData;
  Page.migrateData=function(source){
   // Resolve the compendium's own published redirects before the native spell
   // registry indexes membership. Resolving UUIDs only when opening a spell is
   // too late for class progression's eligibility check.
   if(source.type==='spells'&&Array.isArray(source.system?.spells))source.system.spells=[...new Set(source.system.spells.map(uuid=>{
    if(!uuid.startsWith('Compendium.fifthpendium'))return uuid;
    const seen=new Set();while(CONFIG.compendium.uuidRedirects[uuid]&&!seen.has(uuid)){seen.add(uuid);uuid=CONFIG.compendium.uuidRedirects[uuid];}return uuid;
   }))];
   return pageMigration.call(this,source);
  };
  // Summoned creatures may carry the same legacy aura on the Actor itself.
  // Leaving its unavailable document type intact makes native import fail.
  const ActorClass=CONFIG.Actor.documentClass,actorMigration=ActorClass.migrateData;
  ActorClass.migrateData=function(source){adaptEffects(source);return actorMigration.call(this,source);};
  const ItemClass=CONFIG.Item.documentClass,original=ItemClass.migrateData;
  ItemClass.migrateData=function(source){
   adaptEffects(source);
   // The 5.3 SRD feat defines damage but omits the slot cost.
   if(source.type==='feat' && source.system?.identifier==='divine-smite' && source.system.source?.rules==='2014'
     && (source._stats?.compendiumSource==='Compendium.dnd5e.classfeatures.Item.ySMPQ6zNSlvkrl2f' || source._id==='ySMPQ6zNSlvkrl2f')){
    const strike=source.system.activities?.dnd5eactivity000;
    if(strike?.type==='damage' && !strike.consumption?.targets?.length)strike.consumption=divineSmiteSlotCost();
   }
   // The 2024 lightning launcher is a ranged built-in weapon, not a thrown
   // consumable. The imported flags otherwise delete its quantity on a shot.
   if(source.system?.identifier==='infiltrator'&&source.system.source?.rules==='2024'&&source.system.source.book==='EFotA'&&source.system.type?.value==='simpleR')source.system.properties=(source.system.properties??[]).filter(p=>!['thr','rch'].includes(p));
   // Fifthpendium's 2024 model references stop at 14, but Perfected Armor
   // upgrades the existing models rather than supplying replacements at 15.
   if(source.system?.identifier==='armor-model'&&source.system.source?.rules==='2024')for(const activity of Object.values(source.system.activities??{})){
    if(activity.type!=='enchant')continue;
    for(const effect of activity.effects??[])if(effect.level?.max===14&&['hI30FzcOTB6Hu9Vt','rjVpcQ4NTDRpEIIk','ffjAD5X0DHYEloxO'].includes(effect._id))effect.level.max=null;
   }
   if(source.system?.identifier==='thief')for(const advancement of Object.values(source.system.advancement??{})){
    const entries=advancement.configuration?.items??[],canonical='Compendium.fifthpendium.classes.Item.4BvjFkCL6CGykDSo',missing='Compendium.fifthpendium.classes.Item.2KQrD8HJHjIbwBjC';
    // Supreme Sneak already contains its Stealth Attack activity. This release
    // grants it AND an obsolete nonexistent extra document at the same level.
    if(advancement.level===9&&entries.some(e=>e.uuid===canonical)&&entries.some(e=>e.uuid===missing)){
     source.flags??={};source.flags[ID]??={};source.flags[ID].obsoleteGrant=missing;
     advancement.configuration.items=entries.filter(e=>e.uuid!==missing);
    }
   }
   const migrated=original.call(this,source);adaptLaaru(migrated);adaptRageActions(migrated);adaptSorceryResources(migrated);adaptBardBase(migrated);adaptArtificerMaterials(migrated);adaptSpellStoring(migrated);adaptInfusionPowers(migrated);adaptArmorerData(migrated);adaptHunterData(migrated);adaptBattleSmithData(migrated);adaptBeastMasterData(migrated);adaptAnimalCompanionData(migrated);adaptAlchemistData(migrated);adaptArtilleristData(migrated);adaptWizardRest(migrated);adaptWizardSpells(migrated);adaptWizardCombat(migrated);return migrated;
  };
  const CombatClass=CONFIG.Combat.documentClass,setupTurns=CombatClass.prototype.setupTurns;
  CombatClass.prototype.setupTurns=function(...args){
   setupTurns.apply(this,args);
   // Keep a real combatant for the UI and permissions; the companion acts
   // during its owner's turn, not as a second independent turn.
   this.turns=this.turns.filter(c=>{const owner=c.getFlag(ID,'companionOwner');return !owner||!this.combatants.some(t=>t.actor?.uuid===owner);});
   orderSteelTurns(this);orderAnimalTurns(this);return orderMountedTurns(this);
  };
  // Read-only legacy accessor used by Fifthpendium's spell giver. dnd5e 6
  // persists sourceItem instead; without this bridge every level adds duplicates.
  const Spell=CONFIG.Item.dataModels.spell;
  if(Spell&&!('sourceClass' in Spell.prototype))Object.defineProperty(Spell.prototype,'sourceClass',{configurable:true,get(){const source=this.sourceItem;return source?.startsWith('class:')?source.slice(6):undefined;}});
 }
 Hooks.once('ready',()=>{
  if(game.system.version==='6.0.6'){
   const Enchantment=CONFIG.ActiveEffect.dataModels.enchantment,collect=Enchantment.prototype.collectRiders;
   Enchantment.prototype.collectRiders=function(options={}){
    if(options.nativeFlowRestore)return [];
    // applyEnchantment's public no-chat path records origin on the effect but
    // 6.0.6's rider collector only reads creation options. Preserve native
    // linked item/effect creation using that same explicit origin.
    const source=this.origin?.activity&&fromUuidSync(this.origin.activity,{strict:false});
    if(!options.chatMessageOrigin&&!options.dnd5e?.enchantmentProfile&&source?.type==='enchant'&&this.origin.profile)options={...options,dnd5e:{...options.dnd5e,activityId:source.id,enchantmentProfile:this.origin.profile}};
    return collect.call(this,options);
   };
   const Enchant=dnd5e.documents.activity.EnchantActivity,apply=Enchant.prototype.applyEnchantment;
   Enchant.prototype.applyEnchantment=async function(profileId,item,options={}){
    if(!['armor-model','arcane-armor'].includes(this.item.system.identifier))return apply.call(this,profileId,item,options);
    const old=item.effects.filter(e=>e.system.origin?.activity===this.uuid);
    const same=old.find(e=>e.system.origin.profile===profileId);if(same)return same;
    const result=await apply.call(this,profileId,item,options);
    if(result&&old.length)await item.deleteEmbeddedDocuments('ActiveEffect',old.map(e=>e.id));
    return result;
   };
   const Element=customElements.get('enchantment-application');
   if(Element){
    const render=Element.prototype.buildItemList,connect=Element.prototype.connectedCallback;
    const unavailable=function(){this.replaceChildren(document.createTextNode('Источник зачарования больше недоступен.'));};
    Element.prototype.buildItemList=function(...args){if(!this.chatMessage?.getAssociatedActivity?.()){unavailable.call(this);return;}return render.apply(this,args);};
    Element.prototype.connectedCallback=function(...args){const message=game.messages.get(this.closest('[data-message-id]')?.dataset.messageId);if(message&&!message.getAssociatedActivity()){unavailable.call(this);return;}return connect.apply(this,args);};
   }
  }
  if(!game.modules.get('fifthpendium')?.active||game.modules.get('fifthpendium').version!=='5.5.4.5')return;
  const event='dnd5e.advancementManagerComplete';
  // Adapt only this known legacy handler, not Hooks or document prototypes in
  // general. The original handler still handles every non-bard class.
  for(const entry of [...(Hooks.events[event]??[])]){
   const original=entry.fn,code=original?.toString()??'';
   if(!code.includes('bardUpdateSpellLists')||!code.includes('spellGiver'))continue;
   Hooks.off(event,entry.id);
   Hooks.on(event,async manager=>{
    const item=manager.steps?.[0]?.flow?.item;
    if(item?.type!=='class'||item.system.identifier!=='bard')return original(manager);
    if(item.system.source.rules!=='2024')return;
    const bard=manager.actor.classes?.bard;if(!bard)return;
    const extra=['class:wizard','class:cleric','class:druid'],changes={};
    for(const adv of Object.values(bard.advancement.byId)){
     if(adv.type!=='ItemChoice'||adv.configuration.type!=='spell')continue;
     const before=[...(adv.configuration.restriction.list??[])];
     if(!before.includes('class:bard'))continue;
     const permitted=Number(bard.system.levels)>=10&&String(adv.configuration.restriction.level)!=='0';
     const after=permitted?[...new Set([...before,...extra])]:before.filter(v=>!extra.includes(v));
     if(JSON.stringify(before)!==JSON.stringify(after))changes[`system.advancement.${adv.id}.configuration.restriction.list`]=after;
    }
    if(Object.keys(changes).length)await bard.update(changes);
   });
  }
 });
}

const elementalChoiceId='nf2014elements00';
const elementalAttunement='Compendium.laaru-dnd5-hw.classfeatures.Item.qsvbgXxE16TCT3wx';
const elementalKi='Compendium.laaru-dnd5-hw.classfeatures.Item.10b6z2W1txNkrGP7';

/** Narrow source-data migration; rerunning does not erase player customization. */
export function adaptLaaruElementalData(source){
 const identity=laaruIdentity(source);if(!identity)return false;
 const row=laaruElementalDisciplines[identity.id],subclass=identity.id==='PE1VrzETBeoOyiR9';
 if(!row&&!subclass)return false;
 if(subclass&&Array.isArray(source.system.advancement))source.system.advancement=Object.fromEntries(source.system.advancement.map(a=>[a._id,a]));
 if(source.flags?.[ID]?.elementalAdapter===1&&(!subclass||source.system.advancement?.[elementalChoiceId]))return false;
 source.flags??={};source.flags[ID]??={};
 const s=source.system;
 if(subclass){
  s.advancement??={};
  const choice=s.advancement[elementalChoiceId]??={_id:elementalChoiceId,type:'ItemChoice',name:'Стихийные дисциплины',configuration:{type:'feat',pool:Object.keys(laaruElementalDisciplines).map(id=>({uuid:`Compendium.laaru-dnd5-hw.classfeatures.Item.${id}`})),choices:{3:{count:2,replacement:false},6:{count:1,replacement:true},11:{count:1,replacement:true},17:{count:1,replacement:true}},allowDrops:false,restriction:{type:'class',subtype:'elementalDiscipline'}},value:{},hint:'На 3-м уровне Сродство со стихией добавляется автоматически; выберите ещё одну дисциплину. На 6-м, 11-м и 17-м уровнях можно заменить одну ранее изученную, включая Сродство со стихией.'};
  // Keep the original Actor Item IDs when an existing subclass already owns
  // Attunement. Ownership must move to ItemChoice so native replacement can
  // offer it at 6/11/17 and restore it during native level-down operations.
  for(const advancement of Object.values(s.advancement))if(advancement.type==='ItemGrant'){
   advancement.configuration.items=(advancement.configuration.items??[]).filter(i=>canonicalUuid(i.uuid)!==elementalAttunement);
   for(const [id,uuid] of Object.entries(advancement.value?.added??{}))if(canonicalUuid(uuid)===elementalAttunement){
    choice.value.added??={};choice.value.added[3]??={};choice.value.added[3][id]=elementalAttunement;delete advancement.value.added[id];
   }
  }
 }else{
  s.type={...s.type,value:'class',subtype:'elementalDiscipline'};
  s.prerequisites={...s.prerequisites,level:row.level,repeatable:false};
  s.requirements=`Monk ${row.level} (Four Elements)`;
  if(identity.id==='Ep79mZQaTc9i4LaF'&&s.description?.value)s.description.value=s.description.value.replace('6 очков ци','5 очков ци');
  source.flags[ID].elementalDiscipline={level:row.level,ki:row.ki,...(row.spell?{spell:`Compendium.laaru-dnd5-hw.spells.Item.${row.spell}`,spellLevel:row.spellLevel,noMaterialComponents:true}:{})};
  for(const a of Object.values(s.activities??{})){
   a.consumption??={};const old=a.consumption.targets?.find(t=>t.type==='itemUses');
   // Preserve already resolved actor IDs; imported source UUIDs are repaired
   // by the same resource binding path used for all existing monk features.
   const target=old?.target&&/^[a-zA-Z0-9]{16}$/.test(old.target)?old.target:elementalKi;
   const scaling=!!(row.upcast||row.directScaling);
   const maximum=row.directScaling?'max(1, @classes.monk.levels - 1)':`1 + max(0, floor((@classes.monk.levels - 1) / 4) + 2 - ${row.ki})`;
   a.consumption={...a.consumption,spellSlot:false,targets:row.ki?[{type:'itemUses',target,value:String(row.ki),scaling:scaling?{mode:'amount',formula:'1'}:{}}]:[],scaling:{allowed:scaling,max:scaling?maximum:''}};
   a.activation={...a.activation,type:'action',value:1};
   a.target??={};a.target.affects??={};
   if(row.range==='self')a.range={...a.range,units:'self',value:''};
   else if(row.range!=null)a.range={...a.range,units:'ft',value:String(row.range)};
   if(row.self)a.target.affects={...a.target.affects,type:'self',count:''};
   else if(row.save)a.target.affects={...a.target.affects,type:'creature',count:row.count??''};
   if(row.template){const [type,size,width,height]=row.template;a.target.template={...a.target.template,type,size:String(size),units:'ft',...(width?{width:String(width)}:{}),...(height?{height:String(height)}:{})};}
   if(row.save&&a.type==='save')a.save={...a.save,ability:[row.save],dc:{calculation:'wis',formula:''}};
   if(row.concentration){const [value,units]=row.concentration;a.duration={...a.duration,concentration:true,value:String(value),units};}
   for(const part of a.damage?.parts??[])if(scaling)part.scaling={mode:'whole',number:1,formula:''};
   if(a.type==='save'&&!a.damage?.parts?.length){a.damage??={};a.damage.onSave='none';}
  }
  if(identity.id==='qsvbgXxE16TCT3wx')for(const a of Object.values(s.activities??{}))a.range={...a.range,units:'ft',value:'30'};
 }
 source.flags[ID].elementalAdapter=1;return true;
}

/** Native advancement retains its own creation, replacement and reversal. */
export function registerLaaruElementalAdvancement(){
 const Choice=CONFIG.DND5E.advancementTypes.ItemChoice.documentClass;
 const ours=a=>a.id===elementalChoiceId&&laaruIdentity(a.item)?.id==='PE1VrzETBeoOyiR9';
 const apply=Choice.prototype.apply,reverse=Choice.prototype.reverse;
 Choice.prototype.apply=async function(level,data={},options={}){
  if(ours(this)&&Number(level)===3){
   const existing=Object.values(this.value.added?.[3]??{}).map(canonicalUuid);
   const others=new Set([...existing,...(data.selected??[]).map(canonicalUuid)].filter(uuid=>uuid!==elementalAttunement));
   if(others.size>1)throw new Error('На 3-м уровне выберите одну дисциплину дополнительно к Сродству со стихией.');
   if(!existing.includes(elementalAttunement))data={...data,selected:[...new Set([elementalAttunement,...(data.selected??[])]) ]};
  }
  return apply.call(this,level,data,options);
 };
 Choice.prototype.reverse=function(level,options={}){
  // It is mandatory only on acquisition at 3. Later native replacement calls
  // apply() for the new level and remains free to replace Attunement.
  if(ours(this)&&Number(level)===3&&canonicalUuid(options.uuid)===elementalAttunement)return;
  return reverse.call(this,level,options);
 };
 const Feat=CONFIG.Item.dataModels.feat,validate=Feat.prototype.validatePrerequisites;
 Feat.prototype.validatePrerequisites=function(context={},options={}){
  const identity=laaruIdentity(this.parent),row=identity&&laaruElementalDisciplines[identity.id];
  const actor=context?.actor,level=actor?Number(actor.classes?.monk?.system.levels??0):undefined;
  if(row&&actor&&Number.isFinite(level))context={...context,level:Math.min(Number(context.level??level),level)};
  return validate.call(this,context,options);
 };
}

function repairElementalEnvironmentDescription(source){
 if(laaruIdentity(source)?.id!=='o9Bt4g3iQYssRTYa'||source.flags?.[ID]?.elementalDescription===1)return;
 const description=source.system.description;if(description?.value)description.value=description.value.replace('То есть, если вы не воздействуете','То есть, если вы воздействуете').replace('создать льду форму, которая захватывает в ловушку или наносит урон существу в этой области.','но нельзя придать льду форму, которая захватывает в ловушку или наносит урон существу в этой области.');
 source.flags??={};source.flags[ID]??={};source.flags[ID].elementalDescription=1;
}

import {adaptWarlockData,adaptWarlockGrantedSpell,registerWarlockPrerequisites} from './warlock-data.mjs';
// Preserve an effect's choice of roll-data owner on dnd5e 5.
export function applicationChanges(changes,source,target){
 const result=foundry.utils.deepClone(changes??[]);
 for(const change of result){
  const owner=change.replacement==='origin'?source:change.replacement==='target'?target:null;
  if(owner&&typeof change.value==='string')change.value=Roll.replaceFormulaData(change.value,owner.getRollData());
 }
 return result;
}
