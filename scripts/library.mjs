import {alterSelfAttackPatch} from './alter-self.mjs';
import {armorerKind} from './armorer.mjs';
import {counterspellProfile,dispelMagicProfile} from './counterspell.mjs';
import {nativeSummonManaged,nativeSummonRule} from './summon-rules.mjs';
import {infusionEvents,infusionActivityAdjustment} from './infusion-powers.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {ID} from './rules.mjs';
import {staffShieldCast} from './wands.mjs';
import {knownMechanics} from './known-mechanics.mjs';
import {mechanicIdentifier,laaruIdentity} from './compatibility.mjs';
import {laaruElementalDisciplines} from './laaru-data.mjs';
/** Declarative mechanics supplement native data. No translated names or compendium IDs. */
export const library={
 'giant-killer':{trigger:'afterAttack',cost:'reaction',counterattack:{weapon:true},attackerRange:5,seeAttacker:true},
 'horde-breaker':{trigger:'hunterAfterAttack',cost:'special',once:'turn'},
 'escape-the-horde':{passive:'hunterEscape'},
 'multiattack-defense':{passive:'hunterDefense'},
 'steel-will':{passive:'hunterSteelWill'},
 'volley':{native:true},'whirlwind-attack':{native:true},
 'stand-against-the-tide':{trigger:'incomingMiss',cost:'reaction',hunterRedirect:true},
 sleep:{sleep:true},
 'misty-step':{selfTeleport:30},
 web:{area:{kind:'web',seconds:3600}},
 entangle:{area:{kind:'entangle',seconds:60}},
 'spell-storing-item':{native:true},
 'font-of-magic':{native:true},
 'flexible-casting':{native:true},
 'sorcerous-restoration':{native:true},
 'sorcery-incarnate':{native:true},
 'tool-expertise':{native:true},
 'the-right-tool-for-the-job':{artificerTool:true,activity:'utility',cost:'hour'},
 polymorph:{transform:'polymorph',activity:'save',seeTarget:true},
 'fog-cloud':{area:{kind:'fog',seconds:3600}},
 grease:{area:{kind:'grease',seconds:60}},
 confusion:{effect:{confusion:true,noReactions:true,periodic:{when:'end',save:'wis',endOnSave:true},seconds:60,replaceNative:true}},
 'wall-of-stone':{area:{kind:'stoneWall',seconds:600}},
 thunderwave:{failedSave:{push:10}},
 'ray-of-frost':{effect:{movementBonus:-10,expiry:'sourceStart',seconds:12,replaceNative:true}},
 shatter:{shatter:true},
 'spike-growth':{area:{kind:'spikes',seconds:600,damageType:'piercing'}},
 'spirit-guardians':{area:{kind:'guardians',seconds:600,damageType:'radiant'}},
 'wall-of-fire':{area:{kind:'fireWall',seconds:60,damageType:'fire'}},
 'gust-of-wind':{area:{kind:'gust',seconds:60}},
 'feinting-attack':{trigger:'use',activity:'utility',cost:'bonus',maneuver:true,maneuverUse:'feint'},
 'sweeping-attack':{trigger:'hit',activity:'damage',cost:'special',maneuver:true,rider:{weapon:true,melee:true},secondaryHit:'sweep'},
 'maneuvering-attack':{trigger:'hit',activity:'damage',cost:'special',maneuver:true,allyMovement:true},
 'commanders-strike':{only2024:true,trigger:'use',activity:'utility',cost:'action',maneuver:true,maneuverUse:'command',replaceAttack:true},
 splochenie:{only2024:true,trigger:'use',activity:'heal',cost:'bonus',maneuver:true,maneuverUse:'rally'},
 rally:{only2024:true,trigger:'use',activity:'heal',cost:'bonus',maneuver:true,maneuverUse:'rally'},
 'evasive-footwork':{only2024:true,trigger:'use',activity:'utility',cost:'bonus',maneuver:true,maneuverUse:'evasive'},
 'lunging-attack':{only2024:true,trigger:'use',activity:'utility',cost:'bonus',maneuver:true,maneuverUse:'lunge'},
 'bait-and-switch':{trigger:'use',activity:'utility',cost:'special',maneuver:true,maneuverUse:'swap'},
 'commanding-presence':{trigger:'check',activity:'utility',cost:'special',maneuver:true,checkSkills:{itm:'cha',prf:'cha',per:'cha'}},
 ambush:{trigger:'check',activity:'utility',cost:'special',maneuver:true,checkSkills:{ste:'dex'},initiative:true},
 'tactical-assessment':{trigger:'check',activity:'utility',cost:'special',maneuver:true,checkSkills:{his:'int',inv:'int',ins:'wis'}},
 'trip-attack':{trigger:'hit',cost:'special',maneuver:true,rider:{weapon:true},failedSave:{status:'prone',maxSize:'lg'}},
 'pushing-attack':{trigger:'hit',cost:'special',maneuver:true,rider:{weapon:true},failedSave:{push:15,maxSize:'lg'}},
 'disarming-attack':{trigger:'hit',cost:'special',maneuver:true,failedSave:{disarm:true}},
 'goading-attack':{trigger:'hit',cost:'special',maneuver:true,saveEffect:{goaded:true,expiry:'sourceNextEnd',seconds:12}},
 'ataka-s-ugrozoj':{trigger:'hit',cost:'special',maneuver:true,saveEffect:{status:'frightened',expiry:'sourceNextEnd',seconds:12}},
 'menacing-attack':{trigger:'hit',cost:'special',maneuver:true,saveEffect:{status:'frightened',expiry:'sourceNextEnd',seconds:12}},
 'distracting-strike':{trigger:'hit',cost:'special',maneuver:true,hitEffect:{distracted:true,expiry:'sourceStart',seconds:6}},
 'precision-attack':{trigger:'miss',activity:'utility',cost:'special',maneuver:true,attackBonus:'@scale.battle-master.superiority-dice'},
 parry:{trigger:'incomingDamage',activity:'utility',cost:'reaction',maneuver:true,requiresAttack:true,rider:{melee:true},reduction:'@scale.battle-master.superiority-dice + max(@abilities.str.mod, @abilities.dex.mod)'},
 riposte:{trigger:'incomingMiss',activity:'utility',cost:'reaction',maneuver:true,rider:{melee:true},counterattack:{melee:true,formula:'@scale.battle-master.superiority-dice'}},
 'guided-strike':{trigger:'miss',activity:'utility',cost:'special',attackBonus:'10',assistAttack:30},
 'warding-flare':{trigger:'beforeAttack',activity:'utility',cost:'reaction',requiresAttack:true,attackerRange:30,seeAttacker:true,attackDisadvantage:true,protectOthers:true},
 'illusory-self':{trigger:'incomingHit',activity:'utility',cost:'reaction',requiresAttack:true,forceMiss:true},
 retaliation:{trigger:'afterDamage',activity:'utility',cost:'reaction',resourceFreeReaction:true,attackerRange:5,counterattack:{melee:true}},
 'peerless-skill':{trigger:'miss',activity:'utility',cost:'special',attackBonus:'@scale.bard.inspiration',refundOnMiss:true},
 'cutting-words':{hostileToInitiator:true,events:{incomingHit:{activity:'utility',cost:'reaction',attackerRange:60,seeAttacker:true,protectOthers:true,attackPenalty:'@scale.bard.inspiration'},incomingDamage:{activity:'utility',cost:'reaction',attackerRange:60,seeAttacker:true,protectOthers:true,reduction:'@scale.bard.inspiration'}}},
 'psionic-power':{events:{hit:{activity:'damage',cost:'special',once:'turn',rider:{weapon:true,maxRange:30}},incomingDamage:{activity:'utility',activation:'reaction',cost:'reaction',protectOthers:true,defenderRange:30,seeDefender:true,reduction:'@scale.psi-warrior.psi-dice + max(1, @abilities.int.mod)'}}},
 'divine-fury':{trigger:'hit',cost:'special',once:'turn',ownTurn:true,requiresRecipe:'rage',rider:{weapon:true}},
 'song-of-defence':{trigger:'incomingDamage',activity:'utility',cost:'reaction',requiresEffect:'bladesong',slotReduction:5},
 'restore-balance':{trigger:'beforeAttack',activity:'utility',cost:'reaction',protectOthers:true,attackerRange:60,seeAttacker:true,cancelAdvantage:true},
 'superior-hunters-defense':{trigger:'incomingDamage',activity:'utility',cost:'reaction',effect:{absorb:true,expiry:'currentEnd',seconds:6},allDamageTypes:true},
 'chilling-retribution':{trigger:'incomingHit',activity:'save',cost:'reaction',requiresAttack:true,retaliateSave:true,saveEffect:{status:'stunned',expiry:'sourceNextEnd',seconds:12}},
 'beguiling-defenses':{trigger:'incomingDamage',activity:'utility',cost:'reaction',requiresAttack:true,seeAttacker:true,halve:true,reflectSave:'wis'},
 'eldritch-strike':{onHitEffect:{spellSaveDisadvantage:true,expiry:'sourceNextEnd',seconds:12},rider:{weapon:true}},
 assassinate:{assassination:true},
 'moonlight-step':{effect:{nextAttackAdvantage:true,expiry:'sourceEnd',seconds:6}},
 'dread-ambusher':{trigger:'hit',cost:'special',once:'turn',rider:{weapon:true}},
 'undying-sentinel':{trigger:'zeroHP',activity:'heal',cost:'special',preventZero:true},
 'hand-of-harm':{trigger:'hit',cost:'special',once:'turn',rider:{identifier:'unarmed-strike'}},
 'arcane-jolt':{trigger:'hit',cost:'special',once:'turn',rider:{weapon:true,magical:true}},
 'hellish-rebuke':{trigger:'afterDamage',cost:'reaction',attackerRange:60,seeAttacker:true,activity:'save',retaliateSave:true},
 shield:{trigger:'incomingHit',cost:'reaction',effect:{acBonus:5,expiry:'sourceStart',seconds:6},blocks:['magic-missile']},
 'mage-armor':{effect:{acFormula:'13 + @abilities.dex.mod',unarmored:true,seconds:28800}},
 bless:{effect:{bonuses:{attack:'1d4',save:'1d4'},seconds:60}},
 bane:{effect:{bonuses:{attack:'-1d4',save:'-1d4'},seconds:60}},
 aid:{effect:{hpBonus:'5 * (@item.level - 1)',seconds:28800}},
 'faerie-fire':{effect:{outlined:true,seconds:60}},
 blur:{effect:{blur:true,seconds:60}},
 foresight:{effect:{rollRules:{'advantage.all':1,'grants.disadvantage.attack.all':1},seconds:28800}},
 'spell-resistance':{spellDamageResistance:true},
 'zealous-presence':{effect:{expiry:'sourceStart',seconds:6}},
 'trance-of-order':{effect:{minimumD20:10,rollRules:{'grants.noAdvantage.attack.all':1},seconds:60}},
 'battle-ready':{weaponAbility:{ability:'int',requiresMagic:true}},
 'cloak-of-the-displacement':{displacement:true},
 'bracers-of-defence':{requiresUnarmored:true},
 'hold-person':{targetType:'humanoid',effect:{status:'paralyzed',periodic:{when:'end',save:'wis',endOnSave:true},seconds:60,replaceNative:true}},
 fly:{effect:{flight:60,seconds:600,replaceNative:true}},
 'gaseous-form':{effect:{gaseous:true,nonmagicalResistance:'all',movement:{walk:0,climb:0,swim:0,burrow:0,fly:10},hover:true,rollRules:{'advantage.save.str':true,'advantage.save.dex':true,'advantage.save.con':true},endOnZeroHP:true,seconds:3600,replaceNative:true}},
 stoneskin:{effect:{nonmagicalResistance:['bludgeoning','piercing','slashing'],seconds:3600,replaceNative:true}},
 'hold-monster':{excludedTypes:['undead'],effect:{status:'paralyzed',periodic:{when:'end',save:'wis',endOnSave:true},seconds:60,replaceNative:true}},
 slow:{effect:{slow:'2024',replaceNative:true,acBonus:-2,saveBonuses:{dex:-2},speedMultiplier:.5,noReactions:true,periodic:{when:'end',save:'wis',endOnSave:true},seconds:60}},
 'shield-of-faith':{effect:{acBonus:2,seconds:600}},
 'divine-favor':{effect:{rider:{formula:'1d4',type:'radiant',weapon:true},seconds:60}},
 'enlarge-reduce':{choices:['enlarge','reduce']},
 'hunters-mark':{mark:{formula:'1d6',type:'weapon',weapon:true},effect:{seconds:3600}},
 hex:{mark:{formula:'1d6',type:'necrotic'},effect:{seconds:3600}},
 'armor-of-agathys':{effect:{retaliation:{formula:'5 * @item.level',type:'cold',requiresTemp:true,melee:true},seconds:3600}},
 'fire-shield':{effect:{retaliation:{formula:'2d8',type:'fire',melee:true},seconds:600}},
 'magic-missile':{projectiles:{base:3,perLevel:1,shared:true},blocks:['shield']},
 'scorching-ray':{projectiles:{base:3,perLevel:1}},
 'ice-knife':{sequence:['attack','save'],burst:{radius:5}},
 'spiritual-weapon':{controlled:true},
 'divine-smite':{trigger:'hit',cost:{'2014':'special','2024':'bonus'},rider:{melee:true,weapon:true,critical:true}},
 'searing-smite':{smite:true,rider:{melee:true,critical:true},periodic:{when:'start',type:'fire',formula:'1d6',save:'con',endOnSave:true}},
 'thunderous-smite':{smite:true,rider:{melee:true,critical:true},failedSave:{status:'prone',push:10}},
 'wrathful-smite':{smite:true,rider:{melee:true,critical:true},failedSave:{status:'frightened'}},
 'branding-smite':{smite:true,rider:{weapon:true,critical:true},hitEffect:{revealInvisible:true,seconds:60,replaceNative:true}},
 'shining-smite':{only2024:true,smite:true,rider:{weapon:true,critical:true},hitEffect:{outlined:true,seconds:60,replaceNative:true}},
 'blinding-smite':{smite:true,rider:{melee:true,critical:true}},
 'staggering-smite':{smite:true,rider:{melee:true,critical:true}},
 'banishing-smite':{smite:true,rider:{weapon:true,critical:true},banishment:true,noInitialSave:true},
 banishment:{banishment:true,seeTarget:true},
 'cunning-strike':{only2024:true,cunningStrike:true,passive:'cunningStrike'},
 'improved-cunning-strike':{only2024:true,passive:'improvedCunningStrike'},
 'devious-strikes':{only2024:true,cunningStrike:true,passive:'deviousStrikes'},
 'versatile-trickster':{only2024:true,passive:'versatileTrickster'},
 'sneak-attack':{trigger:'hit',cost:'special',once:'turn',rider:{weapon:true,finesseOrRanged:true,sneak:true,critical:true}},
 'stunning-strike':{trigger:'hit',cost:'special',once:'turn',rider:{melee:true},activity:'save'},
 'absorb-elements':{trigger:'incomingDamage',cost:'reaction',damageTypes:['acid','cold','fire','lightning','thunder'],effect:{absorb:true,expiry:'sourceStart',seconds:6}},
 'uncanny-dodge':{trigger:'incomingDamage',cost:'reaction',halve:true,requiresAttack:true},
 evasion:{saveRule:'evasion'},
 'aura-of-warding':{only2024:true,aura:{radius:10,highLevel:18,highRadius:30,resistances:['necrotic','psychic','radiant']}},
 'aura-rveniya':{only2024:true,aura:{radius:10,highLevel:18,highRadius:30,speedOnEntry:10}},
 'aura-of-elemental-shielding':{only2024:true,aura:{radius:10,highLevel:18,highRadius:30,selectedResistance:true}},
 'vitality-of-the-tree':{only2024:true,onUse:{source:'rage',tempHP:'@classes.barbarian.levels'}},
 'hunters-rime':{only2024:true,onUse:{source:'hunters-mark',tempHP:'1d10 + @classes.ranger.levels'}},
 'mindless-rage':{passive:'mindlessRage'},
 'full-of-stars':{passive:'starResistance'},
 stormborn:{passive:'seaFlight'},
 'stride-of-the-elements':{passive:'elementFlight'},
 'heroic-warrior':{only2024:true,turnStart:{inspiration:true}},
 survivor:{only2024:true,turnStart:{bloodiedHealing:'5 + @abilities.con.mod'}},
 'thiefs-reflexes':{passive:'extraFirstRoundTurn'},
 'arcane-ward':{only2024:true,passive:'arcaneWard'},
 'blessed-healer':{only2024:true,passive:'selfHealing'},
 'supreme-healing':{passive:'maximizeHealing'},
 'dark-ones-blessing':{only2024:true,nearbyDefeat:10},
 'magical-ambush':{only2024:true,passive:'invisibleSpellSaves'},
 'empowered-evocation':{passive:'evocationBonus'},
 'guided-precision':{only2024:true,concentrationDamageImmune:'faerie-fire'},
 'starry-form':{variants:true},
 'wrath-of-the-sea':{variants:true},
 'vow-of-enmity':{effect:{vow:true,seconds:60,replaceNative:true}},
 'cloak-of-shadows':{only2024:true,effect:{shadowCloak:true,status:'invisible',endOnSourceIncapacitated:true,seconds:60}},
 'crown-of-spellfire':{only2024:true,variants:true},
 'psychic-veil':{effect:{status:'invisible',endOnDealDamage:true,endOnForceSave:true,seconds:3600,replaceNative:true}},
 'tides-of-chaos':{effect:{nextD20Advantage:true,replaceNative:true}},
 portent:{passive:'portentRest'},
 'rage-of-the-wilds':{only2024:true,variants:true},
 'moons-inspiration':{only2024:true,trigger:'heal',cost:'special',activity:'heal',once:'turn',effect:{speedBonus:10,expiry:'targetNextEnd',seconds:12,replaceNative:true}},
 'mantle-of-inspiration':{only2024:true,healingMultiplier:2},
 'natures-ward':{only2024:true,variants:true},
 'primal-companion':{controlled:true},
 'fortified-position':{passive:'cannonCover'},
 'armor-model':{native:true},
 'aura-of-protection':{aura:{radius:10,highLevel:18,highRadius:30,saveAbility:'cha'}},
 'aura-of-courage':{aura:{radius:10,highLevel:18,highRadius:30,immune:'frightened'}},
 'aura-of-devotion':{aura:{radius:10,highLevel:18,highRadius:30,immune:'charmed'}},
 rage:{effect:{rage:true,seconds:60}},
 'persistent-rage':{native:true},
 'reckless-attack':{effect:{reckless:true,expiry:'sourceStart',seconds:6}},
 frenzy:{passive:'frenzy'},
 'innate-sorcery':{effect:{innateSorcery:true,seconds:60,replaceNative:true}},
 'seeking-spell':{metamagic:true,cost:'special'},
 'distant-spell':{metamagic:true,cost:'special'},
 'empowered-spell':{metamagic:true,cost:'special'},
 'twinned-spell':{metamagic:true,cost:'special'},
 'subtle-spell':{metamagic:true,cost:'special'},
 'transmuted-spell':{metamagic:true,cost:'special'},
 'quickened-spell':{metamagic:true,cost:'special'},
 'heightened-spell':{metamagic:true,cost:'special'},
 'extended-spell':{metamagic:true,cost:'special'},
 'careful-spell':{metamagic:true,cost:'special'},

 haste:{effect:{haste:true,seconds:60}},
 'disciple-of-life':{passive:'lifeHealing'},
 'preserve-life':{healingPool:true,healingCap:0.5},
 'monks-focus':{variants:true},
 'open-hand-technique':{variants:true},
 'lay-on-hands':{variants:true},
 'channel-divinity':{variants:true},
 'martial-arts':{passive:'martialArts'},
 'action-surge':{grant:{action:1},once:'turn'},
 'cunning-action':{commonActions:{cost:'bonus',actions:['dash','disengage','hide']}},
 'step-of-the-wind':{grant:{dash:1,disengage:true}},
 'patient-defense':{grant:{dodge:true}},
 'font-of-inspiration':{native:true},
 'superior-inspiration':{native:true},
 'bardic-inspiration':{effect:{optionalDie:{formula:'@scale.bard.inspiration',kinds:['attack','save','check']},seconds:600}},
 guidance:{effect:{optionalDie:{formula:'1d4',kinds:['check']},seconds:60}},
 resistance:{effect:{optionalDie:{formula:'1d4',kinds:['save']},seconds:60}},
 'flurry-of-blows':{grant:{unarmed:2}},
 'extra-attack':{passive:'extraAttack'},
 'improved-divine-smite':{passiveRider:{formula:'1d8',type:'radiant',weapon:true,melee:true}},
 'radiant-strikes':{passiveRider:{formula:'1d8',type:'radiant',weapon:true,melee:true}},
 'agonizing-blast':{passiveRider:{formula:'@abilities.cha.mod',type:'force',identifier:'eldritch-blast'}},
 'eldritch-blast':{projectiles:{cantrip:[1,2,3,4]}},
 'flame-tongue':{itemToggle:true,effect:{rider:{formula:'2d6',type:'fire',ownWeapon:true}}},
 'frost-brand':{passiveRider:{formula:'1d6',type:'cold',ownWeapon:true}},
 'vicious-weapon':{passiveRider:{formula:'7',type:'weapon',ownWeapon:true,natural:20}},
 'staff-of-healing':{native:true},'wand-of-magic-missiles':{projectiles:{base:3,perLevel:1,shared:true},blocks:['shield']}
};
const aliases={'eldrich-blast':'eldritch-blast'};
const legacyProfiles={
 'jump':{effect:{jumpMultiplier:3,jumpKind:'jump2014',seconds:60}},
 'deflect-missiles':{trigger:'incomingDamage',activity:'utility',cost:'reaction',requiresAttack:true,monkDeflect:true,reduction:'1d10 + @abilities.dex.mod + @classes.monk.levels'},
 'improved-unarmored-movement':{native:true,monkUtility:true},
 'unarmored-movement':{native:true},'ki-empowered-strikes':{native:true},'purity-of-body':{native:true},'diamond-soul':{native:true},'perfect-self':{native:true},
 'stillness-of-mind':{monkUtility:true},'empty-body':{monkUtility:true},
 'pact-of-the-blade':{native:true},
 'improved-pact-weapon':{native:true},
 'thirsting-blade':{native:true},
 lifedrinker:{native:true},
 'eldritch-smite':{trigger:'hit',activity:'damage',cost:'special',once:'turn',pactSmite:true,rider:{weapon:true}},
 'tomb-of-levistus':{trigger:'incomingDamage',activity:'utility',cost:'reaction',tomb:true},
 'eldritch-mind':{native:true},
 'eldritch-spear':{native:true},
 'repelling-blast':{trigger:'hit',activity:'utility',cost:'special',rider:{identifier:'eldritch-blast'},hitMove:{kind:'push',feet:10,chooseDistance:true}},
 'grasp-of-hadar':{trigger:'hit',activity:'utility',cost:'special',once:'turn',ownTurn:true,rider:{identifier:'eldritch-blast'},hitMove:{kind:'pull',feet:10}},
 'lance-of-lethargy':{trigger:'hit',activity:'utility',cost:'special',once:'turn',ownTurn:true,rider:{identifier:'eldritch-blast'},hitEffect:{movementBonus:-10,expiry:'sourceNextEnd',seconds:12,replaceNative:true}},
 'soul-of-artifice':{trigger:'zeroHP',activity:'utility',cost:'reaction',preventZero:'floor',sacrificeInfusion:true},
 'reliable-talent':{native:true},
 'slippery-mind':{native:true},
 'expertise':{native:true},
 'mage-hand':{mageHand:true},
 'fast-hands':{fastHands:true,cost:'bonus'},
 'mage-hand-legerdemain':{mageHandControl:true,legerdemain:true,cost:'bonus'},
 'versatile-trickster':{versatile2014:true,cost:'bonus'},

 'spell-thief':{trigger:'incomingSpell',cost:'reaction',spellThief:true},
 'stroke-of-luck':{trigger:'miss',cost:'special',autoHit:true,postRoll:{kinds:['check'],self:'only',setD20:20,failedOnly:true}},
 'second-story-work':{secondStory:true},
 'supreme-sneak':{supremeSneak:true},
 'elusive':{elusive:true},
 'blindsense':{blindsense:true},
 'use-magic-device':{native:true},
 'magical-ambush':{legacyAmbush:true},

 'elemental-attunement-2014':{area:{kind:'environment'}},
 'shape-the-flowing-river':{area:{kind:'environment'}},
 'wild-magic-surge':{wildMagic:'2014',trigger:'use',activity:'utility',cost:'special'},
 'controlled-chaos':{passive:'controlledChaos'},
 'wave-of-rolling-earth':library['wall-of-stone'],
 'bend-luck':{cost:'reaction',postRoll:{kinds:['attack','save','check'],self:'exclude',seeRoller:true,formula:'1d4',chooseSign:true}},
 'flash-of-genius':{cost:'reaction',postRoll:{kinds:['save','check'],seeRoller:true,range:30,formula:'@abilities.int.mod'}},
 'peerless-skill':{cost:'special',postRoll:{kinds:['check'],self:'only',formula:'@scale.bard.inspiration'}},
 'fangs-of-the-fire-snake':{trigger:'hit',activity:'damage',cost:'special',requiresRecipe:'unarmedFire',rider:{identifier:'unarmed-strike',critical:true}},
 'fist-of-four-thunders':{failedSave:{push:10}},
 'fist-of-unbroken-air':{failedSave:{control:'air'}},
 'water-whip':{failedSave:{control:'water'}},
 'clench-of-the-north-wind':library['hold-person'],
 'ride-the-wind':library.fly,
 'mist-stance':library['gaseous-form'],
 'eternal-mountain-defense':library.stoneskin,
 'river-of-hungry-flame':library['wall-of-fire'],
 'rush-of-the-gale-spirits':library['gust-of-wind'],
 'gong-of-the-summit':{shatter:true},
 'flames-of-the-phoenix':{native:true},
 'sweeping-cinder-strike':{native:true},
 'breath-of-winter':{native:true},
 'spell-bombardment':{passive:'spellBombardment'},
 'aura-of-warding':{aura:{radius:10,highLevel:18,highRadius:30,spellDamageResistance:true}},
 'vow-of-enmity':{seeTarget:true,effect:{vow:true,endOnTargetUnconscious:true,seconds:60,replaceNative:true}},
 'guided-strike':{trigger:'miss',activity:'utility',cost:'special',attackBonus:'10'},
 'war-gods-blessing':{trigger:'miss',activity:'utility',cost:'reaction',attackBonus:'10',assistAttack:30,assistOnly:true},
 'fighting-spirit':{effect:{rollRules:{'advantage.attack.all':true},expiry:'sourceEnd',seconds:6}},
 'colossus-slayer':{trigger:'hit',activity:'damage',cost:'special',once:'turn',woundedTarget:true,rider:{weapon:true}},
 'divine-strike':{trigger:'hit',activity:'damage',cost:'special',once:'turn',ownTurn:true,rider:{weapon:true},riderVariants:true},
 'blessed-healer':{passive:'selfHealing'},
 'dark-ones-blessing':{nearbyDefeat:true,ownDefeatOnly:true},
 survivor:{turnStart:{bloodiedHealing:'5 + @abilities.con.mod'}},
 'improved-critical':{native:true},'superior-critical':{native:true},
 bladesong:{effect:{bladesong:true,acBonus:'max(1, @abilities.int.mod)',speedBonus:10,concentrationBonus:'max(1, @abilities.int.mod)',rollRules:{'advantage.skill.acr':true},endOnSourceIncapacitated:true,seconds:60,replaceNative:true}},
 'song-of-victory':{passiveRider:{formula:'max(1, @abilities.int.mod)',type:'weapon',weapon:true,melee:true,requiresEffect:'bladesong'}},
 'lunging-attack':{trigger:'use',activity:'utility',cost:'action',replaceAttack:true,maneuver:true,maneuverUse:'weapon',weaponMode:'melee',reachBonus:5},
 'quick-toss':{trigger:'use',activity:'utility',cost:'bonus',maneuver:true,maneuverUse:'weapon',weaponMode:'thrown'},
 brace:{trigger:'use',activity:'utility',cost:'reaction',maneuver:true,maneuverUse:'weapon',weaponMode:'melee',movementReaction:'enterReach'},
 'evasive-footwork':{trigger:'use',activity:'utility',cost:'special',maneuver:true,maneuverUse:'evasiveMove'},
 rally:{trigger:'use',activity:'utility',cost:'bonus',maneuver:true,maneuverUse:'rally',rallyBonus:'@abilities.cha.mod'},
 'commanders-strike':{trigger:'use',activity:'utility',cost:'action',extraCost:'bonus',replaceAttack:true,maneuver:true,maneuverUse:'command'},
 'grappling-strike':{trigger:'hit',activity:'utility',cost:'bonus',maneuver:true,ownTurn:true,rider:{weapon:true,melee:true},grapple:true}
};
export const identifier=item=>{const id=mechanicIdentifier(item);return aliases[id]??id;};
export const equipped=item=>!!item.system.equipped&&(!item.system.attunement||item.system.attuned);
export function recordedActivity(uuid,data,actor){
 const live=fromUuidSync(uuid,{strict:false}),item=live?.item?live.item.clone(data,{keepId:true}):new CONFIG.Item.documentClass(data,{parent:actor});
 // Owned temporary Items do not run the Actor's final preparation. Rebuild
 // native ability/proficiency/save fields after the serialized source is read.
 if(!live?.item)item.prepareFinalAttributes();
 const activity=item.system.activities.get(uuid.split('.').at(-1));if(!activity)throw new Error('Не удалось восстановить активность использованного предмета.');return activity;
}
export const edition=item=>String(item.system.source?.rules)==='2014'?'2014':'2024';
/** Native preparation state; cantrips and innate/at-will spells remain available. */
export const readySpell=item=>!item.getFlag(ID,'pactWeapon')?.pocket&&!item.getFlag(ID,'storedSpell')?.retired&&!item.getFlag(ID,'formStored')&&(item.type!=='spell'||item.actor?.type==='npc'||item.system.level===0||!item.system.canPrepare||Number(item.system.prepared)>0);
export function profile(item){
 if(item.getFlag(ID,'formStored'))return {};
 const explicit=item.getFlag(ID,'mechanics');
 if(!explicit&&item.type==='weapon'&&['bless','divine-favor'].includes(identifier(item)))return {};
 const base=explicit??counterspellProfile(item)??dispelMagicProfile(item)??(edition(item)==='2014'?legacyProfiles[identifier(item)]:null)??library[identifier(item)]??{};
 let p=foundry.utils.deepClone(base);if(nativeSummonRule(item)?.objectCommand)p.native=true;
 // The cached copy handles proactive casts. Only the weapon offers the
 // staff reaction, so creating this cache cannot add a duplicate choice.
 if(item.getFlag(ID,'wandSpell')?.defenseStaff&&identifier(item)==='shield'){
  delete p.trigger;p.cost='action';
 }
 if(identifier(item)==='slow')p.effect.slow=edition(item);
 if(p.only2024&&edition(item)==='2014')return {};
 if(['hold-person','hold-monster','clench-of-the-north-wind'].includes(identifier(item)))p.seeTarget=true;
 if(identifier(item)==='hold-monster'&&edition(item)==='2024')delete p.excludedTypes;
 if(['gaseous-form','stoneskin'].includes(identifier(item))&&edition(item)==='2024'){delete p.effect.nonmagicalResistance;p.effect.resistances=['bludgeoning','piercing','slashing'];if(identifier(item)==='gaseous-form')p.effect.immunities=['prone'];}
 if(p.smite){p.trigger=edition(item)==='2024'||game.settings.get(ID,'legacySmitesOnHit')?'hit':'prime';p.cost='bonus';p.rider.weapon=true;if(edition(item)==='2024')p.rider.melee=true;}
 if(typeof p.cost==='object')p.cost=p.cost[edition(item)];
 if(identifier(item)==='searing-smite')p.periodic={...p.periodic,formula:edition(item)==='2014'?'1d6':`${Math.max(1,item.system.level+(Number(item.getFlag('dnd5e','scaling'))||0))}d6`,damageBeforeSave:edition(item)==='2024',endSpell:true};
 if(identifier(item)==='blinding-smite'){
  const effect={status:'blinded',periodic:{when:'end',save:'con',endOnSave:true},seconds:60,replaceNative:true};
  if(edition(item)==='2014')p.saveEffect=effect;else {p.hitEffect=effect;p.noInitialSave=true;}
 }
 if(identifier(item)==='wrathful-smite'){
  delete p.failedSave;
  p.saveEffect={status:'frightened',seconds:60,replaceNative:true,...(edition(item)==='2024'?{periodic:{when:'end',save:'wis',endOnSave:true}}:{breakAction:{ability:'wis',kind:'ability',endSpell:true}})};
 }
 if(identifier(item)==='staggering-smite')p.saveEffect=edition(item)==='2014'?{noReactions:true,rollRules:{'disadvantage.attack.all':true,'disadvantage.ability.check.all':true},expiry:'targetNextEnd',seconds:12,replaceNative:true}:{status:'stunned',expiry:'sourceNextEnd',seconds:12,replaceNative:true};
 if(identifier(item)==='flurry-of-blows'&&edition(item)==='2024'&&(item.actor?.classes?.monk?.system.levels??0)>=10)p.grant.unarmed=3;
 if(p.effect?.rage){p.effect.seconds=edition(item)==='2024'?600:60;p.effect.rageEdition=edition(item);p.effect.rollRules={'advantage.ability.check.str':true,'advantage.ability.save.str':true};}
 if(identifier(item)==='bardic-inspiration'){p.effect.seconds=edition(item)==='2024'?3600:600;if(item.actor?.items.some(i=>identifier(i)==='combat-inspiration'))p.effect.optionalDie.kinds.push('damage','ac');}
 if(identifier(item)==='parry'&&edition(item)==='2014')p.reduction='@scale.battle-master.superiority-dice + @abilities.dex.mod';
 if(identifier(item)==='stunning-strike'&&edition(item)==='2014')delete p.once;
 if(identifier(item)==='stunning-strike'&&edition(item)==='2014')p.saveEffect={status:'stunned',expiry:'sourceNextEnd',seconds:12,replaceNative:true};
 if(identifier(item)==='step-of-the-wind'&&edition(item)==='2014'){delete p.grant;p.variants=true;p.jumpRules=true;}
 if(identifier(item)==='flurry-of-blows'&&edition(item)==='2014')p.requiresAttackAction=true;
 if(identifier(item)==='open-hand-technique'&&edition(item)==='2014')Object.assign(p,{trigger:'hit',cost:'special',hitVariants:true,requiresFlurry:true,rider:{identifier:'unarmed-strike'}});
 if(identifier(item)==='cutting-words'&&edition(item)==='2014'){for(const event of Object.values(p.events))Object.assign(event,{attackerMustHear:true,charmImmunityBlocks:true});p.postRoll={kinds:['check'],seeRoller:true,range:60,rollerMustHear:true,charmImmunityBlocks:true,formula:'@scale.bard.inspiration',sign:-1,cost:'reaction'};}
 if(identifier(item)==='lay-on-hands'&&edition(item)==='2014')p.excludedTypes=['undead','construct'];
 if(identifier(item)==='warding-flare'&&edition(item)==='2014'){p.protectOthers=(item.actor?.classes?.cleric?.system.levels??0)>=6;p.attackerImmuneCondition='blinded';}
 if(identifier(item)==='uncanny-dodge'&&edition(item)==='2014')p.seeAttacker=true;
 if(identifier(item)==='spell-resistance'&&edition(item)==='2014')p.spellSaveAdvantage=true;
 if(laaruIdentity(item)&&p.maneuver){p=JSON.parse(JSON.stringify(p).replaceAll('@scale.battle-master.superiority-dice','@scale.battle-master.dice'));p.maneuverDie='@scale.battle-master.dice';}
 if(identifier(item)==='hunters-mark'&&item.actor?.items.some(i=>identifier(i)==='foe-slayer')&&edition(item)==='2024')p.mark.formula='1d10';
 if(identifier(item)==='hunters-mark'&&item.actor?.items.some(i=>identifier(i)==='hunters-rime'))p.effect.noDisengage=true;
 if(p.effect?.rage&&item.actor?.items.some(i=>identifier(i)==='mindless-rage')){p.effect.immunities=['frightened','charmed'];if(edition(item)==='2024')p.removeStatuses=['frightened','charmed'];else p.effect.suspendStatuses=['frightened','charmed'];}
 const meta=item.getFlag(ID,'metamagic');
 if(meta?.extended)for(const data of [p.effect,p.saveEffect,p.hitEffect,p.area])if(data?.seconds>=60){data.seconds=Math.min(86400,data.seconds*2);}
 if(meta?.transmuted){const {from,to}=meta.transmuted;for(const data of [p.periodic,p.effect?.periodic,p.saveEffect?.periodic,p.hitEffect?.periodic,p.area,p.effect?.rider])if(data){if(data.type===from)data.type=to;if(data.damageType===from)data.damageType=to;}}


 return infusionEvents(item,p);
} // Include powers carried by infused equipment in the same item profile.
// Native sources can put several class abilities in one item. Resolve
// the selected activity, not the first activity or a translated item name.
const sourceVariants={
 'monks-focus':{j25NFnc81JUg1vaF:'flurry',fMaBAXBTILCFJSBr:'defense',jwRuOkFyzJEGYuwf:'defense-focus',qGFNav5QvQMzeuht:'wind',yWnM54GIt3iVQb5i:'wind-focus'},
 'open-hand-technique':{adToqnXAaNQ39joI:'push',kiFhPdata0K2OfXG:'topple',cp9dPUfp4U9VesTG:'addle'},
 'channel-divinity':{jeYDXtny6E28aoH1:'turn-undead','7uBCv6cCG9a4IFjz':'divine-spark','936zuSdDn0ZNA4Ex':'divine-spark'}
};
export function activityProfile(a){
 const p=profile(a.item),id=identifier(a.item),explicit=a.flags?.[ID]?.mechanics;
 // A recharge, revival or dismissal belongs to the same Item, but is a
 // separate action rather than another stage of its primary cast/reaction.
 if(a.flags?.[ID]?.independentActivity)return {...p,...explicit,trigger:undefined,cost:a.activation.type,activityId:a.id};
 if(explicit)return foundry.utils.mergeObject(p,explicit,{inplace:false});
 if(a.flags?.[ID]?.sorceryIncarnate)p.effect={innateSorcery:true,seconds:60,replaceNative:true};
 const source=a.item._stats?.compendiumSource??a.item.getFlag('dnd5e','sourceId')??'';
 const variant=a.flags?.[ID]?.variant||a.identifier||(source.startsWith('Compendium.fifthpendium.')?sourceVariants[id]?.[a.id]:undefined);
 if(id==='rage'&&['extend-rage','end-rage'].includes(variant)){delete p.effect;p.rageAction=variant;p.cost='bonus';p.freeResources=true;}
 if(id==='step-of-the-wind'&&edition(a.item)==='2014'){p.grant=variant==='disengage'?{disengage:true}:{dash:1};p.effect={jumpMultiplier:2,jumpKind:'step-wind',expiry:'currentEnd',seconds:6};}
 const high=edition(a.item)==='2024'&&(a.actor.classes?.monk?.system.levels??0)>=10;
 if(id==='monks-focus'){
  if(variant==='flurry')p.grant={unarmed:high?3:2};
  if(variant==='defense'||variant==='defense-focus')p.grant={disengage:true,...(variant==='defense-focus'?{dodge:true,tempHP:high?'2@scale.monk.martial-arts.die':null}:{})};
  if(variant==='wind'||variant==='wind-focus')p.grant={dash:1,...(variant==='wind-focus'?{disengage:true}:{})};
  if(variant==='flurry'&&a.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.shadowCloak))p.freeResources=true;
 }
 if(id==='open-hand-technique'){
  if(variant==='push')p.failedSave={push:15};
  if(variant==='topple')p.failedSave={status:'prone'};
  if(variant==='addle')p.effect=edition(a.item)==='2014'?{noReactions:true,expiry:'sourceNextEnd',seconds:12}:{noOpportunity:true,expiry:'targetStart',seconds:6};
 }
 if(id==='lay-on-hands'&&a.type==='utility')p.removeStatuses=['poisoned'];
 if(id==='channel-divinity'){
  if(variant==='divine-spark')p.damageBonus='@abilities.wis.mod';
  if(variant==='turn-undead')Object.assign(p,{turnUndead:true,targetType:'undead',effect:{seconds:60,endOnDamage:true,endOnSourceIncapacitated:true}});
 }
 const has=id=>a.actor.items.some(i=>identifier(i)===id),sourceIs=(value)=>source.startsWith('Compendium.fifthpendium.')&&a.id===value;
 if(id==='starry-form'&&a.type==='utility'){
  p.effect={starry:true,seconds:600,endOnSourceIncapacitated:true,replaceNative:true};
  if(sourceIs('BThemPY4EnTutD7U')||variant==='dragon')p.effect.dragonMinimum=true;
  if(has('full-of-stars'))p.effect.resistances=['bludgeoning','piercing','slashing'];
 }
 if(id==='wrath-of-the-sea'&&a.type==='utility')p.effect={wrathSea:true,seconds:600,endOnSourceIncapacitated:true,...(has('stormborn')?{flightWalk:true,resistances:['thunder','cold','lightning']}:{}),replaceNative:true};
 if(id==='crown-of-spellfire'&&a.type==='utility'&&a.activation.type!=='special')p.effect={spellEvasion:true,dependsOn:'innate-sorcery',flight:60,hover:true,seconds:60,replaceNative:true};
 if(id==='crown-of-spellfire'&&sourceIs('1SMgfch6I3MOF5J9'))p.effect={spellEvasion:true,dependsOn:'innate-sorcery',flight:60,hover:true,seconds:60,replaceNative:true};
 if(id==='gruppovoe-ozdorovlenie'&&has('gruppovaya-taktika'))p.effect={rollRules:{'advantage.all':true},expiry:'sourceStart',seconds:6};
 if(id==='rage-of-the-wilds'){
  const animal=variant||(sourceIs('RZHMzw87nwEJNxI6')?'bear':sourceIs('n3RORRw3HH6dLXnt')?'wolf':sourceIs('cTFRSoj6PZnfw27S')?'eagle':null);
  if(animal)p.effect={animal,dependsOn:'rage',seconds:600,replaceNative:true,...(animal==='bear'?{resistances:['acid','bludgeoning','cold','fire','lightning','piercing','poison','slashing','thunder']}:{} )};
  if(animal==='eagle')p.grant={dash:1,disengage:true};
 }
 if(id==='natures-ward'){p.coverZone=a.activation.type==='bonus'?'move':'create';p.effect={seconds:60,endOnSourceIncapacitated:true,replaceNative:true};}
 return p;
}
export function eventProfile(item,trigger){
 const cast=trigger==='incomingHit'&&staffShieldCast(item);
 if(cast)return {...library.shield,activityId:cast.id,staffShield:true};
 const p=profile(item);return p.events?.[trigger]?{...p,...p.events[trigger],trigger}:p;
}
export function primaryActivity(item,trigger){const p=trigger?eventProfile(item,trigger):profile(item),as=[...(item.system.activities??[])];if(!trigger&&nativeSummonRule(item)?.castActivity)return as.find(a=>a.id===nativeSummonRule(item).castActivity);if(!trigger&&(nativeSummonRule(item)?.control||nativeSummonRule(item)?.objectCommand)){const summon=as.find(nativeSummonManaged);if(summon)return summon;}return p.activityId?as.find(a=>a.id===p.activityId):p.transform?(as.find(a=>a.type==='save')??as[0]):p.area?(as.find(a=>a.consumption.spellSlot)??as.find(a=>a.activation.type==='action')??as[0]):p.sequence?as.find(a=>a.type===p.sequence[0]):p.projectiles?(as.find(a=>a.consumption.spellSlot)??as[0]):p.trigger?(as.find(a=>a.type===(p.activity??(p.trigger==='hit'?'damage':'utility'))&&(!p.activation||a.activation.type===p.activation)&&a.consumption?.targets.every(t=>Number(t.value)>=0||!Number.isFinite(Number(t.value))))??as[0]):null;}
export function bonusDrink(a){
 if(a.item.type!=='consumable'||a.item.system.type?.value!=='potion'||a.activation?.type!=='action')return false;
 const personalRoll=['damage','save'].includes(a.type)&&(a.target?.affects?.type==='self'||
   a.range?.units==='touch'&&a.target?.affects?.type==='creature');
 if(!['utility','heal'].includes(a.type)&&!personalRoll)return false;
 return !['object','space'].includes(a.target?.affects?.type)&&!a.target?.template?.type&&game.settings.get(ID,'bonusPotions');
}
export function actionCost(a,targets){
 if(bonusDrink(a)&&(!targets||targets.every(t=>t.actor?.uuid===a.actor.uuid)))return 'bonus';
 const p=activityProfile(a);
 if(!p.cost&&martialArtsBonus(a))return 'bonus';
 if(p.mageHandControl&&a.actor.items.some(i=>profile(i).legerdemain))return canSpend(a.actor,'bonus')?'bonus':'action';
 if(castsSpell(a)&&a.activation?.type==='action'&&a.actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.quickened))return 'bonus';
 return p.cost??a.activation?.type;
}
export function projectileCount(a){if(a.type==='attack'&&slowRule(a.actor)==='2014'&&onTurn(a.actor))return 1;const p=profile(a.item).projectiles;if(!p)return 1;if(p.cantrip){const l=a.actor.system.cantripLevel?.(a.item)??a.actor.system.details.level??a.actor.system.details.cr??1;return l>=17?4:l>=11?3:l>=5?2:1;}return p.base+p.perLevel*(Number(a.item.getFlag('dnd5e','scaling'))||0);}
export function coverage(item){
 const p=profile(item),all=[...(item.system.activities??[])],managed=all.find(nativeSummonManaged)??all.find(a=>nativeSummonRule(item)?.castActivity===a.id&&nativeSummonRule(item)?.objectCommand),as=managed&&(nativeSummonRule(item)?.control||nativeSummonRule(item)?.objectCommand)?[managed]:all,issues=[];
 if(!Object.keys(p).length&&knownMechanics.has(identifier(item))&&!(managed&&(nativeSummonRule(item)?.control||nativeSummonRule(item)?.objectCommand)))issues.push('особые правила этой способности ещё не перенесены; родные броски и расход ресурсов доступны');
 if(as.length>1&&!p.sequence&&!p.trigger&&!p.projectiles&&!p.area&&!p.transform)issues.push('несколько самостоятельных активностей');
 if(p.events&&identifier(item)==='psionic-power')issues.push('телекинетическое перемещение пока выполняется мастером');
 if(['cutting-words','peerless-skill'].includes(identifier(item))&&!p.postRoll)issues.push('бонус к проверкам характеристик вне атаки пока применяется вручную');
 if(identifier(item)==='dread-ambusher')issues.push('добавочный урон подключён к попаданию; ускорение первого хода и дополнительные варианты Шквала охотника пока включаются отдельно');
 if(identifier(item)==='restore-balance')issues.push('отмена преимущества и помехи для спасбросков и проверок пока применяется вручную');
 if(!p.area&&as.some(a=>a.behaviors?.length))issues.push('постоянная область требует проверки');
 if(!Object.keys(p).length&&!as.length&&item.type==='feat')issues.push('пассивная способность без машинных правил');
 if(!p.dispelMagic&&as.some(a=>a.type==='utility'&&!a.effects?.length&&!a.flags?.cat?.genericConfig?.['chris-premades']?.attackRider?.bonus)&&!p.effect&&!p.aura&&!p.native&&!p.trigger&&!p.area&&!p.postRoll&&!p.grant)issues.push('эффект описан только текстом');
 if(p.choices)issues.push('вариант применения пока выбирается в листе');
 if(p.controlled&&!(managed&&nativeSummonRule(item)?.objectCommand)||as.some(a=>a.type==='summon'&&!nativeSummonManaged(a)))issues.push('призыв требует отдельной проверки управления и отката');
 if(p.itemToggle)issues.push('включение предмета требует настройки эффекта');
 if(item.effects?.some(e=>e.getFlag(ID,'foreignAura'))&&!p.aura&&!p.area)issues.push('данные внешней ауры сохранены, но её особые правила требуют проверки');
 if(!p.transform&&as.some(a=>a.type==='transform'||a.type==='check'&&!p.counterspell||a.type==='summon'&&!nativeSummonManaged(a)))issues.push('это действие открывает штатное окно dnd5e без автоматического отката');
 if(p.commonActions?.actions.includes('hide'))issues.push('скрытность требует решения мастера; рывок и отход используют бонусное действие');
 return {identifier:identifier(item),edition:edition(item),mechanism:p.area?'постоянная область':p.sequence?'последовательность':p.trigger?'событийная механика':p.projectiles?'снаряды':p.aura?'аура':'родная активность',status:issues.length?'review':'structured',issues};
}
export function mechanicConditions(rule,a,target,attack){
 const type=a.getActionType?.(),weapon=['mwak','rwak'].includes(type)||a.item.type==='weapon',melee=type==='mwak'||type==='msak';
 if(rule.weapon&&!weapon||rule.melee&&!melee||rule.identifier&&rule.identifier!==identifier(a.item))return false;
 if(rule.maxRange){const source=canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid);if(!source||!target||distanceAt(source,target)>convertRange(rule.maxRange))return false;}
 if(rule.magical&&!a.item.system.properties?.has('mgc'))return false;
 if(rule.finesseOrRanged&&!(type==='rwak'||a.item.system.properties?.has('fin')))return false;
 if(rule.natural&&attack?.dice?.[0]?.total!==rule.natural)return false;
 return true;
}
/** Source class is native provenance, not the actor's current spellcasting ability. */
export function isWizardSpell(item){
 return item.type==='spell'&&!item.getFlag(ID,'storedSpell')&&!!item.actor?.classes?.wizard&&item.system.classIdentifier==='wizard';
}
export function isSorcererSpell(item){
 const cls=item.actor?.classes?.sorcerer,source=item.system.sourceItem;
 return item.type==='spell'&&!item.getFlag(ID,'storedSpell')&&!!cls&&(source==='class:sorcerer'||source===cls.id||source===cls.uuid||!source&&Object.values(item.actor.classes).length===1);
}
/** Use native persisted ability selection, and derive its legal alternatives anew.
 * A saved base belongs only to a transient adapted clone, never to its owned item.
 */
function weaponAbilitySelection(a){
 if(a.type!=='attack'||!a.actor||a.item.type!=='weapon')return null;
 const saved=a.flags?.[ID]?.weaponAbilityBase,authored=saved??a._source.attack.ability;
 if(authored==='none')return null;
 const model=armorerKind(a.item),modelAbility=model==='guardian'?'str':model==='infiltrator'?'dex':null;
 const normal=new Set(modelAbility?[modelAbility]:authored&&authored in a.actor.system.abilities?[authored]:a.availableAbilities);
 const extra=[];
 if(modelAbility&&Number(a.actor.classes?.artificer?.system.levels??0)>=3)extra.push('int');
 for(const feature of a.actor.items){
  const rule=profile(feature).weaponAbility;
  if(!rule||feature.getFlag(ID,'formStored')||rule.requiresMagic&&!a.item.system.properties.has('mgc'))continue;
  if(identifier(feature)==='battle-ready'&&Number(a.actor.classes?.artificer?.system.levels??0)<3)continue;
  extra.push(rule.ability);
 }
 if(!extra.length&&saved===undefined)return null;
 const choices=[...new Set([...normal,...extra])].filter(key=>key in a.actor.system.abilities);
 const selected=choices.reduce((best,key)=>(a.actor.system.abilities[key].mod??-Infinity)>(a.actor.system.abilities[best]?.mod??-Infinity)?key:best,choices[0]);
 return {base:authored??'',choices,selected,enabled:!!extra.length};
}
let weaponAbilitiesRegistered=false;
export function registerWeaponAbilities(){
 if(weaponAbilitiesRegistered)return;weaponAbilitiesRegistered=true;
 const proto=dnd5e.documents.activity.AttackActivity.prototype,prepare=proto.prepareFinalData;
 proto.prepareFinalData=function(...args){
  const choice=weaponAbilitySelection(this);
  if(choice){
   // Native derives this Set on every Item clone. Do not write it into source.
   for(const ability of choice.choices)this.attack.abilities.add(ability);
   if(!choice.enabled&&this.flags?.[ID]?.weaponAbilityBase!==undefined)this.attack.ability=choice.base;
  }
  return prepare.apply(this,args);
 };
}
/** Adapt a clone only; preserve the player's authored source items and IDs. */
import {patchMonkAttack} from './monk-2014.mjs';
import {wizardIllusionPatch} from './wizard-combat.mjs';
export function adaptActivity(a,scaling=0){
 if(profile(a.item).versatile2014)return a.item.clone({['system.activities.'+a.id+'.range']:{override:true,units:'any'},['system.activities.'+a.id+'.target']:{override:true,affects:{type:'creature',count:'1'},template:{}}},{keepId:true}).system.activities.get(a.id);
 const actor=a.actor,patch={'flags.dnd5e.scaling':scaling,...infusionActivityAdjustment(a)},monk=actor.classes?.monk;
 const model=identifier(a.item);if(model==='eldritch-blast'&&actor.items.some(i=>identifier(i)==='eldritch-spear'&&edition(i)==='2014'))patch[`system.activities.${a.id}.range`]={override:true,units:'ft',value:300};
 const perfected=actor.items.some(i=>identifier(i)==='perfected-armor');
 if(isSorcererSpell(a.item)&&actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.innateSorcery)&&!a.item.getFlag(ID,'innateSaveDC')){
  // Native save.dc.bonus is a non-persisted field, so a source clone drops it.
  // Freeze the already prepared DC for this use; retain the authored item.
  for(const activity of a.item.system.activities)if(activity.type==='save'){patch[`system.activities.${activity.id}.save.dc.calculation`]='';patch[`system.activities.${activity.id}.save.dc.formula`]=String(activity.save.dc.value+1);}
  patch[`flags.${ID}.innateSaveDC`]=true;
 }
 if((profile(a.item).smite||profile(a.item).pactSmite||model==='fangs-of-the-fire-snake')&&a.type==='damage')patch[`system.activities.${a.id}.damage.critical.allow`]=true;
 if(model==='divine-smite'&&edition(a.item)==='2014'&&a.type==='damage')patch[`system.activities.${a.id}.damage.parts`]=a.damage.parts.map(part=>({...part.toObject(),number:Math.min(5,2+scaling),scaling:{mode:'',number:null},custom:{enabled:false,formula:''}}));
 if(model==='searing-smite'&&edition(a.item)==='2014'&&a.type==='damage')patch[`system.activities.${a.id}.damage.parts`]=a.damage.parts.map(part=>({...part.toObject(),number:1+scaling,scaling:{mode:'',number:null},custom:{enabled:false,formula:''}}));
 if(a.type==='attack'&&edition(a.item)==='2024'&&actor.items.some(i=>identifier(i)==='armor-model')&&['dreadnought','guardian','infiltrator'].includes(model)){
  const dice=model==='dreadnought'?(perfected?'2d6':'1d10'):model==='guardian'?(perfected?'1d10':'1d8'):(perfected?'2d6':'1d6'),ability=model==='infiltrator'?'dex':'str';
  patch['system.damage.base.custom']={enabled:true,formula:`${dice} + max(@abilities.${ability}.mod, @abilities.int.mod)`};
  if(model==='guardian'&&!a.damage.includeBase){patch[`system.activities.${a.id}.damage.includeBase`]=true;patch[`system.activities.${a.id}.damage.parts`]=[];}
 }
 if(activityProfile(a).freeResources)patch[`system.activities.${a.id}.consumption.targets`]=[];
 if(identifier(a.item)==='moons-inspiration'&&a.type==='heal')patch[`system.activities.${a.id}.healing.custom`]={enabled:true,formula:'@scale.bard.inspiration'};
 const level=monk?.system.levels??0;
 const weaponChoice=weaponAbilitySelection(a);
 if(weaponChoice){
  patch[`system.activities.${a.id}.attack.ability`]=weaponChoice.enabled?weaponChoice.selected:weaponChoice.base;
  patch[`system.activities.${a.id}.flags.${ID}.weaponAbilityBase`]=weaponChoice.base;
  patch[`flags.dnd5e.last.${a.id}.ability`]=weaponChoice.selected;
 }
 if(identifier(a.item)==='dread-ambusher'&&edition(a.item)==='2024'&&a.type==='damage'&&actor.items.some(i=>identifier(i)==='stalkers-flurry')){patch[`system.activities.${a.id}.damage.parts`]=a.damage.parts.map(part=>({...part.toObject(),number:2,denomination:8,custom:{enabled:false,formula:''}}));}
 if(activityProfile(a).turnUndead){
  patch[`system.activities.${a.id}.save.ability`]=['wis'];
  // Source data has an empty, untyped damage part. Sear Undead is a separate
  // optional feature resolved against failed saves below.
  patch[`system.activities.${a.id}.damage.parts`]=[];
 }
 if(level&&identifier(a.item)==='unarmed-strike'&&!actor.system.attributes.ac.equippedArmor&&!actor.system.attributes.ac.equippedShield){
  const newer=edition(monk)==='2024',die=level>=17?newer?12:10:level>=11?newer?10:8:level>=5?newer?8:6:newer?6:4;
  const ability=actor.system.abilities.dex.mod>actor.system.abilities.str.mod?'dex':'str';
  patch[`system.activities.${a.id}.attack.ability`]=ability;
  patch[`flags.dnd5e.last.${a.id}.ability`]=ability;
  if(a.item.type==='weapon'){patch['system.damage.base.number']=1;patch['system.damage.base.denomination']=die;patch['system.damage.base.custom.enabled']=false;}
  else if(a.damage.parts.length){patch[`system.activities.${a.id}.damage.parts.0.number`]=1;patch[`system.activities.${a.id}.damage.parts.0.denomination`]=die;}
 }
 if(identifier(a.item)==='unarmed-strike'&&a.type==='attack'&&actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.unarmedFire)){
  patch['system.activities.'+a.id+'.range']={...(a.range.toObject?.()??a.range),override:true,units:'ft',value:String((Number(a.item.system.range?.reach)||5)+10)};
  // Flurry is not another elemental practice. Keep the underlying Fangs
  // effect but don't carry the Adept's paid substitution into these blows.
  const element=economy(actor).flurry>0?'fire':actor.effects.find(e=>e.active&&e.getFlag(ID,'recipe')?.unarmedFire)?.getFlag(ID,'recipe')?.fangElement??'fire';
  if(a.item.type==='weapon')patch['system.damage.base.types']=[element];
  else patch['system.activities.'+a.id+'.damage.parts']=a.damage.parts.map(p=>({...p.toObject(),types:[element]}));
 }
 wizardIllusionPatch(a,patch);
 patchMonkAttack(a,patch,identifier(a.item));
 alterSelfAttackPatch(a,patch);
 return a.item.clone(patch,{keepId:true}).system.activities.get(a.id);
}

/** Exact 2014 source metadata; eligibility is independent of total multiclass level. */
export const elementalDiscipline=item=>laaruElementalDisciplines[laaruIdentity(item)?.id]??null;
export const spellLike=a=>a?.item?.type==='spell'||!!a?.flags?.[ID]?.monkSpell||!!elementalDiscipline(a?.item)?.spell;
export const castsSpell=a=>spellLike(a)&&!a?.item?.getFlag(ID,'storedSpell');
export const magicAction=a=>a?.item?.getFlag(ID,'storedSpell')?!!a.item.getFlag(ID,'storedSpell').baseMagical:spellLike(a)||!!activityProfile(a).magicAction||edition(a.item)==='2024'&&identifier(a.item)==='channel-divinity'||a.item.type!=='weapon'&&['wand','rod','scroll'].includes(a.item.system.type?.value)||a.type!=='attack'&&a.item.system.properties?.has('mgc')&&a.item.system.type?.value==='staff';
export function validateElementalUsage(a,usage={}){
 const rule=elementalDiscipline(a.item);if(!rule)return;
 const level=Number(a.actor.classes?.monk?.system.levels??0),extra=Number(usage.scaling??0);
 if(level<rule.level)throw new Error('Эта дисциплина требует '+rule.level+' уровней монаха. Ресурсы не потрачены.');
 if(!Number.isInteger(extra)||extra<0)throw new Error('Некорректное усиление дисциплины.');
 const cap=rule.directScaling?level:level<5?rule.ki:Math.min(6,Math.floor((level-1)/4)+2);
 if(extra&&(!rule.upcast&&!rule.directScaling||rule.ki+extra>cap))throw new Error('Для этой дисциплины сейчас можно потратить не более '+cap+' очков ци. Ресурсы не потрачены.');
}

import {canSpend,slowRule,onTurn,economy,martialArtsBonus} from './state.mjs';

/** Preserve the actual spell effect after a cached/temporary source Item disappears.
 * Feature-only magic and instantaneous outcomes are deliberately not ongoing spells. */
export function spellEffectOrigin(a){
 if(a.item.type!=='spell'&&!a.item.getFlag(ID,'elementalDiscipline')?.spell)return undefined;
 return {source:a.item.uuid,name:a.item.name,level:Number(a.item.getFlag(ID,'elementalDiscipline')?.spellLevel??a.item.system.level??0)+Number(a.item.getFlag('dnd5e','scaling')??0),duration:foundry.utils.deepClone(a.duration.toObject?.()??a.duration)};
}
