import {nonCreatureSpellObject} from './spell-objects.mjs';
import {cannonActor} from './artillerist.mjs';
import {ID} from './rules.mjs';
import {capture,fingerprint,turn,actors,incapacitated,combatFor} from './state.mjs';
import {edition} from './library.mjs';
import {distanceAt,convertRange} from './opportunity.mjs';
import {gm,rpc} from './transport.mjs';

const tokenOf=a=>canvas.scene?.tokens.find(t=>t.actor?.uuid===a?.uuid);
const live=e=>e?.active&&!e.duration?.expired&&!(Number(e.getFlag(ID,'seconds'))>0&&game.time.worldTime>=Number(e.getFlag(ID,'started'))+Number(e.getFlag(ID,'seconds')));
export function helpCreature(actor){const link=actor?.token?.getFlag(ID,'managedSummon'),effect=link?.effect&&fromUuidSync(link.effect,{strict:false});return !!actor&&!nonCreatureSpellObject(actor)&&!cannonActor(actor)&&!effect?.getFlag(ID,'recipe')?.mageHand;}
export function helpEdition(actor){const origin=actor.flags?.dnd5e?.summon?.origin&&fromUuidSync(actor.flags.dnd5e.summon.origin,{strict:false});return edition(origin??actor.itemTypes.class[0]??{system:actor.system});}
const friendly=(a,b)=>a&&b&&a.actor?.uuid!==b.actor?.uuid&&a.disposition===b.disposition;
function guard(tx,before,clock){if(clock!==turn()||before!==fingerprint(capture(tx.scope))){const error=Error('Участники изменились во время выбора помощи.');error.nativeFlowConflict=true;throw error;}}
async function selected(tx,key,actor,title,rows,choose){const before=fingerprint(capture(tx.scope)),clock=turn(),value=await choose(tx,key,actor,title,rows);guard(tx,before,clock);if(!rows.some(r=>r.id===value))throw Error('Помощь отменена.');return value;}
export function helpChecks(actor,legacy=false,ally=null){
 const rows=Object.entries(actor.system.skills).filter(([,v])=>legacy||v.value>=1).map(([id])=>({id:'skill:'+id,name:game.i18n.localize(CONFIG.DND5E.skills[id].label)}));
 const tools=new Set([...Object.keys(actor.system.tools),...(legacy?Object.keys(ally?.system.tools??{}):[])]);
 for(const id of tools)if(legacy||actor.system.tools[id]?.value>=1)rows.push({id:'tool:'+id,name:game.i18n.localize(CONFIG.DND5E.toolIds?.[id]?.label??CONFIG.DND5E.tools?.[id]?.label??id)});
 if(legacy)for(const [id,d]of Object.entries(CONFIG.DND5E.abilities))rows.push({id:'ability:'+id,name:game.i18n.localize(d.label)+' · без навыка'});
 return rows;
}
async function helpEffect(actor,helper,recipe){
 return (await actor.createEmbeddedDocuments('ActiveEffect',[{name:'Помощь · '+helper.name,img:'icons/svg/hand.svg',type:'base',duration:{value:null,units:'rounds',expiry:'sourceStart'},start:ActiveEffect.implementation.getEffectStart(),system:{origin:{actor:helper.uuid},changes:[]},flags:{[ID]:{managed:true,sourceActor:helper.uuid,sourceTurn:`${game.combat?.round}:${game.combat?.turn}`,seconds:combatFor(helper)?12:6,started:game.time.worldTime,recipe:{expiry:'sourceStart',...recipe}}}}]))[0];
}
export async function performHelp(tx,actor,{choose}){
 const source=tokenOf(actor);if(!source||!helpCreature(actor)||incapacitated(actor))throw Error('Помощь недоступна.');
 const legacy=helpEdition(actor)==='2014',tokens=canvas.scene.tokens.filter(t=>helpCreature(t.actor)&&t.actor.uuid!==actor.uuid),allies=tokens.filter(t=>friendly(source,t)),enemies=tokens.filter(t=>!friendly(source,t)&&distanceAt(source,t)<=convertRange(5)+.01);
 const modes=[...(enemies.length?[{id:'attack',name:'Помочь атаке · отвлечь цель в 5 футах'}]:[]),...(allies.length?[{id:'check',name:'Помочь проверке союзника'}]:[])];
 const mode=await selected(tx,'help:mode',actor,'Помощь',modes,choose);
 if(mode==='attack'){
  const targetId=await selected(tx,'help:enemy',actor,'Кого отвлечь',enemies.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})),choose),target=fromUuidSync(targetId,{strict:false});let ally=null;
  if(legacy){const id=await selected(tx,'help:ally',actor,'Чьей атаке помочь',allies.map(t=>({id:t.uuid,name:t.name,img:t.texture.src})),choose);ally=fromUuidSync(id,{strict:false})?.actor.uuid;}
  if(!target?.actor||distanceAt(source,target)>convertRange(5)+.01)throw Error('Цель должна быть в пределах 5 футов.');
  await helpEffect(target.actor,actor,{helpAttack:{edition:legacy?'2014':'2024',ally,helper:actor.uuid,disposition:source.disposition}});
  tx.results.push({name:target.name,outcome:legacy?'Преимущество на первую атаку выбранного союзника':'Преимущество на следующую атаку союзника'});return;
 }
 const allyId=await selected(tx,'help:ally',actor,'Кому помочь',allies.map(t=>({id:t.uuid,name:t.name,img:t.texture.src,detail:Math.round(distanceAt(source,t))+' '+canvas.scene.grid.units})),choose),ally=fromUuidSync(allyId,{strict:false}),checks=helpChecks(actor,legacy,ally?.actor);
 const check=await selected(tx,'help:check',actor,legacy?'Какой проверке помочь':'Выберите свой освоенный навык или инструмент',checks,choose),[kind,key]=check.split(':');
 // Neither edition lets software infer that two creatures can perform a
 // fictional task together. Preserve the rules' explicit GM adjudication.
 const before=fingerprint(capture(tx.scope)),clock=turn(),accepted=await rpc(gm(),'choose',{actor:actor.uuid,title:`Помощь проверке · ${actor.name} → ${ally.name}`,choices:[{id:'allow',name:'Совместная задача возможна',detail:checks.find(r=>r.id===check).name+' · достаточно близко для словесной или физической помощи'}]});guard(tx,before,clock);if(accepted!=='allow')throw Error('Мастер не подтвердил возможность помочь этой задаче.');
 if(!legacy&&!helpChecks(actor).some(r=>r.id===check))throw Error('В редакции 2024 нужно владеть выбранным навыком или инструментом.');
 await helpEffect(ally.actor,actor,{helpCheck:{kind,key}});tx.results.push({name:ally.name,outcome:'Преимущество на следующую подходящую проверку'});
}
function helpRule(effect,actor,kind,config={}){
 if(!live(effect)||!helpCreature(actor)||!helpCreature(effect.parent))return false;const rule=effect.getFlag(ID,'recipe');
 if(kind==='check'&&rule?.helpCheck&&effect.parent.uuid===actor.uuid){const h=rule.helpCheck;return h.kind==='skill'?config.skill===h.key:h.kind==='tool'?config.tool===h.key:!config.skill&&!config.tool&&config.ability===h.key;}
 if(kind==='attack'&&rule?.helpAttack){const h=rule.helpAttack,target=config.nativeFlowHelpTarget&&fromUuidSync(config.nativeFlowHelpTarget,{strict:false}),attacker=tokenOf(actor);return target?.actor?.uuid===effect.parent.uuid&&actor.uuid!==h.helper&&(h.ally?actor.uuid===h.ally:attacker?.disposition===h.disposition);}
 return false;
}
export function matchingHelp(actor,kind,config={}){return actors().flatMap(a=>a.effects.filter(e=>helpRule(e,actor,kind,config)));}
export function configureHelpRoll(actor,kind,config){
 const effects=matchingHelp(actor,kind,config);if(!effects.length)return;
 for(const r of config.rolls??[]){r.options??={};if(!r.options.nativeFlowNoAdvantage)r.options.advantage=true;r.options.nativeFlowHelpEffects=effects.map(e=>e.uuid);r.options.nativeFlowHelpTarget=config.nativeFlowHelpTarget;}
}
export function helpRollEffects(spec,raw){
 const actor=fromUuidSync(spec.actor,{strict:false});if(!actor)return[];const options=raw?.[0]?.options??{},config={...spec.config,nativeFlowHelpTarget:options.nativeFlowHelpTarget??spec.config?.nativeFlowHelpTarget};
 return [...new Set(raw.flatMap(r=>r.options?.nativeFlowHelpEffects??[]))].map(uuid=>fromUuidSync(uuid,{strict:false})).filter(e=>helpRule(e,actor,spec.kind,config));
}
export async function consumeHelpRoll(tx,spec,raw){const effects=helpRollEffects(spec,raw);for(const effect of effects){if(!tx.scope?.includes(effect.parent.uuid))throw Error('Цель помощи не включена в снимок действия.');await effect.delete();(tx.helpConsumed??=[]).push(effect.uuid);}return effects.length;}
export function registerHelpRolls(){
 Hooks.on('dnd5e.preRollD20TestV2',config=>{const kinds=(config.hookNames??[]).map(k=>k.toLowerCase());if(!kinds.some(k=>['skill','abilitycheck','tool','toolcheck'].includes(k))||kinds.includes('initiativedialog'))return;const actor=config.subject?.documentName==='Actor'?config.subject:config.subject?.actor;if(actor)configureHelpRoll(actor,'check',config);});
 Hooks.on('dnd5e.preRollAttackV2',(config,_dialog,message)=>{const a=config.subject;if(!a?.actor)return;if(!config.nativeFlowHelpTarget){const ts=message?.data?.system?.targets??[],t=ts.length===1&&ts[0];config.nativeFlowHelpTarget=t?.token??t?.uuid??(game.user.targets.size===1?[...game.user.targets][0].document.uuid:null);}configureHelpRoll(a.actor,'attack',config);});
}
