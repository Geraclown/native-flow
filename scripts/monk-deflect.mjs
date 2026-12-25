import {ID} from './rules.mjs';
import {monkFeature,monkLevel,validateMonk2014} from './monk-2014.mjs';
import {guardSnapshot,snapshotActorData,capture,fingerprint,turn} from './state.mjs';
const clone=x=>foundry.utils.deepClone(x?.toObject?.()??x);
export const isRangedWeaponHit=(a,attack)=>!!attack&&(a.getActionType?.()==='rwak'||a.attack?.type.classification==='weapon'&&attack.options?.attackMode?.startsWith('thrown'));
export const deflectEligible=(item,a,attack)=>!!monkFeature(item.actor,'deflect-missiles')&&isRangedWeaponHit(a,attack);
/** Identify the actual projectile, including the last arrow already consumed by native rollAttack. */
function projectileData(tx,a,attack){
 const ammo=attack.options?.ammunition;
 if(ammo){const data=a.actor.items.get(ammo)?.toObject()??snapshotActorData(tx.before,a.actor.uuid)?.items.find(i=>i._id===ammo);return data?{data:clone(data),kind:'ammo'}:null;}
 if(attack.options?.attackMode?.startsWith('thrown')||a.item.system.properties?.has('thr'))return {data:a.item.toObject(),kind:'thrown',source:a.actor.items.get(a.item.id)};
 return null;
}
export function deflectedActivity(feature,incoming,projectile,mode='martial'){
 const actor=feature.actor,unarmored=!actor.system.attributes.ac.equippedArmor&&!actor.system.attributes.ac.equippedShield,level=monkLevel(actor),die=level>=17?10:level>=11?8:level>=5?6:4;
 const source=incoming.item.type==='weapon'?incoming.item.system.damage.base:incoming.damage?.parts?.[0];
 if(mode==='missile'&&!source)throw Error('В источнике нет данных урона снаряда.');
 let base=mode==='martial'?{number:1,denomination:die,bonus:'',custom:{enabled:false,formula:''},types:[...(source?.types??['piercing'])]}:clone(source);
 if(mode==='martial'&&!unarmored)throw Error('Урон Боевых искусств требует отсутствия брони и щита.');
 // The arrow does not inherit the bow's enhancement or the shooter's damage riders.
 const missile=projectile?.data,properties=(missile?.system.properties??[]).filter(p=>['mgc','ada','sil'].includes(p)),magicalBonus=Number(missile?.system.magicalBonus)||0;
 const ability='dex'; // Martial Arts permits Dexterity instead of Strength, never the inverse for a ranged weapon.
 const id='nfDeflectReturn0',data={_id:feature.id,name:'Возврат снаряда · '+incoming.item.name,img:missile?.img??incoming.item.img,type:'weapon',effects:[],flags:{[ID]:{deflectedMissile:true}},system:{identifier:'deflected-missile',source:{rules:'2014'},type:{value:'simpleR'},equipped:true,quantity:1,proficient:1,properties,magicalBonus,range:{value:20,long:60,units:'ft'},damage:{base},activities:{[id]:{_id:id,type:'attack',activation:{type:'special'},consumption:{targets:[],spellSlot:false},range:{override:false,units:'ft'},target:{affects:{type:'creature',count:'1'},template:{}},attack:{ability,bonus:'',flat:false,type:{value:'ranged',classification:'weapon'}},damage:{includeBase:true,parts:[],critical:{allow:true}},effects:[]}}}};
 const item=new CONFIG.Item.documentClass(data,{parent:actor});item.prepareFinalAttributes();return item.system.activities.get(id);
}
async function catchProjectile(tx,defender,projectile){
 if(!projectile)return null; // No invented inventory item for an unauthored monster missile.
 const data=clone(projectile.data);data.name=data.name.replace(/\[.*?\]/g,'').trim();data.system.quantity=1;data.system.equipped=false;data.system.container=null;if(data.flags?.dnd5e)delete data.flags.dnd5e.consumed;
 // Returning weapons normally remain in the thrower's inventory. A successful catch prevents that return.
 const source=projectile.source;if(projectile.kind==='thrown'&&source?.system.properties.has('ret'))await source.update({'system.quantity':Math.max(0,Number(source.system.quantity)-1)});
 const transfer=projectile.kind==='thrown'&&source&&Number(source.system.quantity)===0;
 if(transfer)await source.delete();else delete data._id;
 const [caught]=await defender.createEmbeddedDocuments('Item',[data],{keepId:!!transfer});tx.results.push({name:defender.name,outcome:'Пойман снаряд: '+caught.name});return caught;
}
export async function finishDeflection(tx,key,incoming,target,attack,response,remaining,{choose,consume,stage,validateRange,distanceAt,convertRange}){
 if(!response.deflection||remaining>0||response.deflection.reduction<response.deflection.rawDamage)return;
 const feature=fromUuidSync(response.deflection.source,{strict:false});if(!feature||!deflectEligible(feature,incoming,attack))return;
 validateMonk2014({item:feature,actor:feature.actor});
 const actor=feature.actor,payment=feature.system.activities.get('dnd5eactivity000'),payable=payment?.canUse&&await payment._prepareUsageUpdates(payment._prepareUsageConfig({create:false,consume:{action:false,spellSlot:false}}),{returnErrors:true});
 const pick=async(suffix,title,choices)=>{const before=guardSnapshot(tx),expectedTurn=turn(),selected=await choose(tx,'deflect-'+suffix+':'+key,actor,title,choices);if(expectedTurn!==turn()||fingerprint(capture(tx.scope))!==before){const error=Error('Участник или ход изменился во время отбивания снаряда.');error.nativeFlowConflict=true;throw error;}return selected;};
 const projectile=projectileData(tx,incoming,attack),unarmored=!actor.system.attributes.ac.equippedArmor&&!actor.system.attributes.ac.equippedShield;
 const candidates=canvas.scene.tokens.filter(t=>t.actor&&t.actor.uuid!==actor.uuid&&distanceAt(target,t)<=convertRange(60)+.05);
 const choices=[{id:'catch',name:'Поймать снаряд',detail:'Подтверждаю: есть свободная рука, снаряд помещается в одну руку'}];
 if(payable&&!Array.isArray(payable)&&candidates.length)choices.push({id:'return',name:'Поймать и бросить · 1 ци',detail:'Та же реакция; свободная рука и снаряд размером не больше одной руки'});
 const selected=await pick('catch','Отбивание снарядов · урон снижен до 0',choices);if(!selected)return;
 if(!choices.some(c=>c.id===selected))throw Error('Недопустимый выбор отбивания.');
 const caught=await catchProjectile(tx,actor,projectile);if(selected!=='return')return;
 const mode=unarmored?await pick('damage','Урон возвращаемого снаряда',[{id:'martial',name:'Кость Боевых искусств'},...(incoming.item.system.damage?.base||incoming.damage?.parts?.length?[{id:'missile',name:'Обычный урон снаряда'}]:[])]):'missile';if(!mode)return;
 const activity=deflectedActivity(feature,incoming,projectile,mode),eligible=candidates.filter(t=>{try{validateRange(activity,[t]);return true;}catch{return false;}}),id=await pick('target','Цель возвращаемого снаряда · 20/60 футов',eligible.map(t=>({id:t.uuid,name:t.name,img:t.texture.src}))),victim=eligible.find(t=>t.uuid===id);if(!victim)return;
 validateRange(activity,[victim]);await consume(payment,{consume:{action:false,spellSlot:false}});
 // An arrow/javelin thrown again is no longer being held; native returning weapons stay with their new wielder.
 if(caught&&!caught.system.properties?.has('ret'))await caught.delete();
 await stage(tx,activity,[victim],key+':deflected');
}
