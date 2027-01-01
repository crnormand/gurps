import { multiplyDice } from '@util/damage-utils.js'

import GurpsWiring from '../gurps-wiring.js'

interface DamageRollChoice {
  rolls?: number
  action: 'send' | 'multiple' | 'combine'
}

export async function resolveDamageRollAction(
  event: PointerEvent,
  actor: Actor.Implementation,
  otf: string,
  overridetxt: string | null,
  isGM: boolean,
  isOtf = false
): Promise<void> {
  const buttons: foundry.applications.api.DialogV2.Button[] = []

  if (isGM) {
    buttons.push({
      action: 'send',
      label: 'GURPS.resolveDamage.sendTo',
      icon: 'fa-solid fa-paper-plane',
      callback: (_event, button) => {
        const input = button.form?.querySelector<HTMLInputElement>('input[name="number"]')

        return { rolls: input?.valueAsNumber || 1, action: 'send' } as DamageRollChoice
      },
    })
  }

  buttons.push({
    action: 'multiple',
    label: 'GURPS.resolveDamage.multiple',
    icon: 'fa-solid fa-clone',
    callback: (_event, button) => {
      const input = button.form?.querySelector<HTMLInputElement>('input[name="number"]')

      return { rolls: input?.valueAsNumber, action: 'multiple' } as DamageRollChoice
    },
  })

  buttons.push({
    action: 'combine',
    label: 'GURPS.resolveDamage.combine',
    icon: 'fa-solid fa-plus',
    callback: (_event, button) => {
      const input = button.form?.querySelector<HTMLInputElement>('input[name="number"]')

      return { rolls: input?.valueAsNumber, action: 'combine' } as DamageRollChoice
    },
  })

  const choice = (await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n!.localize('GURPS.resolveDamage.title') },
    content: await foundry.applications.handlebars.renderTemplate(
      'systems/gurps/templates/apply-damage/resolve-damage-roll.hbs',
      {
        otf,
        rolls: 2,
        def: GURPS.lastTargetedRoll?.rofrcl || 2,
      }
    ),
    buttons,
    default: 'send',
  })) as DamageRollChoice | null

  switch (choice?.action) {
    case 'send':
      GURPS.whisperOtfToOwner(otf, overridetxt, event, false, actor) // Can't blind roll damages (yet)
      break
    case 'multiple': {
      const rolls = choice.rolls || 1

      const targets = Array.from({ length: rolls }, (_, i) => ({ name: (i + 1).toString(), id: (i + 1).toString() }))

      if (isOtf) GurpsWiring.handleGurpslink(event as unknown as JQuery.MouseEventBase, actor, undefined, { targets })
      else await GURPS.modules.Otf.executeOTF(otf, false, event, actor)
      break
    }
    case 'combine': {
      const rolls = choice.rolls || 1

      if (isOtf) {
        multiplyDice(otf, rolls)
        GurpsWiring.handleGurpslink(event as unknown as JQuery.MouseEventBase, actor, undefined, { combined: rolls })
      } else await GURPS.modules.Otf.executeOTF(multiplyDice(otf, rolls) ?? otf, false, event, actor)
      break
    }
  }
}
