import {ID} from './rules.mjs';
import {monkFeature,monkLevel} from './monk-2014.mjs';
import {clone,isRestoring,turn} from './state.mjs';
import {rpc,gm} from './transport.mjs';

export const slowFallFeature=actor=>monkFeature(actor,'slow-fall');
export const slowFallReduction=actor=>slowFallFeature(actor)?5*monkLevel(actor):0;
export function nativeFallSurface(token){
 const surface=token?._findSupportingSurface();return surface&&surface.elevation<token.elevation?surface:null;
}
export function fallActivity(actor){
 const id='nfNativeFall0000',item=new CONFIG.Item.documentClass({_id:id,name:'Падение',type:'feat',img:actor.img,system:{identifier:'native-fall',source:{rules:actor.system.source?.rules??'2014'},activities:{[id]:{_id:id,type:'damage',activation:{type:'special',value:0},range:{units:'self'},target:{affects:{type:'self'}},consumption:{targets:[],spellSlot:false},damage:{parts:[]}}}},flags:{[ID]:{mechanics:{nativeFall:true}}}},{parent:actor});
 return item.system.activities.get(id);
}
const contexts=new WeakMap();let nativePlummet,registered=false;
/** Preserve native surfaces, plummet motion and its configured fall formula.
 * Only the duplicate native damage card is suppressed: this transaction owns
 * the same roll, damage application and undo. */
export async function performNativeFall(token,tx,{move}){
 if(!nativePlummet)throw Error('Штатное падение ещё не подключено.');
 let rolls,mode=game.settings.get('core','messageMode');const before=Hooks.on('dnd5e.preRollDamageV2',(config,_dialog,message)=>{
  if(!message.data?.flags?.dnd5e?.context?.fall)return;
  config.nativeFlowFall=tx.id;mode=message.messageMode??message.rollMode??mode;message.create=false;
 });
 const configured=Hooks.on('dnd5e.postRollConfiguration',(rs,config)=>{if(config.nativeFlowFall===tx.id)for(const r of rs)r.options.nativeFlowFall=tx.id;});
 const after=Hooks.on('dnd5e.rollDamageV2',rs=>{if(rs[0]?.options.nativeFlowFall===tx.id)rolls=rs;});
 contexts.set(token,{tx,move});
 try{await nativePlummet.call(token);await token.object?.movementAnimationPromise;await token.actor._falling;}
 finally{contexts.delete(token);Hooks.off('dnd5e.preRollDamageV2',before);Hooks.off('dnd5e.postRollConfiguration',configured);Hooks.off('dnd5e.rollDamageV2',after);}
 if(!rolls?.length)return [];
 const privateRoll=['gm','blind','self','gmroll','blindroll','selfroll'].includes(mode);
 if(privateRoll)await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:token.actor}),flavor:'Урон падения',rolls:rolls.map(r=>r.toJSON()),whisper:['self','selfroll'].includes(mode)?[game.user.id]:game.users.filter(u=>u.isGM).map(u=>u.id),blind:['blind','blindroll'].includes(mode)});
 const packed=[];for(const r of rolls){if(game.dice3d&&!privateRoll)await game.dice3d.showForRoll(r,game.user,true);packed.push({private:privateRoll,total:r.total,formula:r.formula,options:clone(r.options),critical:!!r.isCritical,fumble:!!r.isFumble,data:r.toJSON(),dice:r.dice.map(d=>({faces:d.faces,total:d.total,results:d.results})),html:await r.render()});}
 return packed;
}
export function registerNativeFalls({isExecuting}){
 if(registered)return;registered=true;
 const install=()=>{
 const proto=CONFIG.Token.documentClass.prototype,nativeMove=proto.move;nativePlummet=proto.plummet;
 if(typeof nativePlummet!=='function')throw Error('dnd5e не зарегистрировал штатное падение.');
 proto.plummet=async function(){
  if(isRestoring())return nativePlummet.call(this);
  if(!this.actor?.statuses.has('falling')||!this.actor.isOwner)return;
  if(!nativeFallSurface(this))return nativePlummet.call(this);
  if(isExecuting())throw Error('Дождитесь завершения текущего действия перед падением.');
  return rpc(gm(),'native-fall',{token:this.uuid,turn:turn(),origin:{x:this.x,y:this.y,elevation:this.elevation}});
 };
 proto.move=function(path,options={}){
  const context=contexts.get(this);if(!context||options.nativeFlowAreasResolved)return nativeMove.call(this,path,options);
  const points=(Array.isArray(path)?path:[path]).map(p=>({x:this.x,y:this.y,elevation:this.elevation,...p}));
  return context.move(this,points,{...options,nativeFlowAreasResolved:true,nativeFlowOpportunityResolved:true},context.tx);
 };
 };
 // dnd5e installs TokenDocument5e at init. Register against the final native
 // class, whose own plummet method would shadow a pre-init base-class wrapper.
 if(game.ready)install();else Hooks.once('ready',install);
}

