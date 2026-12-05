import {ID} from './rules.mjs';
import {clone,actors,isRestoring,incapacitated,combatFor,canSpend,spend,economy,turn,capture,fingerprint,companionOwner} from './state.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {recordManagedSummon} from './summons.mjs';
import {castsSpell} from './library.mjs';
import {applyEffects} from './effects.mjs';

const sources={ci3UvWoN712LgmCW:'primal',wcSlc8osgFXbiHWt:'animal','4MN1uJAOf8Jfh6T4':'training',h7xhxJrBjo4kA9iG:'fury',x8kuabGTAyb6Z9JH:'share'};
const sourceId=item=>(item?._stats?.compendiumSource??item?.flags?.dnd5e?.sourceId??item?.flags?.[ID]?.laaruSource)?.split('.').at(-1)??item?.id??item?._id;
export const beastMasterKind=item=>item?.system?.source?.rules==='2014'?sources[sourceId(item)]??null:null;
const level=a=>Number(a?.classes?.ranger?.system.levels)||0;
const feature=(actor,kind)=>actor?.items.find(i=>beastMasterKind(i)===kind&&!i.getFlag(ID,'formStored'));
const tokenOf=a=>canvas.scene?.tokens.find(t=>t.actor?.uuid===a?.uuid);
const record=a=>a?.getFlag(ID,'primalBeast');
export const primalStates=owner=>owner.effects.filter(e=>e.getFlag(ID,'primalBeast')).map(effect=>({effect,token:game.scenes.get(effect.getFlag(ID,'recipe')?.summon?.scene)?.tokens.get(effect.getFlag(ID,'primalBeast').token)})).filter(s=>s.token?.actor);
const activeState=owner=>primalStates(owner)[0];
const bindingEffects=actor=>actors().flatMap(t=>t.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.primalBinding&&e.getFlag(ID,'sourceActor')===actor.uuid));
export const beastMasterScope=a=>beastMasterKind(a.item)||record(a.actor)||feature(a.actor,'share')?canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid):[];

/** Adapt only the installed legacy activities; custom activities keep their IDs. */
export function adaptBeastMasterData(source){
 for(const a of Object.values(source.system?.activities??{}))if(a.flags?.[ID]?.primalRelease)a.flags[ID].independentActivity=true;
 const kind=beastMasterKind(source);if(!kind||kind==='animal')return;source.flags??={};source.flags[ID]??={};
 source.flags[ID].mechanics={...source.flags[ID].mechanics,native:true,beastMaster:kind,...(kind==='primal'?{controlled:true}:{})};
 if(source.flags[ID].beastMasterAdapter===1){const a=source.system.activities?.nfPrimalRevive01;if(a){a.flags??={};a.flags[ID]??={};a.flags[ID].independentActivity=true;}return;}
 if(kind==='primal'){
  const as=source.system.activities??={},a=as.dnd5eactivity000;
  if(a?.type==='summon'){
   a.flags??={};a.flags[ID]={...a.flags[ID],primalCreate:true};a.activation={...a.activation,type:'special'};a.consumption={...a.consumption,spellSlot:false};
   a.match={...a.match,proficiency:false,attacks:false,saves:false,disposition:true};a.bonuses={...a.bonuses,ac:'',hd:'',hp:''};a.visibility={...a.visibility,identifier:'ranger'};
   a.range={units:'ft',value:'5',override:true};a.target={override:true,affects:{type:'space',count:'1'}};
  }
  as.nfPrimalRevive01??={_id:'nfPrimalRevive01',name:'Первичный спутник · восстановить',type:'utility',activation:{type:'action'},consumption:{targets:[],spellSlot:false},range:{units:'self',override:true},target:{override:true,affects:{type:'self'}},flags:{[ID]:{primalRevive:true,independentActivity:true}}};
 }
 source.flags[ID].beastMasterAdapter=1;
 if(source.system.activities?.nfPrimalRevive01)source.system.activities.nfPrimalRevive01.flags[ID].independentActivity=true;
}
export function validateBeastMaster(a,targets=[]){
 const f=a.flags?.[ID]??{};
 if(f.primalRelease&&!bindingEffects(a.actor).length)throw Error('Морской зверь никого не удерживает.');
 if(beastMasterKind(a.item)==='training'&&activeState(a.actor))throw Error('Особая тренировка уже действует: атаки спутника магические. Для приказа выберите действие самого зверя.');
 if(f.primalCreate){if(level(a.actor)<3)throw Error('Для первичного спутника нужен 3-й уровень следопыта.');if(combatFor(a.actor))throw Error('Первичного спутника призывают после долгого отдыха вне боя.');if(a.actor.getFlag(ID,'primalCreatedRest')===(a.actor.getFlag(ID,'primalRest')??0))throw Error('Другого первичного спутника можно призвать после следующего долгого отдыха.');}
 if(f.primalRevive){const state=activeState(a.actor),corpse=state?.token.actor,dead=record(corpse)?.diedAt;if(!state||corpse.system.attributes.hp.value>0||dead==null||game.time.worldTime-dead>3600||record(corpse)?.reviveAt)throw Error('Можно восстановить своего спутника, погибшего не более часа назад.');if(state.token.parent.id!==canvas.scene.id||distanceAt(tokenOf(a.actor),state.token)>convertRange(5)+.01)throw Error('Нужно коснуться погибшего спутника в пределах 5 футов.');}
 if(f.primalAttack==='sea'){
  const held=bindingEffects(a.actor);
  if(held.length&&targets.some(t=>!held.some(e=>e.parent.uuid===t.actor.uuid)))throw Error('Морской зверь не может атаковать другую цель, пока держит существо в захвате.');
 }
}
export async function preparePrimalUsage(tx,a,usage,{choose}){
 if(!a.flags?.[ID]?.primalRevive)return null;validateBeastMaster(a);
 const rows=Object.entries(a.actor.system.spells).filter(([key,s])=>(/^spell[1-9]$/.test(key)||key==='pact')&&s.value>0&&Number(s.level??key.slice(5))>=1).map(([id,s])=>({id,name:`Ячейка ${s.level??id.slice(5)}-го уровня`,detail:'Осталось '+s.value}));
 const before=fingerprint(capture(tx.scope)),clock=turn(),selected=await choose(tx,'primal:revive-slot',a.actor,'Восстановить первичного спутника',rows);if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const e=Error('Участники изменились во время выбора ячейки.');e.nativeFlowConflict=true;throw e;}if(!rows.some(r=>r.id===selected))throw Error('Восстановление отменено.');
 return{activity:a.item.clone({[`system.activities.${a.id}.consumption`]:{spellSlot:false,targets:[{type:'attribute',target:'spells.'+selected+'.value',value:'1',scaling:{}}]}},{keepId:true}).system.activities.get(a.id),usage:{...usage,consume:{action:false,spellSlot:false,resources:true}}};
}
/** The existing companion budget is shared with the creator's turn. A command
 * replaces an attack only for the beast's Attack action, never Dash or a spell. */
export async function payPrimalCommand(tx,actor,{attack=false,kind=null,cost='action',choose}){
 const owner=companionOwner(actor);if(!owner||cost!=='action'||['dodge','prone'].includes(kind)||economy(actor).action||incapacitated(owner)||!combatFor(actor))return;
 const rows=[...(canSpend(owner,'bonus')?[{id:'bonus',name:'Приказать зверю · бонусное действие'}]:[]),...(attack&&canSpend(owner,'action',{attack:true})?[{id:'attack',name:'Заменить одну свою атаку приказом'}]:[])];
 const before=fingerprint(capture(tx.scope)),clock=turn(),selected=await choose(tx,'companion-command',owner,'Действие зверя',rows);
 if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const e=Error('Участники изменились во время выбора приказа.');e.nativeFlowConflict=true;throw e;}
 if(!rows.some(r=>r.id===selected))throw Error('Приказ не отдан. Ресурсы не потрачены.');await spend(owner,selected==='bonus'?'bonus':'action',{attack:selected==='attack'});
}
export async function beginPrimalSummon(a){if(!a.flags?.[ID]?.primalCreate)return;for(const state of primalStates(a.actor))await state.effect.delete();}
export async function finishPrimalSummon(a,tx,effect,tokens){
 if(!a.flags?.[ID]?.primalCreate)return;
 for(const token of tokens){const nativeId=sourceId(token.actor),form=nativeId==='P1zU17EHTQqTjN2b'?'sky':nativeId==='lRsZsTq6pkf7czCg'?'sea':'land';await effect.setFlag(ID,'primalBeast',{token:token.id});await token.actor.setFlag(ID,'primalBeast',{owner:a.actor.uuid,source:a.item.uuid,form});await configurePrimalActor(token.actor,a.actor,{initial:true});await recordManagedSummon(token);}
 await a.actor.setFlag(ID,'primalCreatedRest',a.actor.getFlag(ID,'primalRest')??0);
}
async function configurePrimalActor(actor,owner,{initial=false}={}){
 const r=record(actor),n=level(owner);if(n<3||!feature(owner,'primal'))return;
 const pb=owner.system.attributes.prof,wis=owner.system.abilities.wis.mod,training=n>=7&&!!feature(owner,'training'),sky=r.form==='sky';
 // Match native Summon spell-attack modifiers. A caster's personal Bless die
 // is not inherited; effects on the beast still enter its own native roll.
 const spellBonus=Roll.replaceFormulaData(owner.system.rolls?.attack?.msak?.bonus??'',owner.getRollData(),{missing:0});
 const dc=owner.system.abilities.wis.dc,stamp=JSON.stringify([n,pb,wis,training,spellBonus,dc]);if(r.stats===stamp&&!initial)return;
 const hp=actor.system.attributes.hp,max=(sky?4:5)*(n+1),updates={'system.attributes.ac.override':13+pb,'system.attributes.hp.max':max,'system.attributes.hp.value':initial?max:hp.value===0?0:Math.max(0,Math.min(max,hp.value+max-hp.max)),'system.attributes.hp.formula':'','system.attributes.hd.denomination':sky?6:8,[`flags.${ID}.primalBeast`]:{...r,stats:stamp,dc}};
 await actor.update(updates);
 const changes=[{key:'system.attributes.prof',type:'override',value:String(pb),phase:'initial'},{key:'system.attributes.hd.max',type:'override',value:String(n),phase:'initial'},{key:'system.rolls.ability.check.bonus',type:'add',value:String(pb),phase:'initial'},{key:'system.rolls.ability.save.bonus',type:'add',value:String(pb),phase:'initial'}];
 const bond=actor.effects.find(e=>e.getFlag(ID,'primalBond'));if(bond)await bond.update({'system.changes':changes});else await actor.createEmbeddedDocuments('ActiveEffect',[{name:'Первичная связь',type:'base',system:{changes},flags:{[ID]:{primalBond:true}}}]);
 const id=sky?'ZNGnekCk6ogig1Nz':r.form==='sea'?'7Hb4CR9mOwCFk8dw':'1WAQRpB6HFXkbzjn',item=actor.items.get(id);if(item){const a=item.system.activities.find(a=>a.type==='attack'),prefix='system.activities.'+a.id,properties=[...item.system.properties].filter(p=>!['hvy','two','mgc'].includes(p));if(training)properties.push('mgc');
  await item.update({'system.type.value':'natural','system.equipped':true,'system.properties':properties,[`flags.${ID}.primalAttack`]:r.form,[`${prefix}.flags.${ID}.primalAttack`]:r.form,[`${prefix}.attack.flat`]:false,[`${prefix}.attack.ability`]:'wis',[`${prefix}.attack.bonus`]:[String(wis)+' - @abilities.wis.mod',spellBonus].filter(Boolean).join(' + '),[`${prefix}.range`]:{override:true,units:'ft',value:'5'},[`${prefix}.target`]:{override:true,affects:{type:'creature',count:'1'}},[`${prefix}.consumption`]:{spellSlot:false,targets:[]},[`${prefix}.damage.includeBase`]:false,[`${prefix}.damage.parts`]:[{number:1,denomination:sky?4:r.form==='sea'?6:8,bonus:String((sky?3:2)+pb),types:r.form==='sea'?['piercing','bludgeoning']:['slashing'],custom:{enabled:false},scaling:{mode:''}}]});
  if(r.form==='sea'&&!item.system.activities.has('nfPrimalRelease1'))await item.update({'system.activities.nfPrimalRelease1':{_id:'nfPrimalRelease1',name:'Отпустить захваченную цель',type:'utility',activation:{type:'special'},consumption:{targets:[],spellSlot:false},range:{units:'self',override:true},target:{override:true,affects:{type:'self'}},flags:{[ID]:{primalRelease:true,independentActivity:true}}}});
 }
}
export async function resolvePrimalUtility(tx,a){
 if(a.flags?.[ID]?.primalRelease){validateBeastMaster(a);for(const effect of bindingEffects(a.actor))await effect.delete();tx.results.push({name:a.actor.name,outcome:'Захват прекращён'});return true;}
 if(!a.flags?.[ID]?.primalRevive)return false;validateBeastMaster(a);const s=activeState(a.actor);await s.token.actor.setFlag(ID,'primalBeast',{...record(s.token.actor),reviveAt:game.time.worldTime+60});await recordManagedSummon(s.token);tx.results.push({name:s.token.name,outcome:'Восстановление · полные хиты через 1 минуту'});return true;
}
export async function beastMasterRest(actor,result){if(result.longRest&&feature(actor,'primal'))await actor.setFlag(ID,'primalRest',(actor.getFlag(ID,'primalRest')??0)+1);}
export async function shareBeastSpell(tx,a,targets,{choose}){
 if(!castsSpell(a)||level(a.actor)<15||!feature(a.actor,'share')||!targets.some(t=>t.actor.uuid===a.actor.uuid)||a.target.template.type)return targets;
 const animalToken=a.actor.effects.filter(e=>e.getFlag(ID,'animalCompanion')).map(e=>game.scenes.get(e.getFlag(ID,'recipe')?.summon?.scene)?.tokens.get(e.getFlag(ID,'animalCompanion').token)).find(t=>t?.actor&&!t.actor.getFlag(ID,'animalCompanion')?.replaced&&t.actor.system.attributes.hp.value>0),state=activeState(a.actor),beast=state?.token??animalToken,source=tokenOf(a.actor);if(!beast||beast.parent.id!==canvas.scene.id||beast.actor.system.attributes.hp.value<=0||targets.some(t=>t.actor.uuid===beast.actor.uuid)||distanceAt(source,beast)>convertRange(30)+.01)return targets;
 const before=fingerprint(capture(tx.scope)),clock=turn(),selected=await choose(tx,'primal:share:'+a.id,a.actor,'Общие заклинания',[{id:beast.uuid,name:beast.name,img:beast.texture.src,detail:'Применить это же заклинание к спутнику'}]);
 if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const error=Error('Участники изменились во время выбора общего заклинания.');error.nativeFlowConflict=true;throw error;}
 if(selected!==beast.uuid)return targets;
 if(distanceAt(source,beast)>convertRange(30)+.01)throw Error('Спутник вышел за пределы 30 футов.');
 return [...targets,beast];
}
export async function primalChargeDamage(tx,key,a,target,attack,{roll,straightMovement}){
 if(a.flags?.[ID]?.primalAttack!=='land')return[];const source=tokenOf(a.actor),path=source?.movementHistory??[],end=path.at(-1),start=path.at(-2);if(!start||straightMovement(path)<convertRange(20)-.01)return[];
 const dx=end.x-start.x,dy=end.y-start.y,size=canvas.scene.grid.size,txx=target.x+(target.width-source.width)*size/2-end.x,ty=target.y+(target.height-source.height)*size/2-end.y;
 if(dx*txx+dy*ty<=0||Math.abs(dx*ty-dy*txx)>Math.max(Math.abs(dx),Math.abs(dy))*size*.25)return[];
 attack.primalCharge=true;const rs=await roll(tx,'damage:'+key+':primal-charge',{actor:a.actor.uuid,kind:'formula',formula:'1d6',critical:attack.critical,type:'slashing',label:'Атака с разбега'});return rs.map(r=>({value:r.total,type:'slashing',properties:new Set(a.item.system.properties.has('mgc')?['mgc']:[])}));
}
export async function primalHit(tx,key,a,target,attack,{roll,saveOptions,automaticFailure,optionalBonus,applyInfusionStatus}){
 const kind=a.flags?.[ID]?.primalAttack;if(!kind)return;const dc=record(a.actor)?.dc;
 if(kind==='sea'&&!target.actor.system.traits.ci.value.has('grappled'))await applyEffects(a,tx,[target.actor],{extra:{replaceNative:true,status:'grappled',primalBinding:true,grapple:{source:tokenOf(a.actor).uuid,target:target.uuid,reach:5,dc},endOnSourceIncapacitated:true,seconds:null}});
 if(attack?.primalCharge){
  const saveKey=key+':primal-charge:'+target.id,rs=await roll(tx,'save:'+saveKey,{actor:target.actor.uuid,kind:'save',config:{ability:'str',target:dc,rolls:[{options:saveOptions(a,target,'str')}]},label:'Атака с разбега · Сила'});
  const result=await optionalBonus(tx,saveKey,target.actor,rs[0],'save'),failed=automaticFailure(target.actor,'str')||result.total<dc;
  if(failed&&!target.actor.system.traits.ci.value.has('prone'))await applyInfusionStatus(tx,target.actor,'prone');
  tx.results.push({name:target.name,token:target.uuid,outcome:failed?'fail':'save',save:result.total});
 }
}
export async function reconcilePrimal(){
 if(isRestoring())return;
 for(const owner of actors().filter(a=>!record(a)))for(const s of primalStates(owner)){
  const actor=s.token.actor,r=record(actor);if(!r)continue;
  if(owner.statuses.has('dead')){await s.effect.delete();continue;}
  await configurePrimalActor(actor,owner);
  if(actor.system.attributes.hp.value<=0&&record(actor).diedAt==null)await actor.setFlag(ID,'primalBeast',{...record(actor),diedAt:game.time.worldTime});
  if(record(actor).reviveAt&&game.time.worldTime>=record(actor).reviveAt){await actor.update({'system.attributes.hp.value':actor.system.attributes.hp.max,[`flags.${ID}.primalBeast`]:{...record(actor),diedAt:null,reviveAt:null}});for(const status of ['dead','unconscious'])if(actor.statuses.has(status))await actor.toggleStatusEffect(status,{active:false});}
 }
}
export function registerBeastMaster({enqueue,isGM}){for(const hook of ['updateActor','updateItem','createActiveEffect','deleteActiveEffect'])Hooks.on(hook,()=>{if(game.ready&&isGM()&&!isRestoring())enqueue(reconcilePrimal);});}
