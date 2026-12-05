// Native AdvancementManager projection only: all progression runs on a detached
// Actor and the pre-completion hook prevents any world document commit.
const copy=value=>foundry.utils.deepClone(value);
const sourceKey=item=>item._stats.compendiumSource??item.flags.dnd5e?.sourceId??item.system.identifier??item.id;
const flowKey=flow=>`${sourceKey(flow.item)}:${flow.advancement.id}:${flow.level}`;
function detachedActor(actor,data=actor.toObject()){
 const Native=CONFIG.Actor.documentClass,uuid=actor.uuid;
 class ProjectionActor extends Native{get uuid(){return uuid;}}
 return new ProjectionActor(data);
}
export async function projectAdvancement(manager,{interactive=false,inputs={},inputProvider=null}={}){
 const records={},wrapped=new WeakSet();let result,completed=false,projectionError;
 return new Promise((resolve,reject)=>{
  const cleanup=()=>{clearInterval(timer);Hooks.off('dnd5e.preAdvancementManagerRender',renderHook);Hooks.off('dnd5e.preAdvancementManagerComplete',completeHook);};
  const close=manager.close.bind(manager);
  manager.close=async options=>{const value=await close(options);if(!manager.rendered){cleanup();if(projectionError)reject(projectionError);else resolve(completed?{data:result,inputs:records}:null);}return value;};
  const renderHook=Hooks.on('dnd5e.preAdvancementManagerRender',current=>{
   if(current!==manager||!manager.step?.flow)return;const flow=manager.step.flow,adv=flow.advancement,key=flowKey(flow);
   if(!wrapped.has(adv)){
    const apply=adv.apply;adv.apply=async function(level,data={},options={}){try{const result=await apply.call(this,level,data,options);if(!options.initial)records[`${sourceKey(this.item)}:${this.id}:${level}`]=copy(data);return result;}catch(e){if(!interactive)projectionError=e;throw e;}};wrapped.add(adv);
   }
   if(!interactive)flow.getAutomaticApplicationValue=async()=>{try{
    // Native reverse/delete/restore steps need no new character choices.
    if(manager.step.automatic||manager.step.type!=='forward')return {};
    if(Object.hasOwn(inputs,key))return copy(inputs[key]);
    const automatic=inputProvider?await inputProvider(flow):await adv.automaticApplicationValue(flow.level);
    if(automatic===false){projectionError=new Error(`Нужен выбор развития: ${flow.item.name} / ${adv.title||adv.type}`);void manager.close({skipConfirmation:true});return false;}return automatic;
   }catch(error){projectionError=error;void manager.close({skipConfirmation:true});return false;}};
  });
  const completeHook=Hooks.on('dnd5e.preAdvancementManagerComplete',current=>{if(current!==manager)return;result=manager.clone.toObject();completed=true;return false;});
  const started=Date.now(),timer=setInterval(()=>{
   if(!interactive&&manager.step?.error)projectionError=manager.step.error;
   if(Date.now()-started>600000)projectionError=new Error('Время выбора расовых особенностей истекло.');
   if(projectionError)void manager.close({skipConfirmation:true});
  },200);
  manager.render(true).catch(error=>{projectionError=error;void manager.close({skipConfirmation:true});});
 });
}
export async function projectRaceReplacement(actor,race,{interactive=false,inputs={},inputProvider=null,sourceRules=null,requiredGrants=false}={}){
 if(actor.type!=='character'||race.type!=='race')throw new Error('Для смены расы нужен персонаж и родная раса dnd5e.');
 const Manager=dnd5e.applications.advancement.AdvancementManager;let host=detachedActor(actor);
 // Old imports often copied racial base speeds/senses into the Actor. Native
 // prepareRace keeps explicit Actor values, so release only values equal to
 // the old race (or empty defaults). Different manual/non-racial values and
 // all class/effect modifiers remain authored on the Actor.
 const oldRace=host.itemTypes.race[0],release={};
 for(const [field,group,keys] of [['movement','speeds',Object.keys(CONFIG.DND5E.movementTypes)],['senses','ranges',Object.keys(CONFIG.DND5E.senses)]])for(const key of keys){
  const value=host._source.system.attributes[field]?.[group]?.[key],prior=oldRace?.system[field]?.[group]?.[key];
  if(value==null||Number(value)===0||prior!=null&&String(value)===String(prior)||!host._source.system.details.race&&field==='movement'&&key==='walk'&&Number(value)===30)release[`system.attributes.${field}.${group}.${key}`]=field==='movement'?'':null;
 }
 if(Object.keys(release).length)host.updateSource(release);

 for(const old of [...host.itemTypes.race]){
  const remove=Manager.forDeletedItem(host,old.id,{automaticApplication:true,showVisualizer:false});
  if(remove.steps.length){const value=await projectAdvancement(remove);if(!value)return null;host=detachedActor(actor,value.data);}
  else{host.items.delete(old.id);host.reset();}
 }
 const data=game.items.fromCompendium(race);delete data._id;if(sourceRules)data.system.source.rules=sourceRules;
 // The confirmed PHB racial features are grants, not optional training. The
 // older pack marked these rows optional; normalize only the requested draft.
 if(requiredGrants)for(const step of Object.values(data.system.advancement??{}))if(step.type==='ItemGrant')step.configuration.optional=false;
 const add=Manager.forNewItem(host,data,{automaticApplication:!interactive,showVisualizer:false});
 // Native RaceData._onCreate links system.details.race after the world create.
 // Projection intentionally stops before that commit; mirror this source link
 // only on the detached clone so native race speed/senses prepare normally.
 const added=add.clone.itemTypes.race.find(i=>i._stats.compendiumSource===race.uuid)??add.clone.itemTypes.race[0];
 if(added)add.clone.updateSource({'system.details.race':added.id});
 if(!add.steps.length)return {data:add.clone.toObject(),inputs:{}};
 return projectAdvancement(add,{interactive,inputs,inputProvider});
}
