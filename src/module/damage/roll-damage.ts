import { ActionFuncContext } from '@module/otf/actionFuncs.js'
import { calculateMessageMode } from '@module/otf/dieroll.js'
import { RollConfirmationDialog } from '@module/otf/rollConfirmationDialog.js'
import { DamageAction, DerivedDamageAction, UserTarget } from '@module/otf/types.js'
import { FoundryUtils, MessageMode } from '@module/util/foundry-utils.js'
import * as Settings from '@module/util/miscellaneous-settings.js'

import { createDamageChatMessage } from './damagechat.js'

export async function rollDamage(
  canRoll: any,
  token: Token | null,
  actor: Actor.Implementation | null,
  actionFormula: string,
  action: DamageAction | DerivedDamageAction,
  event: ActionFuncContext | null,
  overrideText: string | null,
  targets: UserTarget[]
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
      await _createChatMessage(actor, actionFormula, action, event, overrideText, targets)

      return true
    } else {
      await GURPS.ModifierBucket.clearTaggedModifiers()
      GURPS.stopActions = true

      return false
    }
  } else {
    await _createChatMessage(actor, actionFormula, action, event, overrideText, targets)

    return true
  }
}

async function _createChatMessage(
  actor: Actor.Implementation | null,
  actionFormula: string,
  action: DamageAction | DerivedDamageAction,
  event: ActionFuncContext | null,
  overrideText: string | null,
  targets: UserTarget[]
) {
  const result = await createDamageChatMessage(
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

  action.actionResultData = {
    roll: result?.draggableData?.[0]?.roll,
    damage: result?.draggableData?.[0]?.damage,
    isB378: result?.draggableData?.[0]?.isB378 ?? false,
  }

  if (action.next) {
    return await GURPS.modules.Otf.performAction(action.next, actor, event, targets)
  }

  return true
}
