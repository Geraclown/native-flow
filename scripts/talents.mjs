import {ID} from './rules.mjs';
import {combatFor,canWill,willActive,isRestoring,deleteEffects} from './state.mjs';
import {convertRange,distanceAt} from './opportunity.mjs';
import {activeAreas,areaContainsToken} from './areas.mjs';
import {elementalDiscipline} from './library.mjs';

const names={fire:'Огонь',cold:'Холод',thunder:'Звук',force:'Силовой'};
export const fangElementName=type=>names[type]??names.fire;
const icons={fire:'fire/flame-burning-fist-strike',cold:'water/barrier-ice-crystal-wall-jagged-blue',thunder:'lightning/bolt-strike-clouds-blue',force:'earth/strike-fist-stone-light'};
const types=Object.keys(names);
export const talentKey=a=>a?.flags?.[ID]?.talentAction;
// A panel activity on the owned feat. Older copies get the same self-only
// action in memory, without writing a migration into player characters.
const avatarId='nfAvatar00000000';
export function avatarData(){
 return {_id:avatarId,type:'utility',name:'Аватар стихий',sort:-1000,
  img:'icons/magic/symbols/elements-air-earth-fire-water.webp',
  activation:{type:'special'},duration:{units:'inst'},range:{units:'self'},
  target:{affects:{type:'self',count:'1'}},consumption:{spellSlot:false,targets:[]},
  description:{value:'<p>Соберите четыре стихии за бой и нажмите эту кнопку. Вы полностью восстановите Ци и получите полёт 60 футов и четыре заклинания, пока остаётся Ци.</p><p>Один раз за бой. Не расходует действие, бонусное действие или реакцию.</p>'},
  flags:{[ID]:{independentActivity:true,talentAction:'avatar',monkSpell:0}}};
}
export function avatarFor(item){
 if(item?.flags?.[ID]?.talent!=='adept'||!item.actor||feature(item.actor)?.id!==item.id)return;
 return item.system.activities.get(avatarId)??item.clone({['system.activities.'+avatarId]:avatarData()},{keepId:true}).system.activities.get(avatarId);
}
export function resolveActivity(uuid){
 if(typeof uuid==='string'&&uuid.endsWith('.'+avatarId)){
  const item=fromUuidSync(uuid.split('.').slice(0,-2).join('.'),{strict:false});
  const activity=avatarFor(item);
  if(activity?.uuid===uuid)return activity;
 }
 return fromUuidSync(uuid);
}
// The talent stores the spell level on each activity, including on copies
// imported before the cost changed. The follow-up bolt has no spell level.
export function talentCost(a){
 const level=Number(a?.flags?.[ID]?.monkSpell);
 return Number.isInteger(level)&&level>0?level:0;
}
const feature=actor=>actor?.items.find(i=>i.flags?.[ID]?.talent==='adept');
const ki=actor=>actor?.items.find(i=>i.system.uses?.max>0&&(
 ['ki','ci','ki-points','ki-point'].includes(i.system.identifier)||i.flags[ID]?.laaruSource?.endsWith('.10b6z2W1txNkrGP7')
));
const aura=actor=>actor?.effects.find(e=>e.active&&e.getFlag(ID,'adeptFlight'));
const awakened=actor=>!!aura(actor)&&ki(actor)?.system.uses.value>0;
const storm=actor=>activeAreas().find(r=>r.kind==='adeptStorm'&&r.effect.parent.uuid===actor.uuid);
const progress=(actor,c)=>{
 const prev=actor.getFlag(ID,'adeptProgress');
 return prev?.combat===c?.id&&c?prev:{combat:c?.id,hit:[],used:false};
};
export function avatarStatus(actor){
 const c=combatFor(actor),p=progress(actor,c),missing=types.filter(t=>!p.hit.includes(t));
 const mark=(types.length-missing.length)+'/4';
 if(aura(actor))return {mark:'✓',reason:'Аватар стихий уже активен.'};
 if(!feature(actor)||!(ki(actor)?.system.uses.max>0))return {mark,reason:'Нужны «Адепт стихий» и запас Ци на листе.'};
 if(!c)return {mark,reason:'Включите монаха в бой, чтобы собирать стихии.'};
 if(p.used)return {mark:'—',reason:'Аватар стихий уже использован в этом бою.'};
 if(missing.length)return {mark,reason:'Осталось нанести · '+missing.map(t=>names[t]).join(', ')};
 return {mark,reason:''};
}
export function adeptMeter(actor){
 if(!feature(actor))return;
 const combat=combatFor(actor),p=progress(actor,combat);
 if(awakened(actor))return {label:'Аватар · полёт',title:'Полёт 60 футов. Расход Ци равен кругу заклинания.',uses:{meter:'60 фт'}};
 if(!combat)return;
 const {reason}=avatarStatus(actor);
 return {label:p.used?'Аватар · использовано':reason?'Стихии':'Аватар готов',title:reason||'Нажмите «Аватар стихий» в умениях',uses:{value:p.hit.length,max:4}};
}
export function talentVisible(a){
 const k=talentKey(a);
 if(!k||k==='will')return true;
 if(k==='avatar')return feature(a.actor)?.id===a.item.id;
 if(k==='bolt')return !!storm(a.actor);
 return awakened(a.actor);
}
export function talentUsable(a){
 const k=talentKey(a);
 if(k==='will')return canWill(a.actor);
 if(k==='avatar')return talentVisible(a)&&!avatarStatus(a.actor).reason;
 if(k==='rebuke')return false;
 return talentVisible(a)&&(!talentCost(a)||ki(a.actor)?.system.uses.value>=talentCost(a));
}
export function checkTalentCost(a){
 if(talentKey(a)==='avatar'){
  const {reason}=avatarStatus(a.actor);
  if(reason||!talentVisible(a))throw Error(reason||'Нужно умение «Адепт стихий».');
  return;
 }
 const cost=talentCost(a);
 if(!cost)return;
 if(!awakened(a.actor))throw Error('Адепт стихий не активен.');
 requireKi(a.actor,cost);
}
export function validateTalent(a,targets,ready){
 const k=talentKey(a);if(!k)return;
 if(ready)throw Error('Это умение нужно применить сразу.');
 if(k==='will'){
  if(!canWill(a.actor))throw Error(willActive(a.actor)?'Воля к жизни уже действует.':'Нужны ваш ход, недееспособность и сохранённое сознание.');
  return;
 }
 if(k==='rebuke')throw Error('Адское возмездие предлагается после получения урона от видимого противника.');
 checkTalentCost(a);
 if(!talentVisible(a))throw Error('Умение сейчас недоступно. Ци не потрачена.');
 if(k==='bolt'){
  const area=storm(a.actor),s=area.geometry[0].shapes[0];
  const origin={x:s.x,y:s.y,width:0,height:0,depth:0,elevation:area.geometry[0].elevation.bottom+convertRange(20)};
  if(targets.length!==1||distanceAt(origin,targets[0])>convertRange(60))throw Error('Нужна одна цель в пределах 60 футов от центра сферы.');
 }
}
export function boltAdvantage(a,target){return talentKey(a)==='bolt'&&!!storm(a.actor)&&areaContainsToken(storm(a.actor),target)}
export function offerRebuke(item,trigger,a){
 if(trigger!=='afterDamage'||item.flags[ID]?.talent!=='adept')return true;
 const rebuke=item.system.activities.find(v=>talentKey(v)==='rebuke');
 return item.actor.uuid!==a.actor.uuid&&!!rebuke&&awakened(item.actor)&&ki(item.actor).system.uses.value>=talentCost(rebuke);
}
export async function endFlight(actor){
 const ids=actor.effects.filter(e=>e.getFlag(ID,'adeptFlight')).map(e=>e.id);
 if(ids.length)await deleteEffects(actor,ids);
}
// A change of combat, never a change of world time, resets the Adept.
// Old copies of the flight effect have the combat ID only in adeptProgress.
export async function reconcileAdept(actor){
 const old=actor.getFlag(ID,'adeptProgress');
 if(!old&&!aura(actor))return;
 const c=combatFor(actor);if(!c)return;
 const expired=actor.effects.filter(e=>{
  if(!e.getFlag(ID,'adeptFlight'))return false;
  return (e.getFlag(ID,'adeptCombat')??old?.combat??e._source.start?.combat)!==c.id;
 });
 if(expired.length)await deleteEffects(actor,expired.map(e=>e.id));
 if(old&&old.combat!==c.id)await actor.setFlag(ID,'adeptProgress',{combat:c.id,hit:[],used:false});
}
function requireKi(actor,cost){
 const pool=ki(actor);
 if(!(pool?.system.uses.value>=cost))throw Error(`Требуется ${cost} Ци. Осталось ${pool?.system.uses.value??0}.`);
 return pool;
}
async function payPoint(actor,cost=1){
 const pool=requireKi(actor,cost);
 await pool.update({'system.uses.spent':pool.system.uses.spent+cost});
 if(!pool.system.uses.value)await endFlight(actor);
}
export async function payTalent(a){
 const cost=talentCost(a);if(!cost)return;
 if(!awakened(a.actor))throw Error('Адепт стихий не активен.');
 await payPoint(a.actor,cost);
}
export async function willToLive(tx,a){
 if(talentKey(a)!=='will')return false;
 const actor=a.actor,c=combatFor(actor);
 if(!canWill(actor))throw Error('Воля к жизни сейчас недоступна.');
 const exhaustion=Number(actor.system.attributes.exhaustion??0)+1;
 await actor.update({'system.attributes.exhaustion':exhaustion,['flags.'+ID+'.willTurn']:c.id+':'+c.round+':'+c.turn});
 tx.results.push({name:actor.name,outcome:'Недееспособность игнорируется до конца хода · истощение '+exhaustion});
 return true;
}
export async function switchElement(tx,a,choose,fangs=false){
 const actor=a.actor;
 if(!feature(actor)||!ki(actor)?.system.uses.value)return;
 if(!fangs&&!elementalDiscipline(a.item)&&!a.item.flags[ID]?.elementalDiscipline&&a.item.system.type?.subtype!=='elementalDiscipline')return;
 const parts=a.damage?.parts??[];
 if(!fangs&&!parts.length)return;
 const base=fangs?'fire':parts[0]?.types?.first?.()??Array.from(parts[0]?.types??[])[0];
 const p=progress(actor,combatFor(actor));
 const opts=types.filter(t=>fangs||t!==base).map(id=>({id,name:names[id],img:'icons/magic/'+icons[id]+'.webp',
  detail:(id===base?'Без доплаты':'1 Ци')+(!p.used&&p.hit.includes(id)?' · уже учтено':'')}));
 const title=fangs?'Изменить стихию · до конца хода':'Изменить стихию · пропустить, чтобы оставить '+(names[base]??'исходный урон');
 const selected=await choose(tx,fangs?'adept:fangs':'adept:change',actor,title,opts);
 if(!selected||fangs&&selected===base)return;
 if(!opts.some(o=>o.id===selected))throw Error('Неизвестная стихия.');
 await payPoint(actor);
 return selected;
}
export function changeDamage(a,element){
 if(!element||!a.damage?.parts?.length)return a;
 const parts=a.damage.parts.map(p=>({...p.toObject(),types:[element]}));
 return a.item.clone({['system.activities.'+a.id+'.damage.parts']:parts},{keepId:true}).system.activities.get(a.id);
}
// dnd5e adds Unarmored Movement to every non-zero speed during preparation.
// Grant a base speed which becomes 60 ft before other buffs or penalties.
function flightBase(actor){
 const m=actor.system.attributes.movement;
 const bonus=String(m.bonus??'').includes('@scale.monk.unarmored-movement')?
  Number(Roll.replaceFormulaData('@scale.monk.unarmored-movement',actor.getRollData(),{missing:0}))||0:0;
 return Math.max(0,convertRange(60,'ft')/convertRange(1,m.units??'ft')-bonus);
}
export async function countElements(tx,a,target,calculated,amount){
 const actor=a?.actor;if(!actor||tx.flurryAttack||!(amount>0)||actor.uuid===target.actor.uuid)return;
 const feat=feature(actor);if(!feat)return;
 const c=combatFor(actor);if(!c)return;
 const p=progress(actor,c);
 if(p.used||awakened(actor))return;
 const now=types.filter(t=>!p.hit.includes(t)&&calculated.some(d=>d.type===t&&d.value>0));
 if(!now.length)return;
 const hit=[...p.hit,...now];
 await actor.setFlag(ID,'adeptProgress',{combat:c.id,hit,used:false});
 tx.results.push({name:actor.name,outcome:'Стихии · '+hit.length+'/4 · '+now.map(t=>names[t]).join(', ')+(hit.length===4?' · Аватар готов в умениях':'')});
}
export async function activateAvatar(tx,a){
 if(talentKey(a)!=='avatar')return false;
 // Recheck after the GM queue, including when the last point of Ki was spent
 // on the fourth element. Recovery is part of this card's undo snapshot.
 checkTalentCost(a);
 const actor=a.actor,c=combatFor(actor),feat=feature(actor),pool=ki(actor);
 await actor.setFlag(ID,'adeptProgress',{...progress(actor,c),used:true});
 await pool.update({'system.uses.spent':0});
 const [effect]=await actor.createEmbeddedDocuments('ActiveEffect',[{
  name:'Аватар стихий · полёт 60 футов',type:'base',img:a.img,transfer:false,origin:feat.uuid,
  system:{changes:[{_id:foundry.utils.randomID(),key:'system.attributes.movement.fly',type:'upgrade',value:String(flightBase(actor))}]},
  flags:{[ID]:{adeptFlight:true,adeptCombat:c.id,source:feat.uuid}}
 }]);
 if(!effect?.active||!awakened(actor))throw Error('Не удалось войти в Аватар стихий.');
 tx.results.push({name:actor.name,outcome:'Ци восстановлена · полёт 60 футов · открыты 4 заклинания'});
 return true;
}
export function talentHooks(isGM,enqueue){
 Hooks.on('createCombatant',member=>{
  if(!game.ready||!isGM()||!member.parent.started||!member.actor)return;
  enqueue(async()=>{if(!isRestoring()&&member.actor)await reconcileAdept(member.actor)}).catch(console.error);
 });
 const reconcile=item=>{
  const actor=item.actor;
  if(!actor||!game.ready||!isGM()||isRestoring()||!aura(actor))return;
  if(feature(actor)&&ki(actor)?.system.uses.value>0)return;
  enqueue(async()=>{if(!isRestoring()&&(!feature(actor)||!(ki(actor)?.system.uses.value>0)))await endFlight(actor)}).catch(console.error);
 };
 Hooks.on('updateItem',reconcile);Hooks.on('deleteItem',reconcile);
}
export function breakableEffects(actor){
 const own=actor.effects.filter(e=>e.active&&e.getFlag(ID,'recipe')?.breakAction);
 const here=canvas.scene?.tokens.find(t=>t.actor?.uuid===actor.uuid);
 if(!here)return own;
 for(const t of canvas.scene.tokens){
  if(!t.actor||t.actor.uuid===actor.uuid||distanceAt(here,t)>convertRange(5))continue;
  for(const e of t.actor.effects)if(e.active&&e.getFlag(ID,'recipe')?.adeptIce&&!own.includes(e))own.push(e);
 }
 return own;
}
export async function tremorGround(tx,a,choose){
 if(talentKey(a)!=='tremor')return;
 const choice=await choose(tx,'adept:ground',a.actor,'Дрожь земли · поверхность',[{id:'rough',name:'Рыхлая земля или камень',detail:'Создать труднопроходимую область до расчистки' }]);
 if(choice!=='rough')return;
 const src=a.getUsageToken()??canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid),g=canvas.scene.grid;
 if(!src)return;
 const shape={type:'circle',x:src.x+src.width*g.size/2,y:src.y+src.height*g.size/2,radius:convertRange(10)*g.size/g.distance};
 const area={scene:canvas.scene.id,token:src.uuid,activity:a.uuid,itemData:a.item.toObject(),kind:'adeptRubble',edition:'2014',geometry:[{shapes:[shape],elevation:{bottom:src.elevation,top:src.elevation+convertRange(.05)},levels:[src._source.level],restriction:{enabled:false}}],ledger:{}};
 await a.actor.createEmbeddedDocuments('ActiveEffect',[{name:'Дрожь земли · до расчистки',img:a.img,type:'base',transfer:false,system:{changes:[]},flags:{[ID]:{managed:true,source:a.item.uuid,sourceActor:a.actor.uuid,key:'rubble:'+tx.id,transaction:tx.id,recipe:{area},seconds:null}}}]);
 tx.results.push({name:a.actor.name,outcome:'Труднопроходимая местность · для расчистки снимите эффект «Дрожь земли»'});
}
