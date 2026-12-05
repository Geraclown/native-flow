import {ID} from "./rules.mjs";

const prefix = `${ID}.`;
const observed = new WeakSet();

Hooks.on("renderSettingsConfig", ({form}) => {
  if (!form || observed.has(form) || !form.querySelector(`[name^="${prefix}"]`)) return;
  observed.add(form);
  const initial = new foundry.applications.ux.FormDataExtended(form).object;

  function prepareSave({formData}) {
    if (!formData.object) return;
    const settings = Object.entries(formData.object).filter(([key]) => game.settings.settings.has(key));
    const edited = settings.filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(initial[key]));
    const own = edited.filter(([key]) => key.startsWith(prefix));
    if (!own.length) return;

    // Foundry 14.369 writes defaults for untouched fields too. An unrelated
    // onChange can reload the page before this world's edited settings are saved.
    for (const [key] of settings) {
      formData.delete(key);
      delete formData.object[key];
    }
    for (const [key, value] of [...own, ...edited.filter(([key]) => !key.startsWith(prefix))]) {
      formData.set(key, value);
    }
  }

  form.addEventListener("submit", () => {
    form.addEventListener("formdata", prepareSave, {once: true});
  }, {capture: true});
});
