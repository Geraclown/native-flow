import {ID} from './rules.mjs';
import {clone,capture,fingerprint,turn,combatFor,incapacitated,isRestoring,actors} from './state.mjs';
import {castsSpell} from './library.mjs';
import {enchantmentActors} from './enchantments.mjs';
import {claimSpellObjectDamageBonus} from './spell-objects.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {recordManagedSummon,syncManagedSummons} from './summons.mjs';
import {validateRange,validateAreaRange,areaContains} from './conditions.mjs';

const sources={cMARZiwZkrFNczcd:'cannon',PCpcK726vIhnZe5i:'firearm',VdrGLsnvBL4HAedX:'explosive',aBe5ezMhFTqVUcBG:'fortified'};
const sourceId=item=>(item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??item.flags?.[ID]?.laaruSource)?.split('.').at(-1)??item.id??item._id;
export const artilleristKind=item=>item?.system?.source?.rules==='2014'?sources[sourceId(item)]??null:null;
const level=actor=>Number(actor.classes?.artificer?.system.levels)||0;
const feature=(actor,kind)=>actor.items.find(i=>artilleristKind(i)===kind&&!i.getFlag(ID,'formStored'));
const tools=(actor,firearm=false)=>actor.itemTypes.tool.filter(i=>['woodcarver',...(!firearm?['smith']:[])].includes(i.system.type.baseItem)&&i.system.quantity>0&&!i.getFlag(ID,'dropped'));
const artillery=effect=>effect?.getFlag(ID,'artilleristCannon');
export const cannonStates=actor=>actor.effects.filter(e=>e.active&&artillery(e)).map(effect=>({effect,record:artillery(effect),token:game.scenes.get(effect.getFlag(ID,'recipe')?.summon?.scene)?.tokens.get(artillery(effect).token)})).filter(s=>s.token?.actor);
export const artilleristOrigin=a=>a.flags?.[ID]?.artilleristOrigin&&fromUuidSync(a.flags[ID].artilleristOrigin,{strict:false});
export const cannonActor=actor=>!!actor?.getFlag(ID,'artilleristCannon');
export const carriedCannonHands=actor=>actors().flatMap(a=>cannonStates(a)).filter(s=>s.record.carrier===actor.uuid).length;
function freeHand(actor){const held=actor.itemTypes.weapon.filter(i=>i.system.equipped&&i.system.type.value!=='natural'&&!i.getFlag(ID,'armorerPart')&&!i.getFlag(ID,'propulsion')&&i.system.identifier!=='unarmed-strike').reduce((n,i)=>n+(i.system.properties.has('two')?2:1),0)+Number(!!actor.system.attributes.ac.equippedShield),grapples=canvas.scene.tokens.filter(t=>t.actor?.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.grapple&&e.getFlag(ID,'sourceActor')===actor.uuid)).length;return held+grapples+carriedCannonHands(actor)<2;}
const firearmEffects=()=>enchantmentActors().flatMap(a=>a.items.contents.flatMap(i=>i.effects.filter(e=>e.getFlag(ID,'arcaneFirearm'))));
export const artilleristScope=a=>[...new Set([...firearmEffects().filter(e=>e.getFlag(ID,'arcaneFirearm').owner===a.actor.uuid).map(e=>e.parent.actor.uuid),...((artilleristKind(a.item)==='cannon'||a.flags?.[ID]?.cannonCommand)?canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid):[])])];

/** Exact-source metadata repairs preserve native profiles, their visuals,
 * advancement, item pools and any user-authored activities. */
export function adaptArtilleristData(source){
 const kind=artilleristKind(source);if(!kind)return;source.flags??={};source.flags[ID]??={};
 source.flags[ID].mechanics={...source.flags[ID].mechanics,native:true,artillerist:kind,...(kind==='fortified'?{passive:'cannonCover'}:{})};
 const activities=source.system.activities??={};
 if(kind==='cannon'){
  const a=activities.dnd5eactivity000;if(a?.type==='summon'){
   a.flags??={};a.flags[ID]??={};a.flags[ID].cannonCreate=true;a.visibility={...a.visibility,identifier:'artificer'};
   for(const p of a.profiles??[])if(p.level.max===9)p.level.max=8;
   a.match={...a.match,disposition:true};a.target={...a.target,affects:{type:'space',count:'1'}};
  }
  const utility=(id,name,type)=>({_id:id,name,type:'utility',activation:{type},consumption:{targets:[],spellSlot:false},range:{units:'self',override:true},target:{override:true,affects:{type:'self'}},flags:{[ID]:{cannonCommand:true}}});
  activities.nfCannonCommand1??=utility('nfCannonCommand1','Мистические пушки · приказ','bonus');
  activities.nfCannonDismiss1??={...utility('nfCannonDismiss1','Мистическая пушка · убрать','action'),flags:{[ID]:{cannonDismiss:true}}};
  activities.nfCannonHandle01??={...utility('nfCannonHandle01','Крошечная пушка · взять / поставить','action'),flags:{[ID]:{cannonHandle:true}}};
  for(const id of ['nfCannonCommand1','nfCannonDismiss1','nfCannonHandle01'])activities[id].flags[ID].independentActivity=true;
 }else if(kind==='firearm'){
  const a=activities.dnd5eactivity000;if(a?.type==='enchant'){a.restrictions={...a.restrictions,allowMagical:true,type:'weapon'};a.consumption={...a.consumption,spellSlot:false,targets:[]};a.target={...a.target,affects:{type:'object',count:'1'}};}
 }else if(kind==='explosive'){
  const a=activities.dnd5eactivity000;if(a?.type==='save'){activities.dnd5eactivity000={...a,type:'utility',target:{override:true,affects:{type:'self'}},range:{units:'self',override:true},flags:{...a.flags,[ID]:{...a.flags?.[ID],cannonDetonate:true}}};}
 }
}
export function validateArtillerist(a,targets=[]){
 if(a.flags?.[ID]?.cannonCreate){if(level(a.actor)<3||!tools(a.actor).length)throw Error('Для создания пушки нужны 3-й уровень изобретателя и инструменты кузнеца или резчика.');const maximum=level(a.actor)>=15&&feature(a.actor,'fortified')?2:1;if(cannonStates(a.actor).length>=maximum)throw Error('Сначала уберите существующую пушку.');}
 if(a.flags?.[ID]?.cannonCommand||a.flags?.[ID]?.cannonDetonate||a.flags?.[ID]?.cannonDismiss||a.flags?.[ID]?.cannonHandle){if(incapacitated(a.actor))throw Error('Нельзя управлять пушкой в недееспособном состоянии.');if(!cannonStates(a.actor).length)throw Error('У вас нет действующей мистической пушки.');}
 if(a.flags?.[ID]?.cannonDetonate&&(level(a.actor)<9||!feature(a.actor,'explosive')))throw Error('Детонация доступна с 9-го уровня изобретателя.');
 if(a.item.getFlag(ID,'cannonDirect'))throw Error('Используйте приказ в панели изобретателя: у пушки нет собственного хода.');
 if(a.target.affects.type==='creature'&&(a.item.type==='spell'||a.type!=='attack')&&targets.some(t=>cannonActor(t.actor)))throw Error('Мистическая пушка — магический предмет, а эта способность предназначена для существ.');
}
export function firearmTargetError(a,item){
 if(artilleristKind(a.item)!=='firearm')return null;
 if(level(a.actor)<5||!tools(a.actor,true).length)return 'Для мистического огнестрельного оружия нужны 5-й уровень изобретателя и инструменты резчика.';
 if(combatFor(a.actor))return 'Символы наносятся после долгого отдыха вне боя.';
 if(firearmEffects().some(e=>e.getFlag(ID,'arcaneFirearm').owner===a.actor.uuid&&e.getFlag(ID,'arcaneFirearm').rest===(a.actor.getFlag(ID,'firearmRest')??0)))return 'Нанести символы заново можно после следующего долгого отдыха.';
 if(item.actor?.uuid!==a.actor.uuid||!['xU4PBCvPjYJ4a1O4','GRSrDtwRL9dco8vZ','V8a3ovsnnypFzzVw'].includes(sourceId(item))&&!['wand','rod','staff'].includes(item.system.identifier)&&!item.getFlag(ID,'arcaneFirearmFocus'))return 'Выберите свой жезл, посох или скипетр.';
 return null;
}
export async function finishFirearm(a,effect){
 if(artilleristKind(a.item)!=='firearm')return;
 for(const old of firearmEffects())if(old.id!==effect.id&&old.getFlag(ID,'arcaneFirearm').owner===a.actor.uuid)await old.delete();
 await effect.setFlag(ID,'arcaneFirearm',{owner:a.actor.uuid,source:a.item.uuid,rest:a.actor.getFlag(ID,'firearmRest')??0});
}
export async function artilleristRest(actor,result){if(result.longRest&&feature(actor,'firearm'))await actor.setFlag(ID,'firearmRest',(actor.getFlag(ID,'firearmRest')??0)+1);}
export async function arcaneFirearmBonus(tx,key,a,{choose,roll}){
 const item=a.item,cls=a.actor.classes?.artificer;if(!cls||!castsSpell(a)||item.system.classIdentifier!=='artificer'||!feature(a.actor,'firearm')||level(a.actor)<5)return null;
 const firearms=firearmEffects().filter(e=>e.getFlag(ID,'arcaneFirearm').owner===a.actor.uuid&&e.parent.actor.uuid===a.actor.uuid&&e.parent.system.equipped&&!e.parent.getFlag(ID,'dropped'));if(!firearms.length)return null;
 const configs=a.getDamageConfig?.().rolls??[],indexes=configs.map((r,n)=>({r,n})).filter(({r})=>!!CONFIG.DND5E.damageTypes[r.options?.type]);if(!indexes.length)return null;
 const ledger=tx.arcaneFirearm??={},cast=item.getFlag(ID,'spellAreaEffect')??item.getFlag(ID,'spellObjectAttack')??item.uuid;if(ledger[cast])return ledger[cast].key===key?ledger[cast]:null;
 const areaUuid=item.getFlag(ID,'spellAreaEffect'),persistent=areaUuid&&fromUuidSync(areaUuid,{strict:false});if(persistent?.getFlag(ID,'recipe.area.damageClaims.arcaneFirearm'))return null;
 const index=await choose(tx,'arcane-firearm:'+key,a.actor,'Мистическое огнестрельное оружие',indexes.map(({r,n})=>({id:String(n),name:'Добавить 1d8 к одному броску урона',img:firearms[0].parent.img,detail:game.i18n.localize(CONFIG.DND5E.damageTypes[r.options.type].label)})));if(index==null)return null;
 if(!await claimSpellObjectDamageBonus(a,'arcaneFirearm'))return null;if(areaUuid){if(!persistent?.active)return null;await persistent.setFlag(ID,'recipe.area.damageClaims.arcaneFirearm',true);}
 const rs=await roll(tx,'arcane-firearm:'+key,{actor:a.actor.uuid,kind:'formula',formula:'1d8',label:'Мистическое огнестрельное оружие'});return ledger[cast]={key,index:Number(index),bonus:rs[0].total};
}

function guard(tx,before,clock){if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const e=Error('Участники изменились во время выбора пушки.');e.nativeFlowConflict=true;throw e;}}
async function selected(tx,key,a,title,choices,choose){const before=fingerprint(capture(tx.scope)),clock=turn(),value=await choose(tx,key,a.actor,title,choices);guard(tx,before,clock);return value;}
export async function prepareCannonCreation(tx,a,usage,api,config={}){
 if(!a.flags?.[ID]?.cannonCreate)return null;validateArtillerist(a);
 const available=(level(a.actor)>=15&&feature(a.actor,'fortified')?2:1)-cannonStates(a.actor).length;
 const count=available===1?1:Number(await selected(tx,'cannon:count',a,'Создать мистические пушки',[{id:'1',name:'Одну пушку'},{id:'2',name:'Две пушки · отдельный расход за каждую'}],api.choose));if(![1,2].includes(count)||count>available)throw Error('Создание отменено. Ресурсы не потрачены.');
 const choices=[],consumption=[];let free=a.item.system.uses.value>0?1:0;const slots=Object.fromEntries(Object.entries(a.actor.system.spells).map(([id,s])=>[id,Number(s.value)||0]));
 for(let index=0;index<count;index++){
  const options=[...(free?[{id:'free',name:'Одно бесплатное создание до долгого отдыха'}]:[]),...Object.entries(a.actor.system.spells).filter(([id,s])=>(/^spell[1-9]$/.test(id)||id==='pact')&&slots[id]>0&&Number(s.level??id.slice(5))>=1).map(([id,s])=>({id,name:`Ячейка ${s.level??id.slice(5)}-го уровня`,detail:'Осталось '+slots[id]}))];
  const cost=options.length===1?options[0].id:await selected(tx,'cannon:cost:'+index,a,'Стоимость пушки '+(index+1),options,api.choose);if(!options.some(o=>o.id===cost))throw Error('Не выбрана стоимость пушки.');
  if(cost==='free'){free--;consumption.push({type:'itemUses',target:'',value:'1',scaling:{}});}else {slots[cost]--;consumption.push({type:'attribute',target:'spells.'+cost+'.value',value:'1',scaling:{}});}
  const size=await selected(tx,'cannon:size:'+index,a,'Размер пушки',[{id:'tiny',name:'Крошечная · можно держать в руке'},{id:'sm',name:'Маленькая'}],api.choose);if(!['tiny','sm'].includes(size))throw Error('Не выбран размер пушки.');
  const legs=await selected(tx,'cannon:legs:'+index,a,'Ноги пушки',[{id:'legs',name:'С ногами · ходьба и лазание 15 футов'},{id:'fixed',name:'Без ног'}],api.choose);if(!['legs','fixed'].includes(legs))throw Error('Не выбран облик пушки.');
  const choice=await api.prepareSummons(a,tx,usage,{...api,config:{...(config.cannons?.[index]??config),creatureSize:size},choose:(tx,key,actor,title,rows)=>api.choose(tx,'cannon:'+index+':'+key,actor,title,rows)});
  for(const p of choice.positions){const floor=canvas.scene.levels.get(p.level??canvas.level.id)?.elevation.base;if(!Number.isFinite(floor)||Math.abs(p.elevation-floor)>.01)throw Error('Пушка создаётся на горизонтальной поверхности выбранного уровня сцены.');}
  choice.legs=legs==='legs';choices.push(choice);
 }
 const all=choices.flatMap(c=>c.positions.map(p=>({...p,width:CONFIG.DND5E.actorSizes[c.options.creatureSize].token??1,height:CONFIG.DND5E.actorSizes[c.options.creatureSize].token??1})));
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const a=all[i],b=all[j],s=canvas.scene.grid.size;if(a.x<b.x+b.width*s-.01&&a.x+a.width*s>b.x+.01&&a.y<b.y+b.height*s-.01&&a.y+a.height*s>b.y+.01&&Math.abs(a.elevation-b.elevation)<canvas.scene.grid.distance)throw Error('Обе пушки должны занимать разные места.');}
 tx.cannonCreation=choices;
 // Native consumeAttribute resolves every target from the same pre-use Actor
 // value. Merge equal resources first, or two identical slots overwrite one
 // another's update and charge only once.
 const payments=[];for(const payment of consumption){const same=payments.find(p=>p.type===payment.type&&p.target===payment.target);if(same)same.value=String(Number(same.value)+Number(payment.value));else payments.push({...payment});}
 const activity=a.item.clone({[`system.activities.${a.id}.consumption`]:{spellSlot:false,targets:payments}},{keepId:true}).system.activities.get(a.id);
 return {activity,usage:{...usage,consume:{action:false,spellSlot:false,resources:true}}};
}
export async function resolveCannonCreation(tx,a,{createSummon}){
 if(!a.flags?.[ID]?.cannonCreate)return false;
 for(const choice of tx.cannonCreation??[]){
  const source=await fromUuid(choice.source),profile=a.availableProfiles.find(p=>p._id===choice.profile);if(!profile)throw Error('Профиль пушки стал недоступен.');
  const summon=await createSummon(a,tx,{source,position:choice.positions[0],seconds:3600,controller:a.actor,nativeProfile:profile,nativeOptions:choice.options,endOnZeroHP:true});
  const nativeId=sourceId(source),kind=['D5MK31ISTHMl4SoL','tUAxlpfVJu233g2S'].includes(nativeId)?'flamethrower':['Oaq74qKapoBHBuLE','PJVpQd9qKw58NWmW'].includes(nativeId)?'ballista':'protector';
  const record={owner:a.actor.uuid,token:summon.token.id,kind,legs:choice.legs,explosive:level(a.actor)>=9&&!!feature(a.actor,'explosive')};
  await summon.effect.setFlag(ID,'artilleristCannon',record);
  const updates={'system.attributes.ac.override':18,'system.attributes.hp.max':level(a.actor)*5,'system.attributes.hp.value':level(a.actor)*5,'system.attributes.hp.temp':0,'system.attributes.hp.formula':'','system.attributes.movement.speeds.walk':choice.legs?'15':'0','system.attributes.movement.speeds.climb':choice.legs?'15':'0',[`flags.${ID}.artilleristCannon`]:record};
  for(const key of ['str','dex','con','int','wis','cha']){updates[`system.abilities.${key}.value`]=10;updates[`system.abilities.${key}.proficient`]=0;}
  await summon.actor.update(updates);
  await summon.actor.updateEmbeddedDocuments('Item',summon.actor.items.map(i=>({_id:i.id,[`flags.${ID}.cannonDirect`]:true})));
  await recordManagedSummon(summon.token);tx.results.push({name:summon.token.name,token:summon.token.uuid,outcome:'Мистическая пушка создана · 1 час'});
 }
 return true;
}

const tokenOf=actor=>canvas.scene.tokens.find(t=>t.actor?.uuid===actor.uuid);
function commandable(a,state){return state.token.parent.id===canvas.scene.id&&distanceAt(tokenOf(a.actor),state.token)<=convertRange(60)+.01;}
function cannonAttack(a,state,{detonate=false}={}){
 const cannon=state.token.actor,original=cannon.items.contents.flatMap(i=>i.system.activities.contents).find(v=>['attack','save','heal'].includes(v.type));if(!original)throw Error('У родной пушки нет активности.');
 const damage=state.record.explosive?3:2,kind=state.record.kind,id='nfCannonAttack01',data={name:state.token.name,img:state.token.texture.src,type:'feat',system:{source:{rules:'2014'},properties:['mgc'],activities:{}},effects:[],flags:{[ID]:{mechanics:{native:true},artilleryAttack:true}}};
 const native=clone(original.toObject());native._id=id;native.activation={type:'special'};native.consumption={spellSlot:false,targets:[]};native.duration={units:'inst'};native.effects=[];native.flags={...native.flags,[ID]:{artilleristOrigin:state.token.uuid,magical:true}};native.range={units:'ft',value:detonate?20:kind==='ballista'?120:kind==='protector'?10:15,override:true};native.target={override:true,affects:{type:kind==='ballista'?'creatureOrObject':'creature'},template:{}};
 if(detonate||kind==='flamethrower'){native.type='save';native.save={ability:['dex'],dc:{calculation:'int',formula:''}};native.damage={onSave:'half',includeBase:false,parts:[{number:detonate?3:damage,denomination:8,types:[detonate?'force':'fire'],bonus:'',custom:{enabled:false},scaling:{mode:''}}]};}
 else if(kind==='ballista'){native.type='attack';native.attack={ability:'int',abilities:['int'],type:{value:'ranged',classification:'spell'},flat:false,bonus:'',critical:{threshold:20}};native.damage={includeBase:false,parts:[{number:damage,denomination:8,types:['force'],bonus:'',custom:{enabled:false},scaling:{mode:''}}]};}
 else {native.type='heal';native.healing={number:null,denomination:null,bonus:'',types:['temphp'],custom:{enabled:true,formula:'max(1,1d8 + @abilities.int.mod)'},scaling:{mode:''}};}
 data.system.activities[id]=native;const item=new CONFIG.Item.documentClass(data,{parent:a.actor});item.prepareFinalAttributes();return item.system.activities.get(id);
}
function movementValid(token,p){
 if(!p||!['x','y','elevation'].every(k=>Number.isFinite(p[k])))throw Error('Не выбрано допустимое место для пушки.');
 const grid=canvas.scene.grid,center=t=>({x:t.x+token.width*grid.size/2,y:t.y+token.height*grid.size/2,elevation:t.elevation??0}),from=center(token),to=center(p),distance=Math.max(grid.measurePath([from,to]).distance,Math.abs(to.elevation-from.elevation));
 if(distance>convertRange(15)+.01)throw Error('Пушка может переместиться или взобраться не дальше 15 футов.');
 if(CONFIG.Canvas.polygonBackends.move.testCollision(from,to,{type:'move',mode:'any'}))throw Error('Путь пушки перекрыт стеной.');
 const rect=canvas.dimensions.sceneRect;if(p.x<rect.x||p.y<rect.y||p.x+token.width*grid.size>rect.right||p.y+token.height*grid.size>rect.bottom)throw Error('Пушка должна остаться на сцене.');
 if(canvas.scene.tokens.some(t=>t.id!==token.id&&t.actor&&p.x<t.x+t.width*grid.size-.01&&p.x+token.width*grid.size>t.x+.01&&p.y<t.y+t.height*grid.size-.01&&p.y+token.height*grid.size>t.y+.01&&Math.abs(p.elevation-t.elevation)<grid.distance))throw Error('Пушка должна закончить движение в незанятом пространстве.');
}
export async function cannonConePicker({actor,token}){
 const owner=fromUuidSync(actor),origin=fromUuidSync(token);if(!owner?.isOwner||origin?.actor?.getFlag(ID,'artilleristCannon')?.owner!==owner.uuid)throw Error('Нет доступа к этой пушке.');
 const original=origin.actor.items.contents.flatMap(i=>i.system.activities.contents).find(a=>a.type==='save');if(!original)throw Error('У огнемёта нет родной области.');
 const {pickTargets}=await import('./targeting.mjs'),selection=await pickTargets(original);return selection?.regionData?{area:selection.regionData}:null;
}
async function activateCannon(tx,a,state,api,key){
 const attack=cannonAttack(a,state),kind=state.record.kind;let targets;
 if(kind==='flamethrower'){
  tx.cannonAreas??={};const before=fingerprint(capture(tx.scope)),clock=turn(),selection=tx.cannonAreas[state.token.id]??await api.rpc(api.owner(a.actor),'cannon-cone',{actor:a.actor.uuid,token:state.token.uuid});guard(tx,before,clock);if(!selection?.area)throw Error('Область огнемёта не выбрана.');
  const native=state.token.actor.items.contents.flatMap(i=>i.system.activities.contents).find(v=>v.type==='save');validateAreaRange(native,selection.area);
  const shapes=selection.area.flatMap(r=>r.shapes??[]),radius=convertRange(15)/canvas.scene.grid.distance*canvas.scene.grid.size;
  if(shapes.length!==1||shapes[0].type!=='cone'||Math.abs(shapes[0].radius-radius)>.1||Math.abs(shapes[0].angle-CONFIG.MeasuredTemplate.defaults.angle)>.05)throw Error('Для огнемёта требуется родной конус длиной 15 футов.');
  const regions=selection.area.map(d=>{const r=new CONFIG.Region.documentClass(d,{parent:canvas.scene});r.updateShapeConstraints();return r;});
  targets=canvas.scene.tokens.filter(t=>t.actor&&!cannonActor(t.actor)&&areaContains(native,selection.area,regions,t));tx.cannonAreas[state.token.id]=clone(selection);tx.results.push({name:state.token.name,outcome:'Огонь поджигает горючие предметы, которые никто не несёт и не носит'});
 }else if(kind==='ballista'){
  const candidates=canvas.scene.tokens.filter(t=>t.actor&&t.id!==state.token.id).filter(t=>{try{validateRange(attack,[t]);return true;}catch{return false;}}),id=await selected(tx,key+':target',a,'Силовая баллиста · цель',candidates.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})),api.choose);if(!id)throw Error('Цель баллисты не выбрана.');targets=candidates.filter(t=>t.uuid===id);
 }else{
  const candidates=canvas.scene.tokens.filter(t=>t.actor&&(!cannonActor(t.actor)||t.id===state.token.id)&&distanceAt(state.token,t)<=convertRange(10)+.01),chosen=new Set([state.token.uuid]);
  for(let n=0;n<=candidates.length;n++){
   const rows=[{id:'done',name:'Применить к выбранным',detail:`Выбрано ${chosen.size}`},{id:'allies',name:'Выбрать себя и всех союзников в радиусе'},...candidates.filter(t=>!chosen.has(t.uuid)).map(t=>({id:t.uuid,name:t.name,img:t.texture.src}))];
   const id=await selected(tx,key+':protector:'+n,a,'Защитник · кому дать временные хиты',rows,api.choose);if(!id)throw Error('Активация защитника отменена.');if(id==='done')break;if(id==='allies'){for(const t of candidates)if(t.disposition*tokenOf(a.actor).disposition>0)chosen.add(t.uuid);break;}if(!candidates.some(t=>t.uuid===id))throw Error('Недопустимая цель защитника.');chosen.add(id);
  }
  targets=candidates.filter(t=>chosen.has(t.uuid));
 }
 validateRange(attack,targets);const start=tx.results.length;await api.stage(tx,attack,targets,key);
 if(kind==='ballista')for(const result of tx.results.slice(start).filter(r=>['hit','critical'].includes(r.outcome))){const target=targets.find(t=>t.uuid===result.token);if(target&&!cannonActor(target.actor)&&target.actor.system.details.type?.value!=='object')result.pushed=await api.push(state.token,target,5,key+':push');}
}
export async function useCannon(tx,a,targets,api){
 if(sourceId(a.item)==='4fOGg3y64MprBu0o'&&a.item.type==='spell'&&targets.some(t=>cannonActor(t.actor))){for(const target of targets.filter(t=>cannonActor(t.actor))){const rs=await api.roll(tx,'mending:'+target.id,{actor:a.actor.uuid,kind:'formula',formula:'2d6',type:'healing',label:'Починка мистической пушки'});tx.results.push({name:target.name,outcome:'Пушка восстановлена',...await api.applyDamage(tx,'mending:'+target.id,a,target,api.damageParts(rs))});}return true;}
 const command=a.flags?.[ID]?.cannonCommand,detonate=a.flags?.[ID]?.cannonDetonate,dismiss=a.flags?.[ID]?.cannonDismiss,handle=a.flags?.[ID]?.cannonHandle;if(!command&&!detonate&&!dismiss&&!handle)return false;
 let states=cannonStates(a.actor).filter(s=>dismiss||commandable(a,s));if(!states.length)throw Error('Мистическая пушка должна находиться в пределах 60 футов.');
 const rows=states.map(s=>({id:s.token.uuid,name:s.token.name,img:s.token.texture.src}));if(command&&states.length===2&&level(a.actor)>=15&&feature(a.actor,'fortified'))rows.unshift({id:'both',name:'Обе пушки · одно бонусное действие'});
 const selectedId=rows.length===1?rows[0].id:await selected(tx,'cannon:select',a,dismiss?'Убрать пушку':detonate?'Взорвать пушку':'Приказать пушке',rows,api.choose);if(!selectedId)throw Error('Пушка не выбрана.');if(selectedId!=='both')states=states.filter(s=>s.token.uuid===selectedId);
 for(const [index,state]of states.entries()){
  const key='cannon:'+index;
  if(handle){
   if(state.token.actor.system.traits.size!=='tiny')throw Error('Держать в одной руке можно только крошечную пушку.');
   if(state.record.carrier){const before=fingerprint(capture(tx.scope)),clock=turn(),p=await api.rpc(api.owner(a.actor),'maneuver-destination',{token:state.token.uuid,maximum:convertRange(5)});guard(tx,before,clock);movementValid(state.token,p);if(distanceAt(tokenOf(a.actor),{...state.token.toObject(),...p})>convertRange(5)+.01)throw Error('Поставьте пушку рядом с собой.');await state.effect.setFlag(ID,'artilleristCannon.carrier',null);await state.token.update(p,{nativeFlowCannonCommand:true});}
   else {if(!freeHand(a.actor)||distanceAt(tokenOf(a.actor),state.token)>convertRange(5)+.01)throw Error('Нужны свободная рука и крошечная пушка в пределах 5 футов.');await state.effect.setFlag(ID,'artilleristCannon.carrier',a.actor.uuid);await reconcileCannons();}
   await recordManagedSummon(state.token);tx.results.push({name:state.token.name,outcome:state.record.carrier?'Пушка поставлена':'Пушка в руке'});continue;
  }
  if(dismiss){await state.effect.delete();await syncManagedSummons();tx.results.push({name:state.token.name,outcome:'Пушка убрана'});continue;}
  if(detonate){const attack=cannonAttack(a,state,{detonate:true}),victims=canvas.scene.tokens.filter(t=>t.actor&&t.id!==state.token.id&&!cannonActor(t.actor)&&distanceAt(state.token,t)<=convertRange(20)+.01);await api.stage(tx,attack,victims,key+':detonate');await state.effect.delete();await syncManagedSummons();tx.results.push({name:state.token.name,outcome:'Пушка уничтожена взрывом'});continue;}
  const move=state.record.legs?await selected(tx,key+':mode',a,state.token.name,[{id:'activate',name:'Активировать'},{id:'move-activate',name:'Переместить до 15 футов и активировать'},{id:'move',name:'Только переместить до 15 футов'}],api.choose):'activate';if(!move)throw Error('Приказ отменён.');
  if(move!=='activate'){
   tx.cannonMoves??={};const before=fingerprint(capture(tx.scope)),clock=turn(),p=tx.cannonMoves[state.token.id]??await api.rpc(api.owner(a.actor),'maneuver-destination',{token:state.token.uuid,maximum:convertRange(15),vertical:true});guard(tx,before,clock);movementValid(state.token,p);tx.cannonMoves[state.token.id]=clone(p);if(state.record.carrier)await state.effect.setFlag(ID,'artilleristCannon.carrier',null);await state.token.move({...p,action:'displace'},{nativeFlowCannonCommand:true,animate:true});await recordManagedSummon(state.token);
  }
  if(move!=='move')await activateCannon(tx,a,state,api,key);
 }
 return true;
}
export async function reconcileCannons(){
 if(isRestoring())return;
 for(const owner of actors())for(const state of cannonStates(owner)){
  const carrier=state.record.carrier&&fromUuidSync(state.record.carrier,{strict:false}),token=carrier&&canvas.scene.tokens.find(t=>t.actor?.uuid===carrier.uuid);if(!state.record.carrier)continue;
  if(!token||incapacitated(carrier)){await state.effect.setFlag(ID,'artilleristCannon.carrier',null);continue;}
  const s=canvas.scene.grid.size,x=token.x+(token.width-state.token.width)*s/2,y=token.y+(token.height-state.token.height)*s/2;
  if(Math.abs(state.token.x-x)>.01||Math.abs(state.token.y-y)>.01||state.token.elevation!==token.elevation){await state.token.update({x,y,elevation:token.elevation},{nativeFlowCannonCommand:true});await recordManagedSummon(state.token);}
 }
}
export function registerArtillerist(){Hooks.on('preMoveToken',(token,_move,options)=>{if(!game.ready||isRestoring()||options.isUndo||options.nativeFlowRestore||options.nativeFlowCannonCommand||!cannonActor(token.actor))return;ui.notifications.warn('Перемещайте мистическую пушку через приказ изобретателя.');return false;});}
