import { registerSettings } from '@module/ui/settings.js'
import { afterEach, describe, expect, it, vi } from 'vitest'

/* ---------------------------------------- */

const OLD_KEY = 'gurps.tokentools-show-effectmods'
const NEW_KEY = 'gurps.ui.showEffectModifiers'

/* ---------------------------------------- */

describe('Effect Modifiers client setting migration', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ['false', null, 'false'],
    ['true', null, 'true'],
    ['true', 'false', 'false'],
    ['false', 'true', 'true'],
    [null, null, null],
  ])('migrates legacy %s with current %s to %s', (legacy, current, expected) => {
    const client = new Map<string, string>()
    const world = new Map([[OLD_KEY, 'false']])

    if (legacy !== null) client.set(OLD_KEY, legacy)
    if (current !== null) client.set(NEW_KEY, current)

    const storage = new Map<string, unknown>([
      [
        'client',
        {
          getItem: (key: string) => client.get(key) ?? null,
          setItem: client.set.bind(client),
          removeItem: client.delete.bind(client),
        },
      ],
      ['world', world],
    ])

    vi.stubGlobal('game', { settings: { storage, register: vi.fn() } })

    registerSettings()
    registerSettings()

    expect(client.get(NEW_KEY) ?? null).toBe(expected)
    expect(client.has(OLD_KEY)).toBe(false)
    expect(world.get(OLD_KEY)).toBe('false')
  })
})
