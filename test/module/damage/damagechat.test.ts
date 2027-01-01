import { createDamageRollData, getDiceData } from '@module/damage/damagechat.js'
import { GurpsRoll } from '@module/modifier-bucket/bucket-app.js'
import { beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('@module/otf/description-utilities.js', () => ({
  applyModifierDescription: vi.fn(),
}))

const globalAny = globalThis as any

describe('DamageChat.getDiceData', () => {
  const warn = vi.fn()

  beforeEach(() => {
    warn.mockReset()
    globalAny.ui = { notifications: { warn } }
    globalAny.GURPS = {
      lastTargetedRoll: { margin: 4 },
    }
  })
  test.each([
    [
      '3d+2x4(2)',
      'cut',
      [{ modint: 1 }] as Modifier[],
      {
        formula: '3d6[Damage]+2',
        diceText: '3d+2×4 (2)',
        rolled: true,
        modifier: 1,
        damageType: 'cut',
        multiplier: 4,
        divisor: 2,
        adds1: 2,
        adds2: 0,
        min: 1,
      },
    ],
    [
      '3d+2x4 (2)',
      'cut',
      [] as Modifier[],
      {
        formula: '3d6[Damage]+2',
        diceText: '3d+2×4 (2)',
        rolled: true,
        modifier: 0,
        damageType: 'cut',
        multiplier: 4,
        divisor: 2,
        adds1: 2,
        adds2: 0,
        min: 1,
      },
    ],
    [
      '3d+2×4 (2)',
      'cut',
      [] as Modifier[],
      {
        formula: '3d6[Damage]+2',
        diceText: '3d+2×4 (2)',
        rolled: true,
        modifier: 0,
        damageType: 'cut',
        multiplier: 4,
        divisor: 2,
        adds1: 2,
        adds2: 0,
        min: 1,
      },
    ],
    [
      '1d-2+3',
      'burn',
      [] as Modifier[],
      {
        formula: '1d6[Damage]-2+3',
        diceText: '1d-2+3',
        rolled: true,
        modifier: 0,
        damageType: 'burn',
        multiplier: 1,
        divisor: 0,
        adds1: 1,
        adds2: 0,
        min: 1,
      },
    ],
    [
      '2d',
      'cr',
      [] as Modifier[],
      {
        formula: '2d6[Damage]',
        diceText: '2d',
        rolled: true,
        modifier: 0,
        damageType: 'cr',
        multiplier: 1,
        divisor: 0,
        adds1: 0,
        adds2: 0,
        min: 0,
      },
    ],
    [
      '1d-3!',
      'cr',
      [] as Modifier[],
      {
        formula: '1d6[Damage]-3',
        diceText: '1d-3!',
        rolled: true,
        modifier: 0,
        damageType: 'cr',
        multiplier: 1,
        divisor: 0,
        adds1: -3,
        adds2: 0,
        min: 1,
      },
    ],
    [
      '5',
      'cr',
      [] as Modifier[],
      {
        formula: '5',
        diceText: '5',
        rolled: false,
        modifier: 0,
        damageType: 'cr',
        multiplier: 1,
        divisor: 0,
        adds1: 0,
        adds2: 0,
        min: 0,
      },
    ],
  ])('parses valid damage formula %s', (formula, damageType, targetmods, expected) => {
    const result = getDiceData(formula, damageType, targetmods, null, null)

    expect(result).not.toBeNull()
    expect(result).toMatchObject(expected)
  })

  test('resolves @margin in the first add', () => {
    const result = getDiceData('1d-@margin', 'cut', [] as Modifier[], null, null)

    expect(result).not.toBeNull()
    expect(result?.adds1).toBe(-4)
    expect(result?.formula).toBe('1d6[Damage]-@margin')
    expect(result?.diceText).toBe('1d-@margin')
  })

  test('uses overrideDiceText when provided', () => {
    const result = getDiceData('3d', 'cut', [] as Modifier[], '3d+2', null)

    expect(result).not.toBeNull()
    expect(result?.formula).toBe('3d6[Damage]')
    expect(result?.diceText).toBe('3d+2')
  })

  test('returns null and warns for invalid dice formulas', () => {
    const result = getDiceData('abc', 'cut', [] as Modifier[], null, null)

    expect(result).toBeNull()
    expect(warn).toHaveBeenCalledWith('Invalid Dice formula: "abc"')
  })

  test('defaults an empty damage type to dmg', () => {
    const result = getDiceData('1d', '', [] as Modifier[], null, null)

    expect(result).not.toBeNull()
    expect(result?.damageType).toBe('dmg')
    expect(result?.min).toBe(1)
  })

  test('replace minus (&#8722;) with hyphen', () => {
    const result = getDiceData('1d−1', 'cut', [] as Modifier[], null, null)

    expect(result).not.toBeNull()
    expect(result?.diceText).toBe('1d-1')
    expect(result?.formula).toBe('1d6[Damage]-1')
  })
})

describe('createDamageRollData', () => {
  beforeEach(() => {
    globalAny.game = {
      user: { id: 'USER_ID' },
    }
  })

  test('builds the payload and explanation text for a rolled damage result', () => {
    const payload = createDamageRollData(
      { id: 'ACTOR_ID' } as Actor.Implementation,
      {
        formula: '3d6[Damage]+2',
        rolled: true,
        modifier: 1,
        diceText: '3d+2',
        damageType: 'cut',
        extdamagetype: null,
        multiplier: 1,
        divisor: 0,
        adds1: 2,
        adds2: 0,
        min: 1,
      },
      { name: 'Target', id: 'TARGET_ID' },
      [{ modint: 1, mod: '+1', desc: 'damage' }] as Modifier[],
      'head',
      {
        result: '9',
        total: 12,
        dice: [{ results: [{ result: 1 }, { result: 3 }, { result: 5 }] }],
        isLoaded: false,
      } as unknown as GurpsRoll
    )

    expect(payload).toMatchObject({
      attacker: 'ACTOR_ID',
      dice: '3d+2',
      damageType: 'cut',
      damageTypeText: "'cut' ",
      damageModifier: null,
      armorDivisor: 0,
      damage: 12,
      target: { name: 'Target', id: 'TARGET_ID' },
      hitlocation: 'head',
      isB378: false,
    })
    expect(payload.hasExplanation).toBe(true)
    expect(payload.explainLineOne).toBe('Rolled (1,3,5) + 2 = 11.')
    expect(payload.explainLineTwo).toBe('Total = 11 + 1 = 12.')
  })

  test.each([
    ['cr', 0],
    ['cut', 1],
    ['burn', 1],
  ])('clamps a low roll for %s damage to min=%d and marks B378', (damageType, expectedDamage) => {
    const payload = createDamageRollData(
      { id: 'ACTOR_ID' } as Actor.Implementation,
      {
        formula: '1d6[Damage]',
        rolled: true,
        modifier: 2,
        diceText: '1d',
        damageType,
        extdamagetype: null,
        multiplier: 1,
        divisor: 0,
        adds1: 0,
        adds2: 0,
        min: expectedDamage,
      },
      { name: 'Target', id: 'TARGET_ID' },
      [{ modint: 2, mod: '-2', desc: 'damage' }] as Modifier[],
      null,
      {
        result: '1',
        total: -1,
        dice: [{ results: [{ result: 1 }] }],
        isLoaded: false,
      } as unknown as GurpsRoll
    )

    expect(payload.damage).toBe(expectedDamage)
    expect(payload.isB378).toBe(true)
    expect(payload.explainLineTwo).toContain('Total =')

    expect(payload.explainLineTwo).toContain('*')
  })
})
