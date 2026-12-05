import {ID} from './rules.mjs';
import {capture,fingerprint,turn,combatFor,deleteEffects,canSpend} from './state.mjs';
import {rpc,owner} from './transport.mjs';
import {visible} from './conditions.mjs';
import {isWizardSpell} from './library.mjs';
import {adaptPhantasmalCreatures} from './wizard-illusion.mjs';

const sources={
 jdVNEQRZkxjwWiJW:{kind:'improvedIllusions',edition:'2024',level:3},
 gq3Le9L5HnFU1rlu:{kind:'improvedMinorIllusion',edition:'2014',level:2},
 dKSvky7jvIL5AZaK:{kind:'thirdEye',edition:'2014',level:10},
 '6aVvq1c8MJ4p6D2O':{kind:'thirdEye',edition:'2024',level:10},
 UkBshAFtlEGe7YBK:{kind:'sculpt',edition:'2024',level:6},
 '6VBXkjjBgjSpNElh':{kind:'sculpt',edition:'2014',level:2},
 '65k9P5B8fBMbAJju':{kind:'potent',edition:'2024',level:3},
 evEWCpE5MYgr5RRW:{kind:'potent',edition:'2014',level:6},
 Jh0RqVznenhCOzw8:{kind:'ward',edition:'2014',level:2},
 SngJakd2zWZ9Oa6a:{kind:'ward',edition:'2024',level:3},
 WVBqFYjyxuyfIayx:{kind:'projectedWard',edition:'2014',level:6},
 '4U8edHwSw1QMEtvQ':{kind:'projectedWard',edition:'2024',level:6},
 pnmLEYYj3asliYSc:{kind:'expertDivination',edition:'2014',level:6},
 CdxxjZv6s2liqZ3r:{kind:'expertDivination',edition:'2024',level:6},
 x5VVeRce9s1Vecy6:{kind:'illusorySelf',edition:'2014',level:10},
 A2zaUlfEQa5Q2pui:{kind:'illusorySelf',edition:'2024',level:10},
 VUtSLeCzFubGXmGx:{kind:'overchannel',edition:'2014',level:14},
 N5JBxxaDBPtdHTQV:{kind:'overchannel',edition:'2024',level:14}
};
const sourceId=item=>(item?._stats?.compendiumSource??item?.flags?.dnd5e?.sourceId??item?.flags?.[ID]?.laaruSource??(item?.pack?item.uuid:''))?.split('.').at(-1);
export const wizardCombatKind=item=>sources[sourceId(item)]??null;
const feature=(actor,kind)=>actor.items.find(i=>{
 const rule=wizardCombatKind(i);return rule?.kind===kind&&rule.edition===i.system.source.rules&&!i.getFlag(ID,'formStored')&&Number(actor.classes?.wizard?.system.levels)>=rule.level;
});
export function adaptWizardCombat(source){
 adaptPhantasmalCreatures(source);
 if(['tVkOKnYPKNHRlHdH','phbsplSeeInvisib'].includes(sourceId(source))){
  source.flags??={};source.flags[ID]??={};source.flags[ID].mechanics={...source.flags[ID].mechanics,effect:{seeInvisible:true,etherealSight:true,seconds:3600,replaceNative:true}};
 }
 const rule=wizardCombatKind(source);if(!rule||source.system.source?.rules!==rule.edition)return;
 source.flags??={};source.flags[ID]??={};source.flags[ID].mechanics={...source.flags[ID].mechanics,native:true};
 if(rule.kind==='thirdEye'&&source.flags[ID].wizardEyeAdapter!==1){
  const id=rule.edition==='2014'?'dnd5eactivity000':'N35S6xQNqFzWyzZB';source.system.activities??={};
  if(rule.edition==='2024')for(const key of ['Fp0mI4oJmQKS09cs','MVp4NlVXWhUvwzNq'])delete source.system.activities[key];
  source.system.activities[id]={_id:id,name:source.name,type:'utility',activation:{type:rule.edition==='2014'?'action':'bonus'},consumption:{targets:[{type:'itemUses',target:'',value:'1',scaling:{}}],spellSlot:false},range:{units:'self'},target:{affects:{type:'self'},prompt:false},duration:{units:'perm',concentration:false},effects:[],flags:{[ID]:{wizardEye:true}}};
  const known=new Set(rule.edition==='2014'?['kgXlR5R0U05jLa4X','mCcdSTTgcUkTs7U2','MvVGhwFde7xzbt2T']:['4bYNBRRFWW0Q3xz9','B0exUoU8Q0PwJPkR','y6XP3zTJZ1a73BhE']);
  source.effects=(source.effects??[]).filter(e=>!known.has(e._id));
  source.flags[ID].wizardEyeAdapter=1;
 }
 if(rule.kind==='overchannel'&&rule.edition==='2014'){
  // The feature has unlimited later uses with increasing backlash, not one
  // spendable use. Its two authored activities cannot express that cast trigger.
  source.system.activities??={};for(const id of ['dnd5eactivity000','dnd5eactivity200'])delete source.system.activities[id];
 }
 if(rule.kind==='illusorySelf'){
  const id=rule.edition==='2014'?'dnd5eactivity000':'gU9qwAalanTQ483t';
  Object.assign(source.flags[ID].mechanics,{trigger:rule.edition==='2014'?'beforeAttack':'incomingHit',cost:'reaction',activityId:id,forceMiss:true,wizardIllusorySelf:true});
  source.system.activities??={};
  source.system.activities[id]??={_id:id,name:source.name,type:'utility',activation:{type:'reaction'},range:{units:'self'},target:{affects:{type:'self'},prompt:false}};
  source.system.activities[id].consumption={spellSlot:false,targets:[{type:'itemUses',target:'',value:'1',scaling:{}}]};
  if(rule.edition==='2024'){
   // Remove only the two malformed duplicate entries in this exact source.
   for(const key of ['undefined','dnd5eactivity000'])if(!source.system.activities[key]?.type)delete source.system.activities[key];
   // Keep the consumption selected for this cast when native Item.clone runs
   // adapters again. Reinitializing this action would erase the chosen slot.
   if(!source.system.activities.Hjh79rz24DS5vZ5b?.flags?.[ID]?.wizardSelfRecharge)source.system.activities.Hjh79rz24DS5vZ5b={_id:'Hjh79rz24DS5vZ5b',name:'Восстановить иллюзорного двойника',type:'utility',activation:{type:'special'},consumption:{targets:[],spellSlot:false},range:{units:'self'},target:{affects:{type:'self'},prompt:false},flags:{[ID]:{wizardSelfRecharge:true}}};
   source.system.activities.Hjh79rz24DS5vZ5b.flags[ID].independentActivity=true;
  }
 }
 if(rule.kind==='ward'){
  source.flags[ID].mechanics.passive='arcaneWard';source.system.activities??={};
  // The legacy source's use counter describes creating a passive ward, not an action.
  if(rule.edition==='2014'&&source.system.activities.dnd5eactivity000?.type==='utility')delete source.system.activities.dnd5eactivity000;
  if(rule.edition==='2024')source.system.activities.nfWardRecharge01??={_id:'nfWardRecharge01',name:'Восстановить волшебный щит',type:'utility',activation:{type:'bonus'},consumption:{targets:[],spellSlot:false},range:{units:'self',override:true},target:{override:true,affects:{type:'self'}},flags:{[ID]:{wizardWardRecharge:true}}};
 }
 if(rule.kind==='projectedWard'){
  Object.assign(source.flags[ID].mechanics,{trigger:'wardDamage'+rule.edition,cost:'reaction',activity:'utility',protectOthers:true,protectAny:true,defenderRange:30,seeDefender:true,projectedWard:true});source.system.activities??={};
  const id=source.system.activities.dnd5eactivity000?'dnd5eactivity000':'nfProjectedWard0';
  source.system.activities[id]??={_id:id,name:source.name,type:'utility',activation:{type:'reaction'},range:{units:'self',override:true},target:{override:true,affects:{type:'self'}}};
  source.system.activities[id].consumption={targets:[],spellSlot:false};
 }
}
export const wizardWardFeature=actor=>feature(actor,'ward');
export const canUseIllusorySelf=item=>feature(item.actor,'illusorySelf')?.uuid===item.uuid;
export const canProjectWard=item=>!!feature(item.actor,'projectedWard')&&!!wizardWardFeature(item.actor)&&item.actor.getFlag(ID,'arcaneWard')?.active&&item.actor.getFlag(ID,'arcaneWard').value>0;
export const wardDamageTotal=damages=>Math.max(0,Math.trunc(damages.filter(d=>CONFIG.DND5E.damageTypes[d.type]).reduce((n,d)=>n+d.value,0)));
export function subtractWardDamage(damages,amount){return damages.map(d=>{if(!CONFIG.DND5E.damageTypes[d.type]||d.value<=0)return d;const used=Math.min(d.value,amount);amount-=used;return {...d,value:d.value-used};});}
export function validateWizardCombat(a){
 if(a.item.getFlag(ID,'wizardEyeSpell')){
  const effect=fromUuidSync(a.item.getFlag(ID,'grantedByEffect'),{strict:false});
  if(!effect?.active||effect.duration?.expired||!feature(a.actor,'thirdEye'))throw Error('Третий глаз больше не позволяет применять это заклинание без ячейки.');
 }
 if(a.flags?.[ID]?.wizardEye&&!feature(a.actor,'thirdEye'))throw Error('Для Третьего глаза нужны 10 уровней волшебника.');
 if(a.flags?.[ID]?.wizardSelfRecharge){
  if(!canUseIllusorySelf(a.item)||wizardCombatKind(a.item).edition!=='2024')throw Error('Для этой способности нужны 10 уровней волшебника 2024.');
  if(a.item.system.uses.spent<1)throw Error('Использование иллюзорного двойника уже доступно. Ячейка не потрачена.');
  return;
 }
 if(wizardCombatKind(a.item)?.kind==='illusorySelf')throw Error('Иллюзорный двойник выбирается в окне реакции на атаку.');
 if(!a.flags?.[ID]?.wizardWardRecharge)return;
 if(!wizardWardFeature(a.actor)||!a.actor.getFlag(ID,'arcaneWard')?.active)throw Error('Сначала создайте волшебный щит заклинанием Ограждения с ячейкой.');
}
export async function prepareWardRecharge(tx,a,usage,{choose}){
 const self=!!a.flags?.[ID]?.wizardSelfRecharge;if(!self&&!a.flags?.[ID]?.wizardWardRecharge)return null;validateWizardCombat(a);
 const choices=Object.entries(a.actor.system.spells).filter(([id,s])=>(/^spell[1-9]$/.test(id)||id==='pact')&&s.value>0&&Number(s.level??id.slice(5))>=(self?2:1)).map(([id,s])=>({id,name:`Ячейка ${s.level??id.slice(5)}-го уровня`,detail:self?'Восстановить одно использование':`Восстановить ${2*Number(s.level??id.slice(5))} хитов щита`}));
 const before=fingerprint(capture(tx.scope)),clock=turn(),id=await choose(tx,self?'illusorySelf:recharge':'ward:recharge',a.actor,self?'Восстановить иллюзорного двойника':'Восстановить волшебный щит',choices);
 if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const error=Error('Участники или ход изменились во время выбора ячейки.');error.nativeFlowConflict=true;throw error;}
 if(!choices.some(o=>o.id===id))throw Error('Восстановление отменено. Ячейка не потрачена.');
 tx.wardRecharge=2*Number(a.actor.system.spells[id].level??id.slice(5));
 const activity=a.item.clone({[`system.activities.${a.id}.consumption`]:{spellSlot:false,targets:[{type:'attribute',target:'spells.'+id+'.value',value:'1',scaling:{}}]}},{keepId:true}).system.activities.get(a.id);
 return {activity,usage:{...usage,consume:{action:false,spellSlot:false,resources:true}}};
}
export async function finishWardRecharge(tx,a){
 if(a.flags?.[ID]?.wizardSelfRecharge){validateWizardCombat(a);await a.item.update({'system.uses.spent':Math.max(0,a.item.system.uses.spent-1)});tx.results.push({name:a.actor.name,outcome:'Использование иллюзорного двойника восстановлено'});return true;}
 if(!a.flags?.[ID]?.wizardWardRecharge)return false;
 validateWizardCombat(a);const ward=a.actor.getFlag(ID,'arcaneWard'),value=Math.min(ward.max,ward.value+tx.wardRecharge);
 await a.actor.setFlag(ID,'arcaneWard',{...ward,value});tx.results.push({name:a.actor.name,outcome:`Волшебный щит: ${value} / ${ward.max}`});return true;
}

/** Use the native cast receipt, including an upcast or Pact slot. The regained
 * slot is a lower level, existing, expended slot; free/ritual/item casts do not
 * qualify. Ready runs casting triggers when held, not again on release. */
export async function recoverDivinationSlot(tx,a,key,receipt,{choose}){
 const f=feature(a.actor,'expertDivination');
 if(!f||a.item.type!=='spell'||a.item.system.school!=='div'||!receipt?.length)return;
 const level=Number(a.item.system.level)+Number(a.item.getFlag('dnd5e','scaling')??0);if(level<2)return;
 const choices=Object.entries(a.actor.system.spells).filter(([id,s])=>(/^spell[1-9]$/.test(id)||id==='pact')&&Number(s.level??id.slice(5))<level&&Number(s.level??id.slice(5))<=5&&s.max>0&&s.value<s.max).map(([id,s])=>({id,name:`Ячейка ${s.level??id.slice(5)}-го уровня`,detail:`${s.value} / ${s.max}`}));if(!choices.length)return;
 const before=fingerprint(capture(tx.scope)),clock=turn(),id=await choose(tx,'expertDivination:'+key,a.actor,f.name,choices);
 if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const error=Error('Участники или ход изменились во время восстановления ячейки.');error.nativeFlowConflict=true;throw error;}
 if(id==null)return;if(!choices.some(o=>o.id===id))throw Error('Выберите потраченную ячейку ниже уровня сотворённого заклинания, не выше 5-го.');
 const slot=a.actor.system.spells[id];await a.actor.update({['system.spells.'+id+'.value']:Math.min(slot.max,slot.value+1)});tx.results.push({name:a.actor.name,outcome:f.name+' · восстановлена ячейка '+Number(slot.level??id.slice(5))+'-го уровня'});
}

const castTurn=actor=>{const combat=combatFor(actor);return combat?`${combat.id}:${combat.round}:${combat.turn}`:`time:${Math.floor(game.time.worldTime/6)}`;};
export const maximizesWizardSpell=a=>{const rule=a.item.getFlag(ID,'wizardOverchannel');return !!rule&&(rule.edition==='2014'||rule.turn===castTurn(a.actor));};
export async function prepareOverchannel(tx,a,key,receipt,{choose}){
 const f=feature(a.actor,'overchannel'),level=Number(a.item.system.level)+Number(a.item.getFlag('dnd5e','scaling')??0);
 if(!f||!isWizardSpell(a.item)||level<1||level>5||a.item.getFlag(ID,'spellObjectAttack')||a.item.getFlag(ID,'spellAreaEffect')||a.item.getFlag(ID,'readyRelease'))return;
 const edition=wizardCombatKind(f).edition;if(edition==='2024'&&!receipt?.length)return;
 if(!a.item.system.activities.some(x=>x.getDamageConfig?.().rolls?.some(r=>!['healing','temphp'].includes(r.options?.type))))return;
 tx.overchannel??={};if(tx.overchannel[key])return;
 const count=Number(a.actor.getFlag(ID,'overchannelUses'))||0,before=fingerprint(capture(tx.scope)),clock=turn();
 const id=await choose(tx,'overchannel:'+key,a.actor,f.name,[{id:f.uuid,name:f.name,img:f.img,detail:count?`Максимальный урон · себе ${(count+1)*level}d12 некротического урона`:'Максимальный урон · первое применение после долгого отдыха'}]);
 if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const error=Error('Участники или ход изменились во время выбора перегрузки.');error.nativeFlowConflict=true;throw error;}
 if(id==null)return;if(id!==f.uuid)throw Error('Недопустимый выбор перегрузки.');
 const rule={edition,turn:castTurn(a.actor),count:count+1,level,source:f.uuid};tx.overchannel[key]=rule;
 // This is the consumed/recorded activity clone. Areas and spell projections
 // already snapshot its Item, so lasting legacy damage keeps the same choice.
 a.item.updateSource({[`flags.${ID}.wizardOverchannel`]:rule});
 await a.actor.setFlag(ID,'overchannelUses',count+1);
}
export async function settleOverchannel(tx,a,key,{roll,applyDamage}){
 const rule=tx.overchannel?.[key];if(!rule||rule.settled)return;rule.settled=true;
 tx.results.push({name:a.actor.name,outcome:'Перегрузка · максимальный урон заклинания'});
 if(rule.count<2)return;
 const target=canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid);if(!target)throw Error('Не найден токен для урона перегрузки.');
 const rolls=await roll(tx,'damage:overchannel:'+key,{actor:a.actor.uuid,kind:'formula',formula:`${rule.count*rule.level}d12`,type:'necrotic',label:'Перегрузка · урон заклинателю'});
 const result=await applyDamage(tx,'overchannel:'+key,a,target,rolls.map(r=>({value:r.total,type:'necrotic',properties:new Set()})),{ignore:{immunity:true,resistance:true}});
 tx.results.push({name:a.actor.name,token:target.uuid,outcome:'Урон перегрузки',...result});
}
/** Legacy Ward has its own hit points: saving-throw damage is absorbed before
 * the wizard's resistances/immunities and other personal damage reductions.
 * Native 2024 Ward continues through the existing post-resistance path. */
export async function absorbLegacyWard(actor,damages,multiplier){
 const ward=actor.getFlag(ID,'arcaneWard'),f=wizardWardFeature(actor);
 if(!ward?.active||ward.value<=0||!f||wizardCombatKind(f).edition!=='2014')return {damages,multiplier,absorbed:0};
 const scaled=damages.map(d=>({...d,value:d.value*multiplier})),amount=Math.max(0,Math.trunc(scaled.filter(d=>CONFIG.DND5E.damageTypes[d.type]).reduce((n,d)=>n+d.value,0))),absorbed=Math.min(ward.value,amount);let remaining=absorbed;
 if(!absorbed)return {damages,multiplier,absorbed:0};
 for(const d of scaled){if(!CONFIG.DND5E.damageTypes[d.type]||d.value<=0)continue;const used=Math.min(d.value,remaining);d.value-=used;remaining-=used;}
 await actor.setFlag(ID,'arcaneWard',{...ward,value:ward.value-absorbed});return {damages:scaled,multiplier:1,absorbed};
}
export function potentCantrip(a,{miss=false}={}){
 if(a.item.type!=='spell'||a.item.system.level!==0||a.item.getFlag(ID,'storedSpell'))return false;
 const f=feature(a.actor,'potent');return !!f&&(!miss||wizardCombatKind(f).edition==='2024');
}
/** Use the existing owner choice and transaction journal. Only chosen visible
 * creatures get automatic saves; an attack roll or damage without a save is
 * unaffected, including later Wall of Fire damage. */
export async function prepareSculpt(tx,a,targets,{choose,visibleTargets}){
 const f=feature(a.actor,'sculpt');
 if(!f||a.item.type!=='spell'||a.item.system.school!=='evo'||a.item.getFlag(ID,'storedSpell')||!a.item.system.activities.some(x=>x.type==='save'))return;
 tx.sculpted??={};if(Object.hasOwn(tx.sculpted,a.item.uuid))return;
 const source=a.getUsageToken()??canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid),candidates=targets.filter(t=>t.actor?.uuid!==a.actor.uuid&&(visibleTargets?visibleTargets.has(t.uuid):source&&visible(source,t))),selected=[];
 const maximum=1+Number(a.item.system.level)+Number(a.item.getFlag('dnd5e','scaling')??0);
 for(let n=0;n<maximum;n++){
  const choices=candidates.filter(t=>!selected.includes(t.uuid)).map(t=>({id:t.uuid,name:t.name,img:t.texture.src}));if(!choices.length)break;
  if(selected.length)choices.push({id:'done',name:'Оставить выбранных'});
  const before=fingerprint(capture(tx.scope)),clock=turn(),id=await choose(tx,`sculpt:${a.item.uuid}:${n}`,a.actor,`${f.name} · до ${maximum} существ`,choices);
  if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const error=Error('Участники или ход изменились во время выбора защищённых существ.');error.nativeFlowConflict=true;throw error;}
  if(id==null||id==='done')break;
  if(!candidates.some(t=>t.uuid===id)||selected.includes(id))throw Error('Недопустимый выбор для построения заклинаний.');selected.push(id);
 }
 tx.sculpted[a.item.uuid]=selected;
}
export function sculptSave(tx,a,target){
 const area=a.item.getFlag(ID,'spellAreaEffect'),stored=area&&fromUuidSync(area,{strict:false})?.getFlag(ID,'recipe')?.area?.sculpted;
 return (stored??tx.sculpted?.[a.item.uuid]??[]).includes(target.uuid);
}

/** Native feature uses and action costs remain on the original owned Item.
 * Choose the benefit before consuming; a cancelled choice spends nothing. */
export async function prepareWizardEye(tx,a,usage,{choose}){
 if(!a.flags?.[ID]?.wizardEye)return null;validateWizardCombat(a);
 const edition=wizardCombatKind(a.item).edition,choices=[{id:'darkvision',name:edition==='2014'?'Тёмное зрение · 60 футов':'Тёмное зрение · 120 футов'},{id:'read',name:'Чтение на любых языках'},{id:'invisible',name:edition==='2014'?'Видение невидимого · 10 футов':'Видение невидимого · заклинание без ячейки'},...(edition==='2014'?[{id:'ethereal',name:'Эфирное зрение · 60 футов'}]:[])];
 const before=fingerprint(capture(tx.scope)),clock=turn(),choice=await choose(tx,'wizard:third-eye',a.actor,a.item.name,choices.map(c=>({...c,img:a.item.img})));
 if(before!==fingerprint(capture(tx.scope))||clock!==turn()){const error=Error('Персонаж изменился во время выбора Третьего глаза.');error.nativeFlowConflict=true;throw error;}
 if(choice==null)throw Error('Выбор Третьего глаза отменён.');if(!choices.some(c=>c.id===choice))throw Error('Недопустимый эффект Третьего глаза.');
 return {activity:a.item.clone({[`system.activities.${a.id}.flags.${ID}.wizardEyeChoice`]:choice},{keepId:true}).system.activities.get(a.id),usage};
}
export async function finishWizardEye(tx,a,{applyEffects}){
 if(!a.flags?.[ID]?.wizardEye)return false;const choice=a.flags[ID].wizardEyeChoice,edition=wizardCombatKind(a.item).edition;
 if(!choice)throw Error('Не выбран эффект Третьего глаза.');
 const extra={replaceNative:true,thirdEye:{edition,choice},endOnSourceIncapacitated:edition==='2014',seconds:null,...(choice==='darkvision'?{senses:{darkvision:edition==='2014'?60:120}}:choice==='read'?{readAllLanguages:true}:choice==='invisible'&&edition==='2014'?{seeInvisible:10}:choice==='ethereal'?{etherealSight:60}:{})};
 const [uuid]=await applyEffects(a,tx,[a.actor],{extra});const effect=fromUuidSync(uuid);
 const label=choice==='read'?'Читает на любых языках':choice==='ethereal'?'Видит Эфирный план · 60 футов':choice==='darkvision'?`Тёмное зрение · ${edition==='2014'?60:120} футов`:edition==='2014'?'Видит невидимое · 10 футов':'Видение невидимого · доступно без ячейки';
 await effect.update({name:a.item.name+' · '+label,duration:{value:null,units:'',expiry:null}});
 if(choice==='invisible'&&edition==='2024'){
  const spell=await fromUuid('Compendium.fifthpendium.spells.Item.phbsplSeeInvisib');if(!spell)throw Error('В источнике Третьего глаза не найдено Видение невидимого.');
  const data=game.items.fromCompendium(spell);data.name=spell.name+' · Третий глаз';data.system.sourceItem='class:wizard';data.system.method='atwill';data.system.prepared=2;data.system.uses={max:'',spent:0,recovery:[]};
  data.flags??={};data.flags[ID]={...data.flags[ID],grantedByEffect:effect.uuid,wizardEyeSpell:true};data.flags.dnd5e={...data.flags.dnd5e,dependentOn:effect.uuid};
  for(const activity of Object.values(data.system.activities??{}))activity.consumption={...activity.consumption,spellSlot:false,targets:[]};
  await a.actor.createEmbeddedDocuments('Item',[data]);
 }
 tx.results.push({name:a.actor.name,outcome:label+' · до отдыха'+(edition==='2014'?' или недееспособности':'')});return true;
}
export async function endWizardEyeAtRest(actor){
 const effects=actor.effects.filter(e=>e.getFlag(ID,'recipe')?.thirdEye);if(effects.length)await deleteEffects(actor,effects.map(e=>e.id));
}


/** Illusion school rules use native spell metadata for every spell, including
 * multiclass spells. The source Item stays unchanged; held/recorded casts keep
 * the properties they had when cast, without doubling the range on replay. */
export function wizardIllusionPatch(a,patch){
 if(a.item.type!=='spell'||a.item.getFlag(ID,'storedSpell')||a.item.system.school!=='ill'||!feature(a.actor,'improvedIllusions')||a.item.getFlag(ID,'wizardIllusionsApplied'))return;
 patch[`flags.${ID}.wizardIllusionsApplied`]=true;
 patch['system.properties']=[...a.item.system.properties].filter(p=>p!=='vocal');
 const boosted=range=>{const units=range?.units,value=Number(range?.value),conversion=CONFIG.DND5E.movementUnits[units]?.conversion;if(!conversion||!['ft','mi','m','km'].includes(units)||!Number.isFinite(value)||value*conversion<10)return null;return {...(range.toObject?.()??range),value:String(value+60/conversion)};};
 const range=boosted(a.item.system.range);if(range)patch['system.range']=range;
 for(const activity of a.item.system.activities){const range=boosted(activity.range);if(range)patch[`system.activities.${activity.id}.range`]={...range,override:true};}
}
export function wizardIllusionActivity(a){const patch={};wizardIllusionPatch(a,patch);return Object.keys(patch).length?a.item.clone(patch,{keepId:true}).system.activities.get(a.id):a;}
const minorIllusion=a=>a.item.type==='spell'&&['phbsplMinorIllus','4rjhJZz5ob7yJX7T'].includes(sourceId(a.item))&&!a.item.getFlag(ID,'storedSpell');
export const wizardMinorBonus=a=>minorIllusion(a)&&!!feature(a.actor,'improvedIllusions');
export function wizardMinorActivity(a,cost){return cost==='bonus'&&wizardMinorBonus(a)?a.item.clone({[`system.activities.${a.id}.activation`]:{type:'bonus',override:true}},{keepId:true}).system.activities.get(a.id):a;}
export async function draftWizardIllusion(a,options){
 if(!wizardMinorBonus(a)||options.ready||a.item.getFlag(ID,'readyRelease'))return null;
 let cost=options.activationOverride;if(cost)return {cost};
 const choices=[...(canSpend(a.actor,'bonus')?[{id:'bonus',name:'Бонусное действие · Улучшенные иллюзии'}]:[]),...(canSpend(a.actor,'action')?[{id:'action',name:'Действие'}]:[])];
 const before=fingerprint(capture([a.actor.uuid])),clock=turn();
 cost=choices.length===1?choices[0].id:game.user.isGM&&Object.hasOwn(options.decisions??{},'wizard:minor:action')?options.decisions['wizard:minor:action']:game.user.isGM&&options.decisions?.['*']==='skip'?'action':await rpc(owner(a.actor),'choose',{actor:a.actor.uuid,title:a.item.name+' · действие',choices});
 if(clock!==turn()||before!==fingerprint(capture([a.actor.uuid])))throw Error('Заклинатель изменился во время выбора действия.');
 if(cost==null||cost==='skip')return {cancelled:true};if(!choices.some(o=>o.id===cost))throw Error('Выберите доступное действие для Малой иллюзии.');return {cost};
}
