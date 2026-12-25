// Exact installed compendium identities. Initiative is not part of a native
// Summon activity, and 2014 Conjure spells have different rules from 2024.
// `pending` prevents a partial lifecycle from silently replacing native usage.
const legacy={
 '24IA6xKSySVzSzlT':{unoccupied:true,seePlacement:true,initiative:'caster'},'7h2ltRAnROKhHySM':{unoccupied:true,seePlacement:true,initiative:'caster'},
 'FewmkcmhRT02YT8r':{unoccupied:true,seePlacement:true,initiative:'roll'},'GEfMYdcJxw1esRfd':{initiative:'none',harmless:true,unoccupied:true,objectCommand:'flaming-sphere',castActivity:'H4DT79g0WO1ZnF0p',objectSource:'Compendium.laaru-dnd5-hw.monsters2.Actor.chxEa99z7FMrBLze'},
 'GkTCd40iGyQEsfSE':{initiative:'roll',steed:'2014',unoccupied:true,endOnZeroHP:true},
 'HcCIneN6dJq7fljx':{unoccupied:true,seePlacement:true,initiative:'group',control:'lesser-demon'},
 'KEFZr6RMcHirfgv5':{unoccupied:true,seePlacement:true,initiative:'roll',control:'greater-demon'},
 'Kn79H32LLWaFdHM8':{unoccupied:true,seePlacement:true,initiative:'roll',control:'fey',crOffset:0},
 'OQEPzL4bMfxpUjwi':{initiative:'roll',pending:'animate-dead-control'},
 'W4T8RDItyjUoWRCb':{unoccupied:true,seePlacement:true,initiative:'group'},'X3ifsK036Yudhc3e':{unoccupied:true,seePlacement:true,initiative:'caster'},
 'XfXq2LJxcGhiunDf':{unoccupied:true,seePlacement:true,initiative:'caster'},'YgmWbehZcanjQ4pU':{initiative:'roll',harmless:true,unoccupied:true},
 'brdtpYq1uPGaaQkW':{unoccupied:true,seePlacement:true,initiative:'caster'},'bv1jcEHUx0G3I976':{initiative:'none',harmless:true},
 'cuHHUSHiHrOjA8xo':{initiative:'none',harmless:true,objectCommand:'spiritual-weapon'},
 'g7Tt7RgVvVr0L3Z3':{unoccupied:true,seePlacement:true,initiative:'group'},'gtJIzFtbXhu8GrEL':{unoccupied:true,seePlacement:true,initiative:'caster'},
 'k9DVgFskeXoAb9q5':{unoccupied:true,seePlacement:true,initiative:'caster'},'lpQ5kIGKDI33MbSK':{unoccupied:true,seePlacement:true,initiative:'caster'},
 'n13RbmslN3yV6GYO':{initiative:'none',harmless:true,unoccupied:true,endOnZeroHP:true,objectCommand:'unseen-servant',castActivity:'z1oFkIXz5REjKH9V'},
 'niAor8tMV2uAOIEH':{unoccupied:true,seePlacement:true,initiative:'caster'},'ujk6PzbH20JV5R7x':{unoccupied:true,initiative:'roll',control:'elemental',crOffset:0},
 'v6oWiq8Fu1EM8fDi':{unoccupied:true,seePlacement:true,initiative:'caster'},'xJrZI9sitEnagzZJ':{initiative:'none',pending:'moonbeam-area'},
 'yTRzYlCDxQFOQpS1':{unoccupied:true,seePlacement:true,initiative:'caster'},'yh8IcuTzzGmEbRdI':{unoccupied:true,seePlacement:true,initiative:'group'}
};
const modern={
 phbsplFlamingSph:{initiative:'none',harmless:true,unoccupied:true,objectCommand:'flaming-sphere',castActivity:'e1mCIrR78dOTWlMv',objectSource:'Compendium.fifthpendium.creatures.Actor.JL0cyLLST5G7Oyfv'},
 phbsplSummonAber:{unoccupied:true,seePlacement:true,initiative:'caster'},phbsplSummonBeas:{unoccupied:true,seePlacement:true,initiative:'caster'},phbsplSummonCele:{unoccupied:true,seePlacement:true,initiative:'caster'},
 phbsplSummonCons:{unoccupied:true,seePlacement:true,initiative:'caster'},phbsplSummonDrag:{unoccupied:true,seePlacement:true,initiative:'caster'},phbsplSummonElem:{unoccupied:true,seePlacement:true,initiative:'caster'},
 phbsplSummonFey0:{unoccupied:true,seePlacement:true,initiative:'caster'},phbsplSummonFien:{unoccupied:true,seePlacement:true,initiative:'caster'},phbsplSummonUnde:{unoccupied:true,seePlacement:true,initiative:'caster'},
 phbsplGiantInsec:{unoccupied:true,seePlacement:true,initiative:'caster'},phbsplMageHand00:{initiative:'none',harmless:true},
 phbsplFindFamili:{initiative:'roll',harmless:true,unoccupied:true},phbsplFindSteed0:{initiative:'caster',steed:'2024',unoccupied:true,endOnZeroHP:true},
 phbsplAnimateObj:{initiative:'caster',pending:'animate-objects-command'},phbsplAnimateDea:{initiative:'roll',pending:'animate-dead-control'},
 phbsplCreateUnde:{initiative:'roll',pending:'create-undead-control'},phbsplFingerofDe:{initiative:'roll',pending:'on-kill-zombie'},
 phbsplSpiritualW:{initiative:'none',harmless:true,objectCommand:'spiritual-weapon'},'8NuALVypFD4g9EZR':{initiative:'none',pending:'sword-command'},
 phbFaithfulHound:{initiative:'none',pending:'hound-turn-start'},phbsplArcaneEye0:{initiative:'none',pending:'eye-vision-and-control'},
 phbsplBigbysHand:{initiative:'none',pending:'hand-choices-and-control'},phbsplConjureAni:{initiative:'none',pending:'conjure-animals-area'},
 phbsplConjureFey:{initiative:'none',pending:'conjure-fey-command'},phbsplContinualF:{initiative:'none',pending:'permanent-light'},
 phbsplDancingLig:{initiative:'none',pending:'lights-control'},phbsplDarkness00:{initiative:'none',pending:'darkness-area'},
 phbsplGraspingVi:{initiative:'none',pending:'vine-command'},phbsplGuardianof:{initiative:'none',pending:'guardian-entry'},
 phbsplPhantomSte:{initiative:'mount',pending:'phantom-steed-damage'},phbsplTensersFlo:{initiative:'none',pending:'disk-follow'},
 phbsplUnseenServ:{initiative:'none',harmless:true,unoccupied:true,endOnZeroHP:true,objectCommand:'unseen-servant'}
};
export const NATIVE_SUMMON_RULES={legacy,modern};
export function deathKnightSteed(item){
 const classes=item?.actor?.classes;
 return !!(classes?.paladin?.flags?.['native-flow']?.ebon==='knight'||classes?.deathknight);
}
export function nativeSummonRule(item){
 if(item?.flags?.['native-flow']?.ebon==='summon')return {unoccupied:true,seePlacement:true,initiative:'caster',endOnZeroHP:true};
 if(item.system.source?.rules==='2014'&&[item._stats?.compendiumSource,item.flags?.['native-flow']?.laaruSource,item.flags?.dnd5e?.sourceId].some(r=>/^Compendium\.laaru-dnd5-hw\.classfeatures\.(?:Item\.)?wcSlc8osgFXbiHWt$/.test(r??'')))return {initiative:'none',unoccupied:true,endOnZeroHP:false};
 if(item.system.source?.rules==='2014'&&[item._stats?.compendiumSource,item.flags?.['native-flow']?.laaruSource,item.flags?.dnd5e?.sourceId].some(r=>/^Compendium\.laaru-dnd5-hw\.classfeatures\.(?:Item\.)?ci3UvWoN712LgmCW$/.test(r??'')))return {initiative:'none',unoccupied:true,endOnZeroHP:false};
 if(item.system.source?.rules==='2014'&&[item._stats?.compendiumSource,item.flags?.['native-flow']?.laaruSource,item.flags?.dnd5e?.sourceId].some(r=>/^Compendium\.laaru-dnd5-hw\.classfeatures\.(?:Item\.)?YROrMkiyeOcmew8D$/.test(r??'')))return {initiative:'none',unoccupied:true,endOnZeroHP:false};
 const cannonSource=(item._stats?.compendiumSource??item.flags?.['native-flow']?.laaruSource??item.flags?.dnd5e?.sourceId)?.split('.').at(-1)??item.id;
 if(item.system.source?.rules==='2014'&&cannonSource==='cMARZiwZkrFNczcd')return {initiative:'none',unoccupied:true,endOnZeroHP:true};
 const refs=[item._stats?.compendiumSource,item.flags?.['native-flow']?.laaruSource,item.flags?.dnd5e?.sourceId];
 if(item.system.identifier==='find-steed'&&item.system.source?.rules!=='2014'&&deathKnightSteed(item)&&
  refs.some(ref=>/^Compendium\.dnd5e\.spells24\.(?:Item\.)?phbsplFindSteed0$/.test(ref??'')))return modern.phbsplFindSteed0;
 for(const ref of refs){const match=/^Compendium\.(laaru-dnd5-hw|fifthpendium)\.spells\.(?:Item\.)?([A-Za-z0-9]+)$/.exec(ref??'');if(!match)continue;
  if(match[1]==='laaru-dnd5-hw'&&item.system.source?.rules==='2014')return legacy[match[2]]?{...legacy[match[2]],endOnZeroHP:legacy[match[2]].endOnZeroHP??['caster','roll','group'].includes(legacy[match[2]].initiative)}:null;
  if(match[1]==='fifthpendium'&&item.system.source?.rules==='2024')return modern[match[2]]?{...modern[match[2]],endOnZeroHP:modern[match[2]].endOnZeroHP??['caster','roll','group'].includes(modern[match[2]].initiative)}:null;
 }
 return null;
}
export const nativeSummonManaged=activity=>activity.type==='summon'&&!nativeSummonRule(activity.item)?.pending;
