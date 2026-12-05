import {ID} from './rules.mjs';
import {profile,identifier,edition,primaryActivity,adaptActivity} from './library.mjs';
import {recipes,applyEffects,applyBanishment,change} from './effects.mjs';
import {capture,fingerprint,turn,clone,economy,absent,grantAction,onTurn} from './state.mjs';
import {rpc,gm,owner} from './transport.mjs';
import {roll,choose,persist} from './interaction.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {visible} from './conditions.mjs';

const tokenOf=actor=>canvas.scene.tokens.find(t=>t.actor?.uuid===actor.uuid);
export const surgeFeature=actor=>actor.items.find(i=>profile(i).wildMagic==='2014');
const eventKey=tx=>game.combat?.started?`${game.combat.id}:${game.combat.round}:${game.combat.turn}`:tx.id;
const titles=['Новые порывы каждый ход','Видеть невидимое','Модрон','Огненный шар','Волшебная стрела','Изменение роста','Замешательство','Восстановление хитов','Борода из перьев','Масло','Помеха спасброскам','Голубая кожа','Третий глаз','Ускоренное сотворение','Телепортация','Астральный план','Максимальный урон','Изменение возраста','Фламфы','Исцеление','Растение в горшке','Повторная телепортация','Левитация','Единорог','Розовые пузыри','Призрачный щит','Трезвость','Выпадение волос','Воспламенение предметов','Восстановление ячейки','Крик','Облако тумана','Молнии','Испуг','Невидимость вокруг','Устойчивость ко всему урону','Отравление','Ослепляющее сияние','Превращение в овцу','Бабочки и цветы','Дополнительное действие','Похищение жизни','Зеркальные отражения','Полёт','Неслышная невидимость','Реинкарнация','Увеличение размера','Уязвимость к колющему урону','Призрачная музыка','Восстановление очков чар'];
export const surgeTitle=value=>titles[Math.floor((value-1)/2)];
const within=(actor,feet)=>{const source=tokenOf(actor);return source?canvas.scene.tokens.filter(t=>t.actor&&!absent(t.actor)&&distanceAt(source,t)<=convertRange(feet)+.01):[];};
async function choice(tx,key,actor,title,choices,{required=false,gmOnly=false}={}){
 if(!choices.length)return null;
 if(!Object.hasOwn(tx.choices??{},key)&&tx.decisions?.['*']==='skip'&&!Object.hasOwn(tx.decisions,key)&&!required){tx.choices[key]=null;return null;}
 if(!gmOnly)return choose(tx,key,actor,title,choices);
 tx.choices??={};if(Object.hasOwn(tx.choices,key))return tx.choices[key];
 const value=Object.hasOwn(tx.decisions??{},key)?tx.decisions[key]:await rpc(gm(),'choose',{actor:actor.uuid,title,choices});
 if(value==null||value===false||value==='skip'){tx.choices[key]=null;return null;}
 if(!choices.some(c=>c.id===value))throw new Error('Недопустимый выбор дикой магии.');
 tx.choices[key]=value;await persist(tx);return value;
}
const d=async(tx,key,actor,formula,label)=>{const rs=await roll(tx,key,{actor:actor.uuid,kind:'formula',formula,label});return rs[0].total;};
function activityFor(feature,value,recipe={}){
 const id=feature.system.activities.contents[0]?.id??'wildMagicSurge01',data=feature.toObject();
 data.name=`Дикая магия · ${surgeTitle(value)}`;data.system.identifier=`wild-magic-${Math.ceil(value/2)}`;data.effects=[];
 data.flags??={};data.flags[ID]={...data.flags[ID],mechanics:{effect:{replaceNative:true,...recipe},wildMagicEffect:true}};
 data.system.activities={[id]:{_id:id,type:'utility',activation:{type:'special'},consumption:{targets:[],spellSlot:false},duration:{value:'',units:'inst',concentration:false},range:{units:'self'},target:{affects:{type:'self'},template:{}},effects:[]}};
 return new CONFIG.Item.documentClass(data,{parent:feature.actor}).system.activities.get(id);
}
async function effect(tx,feature,value,targets,recipe={}){
 const a=activityFor(feature,value,recipe);return applyEffects(a,tx,targets,{extra:{seconds:60,...recipe}});
}
async function tableText(value){
 const table=await fromUuid('Compendium.laaru-dnd5-hw.tables-extra.qBDtPYETQPvbUGKp',{strict:false});
 return table?.results.find(r=>r.range[0]<=value&&r.range[1]>=value)?.description??surgeTitle(value);
}
async function fictional(tx,feature,value,recipe={}){
 await effect(tx,feature,value,[feature.actor],{...recipe,wildNarrative:value});
 tx.results.push({name:feature.actor.name,outcome:`Мастер: ${surgeTitle(value)} — подробности в эффекте`});
 const current=recipes(feature.actor).find(r=>r.wildNarrative===value);if(current)await current.effect.update({description:await tableText(value)});
}
async function selectTargets(tx,key,actor,candidates,count){
 const selected=[];
 for(let n=0;n<count&&candidates.length;n++){
  const id=await choice(tx,`${key}:${n}`,actor,`Дикая магия · цель ${n+1}/${count}`,candidates.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})));if(!id)break;
  selected.push(candidates.find(t=>t.uuid===id));candidates=candidates.filter(t=>t.uuid!==id);
 }return selected;
}
async function randomTarget(tx,key,actor,feet){const candidates=within(actor,feet);if(!candidates.length)return null;return candidates[(await d(tx,key,actor,`1d${candidates.length}`,'Случайная цель'))-1];}
export async function wildTeleport(tx,key,actor,feet,{validate,see=true,ignoreTokens=[],move}={}){
 const token=tokenOf(actor);if(!token)throw new Error('Для телепортации нужен токен на сцене.');
 const expected=fingerprint(capture(tx.scope)),expectedTurn=turn();tx.destinations??={};
 const point=tx.destinations[key]??await rpc(owner(actor),'maneuver-destination',{token:token.uuid,maximum:convertRange(feet)});
 if(!point)throw new Error('Телепортация отменена. Действие и его ресурсы будут восстановлены.');
 if(expectedTurn!==turn()||expected!==fingerprint(capture(tx.scope))){const error=new Error('Участники изменились во время выбора телепортации.');error.nativeFlowConflict=true;throw error;}
 const size=canvas.scene.grid.size,w=token.width*size,h=token.height*size,center={x:point.x+w/2,y:point.y+h/2};
 if(!['x','y','elevation'].every(k=>Number.isFinite(point[k]))||distanceAt(token,{...point,width:token.width,height:token.height})>convertRange(feet)+.01||!canvas.dimensions.sceneRect.contains(point.x,point.y)||!canvas.dimensions.sceneRect.contains(point.x+w-.01,point.y+h-.01)||see&&CONFIG.Canvas.polygonBackends.sight.testCollision(token.object.center,center,{type:'sight',mode:'any'})||canvas.scene.tokens.some(t=>t.actor&&t.id!==token.id&&!ignoreTokens.includes(t.id)&&!absent(t.actor)&&Math.abs(t.elevation-point.elevation)<canvas.scene.grid.distance&&point.x<t.x+t.width*size-.01&&point.x+w>t.x+.01&&point.y<t.y+t.height*size-.01&&point.y+h>t.y+.01))throw new Error('Нужно видимое свободное место в пределах дальности.');
 if(validate&&!validate(token,point))throw Error('Это место не было занято вами в текущем ходу.');
 tx.destinations[key]=point;const destination={...point,teleport:true,action:'displace'};if(move)await move(token,[destination],{animate:true});else{await token.move(destination,{animate:true});await token.object.movementAnimationPromise;}
}
/** Record eligible casts; only the outer action journal owns resources and undo. */
export function recordWildCast(tx,a,key){
 if(a.item.getFlag(ID,'storedSpell')||a.item.type!=='spell'||a.item.system.level<1||a.item.getFlag(ID,'wildSurgeSpell')||!surgeFeature(a.actor))return;
 const additional=[...new Set(canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid))].filter(uuid=>!tx.scope.includes(uuid));
 if(additional.length){const snapshot=capture(additional);tx.scope.push(...additional);for(const field of ['before','paid','checkpoint'])if(tx[field])tx[field].push(...clone(snapshot));}
 tx.wildCasts??=[];if(!tx.wildCasts.some(e=>e.key===key&&e.actor===a.actor.uuid))tx.wildCasts.push({key,actor:a.actor.uuid,itemData:a.item.toObject(),activity:a.id});
}
async function isSorcererCast(tx,a,key){
 const source=a.item.system.sourceItem,cls=a.actor.classes?.sorcerer;
 if(source)return source==='class:sorcerer'||source===cls?.id||source===cls?.uuid;
 const classes=Object.values(a.actor.classes??{});
 if(cls&&classes.length===1)return true;
 // Imported multiclass spells may lack their native sourceClass; never silently
 // treat wizard/item spells as sorcerer spells just because the actor has levels.
 return await choice(tx,`wild-source:${key}`,a.actor,'Источник заклинания для дикой магии',[{id:'sorcerer',name:'Заклинание чародея'},{id:'other',name:'Другой класс или предмет'}])==='sorcerer';
}
export async function finishWildCasts(tx,api,{reactionsOnly=false}={}){
 while(tx.wildCasts?.length){
  const index=tx.wildCasts.findIndex(e=>!reactionsOnly||e.key!=='main');if(index<0)break;
  const [entry]=tx.wildCasts.splice(index,1),actor=fromUuidSync(entry.actor),a=new CONFIG.Item.documentClass(entry.itemData,{parent:actor}).system.activities.get(entry.activity),feature=surgeFeature(actor);if(!feature||!await isSorcererCast(tx,a,entry.key))continue;
  const tides=actor.items.find(i=>identifier(i)==='tides-of-chaos'&&edition(i)==='2014'),used=Number(tides?.system.uses.spent)>0,once=actor.getFlag(ID,'wildMagicCheck')===eventKey(tx);
  const options=[...(!once?[{id:'check',name:'Проверить порыв · к20',detail:'Всплеск при результате 1; один раз за ход'}]:[]),...(used?[{id:'tides',name:'Всплеск и восстановление Течений хаоса',detail:'Сразу бросить по таблице, без проверки к20'}]:[])];
  const selected=await choice(tx,`wild-trigger:${entry.key}`,actor,'Мастер · Дикая магия 2014',options,{gmOnly:true});if(!selected)continue;
  if(selected==='check'){await actor.setFlag(ID,'wildMagicCheck',eventKey(tx));if(await d(tx,`wild-check:${entry.key}`,actor,'1d20','Проверка дикой магии')!==1)continue;}
  // Recharge before resolving the table: Polymorph can replace the source Item.
  // The outer journal still rolls both changes back on cancellation or undo.
  if(selected==='tides'&&tides)await tides.update({'system.uses.spent':0});
  await resolveWildSurge(tx,feature,`cast:${entry.key}`,api);
 }
}
export async function resolveWildSurge(tx,feature,key,api,{repeat=false}={}){
 const actor=feature.actor,control=actor.items.find(i=>profile(i).passive==='controlledChaos'&&edition(i)==='2014');
 const double=control&&await choice(tx,`wild-control:${key}`,actor,control.name,[{id:'two',name:'Бросить дважды и выбрать',img:control.img}]);
 const values=[await d(tx,`wild-table:${key}:0`,actor,'1d100','Порыв дикой магии')];if(double)values.push(await d(tx,`wild-table:${key}:1`,actor,'1d100','Управляемый хаос'));
 let value=values[0];if(values.length===2&&values[0]!==values[1]){const selected=await choice(tx,`wild-result:${key}`,actor,'Выберите результат дикой магии',values.map((v,n)=>({id:String(n),name:`${v} · ${surgeTitle(v)}`,img:feature.img})),{required:true});if(selected==null)throw new Error('Выбор порыва отменён.');value=values[Number(selected)];}
 tx.results.push({name:feature.name,outcome:`${value} · ${surgeTitle(value)}`});
 await applyWildOutcome(tx,feature,value,key,api,{repeat});
}
export async function applyWildOutcome(tx,feature,value,key,api,{repeat=false}={}){
 const actor=feature.actor,self=tokenOf(actor),n=Math.ceil(value/2),allTypes=Object.keys(CONFIG.DND5E.damageTypes).filter(t=>!['healing','temphp','none'].includes(t));
 const fx=(recipe,targets=[actor])=>effect(tx,feature,value,targets,recipe),raw=async(formula,type,targets)=>{
  const rs=await roll(tx,`damage:wild:${key}:${n}`,{actor:actor.uuid,kind:'formula',formula,type,label:surgeTitle(value)});let total=0;
  for(const target of targets){const result=await api.applyDamage(tx,`wild:${key}:${n}`,activityFor(feature,value),target,rs.map(r=>({value:r.total,type,properties:new Set(['mgc'])})));total+=Math.max(0,(result.calculated??0)-(result.absorbed??0));tx.results.push({name:target.name,token:target.uuid,outcome:'effect',...result});}return total;
 };
 switch(n){
  case 1:if(!repeat)await fx({wildRepeat:true});break;
  case 2:await fx({seeInvisible:true});break;
  case 4:await api.surgeSpell(tx,feature,key,'fireball',{targets:within(actor,20),level:3});break;
  case 5:await api.surgeSpell(tx,feature,key,'magic-missile',{level:5,projectiles:7});break;
  case 6:{const amount=await d(tx,`wild-height:${key}`,actor,'1d10','Изменение роста');await fictional(tx,feature,value,{seconds:null,heightInches:amount%2?-amount:amount});tx.results.push({name:actor.name,outcome:`Рост: ${amount%2?'-':'+'}${amount} дюймов (мастер обновляет описание внешности)`});break;}
  case 8:await fx({periodic:{when:'start',formula:'5',type:'healing'}});break;
  case 9:await fictional(tx,feature,value,{seconds:null});break;
  case 11:await fx({wildNextSaveDisadvantage:true});break;
  case 12:await fictional(tx,feature,value,{seconds:null,curse:true});break;
  case 13:await fx({sightPerceptionAdvantage:true});break;
  case 14:await fx({quickened:true,persistentQuickened:true});break;
  case 15:await wildTeleport(tx,`wild:${key}`,actor,60);break;
  case 16:if(self){const a=activityFor(feature,value);const uuid=await applyBanishment(a,tx,self,{foreign:true});const e=fromUuidSync(uuid);await e.update({[`flags.${ID}.recipe.expiry`]:'sourceNextEnd',[`flags.${ID}.recipe.seconds`]:12});await actor.setFlag(ID,'banishment',{...actor.getFlag(ID,'banishment'),endsAt:game.time.worldTime+12});}break;
  case 17:await fx({wildNextMaximize:true});break;
  case 18:{const amount=await d(tx,`wild-age:${key}`,actor,'1d10','Изменение возраста');await fictional(tx,feature,value,{seconds:null,ageYears:amount%2?-amount:amount});tx.results.push({name:actor.name,outcome:`Возраст: ${amount%2?'-':'+'}${amount} лет; минимум 1 год (мастер обновляет описание)`});break;}
  case 20:if(self)await raw('2d10','healing',[self]);break;
  case 21:await fx({status:'incapacitated',vulnerabilities:allTypes,movement:{walk:0,fly:0,swim:0,burrow:0,climb:0},expiry:'sourceStart',seconds:6,endOnZeroHP:true,wildPottedPlant:true});break;
  case 22:{const [uuid]=await fx({wildTeleport:20});const data=activityFor(feature,value).item.toObject();delete data._id;data.name='Дикая магия · Телепортация 20 футов';data.system.identifier='wild-magic-teleport';data.flags[ID]={grantedByEffect:uuid,mechanics:{wildMagicTeleport:20,cost:'bonus'}};const a=Object.values(data.system.activities)[0];a.activation={type:'bonus'};await actor.createEmbeddedDocuments('Item',[data]);break;}
  case 23:{const [uuid]=await fx({levitation:true,movement:{walk:0},seconds:600});
   const data=activityFor(feature,value).item.toObject();delete data._id;data.name='Дикая магия · Высота левитации';data.system.identifier='wild-magic-levitate';data.flags[ID]={grantedByEffect:uuid,mechanics:{wildMagicLevitate:true,cost:'special'}};await actor.createEmbeddedDocuments('Item',[data]);break;}
  case 25:await fx({cannotSpeak:true});break;
  case 26:await fx({acBonus:2,blockMagicMissile:true});break;
  case 27:await fictional(tx,feature,value,{seconds:86400*await d(tx,`wild-sober:${key}`,actor,'5d6','Дни трезвости')});break;
  case 28:await fictional(tx,feature,value,{seconds:86400});break;
  case 29:await fictional(tx,feature,value);break;
  case 30:{const available=Object.entries(actor.system.spells).filter(([id,s])=>/^spell[1-9]$/.test(id)&&s.value<s.max).sort((a,b)=>a[1].level-b[1].level||a[0].localeCompare(b[0]));if(available.length)await actor.update({[`system.spells.${available[0][0]}.value`]:available[0][1].value+1});else tx.results.push({name:actor.name,outcome:'Нет потраченных ячеек'});break;}
  case 31:await fictional(tx,feature,value);break;
  case 33:await raw('4d10','lightning',await selectTargets(tx,`wild-target:${key}`,actor,within(actor,30),3));break;
  case 34:{const others=within(actor,100000).filter(t=>t.actor.uuid!==actor.uuid).sort((a,b)=>distanceAt(self,a)-distanceAt(self,b));if(others.length&&!actor.system.traits.ci.value.has('frightened')){const [uuid]=await fx({status:'frightened',expiry:'sourceNextEnd',seconds:12});await fromUuidSync(uuid).setFlag(ID,'sourceActor',others[0].actor.uuid);await fromUuidSync(uuid).setFlag(ID,'recipe',{...fromUuidSync(uuid).getFlag(ID,'recipe'),expiry:'targetNextEnd'});}break;}
  case 35:await fx({status:'invisible',endOnAttackOrCast:true},within(actor,30).map(t=>t.actor));break;
  case 36:await fx({resistances:allTypes});break;
  case 37:{const target=await randomTarget(tx,`wild-target:${key}`,actor,60);if(target&&!target.actor.system.traits.ci.value.has('poisoned'))await fx({status:'poisoned',seconds:3600*await d(tx,`wild-duration:${key}`,actor,'1d4','Часы отравления')},[target.actor]);break;}
  case 38:await fx({wildBlindingLight:true,tokenLight:30});break;
  case 40:await fictional(tx,feature,value);break;
  case 41:await grantAction(actor,{source:feature.uuid,magic:true});break;
  case 42:{const healed=await raw('1d10','necrotic',within(actor,30));if(self&&healed)await raw(String(healed),'healing',[self]);break;}
  case 43:await fx({mirrorImages:3});break;
  case 44:{const target=await randomTarget(tx,`wild-target:${key}`,actor,60);if(target)await fx({flight:60,seconds:600},[target.actor]);break;}
  case 45:await fx({status:'invisible',endOnAttackOrCast:true,inaudible:true});break;
  case 47:{const sizes=['tiny','sm','med','lg','huge','grg'],size=sizes[Math.min(5,sizes.indexOf(actor.system.traits.size)+1)];await fx({size});break;}
  case 48:await fx({vulnerabilities:['piercing']},within(actor,30).map(t=>t.actor));break;
  case 49:await fictional(tx,feature,value);break;
  case 50:{const pool=actor.items.find(i=>identifier(i)==='font-of-magic');if(pool)await pool.update({'system.uses.spent':0});else tx.results.push({name:actor.name,outcome:'Нет ресурса очков чар'});break;}
  default:await api.surgeComplex(tx,feature,value,key);
 }
}

export async function prepareWildSpell(tx,a,key){
 if(a.item.type!=='spell'||a.item.getFlag(ID,'wildSurgeSpell'))return;
 tx.wildModifiers??={};
 const saves=a.type==='save'||a.item.system.activities.some(x=>x.type==='save'),damage=a.item.system.activities.some(x=>x.getDamageConfig?.().rolls?.some(r=>!['healing','temphp'].includes(r.options?.type)));
 const effects=recipes(a.actor).filter(r=>saves&&r.wildNextSaveDisadvantage||damage&&r.wildNextMaximize);
 for(const r of effects){tx.wildModifiers[a.item.uuid]??={};if(r.wildNextSaveDisadvantage)tx.wildModifiers[a.item.uuid].disadvantage=true;if(r.wildNextMaximize)tx.wildModifiers[a.item.uuid].maximize=true;await r.effect.delete();}
}
export async function validateWildCasting(a){
 if(a.item.getFlag(ID,'storedSpell')||a.item.type!=='spell')return;
 if(a.item.system.properties?.has('vocal')&&recipes(a.actor).some(r=>r.cannotSpeak)&&!recipes(a.actor).some(r=>r.subtle))throw new Error('Вы не можете говорить: заклинание с вербальным компонентом недоступно.');
}
export async function wildLevitate(tx,actor){
 const token=tokenOf(actor);if(!token)throw new Error('Для левитации нужен токен.');
 if(!onTurn(actor))throw new Error('Высоту левитации можно менять в свой ход.');
 const allowance=Math.min(20,Math.max(0,20-(actor.getFlag(ID,'wildLevitationTurn')?.turn===eventKey(tx)?actor.getFlag(ID,'wildLevitationTurn').feet:0)));
 if(!allowance)throw new Error('В этом ходу высота уже изменена на 20 футов.');
 const options=[];for(let feet=5;feet<=allowance;feet+=5)for(const sign of [-1,1])options.push({id:String(sign*feet),name:`${sign>0?'Подняться':'Опуститься'} на ${feet} футов`});
 const result=await choice(tx,'wild-height',actor,'Изменить высоту левитации',options);if(!result)throw new Error('Левитация отменена.');
 const feet=Number(result),elevation=Math.max(0,token.elevation+convertRange(feet));
 await token.move({x:token.x,y:token.y,elevation,action:'displace',teleport:true},{animate:true});await token.object.movementAnimationPromise;
 const state=actor.getFlag(ID,'wildLevitationTurn'),used=state?.turn===eventKey(tx)?state.feet:0;await actor.setFlag(ID,'wildLevitationTurn',{turn:eventKey(tx),feet:used+Math.abs(feet)});
}

// The complex outcomes share the same GM-owned persisted decision helper.
export {choice as wildChoice};
