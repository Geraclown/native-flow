// Read-only display of damage cards left by the older bundled prototype.
// No former engine code, message actions, or saved macros are executed.
export function registerLegacy(){
 Hooks.once('init',()=>{
  const Base=CONFIG.ChatMessage.dataModels.base??foundry.abstract.TypeDataModel;
  CONFIG.ChatMessage.dataModels['native-flow.damage']=class LegacyDamageMessage extends Base {static defineSchema(){return {};}};
 });
 Hooks.on('renderChatMessageHTML',(message,html)=>{
  if(message.type!=='native-flow.damage')return;
  html.querySelectorAll('button,input,select').forEach(e=>e.disabled=true);
  const notice=document.createElement('p');notice.className='nf-legacy-notice';notice.textContent='Архивная карточка предыдущего движка. Старые кнопки изменения результата отключены.';html.append(notice);
 });
}
