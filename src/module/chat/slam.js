'use strict'

import { ChatProcessors } from '@module/chat.js'
import selectTarget from '@module/util/select-target.js'
import { isValidDiceTerm } from '@util/damage-utils.js'

import ChatProcessor from './chat-processor.js'
import { calculateSlam } from './slam-calc.js'

/**
 * Handle the '/slam' command. Must have a selected actor.
 */
export default class SlamChatProcessor extends ChatProcessor {
  static initialize() {
    ChatProcessors.registerProcessor(new SlamChatProcessor())
  }

  constructor() {
    super()
  }

  help() {
    return '/slam'
  }

  matches(line) {
    return line.startsWith('/slam')
  }

  async process() {
    let actor = GURPS.LastActor

    if (!actor) {
      ui.notifications.warn(game.i18n.localize('GURPS.chatYouMustHaveACharacterSelected'))

      return
    }

    // see if there are any targets
    let targets = actor.getOwners().flatMap(user => [...user.targets])

    // try to find the attacker's token
    let attacker = actor.token || canvas.tokens.placeables.find(it => it.actor === actor)

    if (targets.length === 1) SlamCalculatorForm.process(attacker, [...targets][0])
    else if (targets.length > 1) selectTarget().then(target => SlamCalculatorForm.process(attacker, target))
    else SlamCalculatorForm.process(attacker, null)

    this.privateMessage('Opening Slam Calculator')
  }

  privateMessage(text) {
    this.priv(text)
  }
}

// TODO: Convert to ApplicationV2
class SlamCalculatorForm extends FormApplication {
  static process(attackerToken, targetToken) {
    let calc = new SlamCalculatorForm(attackerToken, targetToken)

    calc.render(true)
  }

  /**
   * Construct the dialog.
   * @param {Token} attackerToken
   * @param {Token} targetToken
   * @param {*} options
   */
  constructor(attackerToken, targetToken, options = {}) {
    super(options)

    this._attackerToken = attackerToken
    this._targetToken = targetToken

    this._attackerHp = attackerToken ? attackerToken.actor.system.HP.max : 10
    this._attackerSpeed = attackerToken ? parseInt(attackerToken.actor.system.basicmove.value) : 5

    this._targetHp = targetToken ? targetToken.actor.system.HP.max : 10
    this._targetSpeed = 0

    this._attackerThr = attackerToken ? attackerToken.actor.system.thrust : '1d-5'
    this._targetThr = targetToken ? targetToken.actor.system.thrust : '1d-5'

    this._isAoAStrong = false
    this._useDFRPGRules = true
    this._shieldDB = 0
  }

  /** @override */
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      template: 'systems/gurps/templates/slam-calculator.hbs',
      popOut: true,
      minimizable: false,
      jQuery: true,
      resizable: false,
      title: game.i18n.localize('GURPS.slamCalculator'),
    })
  }

  getData(options) {
    const data = super.getData(options)

    data.attackerToken = this._attackerToken
    data.targetToken = this._targetToken || { name: game.i18n.localize('GURPS.target') }
    data.isRealTarget = !!this._targetToken

    data.attackerHp = this._attackerHp
    data.attackerSpeed = this._attackerSpeed

    data.targetHp = this._targetHp
    data.targetSpeed = this._targetSpeed

    data.attackerThr = this._attackerThr
    data.targetThr = this._targetThr

    data.relativeSpeed = this.relativeSpeed

    data.isAoAStrong = this._isAoAStrong
    data.shieldDB = this._shieldDB
    data.useDFRPGRules = this._useDFRPGRules

    return data
  }

  get relativeSpeed() {
    return this._attackerSpeed + this._targetSpeed
  }

  _updateObject() {
    calculateSlam(this.getData())
  }

  /** @override */
  activateListeners(html) {
    super.activateListeners(html)

    html.find('#aoa').click(ev => {
      this._isAoAStrong = $(ev.currentTarget).is(':checked')
    })

    html.find('#dfrpgrules').click(ev => {
      this._useDFRPGRules = $(ev.currentTarget).is(':checked')
      setTimeout(() => this.render(true), 10)
    })

    html.find('#db').change(ev => {
      this._shieldDB = parseInt(ev.currentTarget.value)
    })

    html.find('#attacker-speed').change(ev => {
      this._attackerSpeed = parseInt(ev.currentTarget.value)
      this.render(false)
    })

    html.find('#target-speed').change(ev => {
      this._targetSpeed = parseInt(ev.currentTarget.value)
      this.render(false)
    })

    html.find('#attacker-hp').change(ev => {
      this._attackerHp = parseInt(ev.currentTarget.value)
    })

    html.find('#target-hp').change(ev => {
      this._targetHp = parseInt(ev.currentTarget.value)
    })

    html.find('#attacker-thr').change(ev => {
      this._attackerThr = isValidDiceTerm(ev.currentTarget.value) ? ev.currentTarget.value : '1d-5'
    })

    html.find('#target-thr').change(ev => {
      this._targetThr = isValidDiceTerm(ev.currentTarget.value) ? ev.currentTarget.value : '1d-5'
    })
  }
}
