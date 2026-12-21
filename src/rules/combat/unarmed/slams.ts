/**
 * Rules and calculations for Slams, Tramples, and Overruns in GURPS.
 */
import { DicePlusAdds } from '@rules/dice.js'
import { Maneuver } from '@rules/maneuvers/maneuver.js'
import { sizeSpeedRangeTable } from '@rules/tables/size-speed-range-table.js'

import { DamageRoll } from '../damage/damage-roll.js'

export namespace Combat {
  export interface SlamDamage {
    attackerDamage: DamageRoll
    defenderDamage: DamageRoll
  }

  export interface SlamParticipant {
    get damageThrust(): DicePlusAdds
    get maneuver(): Maneuver
    get shieldBonus(): number
  }

  export type SlamEffectType = 'unaffected' | 'fallsDown' | 'dxCheck'

  export interface SlamResult {
    attackerResult: SlamEffectType
    targetResult: SlamEffectType
  }

  // DFE40: Slams, Tramples, and Overruns.
  //
  // Attacker and Defender each roll their thrust-2 crushing damage on the other; as well, look up how many hexes
  // (yards) the Attacker ran this turn in the “Linear Measurement” column of Size and Speed/Range Table (pp. 97-98)
  // and add the corresponding “Size” modifier to each die of damage rolled by both sides.
  //
  // The Attacker can use All-Out Attack (Strong) to increase their damage.
  //
  // Shield Rush: Add the shield’s Defense Bonus (+1 to +3) to the Attacker's damage roll and subtract it from the
  // Defender’s damage roll.
  export function calculateSlamDamageRollsDFRPG(
    attacker: SlamParticipant,
    defender: SlamParticipant,
    attackerHexesMoved: number
  ): SlamDamage {
    // Attacker and Defender each roll their thrust-2 crushing damage on the other.
    let attackerDamage = new DamageRoll(attacker.damageThrust.add(-2), DamageRoll.CRUSHING)
    let defenderDamage = new DamageRoll(defender.damageThrust.add(-2), DamageRoll.CRUSHING)

    // Look up how many hexes (yards) the Attacker ran this turn in the “Linear Measurement” column of Size and
    // Speed/Range Table and add the corresponding “Size” modifier to each die of damage rolled by both sides.
    const sizeModifier = sizeSpeedRangeTable.linearMeasurementToSize(attackerHexesMoved)

    attackerDamage = attackerDamage.add(sizeModifier)
    defenderDamage = defenderDamage.add(sizeModifier)

    // The Attacker can use All-Out Attack (Strong) to increase their damage.
    attackerDamage = attacker.maneuver.modifyDamage(attackerDamage)

    // Add the shield’s Defense Bonus to the Attacker's damage roll and subtract it from the Defender’s damage roll.
    attackerDamage = attackerDamage.add(attacker.shieldBonus ?? 0)
    defenderDamage = defenderDamage.add(-(attacker.shieldBonus ?? 0))

    return {
      attackerDamage,
      defenderDamage,
    }
  }

  /**
   * Whoever rolled the lower damage must make a DX roll or fall down,
   * and falls automatically if the higher damage roll was at least twice as much.
   */
  export function determineSlamEffect(attackerResult: number, targetResult: number): SlamResult {
    const result: SlamResult = {
      attackerResult: 'unaffected',
      targetResult: 'unaffected',
    }

    if (attackerResult > targetResult * 2) result.targetResult = 'fallsDown'
    else if (attackerResult > targetResult) result.targetResult = 'dxCheck'
    else if (targetResult > attackerResult * 2) result.attackerResult = 'fallsDown'
    else if (targetResult > attackerResult) result.attackerResult = 'dxCheck'

    return result
  }
}
