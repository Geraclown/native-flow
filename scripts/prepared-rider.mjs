/** Read declarative values left by prior preparation. No third-party macro executes. */
export function preparedRiderDamage(activity,target,weaponType){
 const config=activity.flags?.cat?.genericConfig?.['chris-premades']?.attackRider;
 if(!config||typeof config.bonus!=='string'||!config.bonus.trim()||activity.damage?.parts?.length)return null;
 let formula=config.bonus;
 const scaling=Number(activity.item.getFlag('dnd5e','scaling'))||0;
 if(activity.item.type==='spell'&&scaling>0)formula=new CONFIG.Dice.DamageRoll(formula,activity.getRollData()).alter(1,scaling).formula;
 const creatureType=target.actor.system.details.type?.value??target.actor.system.details.type;
 if(config.creatureTypeBonus&&config.targetCreatureTypes?.includes(creatureType))formula+=` + ${config.creatureTypeBonus}`;
 const type=config.bonusDamageType||weaponType;
 if(!CONFIG.DND5E.damageTypes[type])throw new Error('В сохранённой добавке не указан допустимый тип урона.');
 return {formula,type};
}
