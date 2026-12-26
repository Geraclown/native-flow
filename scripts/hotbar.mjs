import {panelOnly,modeHint,useNative} from './runtime.mjs';
import {costHint,explainActivity,explainRules,markIssues} from './inspection.mjs';
import {effectStrip,bindEffects} from './effect-strip.mjs';
import {talentKey,talentCost,talentVisible,talentUsable,adeptMeter,breakableEffects,avatarData,avatarFor,avatarStatus} from './talents.mjs';
import {ebonVisible} from './ebon-blade.mjs';
import {sleepingNearby} from './sleep.mjs';
import { ID, support, escapeHTML as esc } from "./rules.mjs";
import {armorerActivityVisible} from './armorer.mjs';
import { useActivity, conflicts, conflictWarning } from "./facade.mjs";
import { isPicking } from "./targeting.mjs";

import {configureAutomation,automationProfile,inspectActor} from './facade.mjs';
import {primaryActivity,mechanism,proxySource} from './facade.mjs';
import {mountAvailable,mountReady} from './mounted.mjs';
import {COMMON_ACTIONS,commonAction,commonCost,commonBudget,bonusCommonKinds} from './facade.mjs';
import {canSpend,actionCost,economy,remainingMovement,combatFor} from './facade.mjs';
import {identifier,readySpell,magicAction,activityProfile,bonusDrink} from './library.mjs';
import {staffCast,staffRestriction} from './wands.mjs';
import {tracksCost} from './state.mjs';
import {canRewind,rewindMovement} from './movement-undo.mjs';
import {sections, levels, activityKey, spellLevel, resourceLabel, sectionOf, sectionOrder, sectionWeight, resizedFrame, splitSections, orderedActivities, moveActivity, shortcutFromEvent, shortcutLabel, bindShortcut} from './hud-layout.mjs';
let root, collapsed=false, group="all", search="", rollMode=0;
let settingsOpen=false, searchOpen=false, busy=false, dragging=false, actorKey;
let tip, timer, tipVersion=0;
let level = "all", editing = false, capture = null, dragged = null, editStatus = "";
let draggedSection = null;
let replacement = null;
let writes = Promise.resolve();
const held = new Set();
const layoutSetting = "activityLayouts";
const tileDragType = "text/x-native-flow-activity";
Hooks.once("init", () => game.settings.register(ID, layoutSetting, {
  scope: "user", config: false, type: Object, default: {}, onChange: renderPanel
}));
const actorLayoutKey = actor => actor.uuid.replaceAll(".", ":");
const readLayout = actor => game.settings.get(ID, layoutSetting)[actorLayoutKey(actor)] ?? {};
function updateLayout(actor, change) {
  const key = actorLayoutKey(actor);
  writes = writes.then(async () => {
    const layouts = game.settings.get(ID, layoutSetting);
    const previous = layouts[key] ?? {};
    const next = change(previous);
    if (next !== previous) await game.settings.set(ID, layoutSetting, {...layouts, [key]: next});
  }).catch(error => ui.notifications.error("Не удалось сохранить раскладку. " + error.message));
  return writes;
}
const defaults={size:44,columns:12,locked:false,hideUnavailable:false,showEffects:true,x:null,y:null,width:null,height:null};
const prefs=()=>({...defaults,...game.settings.get(ID,"panelLayout")});
const save=patch=>game.settings.set(ID,"panelLayout",{...prefs(),...patch});
const label=a=>talentKey(a)?a.name:a.item.system.activities.size===1?resourceLabel(a.item):`${resourceLabel(a.item)} · ${a.name}`;
const panelCost=a=>panelOnly()?a.activation?.type:actionCost(a);
const bonusStrike=(a,cost)=>cost==="bonus"&&a.activation?.type==="action"&&identifier(a.item)==="unarmed-strike";
const activation=a=>bonusStrike(a,panelCost(a))?"Бонусное действие · Боевые искусства · без затрат Ци":!panelOnly()&&bonusDrink(a)?"Бонусное действие, если пить самому":a.labels?.activation||game.i18n.localize(CONFIG.DND5E.activityActivationTypes[a.activation.type]?.label??"Особое");

function selectedActor(){
  const ts=canvas.tokens?.controlled??[];
  return ts.length===1?(ts[0].actor?.isOwner?ts[0].actor:null):(!ts.length&&game.user.character?.isOwner?game.user.character:null);
}
function hideTip(){clearTimeout(timer);tipVersion++;tip?.remove();tip=null;root?.querySelectorAll("[aria-describedby]").forEach(e=>e.removeAttribute("aria-describedby"));}
function laterHide(){clearTimeout(timer);timer=setTimeout(hideTip,220);}
async function showTip(a,slot){
  if(busy||editing||isPicking())return;
  hideTip();const version=tipVersion;
  const avatar=talentKey(a)==='avatar';
  const cost=talentCost(a),desc=avatar?avatarData().description.value:a.description?.value||a.flags?.[ID]?.talentTip||a.item.system.description?.value||"Описание не заполнено в dnd5e.";
  const html=await foundry.applications.ux.TextEditor.implementation.enrichHTML(cost?desc.replace(/^(<p>)?(?:\d+ Ци · )?/i,(_,p)=>(p??'')+cost+' Ци · '):desc,{secrets:a.item.isOwner,rollData:a.getRollData(),relativeTo:a.item});
  if(version!==tipVersion||!slot.isConnected)return;
  tip=document.createElement("aside");tip.id="native-flow-tooltip";tip.setAttribute("role","tooltip");
  const disabled=slot.querySelector('button').getAttribute('aria-disabled')==='true';
  const reason=explainActivity(a,disabled,awaitingAction(a.actor)),info=explainRules(a.item);
  const modeText=panelOnly()?modeHint():avatar?'Можно включить и при 0 Ци':info.issues.length?'Частично · '+info.issues.join(' · '):'Механика · '+info.mechanism;
  tip.innerHTML=`<header><img src="${esc(talentKey(a)?a.img:a.item.img||a.img)}" alt=""><div><strong>${esc(label(a))}</strong><small>${esc(activation(a))}</small></div></header>${reason?`<div role="status" class="nf-tip-why ${disabled?'nf-tip-blocked':''}">${esc(reason)}</div>`:""}<div class="nf-tip-stats">${[a.labels?.range,...(a.labels?.damage??[]).map(d=>d.label||d.formula)].filter(Boolean).map(s=>`<span>${esc(s)}</span>`).join("")}</div><div class="nf-tip-description">${html}</div><footer><span>${esc(modeText)}</span><button type="button">Открыть в dnd5e</button>${game.user.isGM&&!panelOnly()?'<button type="button" data-automation>Автоматизация</button>':''}</footer>`;
  // Keep short numeric labels together without preventing long passages from wrapping.
  for (const span of tip.querySelectorAll(".nf-tip-description :is(strong,b)")) {
    const value = span.textContent.trim();
    if (value.length <= 20 && /^\d+(?:[.,]\d+)?(?:-\p{L}+)?(?:\s+\p{L}+){1,2}\.?$/u.test(value)) {
      span.classList.add("nf-tip-amount");
    }
  }
  tip.querySelector("button").onclick=()=>{hideTip();a.item.sheet.render(true);};
  tip.querySelector('[data-automation]')?.addEventListener('click',()=>{hideTip();configureAutomation(a.item).catch(e=>ui.notifications.warn(e.message));});
  tip.onpointerenter=()=>clearTimeout(timer);tip.onpointerleave=laterHide;
  tip.onfocusin=()=>clearTimeout(timer);tip.onfocusout=laterHide;
  document.body.append(tip);slot.querySelector("button").setAttribute("aria-describedby",tip.id);
  const r=slot.getBoundingClientRect(),t=tip.getBoundingClientRect();
  tip.style.left=`${Math.max(8,Math.min(innerWidth-t.width-8,r.left))}px`;
  tip.style.top=`${Math.max(8,r.top>t.height+12?r.top-t.height-8:Math.min(innerHeight-t.height-8,r.bottom+8))}px`;
}
function place(){
  if(!root||root.hidden)return;
  const p=prefs();root.style.setProperty("--nf-size",`${Math.max(32,Math.min(64,p.size))}px`);root.style.setProperty("--nf-columns",Math.max(4,Math.min(16,p.columns)));
  root.style.width = p.width > 0 ? `${p.width}px` : "";
  root.style.height = !collapsed && p.height > 0 ? `${p.height}px` : "";
  root.classList.toggle("nf-sized-y", !!root.style.height);
  const r=root.getBoundingClientRect();
  root.style.left=`${Math.max(8,Math.min(innerWidth-r.width-8,p.x??Math.max(74,(innerWidth-310-r.width)/2)))}px`;
  root.style.top=`${Math.max(8,Math.min(innerHeight-r.height-8,p.y??innerHeight-r.height-76))}px`;
}
function trackPointer(event, preview, commit) {
  if (event.button !== 0 || !event.isPrimary || dragging || prefs().locked) return;
  const handle = event.currentTarget, id = event.pointerId, startActor = actorKey;
  let moved = false;
  hideTip();
  event.preventDefault();
  handle.setPointerCapture(id);
  dragging = true;
  handle.classList.add("nf-adjusting");
  const listeners = new AbortController(), options = {signal: listeners.signal};
  function move(e) {
    if (e.pointerId !== id) return;
    const dx = e.clientX - event.clientX, dy = e.clientY - event.clientY;
    if (!moved && Math.max(Math.abs(dx), Math.abs(dy)) < 2) return;
    moved = true;
    preview(dx, dy);
  }
  async function finish(accepted) {
    listeners.abort();
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
    handle.classList.remove("nf-adjusting");
    dragging = false;
    try {
      if (accepted && moved && selectedActor()?.uuid === startActor) await commit();
    } catch (error) { ui.notifications.error("Не удалось сохранить расположение. " + error.message); }
    finally { renderPanel(); }
  }
  handle.addEventListener("pointermove", move, options);
  handle.addEventListener("pointerup", e => { if (e.pointerId === id) { move(e); void finish(true); } }, options);
  const cancel = e => { if (e.pointerId === id) void finish(false); };
  handle.addEventListener("pointercancel", cancel, options);
  handle.addEventListener("lostpointercapture", cancel, options);
  window.addEventListener("blur", () => void finish(false), options);
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") { consume(e); void finish(false); }
  }, {...options, capture:true});
}
function frameHandles() {
  return ["n","e","s","w","nw","ne","sw","se"].map(edge => edge === "se"
    ? '<button type="button" class="nf-edge" data-edge="se" aria-label="Размер панели" title="Потяните за угол или используйте стрелки"></button>'
    : `<span class="nf-edge" data-edge="${edge}" aria-hidden="true"></span>`).join("");
}
function bindGeometry(actor) {
  root.querySelector(".nf-grip").onpointerdown = e => {
    const r = root.getBoundingClientRect();
    trackPointer(e, (dx, dy) => {
      root.style.left = `${Math.max(8, Math.min(innerWidth-r.width-8, r.left+dx))}px`;
      root.style.top = `${Math.max(8, Math.min(innerHeight-r.height-8, r.top+dy))}px`;
    }, () => save({x:parseFloat(root.style.left), y:parseFloat(root.style.top)}));
  };
  for (const handle of root.querySelectorAll("[data-edge]")) {
    const frame = (r, dx, dy) => resizedFrame(r, handle.dataset.edge, dx, dy, {width:innerWidth, height:innerHeight});
    handle.onpointerdown = e => {
      const rect = root.getBoundingClientRect();
      let patch;
      trackPointer(e, (dx, dy) => {
        patch = frame(rect, dx, dy);
        root.style.left = `${patch.x}px`;
        root.style.top = `${patch.y}px`;
        if (patch.width != null) root.style.width = `${patch.width}px`;
        if (patch.height != null) {
          root.style.height = `${patch.height}px`;
          root.classList.add("nf-sized-y");
        }
        syncSpellScroll();
        syncDividers();
      }, () => save(patch));
    };
    handle.onkeydown = e => {
      const step = arrowStep(e);
      if (step) { consume(e); void save(frame(root.getBoundingClientRect(), ...step)); }
    };
  }
  for (const divider of root.querySelectorAll(".nf-divider")) {
    const split = () => {
      const elements = [...divider.parentElement.querySelectorAll("[data-section]")];
      const layout = readLayout(actor);
      const tracks = elements.map(el => ({id:el.dataset.section, width:el.getBoundingClientRect().width, weight:sectionWeight(layout, el.dataset.section)}));
      const index = elements.indexOf(divider.previousElementSibling);
      const minimum = Math.min(parseFloat(root.style.getPropertyValue("--nf-size")) + 12, innerWidth * .18);
      const weights = dx => splitSections(tracks, index, dx, minimum);
      const persist = next => updateLayout(actor, old => ({...old, sectionWeights:{...old.sectionWeights, ...next}}));
      return {elements, weights, persist};
    };
    divider.onpointerdown = e => {
      const {elements, weights, persist} = split();
      let next;
      trackPointer(e, dx => {
        next = weights(dx);
        for (const el of elements) el.style.flexGrow = next[el.dataset.section] * 100;
        syncSpellScroll();
        syncDividers();
      }, () => persist(next));
    };
    divider.onkeydown = e => {
      const step = arrowStep(e);
      if (!step?.[0] || prefs().locked) return;
      consume(e);
      const {weights, persist} = split();
      void persist(weights(step[0]));
    };
  }
}
function arrowStep(event) {
  const step = event.shiftKey ? 32 : 12;
  return {ArrowLeft:[-step,0], ArrowRight:[step,0], ArrowUp:[0,-step], ArrowDown:[0,step]}[event.key];
}
function syncDividers() {
  for (const handle of root?.querySelectorAll(".nf-divider") ?? []) {
    const left = handle.previousElementSibling.offsetWidth, right = handle.nextElementSibling.offsetWidth;
    if (left + right === 0) continue;
    const percent = Math.round(100 * left / (left + right));
    handle.setAttribute("aria-valuenow", String(percent));
    handle.setAttribute("aria-valuetext", `${sections[handle.previousElementSibling.dataset.section]} ${percent}%`);
  }
}
function actorActivities(actor) {
  return [...actor.items].filter(readySpell).flatMap(item => {
    if(item.getFlag(ID,'wandSpell')?.defenseStaff)return [];
    const activities = [...(item.system.activities ?? [])];
    if(!panelOnly()&&item.flags[ID]?.talent==='adept'&&!activities.some(a=>talentKey(a)==='avatar')){
      const avatar=avatarFor(item);
      if(avatar)activities.unshift(avatar);
    }
    if (!activities.length) return [];
    if(panelOnly())return activities.filter(a=>a.visible!==false&&!a.isRider&&talentKey(a)!=='avatar');
    const primary = primaryActivity(item);
    return activities.filter(a => ebonVisible(a) && armorerActivityVisible(a) && talentVisible(a) && a.visible !== false &&
      (a.flags?.[ID]?.independentActivity || !primary || a.id === primary.id));
  }).sort((a, b) => (a.item.sort - b.item.sort) || (a.sort - b.sort));
}
function usable(actor, activity) {
  if(panelOnly())return !!activity.canUse;
  if(staffRestriction(activity))return false;
  if(talentKey(activity)==='will')return talentUsable(activity);
  if(!talentUsable(activity))return false;
  const options = {
    attack: !!mechanism(activity.item).replaceAttack || (activity.type === "attack" && (activity.item.type === "weapon" || identifier(activity.item)==="unarmed-strike")),
    unarmed: identifier(activity.item) === "unarmed-strike", weapon: activity.item, activity, magic: magicAction(activity)
  };
  return activity.canUse && (canSpend(actor,panelCost(activity),options) ||
    (bonusDrink(activity) && activity.target?.affects?.type==="creature" && canSpend(actor,"action",options)));
}
const pendingStates = new Set(["queued","running","awaiting_rolls","awaiting_choice","waiting_stages","undoing","correcting"]);
function awaitingAction(actor) {
  return busy || isPicking() || !panelOnly()&&game.messages.some(m => m.getFlag(ID,"actorUuid") === actor.uuid && pendingStates.has(m.getFlag(ID,"state")));
}
function unavailable(actor, a, pending, conflict) {
  return pending || !usable(actor, a) || (!panelOnly() && conflict && support(a).automated);
}
async function activate(actor, a) {
  if (editing || selectedActor()?.uuid !== actor.uuid || !readySpell(a.item)) return;
  if (unavailable(actor, a, awaitingAction(actor), conflicts().length)) {
    const why=explainActivity(a,true,awaitingAction(actor));
    if(why)ui.notifications.info(esc(why));
    return;
  }
  if(panelOnly()){
    hideTip();busy=true;renderPanel();
    try{return await useNative(a.uuid)}
    catch(error){ui.notifications.warn(esc(error.message))}
    finally{busy=false;renderPanel()}
  }
  hideTip();
  const trigger = !a.flags?.[ID]?.independentActivity && automationProfile(a.item)?.trigger;
  if (trigger === "hit") return ui.notifications.info("Эта способность предлагается после попадания атакой.");
  if (trigger === "check") return ui.notifications.info("Эта кость предлагается при соответствующей проверке навыка или инициативы из листа персонажа.");
  busy = true;
  renderPanel();
  try {
    await useActivity(a.uuid, {rollMode, targeting:"pick"});
  } catch (error) {
    console.error("Native Flow", error);
    ui.notifications.warn(error.message);
  } finally {
    busy = false;
    renderPanel();
  }
}
function finishEditing() {
  editing = false;
  capture = null;
  replacement = null;
  dragged = null;
  draggedSection = null;
  editStatus = "";
  root?.classList.remove("nf-sheet-drag", "nf-drop-outside", "nf-drop-inside");
}
function outsidePanel(event) {
  const r = root.getBoundingClientRect();
  return event.clientX < r.left || event.clientX >= r.right || event.clientY < r.top || event.clientY >= r.bottom;
}

// Handle only drops of our own tile. Native sheets, the canvas and Foundry's hotbar
// must not also interpret dropping that tile outside as a document or a macro.
window.addEventListener("dragover", event => {
  if (!editing || !dragged || !event.dataTransfer.types.includes(tileDragType)) return;
  const outside = outsidePanel(event);
  root.classList.toggle("nf-drop-outside", outside);
  if (outside) {
    consume(event);
    event.dataTransfer.dropEffect = "move";
  }
}, true);
window.addEventListener("drop", event => {
  if (!editing || !dragged || event.dataTransfer.getData(tileDragType) !== dragged || !outsidePanel(event)) return;
  consume(event);
  const key = dragged, actor = selectedActor();
  dragged = null;
  root.classList.remove("nf-drop-outside");
  if (actor?.uuid !== actorKey) return renderPanel();
  capture = null;
  replacement = null;
  editStatus = "";
  void updateLayout(actor, layout => {
    const hidden = layout.hiddenActivities ?? [];
    return hidden.includes(key) ? layout : {...layout, hiddenActivities:[...hidden, key]};
  });
}, true);

// A sheet usually sits above the panel. Expose the drop target only during its drag.
window.addEventListener("dragstart", event => {
  if (editing && !root.contains(event.target) && event.target.closest?.("[data-item-id], [data-activity-id]")) {
    root.classList.add("nf-sheet-drag");
  }
}, true);
function clearDropHighlight() { root?.classList.remove("nf-sheet-drag", "nf-drop-outside", "nf-drop-inside"); }
window.addEventListener("dragend", clearDropHighlight, true);
window.addEventListener("drop", clearDropHighlight, true);
window.addEventListener("blur", clearDropHighlight);

function bindSheetDrop(actor, all) {
  const canReceive = event => editing && !dragged && !draggedSection && event.dataTransfer.types.includes("text/plain");
  root.ondragover = event => {
    if (!canReceive(event)) return;
    event.preventDefault();
    event.stopPropagation();
    root.classList.add("nf-drop-inside");
  };
  root.ondragleave = event => {
    if (!root.contains(event.relatedTarget)) root.classList.remove("nf-drop-inside");
  };
  root.ondrop = async event => {
    if (!canReceive(event) || selectedActor()?.uuid !== actor.uuid) return;
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (!["Item", "Activity"].includes(data?.type) || typeof data.uuid !== "string") return;
    consume(event);
    const matches = all.filter(a => (data.type === "Item" ? a.item.uuid : a.uuid) === data.uuid);
    if (!matches.length) {
      const item = [...actor.items].find(i => i.uuid === data.uuid || [...(i.system.activities ?? [])].some(a => a.uuid === data.uuid));
      editStatus = !item ? "Выберите способность из листа этого персонажа."
        : item.type === "spell" && !readySpell(item) ? "Сначала подготовьте это заклинание в листе."
        : "У этой записи нет отдельного действия для панели.";
      renderPanel();
      return;
    }
    const keys = new Set(matches.map(activityKey));
    const section = sectionOf(matches[0]);
    const target = event.target.closest(".nf-slot");
    const targetKey = target?.closest("[data-section]")?.dataset.section === section ? target.dataset.key : null;
    const available = matches.some(a => !prefs().hideUnavailable || usable(actor, a));
    if (group !== "all" && !matches.some(a => panelCost(a) === group)) group = "all";
    if (search && !matches.some(a => label(a).toLocaleLowerCase().includes(search.toLocaleLowerCase()))) search = "";
    if (section === "spells" && level !== "all" && !matches.some(a => spellLevel(a) === Number(level))) level = "all";
    capture = null;
    replacement = null;
    editStatus = available ? "" : "Способность добавлена. Сейчас включён фильтр «Скрыть недоступные».";
    await updateLayout(actor, layout => {
      const hidden = layout.hiddenActivities ?? [];
      const restoring = new Set(hidden.filter(key => keys.has(key)));
      let next = restoring.size ? {...layout, hiddenActivities:hidden.filter(key => !restoring.has(key))} : layout;
      if (targetKey && !keys.has(targetKey)) {
        const members = all.filter(a => sectionOf(a) === section);
        const previous = layout.order?.[section] ?? [];
        const order = [...new Set([...previous, ...orderedActivities(members, previous).map(activityKey)])];
        const insert = restoring.size ? restoring : keys;
        const rest = order.filter(key => !insert.has(key));
        const at = rest.indexOf(targetKey);
        if (at >= 0) {
          rest.splice(at, 0, ...order.filter(key => insert.has(key)));
          next = {...next, order:{...layout.order, [section]:rest}};
        }
      }
      return next;
    });
    if (!editing || selectedActor()?.uuid !== actor.uuid) return;
    renderPanel();
    const tile = root.querySelector(`.nf-slot[data-key="${CSS.escape(activityKey(matches[0]))}"]`);
    tile?.scrollIntoView({block:"nearest",inline:"nearest"});
  };
}
function renderLibrary(actor, all, visible, layout, pending, conflict, locked) {
  const byActivity = new Map(Object.entries(layout.shortcuts ?? {}).map(([chord, key]) => [key, chord]));
  function tile(a) {
    const key = activityKey(a), chord = byActivity.get(key), name = label(a);
    const blocked = unavailable(actor, a, pending, conflict);
    const automatic = !panelOnly()&&support(a).automated;
    const staff=staffCast(a);
    const avatar = !panelOnly()&&talentKey(a)==='avatar';
    const cost = panelCost(a);
    const mark = bonusStrike(a,cost) ? "Б" : avatar ? avatarStatus(actor).mark : staff ? `${staff.charges} зар.` : !panelOnly()&&talentCost(a) ? `${talentCost(a)} Ци` : a.item.type === "spell" ? levels[spellLevel(a)] : automatic ? "" : "↗";
    const title = chord ? `${name} (${shortcutLabel(chord)})` : name;
    return `<div class="nf-slot" data-activity="${esc(a.uuid)}" data-key="${esc(key)}" draggable="${editing}">
      <button type="button" class="nf-use nf-${esc(cost)} ${automatic ? "nf-auto" : "nf-native"}${avatar&&!blocked&&!editing?' nf-avatar-ready':''}" data-uuid="${esc(a.uuid)}" aria-label="${esc(title)}"
        ${editing ? `aria-pressed="${capture === key}" title="${esc(title)}"` : blocked ? 'aria-disabled="true"' : ""}>
        <img src="${esc(staff||talentKey(a)?a.img:a.item.img || a.img)}" draggable="false" alt="">${chord ? `<kbd>${esc(shortcutLabel(chord))}</kbd>` : ""}${mark ? `<span class="nf-slot-mark" aria-hidden="true">${esc(mark)}</span>` : ""}
      </button></div>`;
  }
  const spellLevels = new Set(all.filter(a => a.item.type === "spell").map(spellLevel));
  if (level !== "all" && !spellLevels.has(Number(level))) level = "all";
  function filterBar() {
    const values = ["all", ...[...spellLevels].sort((a, b) => a - b).map(String)];
    return `<nav class="nf-levels" aria-label="Уровень заклинаний">${values.map(value => {
      const name = value === "all" ? "Все уровни" : value === "0" ? "Заговоры" : `Заклинания ${value}-го уровня`;
      return `<button type="button" data-level="${value}" aria-label="${name}" title="${name}" aria-pressed="${level === value}">${value === "all" ? "Все" : levels[Number(value)]}</button>`;
    }).join("")}</nav><span class="nf-list-arrows" hidden><button type="button" data-scroll="-1" title="Прокрутить заклинания вверх" aria-label="Прокрутить заклинания вверх"><i class="fa-solid fa-chevron-up"></i></button><button type="button" data-scroll="1" title="Прокрутить заклинания вниз" aria-label="Прокрутить заклинания вниз"><i class="fa-solid fa-chevron-down"></i></button></span>`;
  }
  const parts = [];
  let previous;
  for (const id of sectionOrder(layout)) {
    const title = sections[id];
    const spells = id === "spells";
    const entries = visible.filter(a => sectionOf(a) === id);
    if (!entries.length && !(spells && spellLevels.size)) continue;
    const items = orderedActivities(entries, layout.order?.[id]).filter(a => !spells || level === "all" || spellLevel(a) === Number(level));
    if (previous) {
      const dividerLabel = `Ширина разделов ${sections[previous]} и ${title}`;
      parts.push(`<div class="nf-divider" data-divider="${previous}-${id}" role="separator" aria-orientation="vertical" aria-label="${dividerLabel}" aria-valuemin="0" aria-valuemax="100" aria-disabled="${locked}" tabindex="${locked ? -1 : 0}" title="${locked ? "Панель закреплена" : "Потяните, чтобы изменить ширину разделов"}"></div>`);
    }
    const heading = editing && !locked
      ? `<button type="button" draggable="true" class="nf-section-grip" aria-label="Переместить раздел ${title}" title="Перетащите раздел или используйте стрелки"><i class="fa-solid fa-grip-vertical"></i> ${title}</button>`
      : title;
    parts.push(`<section data-section="${id}" class="nf-section nf-${id}" style="flex-grow:${sectionWeight(layout, id) * 100}" aria-label="${title}"><div class="nf-section-head"><h3>${heading}</h3>${spells ? filterBar() : ""}</div>
      <div class="nf-activities" data-list="${id}" tabindex="0" aria-label="${title}">${items.map(tile).join("") || '<span class="nf-empty">Нет подходящих заклинаний</span>'}</div></section>`);
    previous = id;
  }
  const empty = editing ? "Перетащите сюда способность из листа." : "Нет подходящих способностей";
  return `<div class="nf-library">${parts.join("") || `<span class="nf-empty">${empty}</span>`}</div>`;
}
function bindSectionOrder(actor) {
  const blocks = [...root.querySelectorAll("[data-section]")];
  const reorder = (from, to) => updateLayout(actor, layout => ({
    ...layout, sectionOrder: moveActivity(sectionOrder(layout), from, to)
  }));
  for (const [index, block] of blocks.entries()) {
    const grip = block.querySelector(".nf-section-grip"), id = block.dataset.section;
    if (!grip) continue;
    grip.ondragstart = e => {
      draggedSection = id;
      e.dataTransfer.setData("text/x-native-flow-section", id);
      e.dataTransfer.effectAllowed = "move";
      block.classList.add("nf-moving-section");
    };
    block.ondragover = e => {
      if (!draggedSection || draggedSection === id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      block.classList.add("nf-drop-section");
    };
    block.ondragleave = e => { if (!block.contains(e.relatedTarget)) block.classList.remove("nf-drop-section"); };
    block.ondrop = e => {
      if (!draggedSection || draggedSection === id || e.dataTransfer.getData("text/x-native-flow-section") !== draggedSection) return;
      e.preventDefault();
      const from = draggedSection;
      draggedSection = null;
      void reorder(from, id);
    };
    grip.ondragend = () => { draggedSection = null; renderPanel(); };
    grip.onkeydown = e => {
      if (!["ArrowLeft","ArrowRight"].includes(e.key)) return;
      consume(e);
      const neighbor = blocks[index + (e.key === "ArrowLeft" ? -1 : 1)];
      if (neighbor) void reorder(id, neighbor.dataset.section);
    };
  }
}
function syncSpellScroll() {
  const list = root?.querySelector('[data-list="spells"]');
  const arrows = root?.querySelector(".nf-list-arrows");
  if (!list || !arrows) return;
  const limit = list.scrollHeight - list.clientHeight;
  arrows.hidden = limit < 2;
  arrows.firstElementChild.disabled = list.scrollTop <= 1;
  arrows.lastElementChild.disabled = list.scrollTop >= limit - 1;
}
function focusKey(key) {
  if(key.startsWith("common:")){root?.querySelector(`button[data-common-key="${CSS.escape(key)}"]`)?.focus({preventScroll:true});return;}
  root?.querySelector(`.nf-slot[data-key="${CSS.escape(key)}"] button`)?.focus({preventScroll:true});
}
function bindLibrary(actor, all) {
  const entries = new Map(all.map(a => [activityKey(a), a]));
  root.querySelector(".nf-library")?.addEventListener("wheel", e => e.stopPropagation(), {passive:true});
  const spellList = root.querySelector('[data-list="spells"]');
  spellList?.addEventListener("scroll", syncSpellScroll, {passive:true});
  for (const arrow of root.querySelectorAll("[data-scroll]")) arrow.onclick = () => {
    const row = spellList.querySelector(".nf-slot")?.offsetHeight ?? 0;
    const gap = parseFloat(getComputedStyle(spellList).rowGap) || 0;
    spellList.scrollBy(0, Number(arrow.dataset.scroll) * (row + gap));
    syncSpellScroll();
  };
  for (const filter of root.querySelectorAll("[data-level]")) filter.onclick = () => {
    level = filter.dataset.level;
    capture = null;
    editStatus = "";
    hideTip();
    renderPanel();
  };
  function move(source, target) {
    const a = entries.get(source), b = entries.get(target);
    if (!a || !b || source === target || sectionOf(a) !== sectionOf(b) || selectedActor()?.uuid !== actor.uuid) return;
    const section = sectionOf(a);
    const members = all.filter(value => sectionOf(value) === section);
    editStatus = "";
    capture = null;
    return updateLayout(actor, layout => {
      const previous = layout.order?.[section] ?? [];
      const keys = new Set([...previous, ...orderedActivities(members, previous).map(activityKey)]);
      return {...layout, order: {...layout.order, [section]: moveActivity([...keys], source, target)}};
    });
  }
  for (const slot of root.querySelectorAll(".nf-slot")) {
    const key = slot.dataset.key, a = entries.get(key), button = slot.querySelector("button");
    slot.oncontextmenu = e => { e.preventDefault(); hideTip(); if (!editing) a.item.sheet.render(true); };
    if (!editing) {
      slot.onpointerenter = () => { clearTimeout(timer); timer = setTimeout(() => showTip(a, slot), 240); };
      slot.onpointerleave = laterHide;
      button.onfocus = () => showTip(a, slot);
      button.onblur = laterHide;
      button.onclick = () => activate(actor, a);
      continue;
    }
    button.onclick = () => { capture = key; replacement = null; editStatus = ""; renderPanel(); focusKey(key); };
    slot.ondragstart = e => {
      dragged = key;
      capture = null;
      editStatus = "";
      hideTip();
      e.dataTransfer.setData(tileDragType, key);
      e.dataTransfer.effectAllowed = "move";
      slot.classList.add("nf-dragging");
    };
    slot.ondragover = e => {
      if (!entries.has(dragged) || dragged === key || sectionOf(entries.get(dragged)) !== sectionOf(a)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      slot.classList.add("nf-drop");
    };
    slot.ondragleave = e => { if (!slot.contains(e.relatedTarget)) slot.classList.remove("nf-drop"); };
    slot.ondrop = e => {
      if (!dragged || e.dataTransfer.getData(tileDragType) !== dragged) return;
      e.preventDefault();
      const source = dragged;
      dragged = null;
      move(source, key);
    };
    slot.ondragend = () => { dragged = null; renderPanel(); };
    button.onkeydown = e => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      const neighbor = e.key === "ArrowLeft" ? slot.previousElementSibling : slot.nextElementSibling;
      e.preventDefault();
      e.stopPropagation();
      if (neighbor?.dataset.key) move(key, neighbor.dataset.key)?.then(() => focusKey(key));
    };
  }
}
function commonEntries(actor,known) {
  if(panelOnly())return [];
  if(proxySource(actor))return [];
  const contextual = {
    mount:()=>mountAvailable(actor),wake:()=>sleepingNearby(actor).length,
    reveal:()=>actor.effects.some(e=>e.active&&e.getFlag(ID,"recipe")?.hidden),
    "redirect-wind":()=>actor.effects.some(e=>e.active&&e.getFlag(ID,"recipe")?.area?.kind==="gust"),
    escape:()=>actor.effects.some(e=>e.active&&e.getFlag(ID,"recipe")?.grapple),
    "break-effect":()=>breakableEffects(actor).length>0
  };
  const bonus=bonusCommonKinds(actor);
  const entries=[];
  for(const entry of COMMON_ACTIONS){
    if(contextual[entry.id]&&!contextual[entry.id]())continue;
    entries.push({...entry,key:"common:"+entry.id,cost:commonCost(actor,entry.id,"action")});
    if(bonus.has(entry.id))entries.push({...entry,key:"common:bonus:"+entry.id,cost:"bonus",name:entry.name+" · Б",hint:"Хитрое действие · "+entry.hint});
  }
  for(const a of known){
    if(!["step-of-the-wind","patient-defense","monks-focus"].includes(identifier(a.item)))continue;
    const grant=activityProfile(a).grant;
    if(!grant?.dash&&!grant?.disengage&&!grant?.dodge)continue;
    const kinds=[...(grant.dash?["dash"]:[]),...(grant.disengage?["disengage"]:[]),...(grant.dodge?["dodge"]:[])];
    const short=kinds.map(k=>COMMON_ACTIONS.find(entry=>entry.id===k).name).join(" + ");
    const paid=a.consumption.targets.some(t=>t.type==="itemUses"&&Number(t.value)>0);
    entries.push({key:"common:"+activityKey(a),id:kinds[0],activity:a,cost:panelCost(a),name:short+(paid?(identifier(a.item)==="monks-focus"?" · дух":" · ци"):" · Б"),
      icon:COMMON_ACTIONS.find(entry=>entry.id===kinds[0]).icon,hint:label(a)});
  }
  return entries;
}
function blockedCommon(actor,entry,pending){
  if(pending)return true;
  if(entry.activity)return !usable(actor,entry.activity);
  if(entry.id==="mount")return !mountReady(actor);
  return entry.id!=="prone"&&!canSpend(actor,entry.cost,commonBudget(entry.id==="disengage-hb"?"disengage":entry.id));
}
function runCommon(actor,entry){
  if(editing||!entry||blockedCommon(actor,entry,awaitingAction(actor)))return;
  if(entry.activity)return activate(actor,entry.activity);
  return commonAction(actor.uuid,entry.id,{payment:entry.cost}).catch(e=>ui.notifications.warn(e.message));
}
function commonBar(actor,entries,layout,pending){
  const shortcuts=new Map(Object.entries(layout.shortcuts??{}).map(([chord,key])=>[key,chord]));
  const buttons=entries.map(entry=>{
    const why=!editing&&blockedCommon(actor,entry,pending)?(pending?"Завершите текущее действие.":entry.activity?explainActivity(entry.activity,true,pending):entry.id==="mount"?"Нет доступного ездового животного.":costHint(actor,entry.cost)):"";
    const key=esc(entry.key),hidden=layout.hiddenActivities?.includes(entry.key),chord=shortcuts.get(entry.key);
    const toggle=editing?`<input type="checkbox" data-show-common="${key}" aria-label="Показывать: ${esc(entry.name)}" title="Показывать на панели" ${hidden?"":"checked"}>`:"";
    return `<span class="nf-common-entry" data-entry="${key}" draggable="${editing}">${toggle}<button type="button" data-common="${esc(entry.id)}" data-common-key="${key}" title="${esc(entry.name+" — "+(why||entry.hint))}" aria-label="${esc(entry.name)}" ${editing?`aria-pressed="${capture===entry.key}"`:blockedCommon(actor,entry,pending)?"disabled":""}><i class="fa-solid ${entry.icon}"></i><span>${esc(entry.name)}</span>${chord?`<kbd>${esc(shortcutLabel(chord))}</kbd>`:""}</button></span>`;
  }).join("");
  const budget=economy(actor);
  const tracked=tracksCost(actor,'all'),token=canvas.tokens.controlled[0]?.document;
  const tip="Учитывать действия, бонусные действия, реакции и перемещение";
  const arrow=game.user.isGM&&token?`<button type="button" data-rewind title="Отменить последнее перемещение" aria-label="Отменить последнее перемещение" ${canRewind(token)?'':'disabled'}><i class="fa-solid fa-arrow-rotate-left"></i></button>`:"";
  const counters=combatFor(actor)?`<label title="${tip}"><input type="checkbox" data-track="all" aria-label="${tip}" ${tracked?"checked":""}></label><span>Д ${tracked?Number(!budget.action)+budget.extraActions.length:"∞"} · Б ${tracked?(budget.bonus?"—":"●"):"∞"} · Р ${tracked?(budget.reaction?"—":"●"):"∞"} · ${tracked?remainingMovement(actor):"∞"} ${esc(canvas.scene.grid.units)}</span>${arrow}`:"";
  return `<div class="nf-common-actions">${buttons}${counters?`<small class="nf-budget">${counters}</small>`:""}</div>`;
}
function bindCommon(actor,entries){
  const byKey=new Map(entries.map(entry=>[entry.key,entry]));
  const arrow=root.querySelector('[data-rewind]');
  if(arrow)arrow.onclick=()=>rewindMovement(canvas.tokens.controlled[0]?.document).catch(e=>ui.notifications.warn(e.message));
  for(const box of root.querySelectorAll("[data-track]"))box.onchange=async()=>{
    try{await actor.update({[`flags.${ID}.economyTracking.${box.dataset.track}`]:box.checked});}
    catch(error){ui.notifications.warn(error.message);renderPanel();}
  };
  function reorder(source,target){
    if(!byKey.has(source)||!byKey.has(target)||source===target)return;
    updateLayout(actor,layout=>{
      const order=[...new Set([...(layout.commonOrder??[]),...byKey.keys()])];
      return {...layout,commonOrder:moveActivity(order,source,target)};
    });
  }
  for(const row of root.querySelectorAll("[data-entry]")){
    const key=row.dataset.entry,button=row.querySelector("button");
    if(!editing){button.onclick=()=>runCommon(actor,byKey.get(key));continue;}
    row.querySelector("input").onchange=e=>{const show=e.target.checked;updateLayout(actor,layout=>{
      const hidden=new Set(layout.hiddenActivities??[]);if(show)hidden.delete(key);else hidden.add(key);
      return {...layout,hiddenActivities:[...hidden]};
    });};
    button.onclick=()=>{capture=key;replacement=null;editStatus="";renderPanel();focusKey(key);};
    row.ondragstart=e=>{dragged=key;capture=null;e.dataTransfer.setData(tileDragType,key);e.dataTransfer.effectAllowed="move";};
    row.ondragover=e=>{if(byKey.has(dragged))e.preventDefault();};
    row.ondrop=e=>{if(!byKey.has(dragged))return;e.preventDefault();reorder(dragged,key);dragged=null;};
    row.ondragend=()=>{dragged=null;renderPanel();};
  }
}
export function togglePanel(){collapsed=!collapsed;if(collapsed)finishEditing();hideTip();renderPanel();}
export function openPanel(){collapsed=false;renderPanel();}
export function removePanel(){hideTip();finishEditing();root?.remove();root=null;actorKey=null;}
export function renderPanel(){
  if(!game.ready||dragging||dragged||draggedSection)return;
  if(!game.settings.get(ID,"showPanel"))return removePanel();
  const actor=selectedActor();
  if(!root){root=document.createElement("section");root.id="native-flow-panel";root.setAttribute("aria-label","Способности персонажа");document.body.append(root);}
  root.hidden=!actor;if(!actor){hideTip();finishEditing();actorKey=null;return;}
  const sameActor = actorKey === actor.uuid;
  if(!sameActor){actorKey=actor.uuid;collapsed=false;group="all";search="";level="all";finishEditing();hideTip();}
  const scrolls = new Map([...root.querySelectorAll("[data-list]")].map(el => [el.dataset.list, el.scrollTop]));
  const oldView = root.dataset.view, oldLevel = root.dataset.level;
  const oldFocus = sameActor && root.contains(document.activeElement) ? document.activeElement : null;
  const scrollLeft = [...root.querySelectorAll(".nf-tabs,.nf-resources,.nf-effects")].map(el => [el.className, el.scrollLeft]);
  const p=prefs(), known=actorActivities(actor), layout=readLayout(actor);
  const hidden = new Set(layout.hiddenActivities ?? []);
  const all = known.filter(a => !hidden.has(activityKey(a)));
  const common=commonEntries(actor,known),order=new Map((layout.commonOrder??[]).map((key,index)=>[key,index]));
  const visibleCommon=common.filter(entry=>editing||!hidden.has(entry.key)).sort((a,b)=>(order.get(a.key)??Infinity)-(order.get(b.key)??Infinity));
  const groups=[...new Set([...all.map(a=>panelCost(a)),...visibleCommon.map(entry=>entry.cost)])];if(group!=="all"&&!groups.includes(group))group="all";
  const activities=all.filter(a=>(group==="all"||panelCost(a)===group)&&label(a).toLocaleLowerCase().includes(search.toLocaleLowerCase())&&(!p.hideUnavailable||usable(actor,a)));
  const hp=actor.system.attributes.hp,pending=awaitingAction(actor),conflict=panelOnly()?false:conflictWarning();
  const recordedActivity=capture&&all.find(a=>activityKey(a)===capture);
  const recording = recordedActivity?label(recordedActivity):common.find(entry=>entry.key===capture)?.name;
  if (!recording) capture = null;
  const pools = Object.entries(actor.system.spells ?? {}).filter(([, pool]) => pool.max > 0);
  const resources = [...actor.items].filter(i => Number(i.system.uses?.max) > 0).map(item => ({
    label: resourceLabel(item), title: item.name, uses: item.system.uses
  }));
  const meter=adeptMeter(actor);if(meter)resources.unshift(meter);
  const ward = actor.getFlag(ID, "arcaneWard");
  if (ward?.active) resources.push({label: "Магическая защита", uses: ward});
  const proxy = proxySource(actor);
  const actions=visibleCommon.filter(entry=>(group==="all"||entry.cost===group)&&
    (editing||!p.hideUnavailable||!blockedCommon(actor,entry,pending)));
  const options = (values, chosen, suffix="") => values.map(n => `<option value="${n}" ${chosen === n ? "selected" : ""}>${n}${suffix}</option>`).join("");
  root.classList.toggle("nf-collapsed", collapsed);
  root.classList.toggle("nf-locked", p.locked);
  root.classList.toggle("nf-editing", editing);
  root.innerHTML = `<header class="nf-header">
    <button type="button" class="nf-grip" title="${p.locked ? "Позиция закреплена" : "Перетащить панель"}" aria-label="Перетащить панель"><i class="fa-solid fa-grip-vertical"></i></button>
    <button type="button" class="nf-sheet" title="Открыть лист персонажа"><img src="${esc(actor.img)}" alt=""><span><strong>${esc(actor.name)}</strong><small>${proxy ? `Эффект · ход ${esc(proxy.actor.name)}` : hp ? `${hp.value} / ${hp.max} HP` : ""}${hp?.temp ? ` · +${hp.temp}` : ""}</small></span></button>
    <div class="nf-resources">${collapsed ? "" : `${pools.length ? `<span class="nf-pools"><small>Ячейки</small>${pools.map(([id, pool]) => {
      const n = /^spell([1-9])$/.exec(id)?.[1];
      return `<b title="${esc(pool.label)}">${esc(n ? levels[n] : pool.label)} <em>${pool.value}/${pool.max}</em></b>`;
    }).join("")}</span>` : ""}${resources.map(({label, title = label, uses}) => {
      const count = esc(uses.meter??`${uses.value}/${uses.max}`);
      return `<span class="nf-pool" title="${esc(title)} ${count}">${esc(label)} ${count}</span>`;
    }).join("")}`}</div>
    <button type="button" data-coverage class="nf-audit" aria-label="Проверить персонажа" title="Проверить персонажа"><i class="fa-solid fa-clipboard-check"></i></button>
    <button type="button" class="nf-search-toggle" aria-label="Поиск" title="Поиск"><i class="fa-solid fa-magnifying-glass"></i></button>
    <button type="button" class="nf-edit-toggle" aria-pressed="${editing}" title="Редактировать панель способностей"><i class="fa-solid fa-pen"></i> ${editing ? "Готово" : "Редактирование"}</button>
    <button type="button" class="nf-settings-toggle" aria-label="Настройки панели" title="Настройки панели" aria-expanded="${settingsOpen}"><i class="fa-solid fa-sliders"></i></button>
    <button type="button" class="nf-collapse" aria-label="${collapsed ? "Развернуть" : "Свернуть"}" title="${collapsed ? "Развернуть" : "Свернуть"}"><i class="fa-solid fa-chevron-${collapsed ? "up" : "down"}"></i></button></header>
    ${settingsOpen ? `<form class="nf-settings"><label>Иконки <select name="size">${options([32,40,44,52,64], p.size, " px")}</select></label><label>Колонки <select name="columns">${options([4,6,8,10,12,16], p.columns)}</select></label><label><input type="checkbox" name="locked" ${p.locked ? "checked" : ""}>Закрепить</label><label><input type="checkbox" name="hideUnavailable" ${p.hideUnavailable ? "checked" : ""}>Скрыть недоступные</label><button type="button" data-reset>Сбросить расположение</button><label><input type="checkbox" name="showEffects" ${p.showEffects?"checked":""}>Эффекты</label></form>` : ""}
    ${collapsed ? "" : `${searchOpen ? `<div class="nf-search-row"><input type="search" class="nf-search" aria-label="Поиск способности" placeholder="Найти способность…" value="${esc(search)}"></div>` : ""}
    ${p.showEffects?effectStrip(actor):""}
    <div class="nf-toolbar"><nav class="nf-tabs" aria-label="Тип действия"><button type="button" data-group="all" class="${group === "all" ? "active" : ""}">Все</button>${groups.map(g=>`<button type="button" data-group="${esc(g)}" class="${group === g ? "active" : ""}">${esc(game.i18n.localize(CONFIG.DND5E.activityActivationTypes[g]?.label ?? g ?? "Особое"))}</button>`).join("")}</nav><select class="nf-roll-mode" aria-label="Режим броска атаки"><option value="0" ${!rollMode ? "selected" : ""}>Обычный</option><option value="1" ${rollMode === 1 ? "selected" : ""}>Преимущество</option><option value="-1" ${rollMode === -1 ? "selected" : ""}>Помеха</option></select></div>
    ${renderLibrary(actor, all, activities, layout, pending, conflict, p.locked)}
    ${editing ? `<div class="nf-edit-hint" role="status"><span>${editStatus ? esc(editStatus) : recording ? `<strong>${esc(recording)}</strong> · Нажмите букву или цифру, можно с Shift. Delete снимает привязку, Esc отменяет.` : "Перетащите для перестановки, вынесите за край для скрытия. Щелчок назначает клавишу. Нижние кнопки можно вернуть галочкой, остальные — из листа."}</span><span class="nf-removal-hint">Отпустите, чтобы убрать с панели.</span></div>` : ""}
    ${panelOnly()?`<footer class="nf-footer nf-passive" title="${esc(modeHint())}"><i class="fa-solid fa-link"></i> Только панель · действия через dnd5e</footer>`:commonBar(actor,actions,layout,pending)}
    ${conflict || pending ? `<footer class="nf-footer">${conflict ? esc(conflict) : isPicking() ? "Выбор на карте · Esc — отменить" : "Выполняется действие…"}</footer>` : ""}${p.locked ? "" : frameHandles()}`}`;
  if(!panelOnly())bindCommon(actor,common);
  bindEffects(root,actor);
  const audit=root.querySelector('[data-coverage]');
  markIssues(actor,audit);
  audit?.addEventListener('click',()=>inspectActor(actor));
  bindGeometry(actor); bindSectionOrder(actor);
  root.querySelector(".nf-collapse").onclick=togglePanel;root.querySelector(".nf-sheet").onclick=()=>actor.sheet.render(true);
  root.querySelector(".nf-settings-toggle").onclick=()=>{settingsOpen=!settingsOpen;hideTip();renderPanel();};
  root.querySelector(".nf-search-toggle").onclick=()=>{searchOpen=!searchOpen;collapsed=false;if(!searchOpen)search="";renderPanel();root.querySelector(".nf-search")?.focus();};
  root.querySelector(".nf-settings")?.addEventListener("submit",e=>e.preventDefault());
  root.querySelectorAll(".nf-settings select,.nf-settings input").forEach(e=>e.onchange=()=>save({[e.name]:e.type==="checkbox"?e.checked:Number(e.value), ...(e.name==="columns"?{width:null}:{})}));
  root.querySelector("[data-reset]")?.addEventListener("click", async () => {
    await save(defaults);
    if (layout.sectionOrder || layout.sectionWeights) await updateLayout(actor, ({sectionOrder, sectionWeights, ...other}) => other);
  });
  root.querySelector(".nf-roll-mode")?.addEventListener("change",e=>{rollMode=Number(e.target.value);});
  root.querySelector(".nf-search")?.addEventListener("input",e=>{search=e.target.value;renderPanel();root.querySelector(".nf-search").focus();});
  root.querySelectorAll("[data-group]").forEach(b=>b.onclick=()=>{group=b.dataset.group;hideTip();renderPanel();});
  root.querySelector(".nf-edit-toggle").onclick = () => {
    hideTip();
    if (editing) finishEditing();
    else { collapsed = false; editing = true; }
    renderPanel();
  };
  if(panelOnly())root.querySelector(".nf-roll-mode")?.remove();
  bindLibrary(actor, known);
  bindSheetDrop(actor, known);
  place();
  const viewKey = JSON.stringify([group, search]);
  if (sameActor && oldView === viewKey) {
    for (const el of root.querySelectorAll("[data-list]")) {
      if (el.dataset.list !== "spells" || oldLevel === level) el.scrollTop = scrolls.get(el.dataset.list) ?? 0;
    }
  }
  root.dataset.view = viewKey;
  root.dataset.level = level;
  syncSpellScroll();
  syncDividers();
  if (sameActor) for (const [name, left] of scrollLeft) {
    const el = root.querySelector("." + name);
    if (el) el.scrollLeft = left;
  }
  if (oldFocus?.matches(".nf-use")) focusKey(oldFocus.closest(".nf-slot").dataset.key);
  else if (oldFocus?.matches(".nf-search")) {
    const input = root.querySelector(".nf-search");
    input?.focus({preventScroll:true});
    input?.setSelectionRange(oldFocus.selectionStart, oldFocus.selectionEnd);
  } else if (oldFocus?.matches("[data-level]")) {
    root.querySelector(`[data-level="${CSS.escape(oldFocus.dataset.level)}"]`)?.focus({preventScroll:true});
  } else if (oldFocus?.matches(".nf-edit-toggle")) root.querySelector(".nf-edit-toggle").focus({preventScroll:true});
  else if (oldFocus?.matches(".nf-section-grip")) root.querySelector(`[data-section="${oldFocus.closest("[data-section]").dataset.section}"] .nf-section-grip`)?.focus({preventScroll:true});
  else if (oldFocus?.matches("[data-divider]")) root.querySelector(`[data-divider="${oldFocus.dataset.divider}"]`)?.focus({preventScroll:true});
  else if (oldFocus?.matches("[data-edge]")) root.querySelector(`[data-edge="${oldFocus.dataset.edge}"]`)?.focus({preventScroll:true});
}
window.addEventListener("resize",()=>{if(dragging)return;hideTip();place();syncSpellScroll();syncDividers();});
function consume(event) {
  event.preventDefault();
  event.stopImmediatePropagation();
}
function handleShortcut(event) {
  if (held.has(event.code) && event.repeat) return consume(event);
  if (event.isComposing || !game.ready || !root || root.hidden || collapsed || dragging || draggedSection) return;
  const path = event.composedPath();
  if (path.some(el => el instanceof Element && (
    el.isContentEditable || el.matches("input, textarea, select, [role=textbox], [data-keyboard-focus=true], [data-keyboard-focus='']") ||
    (!root.contains(el) && el.matches(".application, .app, #sidebar, #interface-popouts"))
  ))) return;
  if (document.querySelector("dialog:modal, dialog.dialog[open], [aria-modal=true]:not([hidden]), #native-flow-choice")) return;
  const actor = selectedActor();
  if (!actor || actor.uuid !== actorKey) return;
  const chord = shortcutFromEvent(event);
  if (editing) {
    if (!capture || !root.contains(document.activeElement) || event.ctrlKey || event.altKey || event.metaKey) return;
    const cancel = event.key === "Escape", clear = ["Backspace","Delete"].includes(event.key);
    if (!cancel && !clear && !chord) return;
    consume(event);
    held.add(event.code);
    if (event.repeat) return;
    const key = capture;
    if (cancel) {
      capture = null;
      replacement = null;
      editStatus = "";
      renderPanel();
      return;
    }
    const shortcuts = readLayout(actor).shortcuts ?? {};
    const previous = chord && shortcuts[chord];
    const confirm = `${actorKey}/${key}/${chord}/${previous}`;
    if (previous && previous !== key && replacement !== confirm) {
      replacement = confirm;
      const [itemId, activityId] = previous.split(":");
      const previousActivity = actor.items.get(itemId)?.system.activities?.get(activityId);
      editStatus = `Клавиша ${shortcutLabel(chord)} уже назначена${previousActivity ? " на «" + label(previousActivity) + "»" : ""}. Нажмите её ещё раз, чтобы перенести.`;
      renderPanel();
      return;
    }
    capture = null;
    replacement = null;
    updateLayout(actor, layout => {
      if (editing && actorKey === actor.uuid) editStatus = clear ? "Привязка снята." : `Назначена клавиша ${shortcutLabel(chord)}.`;
      return {...layout, shortcuts: bindShortcut(layout.shortcuts ?? {}, key, chord)};
    }).then(() => { if (actorKey === actor.uuid) renderPanel(); });
    return;
  }
  if (!chord) return;
  const layout = readLayout(actor), key = layout.shortcuts?.[chord];
  if (!key || layout.hiddenActivities?.includes(key)) return;
  if(key.startsWith("common:")){
    const entry=commonEntries(actor,actorActivities(actor)).find(e=>e.key===key);if(!entry)return;
    consume(event);held.add(event.code);if(!event.repeat&&!isPicking())void runCommon(actor,entry);return;
  }
  const a = actorActivities(actor).find(value => activityKey(value) === key);
  if (!a) return;
  consume(event);
  held.add(event.code);
  if (!event.repeat && !document.getElementById("native-flow-targeting")) void activate(actor, a);
}
window.addEventListener("keydown", handleShortcut, true);
window.addEventListener("keyup", event => { if (held.delete(event.code)) consume(event); }, true);
window.addEventListener("blur", () => held.clear());
window.addEventListener("keydown",e=>{if(e.key==="Escape"&&tip){hideTip();e.preventDefault();e.stopImmediatePropagation();}},true);



