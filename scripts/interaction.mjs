import {hasReactions} from './reaction-chat.mjs';
import {ID,escapeHTML as esc} from './rules.mjs';
import {freshD20} from './d20-reroll.mjs';
import {handle,rpc,gm,owner,isGM} from './transport.mjs';
import {clone,capture,fingerprint,turn,actors,snapshotActorData,guardSnapshot,rollbackInterruption} from './state.mjs';
import {choiceDialog} from './choice-dialog.mjs';
import {recordedActivity,profile} from './library.mjs';
import {visible} from './conditions.mjs';
import {pickManeuverDestination} from './targeting.mjs';
const pending=new Map(),rolling=new Set();let actions={};
// Auto Damage Rolls schedules damage for both usage and attack callbacks.
// Only mark disposable activities belonging to this execution. A roll from
// the actor sheet may share the very same UUID, even during the same tick.
const managedDamage=new WeakSet();
const autoDamage=()=>game.modules.get('dnd-auto-damage-rolls')?.active;
function registerDamageGuard(){
Hooks.on('dnd5e.postUseActivity',(a,usage)=>{
 if(autoDamage()&&usage?.nativeFlowBypass&&usage.subsequentActions===false&&a?.item&&a.item!==a.actor?.items.get(a.item.id))managedDamage.add(a);
});
Hooks.on('dnd5e.preRollDamageV2',(config,dialog,message)=>{
 if(managedDamage.has(config.subject)&&!config.nativeFlowRoll&&dialog?.configure===false&&message?.create!==false)return false;
});
}
const portentReservations=new Map();
const portentTurn=()=>game.combat?.started?`${game.combat.id}:${game.combat.round}:${game.combat.turn}`:null;
const portentFeature=actor=>actor?.items.find(i=>profile(i).passive==='portentRest');
const portentDice=actor=>(actor?.getFlag(ID,'portent')?.values??[]).filter(d=>!d.used&&Number.isInteger(d.value)&&d.value>=1&&d.value<=20);
function portentAvailable(source,roller){
 if(!portentFeature(source)||!portentDice(source).length||['unconscious','dead'].some(s=>source.statuses.has(s)))return false;
 const used=source.getFlag(ID,'portent');if(portentTurn()&&used.turn===portentTurn())return false;
 if([...portentReservations.values()].some(p=>p.selection.actor===source.uuid))return false;
 if(source.uuid===roller.uuid)return true;
 const tokens=canvas.scene?.tokens??[],a=tokens.filter(t=>t.actor?.uuid===source.uuid),b=tokens.filter(t=>t.actor?.uuid===roller.uuid);
 return a.some(s=>b.some(t=>visible(s,t)));
}
async function selectPortent(tx,key,spec){
 if(!['attack','save','check','concentration'].includes(spec.kind))return null;
 tx.portents??={};if(Object.hasOwn(tx.portents,key))return tx.portents[key];
 const roller=fromUuidSync(spec.actor),scope=tx.scope??[tx.actor],sources=actors().filter(a=>scope.includes(a.uuid)&&portentAvailable(a,roller));
 const expected=guardSnapshot(tx,capture(scope)),expectedTurn=turn();
 for(const source of sources){
  const choiceKey=`portent:${key}:${source.id}`,feature=portentFeature(source),choices=portentDice(source).map(d=>({id:d.id,name:`${feature.name}: ${d.value}`,img:feature.img,detail:`${roller.name} · ${spec.label??labels[spec.kind]} · заменить к20 до броска`}));
  let selected=null;
  if(!(tx.decisions?.['*']==='skip'&&!Object.hasOwn(tx.decisions,choiceKey))){
   selected=tx.message?await choose(tx,choiceKey,source,`${feature.name} · ${roller.name}`,choices):await rpc(owner(source),'choose',{actor:source.uuid,title:`${feature.name} · ${roller.name}`,choices});
   if(selected===false||selected==='skip')selected=null;
   if(selected&&!choices.some(c=>c.id===selected))throw new Error('Недопустимый выбор Знамения.');
  }
  if(expectedTurn!==turn()||fingerprint(capture(scope))!==expected){const error=new Error('Участник или ход изменился во время выбора Знамения.');error.nativeFlowConflict=true;throw error;}
  if(!selected)continue;
  const die=portentDice(source).find(d=>d.id===selected);if(!die||!portentAvailable(source,roller))throw new Error('Предсказанная кость больше недоступна.');
  const selection={actor:source.uuid,id:die.id,value:die.value,name:feature.name,turn:portentTurn()};tx.portents[key]=selection;return selection;
 }
 tx.portents[key]=null;return null;
}
async function spendPortent(selection,usage){
 if(!selection)return;
 const source=fromUuidSync(selection.actor),state=clone(source?.getFlag(ID,'portent')),die=state?.values?.find(d=>d.id===selection.id);
 if(die?.used&&die.usedBy===usage)return;
 if(!die||die.used||die.value!==selection.value||selection.turn!==portentTurn()||portentTurn()&&state.turn===portentTurn())throw new Error('Знамение уже использовано или ход изменился.');
 die.used=true;die.usedBy=usage;state.turn=portentTurn();await source.setFlag(ID,'portent',state);
}
/** Replace only the foreseen d20. Native modifiers, bonus dice and critical thresholds remain intact. */
export function replacePortentDie(roll,selection){
 if(!roll?.d20||roll._evaluated||!Number.isInteger(selection?.value)||selection.value<1||selection.value>20)throw new Error('Нельзя заменить эту кость Знамением.');
 roll.options.nativeFlowPortentOriginal??={formula:roll.formula,options:clone(roll.options)};
 const options={...clone(roll.d20.options),flavor:selection.name,advantageMode:0};delete options.pending;
 const die=new CONFIG.Dice.D20Die({number:1,faces:20,modifiers:[],options,results:[{result:selection.value,active:true}]});
 die._evaluated=true;roll.d20=die;
 roll.options.advantageMode=0;roll.options.advantage=false;roll.options.disadvantage=false;roll.options.nativeFlowPortent=clone(selection);
 roll.resetFormula();
}
const nativePortentKind=config=>{
 const hooks=(config.hookNames??[]).map(h=>h.toLowerCase());
 if(hooks.includes('attack'))return 'attack';
 if(config.isConcentration)return 'concentration';
 if(hooks.some(h=>['savingthrow','deathsave'].includes(h)))return 'save';
 if(config.skill||hooks.some(h=>['abilitycheck','skill','tool','toolcheck','initiative','initiativedialog'].includes(h)))return 'check';
 return null;
};
/** Called by the existing native D20 configuration wrapper, after its dialog has been accepted. */
export async function configurePortentRolls(rolls,config,{wrap=true,message={}}={}){
 const first=rolls[0];if(!first||first._evaluated||first.options.nativeFlowPortentChecked)return null;
 first.options.nativeFlowPortentChecked=true;
 if(config.nativeFlowRoll){if(config.nativeFlowPortent)replacePortentDie(first,config.nativeFlowPortent);return null;}
 const actor=config.subject?.documentName==='Actor'?config.subject:config.subject?.actor,kind=nativePortentKind(config);if(!actor||!kind)return null;
 const selection=await rpc(gm(),'portent-native-prepare',{actor:actor.uuid,kind});if(!selection)return null;
 const mode=message.messageMode??message.rollMode??game.settings.get('core','messageMode');first.options.nativeFlowPortentPrivate=['gm','blind','self','gmroll','blindroll','selfroll'].includes(mode);
 replacePortentDie(first,selection);
 if(wrap){const evaluate=first.evaluate;first.evaluate=async function(...args){try{const result=await evaluate.apply(this,args);await finishNativePortent(selection,this);return result;}catch(e){await finishNativePortent(selection,null).catch(()=>{});throw e;}};}
 return selection;
}
export async function finishNativePortent(selection,roll){
 if(!selection?.reservation)return;
 const result=await rpc(gm(),'portent-native-finish',{reservation:selection.reservation,roll:roll?packRoll(roll):null});
 selection.reservation=null;
 if(result?.messageId&&roll)roll.options.nativeFlowPortentMessage=result.messageId;
}
export async function finishNativeD20(roll,config={},message={}){
 if(!roll?._evaluated||roll.options.nativeFlowD20Adjusted||config.nativeFlowRoll||roll.options.nativeFlowD20Managed)return;
 roll.options.nativeFlowD20Adjusted=true;
 const actor=config.subject?.documentName==='Actor'?config.subject:config.subject?.actor,kind=nativePortentKind(config);if(!actor||!kind)return;
 const packed=packRoll(roll),mode=message.messageMode??message.rollMode??game.settings.get('core','messageMode');packed.private=['gm','blind','self','gmroll','blindroll','selfroll'].includes(mode);
 const adjustment=await rpc(gm(),'d20-native-adjust',{actor:actor.uuid,kind,config:{skill:config.skill,tool:config.tool,ability:config.ability,target:config.target,saveType:config.saveType,initiative:(config.hookNames??[]).some(h=>['initiative','initiativedialog'].includes(h.toLowerCase())),nativeFlowHelpTarget:config.nativeFlowHelpTarget},roll:packed});if(!adjustment?.messageId)return;
 const original=roll.toJSON();
 if(adjustment.replacement){const fresh=Roll.fromData(adjustment.replacement);roll.terms=fresh.terms;roll.options={...fresh.options,nativeFlowD20Original:original};roll._total=fresh.total;roll._evaluated=true;}
 const marker={nativeFlowD20Message:adjustment.messageId};
 const terms=[new foundry.dice.terms.OperatorTerm({operator:'+'}),new foundry.dice.terms.NumericTerm({number:adjustment.delta,options:{...marker,flavor:'Способности к броску'}})];
 // Roll.fromTerms rejects mixed evaluated and unevaluated terms in Foundry 14.
 // These deterministic terms must be evaluated before joining the finished d20.
 for(const term of terms)if(!term._evaluated)await term.evaluate();roll.terms.push(...terms);
 roll.options.nativeFlowD20Message=adjustment.messageId;roll.resetFormula();roll._total=roll.constructor.fromTerms(roll.terms,roll.options).total;
}
export function configureD20Adjustments(rolls,config={},message={}){
 for(const roll of rolls){
  if(roll._evaluated||roll.options.nativeFlowD20Configured)continue;roll.options.nativeFlowD20Configured=true;
  if(config.nativeFlowRoll){roll.options.nativeFlowD20Managed=true;continue;}
  const evaluate=roll.evaluate;roll.evaluate=async function(...args){const result=await evaluate.apply(this,args);await finishNativeD20(this,config,message);return result;};
 }
}
export const bindInteraction=a=>{actions=a;};
// Actor snapshots and private rolls belong in a GM-only journal, never public flags.
export async function encodeJournal(data){
 const json=JSON.stringify(data);
 if(!globalThis.CompressionStream)return {encoding:'json',status:data.status,periodic:data.periodic,data};
 const bytes=new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
 return {encoding:'gzip-json-v1',status:data.status,periodic:data.periodic,payload:btoa(Array.from(bytes,c=>String.fromCharCode(c)).join(''))};
}
export async function decodeJournal(journal){
 let data=journal?.encoding==='json'?journal.data:journal;
 if(journal?.encoding==='gzip-json-v1'){
  const bytes=Uint8Array.from(atob(journal.payload),c=>c.charCodeAt(0));
  data=JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
 }
 return data;
}
export async function transaction(message){
 const ref=message?.getFlag(ID,'core');if(!ref?.vault)return ref;
 const data=await decodeJournal(game.messages.get(ref.vault)?.getFlag(ID,'journal'));
 // The first journal is written before its own document ID is known. A session
 // can end during the first periodic roll, before persist writes that ID back.
 // Recover from the card's reference and the last recorded state, never live HP.
 return data?{...data,vault:ref.vault,checkpoint:data.checkpoint??data.before}:data;
}
const projection=tx=>({reactions:hasReactions(tx),id:tx.id,vault:tx.vault,status:tx.status,actor:tx.actor,requests:(tx.requests??[]).map(({id,actor,label,status})=>({id,actor,label,status}))});
// A correction must restore the previous completed result, not refund the
// original cast. A cancelled first use must never expose another undo button.
export async function interrupt(tx,error,previous){
 let restored=false;
 try{restored=await rollbackInterruption(tx,previous?.after);}
 catch(cause){console.warn('Native Flow | Не удалось безопасно отменить действие',cause);}
 if(restored){
  if(previous){
   error.message='Пересчёт прерван. Предыдущий результат сохранён.';
   await persist({...previous,message:tx.message});
   return;
  }
  tx.status='undone';tx.interruption=error.message;tx.requests=[];tx.reactionOffers=[];
  error.message='Действие прервано. Расходы отменены.';
 }else{
  tx.status='interrupted';
  error.message='Действие прервано. Состояние изменилось, безопасный возврат не подтверждён. Мастеру нужно проверить расходы.';
  tx.error=error.message;
 }
 await persist(tx);
}
export async function persist(tx){
 if(tx.status!=='interrupted')tx.checkpoint=capture(tx.scope??[tx.actor]);
 const {message,...data}=tx;await game.messages.get(tx.vault).update({[`flags.${ID}.journal`]:await encodeJournal(data)});
 await message.update({content:render(data),[`flags.${ID}.core`]:projection(data),[`flags.${ID}.actorUuid`]:data.actor,[`flags.${ID}.state`]:data.status});
 Hooks.callAll('nativeFlowUpdated');
}
const labels={check:'Проверка',attack:'Атака',attackBonus:'Бонус к атаке',damage:'Урон',save:'Спасбросок',concentration:'Концентрация',formula:'Дополнительный урон'};
function render(tx){
 if(tx.status==='undone'&&tx.interruption)return `<section class="nf-core-card"><header><img src="${esc(tx.img)}"><strong>${esc(tx.name)}</strong></header><p>Действие прервано. Расходы отменены.</p></section>`;
 const rolls=Object.entries(tx.rolls??{}).map(([key,list])=>`<div class="nf-core-roll"><span>${esc(tx.rollLabels?.[key]??labels[key.split(':')[0]]??'Бросок')}</span>${list.map((r,index)=>r.private?'<small>Скрытый бросок</small>':`<details><summary><strong>${tx.rollOverrides?.[key]?.rolls?.[index]?.total??tx.rollOverrides?.[key]?.total??r.total}</strong><small>${esc(tx.rollOverrides?.[key]?.rolls?.[index]?.formula??tx.rollOverrides?.[key]?.formula??r.formula)}</small></summary>${tx.rollOverrides?.[key]?.rolls?.[index]?.html??tx.rollOverrides?.[key]?.html??r.html}</details>`).join('')}</div>`).join('');
 const results=(tx.results??[]).map(r=>`<div class="nf-core-result ${esc(r.outcome??'')}"><span>${esc(r.name)}</span><strong>${esc(({hit:'Попадание',critical:'Критическое попадание',miss:'Промах',save:'Спасбросок успешен',fail:'Спасбросок провален',effect:'Эффект применён',blocked:'Заблокировано'})[r.outcome]??r.outcome??'')}</strong>${r.attack!==undefined&&!r.privateAttack?`<small>Итог атаки: ${r.attack}</small>`:''}${r.survived?`<small>Падение до 0 предотвращено · восстановлено ${r.recovered} HP</small>`:''}${r.disarmed?`<small>Выбито оружие: ${esc(r.disarmed)}</small>`:''}${r.absorbed?`<small>Магическая защита поглотила: ${r.absorbed}</small>`:''}${r.applied!==undefined?`<span>${r.healing||r.applied<0?'Лечение':'Урон'}: <b>${Math.abs(r.applied)}</b>${r.temp?` · временные HP ${r.temp>0?'+':''}${r.temp}`:''}</span>`:''}</div>`).join('');
 const requests=(tx.requests??[]).filter(r=>tx.status==='awaiting_rolls'&&r.status==='pending').map(r=>`<button type="button" data-nfc-roll="${r.id}" data-actor="${esc(r.actor)}">${esc(r.label)}</button>`).join('')+(tx.status==='awaiting_rolls'?'<div data-gm-only><button data-nfc-cancel>Отменить ожидание и действие</button></div>':'');
 const buttons=['complete','interrupted'].includes(tx.status)?`<div class="nf-core-controls" data-gm-only>${Object.entries(tx.rolls??{}).filter(([key])=>tx.status==='complete'&&!tx.periodic&&(!tx.common||tx.common==='native-fall'&&key==='damage:fall')&&['attack','attackBonus','damage','save','concentration','check'].includes(key.split(':')[0])).map(([key])=>`<button data-nfc-correct="${esc(key)}">Перебросить: ${esc(tx.rollLabels?.[key]??labels[key.split(':')[0]])}</button>`).join('')}${tx.areaKind==='web'&&!tx.common?'<button data-nfc-web-ignite title="Мастер отмечает настоящий внешний огонь — например факел. Заклинание и ресурс не создаются.">Отметить огонь</button>':''}<button data-nfc-undo>Отменить действие</button></div>`:'';
 const answers=(tx.reactionLog??[]).map(o=>`<small class="nf-response-result"><i class="fa-solid fa-reply"></i> ${esc(o.name)}</small>`).join('');
 const progress=tx.status==='running'&&!rolls&&!results&&!requests?'<small role="status">Выполняется действие…</small>':'';
 return `<section class="nf-core-card"><header><img src="${esc(tx.img)}"><strong>${esc(tx.name)}</strong></header>${progress}${answers}${rolls}${results}${requests}${tx.error?`<p class="nf-core-error">${esc(tx.error)}</p>`:''}${tx.status==='undone'?'<p>Действие отменено</p>':''}${buttons}</section>`;
}
export async function createCard(tx){
 const vault=await ChatMessage.create({content:'<p>Журнал действия Native Flow</p>',whisper:game.users.filter(u=>u.isGM).map(u=>u.id),flags:{[ID]:{internal:true,journal:await encodeJournal(tx)}}});
 tx.vault=vault.id;
 const message=await ChatMessage.create({content:render(tx),speaker:ChatMessage.getSpeaker({actor:fromUuidSync(tx.actor)}),flags:{[ID]:{core:projection(tx)}}});return {...tx,message};
}
function packRoll(r){return {total:r.total,formula:r.formula,options:r.options,critical:!!r.isCritical,fumble:!!r.isFumble,data:r.toJSON(),dice:r.dice.map(d=>({faces:d.faces,total:d.total,results:d.results})),html:''};}
async function perform(spec,configure){
 const actor=fromUuidSync(spec.actor);if(!actor?.isOwner)throw new Error('Нет прав на бросок этого персонажа.');
 let activity=spec.activity&&fromUuidSync(spec.activity);
 if(spec.itemData)activity=recordedActivity(spec.activity,spec.itemData,actor);
 let rolls;const config=clone(spec.config??{}),dialog={configure},message={create:false};
 if(spec.allowedAttackModes)dialog.options={attackModeOptions:activity.item.system.attackModes.filter(m=>spec.allowedAttackModes.includes(m.value))};
 let mode=game.settings.get('core','messageMode');
 const hook=Hooks.on('dnd5e.postRollConfiguration',(rs,c,d,m)=>{if(c.nativeFlowRoll===spec.requestKey){mode=m.messageMode??m.rollMode??mode;for(const r of rs)r.options.rollMode=mode;}});
 config.nativeFlowRoll=spec.requestKey??foundry.utils.randomID();spec.requestKey=config.nativeFlowRoll;
 try{
 if(spec.repeatData){const repeated=freshD20(spec.repeatData,spec.repeatExtra??0);if(config.nativeFlowBindingApplied){repeated.options.advantage=true;delete repeated.options.advantageMode;repeated.configureModifiers();repeated.resetFormula();}if(config.nativeFlowPortent)replacePortentDie(repeated,config.nativeFlowPortent);await repeated.evaluate();rolls=[repeated];}
 else if(spec.kind==='attack'){
  if(autoDamage()){
   if(activity.item===actor.items.get(activity.item.id))activity=activity.item.clone({},{keepId:true}).system.activities.get(activity.id);
   managedDamage.add(activity);
  }
  rolls=await activity.rollAttack(config,dialog,message);
 }
 else if(spec.kind==='damage')rolls=await activity.rollDamage(config,dialog,message);
 else if(spec.kind==='save')rolls=await actor.rollSavingThrow(config,dialog,message);
 else if(spec.kind==='check'&&config.nativeFlowInitiative){const initiative=actor.getInitiativeRollConfig(config);if(initiative.options?.fixed!==undefined){const fixed=new CONFIG.Dice.BasicRoll(String(initiative.options.fixed),initiative.data,initiative.options);await fixed.evaluate();rolls=[fixed];}else rolls=await CONFIG.Dice.D20Roll.build({...config,subject:actor,rolls:[initiative],hookNames:['initiativeDialog','abilityCheck','d20Test']},dialog,message);}
 else if(spec.kind==='check')rolls=await (config.skill?actor.rollSkill(config,dialog,message):config.tool?actor.rollToolCheck(config,dialog,message):actor.rollAbilityCheck(config,dialog,message));
 else if(spec.kind==='concentration')rolls=await actor.rollConcentration(config,dialog,message);
 else {const RollClass=spec.nonDamage?CONFIG.Dice.BasicRoll:CONFIG.Dice.DamageRoll;const roll=new RollClass(spec.formula,spec.rollData??actor.getRollData(),spec.nonDamage?{}:{type:spec.type,isCritical:!!spec.critical});await roll.evaluate();rolls=[roll];}
 }finally{Hooks.off('dnd5e.postRollConfiguration',hook);}
 if(!rolls?.length)throw new Error('Бросок отменён.');
 if(spec.allowedAttackModes&&!spec.allowedAttackModes.includes(rolls[0].options.attackMode))throw new Error('Выбранный способ атаки не подходит для этого манёвра.');
 const privateRoll=['gm','blind','self','gmroll','blindroll','selfroll'].includes(mode);
 const recipients=['self','selfroll'].includes(mode)?[game.user.id]:privateRoll?game.users.filter(u=>u.isGM).map(u=>u.id):null;
 if(privateRoll)await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),flavor:spec.label??labels[spec.kind],rolls:rolls.map(r=>r.toJSON()),whisper:recipients,blind:['blind','blindroll'].includes(mode)});
 const out=[];for(const roll of rolls){if(game.dice3d&&!privateRoll)await game.dice3d.showForRoll(roll,game.user,true);const data=packRoll(roll);data.private=privateRoll;data.html=await roll.render();out.push(data);}return out;
}
// dnd5e consumes ammunition inside rollAttack, after the roll. Account for that
// one native resource change without relaxing the guard for HP, effects or moves.
function attackConsumption(spec,result,snapshot){
 if(spec.kind!=='attack')return null;
 const data=snapshotActorData(snapshot,spec.actor),options=result?.options??{},items=data?.items??[];
 const weaponId=spec.itemData?._id??spec.activity?.split('.').at(-3),weapon=items.find(i=>i._id===weaponId);
 let item,ammunition=false;
 if(options.ammunition){item=items.find(i=>i._id===options.ammunition);ammunition=true;}
 else if(options.attackMode?.startsWith('thrown')&&weapon?.system.properties?.includes('thr'))item=weapon;
 if(!item||item.system.properties?.includes('ret'))return null;
 const quantity=Math.max(0,Number(item.system.quantity)-1);if(!Number.isFinite(quantity))return null;
 return {actor:spec.actor,id:item._id,quantity,destroy:ammunition&&item.system.uses?.autoDestroy&&quantity===0};
}
function expectedConsumption(snapshot,cost){
 if(!cost)return snapshot;const expected=clone(snapshot),actor=snapshotActorData(expected,cost.actor);
 if(cost.destroy)actor.items=actor.items.filter(i=>i._id!==cost.id);
 else actor.items.find(i=>i._id===cost.id).system.quantity=cost.quantity;
 return expected;
}
// If a separate event kills an untouched target of a group spell while the
// dice are rolling, it must stay dead even after undo. All unrelated edits,
// including movement, costs and non-death effects, still trip the usual guard.
function skipNewlyDead(tx,key,expected,current){
 if(tx.after||!tx.before||!tx.paid||tx.itemData?.type!=='spell'||!(tx.targets?.length>1)||
    !(key==='damage:main'||key.startsWith('save:main:'))||current.length!==expected.length)return false;
 const statuses=new Set(['dead','bloodied','unconscious','stable','prone']);
 const withoutDeath=row=>{
  const data=clone(row);
  delete data.data.system.attributes.hp.value;delete data.data.system.attributes.hp.temp;
  data.data.effects=data.data.effects.filter(e=>!e.statuses?.length||!e.statuses.every(s=>statuses.has(s)));
  return fingerprint(data);
 };
 const gone=new Set(),changes=[];
 for(const row of current){
  const old=expected.find(r=>r.uuid===row.uuid);
  if(!old)return false;
  const start=fingerprint(old);
  if(start===fingerprint(row))continue;
  const ids=row.tokens.filter(t=>tx.targets.includes(t.uuid)).map(t=>t.uuid);
  if(!ids.length||row.uuid===tx.actor||row.data.system.attributes.hp?.value!==0||
     !row.data.effects.some(e=>!e.disabled&&e.statuses?.includes('dead'))||
     old.data.effects.some(e=>!e.disabled&&e.statuses?.includes('dead'))||
     withoutDeath(old)!==withoutDeath(row))return false;
  for(const snapshot of [tx.before,tx.paid]){
   const index=snapshot.findIndex(r=>r.uuid===row.uuid);
   if(index<0||fingerprint(snapshot[index])!==start)return false;
   changes.push({snapshot,index,row});
  }
  ids.forEach(id=>gone.add(id));
 }
 if(!gone.size||gone.size===tx.targets.length)return false;
 for(const {snapshot,index,row} of changes)snapshot[index]=clone(row);
 tx.targets=tx.targets.filter(id=>!gone.has(id));
 return true;
}
// Snapshot both settings for the whole action, including rerolls. Explicit
// interactive/non-interactive API calls still override both prompts.
export function manualRollOptions(interactive){
 return {manual:interactive??game.settings.get(ID,'manualRolls'),
  manualDamage:interactive??game.settings.get(ID,'manualDamageRolls')};
}
export async function roll(tx,key,spec){
 tx.usedRolls??={};tx.usedRolls[key]=true;
 if(actions.prepareD20)spec=await actions.prepareD20(tx,key,spec);
 // Include a diviner discovered by a common-action check in this same undo journal.
 if(['attack','save','check','concentration'].includes(spec.kind)){
  const roller=fromUuidSync(spec.actor),scope=tx.scope??=[tx.actor],sources=[...actors().filter(a=>portentAvailable(a,roller)),...(actions.d20Sources?.(spec)??[])],extra=[...new Set(sources.filter(a=>!scope.includes(a.uuid)).map(a=>a.uuid))];
  if(extra.length){const snapshot=capture(extra);scope.push(...extra);for(const field of ['before','paid','checkpoint'])if(tx[field])tx[field].push(...clone(snapshot));}
 }
 if(tx.rolls[key]){
  // Corrections restore the state immediately after casting costs. Replaying
  // a cached attack must also replay its ammo cost, exactly once.
  const result=clone(tx.rolls[key]),cost=attackConsumption(spec,result[0],capture(tx.scope??[tx.actor]));
  await spendPortent(tx.portents?.[key],`${tx.id}:${key}`);
  if(cost){const actor=fromUuidSync(cost.actor);if(cost.destroy)await actor.deleteEmbeddedDocuments('Item',[cost.id]);else await actor.updateEmbeddedDocuments('Item',[{_id:cost.id,'system.quantity':cost.quantity}]);}
  if(spec.kind==='check'&&spec.config?.skill==='ste')await recordSupremeSneak(fromUuidSync(spec.actor),result);
  const adjusted=actions.adjustD20?await actions.adjustD20(tx,key,spec,result):result;return actions.adjustDamage?actions.adjustDamage(tx,key,spec,adjusted):adjusted;
 }
 if(spec.formula&&spec.rollData){spec={...spec,formula:CONFIG.Dice.BasicRoll.replaceFormulaData(spec.formula,spec.rollData,{missing:0})};delete spec.rollData;}
 tx.rollLabels??={};tx.rollLabels[key]=spec.label??labels[spec.kind];
 const portent=await selectPortent(tx,key,spec);
 if(portent)spec={...spec,config:{...spec.config,nativeFlowPortent:portent}};
 const actor=fromUuidSync(spec.actor),user=owner(actor);
 let result;const before=capture(tx.scope??[tx.actor]),expectedTurn=turn();
 try{
 // dnd5e also uses rollDamage for healing. Keep that on the general setting.
 const prompt=spec.kind==='damage'&&!spec.healing?(tx.manualDamage??tx.manual):tx.manual;
 if(prompt&&spec.kind!=='formula'){
  const id=foundry.utils.randomID(),req={...spec,id,status:'pending',label:`${spec.label??labels[spec.kind]} · ${actor.name}`};
  tx.requests??=[];tx.requests.push(req);tx.status='awaiting_rolls';
  const promise=new Promise((resolve,reject)=>{pending.set(id,{actor:actor.uuid,resolve,reject,tx,timer:setTimeout(()=>{pending.delete(id);reject(new Error('Время ожидания броска истекло.'));},600000)});});
  await persist(tx);result=await promise;req.status='complete';tx.status='running';
 }else result=await rpc(user,'evaluate',{spec,configure:false});
 }catch(error){
  // A GM cancellation or a lost client may arrive after an independent edit.
  if(expectedTurn!==turn()||fingerprint(capture(tx.scope??[tx.actor]))!==fingerprint(before)){
   guardSnapshot(tx,before);error.nativeFlowConflict=true;
  }
  throw error;
 }
 const expected=expectedConsumption(before,attackConsumption(spec,result[0],before));
 const current=capture(tx.scope??[tx.actor]);
 if(expectedTurn!==turn()||(fingerprint(current)!==fingerprint(expected)&&!skipNewlyDead(tx,key,expected,current))){
  guardSnapshot(tx,expected);
  const error=new Error('Участник или ход изменился во время ожидания броска.');error.nativeFlowConflict=true;throw error;
 }
 await spendPortent(portent,`${tx.id}:${key}`);
 for(const r of result){const effect=r.options?.nativeFlowOnceEffect&&fromUuidSync(r.options.nativeFlowOnceEffect,{strict:false});if(effect?.parent?.uuid===spec.actor)await effect.delete();}
 if(spec.kind==='check'&&spec.config?.skill==='ste')await recordSupremeSneak(actor,result);
 tx.rolls[key]=result;const adjusted=actions.adjustD20?await actions.adjustD20(tx,key,spec,clone(result)):clone(result);const final=actions.adjustDamage?await actions.adjustDamage(tx,key,spec,adjusted):adjusted;await persist(tx);return final;
}
export async function choose(tx,key,actor,title,choices){
 tx.choices??={};if(Object.hasOwn(tx.choices,key))return tx.choices[key];
 let result;
 if(tx.decisions&&Object.hasOwn(tx.decisions,key))result=tx.decisions[key];
 else result=await rpc(owner(actor),'choose',{actor:actor.uuid,title,choices});
 if(result===false||result==null||result==='skip')result=null;
 else if(!choices.some(c=>c.id===result))throw new Error('Недопустимый выбор реакции.');
 tx.choices[key]=result;await persist(tx);return result;
}
export async function submit(messageId,requestId,{configure=true}={}){
 if(rolling.has(requestId))return;rolling.add(requestId);
 try{const spec=await rpc(gm(),'roll-spec',{messageId,requestId});const rolls=await perform(spec,configure);return await rpc(gm(),'roll-answer',{requestId,rolls});}
 catch(e){ui.notifications.warn(e.message);throw e;}finally{rolling.delete(requestId);}
}
export function registerInteraction(){
 registerDamageGuard();
 handle('portent-native-prepare',({actor,kind},user)=>actions.enqueue(async()=>{
  const roller=fromUuidSync(actor);if(!roller?.testUserPermission(user,'OWNER')||!['attack','save','check','concentration'].includes(kind))throw new Error('Нет доступа к этому броску.');
  const sources=actors().filter(a=>portentAvailable(a,roller));if(!sources.length)return null;
  // Keep selection and reservation on the GM; no resource is spent before a successful roll.
  const scope=sources.map(a=>a.uuid),tx={id:foundry.utils.randomID(),actor,scope,choices:{},portents:{},decisions:null};
  const selection=await selectPortent({...tx,message:null},'native',{actor,kind});if(!selection)return null;
  if([...portentReservations.values()].some(p=>p.selection.actor===selection.actor))throw new Error('Это Знамение уже выбрано для другого броска.');
  const id=foundry.utils.randomID(),entry={selection,roller:actor,user:user.id,kind,timer:null};
  entry.timer=setTimeout(()=>portentReservations.delete(id),600000);portentReservations.set(id,entry);return {...selection,reservation:id};
 }),{authority:'owner'});
 handle('portent-native-finish',({reservation,roll},user)=>actions.enqueue(async()=>{
  const entry=portentReservations.get(reservation);if(!entry||entry.user!==user.id)throw new Error('Ожидание Знамения завершено.');
  clearTimeout(entry.timer);portentReservations.delete(reservation);if(!roll)return null;
  if(!roll.data||!Number.isFinite(roll.total)||roll.options?.nativeFlowPortent?.id!==entry.selection.id||roll.dice?.[0]?.results?.filter(r=>r.active).length!==1||roll.dice[0].results.find(r=>r.active)?.result!==entry.selection.value)throw new Error('Некорректный результат Знамения.');
  const source=fromUuidSync(entry.selection.actor),scope=[source.uuid],before=capture(scope),id=foundry.utils.randomID();
  roll.private=!!roll.options?.nativeFlowPortentPrivate;
  await spendPortent(entry.selection,id);
  try{
   const tx=await createCard({id,actor:source.uuid,name:entry.selection.name,img:portentFeature(source).img,status:'complete',common:'portent',scope,before,after:capture(scope),turn:turn(),rolls:{[`${entry.kind}:portent`]:[roll]},results:[{name:fromUuidSync(entry.roller).name,outcome:roll.private?'Знамение применено':`Знамение · к20: ${entry.selection.value}`}],requests:[],choices:{}});await persist(tx);return {messageId:tx.message.id};
  }catch(error){if(source.getFlag(ID,'portent')?.values.find(d=>d.id===entry.selection.id)?.usedBy===id)await source.setFlag(ID,'portent',before[0].data.flags[ID].portent);throw error;}
 }),{authority:'owner'});
 handle('cancel-roll',({messageId},user)=>{
  if(!user.isGM)throw new Error('Отменить действие может мастер.');
  const entries=[...pending.entries()].filter(([,p])=>p.tx.message.id===messageId);
  if(!entries.length)throw new Error('Бросок уже принят или действие завершено.');
  for(const [id,p] of entries){pending.delete(id);clearTimeout(p.timer);p.reject(new Error('Действие отменено мастером.'));}
  return true;
 },{authority:'owner'});
 handle('roll-spec',({messageId,requestId},user)=>{
  const p=pending.get(requestId),spec=p?.tx.requests?.find(r=>r.id===requestId&&r.status==='pending');
  if(!p||p.tx.message.id!==messageId||!fromUuidSync(p.actor)?.testUserPermission(user,'OWNER'))throw new Error('Бросок недоступен.');
  return spec;
 },{authority:'owner'});
 handle('evaluate',({spec,configure})=>perform(spec,configure));
 handle('choose',choiceDialog);
 handle('maneuver-destination',pickManeuverDestination);
 handle('roll-answer',({requestId,rolls},user)=>{
  const p=pending.get(requestId);if(!p)throw new Error('Этот бросок уже принят или больше не ожидается.');
  if(!fromUuidSync(p.actor)?.testUserPermission(user,'OWNER'))throw new Error('Чужой бросок.');
  if(!Array.isArray(rolls)||!rolls.length||rolls.some(r=>!Number.isFinite(r.total)||!r.data))throw new Error('Некорректный бросок.');
  pending.delete(requestId);clearTimeout(p.timer);p.resolve(rolls);return true;
 },{authority:'owner'});
 Hooks.on('renderChatMessageHTML',(message,html)=>{
  if(message.getFlag(ID,'internal')){html.style.display='none';return;}
  if(!message.getFlag(ID,'core'))return;
  html.querySelectorAll('[data-gm-only]').forEach(e=>e.hidden=!isGM());
  html.querySelectorAll('[data-nfc-roll]').forEach(b=>{b.hidden=!fromUuidSync(b.dataset.actor)?.isOwner;b.onclick=()=>submit(message.id,b.dataset.nfcRoll).catch(console.error);});
  html.querySelectorAll('[data-nfc-correct]').forEach(b=>b.onclick=()=>actions.correct(message.id,b.dataset.nfcCorrect).catch(e=>ui.notifications.warn(e.message)));
  html.querySelector('[data-nfc-web-ignite]')?.addEventListener('click',()=>actions.markWebFire(message.id).catch(e=>ui.notifications.warn(e.message)));
  html.querySelector('[data-nfc-undo]')?.addEventListener('click',()=>actions.correct(message.id,'undo').catch(e=>ui.notifications.warn(e.message)));
  html.querySelector('[data-nfc-cancel]')?.addEventListener('click',()=>rpc(gm(),'cancel-roll',{messageId:message.id}).catch(e=>ui.notifications.warn(e.message)));
 });
}

import {recordSupremeSneak} from './rogue.mjs';

export async function configureBindingRolls(rolls,config={},message={}){
 const first=rolls[0];if(!first||first._evaluated||first.options.nativeFlowBindingChecked||config.nativeFlowRoll)return;
 first.options.nativeFlowBindingChecked=true;
 const actor=config.subject?.documentName==='Actor'?config.subject:config.subject?.actor,kind=nativePortentKind(config);if(!actor||!['save','check'].includes(kind))return;
 if(kind==='check'&&!config.nativeFlowBindingContext&&(config.tool||config.skill&&!['ath','acr'].includes(config.skill)||config.ability&&!['str','dex'].includes(config.ability)||config.hookNames?.some(h=>h.toLowerCase().includes('initiative'))))return;
 const selection=await rpc(gm(),'binding-native-prepare',{actor:actor.uuid,kind,config:{bindingContext:config.nativeFlowBindingContext,saveType:config.hookNames?.some(h=>h.toLowerCase()==='deathsave')?'death':config.saveType}});if(!selection)return;
 first.options.advantage=true;delete first.options.advantageMode;first.configureModifiers?.();first.resetFormula();first.options.nativeFlowBinding=selection;
 const mode=message.messageMode??message.rollMode??game.settings.get('core','messageMode'),privateRoll=['gm','blind','self','gmroll','blindroll','selfroll'].includes(mode),evaluate=first.evaluate;
 first.evaluate=async function(...args){try{const result=await evaluate.apply(this,args),packed=packRoll(this);packed.private=privateRoll;const receipt=await rpc(gm(),'binding-native-finish',{reservation:selection.reservation,roll:packed});if(receipt?.messageId)this.options.nativeFlowBindingMessage=receipt.messageId;return result;}catch(error){await rpc(gm(),'binding-native-finish',{reservation:selection.reservation,roll:null}).catch(()=>{});throw error;}};
}
