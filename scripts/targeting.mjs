import { ID, escapeHTML } from "./rules.mjs";

import {projectileCount} from './facade.mjs';
import {validateAreaRange} from './conditions.mjs';
import {identifier} from './library.mjs';
import {areaRule,areaPlacementActivity} from './areas.mjs';
let active = false;
export const isPicking = () => active;
/** One voluntary straight movement, chosen by the creature's controller. */
export async function pickManeuverDestination({token:uuid,maximum,vertical=false,pointOnly=false,label}){
 const token=fromUuidSync(uuid);if(!token?.actor?.isOwner)return null;
 const view=canvas.app.canvas??canvas.app.view;
 return new Promise(resolve=>{
  const names=['pointerdown','pointerup','mousedown','mouseup','click','dblclick','contextmenu'];let finished=false;
  const finish=value=>{if(finished)return;finished=true;for(const n of names)window.removeEventListener(n,intercept,true);window.removeEventListener('keydown',key,true);Hooks.off('canvasTearDown',sceneHook);element.remove();resolve(value);};
  const element=prompt(label??`${token.name} — выберите точку перемещения (до ${maximum} ${canvas.scene.grid.units})`,{cancel:()=>finish(null)});
  let elevationInput;if(vertical){const label=document.createElement('label');label.textContent='Высота ('+canvas.scene.grid.units+') ';elevationInput=document.createElement('input');elevationInput.type='number';elevationInput.step='any';elevationInput.value=String(token.elevation);label.append(elevationInput);element.append(label);}
  const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(null);}};
  const intercept=e=>{
   if(e.target!==view)return;e.preventDefault();e.stopImmediatePropagation();if(e.type==='contextmenu')return finish(null);if(e.type!=='pointerup'||e.button!==0)return;
   const screen=new PIXI.Point();canvas.app.renderer.events.mapPositionToPoint(screen,e.clientX,e.clientY);const p=canvas.stage.worldTransform.applyInverse(screen);
   const point=pointOnly?{x:p.x,y:p.y}:token.object.getSnappedPosition({x:p.x-token.object.w/2,y:p.y-token.object.h/2});finish({...point,elevation:vertical?Number(elevationInput.value):token.elevation});
  };
  const sceneHook=Hooks.on('canvasTearDown',()=>finish(null));for(const n of names)window.addEventListener(n,intercept,true);window.addEventListener('keydown',key,true);
 });
}

/** Use dnd5e's cancellable consumption hook to obtain configured/scaled data without spending anything. */
export async function prepareUsage(activity, configure, usageConfig={}) {
  const request = foundry.utils.randomID();
  let prepared;
  const hook = Hooks.on("dnd5e.preActivityConsumption", (scaled, usage, message) => {
    if (message.data?.flags?.[ID]?.preparation !== request) return;
    prepared = { activity: scaled, usage };
    return false;
  });
  try {
    await activity.use({ ...usageConfig, nativeFlowBypass: true, subsequentActions: false, create: { measuredTemplate: false, summons:false } }, { configure },
      { data: { flags: { [ID]: { preparation: request } } } });
    return prepared;
  } finally { Hooks.off("dnd5e.preActivityConsumption", hook); }
}

function prompt(text, { confirm, cancel } = {}) {
  const el = document.createElement("aside");
  el.id = "native-flow-targeting";
  el.setAttribute("role", "status");
  el.innerHTML = `<strong>${escapeHTML(text)}</strong><span class="nf-pick-hint"></span>${confirm ? '<button type="button" data-confirm>Применить</button>' : ""}${cancel ? '<button type="button" data-cancel>Отмена · Esc</button>' : ""}`;
  if (confirm) el.querySelector("[data-confirm]").onclick = confirm;
  if (cancel) el.querySelector("[data-cancel]").onclick = cancel;
  document.body.append(el);
  return el;
}

async function pickTokens(activity) {
  const shots=projectileCount(activity),allocation=[];
  const count = shots>1?shots:Number(activity.target.affects.count);
  const many = shots>1 || (activity.type !== "attack" && count !== 1);
  const limit = count > 0 ? Math.min(count, 40) : 40;
  const selected = new Set();
  const previous = [...game.user.targets].map(t => t.id);
  const view = canvas.app.canvas ?? canvas.app.view;
  return new Promise(resolve => {
    let finished = false;
    const finish = result => {
      if (finished) return;
      finished = true;
      for (const name of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu"]) window.removeEventListener(name, intercept, true);
      // Consume the trailing browser click from the pointerup which completed selection.
      const trailing = e => { if (e.target === view) { e.preventDefault(); e.stopImmediatePropagation(); } };
      window.addEventListener("click", trailing, true);
      setTimeout(() => window.removeEventListener("click", trailing, true), 150);
      window.removeEventListener("keydown", key, true);
      Hooks.off("canvasTearDown", sceneHook);
      view.classList.remove("nf-aiming");
      el.remove();
      if (!result) canvas.tokens.setTargets(previous.filter(id=>canvas.tokens.get(id)));
      resolve(result ? { tokens: result, allocation:shots>1?allocation.map(id=>canvas.tokens.get(id).document.uuid):null } : null);
    };
    const confirm = () => { if (selected.size && (shots===1||allocation.length===shots)) finish([...selected].map(id => canvas.tokens.get(id))); };
    const el = prompt(`${activity.item.name} — ${many ? "выберите цели" : "щёлкните по цели"}`, { confirm: many ? confirm : null, cancel: () => finish(null) });
    const hint = el.querySelector(".nf-pick-hint");
    hint.textContent = many ? (shots>1?`Распределите ${shots} снаряда. Каждый щелчок назначает один; одну цель можно нажать несколько раз. Esc — начать заново.`:"Щелчок добавляет или убирает цель. Enter — применить.") : "ЛКМ — применить · Esc или ПКМ — отменить";
    const key = e => {
      if (!["Escape", "Enter"].includes(e.key)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.key === "Escape") finish(null); else if (many) confirm();
    };
    const intercept = e => {
      if (e.target !== view) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.type === "contextmenu") return finish(null);
      if (e.type !== "pointerup" || e.button !== 0) return;
      const screen = new PIXI.Point();
      canvas.app.renderer.events.mapPositionToPoint(screen, e.clientX, e.clientY);
      const point = canvas.stage.worldTransform.applyInverse(screen);
      const token = [...canvas.tokens.placeables].reverse().find(t => t.actor && t.actor.getFlag(ID,'banishment')?.scene!==t.document.parent.id && t.visible && t.isVisible !== false && t.bounds.contains(point.x, point.y));
      if (!token) { hint.textContent = "Нажмите на видимый токен существа."; return; }
      if (!many) { canvas.tokens.setTargets([token.id]); return finish([token]); }
      if(shots>1){
        if(allocation.length<shots){allocation.push(token.id);selected.add(token.id);}
        canvas.tokens.setTargets([...selected]);
        hint.textContent=`Снаряды: ${allocation.length} / ${shots} · `+[...selected].map(id=>`${canvas.tokens.get(id).name}: ${allocation.filter(x=>x===id).length}`).join(' · ');
        el.querySelector('[data-confirm]').disabled=allocation.length!==shots;return;
      }
      if (selected.has(token.id)) selected.delete(token.id);
      else if (selected.size < limit) selected.add(token.id);
      canvas.tokens.setTargets([...selected]);
      hint.textContent = `Целей: ${selected.size}${count > 0 ? ` / ${limit}` : ""} · Enter — применить`;
      el.querySelector("[data-confirm]").disabled = !selected.size;
    };
    const sceneHook = Hooks.on("canvasTearDown", () => finish(null));
    canvas.tokens.setTargets([]);
    view.classList.add("nf-aiming");
    for (const name of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu"]) window.addEventListener(name, intercept, true);
    window.addEventListener("keydown", key, true);
    el.querySelector("[data-confirm]")?.setAttribute("disabled", "");
  });
}

async function pickArea(activity) {
  let regionData;
  const scene = canvas.scene;
  const el = prompt(`${activity.item.name} — разместите область`);
  const elevation=document.createElement('label');elevation.textContent=`Высота центра (${canvas.scene.grid.units}) `;const input=document.createElement('input');input.type='number';input.step='any';input.value=String(activity.getUsageToken()?.elevation??0);input.style.width='70px';elevation.append(input);el.append(elevation);
  el.querySelector(".nf-pick-hint").textContent = "Штатный шаблон dnd5e · Esc или ПКМ — отменить";
  // Capture native geometry before persistence: cancellation cannot create effects or spend resources.
  const hook = Hooks.on("dnd5e.createMeasuredTemplate", (source, data) => {
    if (source !== activity) return;
    regionData = data;
    return false;
  });
  try {
    await dnd5e.canvas.TemplatePlacement.fromActivity(activity);
    if (!regionData?.length || canvas.scene !== scene) return null;
    for(const r of regionData){r.flags??={};r.flags[ID]={areaElevation:Number(input.value)};}
    validateAreaRange(activity,regionData);
    if (regionData.reduce((n, r) => n + r.shapes.length, 0) < (activity.target.template.count || 1)) return null;
    const regions = regionData.map(data => {
      const region = new CONFIG.Region.documentClass(data, { parent: scene });
      region.updateShapeConstraints();
      return region;
    });
    const tokens = canvas.tokens.placeables.filter(t => t.actor && t.visible && t.isVisible !== false
      && regions.some(r => t.document.testInsideRegion(r)));
    canvas.tokens.setTargets(tokens.map(t => t.id));
    return { tokens, regionData, scene };
  } finally { Hooks.off("dnd5e.createMeasuredTemplate", hook); el.remove(); }
}

export async function pickTargets(activity,areaConfig={}) {
  if (active) throw new Error("Сначала завершите выбор цели предыдущей способности.");
  if (!canvas.ready) throw new Error("Откройте сцену с токенами.");
  active = true;
  Hooks.callAll("nativeFlowUpdated");
  try {
    if(profile(activity.item).mageHand){const token=activity.getUsageToken();const position=await pickManeuverDestination({token:token.uuid,maximum:30});return position?{tokens:[token.object??token],position}:null;}
    if(identifier(activity.item)==='natures-ward'&&activity.activation.type==='bonus')activity=activity.item.clone({[`system.activities.${activity.id}.target.template`]:{type:'cube',size:'15',units:'ft'}},{keepId:true}).system.activities.get(activity.id);
    if(areaRule(activity)?.kind==='guardians'){const token=activity.getUsageToken();if(!token)throw new Error('Выберите токен заклинателя.');return {tokens:[token]};}
    activity=areaPlacementActivity(activity,areaConfig);
    if (activity.target.template.type) return await pickArea(activity);
    if (activity.target.affects.type === "self") {
      const token = activity.getUsageToken();
      if (!token) throw new Error("Выберите токен своего персонажа.");
      return { tokens: [token.object ?? token] };
    }
    return await pickTokens(activity);
  } finally { active = false; Hooks.callAll("nativeFlowUpdated"); }
}

export async function commitArea(selection, activity) {
  if (!selection?.regionData) return;
  if (selection.scene !== canvas.scene) throw new Error("Сцена изменилась во время применения.");
  const created = await selection.scene.createEmbeddedDocuments("Region", selection.regionData);
  Hooks.callAll("dnd5e.postCreateMeasuredTemplate", activity, created);
  return created;
}


import {profile} from './library.mjs';
