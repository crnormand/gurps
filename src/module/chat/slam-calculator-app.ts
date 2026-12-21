import { Application } from '@gurps-types/foundry/application.js'
import { isValidDiceTerm } from '@util/damage-utils.js'
import { DeepPartial } from 'fvtt-types/utils'

import { calculateSlam, SlamCalculatorData, SlamToken } from './slam-calc.ts'

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

/** Data handed to the template and to SlamCalculator.process(). */
// Declare SlamCalculatorContext as implementing both SlamCalculatorData and Application.RenderContext
type SlamCalculatorContext = SlamCalculatorData & Application.RenderContext

type FieldHandler = (input: HTMLInputElement) => { rerender: boolean } | void

export class SlamCalculatorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  /** Open a calculator for the given attacker and (optional) target. */
  static process(attacker: SlamToken | null, target?: SlamToken | null): SlamCalculatorApp {
    const calc = new SlamCalculatorApp(attacker, target ?? null)

    void calc.render({ force: true })

    return calc
  }

  constructor(
    attacker: SlamToken | null,
    target: SlamToken | null,
    options: DeepPartial<foundry.applications.api.ApplicationV2.Configuration> = {}
  ) {
    super(options)

    this._attacker = attacker
    this._target = target

    this._attackerHp = attacker ? attacker.actor.system.HP.max : 10
    this._attackerSpeed = attacker ? parseInt(String(attacker.actor.system.basicmove.value)) : 5

    this._targetHp = target ? target.actor.system.HP.max : 10

    this._attackerThr = attacker ? attacker.actor.system.thrust : '1d-5'
    this._targetThr = target ? target.actor.system.thrust : '1d-5'
  }

  static override DEFAULT_OPTIONS: DeepPartial<foundry.applications.api.ApplicationV2.Configuration> = {
    classes: ['gurps', 'slam-calculator'],
    id: 'gurps-slam-calculator',
    tag: 'form',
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
  }

  static override PARTS: Record<string, foundry.applications.api.HandlebarsApplicationMixin.HandlebarsTemplatePart> = {
    form: { template: 'systems/gurps/templates/slam-calculator.hbs' },
  }

  private _attacker: SlamToken | null
  private _target: SlamToken | null

  private _attackerHp: number
  private _attackerSpeed: number
  private _targetHp: number
  private _targetSpeed = 0

  private _attackerThr: string
  private _targetThr: string

  private _isAoAStrong = false
  private _useDFRPGRules = true
  private _shieldDB = 0

  get relativeSpeed(): number {
    return this._attackerSpeed + this._targetSpeed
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
      attackerToken: this._attacker as SlamToken,
      targetToken: this._target ?? {
        id: undefined,
        name: game.i18n!.localize('GURPS.target'),
        actor: {
          system: {
            HP: { max: 0 },
            basicmove: { value: 0 },
            thrust: '1d-5',
            conditions: {} as Record<string, unknown>,
          },
        },
      },
      isRealTarget: !!this._target,

      attackerHp: this._attackerHp,
      attackerSpeed: this._attackerSpeed,

      targetHp: this._targetHp,
      targetSpeed: this._targetSpeed,

      attackerThr: this._attackerThr,
      targetThr: this._targetThr,

      relativeSpeed: this.relativeSpeed,

      isAoAStrong: this._isAoAStrong,
      shieldDB: this._shieldDB,
      useDFRPGRules: this._useDFRPGRules,
    }
  }

  /* -------------------------------------------- */
  /*  Input handling                              */
  /* -------------------------------------------- */

  /**
   * One handler per input id. Returning `{ rerender: true }` refreshes the window
   * (e.g. so the relative speed display updates).
   */
  #fieldHandlers: Record<string, FieldHandler> = {
    aoa: el => {
      this._isAoAStrong = el.checked
    },
    dfrpgrules: el => {
      this._useDFRPGRules = el.checked

      return { rerender: true } // V1 needed a setTimeout hack here; V2 re-renders cleanly.
    },
    db: el => {
      this._shieldDB = parseInt(el.value)
    },
    'attacker-speed': el => {
      this._attackerSpeed = parseInt(el.value)

      return { rerender: true }
    },
    'target-speed': el => {
      this._targetSpeed = parseInt(el.value)

      return { rerender: true }
    },
    'attacker-hp': el => {
      this._attackerHp = parseInt(el.value)
    },
    'target-hp': el => {
      this._targetHp = parseInt(el.value)
    },
    'attacker-thr': el => {
      this._attackerThr = isValidDiceTerm(el.value) ? el.value : '1d-5'
    },
    'target-thr': el => {
      this._targetThr = isValidDiceTerm(el.value) ? el.value : '1d-5'
    },
  }

  /**
   * Attach a single delegated listener on first render only.
   * `_onRender` runs on every render and `this.element` persists between renders,
   * so adding listeners there would stack duplicates.
   */
  protected override async _onFirstRender(
    context: SlamCalculatorContext,
    options: Record<string, unknown>
  ): Promise<void> {
    super._onFirstRender(context, options)

    this.element.addEventListener('change', event => {
      const input = event.target

      if (!(input instanceof HTMLInputElement)) return

      const result = this.#fieldHandlers[input.id]?.(input)

      if (result?.rerender) void this.render()
    })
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
    // State lives on the instance (updated by the change handlers), so form data is not needed.
    const options = {} as Application.RenderOptions
    const context = await this._prepareContext(options)

    await calculateSlam(context)
  }
}
