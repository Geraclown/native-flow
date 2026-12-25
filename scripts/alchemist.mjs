import {ID} from './rules.mjs';
import {guardSnapshot,clone,incapacitated,capture,fingerprint,turn,actors} from './state.mjs';
import {enchantmentActors} from './enchantments.mjs';
import {castsSpell,identifier} from './library.mjs';
import {claimSpellObjectDamageBonus} from './spell-objects.mjs';
import {rpc,owner} from './transport.mjs';

const sources={x9bEMouWyRIzSBWj:'elixir',sDngvxm6j42ASXJL:'savant',hvoH4QN7OZGIiQAW:'reagents',lW2ODC4EdFsZbXsK:'mastery'};
const sourceId=item=>(item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??item.flags?.[ID]?.laaruSource)?.split('.').at(-1)??item.id??item._id;
export const alchemistKind=item=>item?.type==='feat'&&item.system.source?.rules==='2014'?sources[sourceId(item)]??null:null;
const level=actor=>Number(actor.classes?.artificer?.system.levels)||0;
const feature=(actor,kind)=>actor.items.find(i=>alchemistKind(i)===kind&&!i.getFlag(ID,'formStored'));
export const alchemistSupplies=actor=>actor.itemTypes.tool.find(i=>i.system.type?.baseItem==='alchemist'&&i.system.quantity>0&&!i.getFlag(ID,'dropped'));
const freeGrantIds={DoYrKNrFPCaPySjV:'lesser',MnCHFxwzCeYsBl2Q:'mastery'};
const freeSpellSources={SbBquXD3ciRsDLsk:'lesser',lFqzcFBz3F0u96i1:'mastery',Ppe5e5OG42FL2kEH:'mastery'};
const types=['healing','swiftness','resilience','boldness','flight','transformation'];
export const elixirRecord=item=>item?.getFlag?.(ID,'alchemistElixir');

/** Preserve native advancement, ordinary granted spell Items and their pools.
 * Only the two erroneous source grant configurations need correction. */
export function adaptAlchemistData(source){
 const s=source.system;if(!s||s.source?.rules!=='2014')return;
 if(sourceId(source)==='M5FCEUIOSTX7Evnm'){
  for(const a of Object.values(s.advancement??{})){
   if(a._id==='DoYrKNrFPCaPySjV'&&a.configuration.spell){a.configuration.spell.uses.max='max(@abilities.int.mod,1)';a.configuration.spell.uses.per='lr';a.configuration.spell.ability=['int'];}
   if(a._id==='MnCHFxwzCeYsBl2Q'&&a.configuration.spell)a.configuration.spell.uses.per='lr';
   if(a._id==='u1r4gs7furmirxy5')a.configuration.optional=false;
  }
 }
 // Already granted spell documents retain the native ItemGrant pool. Correct
 // only the exact grant provenance, never all copies of Lesser Restoration.
 const grant=source.flags?.dnd5e?.advancementOrigin?.split('.').at(-1),spell=freeSpellSources[sourceId(source)];
 if(source.type==='spell'&&spell&&freeGrantIds[grant]===spell){
  source.flags??={};source.flags[ID]??={};source.flags[ID].alchemistFreeSpell=spell;
  s.uses={...s.uses,max:spell==='lesser'?'max(@abilities.int.mod,1)':'1',recovery:[{period:'lr',type:'recoverAll'}]};
 }
 const kind=alchemistKind(source);if(!kind||source.flags?.[ID]?.alchemistAdapter===1)return;
 source.flags??={};source.flags[ID]??={};source.flags[ID].alchemistAdapter=1;source.flags[ID].mechanics={...source.flags[ID].mechanics,native:true,alchemist:kind};
 s.activities??={};
 if(kind==='elixir'){
  const original=s.activities.dnd5eactivity000;
  if(original?.type==='enchant'){
   for(const [index,p] of original.effects.entries()){const effect=source.effects?.find(e=>e._id===p._id);if(effect){effect.disabled=true;effect.flags??={};effect.flags[ID]??={};effect.flags[ID].elixirKind=index;}}
   // With the obsolete Enchant activity removed these former templates must
   // not become active effects on the feature Item itself.
   for(const effect of source.effects??[])if(['o7bBh25LXZDTJCQC','2ybMzNqFDrBOZdFB','07BesN8uT13w7KGR','N0mXaMNVch7Rukh5'].includes(effect._id))effect.disabled=true;
   s.activities.dnd5eactivity000={_id:'dnd5eactivity000',name:source.name,type:'utility',activation:{type:'action'},consumption:{targets:[],spellSlot:false},range:{units:'self'},target:{affects:{type:'self'},prompt:false},flags:{[ID]:{alchemistCreate:true}}};
  }
  // Free elixirs are made during the existing long-rest event; they are not
  // banked daily activations that can be spent in combat.
  s.uses={max:'',spent:0,recovery:[]};
 }else if(['savant','reagents','mastery'].includes(kind))delete s.activities.dnd5eactivity000;
}
export function validateAlchemist(a,targets=[],usage={}){
 const record=elixirRecord(a.item);
 if(record){
  if(a.item.system.uses.value<1)throw Error('Эликсир уже выпит.');
  if(targets.length!==1||targets[0].actor.uuid!==a.actor.uuid&&!incapacitated(targets[0].actor))throw Error('Действием можно выпить эликсир самому или влить его в выведенное из строя существо.');
 }
 if(a.flags?.[ID]?.alchemistCreate&&(!feature(a.actor,'elixir')||level(a.actor)<3||!alchemistSupplies(a.actor)))throw Error('Для создания эликсира нужны 3-й уровень изобретателя и инструменты алхимика.');
 if(a.item.getFlag(ID,'alchemistFreeSpell')&&usage.consume?.spellSlot!==true){
  const lesser=a.item.getFlag(ID,'alchemistFreeSpell')==='lesser';
  if(level(a.actor)<(lesser?9:15)||!feature(a.actor,lesser?'reagents':'mastery')||!alchemistSupplies(a.actor))throw Error('Для этого бесплатного заклинания нужны соответствующая способность и инструменты алхимика.');
 }
}
const containers=actor=>actor.itemTypes.container.filter(i=>['lHS63sC6bypENNlR','meJEfX3gZgtMX4x2'].includes(sourceId(i))||i.getFlag(ID,'elixirVessel'));
export const emptyElixirVessels=actor=>containers(actor).filter(i=>Number(i.system.quantity)>0&&!actor.items.some(child=>child.system.container===i.id)&&!Object.values(i.system.currency??{}).some(v=>Number(v)>0));
export function alchemistScope(a){
 if(a.flags?.[ID]?.alchemistCreate)return enchantmentActors().filter(actor=>actor.items.some(i=>elixirRecord(i)?.creator===a.actor.uuid)).map(actor=>actor.uuid);
 const uuid=elixirRecord(a.item)?.creator;return uuid&&fromUuidSync(uuid,{strict:false})?[uuid]:[];
}
async function selected(tx,key,a,title,choices,choose){
 const before=guardSnapshot(tx),clock=turn(),value=await choose(tx,key,a.actor,title,choices);
 if(before!==fingerprint(capture(tx.scope))||clock!==turn()){const error=Error('Персонаж изменился во время выбора эликсира.');error.nativeFlowConflict=true;throw error;}
 return value;
}
export async function prepareAlchemistUsage(tx,a,usage,{choose}){
 if(a.item.getFlag(ID,'alchemistFreeSpell')==='mastery'&&usage.consume?.spellSlot!==true){
  const activity=a.item.clone({'system.properties':[...a.item.system.properties].filter(p=>p!=='material')},{keepId:true}).system.activities.get(a.id);
  return {activity,usage};
 }
 if(!a.flags?.[ID]?.alchemistCreate)return null;
 const vessels=emptyElixirVessels(a.actor);if(!vessels.length)throw Error('Нужна пустая склянка или пузырёк в инвентаре.');
 const vial=await selected(tx,'alchemist:vial',a,'Пустой сосуд для эликсира',vessels.map(i=>({id:i.id,name:i.name,img:i.img})),choose);
 if(!vial)throw Error('Сосуд не выбран. Ресурсы не потрачены.');
 const effects=types.map((_type,index)=>a.item.effects.find(e=>e.getFlag(ID,'elixirKind')===index));
 if(effects.length!==6||effects.some(e=>!e))throw Error('В источнике отсутствует один из шести эффектов эликсира.');
 if(tx.alchemistFree){tx.alchemistCreation={vial,variant:null};return {activity:a,usage:{...usage,consume:{action:false,spellSlot:false,resources:false}}};}
 const variant=await selected(tx,'alchemist:variant',a,'Эффект дополнительного эликсира',effects.map((e,n)=>({id:String(n),name:e.name,img:e.img})),choose);
 if(variant==null)throw Error('Эффект эликсира не выбран. Ресурсы не потрачены.');
 const slots=Object.entries(a.actor.system.spells).filter(([id,s])=>(/^spell[1-9]$/.test(id)||id==='pact')&&s.value>0&&Number(s.level??id.slice(5))>=1);
 if(!slots.length)throw Error('Для дополнительного эликсира нужна ячейка 1-го уровня или выше.');
 const slot=await selected(tx,'alchemist:slot',a,'Ячейка для одного эликсира',slots.map(([id,s])=>({id,name:`${s.level??id.slice(5)}-й уровень`,detail:`Осталось ${s.value}/${s.max}`})),choose);
 if(!slot)throw Error('Ячейка не выбрана. Ресурсы не потрачены.');
 tx.alchemistCreation={vial,variant:Number(variant)};
 const activity=a.item.clone({[`system.activities.${a.id}.consumption`]:{spellSlot:false,targets:[{type:'attribute',target:`spells.${slot}.value`,value:'1',scaling:{}}]}},{keepId:true}).system.activities.get(a.id);
 return {activity,usage:{...usage,consume:{action:false,spellSlot:false,resources:true}}};
}
function elixirData(a,index,vial){
 const profile=a.item.effects.find(e=>e.getFlag(ID,'elixirKind')===index);if(!profile)throw Error('Не найден родной эффект эликсира.');
 const description=profile.system.changes.find(c=>c.key==='system.description.value')?.value??profile.description;
 const modifier=a.actor.system.abilities.int.mod,reagents=level(a.actor)>=9&&!!feature(a.actor,'reagents');
 const record={creator:a.actor.uuid,feature:a.item.uuid,kind:types[index],modifier,reagents,created:game.time.worldTime};
 return {name:profile.name,img:profile.img,type:'consumable',system:{identifier:'experimental-elixir-'+types[index],description:{value:description},source:{rules:'2014',book:'TCE'},type:{value:'potion'},quantity:1,container:vial.id,uses:{max:'1',spent:0,recovery:[]},properties:['mgc'],activities:{nfElixirDrink000:{_id:'nfElixirDrink000',name:'Выпить / влить эликсир',type:'utility',activation:{type:'action'},consumption:{spellSlot:false,targets:[{type:'itemUses',target:'',value:'1',scaling:{}}]},range:{units:'touch'},target:{affects:{type:'creature',count:'1'},prompt:true},flags:{[ID]:{alchemistDrink:true}}}}},flags:{[ID]:{alchemistElixir:record,mechanics:{native:true}}}};
}
export async function createElixir(tx,a,selection){
 const vial=a.actor.items.get(selection.vial);if(!vial||!emptyElixirVessels(a.actor).some(i=>i.id===vial.id))throw Error('Выбранный сосуд больше не пуст или недоступен.');
 let physical=vial;
 if(Number(vial.system.quantity)>1){const data=vial.toObject();delete data._id;data.system.quantity=1;await vial.update({'system.quantity':vial.system.quantity-1});[physical]=await a.actor.createEmbeddedDocuments('Item',[data]);}
 const [item]=await a.actor.createEmbeddedDocuments('Item',[elixirData(a,selection.variant,physical)]);
 tx.results.push({name:item.name,outcome:'Создан эликсир · до следующего долгого отдыха изобретателя'});return item;
}
export async function resolveAlchemist(tx,a,targets,{roll,applyDamage,damageParts,applyEffects,alterSelf}){
 if(a.flags?.[ID]?.alchemistCreate){let selection=tx.alchemistCreation;if(tx.alchemistFree){const rs=await roll(tx,'alchemist:elixir',{actor:a.actor.uuid,kind:'formula',formula:'1d6',label:'Экспериментальный эликсир · случайный эффект'});selection={...selection,variant:rs[0].total-1};}await createElixir(tx,a,selection);return true;}
 const r=elixirRecord(a.item);if(!r)return false;
 const target=targets[0];if(!target)throw Error('Не выбрана цель эликсира.');
 let effect;
 switch(r.kind){
  case 'healing':{const rs=await roll(tx,'damage:elixir-healing',{actor:a.actor.uuid,kind:'formula',formula:`max(0,2d4 + (${Number(r.modifier)}))`,type:'healing',label:a.item.name});tx.results.push({name:target.name,outcome:'Лечение',...await applyDamage(tx,'elixir-healing',a,target,damageParts(rs))});break;}
  case 'swiftness':effect={speedBonus:10,seconds:3600};break;
  case 'resilience':effect={acBonus:1,seconds:600};break;
  case 'boldness':effect={bonuses:{attack:'1d4',save:'1d4'},seconds:60};break;
  case 'flight':effect={flight:10,seconds:600};break;
  case 'transformation':await alterSelf(tx,a,target,{seconds:600,concentration:null,edition:'2014'});break;
  default:throw Error('Неизвестный эффект эликсира.');
 }
 if(effect)await applyEffects(a,tx,[target.actor],{extra:{...effect,replaceNative:true}});
 const creator=fromUuidSync(r.creator,{strict:false}),reagents=creator?level(creator)>=9&&!!feature(creator,'reagents'):r.reagents,reagentModifier=creator?.system.abilities.int.mod??r.modifier;
 if(reagents){const rs=await roll(tx,'damage:elixir-reagents',{actor:a.actor.uuid,kind:'formula',formula:`max(1,2d6 + (${Number(reagentModifier)}))`,type:'temphp',label:'Восстанавливающие реагенты'});tx.results.push({name:target.name,outcome:'Временные хиты',...await applyDamage(tx,'elixir-reagents',a,target,damageParts(rs))});}
 await a.actor.deleteEmbeddedDocuments('Item',[a.item.id]);tx.results.push({name:target.name,outcome:'Эликсир выпит'});return true;
}

/** Savant applies to one qualifying roll, including the first actual damage
 * roll of a sustained spell; inventory alone does not assert a focus choice. */
export async function alchemicalSavant(tx,key,a,{choose}){
 const savant=feature(a.actor,'savant');if(!savant||level(a.actor)<5||!castsSpell(a)||!alchemistSupplies(a.actor))return null;
 const configs=a.getDamageConfig?.().rolls??[],indexes=configs.map((r,n)=>({r,n})).filter(({r})=>['healing','acid','fire','necrotic','poison'].includes(r.options?.type)&&!new Roll((r.parts??[r.formula??'0']).join(' + '),r.data??{}).isDeterministic);if(!indexes.length)return null;
 const ledger=tx.alchemicalSavant??={},areaUuid=a.item.getFlag(ID,'spellAreaEffect'),cast=areaUuid??a.item.getFlag(ID,'spellObjectAttack')??a.item.uuid;
 if(ledger[cast]&&ledger[cast].key!==key)return null;
 if(ledger[cast])return ledger[cast];
 const persistent=fromUuidSync(areaUuid??a.item.getFlag(ID,'spellObjectAttack')??'',{strict:false});
 if(persistent?.getFlag(ID,areaUuid?'recipe.area.damageClaims.alchemicalSavant':'spellObject.damageClaims.alchemicalSavant'))return null;
 const selected=await choose(tx,'alchemical-savant:'+key,a.actor,savant.name,indexes.map(({r,n})=>({id:String(n),name:`+${Math.max(1,a.actor.system.abilities.int.mod)} · ${game.i18n.localize(CONFIG.DND5E.damageTypes[r.options.type]?.label??CONFIG.DND5E.healingTypes[r.options.type]?.label??r.options.type)}`,img:savant.img,detail:'Заклинание сотворено через инструменты алхимика · один бросок'})));
 if(selected==null)return null;
 if(!await claimSpellObjectDamageBonus(a,'alchemicalSavant'))return null;
 if(areaUuid){if(!persistent?.active)return null;await persistent.setFlag(ID,'recipe.area.damageClaims.alchemicalSavant',true);}
 return ledger[cast]={key,index:Number(selected),bonus:Math.max(1,a.actor.system.abilities.int.mod)};
}

/** Ordinary rest expiration is not undone with the optional new creation.
 * Each free creation is then an ordinary engine transaction: native d6,
 * inventory, replay, owner choice and undo use the existing journal. */
export async function alchemistRest(actor,result,{run}){
 if(!result.longRest)return;
 for(const holder of enchantmentActors()){
  const expired=holder.items.filter(i=>elixirRecord(i)?.creator===actor.uuid);if(expired.length)await holder.deleteEmbeddedDocuments('Item',expired.map(i=>i.id));
 }
 const item=feature(actor,'elixir'),activity=item?.system.activities.find(a=>a.flags?.[ID]?.alchemistCreate);
 if(!activity||level(actor)<3||!alchemistSupplies(actor)||!emptyElixirVessels(actor).length)return;
 const count=level(actor)>=15?3:level(actor)>=6?2:1,yes=await rpc(owner(actor),'choose',{actor:actor.uuid,title:`Экспериментальные эликсиры · ${count} после долгого отдыха`,choices:[{id:'create',name:'Создать случайные эликсиры',img:item.img,detail:'Отдельный бросок к6 и пустой сосуд для каждого'}]});
 if(yes==null||yes===false||yes==='skip')return;if(yes!=='create')throw Error('Недопустимый выбор создания эликсиров.');
 const target=canvas.scene.tokens.find(t=>t.actor?.uuid===actor.uuid);
 for(let n=0;n<count&&emptyElixirVessels(actor).length;n++)await run({activity:activity.uuid,targets:target?[target.uuid]:[],usage:{consume:{resources:false,spellSlot:false}},alchemistFree:true,cost:'special'},game.user);
}
