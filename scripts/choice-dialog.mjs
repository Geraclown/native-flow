import {escapeHTML as esc} from './rules.mjs';
import {primaryActivity,actionCost,edition} from './library.mjs';

/** One reusable picker for reactions and optional bonuses. All state stays on the GM. */
export async function choiceDialog({actor,title,choices,response=false,late=false}){
 const source=fromUuidSync(actor);if(!source?.isOwner)throw new Error('Нет прав на выбор.');
 const rows=choices.map(c=>{
  let document;try{if(c.id.includes('.'))document=fromUuidSync(c.id,{strict:false});}catch{}
  const activity=document?.system?.activities&&(primaryActivity(document)??document.system.activities.contents[0]);
  const cost=activity&&actionCost(activity);
  const details=c.detail??[({bonus:'Бонусное действие',reaction:'Реакция',action:'Действие',special:'Без действия'})[cost],document?.type==='spell'?`Ячейка ${document.system.level}+ уровня`:null,document?.system?.source?`Правила ${edition(document)}`:null].filter(Boolean).join(' · ');
  return {...c,img:c.img??document?.img,details};
 });
 return foundry.applications.api.DialogV2.wait({
  classes:['native-flow-choice'],modal:true,position:{width:480},window:{title},
  content:`<div class="nf-choice-intro"><img src="${esc(source.img)}" alt=""><p>${late?'Вы отправите запрос мастеру. До его решения ресурсы сохранятся. При одобрении расход будет учтён сейчас.':response?'Выберите ответ на это действие. При закрытии ресурсы сохранятся.':'Выберите способность. «Пропустить» продолжит действие без добавки.'}</p></div>`,
  buttons:[...rows.map((c,i)=>({action:`pick${i}`,label:c.name,callback:()=>c.id})),{action:'skip',label:response?'Закрыть':'Пропустить',default:true,callback:()=>false}],
  // DialogV2 substitutes the action name when a button callback returns null.
  close:()=>false,rejectClose:false,
  render:(_event,dialog)=>{
   for(const [i,c] of rows.entries()){
    const button=dialog.element.querySelector(`[data-action="pick${i}"]`);button.dataset.choiceId=c.id;button.classList.add('nf-choice-option');
    button.innerHTML=`${c.img?`<img src="${esc(c.img)}" alt="">`:''}<span><strong>${esc(c.name)}</strong>${c.details?`<small>${esc(c.details)}</small>`:''}${c.preview?`<small class="nf-prediction">${esc(c.preview)}</small>`:''}${c.cost?`<small class="nf-fee">${esc(c.cost)}</small>`:''}</span><i class="fa-solid fa-chevron-right" aria-hidden="true"></i>`;
    const img=button.querySelector('img');if(img)img.onerror=()=>{img.onerror=null;img.src='icons/svg/d20.svg';};
   }
  }
 });
}
