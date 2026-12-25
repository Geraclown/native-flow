import {ID,escapeHTML as esc} from './rules.mjs';
const harmful=new Set(['blinded','charmed','deafened','exhaustion','frightened','grappled','incapacitated','paralyzed','petrified','poisoned','prone','restrained','stunned','unconscious','dead','bleeding','burning','diseased','sleeping','silenced','slowed']);
const expiry={sourceStart:'До начала хода источника',sourceEnd:'До конца хода источника',targetStart:'До начала хода цели',currentEnd:'До конца хода',sourceNextEnd:'До конца следующего хода источника',targetNextEnd:'До конца следующего хода цели'};
const unit={rounds:' раунд.',turns:' ход.'};
function remaining(effect){
 const flags=effect.flags[ID]??{},d=effect.duration??{};
 const until=expiry[flags.recipe?.expiry];
 if(until&&game.combat?.started)return until;
 const timer=flags.concentrationTimer??flags;
 let sec=Number.isFinite(timer.seconds)&&Number.isFinite(timer.started)?timer.seconds-(game.time.worldTime-timer.started):d.secondsRemaining;
 if(!Number.isFinite(timer.seconds)&&unit[d.units]&&game.combat?.started&&Number.isFinite(d.remaining))return Math.max(0,Math.ceil(d.remaining))+unit[d.units];
 if(!Number.isFinite(sec)&&d.units==='seconds')sec=d.remaining;
 if(Number.isFinite(sec)){
  if(sec>=3600)return Math.ceil(sec/3600)+' ч';
  if(sec>=60&&sec%60===0)return Math.ceil(sec/60)+' мин';
  if(sec>=60)return Math.floor(sec/60)+' мин '+Math.ceil(sec%60)+' с';
  return Math.max(0,Math.ceil(sec))+' с';
 }
 return ({turnStart:'До начала хода',turnEnd:'До конца хода',combatEnd:'До конца боя'})[d.expiry]??'';
}
function rows(actor){
 const effects=new Map();
 for(const e of [...actor.effects,...(actor.appliedEffects??[])]){
  if(!e.active||e.disabled||e.duration?.expired||e.isSuppressed||effects.has(e.uuid))continue;
  const statuses=[...(e.statuses??[])];
  const concentration=statuses.includes('concentrating')||actor.concentration?.effects?.has(e);
  if(!concentration&&!statuses.length&&!e.isTemporary&&!e.flags[ID]?.managed&&!e.flags[ID]?.adeptFlight&&e.parent!==actor)continue;
  const tone=concentration?'focus':statuses.some(k=>harmful.has(k))?'harm':e.flags[ID]?.commonAction||e.flags[ID]?.adeptFlight||e.flags[ID]?.recipe?.acBonus>0?'aid':'effect';
  const time=remaining(e);
  const name=e.name||'Эффект';
  effects.set(e.uuid,{uuid:e.uuid,name,img:e.img||'icons/svg/aura.svg',tone,time,detail:[concentration&&!/концентрац/i.test(name)?'Концентрация':'',name,time].filter(Boolean).join(' · ')});
 }
 return [...effects.values()].sort((a,b)=>Number(b.tone==='focus')-Number(a.tone==='focus'));
}
export function effectStrip(actor){
 const entries=rows(actor);if(!entries.length)return '';
 return `<nav class="nf-effects" aria-label="Действующие эффекты">${entries.map(e=>`<button type="button" class="nf-fx nf-fx-${e.tone}" title="${esc(e.detail)}" aria-label="${esc(e.detail)}" data-effect="${esc(e.uuid)}">
  <img src="${esc(e.img)}" alt="">${e.tone==='focus'?'<i class="fa-solid fa-diamond" aria-hidden="true"></i>':''}<span>${esc(e.name)}</span>${e.time?`<small>${esc(e.time)}</small>`:''}</button>`).join('')}</nav>`;
}
export function bindEffects(root,actor){
 const bar=root.querySelector('.nf-effects');if(!bar)return;
 bar.addEventListener('wheel',e=>{
  e.stopPropagation();
  if(!e.deltaX&&e.deltaY&&bar.scrollWidth>bar.clientWidth){e.preventDefault();bar.scrollLeft+=e.deltaY}
 },{passive:false});
 bar.onclick=e=>{
  const uuid=e.target.closest('[data-effect]')?.dataset.effect;
  if(!uuid||!actor.isOwner)return;
  const effect=[...actor.effects,...(actor.appliedEffects??[])].find(f=>f.uuid===uuid&&f.active);
  if(effect)effect.sheet?.render(true,{editable:false});
 };
}
