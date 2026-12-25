import {ID} from './rules.mjs';

// Pick one workflow at world load. Re-evaluating the setting mid-roll could
// leave half of an action in the hands of a different combat engine.
let passive=false,reason=[];
export const conflicts=()=>['midi-qol','cat','chris-premades'].filter(id=>game.modules.get(id)?.active);
export const panelOnly=()=>passive;
export const modeName=()=>passive?'Только панель':'Автоматизация Native Flow';
export function modeHint(){
 if(!passive)return '';
 return (reason.length?'Включён '+reason.join(', ')+'. ':'')+'Броски и эффекты обрабатывают dnd5e и активные модули.'+
  (game.modules.get('dnd-auto-damage-rolls')?.active?' Auto Damage Rolls может бросить урон даже при промахе. Убедитесь, что атака попала, прежде чем применять урон.':'')+
  (reason.length?' Для автоматизации Native Flow отключите указанные модули в этом мире.':' Режим меняется в настройках мира.');
}
export function configureMode(){
 game.settings.register(ID,'panelOnly',{name:'Только панель',scope:'world',config:true,type:Boolean,default:false,requiresReload:true,
  hint:'Оставляет панель, фильтры, горячие клавиши и эффекты. Действия передаются dnd5e. При включённых Midi-QOL, CAT или Chris’s Premades этот режим включается автоматически.'});
 reason=conflicts().map(id=>game.modules.get(id)?.title||id);
 passive=!!reason.length||game.settings.get(ID,'panelOnly');
}
export async function useNative(uuid,options={}){
 const activity=fromUuidSync(uuid,{strict:false});
 if(!activity?.actor?.isOwner||typeof activity.use!=='function')throw Error('Нет доступа к способности.');
 // Do not submit a Native Flow transaction, roll twice or bypass another module.
 const result=await activity.use({...options.usageConfig},{configure:options.configure!==false});
 return {status:result?'native':'cancelled'};
}
