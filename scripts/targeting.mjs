import { ID, escapeHTML } from "./rules.mjs";

import {projectileCount} from './facade.mjs';
import {validateAreaRange,areaContains,targetPolicy,invalidTarget} from './conditions.mjs';
import {identifier,elementalDiscipline} from './library.mjs';
import {areaRule,areaPlacementActivity} from './areas.mjs';
import {convertRange} from './opportunity.mjs';
import {validateTeleportPoint} from './movement.mjs';
import {hasSteedChoice} from './steed.mjs';
let active = false;
export const isPicking = () => active;
/** One voluntary straight movement, chosen by the creature's controller. */
export async function pickManeuverDestination({token:uuid,maximum,vertical=false,pointOnly=false,label,validate}){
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
   const point=pointOnly?{x:p.x,y:p.y}:token.object.getSnappedPosition({x:p.x-token.object.w/2,y:p.y-token.object.h/2});
   const destination={...point,elevation:vertical?Number(elevationInput.value):token.elevation};
   try{validate?.(destination);}catch(error){ui.notifications.warn(error.message);return;}
   finish(destination);
  };
  const sceneHook=Hooks.on('canvasTearDown',()=>finish(null));for(const n of names)window.addEventListener(n,intercept,true);window.addEventListener('keydown',key,true);
 });
}

// dnd5e re-renders the form on change, but a range-picker also sends input
// while dragging. Preview the selected step without submitting the form.
const scalingListeners = new WeakMap();
export function renderDisciplineScaling(app, element) {
  const picker = element.querySelector('.scaling-fields [name="scalingValue"]');
  if (!picker) return;
  const activity = app.activity;
  if (!elementalDiscipline(activity.item) && !activity.item.getFlag(ID, "elementalDiscipline")) return;
  const row = picker.closest(".scaling-fields");
  row.closest("fieldset").querySelector("legend").textContent = "Усиление";
  row.querySelector("label").textContent = "Ступень";
  const index = activity.consumption.targets.findIndex(t => t.type === "itemUses");
  const target = activity.consumption.targets[index];
  const pool = target && activity.actor?.items.get(target.target);
  if (!pool?.system.uses || !target.resolveCost) return;
  const checkbox = element.querySelector('[name="consume.resources.' + index + '"]');
  const group = checkbox?.closest(".form-group");
  const hint = group?.querySelector(".hint");
  const adept = activity.actor.items.some(i => i.getFlag(ID, "talent") === "adept");
  const preview = document.createElement("div");
  preview.className = "nf-ki-preview";
  preview.setAttribute("role", "status");
  preview.setAttribute("aria-atomic", "true");
  preview.innerHTML = '<span>Урон <b></b></span><span>Расход <b></b></span><span><span>Останется</span> <b></b></span>';
  const [damage, cost, balance] = preview.querySelectorAll("b");
  const cache = new Map();
  function update(event) {
    const input = event?.target;
    const raw = input?.type === "number" || input?.type === "range" ? input.valueAsNumber : Number(picker.value);
    if (!Number.isFinite(raw)) return;
    // The displayed first step is the base use. Scaling in dnd5e starts at 0.
    const scaling = Math.clamp(Math.round(raw), 1, Number(picker.getAttribute("max")) || Infinity) - 1;
    if (!cache.has(scaling)) {
      // Both supported systems prepare the same scaling flag. 5.3 has no scaledClone helper.
      const scaled = activity.item.clone({"flags.dnd5e.scaling":scaling}, {keepId:true}).system.activities.get(activity.id);
      const roll = target.resolveCost({config:{...app.config, scaling}, evaluate:false});
      if (!roll.isDeterministic) return;
      const formula = (scaled.labels.damage ?? []).map(part => part.formula).filter(Boolean).join(" + ");
      cache.set(scaling, {formula, amount:roll.evaluateSync().total});
    }
    const {formula, amount} = cache.get(scaling);
    const resources = app.config.consume?.resources;
    const pay = checkbox?.checked ?? (app.config.consume !== false && (Array.isArray(resources) ? resources.includes(index) : resources !== false));
    const spent = pay ? amount : 0;
    const left = pool.system.uses.value - spent;
    damage.parentElement.hidden = !formula;
    damage.textContent = formula;
    cost.textContent = spent + " Ци";
    balance.previousElementSibling.textContent = left < 0 ? "Не хватает" : "Останется";
    balance.textContent = Math.abs(left) + " Ци";
    preview.classList.toggle("nf-ki-short", left < 0);
    if (hint) {
      const extra = adept && formula && left >= 0
        ? left > 0 ? " Смена стихии стоит ещё 1 Ци." : " На смену стихии Ци не останется."
        : "";
      hint.textContent = "Доступно " + pool.system.uses.value + " Ци." + extra;
    }
  }
  scalingListeners.get(app)?.abort();
  const listeners = new AbortController();
  scalingListeners.set(app, listeners);
  row.parentElement.querySelector(".nf-ki-preview")?.remove();
  update();
  if (!cache.size) return;
  row.after(preview);
  const label = group?.querySelector("label");
  if (label?.firstChild?.nodeType === Node.TEXT_NODE) label.firstChild.textContent = "Расходовать Ци ";
  for (const control of [picker, checkbox]) {
    control?.addEventListener("input", update, {signal:listeners.signal});
    control?.addEventListener("change", update, {signal:listeners.signal});
  }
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
    // Only the configuration pass needs the profile picker. Consumption and
    // placement remain a single GM-managed summon, even when this is checked.
    await activity.use({ ...usageConfig, nativeFlowBypass: true, subsequentActions: false, create: { measuredTemplate: false, summons:configure&&hasSteedChoice(activity) } }, { configure },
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

async function pickTokens(activity,candidates=null) {
  const policy=targetPolicy(activity), allowed=candidates&&new Set(candidates.map(t=>t.id));
  const shots=projectileCount(activity),allocation=[];
  const count = shots>1?shots:policy.limit||Number(activity.target.affects.count);
  const many = !!allowed || shots>1 || (activity.type !== "attack" && count !== 1);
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
      if (!result && canvas.ready) canvas.tokens.setTargets(previous.filter(id=>canvas.tokens.get(id)));
      resolve(result ? { tokens: result, allocation:shots>1?allocation.map(id=>canvas.tokens.get(id).document.uuid):null } : null);
    };
    const confirm = () => {
      if(!selected.size||shots>1&&allocation.length!==shots)return;
      const chosen=[...selected].map(id=>canvas.tokens.get(id));
      if(chosen.some(t=>!t?.visible||t.isVisible===false||invalidTarget(policy,t.actor))){
        ui.notifications.warn('Цель стала недоступна. Выберите цели заново.');finish(null);return;
      }
      finish(chosen);
    };
    const el = prompt(`${activity.item.name} — ${many ? "выберите цели" : "щёлкните по цели"}`, { confirm: many ? confirm : null, cancel: () => finish(null) });
    const hint = el.querySelector(".nf-pick-hint");
    hint.textContent = many ? (shots>1?`Распределите ${shots} снаряда. Каждый щелчок назначает один; одну цель можно нажать несколько раз. Esc — начать заново.`:"Щелчок добавляет или убирает цель. Enter — применить.") : "ЛКМ — применить · Esc или ПКМ — отменить";
    const choices=new Map();
    const updateSelection=()=>{
      canvas.tokens.setTargets([...selected]);
      hint.textContent='Выбрано '+selected.size+(count>0?' из '+limit:'')+' · Enter — применить';
      el.querySelector('[data-confirm]').disabled=!selected.size;
      for(const [id,button] of choices){
        button.setAttribute('aria-pressed',String(selected.has(id)));
        button.disabled=!selected.has(id)&&selected.size>=limit;
      }
    };
    const toggle=token=>{
      if(selected.has(token.id))selected.delete(token.id);
      else if(selected.size>=limit){hint.textContent='Можно выбрать не более '+limit+' целей. Снимите одну отметку.';return;}
      else selected.add(token.id);
      updateSelection();
    };
    if(allowed){
      el.classList.add('nf-area-choice');
      el.querySelector('strong').textContent=activity.item.name+' · выберите цели на карте или в списке';
      const list=document.createElement('div');list.className='nf-area-list';
      for(const t of candidates){
        const b=document.createElement('button');b.type='button';b.title=t.name;
        const icon=document.createElement('img');icon.src=t.document.texture.src;icon.alt='';
        const title=document.createElement('span');title.textContent=t.name;b.append(icon,title);
        b.onclick=()=>toggle(t);
        choices.set(t.id,b);list.append(b);
      }
      el.insertBefore(list,hint);updateSelection();
    }
    const key = e => {
      if (!["Escape", "Enter"].includes(e.key)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.key === "Escape") finish(null); else if (many) confirm();
    };
    // The placement click may still have its pointerup pending. Never treat it
    // as the first target in the newly opened selector.
    let awaitingPress=!!allowed;
    const intercept = e => {
      if (e.target !== view) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.type === "contextmenu") return finish(null);
      if(e.type==='pointerdown')awaitingPress=false;
      if (awaitingPress || e.type !== "pointerup" || e.button !== 0) return;
      const screen = new PIXI.Point();
      canvas.app.renderer.events.mapPositionToPoint(screen, e.clientX, e.clientY);
      const point = canvas.stage.worldTransform.applyInverse(screen);
      const token = [...canvas.tokens.placeables].reverse().find(t => t.actor && t.actor.getFlag(ID,'banishment')?.scene!==t.document.parent.id && t.visible && t.isVisible !== false && t.bounds.contains(point.x, point.y));
      if (!token) { hint.textContent = "Нажмите на видимый токен существа."; return; }
      if(allowed&&!allowed.has(token.id)){hint.textContent='Выберите доступную цель внутри области.';return;}
      const reason=invalidTarget(policy,token.actor);
      if(reason){hint.textContent=reason+' Выберите другую цель.';return;}
      if (!many) { canvas.tokens.setTargets([token.id]); return finish([token]); }
      if(shots>1){
        if(allocation.length<shots){allocation.push(token.id);selected.add(token.id);}
        canvas.tokens.setTargets([...selected]);
        hint.textContent=`Снаряды: ${allocation.length} / ${shots} · `+[...selected].map(id=>`${canvas.tokens.get(id).name}: ${allocation.filter(x=>x===id).length}`).join(' · ');
        el.querySelector('[data-confirm]').disabled=allocation.length!==shots;return;
      }
      toggle(token);
    };
    const sceneHook = Hooks.on("canvasTearDown", () => finish(null));
    canvas.tokens.setTargets([]);
    view.classList.add("nf-aiming");
    for (const name of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu"]) window.addEventListener(name, intercept, true);
    window.addEventListener("keydown", key, true);
    el.querySelector("[data-confirm]")?.setAttribute("disabled", "");
  });
}

// dnd5e 5.3.3 has AbilityTemplate, which persists a MeasuredTemplate on
// confirmation. Foundry 14 can preview the same shapes as Regions without
// writing anything. The GM still validates range and targets before payment.
const areaName=a=>a.flags?.[ID]?.independentActivity&&a.name||a.item.name;
async function pickRegionArea(activity,scene){
  const t=activity.target.template, grid=scene.grid;
  const type=CONFIG.DND5E.areaTargetTypes[t.type]?.template??t.type;
  const size=convertRange(t.size,t.units),width=convertRange(t.width,t.units);
  const radius=size*grid.size/grid.distance, origin={x:0,y:0,rotation:0};
  if(!(radius>0&&Number.isFinite(radius)))throw Error('В способности не указан размер области.');
  let shape;
  switch(type){
    case 'circle':shape={...origin,type,radius};break;
    case 'cone':shape={...origin,type,radius,angle:CONFIG.MeasuredTemplate.defaults.angle};break;
    case 'rect':case 'rectangle':shape={...origin,type:'rectangle',width:radius,height:radius};break;
    case 'ray':case 'line':shape={...origin,type:'line',length:radius,width:width>0?width*grid.size/grid.distance:grid.size};break;
    case 'emanation':shape={type,radius,base:{...origin,type:'token',width:1,height:1,
      shape:canvas.grid.isHexagonal?CONST.TOKEN_SHAPES.ELLIPSE_1:CONST.TOKEN_SHAPES.RECTANGLE_1}};break;
    default:throw Error('Неизвестная форма области: '+t.type);
  }
  const layer=canvas.activeLayer,count=Number(t.count)||1;
  const region={name:areaName(activity),color:game.user.color,levels:[canvas.level.id],
    highlightMode:'coverage',visibility:CONST.REGION_VISIBILITY.ALWAYS,restriction:{enabled:true,type:'move'}};
  try{
    const previews=Array.from({length:count},()=>({...region,displayMeasurements:true,
      shapes:[foundry.utils.deepClone(shape)],'flags.core.MeasuredTemplate':true}));
    const documents=await canvas.regions.placeRegions(previews,{create:false,attachToToken:type==='emanation',
      allowRotation:shape.type!=='rectangle'||!game.settings.get('dnd5e','gridAlignedSquareTemplates')});
    if(canvas.scene!==scene||documents?.length!==count)return null;
    const shapes=documents.map(doc=>{
      const data=doc.toObject(),s=data.shapes[0],anchor=scene.tokens.get(data.attachment?.token);
      if(anchor&&s?.base)Object.assign(s.base,{x:anchor.x,y:anchor.y,width:anchor.width,height:anchor.height,shape:anchor.shape});
      return s;
    });
    if(shapes.some(s=>!s))return null;
    return [{...region,shapes}];
  }finally{
    if(canvas.ready&&canvas.scene===scene&&layer&&canvas.activeLayer!==layer)layer.activate();
  }
}

async function pickArea(activity) {
  let regionData;
  const scene = canvas.scene;
  const el = prompt(`${areaName(activity)} — разместите область`);
  const elevation=document.createElement('label');elevation.textContent=`Высота центра (${canvas.scene.grid.units}) `;const input=document.createElement('input');input.type='number';input.step='any';input.value=String(activity.getUsageToken()?.elevation??0);input.style.width='70px';elevation.append(input);el.append(elevation);
  el.querySelector(".nf-pick-hint").textContent = (activity.range.units==='self'?'Начните от своего токена':'Выберите точку на карте')+" · Esc или ПКМ — отменить";
  // Capture native geometry before persistence: cancellation cannot create effects or spend resources.
  const hook = Hooks.on("dnd5e.createMeasuredTemplate", (source, data) => {
    if (source !== activity) return;
    regionData = data;
    return false;
  });
  try {
    // A few older feats already store the Foundry shape "emanation".
    // 6.x only recognises the dnd5e key "radius" for the same shape.
    if(typeof dnd5e.canvas?.TemplatePlacement?.fromActivity==='function'&&CONFIG.DND5E.areaTargetTypes[activity.target.template.type]?.template){
      await dnd5e.canvas.TemplatePlacement.fromActivity(activity);
    }else regionData=await pickRegionArea(activity,scene);
    if (!regionData?.length || canvas.scene !== scene) return null;
    for(const r of regionData){r.flags??={};r.flags[ID]={areaElevation:Number(input.value)};}
    validateAreaRange(activity,regionData);
    if (regionData.reduce((n, r) => n + r.shapes.length, 0) < (activity.target.template.count || 1)) return null;
    const regions = regionData.map(data => {
      const region = new CONFIG.Region.documentClass(data, { parent: scene });
      region.updateShapeConstraints();
      return region;
    });
    const policy=targetPolicy(activity);
    const tokens = canvas.tokens.placeables.filter(t => t.actor && t.visible && t.isVisible !== false
      && areaContains(activity,regionData,regions,t.document)&&!invalidTarget(policy,t.actor));
    if(policy.selectedArea){
      if(!tokens.length)throw Error('В области нет подходящих целей. Ресурсы не потрачены.');
      el.remove();
      const choice=await pickTokens(activity,tokens);
      if(!choice||scene!==canvas.scene)return null;
      return {...choice,regionData,scene};
    }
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
    const feet=profile(activity.item).selfTeleport;
    if(feet){
      const token=activity.getUsageToken();
      if(!token?.object)throw Error('Выберите токен заклинателя на сцене.');
      const maximum=convertRange(feet);
      const position=await pickManeuverDestination({token:token.uuid,maximum,vertical:true,
        label:activity.item.name+' — выберите свободное видимое место в пределах '+maximum+' '+canvas.scene.grid.units,
        validate:point=>validateTeleportPoint(token,point,feet)});
      return position?{tokens:[token],position}:null;
    }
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
