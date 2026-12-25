import {ID,escapeHTML as esc} from './rules.mjs';
import {turn,fingerprint,carryTurnReset,emptyBudget} from './state.mjs';
import {handle,gm,isGM} from './transport.mjs';

export function nextResponseTurn(){
 const c=game.combat;
 if(!c?.started||c.turn==null||c.turns.length<2)return null;
 const i=(c.turn+1)%c.turns.length;
 return {id:c.id,round:c.round+(i?0:1),index:i,member:c.turns[i]?.id,clock:game.time.worldTime};
}
export function inGrace(tx){
 const next=tx?.responseTurn,c=game.combat;
 if(!next||!c?.started||tx.lateApproved||!game.settings.get(ID,'lateReactions'))return false;
 return c.id===next.id&&c.round===next.round&&c.turn===next.index&&c.combatant?.id===next.member
  &&game.time.worldTime>=next.clock&&game.time.worldTime-next.clock<=Number(CONFIG.time.roundTime||6);
}

// Keep the next combatant's fresh turn budget, including in a subsequent
// undo. Every other field must still pass the normal snapshot comparison.
export function alignFreshTurn(tx,current){
 if(!inGrace(tx))throw Error('Окно для реакции закрылось.');
 const c=game.combat,actor=c.combatant.actor;
 if(!actor||actor.uuid===tx.actor)throw Error('Смена хода требует решения вручную.');
 const expected=tx.after??tx.checkpoint;
 const entry=current.find(r=>r.uuid===actor.uuid);
 const budget=entry?.data.flags?.[ID]?.budget??actor.getFlag(ID,'budget');
 const fresh={combat:c.id,turn:c.id+':'+c.round+':'+c.turn,...emptyBudget()};
 if(actor.getFlag(ID,'classTurn')!==fresh.turn||fingerprint(budget??{})!==fingerprint(fresh))throw Error('Следующий участник уже начал действовать. Порядок хода сохранён.');
 if(entry){
  for(const snapshot of [tx.before,tx.paid,expected]){
   if(!snapshot||!carryTurnReset(snapshot,actor))throw Error('Не удалось сверить состояние следующего участника.');
  }
 }
 if(fingerprint(current)!==fingerprint(expected))throw Error('Состояние участников изменилось. Мастер может разрешить ситуацию вручную.');
 tx.turn=turn();
}

const requests=new Set(),deciding=new Set();
const dataOf=m=>m?.author?.isGM?m.getFlag(ID,'lateRequest'):null;
const find=(messageId,actor)=>game.messages.contents.findLast(m=>{
 const r=dataOf(m);
 return r&&r.messageId===messageId&&r.actor===actor&&r.clock===turn();
});
const body=(r,result)=>`<div class="nf-late-note"><strong>${esc(r.name)}</strong><p>${esc(r.label)}</p><small>${esc(result||'Нужно решение мастера. Ресурс спишется сейчас, ход останется у нового участника.')}</small></div>`;
export function registerLate({transaction,authorize,apply,refresh,current}){
 handle('late-request',async({messageId,offerId,slot},user)=>{
  const m=game.messages.get(messageId);
  if(!m?.author?.isGM||!m.getFlag(ID,'core')?.reactions)throw Error('Карточка недоступна.');
  const tx=await transaction(m);
  const offer=authorize(m,tx,user,{offerId,slot},true);
  const key=tx.id+'/'+offer.actor;
  if(requests.has(key)||find(messageId,offer.actor))throw Error('По этой реакции уже есть запрос.');
  requests.add(key);
  try{
   const actor=fromUuidSync(offer.actor),cost=offer.payments[slot]?.name;
   const r={messageId,offerId,slot:slot??null,actor:actor.uuid,user:user.id,clock:turn(),name:'Поздняя реакция · '+actor.name,
    label:[...new Set([offer.name,offer.detail,offer.detail.endsWith(' · '+tx.name)?null:tx.name,cost])].filter(Boolean).join(' · '),status:'pending'};
   await ChatMessage.create({content:body(r),whisper:[...new Set([user.id,gm().id])],flags:{[ID]:{lateRequest:r}}});
   return true;
  }finally{requests.delete(key)}
 },{authority:'owner'});
 async function decide(m,accept){
  const r=dataOf(m);
  if(!isGM()||!r||r.status!=='pending'||deciding.has(m.id))return;
  deciding.add(m.id);
  let result='Мастер отклонил запрос. Ресурсы сохранены.',status='declined';
  try{
   if(accept){
    if(r.clock!==turn())throw Error('Ход уже сменился.');
    const user=game.users.get(r.user);
    if(!user?.active)throw Error('Владелец персонажа вышел.');
    // The approval is passed locally by the GM. No socket argument can
    // grant permission to perform an out-of-turn correction.
    await apply({messageId:r.messageId,offerId:r.offerId,slot:r.slot??undefined},user,true);
    status='accepted';result='Мастер разрешил реакцию. Карточка пересчитана.';
   }
  }catch(error){status='closed';result=error.message}
  try{await m.update({content:body(r,result),[`flags.${ID}.lateRequest.status`]:status})}
  finally{deciding.delete(m.id)}
 }
 const pending=new Set();
 function isObsolete(r){
  return r.clock!==turn()||r.messageId!==current()?.id||!game.settings.get(ID,'lateReactions')||!game.settings.get(ID,'chatReactions');
 }
 function retire(){
  if(!isGM())return;
  for(const id of pending){
   const m=game.messages.get(id),r=dataOf(m);
   if(r?.status!=='pending'){pending.delete(id);continue}
   if(deciding.has(id)||!isObsolete(r))continue;
   deciding.add(id);
   void m.update({content:body(r,'Запрос устарел. Ресурсы сохранены.'),[`flags.${ID}.lateRequest.status`]:'closed'})
    .catch(e=>console.warn('Native Flow | late request',e)).finally(()=>deciding.delete(id));
  }
 }
 for(const event of ['updateCombat','deleteCombat','deleteChatMessage'])Hooks.on(event,retire);
 Hooks.on('renderChatMessageHTML',(m,html)=>{
  const r=dataOf(m);
  if(!r||r.status!=='pending'||!isGM())return;
  const root=html.querySelector('.nf-late-note');if(!root)return;
  if(isObsolete(r)){root.querySelector('small').textContent='Запрос устарел.';return}
  pending.add(m.id);
  const controls=document.createElement('div');controls.className='nf-late-controls';
  controls.innerHTML='<button type="button" data-approve>Разрешить</button><button type="button" data-deny>Отклонить</button>';
  controls.onclick=async e=>{
   const b=e.target.closest('button');if(!b)return;
   e.preventDefault();e.stopPropagation();
   controls.querySelectorAll('button').forEach(el=>el.disabled=true);
   try{await decide(m,b.hasAttribute('data-approve'))}catch(error){ui.notifications.warn(esc(error.message))}
  };
  root.append(controls);
 });
 for(const h of ['createChatMessage','updateChatMessage'])Hooks.on(h,m=>{
  const r=dataOf(m);
  if(r){
   if(isGM()&&r.status==='pending')pending.add(m.id);else pending.delete(m.id);
   refresh();
  }
  if(m.getFlag(ID,'core')?.status==='complete')retire();
 });
 return find;
}
