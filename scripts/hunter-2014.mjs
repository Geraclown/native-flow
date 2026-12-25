import {ID} from './rules.mjs';
import {guardSnapshot,capture,fingerprint,turn,onTurn,absent,incapacitated} from './state.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {rangeDistance,visible,validateRange} from './conditions.mjs';
import {fogObscures} from './areas.mjs';
import {nonCreatureSpellObject} from './spell-objects.mjs';
import {profile,primaryActivity,adaptActivity,mechanicConditions} from './library.mjs';

export const hunterSources={
 StfmqK1twVfukpa0:{key:'giant-killer',level:3},C6sHdDGmCMo0cYHd:{key:'horde-breaker',level:3},
 pAQMJU5R9SGUmzHU:{key:'escape-the-horde',level:7},slelvrm83v9UAKZU:{key:'multiattack-defense',level:7},zbHu0NvHuII8lR7W:{key:'steel-will',level:7},
 '1DY8w3CXeD7PHDXF':{key:'whirlwind-attack',level:11},l7W6JB9yWLLLtQKP:{key:'volley',level:11},Xf763cJoDHPPWSGG:{key:'stand-against-the-tide',level:15}
};
const sourceId=item=>{const uuid=item?._stats?.compendiumSource??item?.flags?.dnd5e?.sourceId??item?.flags?.[ID]?.laaruSource;return uuid?.startsWith('Compendium.laaru-dnd5-hw.classfeatures.')?uuid.split('.').at(-1):!item?.pack||item.pack==='laaru-dnd5-hw.classfeatures'?item.id??item._id:null;};
export const hunterRule=item=>item?.system?.source?.rules==='2014'?hunterSources[sourceId(item)]:null;
const rangerLevel=actor=>Number(actor?.classes?.ranger?.system.source.rules==='2014'?actor.classes.ranger.system.levels:0);
export const hunterFeature=(actor,key)=>!actor?.getFlag(ID,'form')&&actor?.items.find(i=>{const r=hunterRule(i);return r?.key===key&&rangerLevel(actor)>=r.level&&!i.getFlag(ID,'formStored');});
const token=actor=>canvas.scene.tokens.find(t=>t.actor?.uuid===actor.uuid);
const creature=t=>!!t?.actor&&!absent(t.actor)&&!t.getFlag(ID,'stonePanel')&&!t.actor.getFlag(ID,'artilleristCannon')&&!nonCreatureSpellObject(t.actor);
export const hunterScope=(a,targets)=>[a.actor,...targets.map(t=>t.actor)].some(actor=>hunterFeature(actor,'horde-breaker')||hunterFeature(actor,'stand-against-the-tide'))?canvas.scene.tokens.filter(t=>t.actor).map(t=>t.actor.uuid):[];
export function adaptHunterData(source){
 const r=hunterRule(source);if(!r)return;
 for(const a of Object.values(source.system.activities??{}))if(a._id==='dnd5eactivity000'){
  a.consumption={...a.consumption,spellSlot:false,targets:[]};
  a.flags??={};a.flags[ID]={...a.flags[ID],hunter2014:r.key};
  if(['volley','whirlwind-attack'].includes(r.key)){
   a.activation={...a.activation,override:true,type:'action',value:1};a.range={override:true,units:'any'};
   a.target={override:true,affects:{type:'creature',count:''},template:{},prompt:true};
  }
 }
}
export function validateHunterActivity(a,{event=false}={}){
 const r=hunterRule(a.item);if(!r)return;
 if(!hunterFeature(a.actor,r.key))throw Error('Недостаточный уровень следопыта 2014 для этой способности.');
 if(!event&&!['volley','whirlwind-attack'].includes(r.key))throw Error('Эта способность Охотника предлагается при подходящей атаке.');
}
export const hunterVolley=a=>hunterRule(a.item)?.key==='volley';
export function hunterEligible(item,a,target){
 const r=hunterRule(item);if(!r)return true;
 if(!hunterFeature(item.actor,r.key))return false;
 const source=token(a.actor),self=token(item.actor);
 if(r.key==='giant-killer')return !!source&&!!self&&['lg','huge','grg'].includes(a.actor.system.traits.size)&&distanceAt(self,source)<=convertRange(5)+.01&&visible(self,source);
 if(r.key==='stand-against-the-tide')return !!source&&!!self&&source.disposition*self.disposition===-1&&['mwak','msak'].includes(a.getActionType?.())&&hunterRedirectTargets(a,target).length>0;
 return true;
}
export function hunterRedirectTargets(a,defender){
 const source=token(a.actor);if(!source)return [];
 return canvas.scene.tokens.filter(t=>creature(t)&&t.actor.uuid!==a.actor.uuid&&t.actor.uuid!==defender.actor.uuid&&distanceAt(source,t)<=(rangeDistance(a,true)??rangeDistance(a)??convertRange(5))+.01);
}
export function hunterFearSave(a,target){
 if(!hunterFeature(target.actor,'steel-will'))return false;
 const p=profile(a.item),rules=[p.effect,p.saveEffect,p.failedSave,p.smiteEffect,p.rider?.save];
 if(rules.some(r=>r?.status==='frightened'||r?.statuses?.includes?.('frightened')))return true;
 return (a.applicableEffects??[]).some(ref=>{const effect=a.item.effects.get(ref._id);return effect?.statuses.has('frightened');});
}
export function hunterArmorBonus(a,target){
 if(!hunterFeature(target.actor,'multiattack-defense'))return 0;
 return target.actor.effects.some(e=>e.active&&!e.duration.expired&&e.getFlag(ID,'recipe')?.hunterDefense?.includes(a.actor.uuid))?4:0;
}
export async function hunterHit(tx,a,target,{applyEffects}){
 const feature=hunterFeature(target.actor,'multiattack-defense');if(!feature)return;
 const previous=target.actor.effects.find(e=>e.active&&!e.duration.expired&&e.getFlag(ID,'recipe')?.hunterDefense),attackers=[...new Set([...(previous?.getFlag(ID,'recipe').hunterDefense??[]),a.actor.uuid])];
 await applyEffects(a,tx,[target.actor],{extra:{featureSource:feature.uuid,replaceNative:true,hunterDefense:attackers,expiry:'currentEnd',seconds:6}});
}
async function choice(tx,key,actor,title,choices,choose){
 const before=guardSnapshot(tx),clock=turn(),selected=await choose(tx,key,actor,title,choices);
 if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const e=Error('Участник или ход изменился во время выбора Охотника.');e.nativeFlowConflict=true;throw e;}
 return selected;
}
function ammunition(a,count=1){
 if(!a.item.system.properties?.has('amm'))return !a.flags?.[ID]?.attackMode?.startsWith('thrown')||a.item.system.properties.has('ret')||Number(a.item.system.quantity)>=count;
 const options=a.item.system.ammunitionOptions??[];
 if(options.some(row=>row.item?.system.properties.has('ret')&&Number(row.item.system.quantity)>0))return true;
 return options.reduce((total,row)=>total+Number(a.actor.items.get(row.value)?.system.quantity??0),0)>=count;
}
export function hunterWeaponForShot(a){
 if(!a.item.system.properties?.has('amm'))return a;
 const options=(a.item.system.ammunitionOptions??[]).filter(row=>Number(a.actor.items.get(row.value)?.system.quantity)>0),last=a.item.getFlag('dnd5e',`last.${a.id}.ammunition`),selected=options.find(row=>row.value===last)??options[0];
 if(!selected)throw Error('Для этой атаки нет боеприпасов.');
 return a.item.clone({[`flags.dnd5e.last.${a.id}.ammunition`]:selected.value},{keepId:true}).system.activities.get(a.id);
}
function hunterRanged(a){
 if(a.attack.type.value==='ranged')return a;
 const mode=a.item.system.attackModes?.find(m=>m.value==='thrown')?.value;if(!mode)return null;
 return a.item.clone({[`system.activities.${a.id}.attack.type.value`]:'ranged',[`system.activities.${a.id}.flags.${ID}.attackMode`]:mode},{keepId:true}).system.activities.get(a.id);
}
export function hunterWeapons(actor,kind){
 return actor.items.contents.filter(i=>i.type!=='spell'&&!i.getFlag(ID,'formStored')&&(i.type!=='weapon'||i.system.equipped||i.system.type?.value==='natural')).flatMap(i=>i.system.activities?.contents??[]).filter(a=>a.type==='attack'&&a.canUse).map(a=>kind==='volley'?hunterRanged(a):a.attack.type.value==='melee'?a:null).filter(a=>a&&ammunition(a));
}
function volleyPointVisible(source,point){
 const senses=source.actor.system.attributes.senses,blind=convertRange(Number(senses.blindsight??senses.ranges?.blindsight)||0,senses.units??'ft'),blindCovers=blind>0&&distanceAt(source,point)<=blind;
 if((source.actor.statuses.has('blinded')||fogObscures(source,point))&&!blindCovers)return false;
 const size=canvas.scene.grid.size,from={x:source.x+source.width*size/2,y:source.y+source.height*size/2,elevation:source.elevation+(source.depth??1)*canvas.scene.grid.distance/2};
 return !CONFIG.Canvas.polygonBackends.sight.testCollision(from,point,{type:'sight',mode:'any'});
}
export function validateHunterTargets(a,targets,weapon,position){
 const kind=hunterRule(a.item)?.key,source=token(a.actor);if(!['volley','whirlwind-attack'].includes(kind))return;
 if(!source||!targets.length||targets.some(t=>!creature(t)||t.actor.uuid===a.actor.uuid))throw Error('Выберите существа для атаки Охотника.');
 if(new Set(targets.map(t=>t.uuid)).size!==targets.length)throw Error('Охотник атакует каждую выбранную цель только один раз.');
 if(!weapon||weapon.actor.uuid!==a.actor.uuid||!hunterWeapons(a.actor,kind).some(w=>w.uuid===weapon.uuid))throw Error('Нужно подходящее готовое оружие.');
 if(!ammunition(weapon,targets.length))throw Error('Недостаточно боеприпасов для всех выбранных целей.');
 validateRange(weapon,targets);
 if(kind==='whirlwind-attack'&&targets.some(t=>distanceAt(source,t)>convertRange(5)+.01))throw Error('Вихрь ударов: все цели должны быть в пределах 5 футов.');
 if(kind==='volley'){
  if(!position||![position.x,position.y,position.elevation].every(Number.isFinite))throw Error('Сначала выберите центр залпа.');
  const point={...position,width:0,height:0,depth:0};
  if(!volleyPointVisible(source,point))throw Error('Центр залпа должен быть видимым.');
  if(distanceAt(source,point)>(rangeDistance(weapon,true)??rangeDistance(weapon)??0)+.01)throw Error('Центр залпа вне дальности оружия.');
  if(targets.some(t=>distanceAt(t,point)>convertRange(10)+.01))throw Error('Все цели залпа должны быть в пределах 10 футов от выбранной точки.');
 }
}
export async function prepareHunterMulti(tx,a,targets,{choose}){
 const kind=hunterRule(a.item)?.key;if(!['volley','whirlwind-attack'].includes(kind))return;
 const weapons=hunterWeapons(a.actor,kind),id=weapons.length===1?weapons[0].uuid:await choice(tx,'hunter:weapon',a.actor,'Оружие Охотника',weapons.map(w=>({id:w.uuid,name:w.item.name,img:w.item.img})),choose),weapon=weapons.find(w=>w.uuid===id);
 if(!weapon)throw Error('Выбор оружия отменён. Действие не потрачено.');
 validateHunterTargets(a,targets,weapon,tx.position);tx.hunterWeapon=weapon.uuid;
}
export async function resolveHunterMulti(tx,a,targets,{consume,stage}){
 if(!['volley','whirlwind-attack'].includes(hunterRule(a.item)?.key))return false;
 const kind=hunterRule(a.item).key;let weapon=hunterWeapons(a.actor,kind).find(w=>w.uuid===tx.hunterWeapon);validateHunterTargets(a,targets,weapon,tx.position);
 for(let n=0;n<targets.length;n++){
  weapon=hunterWeapons(a.actor,kind).find(w=>w.uuid===tx.hunterWeapon);if(incapacitated(a.actor))break;if(!weapon)throw Error('Выбранное оружие больше недоступно.');
  const used=await consume(hunterWeaponForShot(weapon),{consume:{action:false,spellSlot:false}});await stage(tx,used.activity,[targets[n]],'hunter:multi:'+n);
 }
 return true;
}
export async function hunterAfterAttack(tx,key,a,target,{choose,invoke,consume,stage,onceKey,attack}){
 if(attack?.options.attackMode?.startsWith('thrown'))a=hunterRanged(a)??a;
 const feature=hunterFeature(a.actor,'horde-breaker'),self=token(a.actor);
 if(!feature||!self||!onTurn(a.actor)||incapacitated(a.actor)||!mechanicConditions({weapon:true},a)||a.actor.getFlag(ID,'once')?.['horde-breaker']===onceKey(tx)||!ammunition(a))return;
 const targets=canvas.scene.tokens.filter(t=>creature(t)&&t.uuid!==target.uuid&&t.actor.uuid!==a.actor.uuid&&tx.scope.includes(t.actor.uuid)&&distanceAt(t,target)<=convertRange(5)+.01&&distanceAt(self,t)<=(rangeDistance(a,true)??rangeDistance(a)??convertRange(5))+.01);
 if(!targets.length)return;
 const selected=await choice(tx,`hunter:horde:${key}`,a.actor,feature.name,targets.map(t=>({id:t.uuid,name:t.name,img:t.texture.src,detail:'Дополнительная атака тем же оружием'})),choose),next=targets.find(t=>t.uuid===selected);if(!next)return;
 const used=await invoke(tx,feature,`hunter:horde:${key}`,'afterAttack');if(!used)return;
 const original=fromUuidSync(a.uuid,{strict:false}),weapon=original&&(a.flags?.[ID]?.attackMode?.startsWith('thrown')?hunterRanged(original):original);if(!weapon||!ammunition(weapon))throw Error('Оружие или боеприпас больше недоступны.');
 const payment=await consume(hunterWeaponForShot(weapon),{consume:{action:false,spellSlot:false}});await stage(tx,adaptActivity(payment.activity),[next],key+':horde');
}
