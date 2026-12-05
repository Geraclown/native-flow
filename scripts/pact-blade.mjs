import {ID} from './rules.mjs';
import {mechanicIdentifier} from './compatibility.mjs';
import {actors,combatFor,isRestoring} from './state.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {isGM} from './transport.mjs';

const sourceId='9dSSa68mIPoX2ezA',profileId='WerMYWZfaTpDJWNf';
const levels={'pact-of-the-blade':3,'improved-pact-weapon':3,'thirsting-blade':5,'eldritch-smite':5,lifedrinker:12};
const mundaneMelee=new Set(['0E565kQUBmndJ1a2','10ZP2Bu3vnCuYMIB','1Lxk6kmoRhG8qQ0u','2YdfjN1PIIrSHZii','Ajyq6nGwF7FtLhDQ','DMejWAc8r8YvDPP1','DWLMnODrnHn8IbAG','DizirD7eqjh8n95A','F0Df164Xv1gWcYt0','F65ANO66ckP8FDMa','I0WocDSuNpGJayPb','OG4nBBydvmfWYXIk','QKTyxoO0YDnAsbYe','QRCsxkCwWNwswL9o','RnuxdHUAIgxccVwj','Tobce1hexTnDk4sV','UrH3sMdnUDckIHJ6','XVK6TOL4sGItssAE','dX8AxCh9o0A9CkT3','eO7Fbv5WBk5zvGOc','fbC0Mg1a73wdFbqO','g2dWN7PQiMRYWzyk','i4NeNZ30ycwPDHMx','nfIRTECQIG81CvM4','osLzOwQdPtrK3rQH','rOG1OM2ihgPjOvFW','tC0kcqZT9HHAO0PD','xMkP8BmFzElcsMaR']);
const improvedRanged=new Set(['GJv6WkD7D2J6rP6M','3cymOVja8jXbzrdT','ddWvQRLmnnIS0eLF','RmP0mYRn2J7K26rX']);
// Exact authored sentient weapons in the audited Laaru inventory. Native dnd5e
// has no sentience field; retain the explicit flag for homebrew weapons too.
const sentientSources=new Set(['1IdOm18ttpkiqvMu','4OjYSuUHljLpLEdq','5nB3QGyLvsIeDuYE','6gIUe2J42TFkYAji','DSz5Qzrx948aYBzx','HOGKIBmb22h2kc2t','IrUNqrQUljHpEVfr','K6wrU4UUoab19gxN','MtoZnBWTbIKLSN8s','PJKucQcKZ5BgmOYj','Tve7BMHH9WcywtIh','X60pOJSStLv3B6ky','bNXJ4kGkiQDSSITd','gKfBoW32mwyr8o5H','iKS5GgCTyFtXt2rC','ruQP0s8hqAfWYUU8','zX84pbGKsN18Nacz']);
const clone=x=>foundry.utils.deepClone(x);
export const pactFeature=(actor,id)=>Number(actor?.classes?.warlock?.system.levels??0)>=(levels[id]??3)&&actor.items.find(i=>!i.getFlag(ID,'formStored')&&i.system.source.rules==='2014'&&mechanicIdentifier(i)===id)&&(id==='pact-of-the-blade'||pactFeature(actor,'pact-of-the-blade'));
export const pactRecord=item=>item?.getFlag(ID,'pactWeapon');
export const isPactWeapon=(item,actor=item?.actor)=>!!item&&item.type==='weapon'&&pactRecord(item)?.owner===actor?.uuid&&!pactRecord(item)?.pocket&&!item.getFlag(ID,'dropped')&&!!pactFeature(actor,'pact-of-the-blade');
export const pactCommand=a=>a?.flags?.[ID]?.pactCommand;
const allActors=()=>[...new Map([...actors(),...game.scenes.contents.flatMap(s=>s.tokens.filter(t=>!t.actorLink).map(t=>t.actor))].filter(Boolean).map(a=>[a.uuid,a])).values()];
const allWeapons=()=>allActors().flatMap(a=>a.items.filter(i=>pactRecord(i)));
const tokensOf=actor=>game.scenes.contents.flatMap(s=>s.tokens.filter(t=>t.actor?.uuid===actor.uuid));
export const pactWeapons=actor=>allWeapons().filter(i=>pactRecord(i).owner===actor.uuid);
export const pactScope=a=>[...new Set(pactWeapons(a.actor).map(i=>i.actor.uuid))];
export function pactAttackLimit(actor,weapon,budget){return isPactWeapon(weapon,actor)&&pactFeature(actor,'thirsting-blade')&&Number(budget.pactAttacks??0)===Number(budget.attacks??0)?2:1;}
const utility=(id,name,command,cost)=>({_id:id,name,type:'utility',activation:{type:cost,value:1},consumption:{targets:[],spellSlot:false},target:{affects:{type:'self'},template:{}},range:{units:'self'},duration:{units:'inst'},effects:[],flags:{[ID]:{pactCommand:command}}});
export function adaptPactBlade(source,identity){
 const s=source.system;if(identity?.id===sourceId){
  source.flags??={};source.flags[ID]??={};if(source.flags[ID].pactAdapter)return;
  s.activities??={};const bind=s.activities.dnd5eactivity000;
  if(bind?.type==='enchant'){bind.name='Связать магическое оружие · ритуал 1 час';bind.activation={...bind.activation,type:'hour',value:1};bind.consumption={...bind.consumption,spellSlot:false};bind.restrictions={...bind.restrictions,allowMagical:true};bind.flags??={};bind.flags[ID]={...bind.flags[ID],pactCommand:'bind'};}
  for(const a of [utility('nfPactCreate0014','Создать / призвать оружие договора','create','action'),utility('nfPactDismiss014','Убрать оружие договора','dismiss','special'),utility('nfPactUnbind0014','Разорвать связь · ритуал 1 час','unbind','hour')])s.activities[a._id]??=a;
  source.flags[ID].pactAdapter=1;
 }
 if(identity?.id==='05ESzQbiCwZdDofy'){
  s.activities??={};const id='nfPactSmite00014';s.activities[id]??={_id:id,name:source.name,type:'damage',activation:{type:'special'},consumption:{spellSlot:false,targets:[{type:'attribute',target:'spells.pact.value',value:'1',scaling:{}}]},range:{units:'any'},target:{affects:{type:'creature',count:'1'},template:{}},duration:{units:'inst'},damage:{critical:{allow:true},parts:[{custom:{enabled:true,formula:'(1 + @spells.pact.level)d8'},types:['force'],scaling:{mode:''}}]},effects:[]};
 }
 // Only these authored placeholders are superseded by automatic weapon riders.
 if(identity?.id==='pJADgAxxefgcATWr')delete s.activities?.dnd5eactivity000;
 if(identity?.id==='zUIAzBnyt0NDvVXb')delete s.activities?.mYDU3ayFc0Jp3H0J;
}
export function validatePactUse(a,usage={}){
 const command=pactCommand(a);
 if(command&&!pactFeature(a.actor,'pact-of-the-blade'))throw Error('Для Договора клинка нужен 3-й уровень колдуна и эта особенность.');
 if(['bind','unbind'].includes(command)&&combatFor(a.actor))throw Error('Ритуал Договора клинка требует часа работы вне боя.');
 if(a.item.getFlag(ID,'pactWeapon')?.pocket)throw Error('Сначала призовите оружие договора из межпространственного кармана.');
 if(mechanicIdentifier(a.item)==='eldritch-smite'&&a.item.system.source.rules==='2014'){
  if(!pactFeature(a.actor,'eldritch-smite')||!(a.actor.system.spells.pact.value>0))throw Error('Для Мистической кары нужна доступная ячейка магии договора и 5-й уровень колдуна.');
  if(usage.consume===false||usage.consume?.resources===false||Number(usage.scaling??0)!==0)throw Error('Мистическая кара расходует одну ячейку магии договора её текущего уровня.');
 }
}
export function pactEnchantError(a,item){
 if(pactCommand(a)!=='bind')return null;
 if(item.actor?.uuid!==a.actor.uuid||item.type!=='weapon')return 'Для ритуала держите оружие в собственном инвентаре.';
 if(item.getFlag(ID,'dropped')||pactRecord(item)?.pocket)return 'Сначала поднимите или призовите оружие.';
 if(pactRecord(item)?.kind==='created')return 'Созданное оружие уже связано договором; ритуал связывает настоящее магическое оружие.';
 if(!item.system.properties.has('mgc'))return 'Ритуал связывает только магическое оружие.';
 if(item.system.rarities?.has('artifact')||item.system.rarity==='artifact')return 'Договор клинка не связывает артефакты.';
 const source=item._stats?.compendiumSource??item.getFlag('dnd5e','sourceId')??'';
 if(item.system.sentient||item.system.properties.has('sentient')||item.getFlag(ID,'sentient')||item.getFlag('dnd5e','sentient')||/^Compendium\.(laaru-dnd5-hw|dnd5e)\.items\./.test(source)&&sentientSources.has(source.split('.').at(-1)))return 'Договор клинка не связывает разумное оружие.';
 if(pactRecord(item)?.owner&&pactRecord(item).owner!==a.actor.uuid)return 'Оружие связано договором с другим колдуном.';
 return null;
}
function nativeChanges(item,owner,record){
 const others=item.toObject().effects.filter(e=>!e.flags?.[ID]?.pactEnchantment),plain=item.clone({effects:others},{keepId:true});
 const owned=owner?.uuid===item.actor.uuid,improved=owned&&pactFeature(owner,'improved-pact-weapon');
 const row=(id,key,value,type='add')=>({_id:id,key,value,type,phase:'initial',priority:20,conditions:'{}',replacement:''});
 return [row('nfPactName000001','name',record.pocket?' · в кармане':' · договор'),row('nfPactMagic00001','system.properties','mgc'),...(owned?[row('nfPactProf000001','system.proficient',1,'override')]:[]),...(improved?[row('nfPactFocus00001','system.properties','foc'),...(Number(plain.system.magicalBonus||0)===0?[row('nfPactBonus00001','system.magicalBonus','1','override')]:[])]:[]),...(record.pocket?[row('nfPactWeight0001','system.quantity',0,'override')]:[])];
}
async function updatePactEnchantment(item){
 const r=pactRecord(item),owner=r&&fromUuidSync(r.owner,{strict:false}),effect=item.effects.find(e=>e.getFlag(ID,'pactEnchantment'));
 if(!r||!effect)return;const changes=nativeChanges(item,owner,r);
 const same=effect.system.changes.length===changes.length&&changes.every((r,i)=>Object.entries(r).every(([key,value])=>String(effect.system.changes[i][key]??'')===String(value)));
 if(!same)await effect.update({'system.changes':changes});
}
async function transferBack(item,owner){
 if(item.actor.uuid===owner.uuid)return item;
 const data=item.toObject();await item.delete();const [moved]=await owner.createEmbeddedDocuments('Item',[data],{keepId:true});return moved;
}
async function atFeet(item,owner){
 item=await transferBack(item,owner);const token=tokensOf(owner).find(t=>t.parent.id===canvas.scene?.id)??tokensOf(owner)[0];
 await item.update({'system.equipped':false,[`flags.${ID}.dropped`]:token?{scene:token.parent.id,x:token.x,y:token.y,elevation:token.elevation}:null});return item;
}
async function endBond(item,{drop=false}={}){
 const record=pactRecord(item),owner=fromUuidSync(record.owner,{strict:false});
 if(record.kind==='created'){await item.delete();return;}
 if(drop&&owner)item=await atFeet(item,owner);
 const effects=item.effects.filter(e=>e.getFlag(ID,'pactEnchantment'));if(effects.length)await item.deleteEmbeddedDocuments('ActiveEffect',effects.map(e=>e.id));await item.unsetFlag(ID,'pactWeapon');
}
async function disappear(item){
 const r=pactRecord(item);if(r.kind==='created'){await item.delete();return;}
 const owner=fromUuidSync(r.owner,{strict:false});if(owner)item=await transferBack(item,owner);
 await item.update({'system.equipped':false,[`flags.${ID}.pactWeapon`]:{...r,pocket:true,awaySince:null},[`flags.${ID}.-=dropped`]:null});await updatePactEnchantment(item);
}
export async function finishPactEnchantment(a,effect,item,{kind='bound',source=null}={}){
 for(const other of pactWeapons(a.actor))if(other.uuid!==item.uuid)await endBond(other,{drop:pactRecord(other).pocket});
 await item.setFlag(ID,'pactWeapon',{owner:a.actor.uuid,feature:a.item.uuid,kind,source,pocket:false,awaySince:null});
 await effect.setFlag(ID,'pactEnchantment',{owner:a.actor.uuid});await updatePactEnchantment(item);
}
async function sourceChoices(actor){
 const pack=game.packs.get('laaru-dnd5-hw.items')??game.packs.get('dnd5e.items');if(!pack)throw Error('Не найден компендиум с обычным оружием.');
 const index=await pack.getIndex({fields:['system.properties']}),improved=pactFeature(actor,'improved-pact-weapon');
 // Laaru retains these native SRD item IDs. Book labels differ between its
 // translated PHB copies and the built-in SRD pack, so never gate on a label.
 return index.filter(i=>i.type==='weapon'&&(mundaneMelee.has(i._id)||improved&&improvedRanged.has(i._id))&&!i.system.properties?.some(p=>['mgc','ada','sil'].includes(p))).map(i=>({id:i.uuid??`Compendium.${pack.collection}.Item.${i._id}`,name:i.name,img:i.img}));
}
export async function preparePactCommand(tx,a,{choose}){
 validatePactUse(a);if(pactCommand(a)!=='create'||pactWeapons(a.actor).some(i=>pactRecord(i).kind==='bound'))return;
 const choices=await sourceChoices(a.actor);if(!choices.length)throw Error('Не найдено обычное оружие ближнего боя в компендиуме.');
 const selected=await choose(tx,'pact-form',a.actor,'Форма оружия · требуется свободная рука',choices);if(!choices.some(c=>c.id===selected))throw Error('Форма оружия не выбрана. Ресурсы не потрачены.');tx.pactForm=selected;
}
export async function resolvePactCommand(tx,a){
 const command=pactCommand(a);if(!command||command==='bind')return false;
 const current=pactWeapons(a.actor);
 if(command==='dismiss'){for(const item of current)await disappear(item);tx.results.push({name:a.item.name,outcome:'Оружие убрано'});return true;}
 if(command==='unbind'){for(const item of current)await endBond(item,{drop:pactRecord(item).pocket});tx.results.push({name:a.item.name,outcome:'Связь разорвана после ритуала 1 час'});return true;}
 const bound=current.find(i=>pactRecord(i).kind==='bound');
 if(bound){const item=await transferBack(bound,a.actor);await item.update({'system.equipped':true,[`flags.${ID}.pactWeapon.pocket`]:false,[`flags.${ID}.pactWeapon.awaySince`]:null,[`flags.${ID}.-=dropped`]:null});await updatePactEnchantment(item);tx.results.push({name:item.name,outcome:'Оружие призвано'});return true;}
 const source=await fromUuid(tx.pactForm);if(!source||source.type!=='weapon')throw Error('Источник оружия недоступен.');
 for(const item of current)await endBond(item);
 const data=game.items.fromCompendium(source);delete data._id;data.system.equipped=true;data.system.quantity=1;data.system.container=null;
 const [item]=await a.actor.createEmbeddedDocuments('Item',[data]);
 const enchant=a.item.system.activities.find(x=>x.type==='enchant'&&x.effects.some(p=>p._id===profileId));if(!enchant)throw Error('Не найдена нативная активность зачарования Договора клинка.');
 const effect=await enchant.applyEnchantment(profileId,item,{strict:true});if(!effect)throw Error('Не удалось зачаровать оружие договора.');await finishPactEnchantment(enchant,effect,item,{kind:'created',source:source.uuid});tx.results.push({name:item.name,outcome:'Оружие создано в свободной руке'});return true;
}
/** Existing world/actor/token reconciliation owns the lifecycle; no second timer. */
export async function reconcilePactWeapons(){
 if(!isGM()||isRestoring())return;
 for(const item of allWeapons()){
  const r=pactRecord(item),owner=fromUuidSync(r.owner,{strict:false});
  if(!owner||owner.statuses.has('dead')||!pactFeature(owner,'pact-of-the-blade')){await endBond(item,{drop:r.pocket});continue;}
  if(r.pocket){await updatePactEnchantment(item);continue;}
  const dropped=item.getFlag(ID,'dropped'),carrier=item.actor,ownerTokens=tokensOf(owner),carrierTokens=tokensOf(carrier);
  let near=!dropped&&carrier.uuid===owner.uuid;
  if(!near)for(const token of ownerTokens){if(dropped&&dropped.scene===token.parent.id){const point={...dropped,width:0,height:0,parent:token.parent};if(distanceAt(token,point,token.parent)<=convertRange(5,'ft',token.parent)+.05)near=true;}else if(!dropped&&carrierTokens.some(t=>t.parent.id===token.parent.id&&distanceAt(token,t,token.parent)<=convertRange(5,'ft',token.parent)+.05))near=true;}
  if(near&&r.awaySince!==null)await item.setFlag(ID,'pactWeapon',{...r,awaySince:null});
  else if(!near&&r.awaySince===null)await item.setFlag(ID,'pactWeapon',{...r,awaySince:game.time.worldTime});
  else if(!near&&game.time.worldTime-Number(r.awaySince)>=60){await disappear(item);continue;}
  await updatePactEnchantment(item);
 }
}
