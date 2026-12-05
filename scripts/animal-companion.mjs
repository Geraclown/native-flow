import {ID} from './rules.mjs';
import {beastMasterKind,primalStates} from './beast-master.mjs';
import {clone,actors,isRestoring,incapacitated,combatFor,economy,extraAttacks} from './state.mjs';
import {recordManagedSummon} from './summons.mjs';
import {applyEffects} from './effects.mjs';
import {mechanicIdentifier} from './compatibility.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';

const level=a=>Number(a?.classes?.ranger?.system.levels)||0;
const feature=(a,kind)=>a?.items.find(i=>beastMasterKind(i)===kind&&!i.getFlag(ID,'formStored'));
const tokenOf=a=>canvas.scene?.tokens.find(t=>t.actor?.uuid===a?.uuid);
const record=a=>a?.getFlag(ID,'animalCompanion');
const live=e=>e.active&&!e.duration?.expired&&!(Number(e.getFlag(ID,'seconds'))>0&&game.time.worldTime>=Number(e.getFlag(ID,'started'))+Number(e.getFlag(ID,'seconds')));
export const animalOwner=a=>{const r=record(a),owner=r?.owner&&fromUuidSync(r.owner,{strict:false});return owner&&!r.replaced&&(owner.getFlag(ID,'form')?r.bondActive!==false:level(owner)>=3&&feature(owner,'animal'))?owner:null;};
export const animalStates=owner=>owner.effects.filter(e=>e.getFlag(ID,'animalCompanion')).map(effect=>({effect,token:game.scenes.get(effect.getFlag(ID,'recipe')?.summon?.scene)?.tokens.get(effect.getFlag(ID,'animalCompanion').token)})).filter(s=>s.token?.actor);
const state=a=>animalStates(a).find(s=>!record(s.token.actor)?.replaced);
export const animalScope=a=>record(a.actor)||['animal','training','share'].includes(beastMasterKind(a.item))?canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid):[];

export function adaptAnimalCompanionData(source){
 for(const a of Object.values(source.system?.activities??{}))if(a.flags?.[ID]?.animalCommand||a.flags?.[ID]?.animalPounceBite)a.flags[ID].independentActivity=true;
 const kind=beastMasterKind(source);if(!['animal','training'].includes(kind))return;
 source.flags??={};source.flags[ID]??={};source.flags[ID].mechanics={...source.flags[ID].mechanics,native:true,beastMaster:kind};
 if(source.flags[ID].animalCompanionAdapter===1)return;
 const as=source.system.activities??={};
 const command=(id,name,kind,type)=>({_id:id,name,type:'utility',activation:{type},consumption:{targets:[],spellSlot:false},range:{units:'self',override:true},target:{override:true,affects:{type:'self'}},flags:{[ID]:{animalCommand:kind,independentActivity:true}}});
 if(kind==='animal'){
  const a=as.dnd5eactivity000;if(a?.type==='summon'){
   a.flags??={};a.flags[ID]={...a.flags[ID],animalCreate:true};a.activation={...a.activation,type:'hour',value:8};a.consumption={...a.consumption,spellSlot:false,targets:[]};
   a.match={proficiency:false,attacks:false,saves:false,disposition:true};a.bonuses={...a.bonuses,ac:'',hd:'',hp:'',attackDamage:'',saveDamage:''};
   a.creatureSizes=['tiny','sm','med'];a.creatureTypes=['beast'];a.range={units:'ft',value:'5',override:true};a.target={override:true,affects:{type:'space',count:'1'}};
   // The installed third preset accidentally repeats Hawk instead of Mastiff.
   for(const p of a.profiles??[])if(p._id==='eYYNkoy6zoNm06dG'&&p.uuid.endsWith('.rMJ9j4GirmFIl2c5'))p.uuid='Compendium.laaru-dnd5-hw.monsters.Actor.xGuwh46ubTwb66oI';
  }
  for(const [suffix,kind,name]of [['Attack','attack','Атака'],['Dash','dash','Рывок'],['Disengage','disengage','Отход'],['Help','help','Помощь']]){const id=('nfAnimal'+suffix).slice(0,16).padEnd(16,'0');as[id]??=command(id,'Приказ спутнику · '+name,kind,'action');}
 }else{
  if(as.dnd5eactivity000?.type==='utility')as.dnd5eactivity000={...as.dnd5eactivity000,...command('dnd5eactivity000','Особая тренировка · Рывок','dash','bonus')};
  for(const [suffix,kind,name]of [['Disengage','disengage','Отход'],['Help','help','Помощь']]){const id=('nfTrain'+suffix).padEnd(16,'0');as[id]??=command(id,'Особая тренировка · '+name,kind,'bonus');}
 }
 source.flags[ID].animalCompanionAdapter=1;
}
export function validateAnimalSource(a,source){
 if(!a.flags?.[ID]?.animalCreate)return;
 if(source.type!=='npc'||source.system.details.type?.value!=='beast'||!['tiny','sm','med'].includes(source.system.traits.size)||Number(source.system.details.cr)>.25)throw Error('Спутник 2014 должен быть зверем не крупнее Среднего с ПО не выше 1/4.');
}
export function validateAnimalActivity(a,targets=[]){
 const flags=a.flags?.[ID]??{};
 if(flags.animalCreate){if(level(a.actor)<3||!feature(a.actor,'animal'))throw Error('Нужны 3-й уровень следопыта и особенность «Спутник следопыта».');if(combatFor(a.actor))throw Error('Связь со зверем занимает 8 часов вне боя.');if(state(a.actor)?.token.actor.system.attributes.hp.value>0||primalStates(a.actor).length)throw Error('У следопыта уже есть живой спутник.');}
 if(flags.animalCommand){
  if(level(a.actor)<3||!feature(a.actor,'animal'))throw Error('Для приказа нужны 3-й уровень следопыта и особенность «Спутник следопыта».');
  const pet=state(a.actor)?.token.actor;if(!pet||pet.system.attributes.hp.value<=0)throw Error('Нет действующего спутника следопыта.');
  if(incapacitated(a.actor))throw Error('Нельзя отдавать приказ в недееспособном состоянии.');
  const source=tokenOf(a.actor),target=tokenOf(pet);if(!source?.object||!target?.object||a.actor.statuses.has('silenced')||pet.statuses.has('deafened')||CONFIG.Canvas.polygonBackends.sound.testCollision(source.object.center,target.object.center,{type:'sound',mode:'any'}))throw Error('Спутник должен слышать устный приказ.');
  if(a.activation.type==='bonus'){
   if(level(a.actor)<7||!feature(a.actor,'training'))throw Error('Для бонусного приказа нужна Особая тренировка.');
   const c=combatFor(pet),budget=economy(pet);if(c&&budget.turn?.startsWith(c.id+':'+c.round+':')&&budget.attacks>0)throw Error('В этот раунд зверь уже атаковал; бонусный приказ недоступен.');
  }
 }
 if(flags.animalPounceBite){const allowance=record(a.actor)?.pounce;if(!allowance||allowance.turn!==economy(a.actor).turn||targets.length!==1||targets[0].uuid!==allowance.target||!targets[0].actor.statuses.has('prone'))throw Error('Для укуса после наскока нужна распластанная цель этого наскока в текущий ход.');}
}
export function animalActionAllowed(actor,cost,{attack=false,dodge=false,commonKind=null,activity=null}={}){
 const owner=animalOwner(actor);if(!owner||cost!=='action'||!combatFor(actor)||dodge||incapacitated(owner)||!tokenOf(owner))return true;
 const command=actor.effects.find(e=>live(e)&&e.getFlag(ID,'recipe')?.animalCommand)?.getFlag(ID,'recipe').animalCommand;
 return !!command&&(command.kind==='attack'?attack:command.kind===(commonKind??activity?.flags?.[ID]?.animalCommon));
}
export function animalAttacks(actor){const owner=animalOwner(actor);return owner&&level(owner)>=11&&feature(owner,'fury')?2:null;}
export async function beginAnimalSummon(a){
 if(!a.flags?.[ID]?.animalCreate)return;
 for(const s of animalStates(a.actor)){await s.token.actor.setFlag(ID,'animalCompanion',{...record(s.token.actor),replaced:true});await recordManagedSummon(s.token);}
}
export async function finishAnimalSummon(a,tx,effect,tokens){
 if(!a.flags?.[ID]?.animalCreate)return;
 for(const token of tokens){const pet=token.actor,base={ac:pet.system.attributes.ac.value,hp:pet.system.attributes.hp.max,skills:Object.entries(pet.system.skills).filter(([,v])=>v.value>=1).map(([k])=>k),saves:Object.entries(pet.system.abilities).filter(([,v])=>v.proficient>=1).map(([k])=>k),magic:pet.itemTypes.weapon.filter(i=>i.system.properties.has('mgc')).map(i=>i.id)};
  await effect.setFlag(ID,'animalCompanion',{token:token.id});await pet.setFlag(ID,'animalCompanion',{owner:a.actor.uuid,source:a.item.uuid,base});await configureAnimal(pet,a.actor,{initial:true});await recordManagedSummon(token);
 }
 await syncAnimalCombat();
}
async function configureAnimal(pet,owner,{initial=false}={}){
 if(owner.getFlag(ID,'form')||pet.getFlag(ID,'form'))return; // Native transformation owns the active form; resume the unchanged bond after restoration.
 const r=record(pet),n=level(owner),bondFeature=feature(owner,'animal'),eligible=n>=3&&!!bondFeature&&!r?.replaced;if(!r?.base)return;
 const pb=eligible?owner.system.attributes.prof:0,training=eligible&&n>=7&&!!feature(owner,'training'),skills=Object.entries(pet.system.skills).filter(([,v])=>v.value>=1).map(([k])=>k),saves=Object.entries(pet.system.abilities).filter(([,v])=>v.proficient>=1).map(([k])=>k),stamp=JSON.stringify([eligible,n,pb,training,skills,saves,bondFeature?.uuid]);if(r.stats===stamp&&!initial)return;
 const base=r.base,hp=pet.system.attributes.hp,max=eligible?Math.max(base.hp,4*n):base.hp;
 await pet.update({'system.attributes.hp.max':max,'system.attributes.hp.value':initial?max:hp.value===0?0:Math.max(0,hp.value+max-(r.hpBase??base.hp)),[`flags.${ID}.animalCompanion`]:{...r,stats:stamp,hpBase:max,bondActive:eligible,source:eligible?bondFeature.uuid:r.source},...(eligible?{'flags.dnd5e.summon.origin':bondFeature.uuid}:{})});
 const change=(key)=>({key,type:'add',value:String(pb),phase:'initial'}),changes=[change('system.attributes.ac.bonus'),change('system.rolls.attack.bonus'),...['mwak','rwak','msak','rsak'].map(k=>change('system.rolls.damage.'+k+'.bonus')),...skills.map(k=>change('system.skills.'+k+'.roll.bonus')),...saves.map(k=>change('system.abilities.'+k+'.save.roll.bonus'))];
 const bond=pet.effects.find(e=>e.getFlag(ID,'animalBond'));if(bond)await bond.update({'system.changes':changes,disabled:!eligible});else await pet.createEmbeddedDocuments('ActiveEffect',[{name:'Связь со спутником',type:'base',disabled:!eligible,system:{changes},flags:{[ID]:{animalBond:true}}}]);
 for(const item of pet.items){const attacks=item.system.activities?.filter(a=>a.type==='attack')??[];if(!attacks.length)continue;const update={};if(item.type==='weapon'){update['system.equipped']=true;update['system.properties']=[...new Set([...item.system.properties].filter(p=>p!=='mgc').concat(training||base.magic.includes(item.id)?['mgc']:[]))];}
  for(const a of attacks)update['system.activities.'+a.id+'.flags.'+ID+'.animalAttack']=true;
  if(item.id==='oenGStmhn61usQX3'&&!item.system.activities.has('nfAnimalPounce01')){const a=clone(attacks[0].toObject());a._id='nfAnimalPounce01';a.name='Укус после наскока';a.activation={...a.activation,type:'bonus'};a.flags??={};a.flags[ID]={...a.flags[ID],animalPounceBite:true,animalAttack:true,independentActivity:true};update['system.activities.'+a._id]=a;}
  if(Object.keys(update).length)await item.update(update);
 }
 if(!eligible){const commands=pet.effects.filter(e=>e.getFlag(ID,'recipe')?.animalCommand);if(commands.length)await pet.deleteEmbeddedDocuments('ActiveEffect',commands.map(e=>e.id));}
 return true;
}
export async function resolveAnimalCommand(tx,a){
 const kind=a.flags?.[ID]?.animalCommand;if(!kind)return false;validateAnimalActivity(a);const pet=state(a.actor).token.actor;
 for(const e of pet.effects.filter(e=>e.getFlag(ID,'recipe')?.animalCommand))await e.delete();
 await applyEffects(a,tx,[pet],{extra:{animalCommand:{kind},expiry:'targetNextEnd',seconds:12,replaceNative:true}});
 // This feature grants exactly one personal weapon attack, even in a
 // multiclass with a larger ordinary Extra Attack count.
 if(kind==='attack'&&a.activation.type==='action'&&a.actor.items.some(i=>mechanicIdentifier(i)==='extra-attack')){const budget=economy(a.actor);budget.attacks=Math.max(budget.attacks,extraAttacks(a.actor)-1);await a.actor.setFlag(ID,'budget',budget);}
 tx.results.push({name:pet.name,outcome:'Получен приказ · '+({attack:'Атака',dash:'Рывок',disengage:'Отход',help:'Помощь'}[kind]??kind)});return true;
}
export async function animalTurn(pet,combat,{common}){
 const owner=animalOwner(pet);if(!owner||incapacitated(pet)||incapacitated(owner)||!tokenOf(owner)||pet.effects.some(e=>live(e)&&e.getFlag(ID,'recipe')?.animalCommand))return;
 await common({id:foundry.utils.randomID(),name:'Спутник · Уклонение',scope:[pet.uuid]},pet,{kind:'dodge'});await pet.setFlag(ID,'budget',{...economy(pet),combat:combat.id,action:1});
}
export async function syncAnimalCombat(combat=game.combat){
 if(!combat||combat.scene?.id!==canvas.scene?.id)return;
 for(const token of canvas.scene.tokens){if(!record(token.actor))continue;const owner=animalOwner(token.actor),existing=combat.combatants.find(c=>c.tokenId===token.id);if(!owner){if(existing?.getFlag(ID,'animalCompanionOwner'))await existing.unsetFlag(ID,'animalCompanionOwner');continue;}const parent=combat.combatants.find(c=>c.actor?.uuid===owner.uuid&&!c.getFlag(ID,'extraTurn'));if(!parent)continue;const data={initiative:parent.initiative,[`flags.${ID}.animalCompanionOwner`]:owner.uuid};
  if(!existing)await combat.createEmbeddedDocuments('Combatant',[{tokenId:token.id,actorId:token.actorId,sceneId:canvas.scene.id,...data}]);else if(existing.initiative!==parent.initiative||existing.getFlag(ID,'animalCompanionOwner')!==owner.uuid)await existing.update(data,{turnEvents:false});
 }
}
export function orderAnimalTurns(combat){for(const c of [...combat.turns]){const owner=c.getFlag(ID,'animalCompanionOwner'),parent=owner&&combat.turns.find(t=>t.actor?.uuid===owner&&!t.getFlag(ID,'extraTurn'));if(!parent)continue;combat.turns.splice(combat.turns.indexOf(c),1);combat.turns.splice(combat.turns.indexOf(parent)+1,0,c);}return combat.turns;}
export async function animalHit(tx,key,a,target,{roll,straightMovement,saveOptions,automaticFailure,optionalBonus,applyInfusionStatus}){
 if(!record(a.actor)||!a.flags?.[ID]?.animalAttack)return;
 const mastiff=a.item.id==='Qpsy3P4GLQLdcscB',panther=a.item.id==='NCG1t5moqp4LXIhL';if(!mastiff&&!panther)return;
 if(panther){const source=tokenOf(a.actor),path=source?.movementHistory??[],end=path.at(-1),start=path.at(-2);if(!start||straightMovement(path)<convertRange(20)-.01)return;const dx=end.x-start.x,dy=end.y-start.y,size=canvas.scene.grid.size,x=target.x+(target.width-source.width)*size/2-end.x,y=target.y+(target.height-source.height)*size/2-end.y;if(dx*x+dy*y<=0||Math.abs(dx*y-dy*x)>Math.max(Math.abs(dx),Math.abs(dy))*size*.25)return;}
 const dc=mastiff?11:12,saveKey=key+':animal-prone:'+target.id,rs=await roll(tx,'save:'+saveKey,{actor:target.actor.uuid,kind:'save',config:{ability:'str',target:dc,rolls:[{options:saveOptions(a,target,'str')}]},label:a.item.name+' · Сила'}),result=await optionalBonus(tx,saveKey,target.actor,rs[0],'save'),failed=automaticFailure(target.actor,'str')||result.total<dc;
 if(failed&&!target.actor.system.traits.ci.value.has('prone'))await applyInfusionStatus(tx,target.actor,'prone');
 if(panther&&target.actor.statuses.has('prone'))await a.actor.setFlag(ID,'animalCompanion',{...record(a.actor),pounce:{target:target.uuid,turn:economy(a.actor).turn}});
 tx.results.push({name:target.name,token:target.uuid,outcome:failed?'fail':'save',save:result.total});
}
export async function reconcileAnimal(){if(isRestoring())return;for(const owner of actors().filter(a=>!record(a)))for(const s of animalStates(owner))if(await configureAnimal(s.token.actor,owner))await recordManagedSummon(s.token);await syncAnimalCombat();}
export function registerAnimal({enqueue,isGM}){for(const hook of ['updateActor','updateItem','createItem','deleteItem','createActiveEffect','deleteActiveEffect'])Hooks.on(hook,()=>{if(game.ready&&isGM()&&!isRestoring())enqueue(reconcileAnimal);});}
