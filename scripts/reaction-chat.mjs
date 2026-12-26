import {ID,escapeHTML as esc} from './rules.mjs';
import {nextResponseTurn,inGrace,registerLate} from './late-response.mjs';
import {responsePreview} from './reaction-preview.mjs';
import {turn} from './state.mjs';
import {gm,owner,handle,rpc} from './transport.mjs';
import {choiceDialog} from './choice-dialog.mjs';

// Offers live only in the GM journal. Public chat carries a boolean, never
// the actors, inventory, choices, costs or targets of the other players.
const applying=new WeakMap();
const active=()=>game.settings.get(ID,'chatReactions');
const current=()=>game.messages.contents.findLast(m=>m.getFlag(ID,'core')&&!['undone','error'].includes(m.getFlag(ID,'core').status));
const expired='Реакция устарела. Бой уже продолжился, ресурсы сохранены.';
// Counterspell requires a caster on this scene. An actor in the directory
// survives token deletion, so ownership alone cannot validate a saved offer.
function counterToken(offer){
 const tokens=canvas.scene?.tokens;
 const t=offer.sourceTokenId?tokens?.get(offer.sourceTokenId):tokens?.find(t=>t.actor?.uuid===offer.actor);
 return t?.actor?.uuid===offer.actor?t:null;
}
const available=tx=>tx.reactionOffers?.filter(o=>
 (!o.reaction||!tx.actionCosts?.[o.actor]?.reaction)&&(o.trigger!=='spellCast'||counterToken(o)))??[];
export const hasReactions=tx=>tx.status==='complete'&&available(tx).length>0;
export function replaying(tx,key){
 const choice=applying.get(tx)?.offer.key;
 return choice===key||!!choice?.startsWith(key+':');
}

export function beginResponse(tx,offer,slot){
 tx.reactionOffers=[];
 applying.set(tx,{offer,used:false,slot,seen:new Set()});
}
export function finishResponse(tx){
 const request=applying.get(tx);
 if(!request?.used)throw Error('Условия реакции больше не выполняются.');
 const {offer}=request;
 // A newly avoided hit may have removed an earlier damage reaction.
 tx.reactionLog=(tx.reactionLog??[]).filter(entry=>request.seen.has(entry.key));
 tx.reactionLog.push({key:offer.key,actor:offer.actor,name:offer.name});
 applying.delete(tx);
}
const labels={
 spellCast:'Прервать заклинание',beforeAttack:'До броска атаки',incomingHit:'Против попадания',incomingDamage:'Против урона',
 incomingMiss:'После промаха',afterAttack:'После атаки',afterDamage:'После урона',zeroHP:'При падении до 0 хитов',
 wardDamage2014:'Поглощение урона',wardDamage2024:'Поглощение урона',incomingSpell:'Против заклинания',miss:'После промаха'
};
export async function chatChoice(tx,key,actor,title,choices,{trigger,subject,slots}={}){
 applying.get(tx)?.seen.add(key);
 if(Object.hasOwn(tx.choices??{},key)||Object.hasOwn(tx.decisions??{},key)||tx.decisions?.['*']==='skip')return;
 const request=applying.get(tx);
 if(!request&&!active())return;
 if(!(tx.paid&&(tx.itemData&&tx.activity||tx.nativeCheck||tx.areaEvents||tx.periodicTarget||['hide','search'].includes(tx.common))))return;
 if(request?.offer.key===key&&request.offer.actor===actor.uuid){
  const {offer,slot}=request;
  if(!choices.some(c=>c.id===offer.value))throw Error('Условия реакции изменились.');
  if(slot!=null)tx.choices['slot:'+key]=String(slot);
  request.used=true;
  return {selected:tx.choices[key]=offer.value};
 }
 tx.reactionScene??=canvas.scene?.id;
 if(!Object.hasOwn(tx,'responseTurn'))tx.responseTurn=nextResponseTurn();
 tx.reactionOffers??=[];
 const detail=[labels[trigger]??title,subject!==actor.name?subject:null].filter(Boolean).join(' · ');
 const sourceTokenId=trigger==='spellCast'?counterToken({actor:actor.uuid})?.id:undefined;
 if(trigger==='spellCast'&&!sourceTokenId)return {selected:null};
 for(const c of choices){
  if(tx.reactionOffers.some(o=>o.actor===actor.uuid&&o.key===key&&o.value===c.id))continue;
  const item=c.id.includes('.')?fromUuidSync(c.id,{strict:false}):null;
  const payments=slots&&item?.type==='spell'?await slots(item,trigger):[];
  tx.reactionOffers.push({id:foundry.utils.randomID(),key,value:c.id,actor:actor.uuid,trigger,sourceTokenId,
   reaction:c.reaction??true,name:c.name,img:c.img??item?.img??actor.img,detail:[detail,c.detail].filter(Boolean).join(' · '),payments});
 }
 return {selected:null};
}

function owns(offer,user){
 const actor=fromUuidSync(offer.actor,{strict:false});
 return actor?.testUserPermission(user,'OWNER')&&owner(actor)?.id===user.id;
}
function live(message,tx,late=false){
 return active()&&message?.author?.isGM&&message.id===current()?.id&&tx?.status==='complete'
  &&tx.id===message.getFlag(ID,'core')?.id&&!tx.lateApproved&&(late?inGrace(tx):tx.turn===turn())&&(!tx.reactionScene||tx.reactionScene===canvas.scene?.id);
}
export function authorizeResponse(message,tx,user,{offerId,slot},late=false){
 if(!live(message,tx,late))throw Error(expired);
 const offer=available(tx).find(o=>o.id===offerId&&owns(o,user));
 if(!offer||!tx.scope.includes(offer.actor))throw Error('Эта реакция недоступна.');
 if(offer.payments.length?(!Number.isInteger(slot)||!offer.payments[slot]):slot!=null)throw Error('Недоступная ячейка.');
 return offer;
}

export function registerReactionChat({transaction,apply}){
 game.settings.register(ID,'chatReactions',{
  name:'Реакции в чате',hint:'У каждого игрока своя кнопка на последней карточке Native Flow. Ход продолжается без ожидания. Атаки по возможности остаются на карте. Снимите галочку для прежних окон.',
  scope:'world',config:true,type:Boolean,default:true,onChange:clear
 });
 game.settings.register(ID,'lateReactions',{name:'Запоздалые реакции с разрешения мастера',hint:'Можно попросить об ответе в начале следующего хода до нового действия. Мастер решает в чате. Расход учитывается в момент одобрения.',scope:'world',config:true,default:true,type:Boolean,onChange:refresh});
 const previousRequest=registerLate({transaction,authorize:authorizeResponse,apply,refresh,current});
 handle('reaction-list',async({messageId},user)=>{
  const m=game.messages.get(messageId);
  if(!m?.author?.isGM||!m.getFlag(ID,'core')?.reactions||current()?.id!==messageId)return [];
  const tx=await transaction(m);
  const late=!live(m,tx);
  if(late&&!live(m,tx,true))return [];
  return available(tx).filter(o=>owns(o,user)&&(!late||!previousRequest(m.id,o.actor))).map(o=>{
   const actor=fromUuidSync(o.actor);
   const token=user.isGM&&o.trigger==='spellCast'?counterToken(o):null;
   const alias=token?.name&&token.name!==actor.name?'токен «'+token.name+'»':null;
   const detail=[actor.name,alias,token?.hidden?'скрытый токен':null,o.detail].filter(Boolean).join(' · ');
   return {id:o.id,name:o.name,img:o.img,actor:actor.uuid,detail,payments:o.payments,late,...responsePreview(tx,o,actor)};
  });
 },{authority:'owner'});
 handle('reaction-apply',(data,user)=>apply(data,user,false),{authority:'owner'});

 function clear(){
  document.querySelectorAll('button[data-nf-respond]').forEach(b=>b.remove());
 }
 function keepLatest(){
  const id=current()?.id;
  document.querySelectorAll('button[data-nf-respond]').forEach(b=>{if(b.dataset.nfRespond!==id)b.remove()});
 }
 let timer;
 function refresh(){
  clearTimeout(timer);clear();timer=setTimeout(()=>{
   const m=current();if(!m||!canvas.ready)return;
   for(const html of document.querySelectorAll(`[data-message-id="${CSS.escape(m.id)}"]`))void decorate(m,html);
  },220);
 }
 Hooks.on('updateCombat',(_,change)=>{if('round'in change||'turn'in change||'active'in change)refresh()});
 Hooks.on('deleteCombat',clear);Hooks.on('canvasTearDown',clear);Hooks.on('updateWorldTime',refresh);
 Hooks.on('deleteToken',t=>{if(t.parent===canvas.scene)refresh()});
 Hooks.on('updateToken',(t,d)=>{if(t.parent===canvas.scene&&('hidden' in d||'name' in d||'actorId' in d))refresh()});
 Hooks.on('deleteChatMessage',doc=>{if(doc.getFlag(ID,'core'))refresh()});
 for(const hook of ['createChatMessage','updateChatMessage'])Hooks.on(hook,m=>{if(m.getFlag(ID,'core'))keepLatest()});
 Hooks.on('renderChatMessageHTML',decorate);
 async function decorate(m,html){
  const ref=m.getFlag(ID,'core');
  if(!ref?.reactions||ref.status!=='complete'||!gm()||current()?.id!==m.id||!active())return;
  const card=html.querySelector('.nf-core-card');
  if(!card||card.querySelector('[data-nf-respond]'))return;
  const when=turn();
  let choices;
  try{choices=await rpc(gm(),'reaction-list',{messageId:m.id},12000)}catch{return}
  if(!active()||!choices?.length||current()?.id!==m.id||turn()!==when||card.querySelector('[data-nf-respond]'))return;
  const b=document.createElement('button');
  const late=choices[0].late;
  b.type='button';b.className='nf-respond'+(late?' nf-late':'');b.dataset.nfRespond=m.id;
  b.innerHTML=`<i class="fa-solid ${late?'fa-clock-rotate-left':'fa-bolt'}" aria-hidden="true"></i> ${late?'Запросить реакцию':'Использовать реакцию'} <span>${choices.length}</span>`;
  b.title=(late?'С разрешения мастера, до нового действия.\n':'')+choices.map(o=>o.name+' — '+o.preview+(o.cost?' ('+o.cost+')':'')).join('\n');
  b.onclick=async e=>{
   e.preventDefault();e.stopPropagation();if(b.disabled)return;b.disabled=true;
   try{
    const selected=await choiceDialog({actor:choices[0].actor,title:late?'Попросить мастера о реакции':'Использовать реакцию',choices,response:true,late});
    const offer=choices.find(o=>o.id===selected);if(!offer)return;
    let slot;
    if(offer.payments.length===1)slot=0;
    if(offer.payments.length>1){
     const payment=await choiceDialog({actor:offer.actor,title:offer.name,choices:offer.payments,response:true,late});
     if(payment===false||payment==null)return;
     slot=Number(payment);
    }
    if(!b.isConnected||current()?.id!==m.id||turn()!==when)throw Error(expired);
    await rpc(gm(),late?'late-request':'reaction-apply',{messageId:m.id,offerId:offer.id,slot});
    if(late)refresh();
   }catch(error){ui.notifications.warn(esc(error.message));}
   finally{b.disabled=false}
  };
  const controls=card.querySelector('.nf-core-controls');
  if(controls)controls.before(b);else card.append(b);
 }
}
