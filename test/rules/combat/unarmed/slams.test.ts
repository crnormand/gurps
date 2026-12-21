import { DamageRoll } from '@rules/combat/damage/damage-roll.js'
import { Combat } from '@rules/combat/unarmed/slams.js'
import { Dice } from '@rules/dice.js'

describe('Slams', () => {
  let attacker: Combat.SlamParticipant
  let defender: Combat.SlamParticipant

  beforeEach(() => {
    attacker = {
      damageThrust: Dice.factory('1d+1'),
      maneuver: {
        modifyDamage: (damage: DamageRoll) => damage,
      },
    } as unknown as Combat.SlamParticipant

    defender = {
      damageThrust: Dice.factory('1d-1'),
    } as unknown as Combat.SlamParticipant
  })

  describe('DFRPG Slams', () => {
    describe('...you each roll your thrust-2 crushing damage on the other', () => {
      it('attacker - thrust = 2d-1, defender - thrust = 1d+1', () => {
        attacker = { ...attacker, damageThrust: Dice.factory('2d-1') } as Combat.SlamParticipant
        defender = { ...defender, damageThrust: Dice.factory('1d+1') } as Combat.SlamParticipant

        const result = Combat.calculateSlamDamageRollsDFRPG(attacker, defender, 2)

        expect(result.attackerDamage.numberDice).toBe(2)
        expect(result.attackerDamage.modifier).toBe(-3)
        expect(result.defenderDamage.numberDice).toBe(1)
        expect(result.defenderDamage.modifier).toBe(-1)
      })

      it('attacker - thrust = 1d+1, defender - thrust = 1d-1', () => {
        const result = Combat.calculateSlamDamageRollsDFRPG(attacker, defender, 2)

        expect(result.attackerDamage.numberDice).toBe(1)
        expect(result.attackerDamage.modifier).toBe(-1)
        expect(result.defenderDamage.numberDice).toBe(1)
        expect(result.defenderDamage.modifier).toBe(-3)
      })
    })

    describe('...look up how many hexes you ran this turn in the “Linear Measurement” column of Size and Speed/Range Table and add the corresponding “Size” modifier to each die of damage rolled by both sides', () => {
      it('moved 3 yards', () => {
        const result = Combat.calculateSlamDamageRollsDFRPG(attacker, defender, 3)

        expect(result.attackerDamage.numberDice).toBe(1)
        expect(result.attackerDamage.modifier).toBe(0)
        expect(result.defenderDamage.numberDice).toBe(1)
        expect(result.defenderDamage.modifier).toBe(-2)
      })

      it('moved 4 yards', () => {
        const result = Combat.calculateSlamDamageRollsDFRPG(attacker, defender, 4)

        expect(result.attackerDamage.numberDice).toBe(1)
        expect(result.attackerDamage.modifier).toBe(1)
        expect(result.defenderDamage.numberDice).toBe(1)
        expect(result.defenderDamage.modifier).toBe(-1)
      })

      it('moved 5 yards', () => {
        const result = Combat.calculateSlamDamageRollsDFRPG(attacker, defender, 5)

        expect(result.attackerDamage.numberDice).toBe(1)
        expect(result.attackerDamage.modifier).toBe(1)
        expect(result.defenderDamage.numberDice).toBe(1)
        expect(result.defenderDamage.modifier).toBe(-1)
      })

      it('moved 10 yards', () => {
        const result = Combat.calculateSlamDamageRollsDFRPG(attacker, defender, 10)

        expect(result.attackerDamage.numberDice).toBe(1)
        expect(result.attackerDamage.modifier).toBe(3)
        expect(result.defenderDamage.numberDice).toBe(1)
        expect(result.defenderDamage.modifier).toBe(1)
      })
    })

    describe('...you can use All-Out Attack (Strong) to increase your damage', () => {
      it('all-out attack (strong), +2 ', () => {
        attacker = {
          ...attacker,
          maneuver: {
            modifyDamage: (damage: DamageRoll) => allOutAttackStrong(damage),
          },
        } as Combat.SlamParticipant

        const result = Combat.calculateSlamDamageRollsDFRPG(attacker, defender, 2)

        expect(result.attackerDamage.numberDice).toBe(1)
        expect(result.attackerDamage.modifier).toBe(1) // -1 base + 2 from maneuver
        expect(result.defenderDamage.numberDice).toBe(1)
        expect(result.defenderDamage.modifier).toBe(-3)
      })

      it('all-out attack (strong), +1 per die', () => {
        attacker = {
          ...attacker,
          damageThrust: Dice.factory('3d+1'),
          maneuver: {
            modifyDamage: (damage: DamageRoll) => allOutAttackStrong(damage),
          },
        } as Combat.SlamParticipant

        const result = Combat.calculateSlamDamageRollsDFRPG(attacker, defender, 2)

        expect(result.attackerDamage.numberDice).toBe(3)
        expect(result.attackerDamage.modifier).toBe(2)
        expect(result.defenderDamage.numberDice).toBe(1)
        expect(result.defenderDamage.modifier).toBe(-3)
      })
    })

    describe('...Shield Rushes work like slams but require a shield. Add the shield’s Defense Bonus (+1 to +3) to your damage roll and subtract it from your target’s damage roll.', () => {
      it('shield rush with +2 defense bonus', () => {
        attacker = {
          ...attacker,
          shieldBonus: 2,
        } as Combat.SlamParticipant

        const result = Combat.calculateSlamDamageRollsDFRPG(attacker, defender, 2)

        expect(result.attackerDamage.numberDice).toBe(1)
        expect(result.attackerDamage.modifier).toBe(1) // -1 base + 2 from shield
        expect(result.defenderDamage.numberDice).toBe(1)
        expect(result.defenderDamage.modifier).toBe(-5) // -3 base - 2 from shield
      })
    })
  })
})

function allOutAttackStrong(damage: DamageRoll): DamageRoll {
  // +2 to damage — or +1 damage per die, if that would be better
  if (damage.numberDice > 1) {
    return damage.add(damage.numberDice)
  }

  return damage.add(2)
}
