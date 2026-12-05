import {ID} from './rules.mjs';
import {clone,combatFor,onTurn,economy,slowRule} from './state.mjs';
import {castsSpell,actionCost} from './library.mjs';

/** Slow's revision belongs to the applied spell, not to the affected creature. */
export function validateSlowAttack(a){
 if(a.type==='attack'&&slowRule(a.actor)==='2014'&&combatFor(a.actor)&&onTurn(a.actor)&&economy(a.actor).attackAttempts>0)throw Error('Замедление 2014: в свой ход можно совершить только одну атаку. Ресурсы не потрачены.');
}
export async function recordAttackAttempt(a){
 validateSlowAttack(a);const combat=combatFor(a.actor);if(!combat||!onTurn(a.actor))return;
 const budget=economy(a.actor);budget.combat=combat.id;budget.attackAttempts++;await a.actor.setFlag(ID,'budget',budget);
}
export function delayedCasting(a){
 const data=a.item.getFlag(ID,'slowCompletion');if(!data)return null;
 const effect=fromUuidSync(data.effect,{strict:false}),concentration=fromUuidSync(data.concentration,{strict:false});
 if(!effect?.active||!concentration?.active||effect.parent.uuid!==a.actor.uuid)throw Error('Подготовка этого заклинания уже прервана.');
 const combat=combatFor(a.actor),key=combat&&`${combat.id}:${combat.round}:${combat.turn}`;
 if(combat?data.turn===key||!onTurn(a.actor):game.time.worldTime<data.readyAt)throw Error('Завершить задержанное заклинание можно только в следующий свой ход.');
 return {...data,effect,concentration};
}
export function delayedUsage(a,usage={}){
 const data=a.item.getFlag(ID,'slowCompletion');if(!data)return usage;
 delayedCasting(a);return {...usage,scaling:data.scaling,consume:false};
}
/** Uses the existing transaction, native concentration and dependent Item lifecycle. */
export async function slowCasting(tx,a,{roll}){
 if(a.item.getFlag(ID,'slowCompletion')){delayedCasting(a);return false;}
 const revision=slowRule(a.actor);if(!revision||!castsSpell(a))return false;
 const somatic=a.item.system.properties?.has('somatic');
 if(revision==='2024'){
  if(!somatic)return false;
  const die=(await roll(tx,'slow:casting',{actor:a.actor.uuid,kind:'formula',formula:'1d4',label:'Замедление · соматическое заклинание'}))[0];
  if(die.total!==1)return false;
  if(tx.concentration){const concentration=fromUuidSync(tx.concentration,{strict:false});if(concentration)await a.actor.endConcentration(concentration);}
  tx.results.push({name:a.item.name,outcome:'Замедление: заклинание сорвалось; действие и ресурсы потрачены'});return true;
 }
 if(actionCost(a)!=='action'||a.activation?.type!=='action')return false;
 const die=(await roll(tx,'slow:casting',{actor:a.actor.uuid,kind:'formula',formula:'1d20',label:'Замедление · задержка заклинания'}))[0];
 if(die.total<11)return false;
 let concentration=tx.concentration&&fromUuidSync(tx.concentration,{strict:false});const originalConcentration=!!concentration;
 if(!concentration){
  if(a.actor.concentration?.effects.size)await a.actor.endConcentration();
  const prepared=a.item.clone({[`system.activities.${a.id}.duration`]:{override:true,concentration:true,units:'round',value:2}},{keepId:true}).system.activities.get(a.id);
  concentration=await a.actor.beginConcentrating(prepared,{duration:{value:null,units:'',expiry:null}});
 }
 if(!concentration)throw Error('Не удалось начать концентрацию на задержанном заклинании.');
 const combat=combatFor(a.actor),turn=combat?`${combat.id}:${combat.round}:${combat.turn}`:null;
 const [effect]=await a.actor.createEmbeddedDocuments('ActiveEffect',[{name:'Подготовка · '+a.item.name,img:a.item.img,type:'base',transfer:false,start:ActiveEffect.implementation.getEffectStart(),duration:{value:null,units:'',expiry:null},system:{changes:[]},flags:{[ID]:{managed:true,source:a.item.uuid,sourceActor:a.actor.uuid,concentration:concentration.uuid,started:game.time.worldTime,...(!combat?{seconds:12}:{}),sourceTurn:combat?`${combat.round}:${combat.turn}`:null,recipe:{expiry:'sourceNextEnd'}},dnd5e:{dependentOn:concentration.uuid}}}]);
 await concentration.setFlag(ID,'slowPending',effect.uuid);
 const data=a.item.toObject();delete data._id;data.name='Завершить · '+a.item.name;
 data.system.activities={[a.id]:clone(data.system.activities[a.id])};
 const activity=data.system.activities[a.id];activity.activation={type:'action',override:true};activity.consumption={spellSlot:false,targets:[],scaling:{allowed:false}};activity.duration={...activity.duration,override:true,concentration:false};
 data.system.uses={max:'',spent:0,recovery:[]};if(data.type==='spell'){data.system.method='atwill';data.system.prepared=2;}
 data.effects=(data.effects??[]).filter(e=>!e.transfer);data.flags??={};data.flags[ID]={...data.flags[ID],grantedByEffect:effect.uuid,slowCompletion:{effect:effect.uuid,concentration:concentration.uuid,originalConcentration,turn,readyAt:game.time.worldTime+6,scaling:Number(a.item.getFlag('dnd5e','scaling'))||0,source:a.uuid,spellDuration:clone(a.duration.toObject?.()??a.duration)}};data.flags.dnd5e={...data.flags.dnd5e,dependentOn:effect.uuid};
 await a.actor.createEmbeddedDocuments('Item',[data]);
 tx.results.push({name:a.item.name,outcome:'Замедление: завершите заклинание действием в следующем ходу. Ячейка уже потрачена; требуется концентрация.'});return true;
}
export async function finishDelayedCasting(a){
 if(!a.item.getFlag(ID,'slowCompletion'))return;
 const data=delayedCasting(a);await data.concentration.unsetFlag(ID,'slowPending');
 await data.effect.delete();
 if(!data.originalConcentration)await a.actor.endConcentration(data.concentration);
 else {await data.concentration.update({start:ActiveEffect.implementation.getEffectStart()});const timer=data.concentration.getFlag(ID,'concentrationTimer');if(timer)await data.concentration.setFlag(ID,'concentrationTimer',{...timer,started:game.time.worldTime});}
}
export async function reconcileSlowCasting(actor){
 for(const concentration of Array.from(actor.concentration?.effects??[])){const pending=concentration.getFlag(ID,'slowPending');if(pending&&!fromUuidSync(pending,{strict:false}))await actor.endConcentration(concentration);}
}
