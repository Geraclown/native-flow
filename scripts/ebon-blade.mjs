import {ID} from './rules.mjs';
import {recipes,applyEffects} from './effects.mjs';
import {convertRange} from './opportunity.mjs';
import {canSpend,spend,combatFor} from './state.mjs';

export const ebon=item=>item?.flags?.[ID]?.ebon;
const feature=(actor,key)=>actor?.items.find(i=>ebon(i)===key);
const level=actor=>actor.classes?.paladin?.system.levels??0;
const cha=actor=>actor.system.abilities.cha.mod;
const icon=key=>'modules/native-flow/icons/ebon/'+key+'.png';
const labels={blood:'Кровь',frost:'Лёд',unholy:'Нечестивость'};
const isRider=actor=>recipes(actor).some(r=>r.ebonRider);
const rune=actor=>actor.getFlag(ID,'ebonRune');
const equipped=actor=>{const r=rune(actor);return r&&actor.items.get(r.weapon)?.system.equipped&&feature(actor,'forge')?r.kind:null};
const knows=(actor,kind)=>isRider(actor)||rune(actor)?.kind===kind;
const basic=['phbsplSummonUnde','phbsplFreedomofM','phbsplCircleofPo'];
const schools={
 blood:['vampire','phbsplSpiritualW','leech','phbsplEvardsBlac','bone'],
 frost:['chains','scythe','winter','phbsplIceStorm00','phbsplConeofCold'],
 unholy:['scourge','phbsplRayofEnfee','phbsplBestowCurs','phbsplBlight0000','phbsplContagion0']
};
// Only the ten Death Knight spells extend the class list. A rune can also
// grant spells from other classes; it does not make those freely selectable.
const knightRanks={strike:1,grip:1,vampire:1,chains:1,scourge:1,decay:2,scythe:2,leech:3,winter:3,bone:5};
const isKnight=actor=>ebon(actor?.classes?.paladin)==='knight';
const bookKey=i=>i.flags?.[ID]?.ebonBook;
const grantKey=i=>i.flags?.[ID]?.ebonGrant;
const ownsEntry=i=>bookKey(i)||grantKey(i);
const keyFor=s=>s.startsWith('phbspl')?s:'nfEB'+s.padEnd(12,'0');
async function spellSource(key){
 if(key==='phbsplSummonUnde'||key==='phbsplCircleofPo')key=key==='phbsplSummonUnde'?'summon':'circle';
 const list=key.startsWith('phbspl')?['fifthpendium.spells','dnd5e.spells24']:['native-flow.ebon-blade'];
 for(const name of list){
  const pack=game.packs.get(name);
  if(!pack)continue;
  const doc=await pack.getDocument(keyFor(key));
  if(doc?.type==='spell')return doc;
 }
}
const missingNames={phbsplSummonUnde:'Вызов нежити',phbsplCircleofPo:'Круг силы'};
// Reconcile each actor serially. Overlapping grants and level changes must
// observe the previous write before deciding whether to create another spell.
const bookJobs=new WeakMap();
async function syncBook(actor){
 const previous=bookJobs.get(actor)??Promise.resolve();
 const job=previous.catch(()=>{}).then(()=>reconcileBook(actor));
 bookJobs.set(actor,job);
 try{return await job}finally{if(bookJobs.get(actor)===job)bookJobs.delete(actor)}
}
async function reconcileBook(actor){
 const n=isKnight(actor)?level(actor):0,r=rune(actor);
 const rank=n>0?Math.min(5,Math.ceil(n/4)):0;
 const ordinary=new Set(Object.keys(knightRanks).filter(k=>knightRanks[k]<=rank));
 const always=new Set();
 if(n>=3&&feature(actor,'forge')){
  basic.forEach((k,i)=>{if(n>=9+4*i)always.add(k)});
  if(Object.hasOwn(schools,r?.kind))schools[r.kind].forEach((k,i)=>{if(n>=[3,5,9,13,17][i])always.add(k)});
 }
 const spells=actor.itemTypes.spell,add=[],update=[],remove=new Set(),missing=[],restore=[];
 const prep=actor.classes?.paladin?.system.spellcasting?.preparation;
 let space=(prep?.max??0)-(prep?.value??0);
 // Only ever remove entries created by this synchronizer. Native advancement
 // owns Rune Strike (including its free use), Death Grip and Death and Decay.
 for(const i of spells){
  const key=ownsEntry(i);
  if(key&&!ordinary.has(key)&&!always.has(key))remove.add(i.id);
  if(i.flags[ID]?.ebonBorrowed&&!always.has(i.flags[ID].ebonBorrowed))restore.push(i);
 }
 for(const k of new Set([...ordinary,...always])){
  const managed=spells.filter(i=>ownsEntry(i)===k);
  const auto=always.has(k);
  const doc=managed[0]??await spellSource(k);
  if(!doc){missing.push(missingNames[k]??k);continue}
  const existing=spells.find(i=>!ownsEntry(i)&&i.system.method==='spell'&&
   (!i.system.sourceItem||i.system.sourceItem==='class:paladin')&&
   (i.system.identifier===doc.system.identifier||(ordinary.has(k)&&ebon(i)===k)));
  const current=existing??managed[0];
  for(const i of managed)if(i!==current)remove.add(i.id);
  if(!current){
   const d=game.items.fromCompendium(doc);
   delete d._id;
   Object.assign(d.system,{prepared:auto?2:0,method:'spell',ability:'cha',sourceItem:'class:paladin'});
   d.flags??={};d.flags[ID]={...d.flags[ID],ebonBook:k,...(auto?{ebonGrant:k}:{})};
   add.push(d);continue;
  }
  if(!auto){
   if(grantKey(current))restore.push(current);
   continue;
  }
  // Borrow an existing prepared spell in place. Its item ID, hotkeys,
  // customizations and previous preparation survive switching runes.
  if(current.system.prepared===2)continue;
  const patch={_id:current.id,'system.prepared':2};
  patch['flags.'+ID+(existing?'.ebonBorrowed':'.ebonGrant')]=k;
  patch['flags.'+ID+'.ebonBefore']=current.system.prepared;
  if(current.system.countsPrepared&&current.system.classIdentifier==='paladin')space++;
  update.push(patch);
 }
 for(const i of restore){
  const patch={_id:i.id,'system.prepared':0};
  if(i.flags[ID].ebonBefore===1&&space>0){patch['system.prepared']=1;space--}
  if(grantKey(i))patch['flags.'+ID+'.ebonBook']=grantKey(i);
  for(const key of ['ebonGrant','ebonBefore','ebonBorrowed'])if(key in i.flags[ID])patch['flags.'+ID+'.'+key]=new foundry.data.operators.ForcedDeletion();
  update.push(patch);
 }
 if(add.length)await actor.createEmbeddedDocuments('Item',add,{render:false});
 if(update.length)await actor.updateEmbeddedDocuments('Item',update,{render:false});
 if(remove.size)await actor.deleteEmbeddedDocuments('Item',Array.from(remove),{render:false});
 if(add.length||update.length||remove.size)actor.render(false);
 return missing;
}
const temp=actor=>Math.max(0,level(actor)+cha(actor));
async function addTemp(actor,n){if(n>(actor.system.attributes.hp.temp??0))await actor.update({'system.attributes.hp.temp':n})}
export async function ebonRest(actor,result){
 if(!result.longRest||!feature(actor,'forge')||!rune(actor))return;
 const r=rune(actor);
 await actor.setFlag(ID,'ebonRune',{...r,transfer:true});
 if(r.kind==='blood'&&actor.items.has(r.weapon))await addTemp(actor,temp(actor));
}
export async function ebonProgress(actor){
 if(!actor?.isOwner||!actor.items||actor.pack||(!isKnight(actor)&&!rune(actor)&&!actor.items.some(i=>ownsEntry(i)||i.flags[ID]?.ebonBorrowed)))return;
 if((!isKnight(actor)||!feature(actor,'forge'))&&rune(actor))await actor.unsetFlag(ID,'ebonRune');
 const missing=await syncBook(actor);
 if(missing.length)ui.notifications.warn('В доступных сборниках отсутствуют заклинания · '+missing.join(', '));
}
export function ebonHooks(){
 const sync=a=>ebonProgress(a).catch(e=>console.error('Native Flow | Книга рыцаря смерти',e));
 Hooks.on('dnd5e.advancementManagerComplete',m=>sync(m.actor));
 Hooks.once('ready',async()=>{
  if(game.user.id!==game.users.activeGM?.id)return;
  for(const a of game.actors)if(isKnight(a))await sync(a);
 });
 Hooks.on('createActor',(a,options,userId)=>{if(userId===game.user.id&&isKnight(a))sync(a)});
 Hooks.on('updateItem',(i,changes,options,userId)=>{
  if(userId===game.user.id&&!options.isAdvancement&&ebon(i)==='knight'&&changes.system?.levels!==undefined)sync(i.actor);
 });
}
async function forge(tx,a,choose){
 const actor=a.actor,r=rune(actor),n=actor.system.details.level;
 const choices=actor.itemTypes.weapon.filter(i=>['simpleM','martialM'].includes(i.system.type.value)&&i.system.quantity>0);
 if(!choices.length)throw Error('Для гравирования нужно простое или воинское рукопашное оружие.');
 const canChange=!r||n>r.level;
 const kind=canChange?await choose(tx,'ebon:rune',actor,'Гравирование · выберите руну',Object.keys(labels).map((id,i)=>({id,name:labels[id],img:icon(id),detail:['Временные хиты при победе · лечение','Пробивает сопротивление холоду · осколки','Пробивает сопротивление некротическому урону · проклятие'][i]}))):r.kind;
 if(!Object.hasOwn(labels,kind))throw Error('Руна не выбрана.');
 const list=r&&!r.transfer?choices.filter(i=>i.id===r.weapon):choices;
 if(!list.length)throw Error('Перенести руну на другое оружие можно после долгого отдыха.');
 const weapon=list.length===1?list[0].id:await choose(tx,'ebon:weapon',actor,labels[kind]+' · оружие',list.map(i=>({id:i.id,name:i.name,img:i.img,detail:i.system.equipped?'В руках':'Нужно экипировать'})));
 if(!list.some(i=>i.id===weapon))throw Error('Оружие не выбрано.');
 const changed=kind!==r?.kind||weapon!==r?.weapon;
 if(changed)await actor.setFlag(ID,'ebonRune',{kind,weapon,level:kind===r?.kind?r.level:n,transfer:false});
 const missing=await syncBook(actor);
 if(kind==='blood'&&changed)await addTemp(actor,temp(actor));
 tx.results.push({name:actor.items.get(weapon).name,outcome:'Руна · '+labels[kind]+(missing.length?' · Не найдены '+missing.join(', '):'')});
}
function use(i){
 if(!(i?.system.uses.value>0))throw Error('Нет доступных применений.');
 return i.update({'system.uses.spent':i.system.uses.spent+1});
}
const damage=(value,type)=>({value,type,properties:new Set(['mgc'])});
async function dice(tx,key,actor,label,formula,roll,critical=false,type){
 const rows=await roll(tx,key,{actor:actor.uuid,kind:'formula',formula,critical,type,label,rollData:actor.getRollData()});
 return rows.reduce((n,r)=>n+r.total,0);
}
async function heal(tx,key,a,who,value,api){
 const before=who.actor.system.attributes.hp.value;
 await api.applyDamage(tx,key,a,who,[damage(value,'healing')]);
 tx.results.push({name:who.name,token:who.uuid,outcome:'Лечение',applied:before-who.actor.system.attributes.hp.value});
}
async function coil(tx,a,t,api){
 const actor=a.actor,m=Math.max(1,cha(actor)),max=Math.min(m,a.item.system.uses.value),greater=!!feature(actor,'greater');
 if(!max)throw Error('Кости Лика смерти закончились.');
 if(!t?.actor)throw Error('Выберите цель Лика смерти.');
 const undead=t.actor.system.details.type?.value==='undead'||feature(t.actor,'coil'),opts=[];
 for(let j=1;j<=max;j++){
  opts.push({id:'hit'+j,name:j+'к8 · некротический урон',img:icon('coil'),detail:'Спасбросок Телосложения'});
  if(undead)opts.push({id:'heal'+j,name:j+'к8 · лечение нежити',img:icon('blood')});
 }
 const selected=await api.choose(tx,'ebon:coil',actor,'Лик смерти · '+t.name,opts);
 if(!opts.some(o=>o.id===selected))throw Error('Лик смерти отменён.');
 const count=Number(selected.match(/\d+/)[0]),healing=selected.startsWith('heal');
 await a.item.update({'system.uses.spent':a.item.system.uses.spent+count});
 const value=await dice(tx,'ebon:coil-dice',actor,a.item.name,count+'d8',api.roll);
 if(healing)return heal(tx,'ebon:coil-heal',a,t,value+(greater?level(actor):0),api);
 const dc=8+actor.system.attributes.prof+cha(actor);
 const [check]=await api.roll(tx,'save:ebon:coil',{actor:t.actor.uuid,kind:'save',config:{ability:'con',target:dc,rolls:[{options:api.saveOptions(a,t,'con')}]},label:'Телосложение · '+t.name});
 const result=await api.optionalBonus(tx,'ebon:coil',t.actor,check,'save'),saved=result.total>=dc;
 const applied=await api.applyDamage(tx,'ebon:coil',a,t,[damage((saved?Math.floor(value/2):value)+(greater?m:0),'necrotic')]);
 tx.results.push({name:t.name,token:t.uuid,outcome:saved?'save':'fail',save:result.total,...applied});
}
export function ebonVisible(a){
 return ebon(a.item)!=='mastery'||knows(a.actor,'frost');
}
export function validateEbon(a){
 const key=ebon(a.item);
 if(key==='mastery'&&!knows(a.actor,'frost'))throw Error('Морозное дыхание требует руны Льда. Кровь срабатывает при атаке, Нечестивость — при Вызове нежити.');
 if(key==='forge'&&combatFor(a.actor)?.started)throw Error('Гравирование доступно вне боя.');
 if(key==='rider'&&a.activation.type==='bonus'&&isRider(a.actor))throw Error('Всадник уже действует.');
}
async function rider(tx,a,api){
 const actor=a.actor,mastery=feature(actor,'mastery'),active=recipes(actor).find(r=>r.ebonRider);
 if(a.activation.type==='bonus'){
  await applyEffects(a,tx,[actor],{extra:{ebonRider:true,seconds:600,replaceNative:true}});
  tx.results.push({name:actor.name,outcome:'Все варианты силы и власти рун · 10 минут'});return;
 }
 const opts=[];
 if(active)opts.push({id:'end',name:'Завершить досрочно'});
 for(const [f,n] of [[a.item,5],[mastery,4]])if((n===5||active)&&f?.system.uses.spent&&actor.system.spells['spell'+n]?.value)opts.push({id:String(n),name:'Восстановить · '+f.name,detail:'Ячейка '+n+' уровня',img:f.img});
 if(!opts.length)throw Error('Нет доступных вариантов восстановления.');
 const pick=await api.choose(tx,'ebon:restore',actor,'Всадник Апокалипсиса',opts);
 if(!opts.some(o=>o.id===pick))throw Error('Действие отменено.');
 if(pick==='end')await active.effect.delete();
 else{
  const slot='spell'+pick,f=pick==='5'?a.item:mastery;
  await actor.update({['system.spells.'+slot+'.value']:actor.system.spells[slot].value-1});
  await f.update({'system.uses.spent':0});
 }
 tx.results.push({name:actor.name,outcome:opts.find(o=>o.id===pick).name});
}
export async function ebonAction(tx,a,targets,concentration,api){
 const actor=a.actor;
 switch(ebon(a.item)){
  case 'forge':await forge(tx,a,api.choose);return true;
  case 'coil':await coil(tx,a,targets[0],api);return true;
  case 'rider':await rider(tx,a,api);return true;
  case 'vampire':
   await applyEffects(a,tx,[actor],{concentration,extra:{ebonVampire:1+Number(a.item.getFlag('dnd5e','scaling')??0),seconds:600,replaceNative:true}});
   tx.results.push({name:actor.name,outcome:'Максимум хитов +10 · усиленное лечение'});return true;
  case 'bone':await heal(tx,'ebon:bone',a,api.tokenOf(actor),await dice(tx,'ebon:bone-heal',actor,'Буря костей · лечение','4d6',api.roll),api);break;
 }
 return false;
}
export async function ebonAfterSave(tx,key,a,target,outcome,api){
 if(ebon(a.item)==='grip'&&outcome.outcome==='fail'){
  const from=api.tokenOf(a.actor),d=api.distanceAt(from,target);
  if(d>convertRange(5))outcome.pulled=await api.pullToward(from,target,30,{move:dest=>api.walk(tx,target,api.vacant(target,dest),key+':grip','displace')});
 }
 if(['ghost','rot'].includes(ebon(a.item))&&outcome.outcome==='hit'&&(ebon(a.item)==='ghost'||target.actor.statuses.has('poisoned'))){
  await applyEffects(a,tx,[target.actor],{extra:{replaceNative:true,status:ebon(a.item)==='ghost'?'frightened':'paralyzed',expiry:'targetNextEnd',seconds:12}});
 }
 if(ebon(a.item)==='winter'&&['save','fail'].includes(outcome.outcome))await applyEffects(a,tx,[target.actor],{extra:{replaceNative:true,ebonWinter:true,expiry:'targetNextEnd',seconds:12}});
}
export function ebonIgnore(a,ignore){
 const kind=equipped(a.actor),type=kind==='frost'?'cold':kind==='unholy'?'necrotic':null;
 if(!type||ignore===true||ignore?.resistance===true)return ignore;
 if(a.item.type!=='weapon'&&!ebon(a.item)&&!a.item.flags[ID]?.ebonGrant){
  const source=a.item.system.sourceClass??a.item.system.classIdentifier;
  if(source&&source!=='paladin'||!source&&Object.keys(a.actor.classes).length>1&&a.item.system.ability!=='cha')return ignore;
 }
 return {...ignore,resistance:new Set([...(ignore?.resistance??[]),type])};
}
export async function ebonKill(a,before,after){
 if(before>0&&after<=0&&equipped(a.actor)==='blood')await addTemp(a.actor,temp(a.actor));
}
export async function ebonHit(tx,key,a,target,attack,api){
 const actor=a.actor,r=rune(actor),kind=equipped(actor),extras=[],first=api.onceKey(tx);
 async function once(label,value){
  const old=actor.getFlag(ID,'once')??{};
  if(old[label]===first)return;
  await actor.setFlag(ID,'once',{...old,[label]:first});extras.push(damage(value,'necrotic'));
 }
 if(kind==='unholy'&&a.item.id===r.weapon&&a.item.system.properties.has('hvy')&&(!combatFor(actor)?.started||combatFor(actor).combatant?.actor?.uuid===actor.uuid))await once('ebonHeavy',Math.max(1,cha(actor)));
 if(kind==='frost'&&a.item.system.properties?.has('lgt')&&(tx.cost==='bonus'||/offhand/i.test(attack.options?.attackMode??tx.usage?.attackMode??''))){
  extras.push(damage(await dice(tx,'ebon:frost:'+key,actor,'Лёд','1d4',api.roll,attack.critical,'cold'),'cold'));
 }
 if(actor.getFlag(ID,'ebonSpirit'))await once('ebonSpirit',actor.getFlag(ID,'ebonSpirit'));
 if(recipes(target.actor).some(r=>r.ebonDecay&&r.effect.getFlag(ID,'sourceActor')===actor.uuid))extras.push(damage(await dice(tx,'ebon:decay:'+key,actor,'Смерть и разложение','1d6',api.roll,attack.critical,'necrotic'),'necrotic'));
 return extras;
}
export async function ebonStrike(tx,key,a,target,attack,parts,api){
 if(ebon(a.item)!=='strike')return;
 if(target.actor.system.details.type?.value==='celestial')parts.push(damage(await dice(tx,key+':celestial',a.actor,'Рунический удар · небожитель','1d8',api.roll,attack.critical,'necrotic'),'necrotic'));
 const channel=a.actor.items.find(i=>i.system.identifier==='channel-divinity-paladin'),r=rune(a.actor);
 if(!r||!feature(a.actor,'power')||!(channel?.system.uses.value>0))return;
 const opts=Object.keys(labels).filter(k=>knows(a.actor,k)).map(k=>({id:k,img:icon(k),name:labels[k],detail:'Проведение божественности · '+channel.system.uses.value+' осталось'}));
 const pick=await api.choose(tx,key+':power',a.actor,'Сила рун',opts);
 if(!pick||!opts.some(o=>o.id===pick))return;
 await use(channel);
 const raw=parts.reduce((n,p)=>n+p.value,0);
 return {kind:pick,raw};
}
export async function ebonRiderEffect(tx,key,a,t,power,api){
 const actor=a.actor;
 if(ebon(a.item)==='leech'){
  const n=3+Number(a.item.getFlag('dnd5e','scaling')??0);
  await heal(tx,key+':leech',a,api.tokenOf(actor),await dice(tx,key+':leech-heal',actor,a.item.name,n+'d4',api.roll),api);
 }
 if(!power)return;
 if(power.kind==='blood'){
  const value=Math.min(power.limit??Infinity,Math.max(0,t.actor.calculateDamage([damage(power.raw,'necrotic')],{ignore:ebonIgnore(a),nativeFlowSource:a.uuid}).amount));
  if(value)await heal(tx,key+':blood',a,api.tokenOf(actor),value,api);
 }else if(power.kind==='frost'){
  const amount=await dice(tx,key+':ice',actor,'Сила рун · Лёд','2d6',api.roll),from=api.tokenOf(actor);
  for(const other of canvas.scene.tokens){
   if(!other.actor||other.uuid!==t.uuid&&(!from||other.disposition*from.disposition>=0||api.distanceAt(t,other)>convertRange(10)))continue;
   const result=await api.applyDamage(tx,key+':ice:'+other.id,a,other,[damage(amount,'cold')]);
   tx.results.push({name:other.name,token:other.uuid,outcome:'Сила рун · Лёд',...result});
  }
 }else await applyEffects(a,tx,[t.actor],{extra:{replaceNative:true,ebonCurse:true,expiry:'sourceNextEnd',seconds:12}});
}
export async function ebonSave(tx,key,actor,kind,result,roll){
 if(!['save','concentration'].includes(kind)||!actor)return;
 const curse=recipes(actor).find(r=>r.ebonCurse);
 if(!curse)return;
 const n=await dice(tx,'ebon:curse:'+key,actor,'Нечестивость · штраф','1d6',roll);
 result.total-=n;result.formula+=' − '+n;
 await curse.effect.delete();
}
export async function bloodGuard(tx,key,a,target,api){
 for(const t of canvas.scene.tokens){
  const actor=t.actor,mastery=actor&&feature(actor,'mastery');
  if(!mastery?.system.uses.value||actor.uuid===target.actor.uuid||!knows(actor,'blood')||!canSpend(actor,'reaction')||api.actionSpent(tx,actor,'reaction')||api.distanceAt(t,target)>convertRange(10)||!api.visible(t,target)||t.disposition*target.disposition<0)continue;
  const n=level(actor),selected=await api.choose(tx,'ebon:guard:'+key+':'+t.id,actor,'Власть над рунами · '+target.name,[{id:'guard',name:'Кровь · снизить урон на '+n,img:icon('guard'),detail:'Реакция · потерять '+n+' хитов'}]);
  if(selected!=='guard')continue;
  await use(mastery);await spend(actor,'reaction');api.recordAction(tx,actor,'reaction');
  await actor.update({'system.attributes.hp.value':Math.max(0,actor.system.attributes.hp.value-n)});
  tx.results.push({name:t.name,outcome:'Кровь · защита союзника',applied:n});return n;
 }
 return 0;
}
export async function ebonSummon(tx,a,usage,choose){
 if(a.item.system.identifier!=='summon-undead'||a.type!=='summon'||!knows(a.actor,'unholy'))return;
 const mastery=feature(a.actor,'mastery');
 if(!mastery?.system.uses.value)return;
 const selected=await choose(tx,'ebon:spirit',a.actor,'Власть над рунами',[{id:'spirit',name:'Нечестивость',img:icon('spirit'),detail:'Без концентрации · 1 минута · усиленный дух'}]);
 if(selected!=='spirit')return;
 await use(mastery);tx.ebonSpirit=true;
 const copy=a.item.clone({'system.properties':Array.from(a.item.system.properties).filter(k=>k!=='concentration'),'system.duration.value':'1','system.duration.units':'minute'},{keepId:true});
 return {activity:copy.system.activities.get(a.id),usage:{...usage,concentration:false}};
}
export async function initSpirit(a,token,enhanced){
 if(ebon(a.item)==='summon'){
  const slot=a.item.system.level+Number(a.item.getFlag('dnd5e','scaling')??0);
  await token.actor.setFlag(ID,'attacksPerAction',Math.max(1,Math.floor(slot/2)));
  await token.actor.setFlag(ID,'ebonCaster',a.actor.uuid);
 }
 if(!enhanced)return;
 const actor=a.actor;
 await token.actor.setFlag(ID,'ebonSpirit',Math.ceil(level(actor)/2));
 await addTemp(token.actor,temp(actor));
}
