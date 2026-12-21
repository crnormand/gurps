import { DamageRoll } from '@rules/combat/damage/damage-roll.js'
import { Combat as CombatRules } from '@rules/combat/unarmed/slams.js'
import { Dice } from '@rules/dice.js'
import { Maneuver, Maneuvers } from '@rules/maneuvers/maneuver.js'
import { generateUniqueId, isNiceDiceEnabled } from '@util/utilities.js'

export interface SlamToken {
  id: string | undefined
  name: string
  actor: {
    system: {
      HP: { max: number }
      basicmove: { value: string | number }
      thrust: string
      conditions: Record<string, unknown>
    }
  }
}

export interface SlamCalculatorData {
  attackerToken: SlamToken
  targetToken?: SlamToken
  isRealTarget: boolean

  attackerHp: number
  attackerSpeed: number
  targetHp: number
  targetSpeed: number

  attackerThr?: string
  targetThr?: string

  relativeSpeed: number

  isAoAStrong: boolean
  shieldDB: number
  useDFRPGRules: boolean
}

interface DiceResult {
  result: number
}

interface DiceTermShape {
  faces?: number
  results: DiceResult[]
}

interface RollTermShape {
  number?: number | string
  formula?: string
}

export interface SlamRoll {
  total?: number
  dice: DiceTermShape[]
  terms: RollTermShape[]
  evaluate(): Promise<unknown>
  toJSON?(): object
}

interface SlamEffectData {
  isRealTarget: boolean
  token: SlamToken
}

interface SlamEffect {
  localizationKey: string
  createButton: (label: string, data: SlamEffectData) => string
}

const effects: Record<CombatRules.SlamEffectType, SlamEffect> = {
  unaffected: {
    localizationKey: 'GURPS.notAffected',
    createButton(label) {
      return label
    },
  },
  fallsDown: {
    localizationKey: 'GURPS.fallsDownApplyProne',
    createButton(label, data) {
      return data.isRealTarget ? `["${label}" /st + prone :${data.token.id}]` : label
    },
  },
  dxCheck: {
    localizationKey: 'GURPS.dxCheckOrFallApplyProne',
    createButton(label, data) {
      return data.isRealTarget
        ? `["${label}" /sel ${data.token.id} \\\\ /if ! [DX] /st + prone]`
        : label.replace('DX', '[DX]')
    },
  },
}

interface SlamResultData extends SlamEffectData {
  effect: SlamEffect
  get name(): string
  get id(): string | undefined
}

export async function calculateSlam(data: SlamCalculatorData): Promise<void> {
  // Calculate the slam damage rolls for both the attacker and the target.
  const { attackerDamage, defenderDamage } = CombatRules.calculateSlamDamageRollsDFRPG(
    getSlamParticipantData(data.attackerToken, data.attackerThr, data.isAoAStrong),
    getSlamParticipantData(data.targetToken, data.targetThr, false),
    data.relativeSpeed
  )

  // Roll the Attacker's damage.
  const attackerDice = attackerDamage.dice.setFlavorText(`Slam Attacker's roll`).setMinimum(true)
  const targetDice = defenderDamage.dice.setFlavorText(`Slam Target's roll`).setMinimum(true)

  console.log(attackerDice.formula(), ':', targetDice.formula())

  const attackerRoll = Roll.create(attackerDice.formula())

  await attackerRoll.evaluate()
  const attackerResult = attackerRoll.total ?? 0

  // Roll the Target's damage.

  const targetRoll = Roll.create(targetDice.formula())

  await targetRoll.evaluate()
  const targetResult = targetRoll.total ?? 0

  const targetToken = data.targetToken ?? {
    id: undefined,
    name: '',
    actor: {
      system: { HP: { max: 0 }, basicmove: { value: 0 }, thrust: '1d-5', conditions: {} as Record<string, unknown> },
    },
  }
  const attackerToken = data.attackerToken ?? { id: undefined, name: '', actor: {} }

  // Check the slam effect based on the damage rolls.
  const slamResult = CombatRules.determineSlamEffect(attackerResult, targetResult)

  const resultData: SlamResultData = {
    effect: effects.unaffected,
    token: targetToken,
    isRealTarget: data.isRealTarget,
    get name() {
      return this.token.name
    },
    get id() {
      return this.token.id
    },
  }

  if (slamResult.targetResult === 'fallsDown') {
    resultData.effect = effects.fallsDown
  } else if (slamResult.targetResult === 'dxCheck') {
    resultData.effect = effects.dxCheck
  } else if (slamResult.attackerResult === 'dxCheck') {
    resultData.token = attackerToken
    resultData.effect = effects.dxCheck
    resultData.isRealTarget = true
  } else if (slamResult.attackerResult === 'fallsDown') {
    resultData.token = attackerToken
    resultData.effect = effects.fallsDown
    resultData.isRealTarget = true
  }

  const label =
    game.i18n!.format(resultData.effect.localizationKey, resultData as any) ?? resultData.effect.localizationKey

  const result = resultData.effect.createButton(label, resultData)

  const html = await foundry.applications.handlebars.renderTemplate('systems/gurps/templates/slam-results.hbs', {
    id: generateUniqueId(),
    attacker: attackerToken.name,
    attackerHp: data.attackerHp,
    attackerRaw: data.attackerThr,
    attackerDice: attackerDamage,
    attackerResult,
    attackerExplain: explainDieRoll(attackerRoll, data.isAoAStrong, data.shieldDB, data.relativeSpeed, false),
    target: targetToken.name,
    targetHp: data.targetHp,
    targetRaw: data.targetThr,
    targetDice: defenderDamage,
    targetResult,
    targetExplain: explainDieRoll(targetRoll, false, -data.shieldDB, data.relativeSpeed, false),
    effect: resultData.effect,
    isAoAStrong: data.isAoAStrong,
    relativeSpeed: data.relativeSpeed,
    result,
    shieldDB: data.shieldDB,
    useDFRPGRules: data.useDFRPGRules,
  })

  const messageData = {
    user: game.user!.id,
    content: html,
    roll: JSON.stringify(attackerRoll),
    sound: rollThemBones([targetRoll]),
  }

  await ChatMessage.create(messageData)
  const targets: Token.Implementation[] = []

  game.user!.targets.forEach(target => targets.push(target))
  game.user!.targets.clear()
  await GURPS.modules.Otf.executeOTF(`/r [${attackerResult} cr @${targetToken.name} "slam damage"]`)
  GURPS.LastActor =
    'actor' in targetToken && targetToken.actor ? (targetToken.actor as unknown as Actor.Implementation) : null
  await GURPS.modules.Otf.executeOTF(`/r [${targetResult} cr @${attackerToken.name} "slam damage"]`)
  GURPS.LastActor = attackerToken.actor as unknown as Actor.Implementation
  targets.forEach(target => game.user!.targets.add(target))
}

function rollThemBones(rollArray: SlamRoll | SlamRoll[]): string | undefined {
  if (isNiceDiceEnabled()) return CONFIG?.sounds.dice

  const rolls = Array.isArray(rollArray) ? rollArray : [rollArray]
  const dice: {
    result: number
    resultLabel: number
    type: string
    vectors: never[]
    options: object
  }[] = []

  rolls.forEach(roll => {
    roll.dice.forEach(die => {
      const type = `d${die.faces ?? 0}`

      die.results.forEach(result =>
        dice.push({
          result: result.result,
          resultLabel: result.result,
          type,
          vectors: [],
          options: {},
        })
      )
    })
  })

  if (dice.length > 0) {
    const dice3d = (game as typeof game & { dice3d?: { show(data: object): Promise<void> } }).dice3d

    void dice3d?.show({ throws: [{ dice }] })
  }

  return undefined
}

function explainDieRoll(roll: SlamRoll, isAoAStrong = false, shieldDB = 0, velocity = 0, min = false): string {
  const diceArray = roll.dice
  const resultsArray = diceArray.flatMap(it => it.results)
  const results = resultsArray.map(it => it.result)

  let explanation =
    roll.terms.length > 1
      ? `${game.i18n!.localize('GURPS.rolled') ?? 'GURPS.rolled'} (${results})`
      : `${game.i18n!.localize('GURPS.rolled') ?? 'GURPS.rolled'} ${results}`

  if (roll.terms[2]?.number !== '0') explanation += `${roll.terms[1]?.formula ?? ''}${roll.terms[2]?.formula ?? ''}`

  if (isAoAStrong) explanation += ` + 2 (${game.i18n!.localize('GURPS.slamAOAStrong') ?? 'GURPS.slamAOAStrong'})`
  const sign = shieldDB >= 0 ? '+' : '-'

  if (shieldDB)
    explanation += ` ${sign} ${Math.abs(shieldDB)} (${game.i18n!.localize('GURPS.slamShieldDB') ?? 'GURPS.slamShieldDB'})`
  if (velocity)
    explanation += ` + ${velocity} ${game.i18n!.localize('GURPS.slamRelativeVelocity') ?? 'GURPS.slamRelativeVelocity'}`
  if (min) explanation += ` (${game.i18n!.localize('GURPS.minimum') ?? 'GURPS.minimum'} 1)`

  return explanation
}

/**
 * This is the firewall between Foundry data and the Rules module.
 * @param token The token representing the participant in the slam.
 * @param thrust The thrust value for the participant.
 * @param isAoAStrong Indicates if the participant is performing an AoA strong maneuver.
 * @param shieldBonus The shield bonus for the participant.
 * @returns The slam participant data object.
 */
function getSlamParticipantData(
  token: SlamToken | undefined,
  thrust: string | undefined,
  isAoAStrong = false,
  shieldBonus = 0
): CombatRules.SlamParticipant {
  const actor = token?.actor

  if (!actor) {
    if (!thrust) throw new Error('Thrust value is required when no actor is present.')

    return {
      get damageThrust() {
        return Dice.factory(thrust)
      },
      get maneuver() {
        if (isAoAStrong) {
          return aoAStrong()
        } else {
          return notAoAStrong()
        }
      },
      get shieldBonus() {
        return shieldBonus
      },
    }
  }

  const system = actor.system
  const thrustValue = (system?.thrust as string) || thrust

  if (!thrustValue) throw new Error('Thrust value is required when no actor thrust is present.')

  return {
    get damageThrust() {
      return Dice.factory(thrustValue)
    },
    get maneuver() {
      const conditions = system.conditions as { maneuver?: string } | undefined

      return Maneuvers.list[conditions?.maneuver ?? ''] ?? notAoAStrong()
    },
    get shieldBonus() {
      return shieldBonus
    },
  }

  function notAoAStrong(): Maneuver {
    return {
      modifyDamage: (damage: DamageRoll) => damage,
    }
  }

  function aoAStrong(): Maneuver {
    return {
      modifyDamage: (damage: DamageRoll) => Maneuvers.list['aoa_strong'].modifyDamage(damage),
    }
  }
}
