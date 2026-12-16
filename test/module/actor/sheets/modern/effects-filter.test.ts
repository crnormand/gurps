// Loading the effect document class requires Foundry's global base class.
vi.stubGlobal('ActiveEffect', class {})
const { isPostureOrManeuver } = await import('@module/effects/active-effect.js').finally(() => vi.unstubAllGlobals())

const mockEffect = (options: { statuses?: Set<string>; flagType?: string; statusId?: string } = {}) =>
  ({
    statuses: options.statuses,
    flags: {
      gurps: { effect: options.flagType ? { type: options.flagType } : undefined, statusId: options.statusId },
    },
  }) as unknown as ActiveEffect

describe('isPostureOrManeuver', () => {
  test('returns false for regular effects', () => {
    const effect = mockEffect()

    expect(isPostureOrManeuver(effect)).toBe(false)
  })

  test('returns true for maneuver effects', () => {
    const effect = mockEffect({ statuses: new Set(['maneuver']) })

    expect(isPostureOrManeuver(effect)).toBe(true)
  })

  test('returns true for maneuver effects identified only by a legacy flag', () => {
    const effect = mockEffect({ statuses: new Set(), statusId: 'maneuver' })

    expect(isPostureOrManeuver(effect)).toBe(true)
  })

  test('returns true for posture effects', () => {
    const effect = mockEffect({ flagType: 'posture' })

    expect(isPostureOrManeuver(effect)).toBe(true)
  })

  test('returns false for non-maneuver statuses', () => {
    const effect = mockEffect({ statuses: new Set(['stunned', 'shocked']) })

    expect(isPostureOrManeuver(effect)).toBe(false)
  })

  test('returns false for non-posture flag types', () => {
    const effect = mockEffect({ flagType: 'condition' })

    expect(isPostureOrManeuver(effect)).toBe(false)
  })

  test('returns true when effect has multiple statuses including maneuver', () => {
    const effect = mockEffect({ statuses: new Set(['maneuver', 'aim', 'focused']) })

    expect(isPostureOrManeuver(effect)).toBe(true)
  })

  test('returns true when effect has both maneuver status and posture flag', () => {
    const effect = mockEffect({ statuses: new Set(['maneuver']), flagType: 'posture' })

    expect(isPostureOrManeuver(effect)).toBe(true)
  })
})
