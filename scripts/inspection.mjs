import {ID, support, escapeHTML as esc} from './rules.mjs';
import {coverage,readySpell,profile,actionCost,activityProfile} from './library.mjs';
import {resourceLabel} from './hud-layout.mjs';
import {planResourceLinks} from './resources.mjs';
import {incapacitated,combatFor,onTurn,slowRule,economy,dazed} from './state.mjs';
import {validateRange} from './conditions.mjs';
import {talentKey,talentUsable,checkTalentCost} from './talents.mjs';
import {panelOnly,modeName,modeHint} from './runtime.mjs';
import {staffRestriction} from './wands.mjs';

const names={action:'Действие',bonus:'Бонусное действие',reaction:'Реакция'};
export function costHint(actor,cost){
 if(incapacitated(actor))return 'Персонаж недееспособен.';
 if(cost==='reaction'&&actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.noReactions))return 'Действующий эффект запрещает реакции.';
 if(['action','bonus'].includes(cost)){
  if(combatFor(actor)&&!onTurn(actor))return 'Сейчас ход другого участника.';
  if(actor.effects.some(e=>e.active&&e.getFlag(ID,'recipe')?.confusionTurn))return 'Смятение ограничивает действия в этом ходу.';
  if(dazed(actor))return 'В этом ходу выбор действий ограничен ошеломлением.';
  if(slowRule(actor))return 'Замедление ограничивает атаки и совмещение действий.';
 }
 if(names[cost]&&economy(actor)[cost])return names[cost]+(cost==='reaction'?' уже потрачена.':' уже потрачено.');
 return 'Действие ограничено текущим состоянием персонажа или его спутника.';
}
function resourcePlan(item){
 return planResourceLinks(item,item.actor.items.contents,item.getFlag(ID,'resourceBindings')??[]);
}
function resources(a){
 const item=a.item,actor=a.actor,plan=resourcePlan(item);
 if(plan.unresolved.some(r=>r.activityId===a.id))return 'Не найден связанный ресурс. Проверьте в листе, откуда списывается расход.';
 for(const [i,c] of (a.consumption?.targets??[]).entries()){
  if(c.type!=='itemUses'&&c.type!=='activityUses'&&c.type!=='material')continue;
  if(plan.repaired.some(r=>r.activityId===a.id&&r.index===i))continue;
  const target=c.type==='activityUses'?a:c.target?actor.items.get(c.target):item;
  const pool=target?.system??target;
  const n=c.type==='material'?pool?.quantity:pool?.uses?.max?pool.uses.value:undefined;
  if(n!=null&&Number(n)<(Number(c.value)||1))return 'Недостаточно ресурса «'+(target.name||item.name)+'». Осталось '+n+'.';
 }
 const lvl=Number(item.system.level);
 if(item.type==='spell'&&lvl>0&&a.requiresSpellSlot&&a.consumption?.spellSlot!==false){
  const pools=Object.entries(actor.system.spells??{});
  if(!pools.some(([id,p])=>Number(p.level??id.replace('spell',''))>=lvl&&p.value>0))
   return 'Нет ячейки '+lvl+'-го уровня или выше. Возможно особое применение без ячейки.';
 }
 return '';
}
export function explainActivity(a,blocked,pending){
 const actor=a.actor,item=a.item;
 if(pending)return 'Завершите текущее действие или выбор на карте.';
 const staffIssue=!panelOnly()&&staffRestriction(a);if(staffIssue)return staffIssue;
 if(!readySpell(item))return 'Способность сейчас не подготовлена или недоступна в этой форме.';
 if(!panelOnly()&&talentKey(a)&&!talentUsable(a)){
  if(talentKey(a)==='will')return 'Нужны ваш ход, недееспособность и сохранённое сознание.';
  try{checkTalentCost(a)}catch(e){return e.message}
  return 'Нужно активное состояние «Адепт стихий».';
 }
 if(!a.canUse){
  const v=a.visibility??{};
  if(v.requireAttunement&&!item.system.attuned)return 'Нужна настройка на предмет.';
  if(v.requireIdentification&&!item.system.identified)return 'Сначала опознайте предмет.';
  if(v.requireMagic&&item.system.magicAvailable===false)return 'Магия предмета недоступна.';
  if(a.dependentOrigin?.active===false)return 'Эффект, дающий эту способность, не действует.';
  return 'dnd5e ограничивает применение. Проверьте требования и уровень в листе.';
 }
 if(panelOnly())return 'Применение через dnd5e и активные модули.';
 if(blocked)return costHint(actor,actionCost(a));
 const cost=resources(a);
 if(cost)return cost;
 const p=activityProfile(a);
 if(!a.flags?.[ID]?.independentActivity){
  if(p.trigger==='hit')return 'Предлагается при попадании атакой.';
  if(p.trigger==='check')return 'Выбирается при подходящей проверке или броске инициативы.';
  if(actionCost(a)==='reaction'&&(p.events||p.trigger||p.counterspell))return game.settings.get(ID,'chatReactions')?'При подходящем событии нажмите «Использовать реакцию» в чате.':'Предлагается при подходящем событии.';
 }
 // Existing targets are a hint only. The player may pick another target.
 if(canvas.ready&&game.user.targets?.size&&!a.target?.template?.type&&a.range?.units!=='self'){
  for(const t of game.user.targets){
   if(!t.visible||!t.actor)continue;
   try{validateRange(a,[t.document])}catch(e){return 'Выбрано «'+t.name+'». '+e.message.replace(' Ресурсы не потрачены.','')+' Можно выбрать другую цель.'}
  }
 }
 return '';
}

const categories={fix:'Проверить',partial:'Частично',built:'Настроено',system:'Через dnd5e',manual:'Вручную'};
export function explainRules(item,p=profile(item)){
 const data=coverage(item),as=[...(item.system.activities??[])];
 const talent=item.getFlag(ID,'talent');
 if(talent&&as.length&&as.every(talentKey)){
  data.issues=data.issues.filter(i=>!['несколько самостоятельных активностей','эффект описан только текстом'].includes(i));
  data.mechanism=talent==='adept'?'Заклинания за Ци':'Особое условие применения';
 }else if(p.trigger==='hit')data.mechanism='При попадании';
 else if(p.trigger==='check')data.mechanism='При проверке';
 else if(p.counterspell)data.mechanism='Реакция на чужое заклинание';
 else if(p.dispelMagic)data.mechanism='Рассеивание выбранного магического эффекта';
 else if(p.trigger||p.events||p.postRoll)data.mechanism='При подходящем броске или событии';
 else if(data.mechanism==='родная активность')data.mechanism=as.length?'Действие из листа':'Пассивное правило';
 return data;
}
function analyze(item){
 const profileData=profile(item),data=explainRules(item,profileData),activities=[...(item.system.activities??[])];
 const checks=[],notes=[],plan=resourcePlan(item);
 for(const ref of plan.unresolved){
  const activity=activities.find(a=>a.id===ref.activityId);
  checks.push('Нет связанного ресурса для «'+(activity?.name||item.name)+'». Выберите ресурс в расходах действия.');
 }
 if(plan.repaired.length)notes.push(panelOnly()?'Проверьте ссылку на ресурс в листе.':'Ссылку на ресурс можно восстановить при применении.');
 if(item.type==='weapon'&&!activities.some(a=>a.type==='attack'))checks.push('У оружия нет действия атаки. Откройте предмет и проверьте вкладку действий.');
 for(const a of activities){
  if(a.type==='save'&&a.save?.ability?.size===0)checks.push('У спасброска не задана характеристика.');
  if(a.effects?.some(r=>r.id&&!item.effects.has(r.id)))checks.push('Одна из ссылок на эффект ведёт к отсутствующей записи.');
 }
 const known=Object.keys(profileData).length>0||item.getFlag(ID,'talent')||item.getFlag(ID,'ebon');
 const passive=!activities.length&&item.effects?.size;
 const pool=!activities.length&&Number(item.system.uses?.max)>0;
 const progression=['class','subclass'].includes(item.type)&&!activities.length;
 const native=activities.some(a=>support(a).automated);
 if(!panelOnly()&&!(pool&&!known))notes.push(...data.issues);
 let status;
 if(checks.length)status='fix';
 else if((pool||progression)&&!known)status='system';
 else if(!known&&!passive&&!activities.length)status='manual';
 else if(panelOnly())status='system';
 else if(notes.length)status='partial';
 else if(known||native)status='built';
 else status='system';
 let how=pool?'Запас ресурса':progression?'Уровни и получаемые способности':status==='manual'?'Только описание или пассивное правило. Проверьте применение вручную.':
  status==='system'?'Лист и правила dnd5e':known?data.mechanism:'Основные броски и эффекты dnd5e';
 if(item.type==='spell'&&!readySpell(item))how+=' · не подготовлено';
 return {id:item.id,name:resourceLabel(item),img:item.img,status,how,edition:data.edition,issues:[...new Set([...checks,...notes])]};
}
export function analyzeCharacter(actor){
 if(!actor?.isOwner)throw Error('Нужны права владельца персонажа.');
 const rows=actor.items.filter(i=>['spell','feat','weapon','consumable','equipment','tool','class','subclass'].includes(i.type)||i.system.activities?.size)
  .map(item=>{
   try{return analyze(item)}catch{return {id:item.id,name:item.name,img:item.img,status:'fix',issues:['Не удалось прочитать данные. Откройте запись в листе.']}}
  });
 const rank=Object.keys(categories);
 rows.sort((a,b)=>rank.indexOf(a.status)-rank.indexOf(b.status)||a.name.localeCompare(b.name,'ru'));
 return {mode:modeName(),rows,counts:Object.fromEntries(rank.map(k=>[k,rows.filter(r=>r.status===k).length]))};
}
// Only inspect the selected owner's items, after rendering. Combat and movement
// can refresh the toolbar many times without changing the character's items.
const summary=new WeakMap();
for(const h of ['createItem','updateItem','deleteItem','createActiveEffect','updateActiveEffect','deleteActiveEffect'])Hooks.on(h,doc=>{
 const item=doc.documentName==='Item'?doc:doc.parent;
 if(item?.actor)summary.delete(item.actor);
});
export function markIssues(actor,button){
 if(!button||!actor?.isOwner)return;
 const update=()=>{
  if(!button.isConnected||!actor.isOwner)return;
  if(!summary.has(actor))summary.set(actor,analyzeCharacter(actor).counts.fix);
  const count=summary.get(actor);
  if(!count)return;
  button.dataset.issues=String(count);
  button.title='Проверить персонажа · записей с ошибками '+count;
  button.setAttribute('aria-label',button.title);
 };
 if(summary.has(actor))update();
 else if(globalThis.requestIdleCallback)requestIdleCallback(update,{timeout:850});
 else setTimeout(update,50);
}
export async function inspectActor(actor){
 const {rows,counts,mode}=analyzeCharacter(actor);
 const options={all:'Все',...categories};
 const filters=Object.entries(options).map(([key,title])=>`<button type="button" data-scope="${key}" aria-pressed="${key==='all'}">${title} <b>${counts[key]??rows.length}</b></button>`).join('');
 const items=rows.map(row=>`<button type="button" class="nf-check-row" data-item="${esc(row.id)}" data-kind="${row.status}" title="Открыть в листе">
  <img src="${esc(row.img||'icons/svg/book.svg')}" alt=""><span><strong>${esc(row.name)}</strong> <small>${esc(row.edition??'')}</small>
  <small>${(row.issues.length?row.issues:[row.how]).map(esc).join('<br>')}</small></span><b>${categories[row.status]}</b><i class="fa-solid fa-chevron-right"></i></button>`).join('');
 const movement=actor.system.attributes?.movement;
 const speedWarning=movement&&Number(movement.walk)===0?'Скорость ходьбы сейчас равна нулю. Проверьте эффекты и базовую скорость в листе.':'';
 return foundry.applications.api.DialogV2.prompt({
  classes:['nf-character-check'],window:{title:'Проверка персонажа · '+actor.name},position:{width:710},rejectClose:false,
  content:`<section class="nf-check"><p><strong>${esc(mode)}</strong> ${esc(modeHint())}</p>
   ${speedWarning?'<p class="nf-attention">'+speedWarning+'</p>':''}
   <p>«Настроено» означает наличие правил или основных бросков. Проверка читает данные листа и не разыгрывает бой. Нажмите на запись, чтобы открыть её.</p>
   <input type="search" aria-label="Поиск по способностям" placeholder="Найти способность или ресурс…">
   <div class="nf-check-filters">${filters}</div><div class="nf-check-list">${items}<p data-empty hidden>Совпадений нет</p></div></section>`,
  ok:{label:'Закрыть'},render:(_event,dialog)=>{
   const root=dialog.element.querySelector('.nf-check'),search=root.querySelector('input');
   let selected='all';
   const filter=()=>{
    const q=search.value.trim().toLocaleLowerCase();
    for(const b of root.querySelectorAll('[data-scope]'))b.setAttribute('aria-pressed',String(b.dataset.scope===selected));
    for(const b of root.querySelectorAll('[data-item]'))b.hidden=(selected!=='all'&&b.dataset.kind!==selected)||!b.textContent.toLocaleLowerCase().includes(q);
    root.querySelector('[data-empty]').hidden=!!root.querySelector('[data-item]:not([hidden])');
    root.querySelector('.nf-check-list').scrollTop=0;
   };
   root.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    e.preventDefault();
    if(b.dataset.scope){selected=b.dataset.scope;filter()}
    if(b.dataset.item)actor.items.get(b.dataset.item)?.sheet.render(true);
   };
   search.oninput=filter;filter();
  }
 });
}
