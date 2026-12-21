import { Dice, MINUS, MULTIPLY } from '@rules/dice.js'

describe('Dice', () => {
  describe('diceFactory should create a DicePlusAdds instance', () => {
    it('1d', () => {
      const dice = Dice.factory('1d')

      expect(dice).toBeDefined()
      expect(dice.number).toBe(1)
      expect(dice.modifier).toBe(0)
      expect(dice.faces).toBe(6)
      expect(dice.multiplier).toBe(1)

      expect(dice.toString()).toBe('1d')
      expect(dice.formula()).toBe('1d6')
    })

    it('2d+3', () => {
      const dice = Dice.factory('2d+3')

      expect(dice).toBeDefined()
      expect(dice.number).toBe(2)
      expect(dice.modifier).toBe(3)
      expect(dice.faces).toBe(6)
      expect(dice.multiplier).toBe(1)

      expect(dice.toString()).toBe('2d+3')
      expect(dice.formula()).toBe('2d6 + 3')
    })

    it('2d-4 (hyphen)', () => {
      const dice = Dice.factory('2d-4')

      expect(dice).toBeDefined()
      expect(dice.number).toBe(2)
      expect(dice.modifier).toBe(-4)
      expect(dice.faces).toBe(6)
      expect(dice.multiplier).toBe(1)

      expect(dice.toString()).toBe(`2d${MINUS}4`)
      expect(dice.formula()).toBe('2d6 - 4')
    })

    it('2d−2 (minus)', () => {
      const dice = Dice.factory(`2d${MINUS}2`)

      expect(dice).toBeDefined()
      expect(dice.number).toBe(2)
      expect(dice.modifier).toBe(-2)
      expect(dice.faces).toBe(6)
      expect(dice.multiplier).toBe(1)

      expect(dice.toString()).toBe(`2d${MINUS}2`)
      expect(dice.formula()).toBe('2d6 - 2')
    })

    it('3dx5', () => {
      const dice = Dice.factory('3dx5')

      expect(dice).toBeDefined()
      expect(dice.number).toBe(3)
      expect(dice.modifier).toBe(0)
      expect(dice.faces).toBe(6)
      expect(dice.multiplier).toBe(5)

      expect(dice.toString()).toBe(`3d${MULTIPLY}5`)
      expect(dice.formula()).toBe('3d6 * 5')
    })

    it('4dx5 (MULTIPLY)', () => {
      const dice = Dice.factory(`4d${MULTIPLY}5`)

      expect(dice).toBeDefined()
      expect(dice.number).toBe(4)
      expect(dice.modifier).toBe(0)
      expect(dice.faces).toBe(6)
      expect(dice.multiplier).toBe(5)

      expect(dice.toString()).toBe(`4d${MULTIPLY}5`)
      expect(dice.formula()).toBe('4d6 * 5')
    })

    it('5d*6', () => {
      const dice = Dice.factory('5d*6')

      expect(dice).toBeDefined()
      expect(dice.number).toBe(5)
      expect(dice.modifier).toBe(0)
      expect(dice.faces).toBe(6)
      expect(dice.multiplier).toBe(6)

      expect(dice.toString()).toBe(`5d${MULTIPLY}6`)
      expect(dice.formula()).toBe('5d6 * 6')
    })

    it('2d+3x10', () => {
      const dice = Dice.factory('2d+3x10')

      expect(dice).toBeDefined()
      expect(dice.number).toBe(2)
      expect(dice.modifier).toBe(3)
      expect(dice.faces).toBe(6)
      expect(dice.multiplier).toBe(10)

      expect(dice.toString()).toBe(`2d+3${MULTIPLY}10`)
      expect(dice.formula()).toBe('2d6 + 3 * 10')
    })

    it('handles a different number of faces', () => {
      const dice = Dice.factory('2d8+3')

      expect(dice).toBeDefined()
      expect(dice.number).toBe(2)
      expect(dice.modifier).toBe(3)
      expect(dice.faces).toBe(8)
      expect(dice.multiplier).toBe(1)

      expect(dice.toString()).toBe('2d8+3')
      expect(dice.formula()).toBe('2d8 + 3')
    })

    describe('flavor text', () => {
      it('includes flavor text in the string and formula', () => {
        const dice = Dice.factory('2d6+3')
        const flavoredDice = dice.setFlavorText('Test Flavor')

        expect(flavoredDice.toString()).toBe(`"Test Flavor" 2d+3`)
        expect(flavoredDice.formula()).toBe('(2d6 + 3)[Test Flavor]')
      })

      it('includes flavor text with multiplier', () => {
        const dice = Dice.factory('2d6*5')
        const flavoredDice = dice.setFlavorText('Test Flavor')

        expect(flavoredDice.toString()).toBe(`"Test Flavor" 2d${MULTIPLY}5`)
        expect(flavoredDice.formula()).toBe('(2d6 * 5)[Test Flavor]')
      })

      it('includes flavor text with modifier and multiplier', () => {
        const dice = Dice.factory('2d6+3x5')
        const flavoredDice = dice.setFlavorText('Test Flavor')

        expect(flavoredDice.toString()).toBe(`"Test Flavor" 2d+3${MULTIPLY}5`)
        expect(flavoredDice.formula()).toBe('(2d6 + 3 * 5)[Test Flavor]')
      })
    })

    describe('minimum flag', () => {
      it('handles the minimum flag correctly', () => {
        const dice = Dice.factory('2d6+3')
        const minDice = dice.setMinimum(true)

        expect(minDice.toString()).toBe('2d+3!')
        expect(minDice.formula()).toBe('2d6 + 3')
      })

      it('handles the minimum flag with flavor text correctly', () => {
        const dice = Dice.factory('2d6+3')
        const flavoredMinDice = dice.setFlavorText('Test Flavor').setMinimum(true)

        expect(flavoredMinDice.toString()).toBe(`"Test Flavor" 2d+3!`)
        expect(flavoredMinDice.formula()).toBe('(2d6 + 3)[Test Flavor]')
      })
    })

    describe('failure modes', () => {
      it('throws an error for invalid dice format', () => {
        expect(() => Dice.factory('invalid')).toThrow('Invalid dice format')
        expect(() => Dice.factory('2d-')).toThrow('Invalid dice format')
        expect(() => Dice.factory('2d+')).toThrow('Invalid dice format')
        expect(() => Dice.factory('2dx')).toThrow('Invalid dice format')
        expect(() => Dice.factory('2d*')).toThrow('Invalid dice format')
        expect(() => Dice.factory('2d/')).toThrow('Invalid dice format')
        expect(() => Dice.factory('Nd6')).toThrow('Invalid dice format')
        expect(() => Dice.factory('2N6')).toThrow('Invalid dice format')
        expect(() => Dice.factory('1d&3')).toThrow('Invalid dice format')
        expect(() => Dice.factory('1d+x')).toThrow('Invalid dice format')
        expect(() => Dice.factory('1d*Y')).toThrow('Invalid dice format')
        expect(() => Dice.factory('1d/0')).toThrow('Invalid dice format')
      })
    })
  })
})
