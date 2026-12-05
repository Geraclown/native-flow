import {ID} from './rules.mjs';
export const bindingActivityId='nfWandEscape0000';
export function addBindingAid(source,rule){
 if(rule?.id!=='Dl26fPuazWt0mxeh')return;
 source.system.activities[bindingActivityId]={_id:bindingActivityId,type:'utility',name:'Помощь в освобождении',activation:{type:'reaction',value:1},consumption:{targets:[{type:'itemUses',target:'',value:'1',scaling:{mode:'',formula:''}}],spellSlot:false},target:{affects:{type:'self'}},flags:{[ID]:{bindingAid:true,independentActivity:true}}};
 source.flags??={};source.flags[ID]??={};source.flags[ID].bindingAdapter=1;
}
export function bindingActivity(actor){
 return actor?.items.contents.filter(i=>i._stats.compendiumSource==='Compendium.laaru-dnd5-hw.items.Item.Dl26fPuazWt0mxeh'&&i.system.source.rules==='2014'&&i.system.equipped&&!i.system.container&&!i.getFlag(ID,'dropped')&&i.system.quantity===1&&i.system.magicAvailable!==false&&(i.system.attunement!=='required'||i.system.attuned)&&i.system.uses.value>0).map(i=>i.system.activities.get(bindingActivityId)).find(a=>a?.flags?.[ID]?.bindingAid)??null;
}
/** An ability score alone does not establish what a saving throw avoids. */
export function bindingSaveContext(activity,p={}){
 if(!activity)return null;
 const statuses=new Set([p.effect?.status,...(p.effect?.statuses??[])]);
 for(const ref of activity.effects??[]){const e=activity.item.effects?.get(ref._id??ref.id);for(const s of e?.statuses??[])statuses.add(s);}
 return ['paralyzed','restrained'].find(s=>statuses.has(s))??null;
}
export function bindingEligible(spec,{native=false}={}){
 if(spec.kind==='save'&&spec.config?.saveType!=='death')return native&&!spec.config?.bindingContext||['paralyzed','restrained'].includes(spec.config?.bindingContext);
 return spec.kind==='check'&&spec.config?.bindingContext==='grappleEscape';
}
export function bindingAdvantage(spec){
 const config=structuredClone(spec.config??{});config.nativeFlowBindingApplied=true;config.rolls=config.rolls?.length?config.rolls:[{}];
 config.rolls=config.rolls.map(r=>({...r,options:{...r.options,advantage:true}}));return{...spec,config};
}
