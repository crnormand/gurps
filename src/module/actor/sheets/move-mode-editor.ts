import { Application } from '@gurps-types/foundry/application.js'
import { HandlebarsApplicationMixin } from '@gurps-types/foundry/handlebars.js'
import { getGame } from '@module/util/guards.js'
import { systemPath } from '@module/util/misc.js'
import { sheetActions } from '@module/util/sheet-actions.js'
import { DeepPartial } from 'fvtt-types/utils'

import { moveModeLabelKey, MoveModes, MoveModeV2 } from '../data/move-mode.js'

namespace MoveModeEditorV2 {
  export interface RenderContext extends Application.RenderContext {
    moveModes: {
      move: MoveModeV2
      isCustom: boolean
      selectedMode: string
      modeValue: string
    }[]
    modeChoices: Record<string, string>
  }

  export type Configuration = DeepPartial<Application.Configuration> & {
    actor: Actor.Implementation
  }
}

/* ---------------------------------------- */

class MoveModeEditorV2 extends HandlebarsApplicationMixin(Application)<MoveModeEditorV2.RenderContext> {
  #actor: Actor.Implementation
  #customModes = new Set<string>()

  constructor(public readonly configuration: MoveModeEditorV2.Configuration) {
    super(configuration)

    this.#actor = configuration.actor!
  }

  /* ---------------------------------------- */

  get document(): Actor.Implementation {
    return this.#actor
  }

  /* ---------------------------------------- */

  static override DEFAULT_OPTIONS: Application.DefaultOptions = {
    tag: 'form',
    classes: ['gcs-app'],
    position: {
      width: 600,
      height: 'auto',
    },
    window: {
      resizable: true,
    },
    form: {
      closeOnSubmit: false,
      submitOnChange: true,
      handler: MoveModeEditorV2.#onSubmitForm,
    },
    actions: {
      createEmbedded: sheetActions.createEmbeddedDocument,
      deleteEmbedded: sheetActions.deleteEmbeddedDocument,
    },
  }

  /* ---------------------------------------- */

  static override PARTS: Record<string, HandlebarsApplicationMixin.HandlebarsTemplatePart> = {
    table: {
      template: systemPath('templates/actor/move-mode-editor.hbs'),
    },
  }

  /* ---------------------------------------- */

  override get title() {
    return getGame().i18n.format('GURPS.pseudo.moveMode.editor.title', { name: this.#actor.name })
  }

  /* ---------------------------------------- */

  protected override async _prepareContext(
    options: Application.RenderOptions
  ): Promise<MoveModeEditorV2.RenderContext> {
    const superContext = await super._prepareContext(options)
    const modeChoices = Object.fromEntries(Object.values(MoveModes).map(mode => [mode, moveModeLabelKey(mode)]))
    const { i18n } = getGame()

    return {
      ...superContext,
      modeChoices,
      moveModes: this.#actor.pseudoCollections.MoveMode.contents.map(move => {
        const isCustom = this.#customModes.has(move._id) || !Object.hasOwn(modeChoices, move.name)
        const labelKey = move.modeLabelKey

        return {
          move,
          isCustom,
          selectedMode: isCustom ? '' : move.name,
          modeValue: labelKey === move.name ? move.name : i18n.localize(labelKey),
        }
      }),
    }
  }

  /* ---------------------------------------- */

  override async _onFirstRender(
    context: DeepPartial<Application.RenderContext>,
    options: DeepPartial<Application.RenderOptions>
  ) {
    await super._onFirstRender(context, options)

    /* Automatically re-render the sheet when making changes. */
    this.document.apps[this.id] = this
  }

  /* ---------------------------------------- */

  override _onClose(options: DeepPartial<Application.RenderOptions>): void {
    super._onClose(options)

    delete this.document.apps[this.id]
  }

  /* ---------------------------------------- */

  protected override async _onChangeForm(formConfig: Application.FormConfiguration, event: Event): Promise<void> {
    const target = event.target

    if (target instanceof HTMLSelectElement && target.matches('[data-move-mode]')) {
      const row = target.closest<HTMLElement>('.move-entry')!
      const input = row.querySelector<HTMLInputElement>('[data-move-mode-name]')!
      const id = row.dataset.moveId!

      if (!target.value) {
        this.#customModes.add(id)
        input.hidden = false
        input.focus()
        input.select()

        return
      }

      this.#customModes.delete(id)
      input.value = getGame().i18n.localize(moveModeLabelKey(target.value))
      input.hidden = true
      await this.document.update({ [input.dataset.moveModeName!]: target.value })

      return
    }

    // The custom name is not a named form control: speed changes must not submit its display value.
    if (target instanceof HTMLInputElement && target.dataset.moveModeName) {
      await this.document.update({ [target.dataset.moveModeName]: target.value })

      return
    }

    return super._onChangeForm(formConfig, event)
  }

  /* ---------------------------------------- */

  static async #onSubmitForm(
    this: MoveModeEditorV2,
    _event: Event | SubmitEvent,
    _form: HTMLFormElement,
    formData: FormDataExtended
  ): Promise<void> {
    await this.document.update(formData.object)
  }
}

/* ---------------------------------------- */

export { MoveModeEditorV2 }
