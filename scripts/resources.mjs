// Resource links belong to the character, not to the compendium author's actor.
import {canonicalUuid} from './compatibility.mjs';
const supported=new Set(['itemUses','material']);
const list=value=>value?.contents??(Array.isArray(value)?value:Object.values(value??{}));
const itemId=item=>item.id??item._id;
const activities=item=>list(item.system?.activities);
// Fifthpendium 5.x class features sometimes reference the Metamagic feature as
// the sorcery-point pool. In dnd5e 6 that feature has no uses: Font of Magic owns
// the pool. Restrict this correction to that source and an empty legacy pool.
function legacyPool(item,cost,items){
  const source=item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??'';
  if(cost.type!=='itemUses'||!source.startsWith('Compendium.fifthpendium.'))return null;
  const old=resolve(items,cost.target);
  if(old?.system?.identifier!=='metamagic'||old.system.uses?.max)return null;
  const pool=resolve(items,'font-of-magic');return pool?.system?.uses?.max?pool:null;
}
const resolve=(items,target)=>{
  const exact=items.find(i=>itemId(i)===target);if(exact)return exact;
  const matches=items.filter(i=>i.system?.identifier===target||canonicalUuid(i._stats?.compendiumSource??i.flags?.dnd5e?.sourceId??i.flags?.['native-flow']?.laaruSource)===canonicalUuid(target));
  return matches.length===1?matches[0]:null;
};

/** Save semantic references before replacing activities with an automation template. */
export function captureResourceBindings(item,items){
  const bindings=[];
  for(const activity of activities(item))for(const cost of activity.consumption?.targets??[]){
    if(!supported.has(cost.type)||!cost.target)continue; // Empty target means this item.
    const resource=resolve(items,cost.target);if(!resource)continue;
    bindings.push({activityId:itemId(activity),activityType:activity.type,
      activityIdentifier:activity.identifier??activity.midiProperties?.identifier??'',
      costType:cost.type,resourceId:itemId(resource),resourceIdentifier:resource.system?.identifier??'',
      resourceSource:resource._stats?.compendiumSource??''});
  }
  return bindings;
}

/** Repair only unambiguous missing links. Never guess a resource or change its cost. */
export function planResourceLinks(item,items,bindings=[]){
  const updates={},repaired=[],unresolved=[];
  for(const activity of activities(item)){
    const costs=activity.consumption?.targets??[];
    const next=costs.map(c=>({...c}));let changed=false;
    for(let index=0;index<costs.length;index++){
      const cost=costs[index];
      const source=item._stats?.compendiumSource??item.flags?.dnd5e?.sourceId??'';
      // The source moved a feature's limited uses onto its activity, but left
      // the consumption entry pointing at the now-empty parent item.
      if(cost.type==='itemUses'&&!cost.target&&source.startsWith('Compendium.fifthpendium.')&&!item.system?.uses?.max&&activity.uses?.max){
        next[index].type='activityUses';changed=true;
        repaired.push({activityId:itemId(activity),index,from:'itemUses',to:'activityUses',reason:'native-activity-pool'});continue;
      }
      if(!supported.has(cost.type)||!cost.target)continue;
      const alias=legacyPool(item,cost,items);
      if(!alias&&items.some(i=>itemId(i)===cost.target))continue;
      let resource=alias??resolve(items,cost.target);
      if(!resource){
        let candidates=bindings.filter(b=>b.costType===cost.type);
        const exact=candidates.filter(b=>b.activityId===itemId(activity));
        const identifier=activity.identifier??activity.midiProperties?.identifier;
        const semantic=identifier?candidates.filter(b=>b.activityIdentifier===identifier):[];
        const typed=candidates.filter(b=>b.activityType===activity.type);
        candidates=exact.length?exact:semantic.length?semantic:typed.length?typed:candidates;
        const resolved=candidates.map(b=>items.find(i=>itemId(i)===b.resourceId)??
          (b.resourceIdentifier?resolve(items,b.resourceIdentifier):null)??
          (b.resourceSource?resolve(items,b.resourceSource):null)).filter(Boolean);
        const unique=[...new Map(resolved.map(i=>[itemId(i),i])).values()];
        // Missing references among multiple possible pools must remain an explicit error.
        if(unique.length===1&&resolved.length===candidates.length)resource=unique[0];
      }
      if(resource){next[index].target=itemId(resource);changed=true;
        repaired.push({activityId:itemId(activity),index,from:cost.target,to:itemId(resource),...(alias?{reason:'legacy-sorcery-points-pool'}:{})});
      }else unresolved.push({itemId:itemId(item),item:item.name,activityId:itemId(activity),activity:activity.name??activity.type,index,target:cost.target});
    }
    if(changed)updates[`system.activities.${itemId(activity)}.consumption.targets`]=next;
  }
  return {updates,repaired,unresolved};
}

export async function repairActorResources(actor){
  if(!actor?.isOwner)return {repaired:[],unresolved:[]};
  const result={repaired:[],unresolved:[]},updates=[];
  for(const item of actor.items){
    const plan=planResourceLinks(item,actor.items.contents,item.getFlag('native-flow','resourceBindings')??[]);
    result.repaired.push(...plan.repaired);result.unresolved.push(...plan.unresolved);
    if(Object.keys(plan.updates).length)updates.push({_id:item.id,...plan.updates});
  }
  if(updates.length)await actor.updateEmbeddedDocuments('Item',updates);
  return result;
}

export async function preserveResourceBindings(item){
  if(!item.actor)return;
  const previous=item.getFlag('native-flow','resourceBindings')??[];
  const captured=captureResourceBindings(item,item.actor.items.contents);
  // Keep recovery metadata if the current template is already damaged.
  if(captured.length)await item.setFlag('native-flow','resourceBindings',captured);
  return captured.length?captured:previous;
}
