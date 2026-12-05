import { ID, escapeHTML as esc } from "./rules.mjs";

let root, setup, busy=false, lastTurn;
const current=()=>game.combat && (!game.combat.scene || game.combat.scene.id===canvas.scene?.id) ? game.combat : null;
const gm=()=>{if(!game.user.isGM)throw new Error("Управление составом боя доступно мастеру.");};
async function run(fn){
  if(busy)return;
  busy=true;renderCombat();
  setup?.querySelectorAll("button").forEach(b=>b.disabled=true);
  try{return await fn();}catch(e){console.error("Native Flow | combat",e);ui.notifications.warn(e.message);}
  finally{busy=false;renderCombat();setup?.querySelectorAll("button").forEach(b=>b.disabled=false);}
}
export async function prepareCombat(tokenIds,{start=false}={}){
  gm();if(!canvas.ready)throw new Error("Откройте сцену с участниками боя.");
  const tokens=[...new Set(tokenIds)].map(id=>canvas.tokens.get(id)).filter(t=>t?.actor);
  let combat=current();
  if(!tokens.length&&!combat?.combatants.size)throw new Error("Выберите хотя бы одного участника.");
  combat??=await CONFIG.Combat.documentClass.create({scene:canvas.scene.id,active:true});
  const ids=new Set(combat.combatants.map(c=>c.tokenId));
  const additions=tokens.filter(t=>!ids.has(t.id)).map(t=>({tokenId:t.id,sceneId:canvas.scene.id,actorId:t.actor.id,hidden:t.document.hidden}));
  if(additions.length)await combat.createEmbeddedDocuments("Combatant",additions);
  if(start&&!combat.started){await combat.rollAll();await combat.startCombat();}
  return combat;
}
export function openCombatSetup(){
  gm();if(!canvas.ready)return ui.notifications.warn("Сначала откройте сцену.");
  setup?.remove();setup=document.createElement("section");setup.id="native-flow-combat-setup";setup.setAttribute("role","dialog");setup.setAttribute("aria-label","Начать бой");
  const combat=current(),inCombat=new Set(combat?.combatants.map(c=>c.tokenId)??[]);
  const selected=new Set(canvas.tokens.controlled.map(t=>t.id));
  const tokens=canvas.tokens.placeables.filter(t=>t.actor).sort((a,b)=>a.name.localeCompare(b.name));
  setup.innerHTML=`<header><strong>${combat?.started?"Добавить участников":"Подготовка боя"}</strong><button type="button" data-close aria-label="Закрыть">×</button></header><p>Отметьте участников. Инициатива и порядок ходов используют обычный бой Foundry.</p><nav><button type="button" data-select="controlled">Выбранные на карте</button><button type="button" data-select="visible">Все видимые</button><button type="button" data-select="none">Снять выбор</button></nav><div class="nf-combat-roster">${tokens.map(t=>`<label><input type="checkbox" value="${esc(t.id)}" ${inCombat.has(t.id)?"checked disabled":selected.size?selected.has(t.id)?"checked":"":!t.document.hidden?"checked":""}><img src="${esc(t.document.texture.src)}" alt=""><span>${esc(t.name)}${t.document.hidden?" <small>Скрыт от игроков</small>":""}${inCombat.has(t.id)?" <small>Уже в бою</small>":""}</span></label>`).join("")||"Нет токенов на сцене"}</div><footer><button type="button" data-prepare>${combat?"Добавить отмеченных":"Подготовить без бросков"}</button>${combat?.started?"":'<button type="button" class="nf-primary" data-start>Инициатива и начать бой</button>'}</footer>`;
  document.body.append(setup);
  setup.querySelector("[data-close]").onclick=()=>{setup.remove();setup=null;};
  setup.querySelectorAll("[data-select]").forEach(b=>b.onclick=()=>setup.querySelectorAll("input:not(:disabled)").forEach(el=>{el.checked=b.dataset.select==="controlled"?canvas.tokens.controlled.some(t=>t.id===el.value):b.dataset.select==="visible"?!canvas.tokens.get(el.value).document.hidden:false;}));
  const submit=start=>run(async()=>{const ids=[...setup.querySelectorAll("input:checked")].map(e=>e.value);await prepareCombat(ids,{start});setup.remove();setup=null;});
  setup.querySelector("[data-prepare]").onclick=()=>submit(false);setup.querySelector("[data-start]")?.addEventListener("click",()=>submit(true));
}
export function renderCombat(){
  if(!game.ready)return;
  if(!game.settings.get(ID,"showCombat")){root?.remove();root=null;return;}
  if(!root){root=document.createElement("section");root.id="native-flow-combat";root.setAttribute("aria-label","Инициатива");document.body.append(root);}
  const combat=current();root.hidden=!canvas.ready||(!combat&&!game.user.isGM);
  if(root.hidden)return;
  if(!combat){root.className="nf-combat-launcher";root.innerHTML='<button type="button" data-setup><i class="fa-solid fa-swords"></i> Начать бой</button>';root.querySelector("button").onclick=openCombatSetup;return;}
  const turns=combat.turns.flatMap(c=>[c,...combat.combatants.filter(t=>t.getFlag(ID,'companionOwner')===c.actor?.uuid)]).filter(c=>c.visible),active=combat.combatant;
  root.className="nf-combat-tracker";
  root.innerHTML=`<header><strong>${combat.started?`Раунд ${combat.round}`:"Подготовка боя"}</strong><span>${combat.started?(active?.visible?`Ход: ${esc(active.name)}`:"Ход скрытого участника"):"Инициатива ещё не запущена"}</span>${game.user.isGM?'<button type="button" data-setup title="Состав боя" aria-label="Состав боя"><i class="fa-solid fa-user-plus"></i></button>':""}</header><div class="nf-initiative-list">${turns.map(c=>`<button type="button" data-combatant="${esc(c.id)}" class="nf-combatant ${c.id===active?.id&&combat.started?"nf-current":""} ${c.isDefeated?"nf-defeated":""}" title="${esc(c.name)} · инициатива ${c.initiative??"—"}" ${c.id===active?.id?'aria-current="step"':""}><img src="${esc(c.img||c.token?.texture.src||"icons/svg/mystery-man.svg")}" alt=""><b>${c.initiative??"—"}</b><span>${esc(c.name)}</span>${c.hidden?'<i class="fa-solid fa-eye-slash"></i>':""}</button>`).join("")}</div><footer>${game.user.isGM?combat.started?'<button type="button" data-prev title="Предыдущий ход">← Назад</button><button type="button" class="nf-primary" data-next>Следующий ход →</button><button type="button" data-end>Завершить бой</button>':'<button type="button" data-roll>Бросить инициативу</button><button type="button" class="nf-primary" data-start>Начать бой</button>':combat.started&&active?.isOwner?'<button type="button" class="nf-primary" data-next>Завершить мой ход →</button>':""}</footer>`;
  root.querySelectorAll("button").forEach(b=>b.disabled=busy);
  root.querySelector("[data-setup]")?.addEventListener("click",openCombatSetup);
  const bind=(selector,fn)=>root.querySelector(selector)?.addEventListener("click",()=>run(fn));
  bind("[data-roll]",()=>combat.rollAll());bind("[data-start]",async()=>{await combat.rollAll();await combat.startCombat();});
  bind("[data-next]",()=>combat.nextTurn());bind("[data-prev]",()=>combat.previousTurn());bind("[data-end]",()=>combat.endCombat());
  root.querySelectorAll("[data-combatant]").forEach(b=>b.onclick=()=>{
    const c=combat.combatants.get(b.dataset.combatant),t=c?.token?.object;
    if(!t?.visible)return;canvas.animatePan({x:t.center.x,y:t.center.y});if(t.isOwner)t.control({releaseOthers:true});
  });
  if(game.user.isGM)root.querySelectorAll("[data-combatant]").forEach(b=>{
    b.title+=" · ПКМ — перебросить инициативу";
    b.oncontextmenu=e=>{e.preventDefault();run(()=>combat.rollInitiative([b.dataset.combatant]));};
  });
  const key=`${combat.id}:${combat.round}:${combat.turn}`;
  if(lastTurn!==key){lastTurn=key;root.querySelector(".nf-current")?.scrollIntoView({block:"nearest",inline:"nearest"});}
}
Hooks.on("canvasTearDown",()=>{setup?.remove();setup=null;if(root)root.hidden=true;});
window.addEventListener("keydown",e=>{if(e.key==="Escape"&&setup&&!busy){e.preventDefault();e.stopImmediatePropagation();setup.remove();setup=null;}},true);
