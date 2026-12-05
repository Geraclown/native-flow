import {ID} from './rules.mjs';
import {handle} from './transport.mjs';
import {nativeSummonRule} from './summon-rules.mjs';
import {edition,recordedActivity,profile} from './library.mjs';
import {canonicalUuid} from './compatibility.mjs';
import {capture,fingerprint,turn,canSpend,spend,incapacitated,absent,combatFor,isRestoring} from './state.mjs';
import {recordManagedSummon,syncManagedSummons} from './summons.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';

const copy=x=>foundry.utils.deepClone(x);
const geometry=token=>({...token.toObject(),depth:token.depth??1});
export const spellObjectKind=item=>nativeSummonRule(item)?.objectCommand;
const combatTurn=()=>game.combat?.started?`${game.combat.id}:${game.combat.round}:${game.combat.turn}`:`time:${Math.floor(game.time.worldTime/6)}`;
/** Exact-source repair: the installed 2024 sphere has only text utility
 * activities. Supply native Summon/Save data without changing its original Item. */
export function spellObjectActivity(activity){
 const rule=nativeSummonRule(activity.item);if(rule?.objectCommand!=='flaming-sphere')return activity;
 const data=activity.item.toObject(),id=rule.castActivity,original=data.system.activities[id];if(!original)throw Error('Не найдена активность создания пылающего шара.');
 data.system.activities[id]={...original,type:'summon',summon:{mode:'profile'},profiles:[{_id:'nfSphereProfile1',name:activity.item.name,uuid:rule.objectSource,count:'1',level:{min:null,max:null},types:[]}],match:{disposition:true},bonuses:{},target:{override:true,affects:{type:'space',count:'1'},template:{}},range:{override:false},consumption:{...original.consumption,spellSlot:true}};
 data.system.activities.nfSphereSave0001={_id:'nfSphereSave0001',type:'save',name:'Пылающий шар · спасбросок',activation:{type:'special',override:true},consumption:{targets:[],spellSlot:false},range:{override:true,units:'any'},target:{override:true,affects:{type:'creature'},template:{}},duration:{override:true,units:'inst',concentration:false},save:{ability:['dex'],dc:{calculation:'spellcasting',formula:''}},damage:{onSave:'half',parts:[{number:2,denomination:6,bonus:'',types:['fire'],custom:{enabled:false},scaling:{mode:'whole',number:1,formula:''}}]},effects:[]};
 const item=new CONFIG.Item.documentClass(data,{parent:activity.actor});item.prepareFinalAttributes();return item.system.activities.get(id);
}
export function validateSpellObjectPlacement(activity,positions){
 const kind=spellObjectKind(activity.item);if(kind!=='unseen-servant'&&(kind!=='flaming-sphere'||edition(activity.item)!=='2024'))return;
 for(const p of positions){const level=canvas.scene.levels.get(p.level??canvas.level.id),floor=level?.elevation.base;if(!Number.isFinite(floor)||Math.abs(p.elevation-floor)>.01)throw Error('Этот магический объект появляется на полу выбранного уровня сцены.');}
}

const linkedObject=token=>{const link=token?.getFlag(ID,'managedSummon'),effect=link&&fromUuidSync(link.effect,{strict:false});return effect?.getFlag(ID,'spellObject')?effect:null;};
/** These spell projections are forces, not creatures. A harmless familiar is
 * still a creature and must not be excluded by this rule. */
export const intangibleSpellObject=actor=>['spiritual-weapon','flaming-sphere'].includes(linkedObject(actor?.token)?.getFlag(ID,'spellObject')?.kind);
export const nonCreatureSpellObject=actor=>intangibleSpellObject(actor)||linkedObject(actor?.token)?.getFlag(ID,'spellObject')?.kind==='unseen-servant';
// Legacy Fire Bolt's native target field says creature despite its source text
// explicitly allowing an object; Dispel also explicitly accepts magical effects.
export const invalidSpellObjectTarget=(activity,actor)=>intangibleSpellObject(actor)&&['attack','save','damage','heal'].includes(activity.type)||nonCreatureSpellObject(actor)&&activity.item.type!=='weapon'&&activity.target.affects.type==='creature'&&!profile(activity.item).dispelMagic&&!(canonicalUuid(activity.item._stats.compendiumSource??'')==='Compendium.laaru-dnd5-hw.spells.Item.5M8uw6ooTsh9S92G'&&edition(activity.item)==='2014');
/** Empowered Evocation belongs to one damage roll of the original spell cast,
 * not a new allowance each time its ongoing weapon is commanded. */
export async function claimSpellObjectDamageBonus(activity,key){
 const uuid=activity.item.getFlag(ID,'spellObjectAttack');if(!uuid)return true;
 const effect=fromUuidSync(uuid,{strict:false});if(!effect?.active||effect.parent?.uuid!==activity.actor.uuid)return false;
 const claims=copy(effect.getFlag(ID,'spellObject.damageClaims')??{});if(claims[key])return false;
 claims[key]=true;await effect.setFlag(ID,'spellObject.damageClaims',claims);return true;
}
export function spellObjectState(item){
 const effect=fromUuidSync(item.getFlag(ID,'grantedByEffect')??'',{strict:false});if(!effect?.active||effect.parent?.uuid!==item.actor?.uuid)return null;
 const object=effect.getFlag(ID,'spellObject'),summon=effect.getFlag(ID,'recipe')?.summon,token=summon&&game.scenes.get(summon.scene)?.tokens.get(object?.token);
 return object&&token?{effect,object,token}:null;
}
function unchanged(tx,before,clock){
 const after=fingerprint(capture(tx.scope)),currentTurn=turn();
 if(currentTurn!==clock||after!==before){
  // Read-only diagnostic evidence; the conflict still aborts with the full guard.
  Hooks.callAll('nativeFlow.spellObjectConflict',{transaction:tx.id,before:JSON.parse(before),after:JSON.parse(after),turnBefore:clock,turnAfter:currentTurn});
  const error=Error('Участники или ход изменились во время команды.');error.nativeFlowConflict=true;throw error;
 }
}
/** Begin/finish use the existing caster transaction and managed native token. */
export async function beginSpellObject(activity){
 const kind=spellObjectKind(activity.item);if(!kind)return;
 if(kind==='spiritual-weapon')for(const e of activity.actor.effects.filter(e=>e.getFlag(ID,'spellObject')?.kind===kind))await e.delete();
 await syncManagedSummons();
}
export async function finishSpellObject(activity,tx,effect,tokens,api){
 const kind=spellObjectKind(activity.item);if(!kind)return;
 if(tokens.length!==1)throw Error('Для этой команды требуется один магический объект.');
 const token=tokens[0],object={kind,token:token.id,activity:activity.uuid,itemData:activity.item.toObject(),edition:edition(activity.item),createdTurn:combatTurn()};
 await effect.setFlag(ID,'spellObject',object);
 // The native legacy profile is a convenient visual, not a creature with 10 HP.
 // No original Actor/compendium is changed; only this summoned ActorDelta.
 if(['spiritual-weapon','flaming-sphere'].includes(kind))await token.actor.update({'system.attributes.hp.value':0,'system.attributes.hp.max':0,'system.attributes.hp.temp':0,'system.attributes.hp.formula':'','system.attributes.ac.flat':0});
 if(kind==='unseen-servant')await initializeServant(activity,token);
 if(kind==='flaming-sphere'){
  const save=activity.item.system.activities.get('nfSphereSave0001');if(!Number.isFinite(save?.save.dc.value))throw Error('Не удалось вычислить сложность спасброска пылающего шара.');
  await token.update({light:{bright:convertRange(20),dim:convertRange(40),color:'#ff9c36',animation:{type:'flame',speed:2,intensity:3}}},{nativeFlowObjectCommand:true});
  const texture=token.texture.src,assetModule=/^modules\/([^/]+)\//.exec(texture)?.[1];if(assetModule&&!game.modules.has(assetModule))await token.update({'texture.src':activity.item.img},{nativeFlowObjectCommand:true});
  const area={scene:canvas.scene.id,token:token.uuid,activity:activity.uuid,itemData:activity.item.toObject(),kind:'flamingSphere',edition:object.edition,geometry:[],excluded:[token.uuid],damageType:'fire',level:Number(activity.getRollData().item.level),dc:save.save.dc.value,ledger:{},spellImmune:[]};
  await effect.update({[`flags.${ID}.recipe.area`]:area});
 }
 await recordManagedSummon(token);
 // Generate the localized label before creation: Fifthpendium asynchronously
 // strips English brackets from non-spell Items after createItem.
 const commandName=activity.item.name.replace(/\s*\[(?:Spiritual Weapon|Flaming Sphere|Unseen Servant)\]/gi,'').trim();
 await activity.actor.createEmbeddedDocuments('Item',[{name:commandName+(kind==='unseen-servant'?' · приказ слуге':kind==='flaming-sphere'?' · переместить / таран':' · переместить / атаковать'),img:activity.item.img,type:'feat',system:{identifier:'native-flow-spell-object-command',source:{rules:object.edition},activities:{nfObjectCommand1:{_id:'nfObjectCommand1',type:'utility',activation:{type:'special'},consumption:{targets:[],spellSlot:false},target:{affects:{type:'self'},template:{}},range:{units:'self'}}}},flags:{[ID]:{mechanics:{spellObjectCommand:true,native:true,cost:'special'},grantedByEffect:effect.uuid},dnd5e:{dependentOn:effect.uuid}}}]);
 if(kind==='spiritual-weapon')await objectAttack(tx,activity.actor,{effect,object,token},api,'spell-object:initial');
}
export function spiritualWeaponAttack(actor,state){
 const {object}=state,original=recordedActivity(object.activity,object.itemData,actor),level=Number(original.getRollData({deterministic:true}).item.level),dice=object.edition==='2024'?level-1:Math.floor(level/2);
 const data=copy(object.itemData),id=original.id;data.system.activities={};
 // The caster remains the native spell attacker, preserving their multiclass
 // spell ability, proficiency and effects such as Bless. Only reach originates
 // at the weapon: validateObjectTarget handles its five-foot reach separately.
 data.system.activities[id]={_id:id,type:'attack',name:'Атака духовного оружия',activation:{type:'special',override:true},consumption:{targets:[],spellSlot:false},range:{override:true,units:'any'},target:{override:true,affects:{type:'creature',count:'1'},template:{}},duration:{override:true,units:'inst'},attack:{ability:original.ability??'',type:{value:'melee',classification:'spell'},flat:false,bonus:'',critical:{threshold:20}},damage:{includeBase:false,critical:{allow:true},parts:[{number:dice,denomination:8,bonus:'@mod',types:['force'],custom:{enabled:false},scaling:{mode:'',number:null}}]},effects:[]};
 data.flags??={};data.flags[ID]??={};data.flags[ID].spellObjectAttack=state.effect.uuid;
 const item=new CONFIG.Item.documentClass(data,{parent:actor});item.prepareFinalAttributes();return item.system.activities.get(id);
}
function validateObjectTarget(state,target){
 const token=state.token;if(!target?.actor||target.parent.id!==token.parent.id||absent(target.actor,target.parent.id)||linkedObject(target))throw Error('Выберите существо на сцене духовного оружия.');
 if(distanceAt(geometry(token),geometry(target))>convertRange(5)+.01)throw Error('Цель должна находиться в пределах 5 футов от духовного оружия.');
 const size=canvas.scene.grid.size,center=t=>({x:t.x+t.width*size/2,y:t.y+t.height*size/2,elevation:(t.elevation??0)+(t.depth??1)*canvas.scene.grid.distance/2});
 if(CONFIG.Canvas.polygonBackends.move.testCollision(center(geometry(token)),center(geometry(target)),{type:'move',mode:'any'}))throw Error('Цель закрыта сплошной преградой от духовного оружия.');
}
async function objectAttack(tx,actor,state,api,key){
 const targets=canvas.scene.tokens.filter(t=>{try{validateObjectTarget(state,t);return true;}catch{return false;}});
 if(!targets.length){tx.results.push({name:state.token.name,outcome:'Рядом нет цели для атаки'});return;}
 const before=fingerprint(capture(tx.scope)),clock=turn(),uuid=await api.choose(tx,key+':target',actor,'Духовное оружие · цель атаки',targets.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));unchanged(tx,before,clock);
 if(!uuid){if(key==='spell-object:command')throw Error('Атака отменена. Бонусное действие и перемещение восстановлены.');return;}const target=targets.find(t=>t.uuid===uuid);validateObjectTarget(state,target);
 await api.stage(tx,spiritualWeaponAttack(actor,state),[target],key);
}
function validateObjectMove(state,destination,feet,{obstacle=0}={}){
 if(!destination||!['x','y','elevation'].every(k=>Number.isFinite(destination[k])))throw Error('Выберите допустимое место перемещения.');
 const token=state.token,size=canvas.scene.grid.size,center=p=>({x:p.x+token.width*size/2,y:p.y+token.height*size/2,elevation:p.elevation??0}),from=center(geometry(token)),to=center(destination),limit=convertRange(feet);
 const measured=canvas.scene.grid.measurePath([from,to]).distance,vertical=Math.abs(to.elevation-from.elevation);
 if(Math.max(measured,vertical)>limit+.01)throw Error(`Объект можно переместить не дальше ${feet} футов.`);
 const bounds=canvas.dimensions.sceneRect;if(destination.x<bounds.x||destination.y<bounds.y||destination.x+token.width*size>bounds.right||destination.y+token.height*size>bounds.bottom)throw Error('Объект должен остаться на сцене.');
 const rayFrom={...from,elevation:from.elevation+obstacle},rayTo={...to,elevation:to.elevation+obstacle};
 if(CONFIG.Canvas.polygonBackends.move.testCollision(rayFrom,rayTo,{type:'move',mode:'any'}))throw Error('Перемещение магического объекта перекрыто стеной.');
}
export async function useSpellObject(tx,a,api){
 if(!a.item.getFlag(ID,'mechanics')?.spellObjectCommand)return false;
 const state=spellObjectState(a.item);if(!state||state.token.parent.id!==canvas.scene.id)throw Error('Магический объект исчез или находится на другой сцене.');
 if(incapacitated(a.actor)||!canSpend(a.actor,'bonus'))throw Error('Для управления объектом нужно свободное бонусное действие в свой ход.');
 if(state.object.kind==='flaming-sphere')return useFlamingSphere(tx,a,state,api);
 if(state.object.kind==='unseen-servant')return useServant(tx,a,state,api);
 if(state.object.edition==='2024'&&combatFor(a.actor)&&state.object.createdTurn===combatTurn())throw Error('Повторная атака духовного оружия доступна в последующие ходы.');
 const choices=[{id:'attack',name:'Атаковать · бонусное действие'},{id:'move-attack',name:'Переместить до 20 футов и атаковать'},{id:'move',name:'Только переместить до 20 футов'}],before=fingerprint(capture(tx.scope)),clock=turn();
 const selected=await api.choose(tx,'spell-object:command',a.actor,a.item.name,choices);unchanged(tx,before,clock);if(!selected)return true;if(!choices.some(c=>c.id===selected))throw Error('Неизвестная команда магическому объекту.');
 let destination;if(selected!=='attack'){
  tx.destinations??={};destination=tx.destinations.spellObject??tx.position??await api.rpc(api.owner(a.actor),'maneuver-destination',{token:state.token.uuid,maximum:convertRange(20)});unchanged(tx,before,clock);if(!destination)throw Error('Перемещение отменено. Ресурс не потрачен.');validateObjectMove(state,destination,20);tx.destinations.spellObject=copy(destination);
 }
 await spend(a.actor,'bonus');api.recordAction(tx,a.actor,'bonus');
 if(destination){await state.token.move({...destination,action:'displace'},{nativeFlowObjectCommand:true,animate:true});await recordManagedSummon(state.token);tx.results.push({name:state.token.name,outcome:'Магический объект перемещён'});}
 if(selected!=='move')await objectAttack(tx,a.actor,state,api,'spell-object:command');return true;
}
export function registerSpellObjects(){
 handle('servant-task',servantTask);
 Hooks.on('preMoveToken',(token,_move,options)=>{if(!game.ready||isRestoring()||options.isUndo||options.nativeFlowRestore||options.nativeFlowObjectCommand||!linkedObject(token))return;ui.notifications.warn('Используйте команду магическому объекту в панели заклинателя.');return false;});
}

/** First contact along the commanded path. A sphere stops at the first creature,
 * rather than passing through one to hit a chosen creature farther away. */
function sphereCollision(token,destination){
 const start=geometry(token),size=canvas.scene.grid.size,step={x:destination.x-start.x,y:destination.y-start.y,elevation:destination.elevation-start.elevation};let first=null;
 for(const target of canvas.scene.tokens){
  if(!target.actor||target.id===token.id||nonCreatureSpellObject(target.actor)||absent(target.actor,target.parent.id))continue;
  const point=geometry(target);let enter=0,exit=1;
  for(const [axis,extent,other]of [['x',token.width*size,target.width*size],['y',token.height*size,target.height*size],['elevation',(token.depth??1)*canvas.scene.grid.distance,(target.depth??1)*canvas.scene.grid.distance]]){
   const low=point[axis]-extent,high=point[axis]+other,origin=start[axis]??0,delta=step[axis]??0;
   if(Math.abs(delta)<.00001){if(origin<=low+.01||origin>=high-.01){enter=2;break;}continue;}
   const t1=(low-origin)/delta,t2=(high-origin)/delta;enter=Math.max(enter,Math.min(t1,t2));exit=Math.min(exit,Math.max(t1,t2));
  }
  // Touching an edge or corner without entering the creature's space is not a ram.
  if(enter>=exit-.00001||exit<.00001||enter<0||enter>=1-.00001||first&&enter>=first.at)continue;
  first={target,at:enter};
 }
 return first?{target:first.target,position:{...destination,x:start.x+step.x*first.at,y:start.y+step.y*first.at,elevation:start.elevation+step.elevation*first.at}}:null;
}
async function useFlamingSphere(tx,a,state,api){
 if(state.object.rammedTurn===combatTurn())throw Error('После тарана шар больше не перемещается в этот ход.');
 const before=fingerprint(capture(tx.scope)),clock=turn();tx.destinations??={};
 const chosen=tx.destinations.spellObject??tx.position??await api.rpc(api.owner(a.actor),'maneuver-destination',{token:state.token.uuid,maximum:convertRange(30)});unchanged(tx,before,clock);if(!chosen)throw Error('Перемещение шара отменено. Ресурс не потрачен.');
 if(!['x','y','elevation'].every(k=>Number.isFinite(chosen[k])))throw Error('Выберите допустимое место перемещения шара.');
 const start=state.token._source;if(Math.hypot(chosen.x-start.x,chosen.y-start.y,chosen.elevation-start.elevation)<.01)throw Error('Выберите новое место шара. Бонусное действие не потрачено.');
 if(state.object.edition==='2024'){const level=canvas.scene.levels.get(chosen.level??state.token.level??canvas.level.id);if(!Number.isFinite(level?.elevation.base)||Math.abs(chosen.elevation-level.elevation.base)>.01)throw Error('Сфера должна закончить перемещение на полу выбранного уровня сцены.');}
 if(Math.abs(chosen.elevation-state.token._source.elevation)>convertRange(5)+.01)throw Error('Шар катится по полу и преодолевает препятствия не выше 5 футов.');
 const collision=sphereCollision(state.token,chosen),destination=collision?.position??chosen;validateObjectMove(state,destination,30,{obstacle:convertRange(5)});tx.destinations.spellObject=copy(chosen);
 await spend(a.actor,'bonus');api.recordAction(tx,a.actor,'bonus');await state.token.move({...destination,action:'displace'},{nativeFlowObjectCommand:true,animate:true});await recordManagedSummon(state.token);
 if(collision){await state.effect.setFlag(ID,'spellObject.rammedTurn',combatTurn());await api.areaHit(tx,{effect:state.effect,...copy(state.effect.getFlag(ID,'recipe').area)},[collision.target],'ram');}
 else tx.results.push({name:state.token.name,outcome:'Пылающий шар перемещён'});
 return true;
}

/** Laaru's native profile points to the different Living Unseen Servant monster
 * (4 HP, a slam, construct immunities and blindsight). Only this ActorDelta is
 * corrected to the actual spell's prescribed force; the compendium stays intact. */
async function initializeServant(activity,token){
 const actor=token.actor,name=activity.item.name.replace(/\s*(?:\[Unseen Servant\]|\/\s*Unseen Servant)$/i,'').trim();
 if(actor.items.size)await actor.deleteEmbeddedDocuments('Item',actor.items.map(i=>i.id));
 if(actor.effects.size)await actor.deleteEmbeddedDocuments('ActiveEffect',actor.effects.map(e=>e.id));
 await actor.update({name,'system.attributes.hp':{value:1,max:1,temp:0,formula:'1'},'system.attributes.ac.calcs':['flat'],'system.attributes.ac.flat':10,'system.abilities.str.value':2,'system.traits.size':'med','system.attributes.movement':{walk:15,burrow:0,climb:0,fly:0,swim:0,units:'ft',hover:false},'system.attributes.senses':{darkvision:0,blindsight:0,tremorsense:0,truesight:0,units:'ft',special:''},'system.attributes.spellcasting':'','system.details.type':{value:'custom',custom:'Магическая сила',subtype:'',swarm:''},'system.details.biography.value':activity.item.system.description.value,'system.traits.di':{value:[],bypasses:[],custom:''},'system.traits.dr':{value:[],bypasses:[],custom:''},'system.traits.dv':{value:[],bypasses:[],custom:''},'system.traits.ci':{value:[],custom:''},'system.traits.languages':{value:[],custom:''}});
 await actor.toggleStatusEffect('invisible',{active:true});await token.update({name,width:1,height:1,sight:{enabled:false}},{nativeFlowObjectCommand:true});
}
export async function servantTask({actor:uuid}){
 const actor=fromUuidSync(uuid,{strict:false});if(!actor?.isOwner)throw Error('Нет прав на приказ слуге.');
 return foundry.applications.api.DialogV2.prompt({window:{title:'Невидимый слуга · простая задача'},content:'<p>Опишите простую работу с предметами: принести вещь, убрать, сложить одежду, подать пищу. Приказ останется в карточке и на слуге до следующей команды.</p><input name="task" type="text" maxlength="500" required>',ok:{label:'Приказать',callback:(_event,button)=>button.form.elements.task.value.trim()},rejectClose:false});
}
async function useServant(tx,a,state,api){
 const choices=[{id:'move',name:'Переместить до 15 футов'},{id:'task',name:'Поручить простую работу с предметом'},{id:'move-task',name:'Переместить и поручить работу'},{id:'door',name:'Открыть / закрыть незапертую дверь'},{id:'move-door',name:'Переместить и открыть / закрыть дверь'}],before=fingerprint(capture(tx.scope)),clock=turn();
 const mode=await api.choose(tx,'servant:command',a.actor,a.item.name,choices);unchanged(tx,before,clock);if(!mode)return true;if(!choices.some(c=>c.id===mode))throw Error('Неизвестный приказ слуге.');
 const caster=canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid);if(!caster)throw Error('Нужен токен заклинателя на сцене.');
 let destination,door,task;tx.destinations??={};
 if(mode.startsWith('move')){
  destination=tx.destinations.servant??tx.position??await api.rpc(api.owner(a.actor),'maneuver-destination',{token:state.token.uuid,maximum:convertRange(15)});unchanged(tx,before,clock);if(!destination)throw Error('Перемещение слуги отменено.');validateObjectMove(state,destination,15);
  const floor=canvas.scene.levels.get(destination.level??state.token.level??canvas.level.id)?.elevation.base;if(!Number.isFinite(floor)||Math.abs(destination.elevation-floor)>.01)throw Error('Слуга перемещается по земле выбранного уровня сцены.');tx.destinations.servant=copy(destination);
 }
 const after=destination?{...geometry(state.token),...destination}:geometry(state.token),tooFar=!!destination&&distanceAt(geometry(caster),after)>convertRange(60)+.01;
 if(!tooFar&&mode.endsWith('task')){
  task=tx.servantTask??await api.rpc(api.owner(a.actor),'servant-task',{actor:a.actor.uuid});unchanged(tx,before,clock);if(typeof task!=='string'||!task.trim()||task.length>500)throw Error('Задание слуге отменено.');tx.servantTask=task.trim();
 }
 if(!tooFar&&mode.endsWith('door')){
  const doors=canvas.scene.walls.filter(w=>w.door&&w.ds!==CONST.WALL_DOOR_STATES.LOCKED&&distanceAt(after,{x:(w.c[0]+w.c[2])/2,y:(w.c[1]+w.c[3])/2,width:0,height:0,depth:0,elevation:after.elevation})<=convertRange(5)+.01);
  const uuid=await api.choose(tx,'servant:door',a.actor,'Дверь рядом со слугой',doors.map((d,i)=>({id:d.uuid,name:'Дверь '+(i+1),detail:d.ds===CONST.WALL_DOOR_STATES.OPEN?'Закрыть':'Открыть'})));unchanged(tx,before,clock);door=doors.find(d=>d.uuid===uuid);if(!door||canvas.scene.walls.get(door.id)!==door||!door.door||door.ds===CONST.WALL_DOOR_STATES.LOCKED||distanceAt(after,{x:(door.c[0]+door.c[2])/2,y:(door.c[1]+door.c[3])/2,width:0,height:0,depth:0,elevation:after.elevation})>convertRange(5)+.01)throw Error('Нужна незапертая дверь в пределах 5 футов от слуги.');
 }
 await spend(a.actor,'bonus');api.recordAction(tx,a.actor,'bonus');
 if(tooFar){await state.effect.delete();await syncManagedSummons();tx.results.push({name:state.token.name,outcome:'Приказ выводит слугу за пределы 60 футов от заклинателя. Заклинание окончено'});return true;}
 if(destination){await state.token.move({...destination,action:'displace'},{nativeFlowObjectCommand:true,animate:true});await state.token.object?.movementAnimationPromise;await recordManagedSummon(state.token);}
 if(task){await state.effect.setFlag(ID,'spellObject.task',tx.servantTask);tx.results.push({name:state.token.name,outcome:'Приказ: '+tx.servantTask});}
 if(door){tx.rogueDoors??=[];tx.rogueDoors.push({uuid:door.uuid,before:door.ds,after:door.ds===CONST.WALL_DOOR_STATES.OPEN?CONST.WALL_DOOR_STATES.CLOSED:CONST.WALL_DOOR_STATES.OPEN});await door.update({ds:tx.rogueDoors.at(-1).after});tx.results.push({name:state.token.name,outcome:'Дверь '+(door.ds===CONST.WALL_DOOR_STATES.OPEN?'открыта':'закрыта')});}
 if(destination&&!task&&!door)tx.results.push({name:state.token.name,outcome:'Слуга перемещён'});return true;
}
