import {initSpirit} from './ebon-blade.mjs';
import {validateAnimalSource,beginAnimalSummon,finishAnimalSummon} from './animal-companion.mjs';
import {steedActivity,prepareSteedSummon,beginSteedSummon,finishSteedSummon} from './steed.mjs';
import {beginPrimalSummon,finishPrimalSummon} from './beast-master.mjs';
import {beginSteelSummon,finishSteelSummon} from './battle-smith.mjs';
import {beginSpellObject,finishSpellObject,validateSpellObjectPlacement} from './spell-objects.mjs';
import {demonActivity,prepareDemonSummon,validateDemonSource,demonControl,finishDemonSummon} from './demon-summons.mjs';
import {gm} from './transport.mjs';
import {conjureActivity,prepareConjureOrigin,validateConjureSource,validateConjurePlacement} from './controlled-summons.mjs';
import {familiarActivity,beginFamiliarSummon,finishFamiliarSummon} from './familiar.mjs';
import {nativeSummonRule} from './summon-rules.mjs';
import {ID,escapeHTML as esc} from './rules.mjs';
import {guardSnapshot,capture,fingerprint,turn,clone,absent} from './state.mjs';
import {recordedActivity,identifier} from './library.mjs';
import {durationSeconds} from './effects.mjs';
import {rangeDistance} from './conditions.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {fogObscures} from './areas.mjs';
import {ensureSummonTemplate,createManagedSummon,assignSummonInitiative} from './summons.mjs';

const sourceToken=a=>canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid);
export async function nativeSummonSource({actor,activity,itemData,profile}){
 const owner=fromUuidSync(actor);if(!owner?.isOwner)throw new Error('Нет прав на выбор призыва.');
 const a=conjureActivity(steedActivity(familiarActivity(recordedActivity(activity,itemData,owner)))),p=a.availableProfiles.find(x=>x._id===profile);if(!p)throw new Error('Профиль призыва недоступен.');
 return a.queryActor(p);
}
/** GM chooses the complete native group in one screen. Each row opens the
 * system's CR/type-filtered Actor picker; defaults can be kept for a uniform group. */
export async function nativeSummonGroupSources({actor,activity,itemData,profile,count,source}){
 if(!game.user.isGM||!Number.isInteger(count)||count<1||count>64)throw Error('Состав демонов выбирает мастер.');
 const caster=fromUuidSync(actor),a=recordedActivity(activity,itemData,caster),p=a.availableProfiles.find(x=>x._id===profile),initial=await fromUuid(source);if(!caster||!p||!initial)throw Error('Недоступен исходный профиль группы.');
 const chosen=Array(count).fill(initial),draw=(root,index)=>{const row=root.querySelector(`[data-member="${index}"]`);row.querySelector('img').src=chosen[index].img;row.querySelector('span').textContent=chosen[index].name;};
 return foundry.applications.api.DialogV2.wait({modal:true,window:{title:`Мастер · состав группы (${count})`},position:{width:520},content:`<p>Для каждого существа можно выбрать свой блок характеристик в пределах опасности ${esc(p.cr)}.</p><button type="button" data-repeat>Все как первый</button><div style="max-height:420px;overflow:auto">${chosen.map((d,i)=>`<button type="button" data-member="${i}" style="display:flex;align-items:center;gap:8px;width:100%"><b>${i+1}.</b><img src="${esc(d.img)}" alt="" width="32" height="32"><span>${esc(d.name)}</span><i class="fas fa-pen"></i></button>`).join('')}</div>`,buttons:[{action:'confirm',label:'Подтвердить состав',default:true,callback:()=>chosen.map(d=>d.uuid)},{action:'cancel',label:'Отменить призыв',callback:()=>false}],close:()=>false,rejectClose:false,
  render:(_event,dialog)=>{
   const root=dialog.element;root.querySelector('[data-repeat]').addEventListener('click',event=>{event.preventDefault();chosen.fill(chosen[0]);chosen.forEach((_,i)=>draw(root,i));});
   for(const button of root.querySelectorAll('[data-member]'))button.addEventListener('click',async event=>{event.preventDefault();event.stopPropagation();const confirm=root.querySelector('[data-action="confirm"]');confirm.disabled=true;try{const uuid=await a.queryActor(p),doc=uuid&&await fromUuid(uuid);if(doc){const index=Number(button.dataset.member);chosen[index]=doc;draw(root,index);}}finally{confirm.disabled=false;}});
  }
 });
}
export async function nativeSummonPlacement({actor,template,templates,count,size}){
 const caster=fromUuidSync(actor),list=(templates??Array(count).fill(template)).map(uuid=>fromUuidSync(uuid));if(!caster?.isOwner||!Number.isInteger(count)||count<1||count>64||list.length!==count||list.some(base=>!base?.isOwner))throw new Error('Некорректное размещение призыва.');
 const tokens=list.map(base=>{let token=base.prototypeToken;if(size){const config=CONFIG.DND5E.actorSizes[size];if(!config)throw new Error('Неизвестный размер призыва.');token=token.clone({width:config.token??1,height:config.token??1});}return token;});
 const placed=await dnd5e.canvas.TokenPlacement.place({origin:sourceToken({actor:caster}),tokens});
 return placed.map(p=>Object.fromEntries(['x','y','elevation','level','rotation','index'].map(k=>[k,clone(p[k])])));
}

export async function validateNativeSummonSource(activity,profile,source){
 if(source?.documentName!=='Actor'||source.type!=='npc')throw new Error('Выберите родной блок характеристик призванного существа.');
 validateAnimalSource(activity,source);
 if(activity.summon.mode!=='cr'&&source.uuid!==profile.uuid)throw new Error('Источник не соответствует выбранному профилю.');
 if(activity.summon.mode==='cr'){
  const max=new CONFIG.Dice.BasicRoll(profile.cr||'0',activity.getRollData({deterministic:true}));await max.evaluate();
  if(source.system.details.cr>max.total)throw new Error('Опасность существа превышает предел призыва.');
  if(profile.types.size&&!profile.types.has(source.system.details.type?.value))throw new Error('Этот тип существа недоступен для призыва.');
 }
}
// A spell creates a creature at a point, not at an already-visible creature.
// Test the geometry itself so an invisible summon does not hide its own space.
function summonPlacementVisible(caster,target){
 const senses=caster.actor.system.attributes.senses,distance=distanceAt(caster,target);
 const blind=convertRange(Number(senses.blindsight??senses.ranges?.blindsight)||0,senses.units??'ft');
 if(caster.actor.statuses.has('blinded')&&blind<distance)return false;
 if(fogObscures(caster,target)&&blind<distance)return false;
 return !summonRayBlocked(caster,target,'sight');
}
function summonRayBlocked(source,target,type){
 const grid=canvas.scene.grid,point=t=>({x:t.x+t.width*grid.size/2,y:t.y+t.height*grid.size/2,elevation:(t.elevation??0)+(t.depth??1)*grid.distance/2});
 return CONFIG.Canvas.polygonBackends[type].testCollision(point(source),point(target),{type,mode:'any'});
}
export function validateNativeSummonPositions(activity,template,positions,count,size,constraints=nativeSummonRule(activity.item),templates=null){
 if(!Array.isArray(positions)||positions.length!==count)throw new Error('Разместите точное число призванных существ.');
 validateSpellObjectPlacement(activity,positions);
 const caster=sourceToken(activity);if(!caster)throw new Error('Для призыва нужен токен заклинателя на сцене.');
 const dimension=CONFIG.DND5E.actorSizes[size]?.token,limit=constraints?.range??rangeDistance(activity),rule=constraints,grid=canvas.scene.grid;
 const bounds=canvas.dimensions?.sceneRect??{x:0,y:0,width:canvas.scene.width,height:canvas.scene.height};
 const box=t=>({x:t.x,y:t.y,w:t.width*grid.size,h:t.height*grid.size,e:t.elevation??0,d:(t.depth??1)*grid.distance});
 const overlaps=(a,b)=>a.x<b.x+b.w-.1&&a.x+a.w>b.x+.1&&a.y<b.y+b.h-.1&&a.y+a.h>b.y+.1&&a.e<b.e+b.d-.01&&a.e+a.d>b.e+.01;
 const occupied=rule?.unoccupied?canvas.scene.tokens.filter(t=>t.actor&&!absent(t.actor,canvas.scene.id)&&!t.getFlag(ID,'managedSummon')?.harmless).map(box):[];
 const boxes=[];
 for(const [index,p]of positions.entries()){
  const base=templates?.[index]??template;
  if(!['x','y','elevation'].every(k=>Number.isFinite(p[k])))throw new Error('Недопустимое место призыва.');
  const t={...p,width:dimension??base.prototypeToken.width,height:dimension??base.prototypeToken.height,depth:dimension??base.prototypeToken.depth??1};
  const rect=box(t);
  if(rect.x<bounds.x||rect.y<bounds.y||rect.x+rect.w>bounds.x+bounds.width||rect.y+rect.h>bounds.y+bounds.height)throw new Error('Весь призыв должен находиться в пределах сцены.');
  if(limit!=null&&distanceAt(caster,t)>limit+.05)throw new Error('Место призыва вне дальности способности. Ресурсы не потрачены.');
  if(rule?.clearPath!==false&&summonRayBlocked(caster,t,'move'))throw new Error('Место призыва закрыто сплошной преградой. Ресурсы не потрачены.');
  if(rule?.seePlacement&&!summonPlacementVisible(caster,t))throw new Error('Нужно видеть место призыва. Ресурсы не потрачены.');
  if(occupied.some(b=>overlaps(b,rect)))throw new Error('Для этого призыва нужно незанятое пространство. Ресурсы не потрачены.');
  if(boxes.some(b=>overlaps(b,rect)))throw new Error('Призванные существа должны занимать разные места.');
  boxes.push(rect);
 }
}
/** Choices happen before native consumption. The caller supplies existing
 * transaction choice/roll/RPC functions; no second workflow engine. */
export async function prepareNativeSummons(activity,tx,usage,{config={},choose,roll,rpc,owner}){
 activity=conjureActivity(demonActivity(steedActivity(familiarActivity(activity)),tx.demonGroup));const rule=nativeSummonRule(activity.item);
 if(rule?.pending)throw new Error('Для этого призыва требуется отдельный обработчик: '+rule.pending);
 const before=guardSnapshot(tx),expectedTurn=turn();
 activity=await prepareDemonSummon(activity,tx,{choose,roll,rpc});await prepareSteedSummon(activity,tx,usage,{choose});const profiles=activity.availableProfiles;
 const origin=await prepareConjureOrigin(activity,tx,{config,rpc,owner});
 if(!profiles.length)throw new Error('Для этого уровня нет доступного профиля призыва.');
 const profileChoices=await Promise.all(profiles.map(async p=>{const source=p.uuid&&await fromUuid(p.uuid);return {id:p._id,name:p.name||source?.name||p.uuid,img:source?.img};}));
 const id=config.profile??usage.summons?.profile??(profiles.length===1?profiles[0]._id:await choose(tx,'summon-profile',activity.actor,'Призвать',profileChoices));
 const profile=profiles.find(p=>p._id===id);if(!profile)throw new Error('Выбор призыва отменён. Ресурсы не потрачены.');
 const uuid=config.source??(activity.summon.mode==='cr'?await rpc(rule?.control==='lesser-demon'?gm():owner(activity.actor),'native-summon-source',{actor:activity.actor.uuid,activity:activity.uuid,itemData:activity.item.toObject(),profile:id}):profile.uuid);
 if(!uuid)throw new Error('Выбор существа отменён. Ресурсы не потрачены.');
 const source=await fromUuid(uuid);await validateNativeSummonSource(activity,profile,source);await validateConjureSource(activity,source,tx,{rpc});await validateDemonSource(activity,source,tx,{rpc});
 const countRoll=await roll(tx,'summon:count',{actor:activity.actor.uuid,kind:'formula',formula:profile.count||'1',rollData:activity.getRollData(),label:'Количество призванных существ'}),count=Math.trunc(countRoll[0].total);
 if(!Number.isInteger(count)||count<1||count>64)throw new Error('Число призванных существ вне поддерживаемого диапазона 1–64. Ресурсы не потрачены.');
 let sourceUuids=Array(count).fill(uuid);
 if(rule?.control==='lesser-demon')sourceUuids=config.sources??await rpc(gm(),'native-summon-group',{actor:activity.actor.uuid,activity:activity.uuid,itemData:activity.item.toObject(),profile:id,count,source:uuid});
 if(!Array.isArray(sourceUuids)||sourceUuids.length!==count)throw Error('Состав группы отменён или не соответствует числу призыва. Ресурсы не потрачены.');
 const sources=await Promise.all(sourceUuids.map(uuid=>fromUuid(uuid)));for(const member of sources){await validateNativeSummonSource(activity,profile,member);await validateDemonSource(activity,member,tx,{rpc});}
 const templates=await Promise.all(sources.map(member=>ensureSummonTemplate(member,activity.actor))),template=templates[0],size=config.creatureSize??usage.summons?.creatureSize??activity.creatureSizes.first();
 if(size&&activity.creatureSizes.size&&!activity.creatureSizes.has(size))throw new Error('Размер призыва недоступен.');
 const placed=config.positions??await rpc(owner(activity.actor),'native-summon-placement',{actor:activity.actor.uuid,template:template.uuid,templates:templates.map(t=>t.uuid),count,size});
 const positions=Array.isArray(placed)?placed.slice().sort((a,b)=>(a.index?.total??0)-(b.index?.total??0)):placed;
 if(expectedTurn!==turn()||fingerprint(capture(tx.scope))!==before){const error=new Error('Участник или ход изменился во время размещения призыва.');error.nativeFlowConflict=true;throw error;}
 validateNativeSummonPositions(activity,template,positions,count,size,rule?.control==='elemental'?{...rule,range:rangeDistance(activity)+convertRange(10)}:rule,templates);validateConjurePlacement(activity,positions,origin,template,size);
 let initiative=rule?.initiative??activity.item.getFlag(ID,'summonInitiative');
 if(!initiative){initiative=await choose(tx,'summon-initiative',activity.actor,'Инициатива этого призыва',[{id:'caster',name:'Сразу после заклинателя'},{id:'roll',name:'Собственные броски инициативы'},{id:'group',name:'Общий бросок группы'},{id:'none',name:'Без собственного хода'}]);if(!initiative)throw new Error('Выбор инициативы отменён. Ресурсы не потрачены.');}
 if(!['none','caster','roll','group'].includes(initiative))throw new Error('Некорректный режим инициативы призыва.');
 if(expectedTurn!==turn()||fingerprint(capture(tx.scope))!==before){const error=new Error('Участник или ход изменился во время выбора инициативы призыва.');error.nativeFlowConflict=true;throw error;}
 return {source:uuid,sources:sourceUuids,profile:id,positions,origin,options:{...usage.summons,...(tx.steed?.creatureType?{creatureType:tx.steed.creatureType}:{}),creatureSize:size},count,initiative,rule,rememberInitiative:!rule&&!activity.item.getFlag(ID,'summonInitiative')};
}
export async function resolveNativeSummons(activity,tx,api){
 activity=conjureActivity(demonActivity(steedActivity(familiarActivity(activity)),tx.demonGroup));let choice=tx.summons;if(!choice)choice=tx.summons=await prepareNativeSummons(activity,tx,tx.usage??{},api);
 if(!tx.rolls['summon:count'])choice=tx.summons=await prepareNativeSummons(activity,tx,{summons:choice.options},{...api,config:{source:choice.source,profile:choice.profile,creatureSize:choice.options.creatureSize,elementOrigin:choice.origin?.point}});
 tx.usedRolls??={};tx.usedRolls['summon:count']=true;if(tx.rolls['summon:demon-table'])tx.usedRolls['summon:demon-table']=true;
 const profile=activity.availableProfiles.find(p=>p._id===choice.profile);if(!profile)throw new Error('Выбранный профиль призыва больше недоступен.');
 const sources=await Promise.all((choice.sources??Array(choice.count).fill(choice.source)).map(uuid=>fromUuid(uuid)));if(sources.length!==choice.count)throw Error('Состав группы изменился.');for(const source of sources)await validateNativeSummonSource(activity,profile,source);
 const templates=await Promise.all(sources.map(source=>ensureSummonTemplate(source,activity.actor))),template=templates[0];validateNativeSummonPositions(activity,template,choice.positions,choice.count,choice.options.creatureSize,choice.rule?.control==='elemental'?{...choice.rule,range:rangeDistance(activity)+convertRange(10)}:choice.rule,templates);validateConjurePlacement(activity,choice.positions,choice.origin,template,choice.options.creatureSize);
 const seconds=tx.ebonSpirit?60:durationSeconds(activity.duration),concentration=!tx.ebonSpirit&&tx.concentration&&fromUuidSync(tx.concentration,{strict:false});let effect;const tokens=[];
 await beginSteedSummon(activity);await beginAnimalSummon(activity);await beginPrimalSummon(activity);await beginSteelSummon(activity);await beginFamiliarSummon(activity,tx,api);await beginSpellObject(activity);
 for(const [index,position]of choice.positions.entries()){
  const source=sources[index],summon=await createManagedSummon(activity,tx,{source,position,seconds:seconds||null,controller:choice.rule?.control==='lesser-demon'?null:activity.actor,...(choice.rule?.control==='lesser-demon'?{disposition:-1}:{}),harmless:!!choice.rule?.harmless,casterEffect:effect,concentration,nativeProfile:profile,nativeOptions:choice.options,endOnZeroHP:!!choice.rule?.endOnZeroHP,control:demonControl(activity,tx,concentration)??(choice.rule?.control?{kind:choice.rule.control,concentration:concentration?.uuid,released:false,survivalSeconds:3600}:null)});effect=summon.effect;tokens.push(summon.token);
  if(tx.ebonSpirit||activity.item.flags[ID]?.ebon==='summon')await initSpirit(activity,summon.token,tx.ebonSpirit);
  tx.results.push({name:summon.token.name,token:summon.token.uuid,outcome:'Призвано',summoned:true});
 }
 await assignSummonInitiative(tokens,activity.actor,choice.initiative,tx);
 await finishSteedSummon(activity,tx,effect,tokens);await finishAnimalSummon(activity,tx,effect,tokens);await finishPrimalSummon(activity,tx,effect,tokens);await finishSteelSummon(activity,tx,effect,tokens);await finishFamiliarSummon(activity,tx,effect,tokens);await finishDemonSummon(activity,tx,effect,tokens);await finishSpellObject(activity,tx,effect,tokens,api);
 if(choice.rememberInitiative)await fromUuidSync(activity.item.uuid)?.setFlag(ID,'summonInitiative',choice.initiative);
}
