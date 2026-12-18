import {
  ActorSheet,
  Application,
  DocumentSheet,
  DragDrop,
  HandlebarsApplicationMixin,
} from '@gurps-types/foundry/index.js'
import { isPostureOrManeuver } from '@module/effects/active-effect.js'
import { ImportSettings } from '@module/importer/index.js'
import { OtfActionType } from '@module/otf/types.js'
import { constructHTMLButton } from '@module/util/dom.js'
import { getUser } from '@module/util/guards.js'
import { sheetActions } from '@module/util/sheet-actions.js'
import { DeepPartial } from 'fvtt-types/utils'

import { ActorType } from '../types.js'

import { EffectPickerV2 } from './effect-picker.js'
import { MoveModeEditorV2 } from './move-mode-editor.js'

const EDITABLE_EFFECT_CHIP = '.gurps-effect-chip[data-effect-editable]'

/* ---------------------------------------- */

namespace GurpsBaseActorSheet {
  export interface Configuration extends ActorSheet.Configuration {
    dragDrop?: DragDrop.Configuration[]
  }

  /* ---------------------------------------- */

  export interface DefaultOptions extends ActorSheet.DefaultOptions {
    dragDrop?: DragDrop.Configuration[]
  }

  /* ---------------------------------------- */

  export interface RenderOptions extends ActorSheet.RenderOptions {
    mode?: 1 | 2
  }

  /* ---------------------------------------- */

  export interface RenderContext extends ActorSheet.RenderContext {
    actor: Actor.Implementation
    effects: ActiveEffect[]
  }
}

/* ---------------------------------------- */

class GurpsBaseActorSheet<
  Type extends Actor.SubType = Actor.SubType,
  Configuration extends GurpsBaseActorSheet.Configuration = GurpsBaseActorSheet.Configuration,
  RenderOptions extends GurpsBaseActorSheet.RenderOptions = GurpsBaseActorSheet.RenderOptions,
  RenderContext extends GurpsBaseActorSheet.RenderContext = GurpsBaseActorSheet.RenderContext,
> extends HandlebarsApplicationMixin(ActorSheet)<RenderContext, Configuration, RenderOptions> {
  override get document(): Actor.OfType<Type> {
    return super.document as Actor.OfType<Type>
  }

  /* ---------------------------------------- */

  constructor(options: DocumentSheet.InputOptions<Configuration>) {
    super(options)
    this.#dragDrop = this.#createDragDropHandlers()
  }

  /* ---------------------------------------- */

  /** Available sheet modes */
  static MODES = Object.freeze({
    PLAY: 1,
    EDIT: 2,
  })

  /**
   * The mode the sheet is currently in.
   */
  protected _mode: (typeof GurpsBaseActorSheet.MODES)[keyof typeof GurpsBaseActorSheet.MODES] =
    GurpsBaseActorSheet.MODES.PLAY

  /* ---------------------------------------- */

  /** Is this sheet in Play Mode? */
  get isPlayMode(): boolean {
    return this._mode === GurpsBaseActorSheet.MODES.PLAY
  }

  /* ---------------------------------------- */

  /** Is this sheet in Edit Mode? */
  get isEditMode(): boolean {
    return this._mode === GurpsBaseActorSheet.MODES.EDIT
  }

  /* ---------------------------------------- */
  /*  Drag & Drop Handling                    */
  /* ---------------------------------------- */

  #dragDrop: DragDrop[]

  /* ---------------------------------------- */

  /**
   * Create drag-and-drop workflow handlers for this Application
   * @returns An array of DragDrop handlers
   */
  #createDragDropHandlers(): DragDrop[] {
    return (
      this.options.dragDrop?.map(dragDrop => {
        dragDrop.permissions = {
          dragstart: this._canDragStart.bind(this),
          drop: this._canDragDrop.bind(this),
        }
        dragDrop.callbacks = {
          dragstart: this._onDragStart.bind(this),
          dragover: this._onDragOver.bind(this),
          drop: this._onDrop.bind(this),
        }

        return new foundry.applications.ux.DragDrop(dragDrop)
      }) ?? []
    )
  }

  /* ---------------------------------------- */

  get dragDrop(): DragDrop[] {
    return this.#dragDrop
  }

  /**
   * Define whether a user is able to begin a dragstart workflow for a given drag selector.
   * @param selector - The candidate HTML selector for dragging
   * @returns Can the current user drag this selector?
   */
  protected override _canDragStart(selector: DragDrop.DragSelector): boolean {
    return super._canDragStart(selector ?? '')
  }

  /**
   * Define whether a user is able to conclude a drag-and-drop workflow for a given drop selector.
   * @param selector - The candidate HTML selector for the drop target
   * @returns Can the current user drop on this selector?
   */
  protected override _canDragDrop(selector: DragDrop.DragSelector): boolean {
    return super._canDragDrop(selector ?? '')
  }

  /* ---------------------------------------- */

  static override DEFAULT_OPTIONS: GurpsBaseActorSheet.DefaultOptions = {
    classes: ['gurps', 'sheet', 'actor'],
    tag: 'form',
    window: {
      resizable: true,
    },
    form: {
      submitOnChange: true,
    },
    actions: {
      importActor: GurpsBaseActorSheet.#onImportActor,
      toggleMode: GurpsBaseActorSheet.#onToggleMode,
      createEmbedded: sheetActions.createEmbeddedDocument,
      editEmbedded: sheetActions.editEmbeddedDocument,
      deleteEmbedded: sheetActions.deleteEmbeddedDocument,
      toggleContainer: sheetActions.toggleContainerExpanded,
      addModifier: { handler: GurpsBaseActorSheet.#onAddModifier, buttons: [0, 2] },
      rollOtf: { handler: GurpsBaseActorSheet.#onRollOtf, buttons: [0, 2] },
      editMoveModes: GurpsBaseActorSheet.#onEditMoveModes,
      addEffect: GurpsBaseActorSheet.#onAddEffect,
    },
    dragDrop: [{ dragSelector: '[draggable]', dropSelector: null }],
  }

  /* ---------------------------------------- */

  protected override _getHeaderControls(): Application.HeaderControlsEntry[] {
    const controls = super._getHeaderControls()

    const blockImport = ImportSettings.onlyTrustedUsersCanImport

    if (!blockImport || getUser().isTrusted) {
      controls.unshift({
        icon: 'fa-solid fa-file-import',
        label: 'Import',
        action: 'importActor',
      })
    }

    return controls
  }

  /* ---------------------------------------- */
  /*   Event handlers                         */
  /* ---------------------------------------- */

  static async #onImportActor(this: GurpsBaseActorSheet, event: PointerEvent): Promise<void> {
    event.preventDefault()

    if (this.actor.isOfType(ActorType.Character)) {
      await GURPS.modules.Importer.actorImporterPrompt(this.actor)
    }
  }

  /* ---------------------------------------- */

  static async #onToggleMode(this: GurpsBaseActorSheet): Promise<void> {
    if (!this.isEditable) {
      console.error("You can't switch to Edit mode if the sheet is uneditable.")

      return
    }

    await this.render({
      mode: this.isPlayMode ? GurpsBaseActorSheet.MODES.EDIT : GurpsBaseActorSheet.MODES.PLAY,
    } as GurpsBaseActorSheet.RenderOptions)
  }

  /* ---------------------------------------- */

  static async #onAddModifier(this: GurpsBaseActorSheet, event: PointerEvent, target: HTMLElement): Promise<void> {
    event.preventDefault()
    event.stopPropagation()

    let numValue = parseInt(target.dataset.value || '0')

    if (isNaN(numValue)) numValue = 0
    const value = numValue.signedString()

    const comment = target.dataset.comment ?? ''

    switch (event.button) {
      case 0:
        return GURPS.ModifierBucket.addModifier(value, comment)
      case 2: {
        return GURPS.whisperOtfToOwner(value + ' ' + comment, null, event, false, this.actor)
      }
    }
  }

  /* ---------------------------------------- */

  static async #onRollOtf(this: GurpsBaseActorSheet, event: PointerEvent, target: HTMLElement): Promise<any> {
    event.preventDefault()
    event.stopPropagation()

    const value = target.dataset.value ?? ''

    const parsed = GURPS.modules.Otf.parselink(value)

    if (!parsed.action) return

    switch (event.button) {
      case 0:
        return GURPS.modules.Otf.performAction(parsed.action, this.actor, event)
      case 2: {
        const isDamageRoll =
          parsed.action.type === OtfActionType.damage ||
          parsed.action.type === OtfActionType.derivedDamage ||
          parsed.action.type === OtfActionType.attackDamage

        if (!isDamageRoll) {
          return GURPS.whisperOtfToOwner(
            parsed.action.orig || '',
            parsed.action.overridetxt || null,
            event,
            false,
            this.actor
          )
        }

        return GURPS.resolveDamageRoll(
          event,
          this.actor,
          parsed.action.orig || '',
          parsed.action.overridetxt || null,
          game.user?.isGM ?? false,
          isDamageRoll
        )
      }
    }
  }

  /* ---------------------------------------- */

  static async #onAddEffect(this: GurpsBaseActorSheet, event: PointerEvent): Promise<void> {
    event.preventDefault()
    if (!this.isEditable) return

    const themeClasses = ['theme-light', 'theme-dark'].filter(theme => this.element.classList.contains(theme))

    await new EffectPickerV2({ actor: this.actor, classes: themeClasses }).render({ force: true })
  }

  /* ---------------------------------------- */

  static async #onEditMoveModes(this: GurpsBaseActorSheet, event: PointerEvent): Promise<void> {
    event.preventDefault()

    const themeClasses = ['theme-light', 'theme-dark'].filter(theme => this.element.classList.contains(theme))

    await new MoveModeEditorV2({
      actor: this.actor,
      classes: themeClasses,
    }).render({ force: true })
  }

  /* ---------------------------------------- */
  /*  Render Handling                         */
  /* ---------------------------------------- */

  protected override _configureRenderOptions(options: DeepPartial<RenderOptions>): void {
    super._configureRenderOptions(options)

    if (options.mode && this.isEditable) this._mode = options.mode
  }

  /* ---------------------------------------- */

  protected override async _renderFrame(options: DeepPartial<RenderOptions>): Promise<HTMLElement> {
    const frame = await super._renderFrame(options)

    const buttons = [
      constructHTMLButton({
        label: '',
        classes: ['header-control', 'sheet-mode-toggle', 'icon', 'fa-solid', 'fa-user-lock'],
        dataset: { action: 'toggleMode', tooltip: 'GURPS.sheet.toggleMode' },
      }),
    ]

    this.window.controls?.after(...buttons)

    return frame
  }

  /* ---------------------------------------- */

  protected override async _prepareContext(
    options: DeepPartial<RenderOptions> & { isFirstRender: boolean }
  ): Promise<RenderContext> {
    const effects = this.actor.effects.contents.filter(effect => !isPostureOrManeuver(effect))

    return { ...(await super._prepareContext(options)), actor: this.actor, effects } as RenderContext
  }

  /* ---------------------------------------- */

  protected override async _onRender(
    context: DeepPartial<RenderContext>,
    options: DeepPartial<RenderOptions>
  ): Promise<void> {
    super._onRender(context, options)
    this.#dragDrop.forEach(dragDrop => dragDrop.bind(this.element))

    if (options.isFirstRender) {
      GURPS.SetLastActor(this.actor)
      this.element.addEventListener('click', () => GURPS.SetLastActor(this.actor))
    }
  }

  /* ---------------------------------------- */

  protected override async _onFirstRender(
    context: DeepPartial<RenderContext>,
    options: DeepPartial<RenderOptions>
  ): Promise<void> {
    super._onFirstRender(context, options)

    // Registered before _createContextMenu so this listener fires first and blocks
    // the context menu via stopImmediatePropagation when the target is an action element.
    this.element.addEventListener('contextmenu', event => {
      const target = event.target as HTMLElement

      if (target.closest('[data-action="rollOtf"], [data-action="addModifier"]')) {
        event.stopImmediatePropagation()
        event.preventDefault()
      }
    })

    const optionsForEffects = {
      jQuery: false,
      fixed: true,
      hookName: 'createActiveEffectContextOptions',
      parentClassHooks: false,
    } as const

    this._createContextMenu(this.#createActiveEffectContextOptions, EDITABLE_EFFECT_CHIP, {
      ...optionsForEffects,
      eventName: 'contextmenu',
    })
    this._createContextMenu(this.#createActiveEffectContextOptions, '.gurps-effect-chip-menu', {
      ...optionsForEffects,
      eventName: 'click',
      relative: 'target',
    })
  }

  /* ---------------------------------------- */

  #createActiveEffectContextOptions(): foundry.applications.ux.ContextMenu.Entry<HTMLElement>[] {
    const chip = (target: HTMLElement) => target.closest<HTMLElement>(EDITABLE_EFFECT_CHIP)

    return [
      {
        label: 'GURPS.edit',
        icon: 'fa-solid fa-pen-to-square',
        visible: target => !!chip(target),
        onClick: async (event, target) => {
          if (this.isEditable) await sheetActions.editEmbeddedDocument.call(this, event, target)
        },
      },
      {
        label: 'GURPS.effect.enable',
        icon: 'fa-solid fa-square-check',
        visible: target => chip(target)?.dataset.effectDisabled === 'true',
        onClick: (_event, target) => this.#setEffectDisabled(target, false),
      },
      {
        label: 'GURPS.disable',
        icon: 'fa-solid fa-square-minus',
        visible: target => chip(target)?.dataset.effectDisabled === 'false',
        onClick: (_event, target) => this.#setEffectDisabled(target, true),
      },
      {
        label: 'GURPS.delete',
        icon: 'fa-solid fa-trash',
        visible: target => !!chip(target),
        onClick: async (event, target) => {
          if (this.isEditable) await sheetActions.deleteEmbeddedDocument.call(this, event, target)
        },
      },
    ]
  }

  /* ---------------------------------------- */

  async #setEffectDisabled(target: HTMLElement, disabled: boolean): Promise<void> {
    if (!this.isEditable) return
    const chip = target.closest<HTMLElement>(EDITABLE_EFFECT_CHIP)

    if (!chip) return

    const effect = await sheetActions.getEmbeddedDocument(this.document, chip)

    if (!(effect instanceof ActiveEffect) || effect.parent !== this.document || effect.disabled === disabled) return

    await effect.update({ disabled })
  }

  /* ---------------------------------------- */

  override get title(): string {
    return this.actor.name
  }
}

export { GurpsBaseActorSheet }
