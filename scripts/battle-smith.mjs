import {ID} from './rules.mjs';
import {guardSnapshot,clone,actors,isRestoring,incapacitated,combatFor,canSpend,economy,turn,capture,fingerprint} from './state.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {visible} from './conditions.mjs';
import {recordManagedSummon} from './summons.mjs';
import {applyEffects} from './effects.mjs';

const sources={YROrMkiyeOcmew8D:'defender',t5wcntJkHXin2pDA:'ready',LeYUNL24vNGciSKT:'jolt','96YF2ooBOP8o3I8G':'improved'};
const sourceId=item=>(item?._stats?.compendiumSource??item?.flags?.dnd5e?.sourceId??item?.flags?.[ID]?.laaruSource)?.split('.').at(-1)??item?.id??item?._id;
export const battleSmithKind=item=>item?.system?.source?.rules==='2014'?sources[sourceId(item)]??null:null;
const level=a=>Number(a?.classes?.artificer?.system.levels)||0;
const feature=(a,kind)=>a?.items.find(i=>battleSmithKind(i)===kind&&!i.getFlag(ID,'formStored'));
const tokenOf=a=>canvas.scene?.tokens.find(t=>t.actor?.uuid===a?.uuid);
const record=a=>a?.getFlag(ID,'steelDefender');
export const steelOwner=a=>record(a)?.owner&&fromUuidSync(record(a).owner,{strict:false});
export const steelJoltFeature=actor=>level(actor)>=9?feature(actor,'jolt'):null;
export const steelStates=owner=>owner.effects.filter(e=>e.getFlag(ID,'steelDefender')).map(effect=>({effect,token:game.scenes.get(effect.getFlag(ID,'recipe')?.summon?.scene)?.tokens.get(effect.getFlag(ID,'steelDefender').token)})).filter(s=>s.token?.actor);
const tools=a=>a.itemTypes.tool.some(i=>i.system.type.baseItem==='smith'&&i.system.quantity>0&&!i.getFlag(ID,'dropped'));
const activeState=a=>steelStates(a).find(s=>!record(s.token.actor)?.replaced);
const attackFlag=a=>a.flags?.[ID]?.steelAttack;
const smithScope=a=>battleSmithKind(a.item)==='jolt'||!!feature(a.actor,'jolt')||!!steelOwner(a.actor);
export const battleSmithScope=a=>smithScope(a)||battleSmithKind(a.item)==='defender'?canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid):[];

/** Repairs are keyed to the installed source, preserving additional activities. */
export function adaptBattleSmithData(source){
 const kind=battleSmithKind(source);if(!kind)return;source.flags??={};source.flags[ID]??={};
 source.flags[ID].mechanics={...source.flags[ID].mechanics,native:true,battleSmith:kind,...(kind==='ready'?{weaponAbility:{ability:'int',requiresMagic:true}}:{}),...(kind==='jolt'?{trigger:'hit',cost:'special',once:'turn',rider:{weapon:true,magical:true},steelJolt:true,activityId:'dnd5eactivity000'}:{})};
 for(const a of Object.values(source.system.activities??{}))if(a.flags?.[ID]?.steelCommand||a.flags?.[ID]?.steelRevive)a.flags[ID].independentActivity=true;
 if(source.flags[ID].battleSmithAdapter===1)return;
 const as=source.system.activities??={};
 if(kind==='defender'){
  const a=as.dnd5eactivity000;if(a?.type==='summon'){
   a.flags??={};a.flags[ID]={...a.flags[ID],steelCreate:true};a.activation={...a.activation,type:'special'};a.consumption={...a.consumption,spellSlot:false,targets:[]};a.match={...a.match,attacks:false,disposition:true};
   a.visibility={...a.visibility,identifier:'artificer'};a.range={units:'ft',value:'5',override:true};a.target={override:true,affects:{type:'space',count:'1'}};
   for(const p of a.profiles??[])if(p.level.max===15)p.level.max=14;
  }
  const utility=(id,name,type,flag)=>({_id:id,name,type:'utility',activation:{type},consumption:{targets:[],spellSlot:false},range:{units:'self',override:true},target:{override:true,affects:{type:'self'}},flags:{[ID]:{[flag]:true,independentActivity:true}}});
  as.nfSteelCommand01??=utility('nfSteelCommand01','Стальной защитник · приказ','bonus','steelCommand');
  as.nfSteelRevive001??=utility('nfSteelRevive001','Стальной защитник · восстановить','action','steelRevive');
 }else if(kind==='jolt'){
  for(const a of Object.values(as))if(['dnd5eactivity000','dnd5eactivity300'].includes(a._id)){a.activation={...a.activation,type:'special'};a.consumption={...a.consumption,spellSlot:false};}
  if(as.dnd5eactivity000?.damage)as.dnd5eactivity000.damage.critical={...as.dnd5eactivity000.damage.critical,allow:true};
 }
 source.flags[ID].battleSmithAdapter=1;
}
export function validateBattleSmith(a,targets=[]){
 const flags=a.flags?.[ID]??{},owner=steelOwner(a.actor);
 if(battleSmithKind(a.item)==='jolt')throw Error('Магическую встряску добавляют после попадания оружием или защитником.');
 if(flags.steelCreate){if(level(a.actor)<3||!tools(a.actor))throw Error('Для создания защитника нужны 3-й уровень изобретателя и инструменты кузнеца.');if(combatFor(a.actor))throw Error('Стального защитника создают после долгого отдыха вне боя.');if(a.actor.getFlag(ID,'steelCreatedRest')===(a.actor.getFlag(ID,'steelRest')??0))throw Error('Нового защитника можно создать после следующего долгого отдыха.');}
 if(flags.steelCommand&&!activeState(a.actor)?.token.actor.system.attributes.hp.value)throw Error('Нет действующего стального защитника.');
 if(flags.steelRevive){const state=activeState(a.actor),corpse=state?.token.actor,dead=record(corpse)?.diedAt;if(!state||corpse.system.attributes.hp.value>0||dead==null||game.time.worldTime-dead>3600||record(corpse)?.reviveAt)throw Error('Восстановить можно своего защитника, погибшего не более часа назад.');if(!tools(a.actor)||state.token.parent.id!==canvas.scene.id||distanceAt(tokenOf(a.actor),state.token)>convertRange(5)+.01)throw Error('Нужны инструменты кузнеца и погибший защитник в пределах 5 футов.');}
 if(attackFlag(a)&&targets.some(t=>!visible(tokenOf(a.actor),t)))throw Error('Стальной защитник должен видеть цель удара.');
 if(flags.steelRepair&&targets.some(t=>t.actor.uuid!==a.actor.uuid&&t.actor.system.details.type?.value!=='construct'&&!t.actor.getFlag(ID,'physicalObject')))throw Error('Ремонт восстанавливает самого защитника, конструкцию или объект.');
 if((flags.steelRepair||sourceId(a.item)==='4fOGg3y64MprBu0o')&&targets.some(t=>record(t.actor)&&t.actor.system.attributes.hp.value<=0))throw Error('Погибшему защитнику требуется восстановление с ячейкой заклинания.');
 if(owner&&record(a.actor).replaced)throw Error('Этот защитник заменён новым и больше не действует.');
}
export async function prepareSteelUsage(tx,a,usage,{choose}){
 if(!a.flags?.[ID]?.steelRevive)return null;validateBattleSmith(a);
 const rows=Object.entries(a.actor.system.spells).filter(([key,s])=>(/^spell[1-9]$/.test(key)||key==='pact')&&s.value>0&&Number(s.level??key.slice(5))>=1).map(([id,s])=>({id,name:`Ячейка ${s.level??id.slice(5)}-го уровня`,detail:'Осталось '+s.value}));
 const before=guardSnapshot(tx),clock=turn(),selected=await choose(tx,'steel:revive-slot',a.actor,'Восстановить стального защитника',rows);if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const e=Error('Участники изменились во время выбора ячейки.');e.nativeFlowConflict=true;throw e;}if(!rows.some(r=>r.id===selected))throw Error('Восстановление отменено.');
 return {activity:a.item.clone({[`system.activities.${a.id}.consumption`]:{spellSlot:false,targets:[{type:'attribute',target:'spells.'+selected+'.value',value:'1',scaling:{}}]}},{keepId:true}).system.activities.get(a.id),usage:{...usage,consume:{action:false,spellSlot:false,resources:true}}};
}
export async function beginSteelSummon(a){
 if(!a.flags?.[ID]?.steelCreate)return;
 for(const s of steelStates(a.actor)){const r=record(s.token.actor);if(r?.replaced)continue;await s.token.actor.update({'system.attributes.hp.value':0,[`flags.${ID}.steelDefender`]:{...r,replaced:true,diedAt:game.time.worldTime}});await s.token.actor.toggleStatusEffect('dead',{active:true});await recordManagedSummon(s.token);}
}
export async function finishSteelSummon(a,_tx,effect,tokens){
 if(!a.flags?.[ID]?.steelCreate)return;
 for(const token of tokens){await effect.setFlag(ID,'steelDefender',{token:token.id});await token.actor.setFlag(ID,'steelDefender',{owner:a.actor.uuid,source:a.item.uuid});await configureSteelActor(token.actor,a.actor,{initial:true});await recordManagedSummon(token);}
 await a.actor.setFlag(ID,'steelCreatedRest',a.actor.getFlag(ID,'steelRest')??0);await syncSteelCombat();
}
/** Use native creature documents and IDs. Published PB-dependent fields missing
 * from the installed stat block are repaired once; mutable HP/uses stay native. */
async function configureSteelActor(actor,owner,{initial=false}={}){
 const r=record(actor),n=level(owner);if(n<3||!feature(owner,'defender'))return;const mod=owner.system.abilities.int.mod,pb=owner.system.attributes.prof,improved=n>=15&&!!feature(owner,'improved'),spellBonus=Roll.replaceFormulaData(owner.system.rolls?.attack?.msak?.bonus??'',owner.getRollData(),{missing:0}),stamp=JSON.stringify([n,mod,pb,improved,spellBonus]);if(r.stats===stamp&&!initial)return;
 const hp=actor.system.attributes.hp,max=Math.max(1,2+mod+5*n),updates={'system.attributes.ac.override':improved?17:15,'system.attributes.hp.max':max,'system.attributes.hp.value':initial?max:hp.value===0?0:Math.max(0,Math.min(max,hp.value+(max-hp.max))),'system.attributes.hp.formula':'','system.abilities.dex.proficient':1,'system.abilities.con.proficient':1,'system.skills.ath.value':1,'system.skills.prc.value':2,'system.attributes.hd.denomination':8,[`flags.dnd5e.summon.mod`]:mod,[`flags.${ID}.steelDefender`]:{...r,stats:stamp}};
 await actor.update(updates);
 for(const e of actor.effects){const changes=e.system.changes.map(c=>c.toObject?.()??clone(c));let changed=false;for(const c of changes){if(c.key==='system.attributes.prof'&&c.type==='override'&&Number(c.value)!==pb){c.value=pb;changed=true;}if(c.key==='system.attributes.hd.max'&&c.type==='add'&&Number(c.value)!==n){c.value=n;changed=true;}}if(changed)await e.update({'system.changes':changes});}
 const items=[];for(const item of actor.items){const id=item.id,a=item.system.activities?.contents[0];if(!a)continue;const base=`system.activities.${a.id}`;
  if(id==='9L8BEbcOwhhflygi'||item.getFlag(ID,'steelRend'))items.push({_id:id,[`flags.${ID}.steelRend`]:true,[`${base}.activation.type`]:'action',[`${base}.attack`]:{...(a.attack.toObject?.()??clone(a.attack)),flat:true,ability:'',bonus:[String(mod+pb),spellBonus].filter(Boolean).join(' + ')},[`${base}.damage`]:{includeBase:false,critical:{bonus:''},parts:[{number:1,denomination:8,bonus:String(pb),types:['force'],custom:{enabled:false},scaling:{mode:''}}]},[`${base}.flags.${ID}.steelAttack`]:true});
  if(id==='eeRZZU8LBzW9PbnM'||item.getFlag(ID,'steelRepair'))items.push({_id:id,[`flags.${ID}.steelRepair`]:true,'system.uses.max':'3','system.uses.recovery':[{period:'day',type:'recoverAll'}],[`${base}.range`]:{value:'5',units:'ft',override:true},[`${base}.target`]:{override:true,affects:{type:'creatureOrObject',count:'1'}},[`${base}.flags.${ID}.steelRepair`]:true});
  if(id==='9wsJIoNtBsHzsBqf'||item.getFlag(ID,'steelDeflect'))items.push({_id:id,[`flags.${ID}.steelDeflect`]:true,[`flags.${ID}.mechanics`]:{native:true,trigger:'beforeAttack',activityId:a.id,cost:'reaction',requiresAttack:true,attackerRange:5,seeAttacker:true,protectOthers:true,protectAny:true,excludeSelf:true,attackDisadvantage:true,steelDeflect:true},[`${base}.type`]:'utility',[`${base}.activation.type`]:'reaction'});
 }
 if(items.length)await actor.updateEmbeddedDocuments('Item',items);
}
export function steelActionAllowed(actor,cost,{dodge=false}={}){
 if(cost!=='action'||!combatFor(actor)||dodge)return true;const owner=steelOwner(actor);if(!owner||incapacitated(owner))return true;
 return actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.steelCommand);
}
export async function steelTurn(actor,combat,{common}){
 if(!steelOwner(actor)||incapacitated(actor)||incapacitated(steelOwner(actor))||actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.steelCommand))return;
 const source=fromUuidSync(record(actor).source,{strict:false}),a=source?.system.activities.contents[0];if(!a)return;
 await common({id:foundry.utils.randomID(),name:'Стальной защитник · Уклонение',scope:[actor.uuid]},actor,{kind:'dodge'});
 const budget=economy(actor);await actor.setFlag(ID,'budget',{...budget,combat:combat.id,action:1});
}
export async function resolveSteelUtility(tx,a,{roll,applyDamage}){
 const flags=a.flags?.[ID]??{};
 if(flags.steelCommand){validateBattleSmith(a);const s=activeState(a.actor);await applyEffects(a,tx,[s.token.actor],{extra:{steelCommand:true,expiry:'targetNextEnd',seconds:12,replaceNative:true}});tx.results.push({name:s.token.name,outcome:'Получен приказ · действие в собственный ход'});return true;}
 if(flags.steelRevive){validateBattleSmith(a);const s=activeState(a.actor);await s.token.actor.setFlag(ID,'steelDefender',{...record(s.token.actor),reviveAt:game.time.worldTime+60});await recordManagedSummon(s.token);tx.results.push({name:s.token.name,outcome:'Восстановление · вернётся с полными хитами через 1 минуту'});return true;}
 const targets=tx.targets?.map(uuid=>fromUuidSync(uuid,{strict:false}));
 if(sourceId(a.item)==='4fOGg3y64MprBu0o'&&targets?.length===1&&record(targets[0]?.actor)){validateBattleSmith(a,targets);const rs=await roll(tx,'damage:steel-mending',{actor:a.actor.uuid,kind:'formula',formula:'2d6',type:'healing',label:a.item.name}),result=await applyDamage(tx,'steel-mending',a,targets[0],rs.map(r=>({value:r.total,type:'healing',properties:new Set()})));tx.results.push({name:targets[0].name,outcome:'Починка защитника',...result});return true;}
 return false;
}
export async function battleSmithRest(actor,result){if(result.longRest&&feature(actor,'defender'))await actor.setFlag(ID,'steelRest',(actor.getFlag(ID,'steelRest')??0)+1);}
export async function syncSteelCombat(combat=game.combat){
 if(!combat||combat.scene?.id!==canvas.scene?.id)return;
 for(const token of canvas.scene.tokens){const owner=steelOwner(token.actor);if(!owner||record(token.actor).replaced)continue;const parent=combat.combatants.find(c=>c.actor?.uuid===owner.uuid&&!c.getFlag(ID,'extraTurn'));if(!parent)continue;const existing=combat.combatants.find(c=>c.tokenId===token.id),data={initiative:parent.initiative,[`flags.${ID}.steelDefenderOwner`]:owner.uuid};
  if(!existing)await combat.createEmbeddedDocuments('Combatant',[{tokenId:token.id,actorId:token.actorId,sceneId:canvas.scene.id,...data}]);else if(existing.initiative!==parent.initiative||existing.getFlag(ID,'steelDefenderOwner')!==owner.uuid)await existing.update(data,{turnEvents:false});
 }
}
export function orderSteelTurns(combat){
 for(const c of [...combat.turns]){const owner=c.getFlag(ID,'steelDefenderOwner');if(!owner)continue;const parent=combat.turns.find(t=>t.actor?.uuid===owner&&!t.getFlag(ID,'extraTurn'));if(!parent)continue;const from=combat.turns.indexOf(c);combat.turns.splice(from,1);combat.turns.splice(combat.turns.indexOf(parent)+1,0,c);}return combat.turns;
}
export async function reconcileSteel(){
 if(isRestoring())return;
 for(const owner of actors().filter(a=>!steelOwner(a)))for(const s of steelStates(owner)){
  const actor=s.token.actor,r=record(actor);if(!r)continue;
  if(!r.replaced)await configureSteelActor(actor,owner);
  if(owner.statuses.has('dead')&&actor.system.attributes.hp.value>0){await actor.update({'system.attributes.hp.value':0,[`flags.${ID}.steelDefender`]:{...record(actor),diedAt:game.time.worldTime,reviveAt:null}});await actor.toggleStatusEffect('dead',{active:true});}
  if(actor.system.attributes.hp.value<=0&&record(actor).diedAt==null)await actor.setFlag(ID,'steelDefender',{...record(actor),diedAt:game.time.worldTime});
  if(record(actor).reviveAt&&game.time.worldTime>=record(actor).reviveAt&&!owner.statuses.has('dead')&&!r.replaced){await actor.update({'system.attributes.hp.value':actor.system.attributes.hp.max,[`flags.${ID}.steelDefender`]:{...record(actor),diedAt:null,reviveAt:null}});for(const status of ['dead','unconscious'])if(actor.statuses.has(status))await actor.toggleStatusEffect(status,{active:false});}
 }
}
export async function steelDeflectDamage(tx,key,item,attacker,{roll,applyDamage}){
 const owner=steelOwner(item.actor),stats=record(item.actor)?.stats&&JSON.parse(record(item.actor).stats);if(!item.getFlag(ID,'steelDeflect')||!owner||!stats?.[3])return;
 const rs=await roll(tx,'damage:steel-deflect:'+key,{actor:item.actor.uuid,kind:'formula',formula:'1d4 + '+stats[1],type:'force',label:item.name});const result=await applyDamage(tx,'steel-deflect:'+key,item.system.activities.contents[0],attacker,rs.map(r=>({value:Math.max(0,r.total),type:'force',properties:new Set(['mgc'])})));tx.results.push({name:attacker.name,outcome:'Улучшенное отражение атаки',...result});
}
export async function resolveArcaneJolt(tx,key,item,a,target,attack,{choose,invoke,roll,applyDamage}){
 const owner=item.actor,source=tokenOf(owner),healing=canvas.scene.tokens.filter(t=>t.actor&&tx.scope.includes(t.actor.uuid)&&distanceAt(target,t)<=convertRange(30)+.01&&visible(source,t)),selection=await choose(tx,'jolt:mode:'+key,owner,item.name,[{id:'damage',name:'Дополнительный урон силой',img:item.img},...(healing.length?[{id:'healing',name:'Восстановить хиты видимой цели',img:item.img}]:[])]);if(!selection)return [];
 let recipient;if(selection==='healing'){const id=await choose(tx,'jolt:target:'+key,owner,'Магическая встряска · исцеление',healing.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));recipient=healing.find(t=>t.uuid===id);if(!recipient)return [];}
 const used=await invoke(tx,item,key,'hit');if(!used)return [];
 const number=level(owner)>=15&&feature(owner,'improved')?4:2,type=recipient?'healing':'force',rs=await roll(tx,'damage:jolt:'+key,{actor:owner.uuid,kind:'formula',formula:number+'d6',type,critical:!recipient&&attack.critical,label:item.name});const parts=rs.map(r=>({value:r.total,type,properties:new Set(['mgc'])}));
 if(!recipient)return parts;const result=await applyDamage(tx,'jolt:'+key,used.activity,recipient,parts);tx.results.push({name:recipient.name,outcome:'Магическая встряска · исцеление',...result});return [];
}

export function registerBattleSmith({enqueue,isGM}){
 for(const hook of ['updateActor','updateItem','deleteActiveEffect','createActiveEffect'])Hooks.on(hook,()=>{if(game.ready&&isGM()&&!isRestoring())enqueue(reconcileSteel);});
}
