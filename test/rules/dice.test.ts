import { Dice, DicePlusAdds, MINUS, MULTIPLY } from '@rules/dice.js'
import { parse, SyntaxError as DiceSyntaxError } from '@rules/parser/dice-parser.js'

describe('dice parser', () => {
  it.each([
    ['1d', { number: 1, faces: undefined, modifier: undefined, multiplier: undefined }],
    ['2d+3', { number: 2, faces: undefined, modifier: 3, multiplier: undefined }],
    ['2d-4', { number: 2, faces: undefined, modifier: -4, multiplier: undefined }],
    [`2d${MINUS}2`, { number: 2, faces: undefined, modifier: -2, multiplier: undefined }],
    ['3dx5', { number: 3, faces: undefined, modifier: undefined, multiplier: 5 }],
    [`4d${MULTIPLY}5`, { number: 4, faces: undefined, modifier: undefined, multiplier: 5 }],
    ['5d*6', { number: 5, faces: undefined, modifier: undefined, multiplier: 6 }],
    ['2dX10', { number: 2, faces: undefined, modifier: undefined, multiplier: 10 }],
    ['2d+3x10', { number: 2, faces: undefined, modifier: 3, multiplier: 10 }],
    ['2d8+3', { number: 2, faces: 8, modifier: 3, multiplier: undefined }],
    [' \t2D8 ‐3 ✕ \t4\n', { number: 2, faces: 8, modifier: -3, multiplier: 4 }],
    ['2d–1', { number: 2, faces: undefined, modifier: -1, multiplier: undefined }],
    ['2d \u00a0+1 \u2028X \u30002', { number: 2, faces: undefined, modifier: 1, multiplier: 2 }],
  ])('parses %s', (input, expected) => {
    const dice = parse(input)

    expect(dice).toBeInstanceOf(DicePlusAdds)
    expect([dice.number, dice.faces, dice.modifier, dice.multiplier]).toEqual([
      expected.number,
      expected.faces ?? 6,
      expected.modifier ?? 0,
      expected.multiplier ?? 1,
    ])
  })

  it.each([
    ['2d!', '2d!', '2d6'],
    ['2d-1!', `2d${MINUS}1!`, '2d6 - 1'],
    [' 2D8 +1 x 3 ! ', `2d8+1${MULTIPLY}3!`, '2d8 + 1 * 3'],
  ])('parses the minimum flag in %s', (input, expectedString, expectedFormula) => {
    const dice = parse(input)

    expect(dice.minimum).toBe(true)
    expect(dice.toString()).toBe(expectedString)
    expect(dice.formula()).toBe(expectedFormula)
    expect(dice.add(1).minimum).toBe(true)
    expect(dice.setFlavorText('Test').minimum).toBe(true)
    expect(dice.setMinimum(false).minimum).toBe(false)
  })

  it('leaves the minimum flag unset when omitted', () => {
    expect(parse('2d-1').minimum).toBe(false)
  })

  it.each([
    ['0d', 'Number of dice must be at least 1'],
    ['1d0', 'Number of faces must be at least 1'],
    ['2d ✕ 0', 'Multiplier must be at least 1'],
  ])('rejects invalid dice values in %s', (input, message) => {
    expect(() => parse(input)).toThrow(message)
  })

  it('reports trailing input as a syntax error before validating values', () => {
    expect(() => parse('0d?')).toThrow(DiceSyntaxError)
  })

  it.each([
    'invalid',
    '2d-',
    '2d+',
    '2dx',
    '2d*',
    '2d/',
    'Nd6',
    '2N6',
    '1d&3',
    '1d+x',
    '1d*Y',
    '1d/0',
    '2 d6',
    '2d 6',
    '2d‐ 1',
    '2d ✕ ',
    '2d!!',
    '2d!+1',
    '2d!x2',
  ])('rejects %s', input => {
    expect(() => parse(input)).toThrow()
  })
})

describe('Dice', () => {
  describe('diceFactory should create a DicePlusAdds instance', () => {
    it('sets the minimum flag from the input', () => {
      expect(Dice.factory('2d-1!').toString()).toBe(`2d${MINUS}1!`)
    })

    it('accepts validator-compatible dice notation', () => {
      const dice = Dice.factory(' 2D8 –3 ✕ 4 ')

      expect([dice.number, dice.faces, dice.modifier, dice.multiplier]).toEqual([2, 8, -3, 4])
      expect(dice.toString()).toBe(`2d8${MINUS}3${MULTIPLY}4`)
    })

    it.each([
      ['2D', 0, 1],
      ['2d ‐2', -2, 1],
      ['2d ✕ 3', 0, 3],
    ])('accepts %s with default faces', (input, modifier, multiplier) => {
      const dice = Dice.factory(input)

      expect([dice.number, dice.faces, dice.modifier, dice.multiplier]).toEqual([2, 6, modifier, multiplier])
    })

    it.each([
      ['0d', 'Number of dice must be at least 1'],
      ['1d0', 'Number of faces must be at least 1'],
      ['1dx0', 'Multiplier must be at least 1'],
    ])('preserves validation for %s', (input, message) => {
      expect(() => Dice.factory(input)).toThrow(message)
    })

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

      it('handles the minimum flag with multiplier correctly', () => {
        const dice = Dice.factory('2d6*5')
        const minDice = dice.setMinimum(true)

        expect(minDice.toString()).toBe(`2d${MULTIPLY}5!`)
        expect(minDice.formula()).toBe('2d6 * 5')
      })

      it('handles the minimum flag with multiplier and flavor text correctly', () => {
        const dice = Dice.factory('2d6*5')
        const flavoredMinDice = dice.setFlavorText('Test Flavor').setMinimum(true)

        expect(flavoredMinDice.toString()).toBe(`"Test Flavor" 2d${MULTIPLY}5!`)
        expect(flavoredMinDice.formula()).toBe('(2d6 * 5)[Test Flavor]')
      })

      it('handles the minimum flag with flavor text and multiplier correctly', () => {
        const dice = Dice.factory('2d6*5')
        const flavoredMinDice = dice.setFlavorText('Test Flavor').setMinimum(true)

        expect(flavoredMinDice.toString()).toBe(`"Test Flavor" 2d${MULTIPLY}5!`)
        expect(flavoredMinDice.formula()).toBe('(2d6 * 5)[Test Flavor]')
      })

      it('handles the minimum flag with no modifier correctly', () => {
        const dice = Dice.factory('2d6')
        const minDice = dice.setMinimum(true)

        expect(minDice.toString()).toBe('2d!')
        expect(minDice.formula()).toBe('2d6')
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
