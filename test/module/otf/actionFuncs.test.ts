import { actionFuncs } from '@module/otf/actionFuncs.js'
import { doRoll } from '@module/otf/dieroll.js'
import { OtfActionType } from '@module/otf/types.js'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

// Replace doRoll, which needs Foundry, with a fake that records its calls. Like the real one, it resolves to a boolean.
vi.mock('@module/otf/dieroll.js', () => ({ doRoll: vi.fn(async () => true) }))

describe('attack with a rate of fire above 1', () => {
  const prompt = vi.fn()
  const addModifier = vi.fn()

  const attack = () =>
    actionFuncs.attack({
      action: { type: OtfActionType.attack, name: 'Rifle', isRanged: true, orig: 'R:Rifle' } as any,
      actor: { id: 'ACTOR_ID', name: 'Shooter' } as any,
      event: null,
    })

  // Submit the Number of Shots dialog by calling its OK callback, as DialogV2 does with (event, button, dialog).
  // GetNumberInput reads button.form.elements.number.valueAsNumber, which is NaN when the input is blank.
  const submit = (valueAsNumber: number) =>
    prompt.mockImplementation(async ({ ok }: any) =>
      ok.callback({}, { form: { elements: { number: { valueAsNumber } } } }, {})
    )

  beforeEach(() => {
    vi.mocked(doRoll).mockClear()
    prompt.mockReset()
    addModifier.mockReset()

    // Extend the shared fakes from test/vitest.setup.ts with what the attack action and GetNumberInput use.
    vi.stubGlobal('foundry', {
      ...foundry,
      applications: { ...foundry.applications, api: { ...foundry.applications.api, DialogV2: { prompt } } },
    })
    vi.stubGlobal('game', { ...game, i18n: { localize: (key: string) => key, format: (key: string) => key } })
    vi.stubGlobal('GURPS', {
      ...GURPS,
      stopActions: false,
      ModifierBucket: { addModifier },
      // Only the RangedAttackModel fields that the attack action reads. More than 1 shot per attack opens the dialog.
      findAttack: () => ({ name: 'Rifle', level: 12, rateOfFire: { mode1: { shotsPerAttack: 10 } } }),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test.each([
    // DialogV2.prompt resolves to null when the user closes the dialog.
    ['closed', () => prompt.mockResolvedValue(null)],
    ['submitted blank', () => submit(NaN)],
    ['broken', () => prompt.mockRejectedValue(new Error('dialog failed'))],
  ])('stops the attack when Number of Shots is %s', async (_description, answerPrompt) => {
    answerPrompt()

    expect(await attack()).toBe(false)
    expect(addModifier).not.toHaveBeenCalled()
    expect(doRoll).not.toHaveBeenCalled()
    expect(GURPS.stopActions).toBe(true)
  })

  test('rolls with the rapid fire bonus when a number of shots is submitted', async () => {
    submit(10)

    expect(await attack()).toBe(true)
    expect(addModifier).toHaveBeenCalledExactlyOnceWith('2', 'GURPS.combat.rof.bonusLabel', expect.any(Array))
    expect(doRoll).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ origtarget: 12, action: expect.objectContaining({ shots: 10 }) })
    )
    expect(GURPS.stopActions).toBe(false)
  })
})
