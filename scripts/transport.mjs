import {ID} from './rules.mjs';
const handlers=new Map(),pending=new Map(),seen=new Map();
export const gm=()=>game.users.activeGM;
export const isGM=()=>game.user.id===gm()?.id;
export const owner=actor=>game.users.find(u=>u.active&&!u.isGM&&u.character?.uuid===actor.uuid&&actor.testUserPermission(u,'OWNER'))??game.users.find(u=>u.active&&!u.isGM&&actor.testUserPermission(u,'OWNER'))??gm();
export function handle(name,handler,{authority='gm'}={}){handlers.set(name,{handler,authority});}
function send(packet){if(packet.to===game.user.id)queueMicrotask(()=>receive(packet,game.user.id));else game.socket.emit(`module.${ID}`,packet);}
export function rpc(user,name,data,timeout=600000){
 if(!user?.active)throw new Error('Нужен подключённый владелец персонажа или мастер.');
 const id=foundry.utils.randomID();
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(new Error('Ответ не получен. Применение остановлено; проверьте карточку.'));},timeout);pending.set(id,{user:user.id,resolve,reject,timer});send({core:1,id,to:user.id,name,data});});
}
async function receive(p,sender){
 if(p?.core!==1||p.to!==game.user.id||!game.users.get(sender)?.active)return;
 if(p.name==='response'){
  const req=pending.get(p.id);if(!req||req.user!==sender)return;pending.delete(p.id);clearTimeout(req.timer);
  if(p.error)req.reject(new Error(p.error));else req.resolve(p.data);return;
 }
 const h=handlers.get(p.name);if(!h)return;
 if(h.authority==='gm'&&sender!==gm()?.id)return;
 if(h.authority==='owner'&&!isGM())return;
 const key=`${sender}:${p.id}`;
 if(seen.has(key)){send(await seen.get(key));return;}
 const task=(async()=>{try{return {core:1,id:p.id,to:sender,name:'response',data:await h.handler(p.data,game.users.get(sender))};}catch(e){console.error('Native Flow',p.name,e);return {core:1,id:p.id,to:sender,name:'response',error:e.message};}})();
 seen.set(key,task);send(await task);if(seen.size>500)seen.delete(seen.keys().next().value);
}
export function registerTransport(){game.socket.on(`module.${ID}`,receive);}
