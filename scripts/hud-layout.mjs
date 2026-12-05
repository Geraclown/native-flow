const equipment = new Set(["weapon", "equipment", "consumable", "tool", "container", "loot"]);
export const sections = {gear: "Снаряжение", spells: "Заклинания", features: "Умения"};
const defaultWeights = {gear: 1, spells: 3, features: 1};
export function sectionOrder(layout) {
  const saved = Array.isArray(layout.sectionOrder) ? layout.sectionOrder : [];
  return [...new Set([...saved.filter(id => Object.hasOwn(sections, id)), ...Object.keys(sections)])];
}
export function sectionWeight(layout, id) {
  const weight = layout.sectionWeights?.[id];
  return Number.isFinite(weight) && weight > 0 ? weight : defaultWeights[id];
}

const clamp = (n, min, max) => Math.max(Math.min(min, max), Math.min(max, n));

// Keep the opposite edge still, including when the panel starts close to the viewport edge.
export function resizedFrame(rect, edge, dx, dy, viewport) {
  const margin = 8, result = {x: rect.left, y: rect.top};
  if (edge.includes("e")) result.width = clamp(rect.width + dx, 280, viewport.width - margin - rect.left);
  if (edge.includes("w")) {
    result.width = clamp(rect.width - dx, 280, rect.right - margin);
    result.x = rect.right - result.width;
  }
  if (edge.includes("s")) result.height = clamp(rect.height + dy, 170, viewport.height - margin - rect.top);
  if (edge.includes("n")) {
    result.height = clamp(rect.height - dy, 170, rect.bottom - margin);
    result.y = rect.bottom - result.height;
  }
  return result;
}

// Divide only the adjacent pair. Carry hidden sections' shares across filters.
export function splitSections(tracks, index, dx, minimum) {
  const widths = tracks.map(track => track.width);
  const pairWidth = widths[index] + widths[index + 1];
  const min = Math.min(minimum, pairWidth / 2);
  widths[index] = clamp(widths[index] + dx, min, pairWidth - min);
  widths[index + 1] = pairWidth - widths[index];
  const totalWeight = tracks.reduce((sum, track) => sum + track.weight, 0);
  const totalWidth = widths.reduce((sum, width) => sum + width, 0);
  return Object.fromEntries(tracks.map((track, i) => [track.id, totalWeight * widths[i] / totalWidth]));
}
export const levels = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
export const activityKey = activity => `${activity.item.id}:${activity.id}`;
export const spellLevel = activity => Number(activity.item.system.level);
export function resourceLabel(item) {
  if (item.type !== "feat") return item.name;
  return item.name.replace(/\s+\(\s*\d{1,2}(?:\s*,\s*\d{1,2})*\s+(?:ур\.?|уровень|уровн(?:я|и|ей))\s*\)\s*$/iu, "");
}
export function sectionOf(activity) {
  if (activity.item.type === "spell") return "spells";
  return equipment.has(activity.item.type) ? "gear" : "features";
}

export function orderedActivities(activities, saved = []) {
  const rank = new Map(saved.map((key, index) => [key, index]));
  const position = a => rank.get(activityKey(a)) ?? Infinity;
  return [...activities].sort((a, b) => {
    if (position(a) !== position(b)) return position(a) - position(b);
    return a.item.type === "spell" ? spellLevel(a) - spellLevel(b) : 0;
  });
}

// Move to the target's position in the complete section, including filtered-out entries.
export function moveActivity(order, source, target) {
  const next = [...order];
  const from = next.indexOf(source), to = next.indexOf(target);
  if (from >= 0 && to >= 0 && from !== to) {
    next.splice(from, 1);
    next.splice(to, 0, source);
  }
  return next;
}

export function shortcutFromEvent(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return null;
  if (!/^(Key[A-Z]|Digit[0-9]|Numpad[0-9])$/.test(event.code)) return null;
  return (event.shiftKey ? "Shift+" : "") + event.code;
}

export function shortcutLabel(chord) {
  return chord.replace("Shift+", "⇧+").replace(/Key|Digit/g, "").replace("Numpad", "Num");
}

export function bindShortcut(shortcuts, activity, chord) {
  const next = Object.fromEntries(Object.entries(shortcuts).filter(([, key]) => key !== activity));
  if (chord) next[chord] = activity;
  return next;
}
