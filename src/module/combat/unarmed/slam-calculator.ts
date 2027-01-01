import { GurpsDie } from '@module/modifier-bucket/bucket-app.js'
import { DamageAction } from '@module/otf/types.js'
import { DamageRoll } from '@rules/combat/damage/damage-roll.js'
import { Unarmed } from '@rules/combat/unarmed/slams.js'
import { Dice, MINUS } from '@rules/dice.js'

export interface SlamCalculatorData {
  attackerToken: foundry.canvas.placeables.Token.Implementation
  targetToken?: foundry.canvas.placeables.Token.Implementation
  isRealTarget: boolean

  attackerName: string
  attackerHp: number
  attackerThr: string
  attackerSpeed: number
  shieldDB: number

  targetName: string
  targetHp: number
  targetThr: string
  targetSpeed: number

  relativeSpeed: number

  useDFRPGRules: boolean
}

type DamageRollResult = {
  roll: Roll.Implementation | undefined
  result: number
  isMinimum: boolean
}

export async function calculateSlam(data: SlamCalculatorData) {
  //Get the damage rolls from the @rules module.
  const attackerParticipant: Unarmed.SlamParticipant = {
    hitPoints: data.attackerHp,
    damageThrust: Dice.factory(data.attackerThr ?? '1d-1'),
    shieldBonus: data.shieldDB,
  }

  const targetParticipant: Unarmed.SlamParticipant = {
    hitPoints: data.targetHp,
    damageThrust: Dice.factory(data.targetThr ?? '1d-1'),
    shieldBonus: 0,
  }

  // Get the Slam damage rolls based on the selected ruleset.
  const slamResult = data.useDFRPGRules
    ? Unarmed.getSlamDamageDFRPG(attackerParticipant, targetParticipant, data.relativeSpeed)
    : Unarmed.getSlamDamageBasic(attackerParticipant, targetParticipant, data.relativeSpeed) // Replace with alternative calculation if needed

  // Roll the damage dice for both attacker and target.
  const attackResult = await rollSlamDamage(slamResult.attackerDamage, data.attackerToken, data.targetToken)
  const targetResult = await rollSlamDamage(slamResult.targetDamage, data.targetToken, data.attackerToken)

  // Determine the Slam effect based on the rolled damage.
  const slamEffect = Unarmed.determineSlamEffect(attackResult.result, targetResult.result)

  // If target.effect === fallsDown or dxCheck, and target token does not exist, set the "unselect" flag.
  const unselectFlag =
    (slamEffect.targetResult === 'fallsDown' || slamEffect.targetResult === 'dxCheck') && !data.targetToken

  const effectText = determineSlamEffect(slamEffect, data)

  const content = await foundry.applications.handlebars.renderTemplate(
    'systems/gurps/templates/combat/slam-calculator/results.hbs',
    {
      attackerName: data.attackerName,
      targetName: data.targetName,
      useDFRPGRules: data.useDFRPGRules,
      relativeSpeed: data.relativeSpeed,
      effectText,
      unselectFlag,
      participants: [
        getParticipantChatData(
          {
            name: data.attackerName,
            hp: data.attackerHp,
            thrust: data.attackerThr,
            shieldDB: data.shieldDB,
            relativeSpeed: data.relativeSpeed,
          },
          data.useDFRPGRules
            ? Unarmed.calculateSlamDamageRollDFRPG({ participant: attackerParticipant, velocity: data.relativeSpeed })
            : Unarmed.calculateSlamDamageRollBasic({ participant: attackerParticipant, velocity: data.relativeSpeed }),
          slamResult.attackerDamage,
          attackResult
        ),
        getParticipantChatData(
          {
            name: data.targetName,
            hp: data.targetHp,
            thrust: data.targetThr,
            shieldDB: -data.shieldDB,
            relativeSpeed: data.relativeSpeed,
          },
          data.useDFRPGRules
            ? Unarmed.calculateSlamDamageRollDFRPG({ participant: targetParticipant, velocity: data.relativeSpeed })
            : Unarmed.calculateSlamDamageRollBasic({ participant: targetParticipant, velocity: data.relativeSpeed }),
          slamResult.targetDamage,
          targetResult
        ),
      ],
    }
  )

  await ChatMessage.create({ content })
}

async function rollSlamDamage(
  damage: DamageRoll,
  attacker?: foundry.canvas.placeables.Token.Implementation,
  target?: foundry.canvas.placeables.Token.Implementation
): Promise<DamageRollResult> {
  // Construct a DamageAction and process the damage roll through the GURPS damage module.
  const action: DamageAction = {
    type: 'damage',
    formula: damage.toString(),
    damagetype: damage.type.abbreviation,
    targetedTokens:
      target && target.id
        ? [{ name: target.name, id: target.id }]
        : [{ name: game.i18n!.localize('GURPS.unknownTarget'), id: '' }],
    sourceId: attacker?.actor?.id ?? undefined,
    blindroll: false,
    accumulate: false,
    orig: damage.toString(),
  }

  await GURPS.modules.Otf.performAction(action, attacker?.actor, null, [
    { name: target?.name ?? '', id: target?.id ?? '' },
  ])

  if (!action.actionResultData) throw new Error('Failed to get Slam damage result data')

  const resultContext = action.actionResultData

  return {
    roll: resultContext?.roll,
    result: resultContext?.damage,
    isMinimum: resultContext?.isB378,
  } as DamageRollResult
}

function determineSlamEffect(result: Unarmed.SlamResult, data: SlamCalculatorData): string {
  const isAttacker = result.attackerResult !== 'unaffected'
  const type = isAttacker ? result.attackerResult : result.targetResult
  const name = isAttacker ? data.attackerName : data.targetName
  const tokenId = isAttacker ? data.attackerToken?.id : data.targetToken ? data.targetToken?.id : undefined

  if (type === 'unaffected') return game.i18n!.format('GURPS.notAffected', { name })

  const key = type === 'fallsDown' ? 'GURPS.fallsDownApplyProne' : 'GURPS.dxCheckOrFallApplyProne'
  const label = game.i18n!.format(key, { name })

  // if (!tokenId) return type === 'dxCheck' ? label.replace('DX', '[DX]') : label

  // Keep names containing quotes or brackets intact when the chat OtF parser reads the link.
  const safeLabel = label
    .replaceAll('"', '&#34;')
    .replaceAll("'", '&#39;')
    .replaceAll('[', '&#91;')
    .replaceAll(']', '&#93;')

  if (type === 'fallsDown')
    return !tokenId ? `["${safeLabel}" /st + prone]` : `["${safeLabel}" /st + prone :${tokenId}]`

  return !tokenId
    ? `["${safeLabel}" /if ! [DX] /st + prone]`
    : `["${safeLabel}" /sel ${tokenId} \\\\ /if ! [DX] /st + prone]`
}

function getParticipantChatData(
  data: { name: string; hp: number; thrust: string; shieldDB: number; relativeSpeed: number },
  damage: DamageRoll,
  slamResult: DamageRoll,
  result: DamageRollResult
) {
  const dice: GurpsDie = result.roll!.terms[0] as GurpsDie

  return {
    name: data.name,
    hp: data.hp,
    baseDice: damage.dice.toString(),
    thrust: Dice.factory(data.thrust ?? '1d-1').toString(),
    shieldDB: data.shieldDB ? displayAsNumber(data.shieldDB) : '',
    dice: slamResult.dice.toString(),
    modifier: formatModifierString(slamResult.dice.modifier),
    diceResults: dice.results.flatMap(die => die.result),
    result: result.result,
    rolled: result.roll!.total ?? 0,
    isMinimum: result.isMinimum,
    moveModifier: displayAsNumber(Unarmed.getSlamMoveModifier(slamResult, data.relativeSpeed)),
  }
}

function formatModifierString(modifier: number) {
  return modifier < 0 ? ` ${MINUS} ${Math.abs(modifier)}` : ` + ${modifier}`
}

function displayAsNumber(value: number) {
  return value < 0 ? `${MINUS}${Math.abs(value)}` : ` +${value}`
}
