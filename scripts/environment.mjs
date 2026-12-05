import {ID} from './rules.mjs';
import {convertRange} from './opportunity.mjs';
import {identifier} from './library.mjs';
export const environmentChoices={sensory:{name:'Безвредный стихийный эффект',seconds:1,size:1},ignite:{name:'Зажечь свечу, факел или небольшой костёр',seconds:1,size:1},extinguish:{name:'Погасить свечу, факел или небольшой костёр',seconds:1,size:1},warm:{name:'Нагреть до 1 фунта неживой материи',seconds:3600,size:1},cool:{name:'Охладить до 1 фунта неживой материи',seconds:3600,size:1},shape:{name:'Придать стихии форму в кубе 1 фут',seconds:60,size:1},freeze:{name:'Обратить воду в лёд',seconds:null},melt:{name:'Обратить лёд в воду',seconds:null},reshape:{name:'Изменить форму льда',seconds:null}};
export async function environmentOptions(a){
 const water=identifier(a.item)==='shape-the-flowing-river',choices=Object.entries(environmentChoices).filter(([id])=>water?['freeze','melt','reshape'].includes(id):!['freeze','melt','reshape'].includes(id));
 const content='<p>'+(water?'Выберите существующие воду или лёд. Изменение не может ловить существ в ловушку или причинять им урон.':'Выберите предмет или участок сцены. Эффект безвреден; мастер определяет взаимодействие с нарисованным окружением.')+'</p><label>Эффект <select name="effect">'+choices.map(([id,c])=>'<option value="'+id+'">'+c.name+'</option>').join('')+'</select></label>'+(water?'<label>Сторона области (до 30 футов) <input name="size" type="number" value="30" min="1" max="30"></label><label>Масштаб изменения (не более половины стороны) <input name="change" type="number" value="15" min="0" max="15"></label><label><input name="suitable" type="checkbox"> Это вода/лёд; изменение без ловушки и урона</label>':'');
 return foundry.applications.api.DialogV2.wait({modal:true,window:{title:a.item.name},position:{width:480},content,buttons:[{action:'continue',label:'Выбрать место',default:true,callback:(_e,b)=>({effect:b.form.elements.effect.value,...(water?{size:Number(b.form.elements.size.value),change:Number(b.form.elements.change.value),suitable:b.form.elements.suitable.checked}:{})})},{action:'cancel',label:'Отмена',callback:()=>false}],close:()=>false,rejectClose:false});
}
export function validateEnvironment(a,config={}){
 const choice=environmentChoices[config.effect],water=identifier(a.item)==='shape-the-flowing-river';if(!choice||water!==['freeze','melt','reshape'].includes(config.effect))throw new Error('Выберите допустимый стихийный эффект.');
 if(water&&(!config.suitable||!Number.isFinite(config.size)||config.size<=0||config.size>30||!Number.isFinite(config.change)||config.change<0||config.change>config.size/2))throw new Error('Нужны вода/лёд, область до 30 футов и изменение не более половины её стороны, без ловушки или урона.');
 return {...choice,size:choice.size??config.size};
}
export function environmentPlacement(a,config={}){
 const choice=validateEnvironment(a,config);return a.item.clone({['system.activities.'+a.id+'.target.override']:true,['system.activities.'+a.id+'.target.template']:{type:'cube',size:String(choice.size),units:'ft',count:'1'}},{keepId:true}).system.activities.get(a.id);
}
export function environmentGeometry(a,data,config={}){
 const choice=validateEnvironment(a,config),unit=canvas.scene.grid.size/canvas.scene.grid.distance,source=a.getUsageToken()??canvas.scene.tokens.find(t=>t.actor?.uuid===a.actor.uuid),shapes=data?.flatMap(d=>d.shapes)??[],limit=convertRange(choice.size)*unit;
 if(shapes.length!==1||!['rectangle','polygon'].includes(shapes[0].type))throw new Error('Нужна одна квадратная область.');
 const s=shapes[0];if(s.type==='rectangle'&&(!(s.width>0)||!(s.height>0)||s.width>limit+1||s.height>limit+1))throw new Error('Размер области превышает допустимый.');
 if(s.type==='polygon'){const x=s.points.filter((_,i)=>i%2===0),y=s.points.filter((_,i)=>i%2===1);if(x.length!==4||Math.hypot(x[1]-x[0],y[1]-y[0])>limit+1||Math.hypot(x[2]-x[1],y[2]-y[1])>limit+1)throw new Error('Нужна квадратная область допустимого размера.');}
 const elevation=Number(data[0].flags?.[ID]?.areaElevation??source.elevation);if(!Number.isFinite(elevation))throw new Error('Недопустимая высота области.');
 return [{shapes,elevation:{bottom:elevation,top:elevation+convertRange(choice.size)},levels:[source._source.level],restriction:{enabled:false}}];
}
