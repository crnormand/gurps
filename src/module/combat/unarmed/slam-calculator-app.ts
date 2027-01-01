import { Application } from '@gurps-types/foundry/application.js'
import { Dice } from '@rules/dice.js'
import { DeepPartial } from 'fvtt-types/utils'

import { calculateSlam, SlamCalculatorData } from './slam-calculator.js'

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

interface SlamDataUpdated {
  attackerHpChanged: boolean
  attackerThrChanged: boolean
  attackerSpeedChanged: boolean
  shieldDBChanged: boolean
  targetHpChanged: boolean
  targetThrChanged: boolean
  targetSpeedChanged: boolean
}

/** Data handed to the template and to SlamCalculator.process(). */
// Declare SlamCalculatorContext as implementing both SlamCalculatorData and Application.RenderContext
type SlamCalculatorContext = SlamCalculatorData & SlamDataUpdated & Application.RenderContext

export class SlamCalculatorApp extends HandlebarsApplicationMixin(ApplicationV2)<SlamCalculatorContext> {
  data = {} as SlamCalculatorData

  /** Open a calculator for the given attacker and (optional) target. */
  static process(
    attacker: foundry.canvas.placeables.Token.Implementation,
    target?: foundry.canvas.placeables.Token.Implementation | undefined
  ): SlamCalculatorApp {
    const calc = new SlamCalculatorApp(attacker, target)

    void calc.render({ force: true })

    return calc
  }

  constructor(
    attacker: foundry.canvas.placeables.Token.Implementation,
    target: foundry.canvas.placeables.Token.Implementation | undefined,
    options: DeepPartial<foundry.applications.api.ApplicationV2.Configuration> = {}
  ) {
    super(options)

    this.data.useDFRPGRules = true

    if (!attacker) throw new Error('Attacker token is required')
    this.data.attackerToken = attacker
    this.data.attackerName = attacker.name
    this.data.attackerHp = attacker.actor!.system.HP?.max ?? 10
    this.data.attackerThr = (attacker.actor!.system.thrust as string) || '1d-5'
    this.data.attackerSpeed = parseInt(String(attacker.actor!.system.basicmove?.value)) ?? 5
    this.data.shieldDB = 0

    this.data.targetToken = target
    this.data.targetName = target ? target.name : 'Unknown'
    this.data.targetHp = target ? (target.actor!.system.HP!.max ?? 10) : 10
    this.data.targetThr = (target?.actor?.system.thrust as string) || '1d-5'
    this.data.targetSpeed = 0

    this.data.relativeSpeed = this.relativeSpeed
  }

  static override DEFAULT_OPTIONS: DeepPartial<foundry.applications.api.ApplicationV2.Configuration> = {
    classes: ['gurps', 'sheet', 'modern-sheet', 'ms-slam-calculator'],
    id: 'gurps-slam-calculator',
    tag: 'form',
    position: {
      width: 350,
      height: 'auto',
    },
    window: {
      // V2 localizes window titles itself, which avoids touching `game.i18n` at class-definition time.
      title: 'GURPS.slamCalculator',
      minimizable: false,
      resizable: false,
    },
    form: {
      handler: SlamCalculatorApp.#onSubmit,
      closeOnSubmit: true, // V1 FormApplication closed on submit by default; V2 does not.
      submitOnChange: false,
    },
    actions: {
      useDFRPGRules: SlamCalculatorApp.#onUseDFRPGRules,
    },
  }

  static #onUseDFRPGRules(this: SlamCalculatorApp, event: PointerEvent, _target: HTMLElement): void {
    const input = _target as HTMLInputElement

    this.data.useDFRPGRules = input.checked
    this.render()
  }

  static override PARTS: Record<string, foundry.applications.api.HandlebarsApplicationMixin.HandlebarsTemplatePart> = {
    header: { template: 'systems/gurps/templates/combat/slam-calculator/header.hbs' },
    attacker: { template: 'systems/gurps/templates/combat/slam-calculator/attacker.hbs' },
    target: { template: 'systems/gurps/templates/combat/slam-calculator/target.hbs' },
    velocity: { template: 'systems/gurps/templates/combat/slam-calculator/velocity.hbs' },
    footer: { template: 'systems/gurps/templates/combat/slam-calculator/footer.hbs' },
  }

  get relativeSpeed(): number {
    return this.data.attackerSpeed + this.data.targetSpeed
  }

  get attackerHpChanged(): boolean {
    return this.data.attackerHp !== this.data.attackerToken.actor!.system.HP?.max
  }

  get attackerThrChanged(): boolean {
    return this.data.attackerThr !== this.data.attackerToken.actor!.system.thrust
  }

  get attackerSpeedChanged(): boolean {
    return this.data.attackerSpeed !== parseInt(String(this.data.attackerToken.actor!.system.basicmove?.value))
  }

  get shieldDBChanged(): boolean {
    return this.data.shieldDB !== 0
  }

  get targetHpChanged(): boolean {
    return this.data.targetHp !== (this.data.targetToken ? this.data.targetToken.actor!.system.HP?.max : 10)
  }

  get targetThrChanged(): boolean {
    return (
      this.data.targetThr !== (this.data.targetToken ? (this.data.targetToken.actor!.system.thrust as string) : '1d-5')
    )
  }

  get targetSpeedChanged(): boolean {
    return this.data.targetSpeed !== 0
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  override async _prepareContext(
    options: foundry.applications.api.ApplicationV2.RenderOptions
  ): Promise<SlamCalculatorContext> {
    const base = await super._prepareContext(options)

    return {
      ...base,
      useDFRPGRules: this.data.useDFRPGRules,

      attackerToken: this.data.attackerToken,
      attackerName: this.data.attackerName,
      attackerHp: this.data.attackerHp,
      attackerHpChanged: this.attackerHpChanged,
      attackerThr: this.data.attackerThr,
      attackerThrChanged: this.attackerThrChanged,
      attackerSpeed: this.data.attackerSpeed,
      attackerSpeedChanged: this.attackerSpeedChanged,
      shieldDB: this.data.shieldDB,
      shieldDBChanged: this.shieldDBChanged,

      targetToken: this.data.targetToken,
      targetName: this.data.targetName,
      targetHp: this.data.targetHp ?? 0,
      targetHpChanged: this.targetHpChanged,
      targetThr: this.data.targetThr,
      targetThrChanged: this.targetThrChanged,
      targetSpeed: this.data.targetSpeed,
      targetSpeedChanged: this.targetSpeedChanged,
      isRealTarget: !!this.data.targetToken,

      relativeSpeed: this.relativeSpeed,
    }
  }

  /* -------------------------------------------- */
  /*  Input handling                              */
  /* -------------------------------------------- */

  protected override async _onRender(
    context: DeepPartial<SlamCalculatorContext>,
    options: Record<string, unknown>
  ): Promise<void> {
    await super._onRender(context, options)

    this.element.querySelector<HTMLElement>('#attacker-thr')?.addEventListener('change', event => {
      const input = event.target

      if (input instanceof HTMLInputElement)
        this.data.attackerThr = Dice.valid(input.value)
          ? Dice.factory(input.value).toString()
          : Dice.factory('1d-5').toString()
    })

    this.element.querySelector<HTMLElement>('#attacker-hp')?.addEventListener('change', event => {
      const input = event.target

      if (input instanceof HTMLInputElement) this.data.attackerHp = parseInputValue(input, 10)
    })

    this.element.querySelector<HTMLElement>('#attacker-speed')?.addEventListener('change', event => {
      const input = event.target

      if (input instanceof HTMLInputElement) {
        this.data.attackerSpeed = parseInputValue(input, 5)
        this.data.relativeSpeed = this.relativeSpeed

        this.render()
      }
    })

    this.element.querySelector<HTMLElement>('#db')?.addEventListener('change', event => {
      const input = event.target

      if (input instanceof HTMLInputElement) this.data.shieldDB = parseInputValue(input, 0)
    })

    this.element.querySelector<HTMLElement>('#target-thr')?.addEventListener('change', event => {
      const input = event.target

      if (input instanceof HTMLInputElement)
        this.data.targetThr = Dice.valid(input.value)
          ? Dice.factory(input.value).toString()
          : Dice.factory('1d-5').toString()
    })

    this.element.querySelector<HTMLElement>('#target-hp')?.addEventListener('change', event => {
      const input = event.target

      if (input instanceof HTMLInputElement) this.data.targetHp = parseInputValue(input, 10)
    })

    this.element.querySelector<HTMLElement>('#target-speed')?.addEventListener('change', event => {
      const input = event.target

      if (input instanceof HTMLInputElement) {
        this.data.targetSpeed = parseInputValue(input, 0)
        this.data.relativeSpeed = this.relativeSpeed

        this.render()
      }
    })

    function parseInputValue(input: HTMLInputElement, defaultValue = 0): number {
      const value = parseInt(input.value, 10)

      return Number.isNaN(value) ? defaultValue : value
    }
  }

  /* -------------------------------------------- */
  /*  Submit                                      */
  /* -------------------------------------------- */

  /** Bound to the app instance by ApplicationV2, so `this` is the SlamCalculatorApp. */
  static async #onSubmit(
    this: SlamCalculatorApp,
    _event: SubmitEvent | Event,
    _form: HTMLFormElement,
    _formData: FormDataExtended
  ): Promise<void> {
    await calculateSlam(this.data)
  }
}
