import {ID} from './rules.mjs';
import {nativeSummonRule} from './summon-rules.mjs';
import {clone,canSpend,spend,incapacitated,isRestoring,actors,capture,fingerprint,turn} from './state.mjs';
import {recordManagedSummon,syncManagedSummons,setManagedSummonPocket} from './summons.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {castsSpell} from './library.mjs';
import {isGM} from './transport.mjs';
import {mountFor,riderFor} from './mounted.mjs';
import {wildTeleport} from './wild-magic.mjs';

export const steedEdition=item=>nativeSummonRule(item)?.steed??null;
const tokenOf=actor=>canvas.scene?.tokens.find(t=>t.actor?.uuid===actor?.uuid);
export function steedBond(actor){
 const effect=actor?.effects.find(e=>e.active&&e.getFlag(ID,'steed'));if(!effect)return null;
 const rule=effect.getFlag(ID,'recipe')?.summon,record=rule?.tokens[0],scene=game.scenes.get(rule?.scene),token=scene?.tokens.get(record?.token._id);
 return {...effect.getFlag(ID,'steed'),effect,rule,record,scene,token,actor:token?.actor};
}
const modernForms={
 iJ5N7XTCOcAxt4CG:{type:'fiend',attack:'SSviyB3aiDyOkZ7V',special:'WJS7r5OMgz3rxxZ3'},
 p4cklsS2sqVzYBIz:{type:'fiend',attack:'Mc32DipmaTgWJyVt',special:'gtdJQdpv6k2COiB8'},
 RvOB982Yd5EcqRII:{type:'celestial',attack:'gve1bUO46P3zyTKi',special:'conB4O6HnWvizTr5'},
 kMzYopXl3POXM8Eu:{type:'celestial',attack:'T659xQIPIOEkapYd',special:'RN9Ojvb2gySp59uF'},
 '5PoMOnx79bgDzIt1':{type:'fey',attack:'1vL99hXiDiARMIQc',special:'ZHL2ug1arNW0chQw'},
 IyIcB7zCuxLWK4zv:{type:'fey',attack:'ESOlPUM2ECqIN8Ku',special:'7X6CzSnnUcB1nqAr'}
};
const flightForms=new Set(['p4cklsS2sqVzYBIz','kMzYopXl3POXM8Eu','IyIcB7zCuxLWK4zv']);
/** Correct the installed profile gates, not the compendium or unrelated summons. */
export function steedActivity(a){
 if(a.type!=='summon'||steedEdition(a.item)!=='2024')return a;
 const profiles=Array.from(a.profiles,p=>clone(p.toObject?.()??p));
 for(const p of profiles)if(modernForms[p.uuid?.split('.').at(-1)])p.level=flightForms.has(p.uuid.split('.').at(-1))?{min:4,max:null}:{min:null,max:3};
 return a.item.clone({[`system.activities.${a.id}.profiles`]:profiles,[`system.activities.${a.id}.bonuses.attackDamage`]:'',[`system.activities.${a.id}.bonuses.healing`]:''},{keepId:true}).system.activities.get(a.id);
}
export async function prepareSteedSummon(a,tx,usage,{choose}){
 const edition=steedEdition(a.item);if(!edition)return;
 const previous=steedBond(a.actor),saved=tx.steed??{},before=fingerprint(capture(tx.scope)),clock=turn();let creatureType=saved.creatureType??usage.summons?.creatureType,language=saved.language??previous?.language;
 if(edition==='2014'){
  if(!creatureType)creatureType=previous?.creatureType??await choose(tx,'steed:type',a.actor,'Природа духа скакуна',[{id:'celestial',name:'Небожитель'},{id:'fey',name:'Фея'},{id:'fiend',name:'Исчадие'}]);
  if(!['celestial','fey','fiend'].includes(creatureType))throw Error('Выбор природы скакуна отменён.');
  const languages=[...a.actor.system.traits.languages.value];
  if(!languages.includes(language))language=languages.length===1?languages[0]:await choose(tx,'steed:language',a.actor,'Язык, который понимает скакун',languages.map(id=>({id,name:game.i18n.localize(CONFIG.DND5E.languages[id]?.label??CONFIG.DND5E.languages[id]??id)})));
  if(!languages.includes(language))throw Error('Выберите один из известных заклинателю языков.');
 }
 let spirit=saved.spirit??previous?.spirit??foundry.utils.randomID();
 if(edition==='2024'&&previous&&!saved.spirit){const choice=await choose(tx,'steed:spirit',a.actor,'Дух скакуна',[{id:'same',name:'Тот же дух с полными хитами'},{id:'new',name:'Другой дух'}]);if(!['same','new'].includes(choice))throw Error('Выбор духа скакуна отменён.');if(choice==='new')spirit=foundry.utils.randomID();}
 if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const e=Error('Участники изменились во время выбора скакуна.');e.nativeFlowConflict=true;throw e;}
 tx.steed={edition,creatureType,language,spirit};
}
export async function beginSteedSummon(a){
 if(!steedEdition(a.item))return;
 for(const e of a.actor.effects.filter(e=>e.getFlag(ID,'steed'))){await dropSteedGear(e);await e.delete();}
 await syncManagedSummons();
}
function nativeActivity(type,id,activation='action',range=5){return {_id:id,type,activation:{type:activation},consumption:{spellSlot:false,targets:activation==='bonus'?[{type:'itemUses',target:'',value:'1',scaling:{}}]:[]},range:{override:true,units:'ft',value:String(range)},target:{override:true,affects:{type:'creature',count:'1'}},duration:{override:true,units:'inst'},effects:[]};}
async function configureModernSteed(a,tx,token,source){
 const identity=modernForms[source.split('.').at(-1)];if(!identity)throw Error('Неизвестный родной профиль потустороннего скакуна.');
 const level=Number(a.getRollData({deterministic:true}).item.level),data=a.getRollData(),ability=a.ability??a.actor.system.attributes.spellcasting,mod=a.actor.system.abilities[ability]?.mod,dc=a.actor.system.abilities[ability]?.dc??a.actor.system.attributes.spell.dc;
 if(!Number.isFinite(level)||!Number.isFinite(mod)||!Number.isFinite(dc))throw Error('Не удалось вычислить параметры заклинания скакуна.');
 const attack=token.actor.items.get(identity.attack),special=token.actor.items.get(identity.special);if(!attack||!special)throw Error('В родном профиле скакуна отсутствуют способности.');
 // The installed low-level celestial/fiend blocks omit activities. Rebuild only
 // these exact embedded items and remove their generated matching enchantment
 // before assigning the same native attack/save data to every authored variant.
 for(const item of [attack,special]){const ids=item.effects.filter(e=>e.type==='enchantment'&&e.system.origin?.activity===a.uuid).map(e=>e.id);if(ids.length)await item.deleteEmbeddedDocuments('ActiveEffect',ids);}
 const bonus=CONFIG.Dice.BasicRoll.replaceFormulaData(data.rolls?.attack?.msak?.bonus??'',data),attackBonus=[mod,data.attributes.prof,bonus].filter(x=>x!==''&&x!==undefined&&x!==null).join(' + '),attackId=attack.system.activities.contents[0]?.id??'nfSteedAttack001';
 const hit={...nativeActivity('attack',attackId),attack:{flat:true,bonus:attackBonus,type:{value:'melee',classification:'weapon'}},damage:{includeBase:false,parts:[{number:1,denomination:8,bonus:String(level),types:[identity.type==='celestial'?'radiant':identity.type==='fey'?'psychic':'necrotic'],custom:{enabled:false},scaling:{mode:''}}]}};
 await attack.update({'system.activities':{[attackId]:hit},...(attack.type==='weapon'?{'system.type.value':'natural','system.equipped':true}:{}),[`flags.${ID}.mechanics`]:{native:true}});
 const specialId=special.system.activities.contents[0]?.id??'nfSteedSpecial01',type=identity.type==='celestial'?'heal':identity.type==='fiend'?'save':'utility',activity=nativeActivity(type,specialId,'bonus',identity.type==='celestial'?5:60);
 if(type==='heal')activity.healing={number:2,denomination:8,bonus:String(level),types:['healing'],custom:{enabled:false},scaling:{mode:''}};
 else if(type==='save'){activity.save={ability:['wis'],dc:{calculation:'',formula:String(dc)}};activity.damage={parts:[],onSave:'none'};}
 else activity.target={override:true,affects:{type:'self'},prompt:false};
 await special.update({'system.activities':{[specialId]:activity},'system.uses':{max:'1',spent:0,recovery:[{period:'lr',type:'recoverAll'}]},[`flags.${ID}.mechanics`]:type==='save'?{native:true,seeTarget:true,steedGlare:true,saveEffect:{status:'frightened',expiry:'sourceNextEnd',seconds:12,replaceNative:true}}:type==='utility'?{native:true,steedStep:true}:{native:true}});
 await token.actor.update({'system.details.type.value':identity.type,[`flags.${ID}.steed`]:{owner:a.actor.uuid,edition:'2024',level,source,creatureType:identity.type},'system.attributes.hp.value':token.actor.system.attributes.hp.max});
 return identity.type;
}
export async function finishSteedSummon(a,tx,effect,tokens){
 const edition=steedEdition(a.item);if(!edition)return;
 if(tokens.length!==1||!tx.steed)throw Error('Одновременно призывается один связанный скакун.');
 const token=tokens[0],rule=effect.getFlag(ID,'recipe').summon,source=rule.tokens[0].source;let creatureType=tx.steed.creatureType;
 if(edition==='2024')creatureType=await configureModernSteed(a,tx,token,source);
 else await token.actor.update({'system.abilities.int.value':Math.max(6,token.actor.system.abilities.int.value),'system.details.type.value':creatureType,'system.traits.languages.value':[tx.steed.language],[`flags.${ID}.steed`]:{owner:a.actor.uuid,edition,source,creatureType}});
 await effect.update({[`flags.${ID}.steed`]:{...tx.steed,creatureType,token:token.id,source:a.uuid,intrinsicItems:token.actor.items.map(i=>i.id)}});
 if(edition==='2014')await a.actor.createEmbeddedDocuments('Item',[{name:'Скакун · связь и команды',img:a.item.img,type:'feat',system:{identifier:'native-flow-steed-control',activities:{nfSteedControl01:{...nativeActivity('utility','nfSteedControl01','special'),consumption:{spellSlot:false,targets:[]},target:{affects:{type:'self'}}}}},flags:{[ID]:{mechanics:{steedControl:true,cost:'special'},grantedByEffect:effect.uuid},dnd5e:{dependentOn:effect.uuid}}}]);
 await recordManagedSummon(token);
}
/** Legacy dismissal preserves the bond, but returning still requires casting. */
export async function useSteedControl(tx,a,{choose,recordAction}){
 if(!a.item.getFlag(ID,'mechanics')?.steedControl)return false;
 const bond=steedBond(a.actor);if(!bond||bond.edition!=='2014')throw Error('Связь со скакуном недоступна.');
 const rows=[...(bond.token?[{id:'dismiss',name:'Отпустить скакуна до следующего призыва · действие'}]:[]),{id:'release',name:'Освободить дух и разорвать связь · действие'}],choice=await choose(tx,'steed:command',a.actor,'Связь со скакуном',rows);
 if(!choice)return true;if(!rows.some(r=>r.id===choice)||!canSpend(a.actor,'action'))throw Error('Команда скакуну недоступна.');
 await spend(a.actor,'action');recordAction(tx,a.actor,'action');
 if(choice==='dismiss')await setManagedSummonPocket(bond.effect,bond.record.token._id,{pocket:true});else await bond.effect.delete();
 await syncManagedSummons();tx.results.push({name:a.actor.name,outcome:rows.find(r=>r.id===choice).name});return true;
}
/** Physical gear is dropped, not destroyed with a 2024 spirit. Reuse the same
 * recoverable inventory marker as Disarm; do not edit the shared Actor template. */
export async function dropSteedGear(effect){
 const bond=effect.getFlag(ID,'steed');if(bond?.edition!=='2024')return;
 const rule=effect.getFlag(ID,'recipe')?.summon,record=rule?.tokens[0],scene=game.scenes.get(rule?.scene),token=scene?.tokens.get(record?.token._id);if(!token)return;
 const gear=token.actor.items.filter(i=>['weapon','equipment','consumable','tool','loot','container'].includes(i.type)&&!bond.intrinsicItems.includes(i.id));if(!gear.length)return;
 const idMap=new Map(gear.map(i=>[i.id,foundry.utils.randomID()])),data=gear.map(i=>{const d=i.toObject();d._id=idMap.get(i.id);delete d._stats;if(Object.hasOwn(d.system,'equipped'))d.system.equipped=false;if(d.system.container)d.system.container=idMap.get(d.system.container)??null;d.flags??={};d.flags[ID]??={};d.flags[ID].dropped={scene:scene.id,x:token.x,y:token.y,elevation:token.elevation};return d;});
 await effect.parent.createEmbeddedDocuments('Item',data,{keepId:true});await token.actor.deleteEmbeddedDocuments('Item',gear.map(i=>i.id));await recordManagedSummon(token);
}
export async function expireSteed(effect){
 const bond=effect.getFlag(ID,'steed');if(!bond)return false;
 const rule=effect.getFlag(ID,'recipe')?.summon,record=rule?.tokens[0],token=game.scenes.get(rule?.scene)?.tokens.get(record?.token._id);
 const died=bond.edition==='2024'&&effect.parent.statuses.has('dead'),zero=token?.actor.system.attributes.hp.value<=0;
 if(!died&&!zero)return false;if(bond.edition==='2024'){await dropSteedGear(effect);await effect.delete();return true;}return false;
}
export async function steedLifeBond(a,target,before){
 if(!castsSpell(a)||Number(a.getRollData({deterministic:true}).item.level)<1)return;
 const amount=target.actor.system.attributes.hp.value-before.value;if(amount<=0)return;
 const bond=steedBond(target.actor),caster=tokenOf(target.actor);if(bond?.edition!=='2024'||!bond.token||bond.token.parent.id!==caster?.parent.id||distanceAt(caster,bond.token)>convertRange(5)+.01||bond.actor.system.attributes.hp.value<=0)return;
 await bond.actor.applyDamage([{value:amount,type:'healing',properties:new Set()}],{nativeFlowSteedLifeBond:true,nativeFlowMortalityManaged:true});await recordManagedSummon(bond.token);
}
export async function shareSteedSpell(tx,a,targets,{choose}){
 if(!castsSpell(a)||targets.length!==1||targets[0].actor.uuid!==a.actor.uuid||a.target.template.type)return targets;
 const bond=steedBond(a.actor);if(bond?.edition!=='2014'||!bond.token||mountFor(a.actor)?.uuid!==bond.token.uuid)return targets;
 const before=fingerprint(capture(tx.scope)),clock=turn(),selected=await choose(tx,'steed:share:'+a.id,a.actor,'Заклинание на себя и скакуна',[{id:bond.token.uuid,name:bond.token.name,img:bond.token.texture.src}]);
 if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const e=Error('Участники изменились во время выбора общего заклинания.');e.nativeFlowConflict=true;throw e;}
 return selected===bond.token.uuid?[...targets,bond.token]:targets;
}
export async function useSteedStep(tx,a,{move}){
 if(!a.item.getFlag(ID,'mechanics')?.steedStep)return false;
 const token=tokenOf(a.actor),rider=riderFor(token);if(!a.actor.getFlag(ID,'steed')||!token)throw Error('Потусторонний скакун недоступен.');
 if(tx.position){tx.destinations??={};tx.destinations['steed:step']=tx.position;}
 await wildTeleport(tx,'steed:step',a.actor,60,{see:false,ignoreTokens:rider?[rider.token.id]:[],move:(token,path,options)=>move(token,path,options,tx)});
 await recordManagedSummon(token);tx.results.push({name:a.actor.name,outcome:'Фейский шаг',rider:rider?.actor.name});return true;
}
