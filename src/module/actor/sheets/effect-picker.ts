import { Application } from '@gurps-types/foundry/application.js'
import { HandlebarsApplicationMixin } from '@gurps-types/foundry/handlebars.js'
import { getGame } from '@module/util/guards.js'
import { systemPath } from '@module/util/misc.js'
import { DeepPartial } from 'fvtt-types/utils'

/* ---------------------------------------- */

const EFFECT_CATEGORIES = [
  { label: 'GURPS.effectPicker.postures', ids: ['prone', 'kneel', 'crouch', 'sit', 'crawl'] },
  {
    label: 'GURPS.effectPicker.combat',
    ids: ['stun', 'mentalstun', 'grapple', 'shock1', 'shock2', 'shock3', 'shock4'],
  },
  {
    label: 'GURPS.effectPicker.conditions',
    ids: [
      'reeling',
      'exhausted',
      'fly',
      'fall',
      'pinned',
      'nauseated',
      'coughing',
      'retching',
      'drowsy',
      'sleeping',
      'tipsy',
      'drunk',
      'euphoria',
      'suffocate',
      'disabled',
    ],
  },
  { label: 'GURPS.effectPicker.senses', ids: ['blind', 'deaf', 'silence'] },
  {
    label: 'GURPS.effectPicker.pain',
    ids: ['mild_pain', 'moderate_pain', 'moderate_pain2', 'severe_pain', 'severe_pain2', 'terrible_pain', 'agony'],
  },
  { label: 'GURPS.effectPicker.status', ids: ['bleed', 'poison', 'burn', 'disarmed'] },
  { label: 'GURPS.effectPicker.utility', ids: ['stealth', 'waiting', 'sprint'] },
  {
    label: 'GURPS.effectPicker.counters',
    ids: ['num1', 'num2', 'num3', 'num4', 'num5', 'num6', 'num7', 'num8', 'num9', 'num10'],
  },
  {
    label: 'GURPS.effectPicker.modifiers',
    ids: ['bad+1', 'bad+2', 'bad+3', 'bad+4', 'bad+5', 'bad-1', 'bad-2', 'bad-3', 'bad-4', 'bad-5'],
  },
]

/* ---------------------------------------- */

namespace EffectPickerV2 {
  export interface Choice {
    id: string
    img: CONFIG.StatusEffect['img']
    localizedName: string
  }

  /* ---------------------------------------- */

  export interface RenderContext extends Application.RenderContext {
    categories: { label: string; effects: Choice[] }[]
  }

  /* ---------------------------------------- */

  export type Configuration = DeepPartial<Application.Configuration> & {
    actor: Actor.Implementation
  }
}

/* ---------------------------------------- */

class EffectPickerV2 extends HandlebarsApplicationMixin(Application)<EffectPickerV2.RenderContext> {
  #actor: Actor.Implementation

  /* ---------------------------------------- */

  constructor(configuration: EffectPickerV2.Configuration) {
    super(configuration)
    this.#actor = configuration.actor
  }

  /* ---------------------------------------- */

  static override DEFAULT_OPTIONS: Application.DefaultOptions = {
    classes: ['gurps', 'gcs-app', 'effect-picker'],
    position: { width: 400, height: 500 },
    window: { resizable: true },
    actions: {
      chooseEffect: EffectPickerV2.#onChooseEffect,
      toggleCategory: EffectPickerV2.#onToggleCategory,
      createCustomEffect: EffectPickerV2.#onCreateCustomEffect,
    },
  }

  /* ---------------------------------------- */

  static override PARTS: Record<string, HandlebarsApplicationMixin.HandlebarsTemplatePart> = {
    picker: { template: systemPath('templates/actor/effect-picker.hbs') },
  }

  /* ---------------------------------------- */

  override get title(): string {
    return getGame().i18n.localize('GURPS.effectPicker.title')
  }

  /* ---------------------------------------- */

  protected override async _prepareContext(options: Application.RenderOptions): Promise<EffectPickerV2.RenderContext> {
    const context = await super._prepareContext(options)
    const { i18n } = getGame()
    const activeStatusIds = new Set<string>()

    for (const effect of this.#actor.effects) {
      if (!effect.disabled) for (const id of effect.statuses) activeStatusIds.add(id)
    }

    const categories: EffectPickerV2.RenderContext['categories'] = []

    for (const { label, ids } of EFFECT_CATEGORIES) {
      const effects: EffectPickerV2.Choice[] = []

      for (const id of ids) {
        if (id === 'dead' || activeStatusIds.has(id)) continue
        const status = CONFIG.statusEffects.find(effect => effect.id === id)

        if (status) effects.push({ id, img: status.img, localizedName: i18n.localize(status.name ?? id) })
      }

      if (effects.length) categories.push({ label: i18n.localize(label), effects })
    }

    return { ...context, categories }
  }

  /* ---------------------------------------- */

  protected override async _onFirstRender(
    context: DeepPartial<EffectPickerV2.RenderContext>,
    options: DeepPartial<Application.RenderOptions>
  ): Promise<void> {
    await super._onFirstRender(context, options)
    this.element.addEventListener('input', ({ target }) => {
      if (target instanceof HTMLInputElement && target.matches('input.effect-picker-search')) {
        this.#filterEffects(target.value)
      }
    })
    this.element.querySelector<HTMLInputElement>('input.effect-picker-search')?.focus()
  }

  /* ---------------------------------------- */

  #filterEffects(query: string): void {
    const search = query.toLowerCase()
    let hasMatches = false

    for (const category of this.element.querySelectorAll<HTMLElement>('.effect-picker-category')) {
      let count = 0

      for (const item of category.querySelectorAll<HTMLButtonElement>('.effect-picker-item')) {
        const name = item.querySelector('.effect-picker-name')!.textContent.toLowerCase()

        item.hidden = !name.includes(search)
        if (!item.hidden) count++
      }

      category.hidden = count === 0
      category.querySelector('.effect-picker-category-count')!.textContent = String(count)
      if (count) hasMatches = true
    }

    this.element.querySelector<HTMLElement>('.effect-picker-empty')!.hidden = hasMatches
  }

  /* ---------------------------------------- */
  /*  Action Bindings                         */
  /* ---------------------------------------- */

  static #onToggleCategory(_event: PointerEvent, target: HTMLElement): void {
    const collapsed = target.closest('.effect-picker-category')!.classList.toggle('collapsed')

    target.setAttribute('aria-expanded', String(!collapsed))
  }

  /* ---------------------------------------- */

  static async #onChooseEffect(this: EffectPickerV2, _event: PointerEvent, target: HTMLElement): Promise<void> {
    const status = CONFIG.statusEffects.find(effect => effect.id === target.dataset.effectId)

    if (!status) return
    const changes = 'changes' in status ? status.changes : undefined

    const [effect] = await this.#actor.createEmbeddedDocuments('ActiveEffect', [
      {
        name: getGame().i18n.localize(status.name ?? status.id),
        img: status.img,
        disabled: false,
        statuses: [status.id],
        ...(changes ? { changes } : {}),
        ...(status.flags && { flags: status.flags }),
        ...(status.duration && { duration: status.duration }),
      },
    ])

    if (effect) await this.close()
  }

  /* ---------------------------------------- */

  static async #onCreateCustomEffect(this: EffectPickerV2): Promise<void> {
    const [effect] = await this.#actor.createEmbeddedDocuments('ActiveEffect', [
      { name: getGame().i18n.localize('GURPS.effectNew'), img: 'icons/svg/aura.svg', disabled: false },
    ])

    if (!effect) return

    const editor = effect.sheet as Application | null

    if (editor) await editor.render({ force: true })
    else ui.notifications?.warn('GURPS.effectPicker.editorUnavailable', { localize: true })
    await this.close()
  }
}

/* ---------------------------------------- */

export { EffectPickerV2 }
