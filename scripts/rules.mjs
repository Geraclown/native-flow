import {nativeSummonManaged,nativeSummonRule} from './summon-rules.mjs';
// Pure orchestration rules. All character statistics and dice are supplied by dnd5e.
export const ID = "native-flow";
export const AUTOMATED_TYPES = new Set(["attack", "save", "damage", "heal", "utility", "enchant"]);

export function support(activity) {
  if(nativeSummonManaged(activity)||nativeSummonRule(activity.item)?.objectCommand&&nativeSummonRule(activity.item)?.castActivity===activity.id)return {automated:true,reason:"Призыв: родные характеристики, управление, длительность и откат"};
  if (!AUTOMATED_TYPES.has(activity.type) || (activity.type === "utility" && !activity.effects?.length)) return { automated: false, reason: "Штатное применение dnd5e" };
  if (activity.type === "save" && activity.save?.ability?.size !== 1)
    return { automated: false, reason: "Выбор характеристики спасброска — через dnd5e" };
  return { automated: true, reason: "Броски, HP и настроенные эффекты dnd5e" };
}

export function attackOutcome(roll, ac) {
  if (!roll || !Number.isFinite(roll.total) || !Number.isFinite(ac)) throw new Error("Не удалось определить бросок или КД цели.");
  if (roll.isFumble) return "miss";
  if (roll.isCritical) return "critical";
  return roll.total >= ac ? "hit" : "miss";
}

export function saveMultiplier(succeeded, onSave) {
  if (!succeeded || onSave === "full") return 1;
  if (onSave === "half") return 0.5;
  if (onSave === "none") return 0;
  throw new Error("В Activity не настроен результат урона при успешном спасброске.");
}

export function damageDescriptions(rolls) {
  return rolls.map(roll => {
    if (!Number.isFinite(roll.total)) throw new Error("Урон не был рассчитан.");
    if (!roll.options?.type) throw new Error("В Activity не указан тип урона или лечения.");
    return { value: Math.max(0, roll.total), type: roll.options.type, properties: new Set(roll.options.properties ?? []) };
  });
}

export function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

export function activationCounts(messages, actorUuid, combatId, round, turn) {
  const counts = {};
  for (const message of messages) {
    const f = message.flags?.[ID];
    if (!f || f.actorUuid !== actorUuid || f.combatId !== combatId || f.round !== round || f.turn !== turn) continue;
    if (!["queued", "running", "awaiting_rolls", "complete", "manual", "error", "undone", "undoing", "correcting"].includes(f.state)) continue;
    counts[f.activation] = (counts[f.activation] ?? 0) + 1;
  }
  return counts;
}


