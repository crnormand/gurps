import { DamageRoll } from '@rules/combat/damage/damage-roll.js'

export interface Maneuver {
  modifyDamage: (damage: DamageRoll) => DamageRoll
}

export namespace Maneuvers {
  export const list: Record<string, Maneuver> = {}
}

// Create an All-Out Attack (Strong) maneuver
Maneuvers.list['aoa_strong'] = {
  modifyDamage: (damage: DamageRoll) => {
    if (damage.numberDice > 1) return damage.add(damage.numberDice)
    else return damage.add(2)
  },
}
