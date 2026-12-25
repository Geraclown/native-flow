import {ID} from './rules.mjs';
import {eventProfile,identifier} from './library.mjs';
import {talentCost,talentKey} from './talents.mjs';

// No rolls and no mutation for a preview. Never expose a private roll or
// invent a final amount for damage which still has to pass resistances.
function amount(item,formula){
 if(!formula)return '';
 try{
  const n=Roll.replaceFormulaData(String(formula),item.getRollData(),{warn:false});
  return /^[0-9d+*/ ().-]{1,38}$/i.test(n)&&n!=='0'?n.replace(/d/g,'к'):'';
 }catch{return ''}
}
export function responsePreview(tx,o,actor){
 const item=o.value?.includes('.')?fromUuidSync(o.value,{strict:false}):null;
 const t=o.trigger;
 let text='';
 if(item?.documentName==='Item'){
  const p=eventProfile(item,t),id=identifier(item);
  const fee=p.effect?.acBonus,minus=amount(item,p.attackPenalty||p.reduction);
  if(p.counterspell||id==='counterspell'||t==='spellCast')text='При успехе отменит последствия заклинания для всех его целей.';
  else if(fee){
   const ac=actor.system.attributes?.ac?.value;
   text=Number.isFinite(ac)?'КД '+ac+' → '+(ac+Number(fee))+'.':'КД увеличится на '+fee+'.';
   const hits=tx.results?.filter(r=>r.token&&fromUuidSync(r.token,{strict:false})?.actor?.uuid===actor.uuid&&['hit','critical'].includes(r.outcome)&&!r.privateAttack);
   if(hits?.length===1&&hits[0].outcome==='critical')text+=' Критическое попадание останется.';
   else text+=' При промахе вернутся потерянные от удара хиты.';
  }else if(p.halve)text='Уменьшит урон этой атаки вдвое до расчёта сопротивлений.';
  else if(p.attackPenalty)text='Вычтет '+(minus||'результат броска')+' из атаки. Возможен промах.';
  else if(p.reduction)text='Снизит входящий урон на '+(minus||'результат броска')+'.';
  else if(p.effect?.absorb)text='Даст сопротивление соответствующей стихии уже против этого урона.';
  else if(p.retaliateSave||item.flags[ID]?.talent==='adept')text='Атакующий совершит спасбросок и может получить ответный урон.';
  else if(p.counterattack)text='Позволит провести ответную атаку.';
  else if(p.forceMiss)text='Превратит попадание в промах.';
  else if(p.cancelAdvantage)text='Уберёт преимущество атаки.';
  else if(p.disadvantage)text='Атака будет пересчитана с помехой.';
  else if(p.projectedWard)text='Часть урона примет магический оберег.';
  else if(p.preventZero)text='Может спасти от падения до 0 хитов.';
  else if(id==='cutting-words')text='Уменьшит результат броска на кость вдохновения.';
 }
 if(!text)text=({beforeAttack:'Изменит условия атаки.',incomingHit:'Попадание будет проверено заново.',incomingDamage:'Входящий урон будет пересчитан.',afterDamage:'Сработает после получения урона.',incomingMiss:'Сработает после промаха.',zeroHP:'Сработает при падении до 0 хитов.'})[t]??'Применит способность к этому событию.';
 const costs=[];
 if(o.reaction&&!o.detail?.includes('Реакция'))costs.push('Реакция');
 if(item?.documentName==='Item'){
  if(eventProfile(item,t).staffShield)costs.push('2 заряда посоха');
  if(identifier(item)==='cutting-words')costs.push('1 кость вдохновения');
  if(item.flags[ID]?.talent==='adept'){
   const n=talentCost(item.system.activities.find(a=>talentKey(a)==='rebuke'));
   if(n)costs.push(n+' Ци');
  }
 }
 if(o.payments?.length===1)costs.push(o.payments[0].name);
 if(o.payments?.length>1)costs.push('Выбор ячейки');
 return {preview:text,cost:costs.join(' · ')};
}
