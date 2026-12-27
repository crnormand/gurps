/**
 * Rules and calculations for Slams, Tramples, and Overruns in GURPS.
 */
import { DicePlusAdds } from '@rules/dice.js'
import { sizeSpeedRangeTable } from '@rules/tables/size-speed-range-table.js'

import { DamageRoll } from '../damage/damage-roll.js'

export namespace Combat {
  export interface SlamDamage {
    attackerDamage: DamageRoll
    targetDamage: DamageRoll
    moveModifier: number
  }

  export interface SlamParticipant {
    // Hit Point maximum of the participant.
    hitPoints: number
    damageThrust: DicePlusAdds

    // Shield Defensive Bonus (DB) of the participant if he is using Shield Rush.
    shieldBonus: number
  }

  export type SlamEffectType = 'unaffected' | 'fallsDown' | 'dxCheck'

  export interface SlamResult {
    attackerResult: SlamEffectType
    targetResult: SlamEffectType
  }

  // B371: Unarmed Combat — Slam
  //
  // Attacker inflicts dice equal to his (HP × velocity)/100; defender inflicts dice equal to his (HP × velocity)/100.
  // For both, “velocity” is usually the number of yards the Attacker moved this turn – but in a head-on collision, add
  // the distance the Defender moved toward the Attacker on his last turn. If damage is less than 1d, treat fractions
  // up to 0.25 as 1d-3, fractions up to 0.5 as 1d-2, and any larger fraction as 1d-1. Otherwise, round fractions of
  // 0.5 or more up to a full die.
  export function calculateSlamDamageRollsBasic(
    attacker: SlamParticipant,
    target: SlamParticipant,
    velocity: number
  ): SlamDamage {
    let attackerDamageRoll = calculateDamageRoll(attacker, velocity)

    if (attacker.shieldBonus)
      attackerDamageRoll = new DamageRoll(attackerDamageRoll.dice.add(attacker.shieldBonus), attackerDamageRoll.type)

    return {
      attackerDamage: attackerDamageRoll,
      targetDamage: calculateDamageRoll(target, velocity),
      moveModifier: 0,
    }

    function calculateDamageRoll(participant: SlamParticipant, velocity: number): DamageRoll {
      // Inflicts dice equal to his (HP × velocity)/100
      const product = (participant.hitPoints * velocity) / 100

      let numberDice = Math.floor(product)
      const fraction = product - numberDice
      let modifier = 0

      // If damage is less than 1d ...
      if (numberDice === 0) {
        numberDice = 1

        // ...treat fractions up to 0.25 as 1d-3...
        if (fraction <= 0.25) modifier = -3
        // ...fractions up to 0.5 as 1d-2...
        else if (fraction <= 0.5) modifier = -2
        // ...and any larger fraction as 1d-1.
        else modifier = -1
      } else {
        // Otherwise, round fractions of 0.5 or more up to a full die.
        numberDice = fraction >= 0.5 ? numberDice + 1 : numberDice
      }

      const damageRoll = new DamageRoll(
        new DicePlusAdds({ number: numberDice, modifier: modifier }),
        DamageRoll.CRUSHING
      )

      return damageRoll
    }
  }

  // DFE40: Slams, Tramples, and Overruns.
  //
  // Attacker and Defender each roll their thrust-2 crushing damage on the other; as well, look up how many hexes
  // (yards) the Attacker ran this turn in the “Linear Measurement” column of Size and Speed/Range Table (pp. 97-98)
  // and add the corresponding “Size” modifier to each die of damage rolled by both sides.
  //
  // Shield Rush: Add the shield’s Defense Bonus (+1 to +3) to the Attacker's damage roll and subtract it from the
  // Defender’s damage roll.
  export function calculateSlamDamageRollsDFRPG(
    attacker: SlamParticipant,
    target: SlamParticipant,
    attackerHexesMoved: number
  ): SlamDamage {
    // Attacker and Defender each roll their thrust-2 crushing damage on the other.
    let attackerDamage = new DamageRoll(attacker.damageThrust.add(-2).setMinimum(true), DamageRoll.CRUSHING)
    let targetDamage = new DamageRoll(target.damageThrust.add(-2).setMinimum(true), DamageRoll.CRUSHING)

    // Look up how many hexes (yards) the Attacker ran this turn in the “Linear Measurement” column of Size and
    // Speed/Range Table and add the corresponding “Size” modifier to each die of damage rolled by both sides.
    const moveModifier = sizeSpeedRangeTable.linearMeasurementToSize(attackerHexesMoved)

    attackerDamage = attackerDamage.add(moveModifier)
    targetDamage = targetDamage.add(moveModifier)

    // Add the shield’s Defense Bonus to the Attacker's damage roll and subtract it from the Defender’s damage roll.
    attackerDamage = attackerDamage.add(attacker.shieldBonus ?? 0)
    targetDamage = targetDamage.add(-(attacker.shieldBonus ?? 0))

    return {
      attackerDamage,
      targetDamage,
      moveModifier: moveModifier,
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
