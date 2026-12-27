import { DamageRoll } from '@rules/combat/damage/damage-roll.js'
import { Combat as Unarmed } from '@rules/combat/unarmed/slams.js'
import { Dice, MINUS } from '@rules/dice.js'

export interface SlamCalculatorData {
  attackerToken: foundry.canvas.placeables.Token
  targetToken?: foundry.canvas.placeables.Token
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
  roll: Roll
  result: number
  isMinimum: boolean
}

export async function calculateSlam(data: SlamCalculatorData) {
  //Get the damage rolls from the @rules module.
  const attackerParticipant: Unarmed.SlamParticipant = {
    hitPoints: data.attackerHp,
    damageThrust: Dice.factory(data.attackerThr),
    shieldBonus: data.shieldDB,
  }

  const targetParticipant: Unarmed.SlamParticipant = {
    hitPoints: data.targetHp,
    damageThrust: Dice.factory(data.targetThr),
    shieldBonus: 0,
  }

  // Get the Slam damage rolls based on the selected ruleset.
  const slamResult = data.useDFRPGRules
    ? Unarmed.calculateSlamDamageRollsDFRPG(attackerParticipant, targetParticipant, data.relativeSpeed)
    : Unarmed.calculateSlamDamageRollsBasic(attackerParticipant, targetParticipant, data.relativeSpeed) // Replace with alternative calculation if needed

  // Roll the damage dice for both attacker and target.
  const attackResult = await rollSlamDamage(slamResult.attackerDamage)
  const targetResult = await rollSlamDamage(slamResult.targetDamage)

  // Determine the Slam effect based on the rolled damage.
  const slamEffect = Unarmed.determineSlamEffect(attackResult.result, targetResult.result)
  const effectText = determineSlamEffect(slamEffect, data)

  const content = await foundry.applications.handlebars.renderTemplate(
    'systems/gurps/templates/slam-calculator/results.hbs',
    {
      attackerName: data.attackerName,
      targetName: data.targetName,
      useDFRPGRules: data.useDFRPGRules,
      relativeSpeed: data.relativeSpeed,
      moveModifier: slamResult.moveModifier,
      effectText,
      participants: [
        getParticipantChatData(
          {
            name: data.attackerName,
            hp: data.attackerHp,
            thrust: Dice.factory(data.attackerThr).toString(),
            shieldDB: data.shieldDB,
          },
          slamResult.attackerDamage,
          attackResult
        ),
        getParticipantChatData(
          {
            name: data.targetName,
            hp: data.targetHp,
            thrust: Dice.factory(data.targetThr).toString(),
          },
          slamResult.targetDamage,
          targetResult
        ),
      ],
    }
  )

  await ChatMessage.create({ content, rolls: [attackResult.roll, targetResult.roll] })
}

async function rollSlamDamage(damage: DamageRoll): Promise<DamageRollResult> {
  const roll = Roll.create(damage.dice.formula())

  await roll.evaluate()
  const result = roll.total ?? 0
  const isMinimum = result < 1 && damage.dice.minimum

  return { roll, result: isMinimum ? 1 : result, isMinimum }
}

function determineSlamEffect(result: Unarmed.SlamResult, data: SlamCalculatorData): string {
  const isAttacker = result.attackerResult !== 'unaffected'
  const type = isAttacker ? result.attackerResult : result.targetResult
  const name = isAttacker ? data.attackerName : data.targetName
  const tokenId = isAttacker ? data.attackerToken?.id : data.isRealTarget ? data.targetToken?.id : undefined

  if (type === 'unaffected') return game.i18n!.format('GURPS.notAffected', { name })

  const key = type === 'fallsDown' ? 'GURPS.fallsDownApplyProne' : 'GURPS.dxCheckOrFallApplyProne'
  const label = game.i18n!.format(key, { name })

  if (!tokenId) return type === 'dxCheck' ? label.replace('DX', '[DX]') : label

  // Keep names containing quotes or brackets intact when the chat OtF parser reads the link.
  const safeLabel = label
    .replaceAll('"', '&#34;')
    .replaceAll("'", '&#39;')
    .replaceAll('[', '&#91;')
    .replaceAll(']', '&#93;')

  if (type === 'fallsDown') return `["${safeLabel}" /st + prone :${tokenId}]`

  return `["${safeLabel}" /sel ${tokenId} \\\\ /if ! [DX] /st + prone]`
}

function getParticipantChatData(
  data: { name: string; hp: number; thrust: string; shieldDB?: number },
  slamResult: DamageRoll,
  result: DamageRollResult
) {
  return {
    name: data.name,
    hp: data.hp,
    thrust: data.thrust,
    shieldDB: data.shieldDB ?? '',
    dice: slamResult.dice.toString(),
    modifier: formatModifierString(slamResult.dice),
    diceResults: result.roll.dice.flatMap(die => die.results).map(it => it.result),
    result: result.result,
    rolled: result.roll.total ?? 0,
    isMinimum: result.isMinimum,
  }
}

function formatModifierString(temp: { modifier: number }) {
  return temp.modifier < 0 ? ` ${MINUS} ${Math.abs(temp.modifier)}` : ` + ${temp.modifier}`
}
