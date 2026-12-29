import { ActionFuncContext } from '@module/otf/actionFuncs.js'
import { calculateMessageMode } from '@module/otf/dieroll.js'
import { RollConfirmationDialog } from '@module/otf/rollConfirmationDialog.js'
import { DamageAction, DerivedDamageAction } from '@module/otf/types.js'
import { FoundryUtils, MessageMode } from '@module/util/foundry-utils.js'
import * as Settings from '@module/util/miscellaneous-settings.js'
import { DamageRoll } from '@rules/combat/damage/damage-roll.js'

import { ChatContextData, createDamageChatMessage } from './damagechat.js'

// TODO See if I can entirely retire this function and rely solely on rollDamageV2.
export async function rollDamage(
  canRoll: any,
  token: Token | null,
  actor: Actor.Implementation | null,
  actionFormula: string,
  action: DamageAction | DerivedDamageAction,
  event: ActionFuncContext | null,
  overrideText: string | null,
  targets: string[]
): Promise<boolean> {
  if (!game.settings || !game.i18n || !game.users)
    throw new Error('GURPS | rollDamage: game settings or i18n or users not available.')

  const showRollDialog = game.settings.get(GURPS.SYSTEM_NAME, Settings.SETTING_SHOW_CONFIRMATION_ROLL_DIALOG)

  const messageMode = calculateMessageMode(FoundryUtils.MessageMode, action.blindroll ?? false, event) as MessageMode

  if (showRollDialog && !canRoll.isSlam) {
    const response = await RollConfirmationDialog.wait({
      type: 'damage',
      messages: canRoll.messages,
      action,
      actor,
      token,
      displayFormula: actionFormula,
      messageMode,
    })

    if (response) {
      await createDamageChatMessage(
        actor,
        actionFormula,
        action.damagetype,
        event,
        overrideText,
        targets,
        action.extdamagetype ?? null,
        action.hitlocation ?? null,
        action.blindroll ?? false
      )

      if (action.next) {
        return await GURPS.modules.Otf.performAction(action.next, actor, event, targets)
      }

      return true
    } else {
      await GURPS.ModifierBucket.clearTaggedModifiers()
      GURPS.stopActions = true

      return false
    }
  } else {
    await createDamageChatMessage(
      actor,
      actionFormula,
      action.damagetype,
      event,
      overrideText,
      targets,
      action.extdamagetype ?? null,
      action.hitlocation ?? null,
      action.blindroll ?? false
    )

    if (action.next) {
      return await GURPS.modules.Otf.performAction(action.next, actor, event, targets)
    }

    return true
  }
}

export async function rollDamageV2(
  token: foundry.canvas.placeables.Token.Implementation | null,
  damageRoll: DamageRoll,
  target: foundry.canvas.placeables.Token.Implementation | null,
  messageMode?: MessageMode,
  showRollDialog: boolean = true
): Promise<ChatContextData | undefined> {
  const showDialogSetting = game.settings!.get(GURPS.SYSTEM_NAME, Settings.SETTING_SHOW_CONFIRMATION_ROLL_DIALOG)

  const action: DamageAction = {
    type: 'damage',
    formula: damageRoll.toString(),
    damagetype: damageRoll.type.abbreviation,
    targetedTokens: target && target.id ? [target.id] : [],
    sourceId: token?.id ?? undefined,
    blindroll: false,
    accumulate: false,
    orig: damageRoll.toString(),
  }

  if (showDialogSetting && showRollDialog) {
    if (!messageMode) messageMode = MessageMode.Public

    const response = await RollConfirmationDialog.wait({
      type: 'damage',
      messages: [],
      action,
      actor: token?.actor,
      token,
      displayFormula: damageRoll.toString(),
      messageMode,
    })

    if (!response) {
      GURPS.ModifierBucket.clearTaggedModifiers()
      GURPS.stopActions = true

      return undefined
    }
  }

  return await createDamageChatMessage(
    token?.actor ?? null,
    action.formula,
    action.damagetype,
    null,
    null,
    action.targetedTokens ?? [],
    action.extdamagetype ?? null,
    action.hitlocation ?? null,
    action.blindroll ?? messageMode === MessageMode.Blind
  )
}
