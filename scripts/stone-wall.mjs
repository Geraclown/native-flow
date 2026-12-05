import {ID,escapeHTML} from './rules.mjs';
import {actors,clone,isRestoring,incapacitated} from './state.mjs';
import {convertRange} from './opportunity.mjs';
import {isGM} from './transport.mjs';

const px=feet=>convertRange(feet)/canvas.scene.grid.distance*canvas.scene.grid.size;
const center=t=>({x:t.x+t.width*canvas.scene.grid.size/2,y:t.y+t.height*canvas.scene.grid.size/2});
const rule=e=>e.getFlag(ID,'recipe')?.area;
const stone=e=>rule(e)?.kind==='stoneWall';
const walls=()=>actors().flatMap(a=>a.effects.filter(stone));
const segment=s=>{const r=s.rotation*Math.PI/180;return [s.x,s.y,s.x+Math.cos(r)*s.length,s.y+Math.sin(r)*s.length];};
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<=1;

export async function stoneOptions(a){
 return foundry.applications.api.DialogV2.wait({modal:true,window:{title:a.item.name},position:{width:480},content:'<p>10 соединённых панелей. Камень должен опираться на существующий камень; поддержку и обрушение оценивает мастер. Для моста размер панелей уменьшается вдвое ради опор.</p><label>Форма <select name="form"><option value="line">Прямая стена</option><option value="ring">Замкнутая стена</option><option value="panels">Панели отдельно</option><option value="bridge">Горизонтальный мост</option></select></label><label>Панели <select name="thickness"><option value="6">10 × 10 футов · 6 дюймов · 180 HP</option><option value="3">20 × 10 футов · 3 дюйма · 90 HP</option></select></label><label><input name="supported" type="checkbox"> Есть опора из существующего камня</label>',buttons:[{action:'continue',label:'Разместить',default:true,callback:(_e,b)=>({form:b.form.elements.form.value,thickness:Number(b.form.elements.thickness.value),supported:b.form.elements.supported.checked})},{action:'cancel',label:'Отмена',callback:()=>false}],close:()=>false,rejectClose:false});
}
export function validateStoneOptions(config={}){
 if(!config.supported)throw new Error('Для каменной стены необходима опора из существующего камня.');
 if(!['line','ring','panels','bridge'].includes(config.form??'line')||![3,6].includes(config.thickness??6))throw new Error('Некорректная форма каменной стены.');
}
export function stonePlacement(a,config={}){
 const width=((config.thickness??6)===6?10:20)/(config.form==='bridge'?2:1),ring=config.form==='ring',count=config.form==='panels'?10:1;
 return a.item.clone({['system.activities.'+a.id+'.target.override']:true,['system.activities.'+a.id+'.target.template']:{type:ring?'sphere':'line',size:String(ring?width/(2*Math.sin(Math.PI/10)):count===10?width:width*10),width:String(config.form==='bridge'?10:(config.thickness??6)/12),height:'10',units:'ft',count:String(count),contiguous:count===10}},{keepId:true}).system.activities.get(a.id);
}
/** Derive exactly ten legal segments from native placed geometry. */
export function stoneGeometry(a,data,config={}){
 validateStoneOptions(config);const source=a.getUsageToken()??canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid),thickness=config.thickness??6,bridge=config.form==='bridge',length=px((thickness===6?10:20)/(bridge?2:1)),height=convertRange(bridge?thickness/12:10),elevation=Number(data?.[0]?.flags?.[ID]?.areaElevation??source.elevation),input=data?.flatMap(d=>d.shapes)??[],segments=[];
 if(!Number.isFinite(elevation))throw new Error('Недопустимая высота стены.');
 if(config.form==='ring'){
  if(input.length!==1||input[0].type!=='circle')throw new Error('Нужен круг для замкнутой стены.');
  const c=input[0],radius=length/(2*Math.sin(Math.PI/10));if(Math.abs(c.radius-radius)>1)throw new Error('Размер кольца не соответствует десяти панелям.');
  for(let n=0;n<10;n++){const q=n*Math.PI/5,r=(n+1)*Math.PI/5;segments.push([c.x+radius*Math.cos(q),c.y+radius*Math.sin(q),c.x+radius*Math.cos(r),c.y+radius*Math.sin(r)]);}
 }else if(config.form==='panels'){
  if(input.length!==10||input.some(s=>s.type!=='line'||Math.abs(s.length-length)>1))throw new Error('Нужно десять панелей допустимого размера.');
  segments.push(...input.map(segment));
  const reached=new Set([0]);for(let loop=0;loop<10;loop++)for(let n=0;n<10;n++)if(!reached.has(n)&&[...reached].some(k=>[segments[k].slice(0,2),segments[k].slice(2)].some(p=>[segments[n].slice(0,2),segments[n].slice(2)].some(q=>near(p,q)))))reached.add(n);
  if(reached.size!==10)throw new Error('Все панели должны быть соединены.');
 }else{
  if(input.length!==1||input[0].type!=='line'||Math.abs(input[0].length-length*10)>1)throw new Error('Длина стены не соответствует десяти панелям.');
  const s=input[0],r=s.rotation*Math.PI/180,dx=Math.cos(r)*length,dy=Math.sin(r)*length;for(let n=0;n<10;n++)segments.push([s.x+n*dx,s.y+n*dy,s.x+(n+1)*dx,s.y+(n+1)*dy]);
 }
 return segments.map(([x,y,u,v])=>({shapes:[{type:'line',x,y,length:Math.hypot(u-x,v-y),rotation:Math.atan2(v-y,u-x)*180/Math.PI,width:px(bridge?10:thickness/12)}],elevation:{bottom:elevation,top:elevation+height},levels:[source._source.level],restriction:{enabled:false}}));
}
export function stoneSegments(geometry){return geometry.map(g=>segment(g.shapes[0]));}
function crossing(a,b,c){
 const [x,y,u,v]=c,dx=b.x-a.x,dy=b.y-a.y,ex=u-x,ey=v-y,den=dx*ey-dy*ex;if(Math.abs(den)<1e-8)return false;
 const t=((x-a.x)*ey-(y-a.y)*ex)/den,q=((x-a.x)*dy-(y-a.y)*dx)/den;return t>1e-5&&t<=1+1e-5&&q>=-1e-5&&q<=1+1e-5;
}
/** Detect newly enclosed cells with existing movement walls included. */
export function stoneEncloses(token,geometry,extra=stoneSegments(geometry)){
 if(!geometry.length||token.elevation>=geometry[0].elevation.top||token.elevation+(token.depth??1)*canvas.scene.grid.distance<=geometry[0].elevation.bottom)return false;
 const p=center(token),old=canvas.scene.walls.filter(w=>w.move).map(w=>w.c),linked=[...extra],pending=[...old];
 for(let n=0;n<old.length&&pending.length;n++){let added=false;for(let i=pending.length-1;i>=0;i--){const s=pending[i];if(linked.some(t=>[s.slice(0,2),s.slice(2)].some(v=>[t.slice(0,2),t.slice(2)].some(w=>near(v,w)))||crossing({x:s[0],y:s[1]},{x:s[2],y:s[3]},t))){linked.push(s);pending.splice(i,1);added=true;}}if(!added)break;}
 const xs=linked.flatMap(s=>[s[0],s[2]]),ys=linked.flatMap(s=>[s[1],s[3]]),step=px(5),bounds={l:Math.min(...xs)-step*2,r:Math.max(...xs)+step*2,t:Math.min(...ys)-step*2,b:Math.max(...ys)+step*2};
 if(p.x<bounds.l||p.x>bounds.r||p.y<bounds.t||p.y>bounds.b)return false;
 const escape=segments=>{const queue=[p],seen=new Set(['0,0']);for(let n=0;n<queue.length&&n<4096;n++){const q=queue[n];if(q.x<bounds.l||q.x>bounds.r||q.y<bounds.t||q.y>bounds.b)return true;for(const [dx,dy] of [[step,0],[-step,0],[0,step],[0,-step]]){const r={x:q.x+dx,y:q.y+dy},key=Math.round((r.x-p.x)/step)+','+Math.round((r.y-p.y)/step);if(!seen.has(key)&&!segments.some(s=>crossing(q,r,s))){seen.add(key);queue.push(r);}}}return false;};
 return escape(old)&&!escape([...old,...extra]);
}
export function stoneIntersecting(token,geometry){
 const p=center(token),halfWidth=token.width*canvas.scene.grid.size/2,halfHeight=token.height*canvas.scene.grid.size/2;
 for(const g of geometry){if(token.elevation>=g.elevation.top||token.elevation+(token.depth??1)*canvas.scene.grid.distance<=g.elevation.bottom)continue;const s=g.shapes[0],c=segment(s),dx=c[2]-c[0],dy=c[3]-c[1],length=Math.hypot(dx,dy),along=((p.x-c[0])*dx+(p.y-c[1])*dy)/length,across=((p.x-c[0])*(-dy)+(p.y-c[1])*dx)/length,radius=(Math.abs(dy)*halfWidth+Math.abs(dx)*halfHeight)/length,alongRadius=(Math.abs(dx)*halfWidth+Math.abs(dy)*halfHeight)/length;if(along>=-alongRadius&&along<=length+alongRadius&&Math.abs(across)<radius+s.width/2-.1){const distance=radius+s.width/2+.5;return [-1,1].map(side=>({side,x:token.x+(-dy/length)*(side*distance-across),y:token.y+(dx/length)*(side*distance-across),elevation:token.elevation}));}}
 return null;
}
let templateTask;
async function panelTemplate(){
 const existing=game.actors.find(a=>a.getFlag(ID,'stonePanelTemplate'));if(existing)return existing;
 return templateTask??=(Actor.create({name:'Native Flow · каменная панель',type:'npc',img:'icons/commodities/stone/stone-pile-grey.webp',ownership:{default:0},system:{attributes:{ac:{calcs:['flat'],flat:15},hp:{value:180,max:180},movement:{walk:0}},details:{type:{value:'custom',custom:'Объект'}},traits:{size:'lg',di:{value:['poison','psychic']},ci:{value:['blinded','charmed','deafened','frightened','paralyzed','petrified','poisoned','prone','restrained','stunned','unconscious']}}},flags:{[ID]:{stonePanelTemplate:true}}}).finally(()=>{templateTask=null;}));
}
export async function recordStonePanelDamage(token){
 const link=token?.getFlag(ID,'stonePanel');if(!link||isRestoring())return;
 const effect=fromUuidSync(link.effect,{strict:false});if(!effect)return;
 const area=clone(rule(effect)),panels=area.panels??Array.from({length:area.geometry.length},()=>({hp:(area.thickness??6)*30})),hp=Math.max(0,token.actor.system.attributes.hp.value);if(panels[link.index]?.hp===hp)return;
 panels[link.index]={hp};await effect.update({['flags.'+ID+'.recipe.area.panels']:panels});
}
/** Walls and selectable damageable panels are projections of the saved effect. */
export async function syncStoneAreas(areas){
 if(!isGM()||isRestoring())return;
 const all=areas.filter(a=>a.kind==='stoneWall'),desired=new Set(all.map(a=>a.effect.uuid));
 const stale=canvas.scene.tokens.filter(t=>t.getFlag(ID,'stonePanel')&&!desired.has(t.getFlag(ID,'stonePanel').effect));if(stale.length)await canvas.scene.deleteEmbeddedDocuments('Token',stale.map(t=>t.id));
 for(const area of all){
  const template=await panelTemplate(),thickness=area.thickness??6;
  for(const [index,g] of area.geometry.entries()){
   const hp=area.panels?.[index]?.hp??thickness*30,key=t=>t.getFlag(ID,'stonePanel')?.effect===area.effect.uuid&&t.getFlag(ID,'stonePanel')?.index===index,existing=canvas.scene.tokens.find(key),oldWalls=canvas.scene.walls.filter(w=>w.getFlag(ID,'persistentArea')===area.effect.uuid&&w.getFlag(ID,'index')===index),oldRegions=canvas.scene.regions.filter(r=>r.getFlag(ID,'persistentArea')===area.effect.uuid&&r.getFlag(ID,'index')===index);
   if(hp<=0){if(existing&&!existing.hidden)await existing.update({hidden:true});if(oldWalls.length)await canvas.scene.deleteEmbeddedDocuments('Wall',oldWalls.map(w=>w.id));if(oldRegions.length)await canvas.scene.deleteEmbeddedDocuments('Region',oldRegions.map(r=>r.id));continue;}
   const c=segment(g.shapes[0]),flags={[ID]:{persistentArea:area.effect.uuid,index,stoneBounds:g.elevation}};
   if(!oldWalls.length&&!area.bridge)await canvas.scene.createEmbeddedDocuments('Wall',[{c:c.map(Math.round),levels:g.levels,move:CONST.WALL_MOVEMENT_TYPES.NORMAL,sight:CONST.EDGE_SENSE_TYPES.NORMAL,light:CONST.EDGE_SENSE_TYPES.NORMAL,sound:CONST.EDGE_SENSE_TYPES.NORMAL,flags}]);
   if(!oldRegions.length)await canvas.scene.createEmbeddedDocuments('Region',[{...g,name:area.effect.name+' · '+(index+1),color:'#9b9587',visibility:CONST.REGION_VISIBILITY.ALWAYS,highlightMode:'coverage',flags,behaviors:[{type:'defineSurface',system:{placement:'both',move:true,sight:true,light:true,sound:true,occlusion:true,exposure:false,culling:false}}]}]);
   if(!existing){const size=canvas.scene.grid.size,token=await template.getTokenDocument({name:'Каменная панель '+(index+1),actorLink:false,x:(c[0]+c[2])/2-size/2,y:(c[1]+c[3])/2-size/2,width:1,height:1,elevation:g.elevation.bottom,disposition:0,texture:{src:'icons/commodities/stone/stone-pile-grey.webp',alpha:.65},displayBars:CONST.TOKEN_DISPLAY_MODES.OWNER,flags:{[ID]:{stonePanel:{effect:area.effect.uuid,index}}},delta:{system:{attributes:{hp:{max:thickness*30,value:hp}}}}});await canvas.scene.createEmbeddedDocuments('Token',[token.toObject()]);}
   else {if(existing.hidden)await existing.update({hidden:false});if(existing.actor.system.attributes.hp.value!==hp)await existing.actor.update({'system.attributes.hp.value':hp},{nativeFlowStoneSync:true});}
  }
  await syncStoneBridgeSurface(area);
 }
}

async function syncStoneBridgeSurface(area){
 const prior=canvas.scene.regions.find(r=>r.getFlag(ID,'persistentArea')===area.effect.uuid&&r.getFlag(ID,'stoneSurface'));
 const living=area.geometry.filter((_g,index)=>(area.panels?.[index]?.hp??area.thickness*30)>0);
 if(!area.bridge||!living.length){if(prior)await prior.delete();return;}
 // One native support surface spans panel seams; per-panel regions retain HP geometry.
 const data={shapes:living.flatMap(g=>g.shapes),elevation:living[0].elevation,levels:living[0].levels};
 if(prior){if(JSON.stringify(prior.toObject().shapes)!==JSON.stringify(data.shapes))await prior.update(data);return;}
 await canvas.scene.createEmbeddedDocuments('Region',[{...data,name:area.effect.name+' · поверхность моста',color:'#9b9587',visibility:CONST.REGION_VISIBILITY.LAYER,flags:{[ID]:{persistentArea:area.effect.uuid,stoneSurface:true}},behaviors:[{type:'defineSurface',system:{placement:'both',move:true,sight:true,light:true,sound:true,occlusion:true,exposure:false,culling:false}}]}]);
}

let registered=false;
export function registerStoneWall(){
 if(registered)return;registered=true;
 registerFiniteStoneEdges();
 // Selectable panel tokens are HP controls, not five-foot creatures. Native
 // Walls and defineSurface regions already contain their exact solid geometry.
 const omitPanels=(_space,_token,_options,found)=>{for(const t of found)if(t.document?.getFlag(ID,'stonePanel'))found.delete(t);};
 Hooks.on('dnd5e.determineOccupiedGridSpaceBlocking',omitPanels);
 Hooks.on('dnd5e.determineOccupiedGridSpaceDifficult',omitPanels);
 Hooks.on('updateActor',(actor,changes,options)=>{if(options.nativeFlowStoneSync||isRestoring()||!isGM())return;const token=actor.token;if(token?.getFlag(ID,'stonePanel')&&changes.system?.attributes?.hp)void recordStonePanelDamage(token).then(()=>game.modules.get(ID).api.syncAreas()).catch(e=>console.error('Native Flow stone panel',e));});
 // Native expiry removes dependent effects. Completing the entire duration
 // detaches the existing stone geometry; early loss simply removes it.
 Hooks.on('deleteActiveEffect',(effect,options)=>{
  if(!isGM()||isRestoring()||options.nativeFlowRestore||!stone(effect)||rule(effect).permanent||game.time.worldTime-effect.getFlag(ID,'started')<600)return;
  const data=effect.toObject();data.duration={value:null,units:'seconds',expiry:null};delete data.flags[ID].seconds;delete data.flags[ID].concentration;delete data.flags.dnd5e?.dependentOn;data.flags[ID].recipe.area.permanent=true;data.name+=' · постоянная';
  void effect.parent.createEmbeddedDocuments('ActiveEffect',[data],{keepId:true}).then(()=>game.modules.get(ID).api.syncAreas()).catch(e=>console.error('Native Flow permanent stone',e));
 });
}

/** Use the native polygon backend; limit only this module's tagged walls. */
export function stoneEdgeBlocks(bounds,origin,destination,edge,halfHeight=0){
 let elevation=origin.elevation??0;
 if(destination){const dx=destination.x-origin.x,dy=destination.y-origin.y,ex=edge.b.x-edge.a.x,ey=edge.b.y-edge.a.y,den=dx*ey-dy*ex;if(Math.abs(den)>1e-8){const t=((edge.a.x-origin.x)*ey-(edge.a.y-origin.y)*ex)/den;elevation+=Math.max(0,Math.min(1,t))*((destination.elevation??elevation)-elevation);}}
 return elevation+halfHeight>=bounds.bottom&&elevation-halfHeight<bounds.top;
}
function registerFiniteStoneEdges(){
 const wrapped=new Set(),destinationKey=Symbol('nativeFlowStoneDestination');
 for(const Backend of Object.values(CONFIG.Canvas.polygonBackends)){
  const proto=Backend.prototype;if(wrapped.has(proto)||typeof proto._testEdgeInclusion!=='function')continue;wrapped.add(proto);
  const inclusion=proto._testEdgeInclusion,collision=proto._testCollision;
  proto._testCollision=function(ray,mode,destination,...rest){const before=this[destinationKey];this[destinationKey]=destination;try{return collision.call(this,ray,mode,destination,...rest);}finally{this[destinationKey]=before;}};
  proto._testEdgeInclusion=function(edge,...rest){const doc=edge.object?.document??edge.object,bounds=doc?.getFlag?.(ID,'stoneBounds')??doc?.getFlag?.(ID,'areaBounds');if(bounds){const token=this.config.source?.object?.document,halfHeight=this.config.type==='move'&&token?.documentName==='Token'?(token.depth??1)*canvas.scene.grid.distance/2:0;if(!stoneEdgeBlocks(bounds,this.origin,this[destinationKey],edge,halfHeight))return false;}return inclusion.call(this,edge,...rest);};
 }
}



