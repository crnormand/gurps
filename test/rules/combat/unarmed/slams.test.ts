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

  describe('GURPS standard slam rules', () => {
    it('standard slam damage calculation', () => {
      expect(Combat.calculateSlamDamageRollsGURPS).toBeDefined()
    })

    describe('attacker inflicts damage based on hit points and velocity', () => {
      let attacker: Combat.SlamParticipant
      let defender: Combat.SlamParticipant

      beforeEach(() => {
        attacker = {
          hitPoints: 10,
          get damageThrust() {
            return Dice.factory('1d')
          },
          get shieldBonus() {
            return 0
          },
        }

        defender = {
          hitPoints: 10,
          get damageThrust() {
            return Dice.factory('1d')
          },
          get shieldBonus() {
            return 0
          },
        }
      })

      it.each([
        [2, 1, -3, 1, -3],
        [5, 1, -2, 1, -2],
        [6, 1, -1, 1, -1],
        [10, 1, 0, 1, 0],
      ])(
        'calculates damage at velocity %i',
        (velocity, attackerDice, attackerModifier, defenderDice, defenderModifier) => {
          const result = Combat.calculateSlamDamageRollsGURPS(attacker, defender, velocity)

          expect(result.attackerDamage.numberDice).toEqual(attackerDice)
          expect(result.attackerDamage.modifier).toEqual(attackerModifier)
          expect(result.defenderDamage.numberDice).toEqual(defenderDice)
          expect(result.defenderDamage.modifier).toEqual(defenderModifier)
        }
      )

      it.each([
        [20, 15, 6, 1, 0, 1, -1],
        [20, 15, 10, 2, 0, 2, 0],
        [20, 14, 10, 2, 0, 1, 0],
      ])(
        'calculates damage at velocity %i with hit points %i',
        (attackerHP, defenderHP, velocity, attackerDice, attackerModifier, defenderDice, defenderModifier) => {
          attacker = { ...attacker, hitPoints: attackerHP }
          defender = { ...defender, hitPoints: defenderHP }
          const result = Combat.calculateSlamDamageRollsGURPS(attacker, defender, velocity)

          expect(result.attackerDamage.numberDice).toEqual(attackerDice)
          expect(result.attackerDamage.modifier).toEqual(attackerModifier)
          expect(result.defenderDamage.numberDice).toEqual(defenderDice)
          expect(result.defenderDamage.modifier).toEqual(defenderModifier)
        }
      )
    })
  })
})
