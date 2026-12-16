import { Application, HandlebarsApplicationMixin } from '@gurps-types/foundry/index.js'
import { Combat } from '@module/combat/index.js'
import GurpsWiring from '@module/gurps-wiring.js'
import { ItemType } from '@module/item/types.js'
import { parselink } from '@module/otf/parselink.js'
import { OtfActionType } from '@module/otf/types.js'
import { getGame, isObject } from '@module/util/guards.js'
import { systemPath } from '@module/util/misc.js'
import { SYSTEM_NAME } from '@module/util/miscellaneous-settings.js'
import { gurpslink } from '@util/gurpslink.js'

import { getRangedModifier, getSizeModifier } from './effect-modifier-popout.js'
import { ActorType } from './types.js'

/* ---------------------------------------- */

interface ModifierRow {
  link: string
  desc: string
  itemId: string
  itemName: string
  itemType: string
  tags: string[]
  customModifier?: string
}

/* ---------------------------------------- */

interface ModifierContext extends Application.RenderContext {
  selected: string
  canEdit?: boolean
  selfmodifiers?: ModifierRow[]
  targetmodifiers?: ModifierRow[]
  targets?: { name: string; targetmodifiers: ModifierRow[] }[]
}

/* ---------------------------------------- */

const SOURCE_SUFFIX = ' @custom'
const MODIFIER_LINK = '.gurpslink, .gmod, .glinkmod, .glinkmodplus, .glinkmodminus'

/* ---------------------------------------- */

class EffectModifierPanel extends HandlebarsApplicationMixin(Application)<ModifierContext> {
  token?: Token.Implementation

  /* ---------------------------------------- */

  static override DEFAULT_OPTIONS: Application.DefaultOptions = {
    id: 'gurps-effect-modifiers',
    tag: 'section',
    classes: ['effect-modifiers-app'],
    window: { frame: false, positioned: false },
    actions: {
      refresh: EffectModifierPanel.#onRefresh,
      add: EffectModifierPanel.#onAdd,
      clear: EffectModifierPanel.#onClear,
    },
  }

  /* ---------------------------------------- */

  static override PARTS: Record<string, HandlebarsApplicationMixin.HandlebarsTemplatePart> = {
    main: {
      template: systemPath('templates/actor/effect-modifier-panel.hbs'),
      scrollable: ['.effect-modifier-content'],
    },
  }

  /* ---------------------------------------- */

  protected override _insertElement(element: HTMLElement): void {
    ui.players?.element?.prepend(element)
  }

  /* ---------------------------------------- */

  protected override async _prepareContext(): Promise<ModifierContext> {
    const { i18n } = getGame()
    const token = this.token
    const selected = token?.name ?? i18n.localize('GURPS.effectModifiers.noToken')
    const actor = token?.actor

    if (!token || !actor?.isOfType(ActorType.Character)) return { selected }

    const { self, usermods, target } = actor.system.conditions
    const selfmodifiers = self.modifiers.map(modifier => this.#toRow(modifier, actor))

    for (const modifier of usermods) selfmodifiers.push(this.#toRow(modifier, actor))
    selfmodifiers.sort(
      (left, right) => left.itemName.localeCompare(right.itemName) || left.desc.localeCompare(right.desc)
    )

    return {
      selected,
      canEdit: !!this.#holderItem,
      selfmodifiers,
      targetmodifiers: target.modifiers.map(modifier => this.#toRow(modifier, actor)),
      targets: this.#targetRows(token),
    }
  }

  /* ---------------------------------------- */

  #targetRows(source: Token.Implementation): NonNullable<ModifierContext['targets']> {
    const targets: NonNullable<ModifierContext['targets']> = []

    for (const target of getGame().user.targets) {
      const actor = target.actor
      const targetmodifiers = actor?.isOfType(ActorType.Character)
        ? actor.system.conditions.target.modifiers.map(modifier => this.#toRow(modifier, actor))
        : []
      const size = getSizeModifier(source, target)
      const range = getRangedModifier(source, target)

      if (size) targetmodifiers.push(this.#toRow(size, actor))
      if (range) targetmodifiers.push(this.#toRow(range, actor))
      targetmodifiers.sort((left, right) => left.itemId.localeCompare(right.itemId))
      targets.push({ name: target.name, targetmodifiers })
    }

    return targets
  }

  /* ---------------------------------------- */

  #toRow(modifier: string, actor: Actor.Implementation | null): ModifierRow {
    const { i18n } = getGame()
    const itemId = modifier.match(/@(\S+)/)?.[1] ?? 'custom'
    const tags = Array.from(modifier.matchAll(/#(\S+)/g), match => match[1])
    const desc = i18n.localize(modifier.match(/^(.*?)(?=[#@])/)?.[1].trim() || modifier)
    const source = this.#modifierSource(itemId, actor)

    return {
      link: gurpslink(`[${desc}]`),
      desc,
      itemId,
      itemName: source?.name ?? itemId,
      itemType: source?.type ?? (tags.includes('maneuver') ? 'maneuver' : 'notfound'),
      tags,
      customModifier: modifier.endsWith(SOURCE_SUFFIX) ? modifier.slice(0, -SOURCE_SUFFIX.length) : undefined,
    }
  }

  /* ---------------------------------------- */

  #modifierSource(
    itemId: string,
    actor: Actor.Implementation | null
  ): { name?: string | null; type: string } | undefined {
    const { i18n } = getGame()

    if (itemId.startsWith('system.')) {
      const type = itemId.split('.')[1]

      if (type === 'conditionalmods') return { name: i18n.localize('GURPS.conditionalMods'), type }
      if (type === 'reactions') return { name: i18n.localize('GURPS.reactionMods'), type }

      const source: unknown = actor && foundry.utils.getProperty(actor, itemId)

      return { name: isObject(source) && typeof source.name === 'string' ? source.name : undefined, type }
    }

    if (itemId.startsWith('man:')) {
      const maneuver = Combat.Maneuvers.getManeuver(itemId.slice(4))

      return { name: i18n.localize(maneuver.label), type: 'maneuver' }
    }

    if (itemId.startsWith('eft:')) {
      const effect = actor?.effects.get(itemId.slice(4))

      return { name: effect?.name || i18n.localize('GURPS.activeEffect'), type: 'active-effect' }
    }

    const item = actor?.items.get(itemId)

    if (item) return { name: item.name, type: item.type }

    const attack = actor?.getItemAttacks().find(attack => attack.uuid === itemId)

    if (attack) return { name: `${attack.item.name} (${attack.mode})`, type: attack.type }

    return undefined
  }

  /* ---------------------------------------- */

  protected override async _onFirstRender(): Promise<void> {
    this.element.addEventListener('contextmenu', event => this.#onContextMenu(event))
    this.element.addEventListener('dragover', event => {
      if (this.#holderItem && event.dataTransfer?.types.includes('text/plain')) event.preventDefault()
    })
    this.element.addEventListener('drop', event => void this.#onDrop(event))
  }

  /* ---------------------------------------- */

  protected override async _onRender(): Promise<void> {
    GurpsWiring.hookupClickEvents(this.element)
  }

  /* ---------------------------------------- */

  get #holderItem(): Item.OfType<ItemType.Trait> | undefined {
    const actor = this.token?.actor

    return actor?.isOfType(ActorType.Character) ? actor.system.holderItem : undefined
  }

  /* ---------------------------------------- */

  static async #onRefresh(this: EffectModifierPanel): Promise<void> {
    await this.render()
  }

  /* ---------------------------------------- */

  static async #onAdd(this: EffectModifierPanel): Promise<void> {
    const item = this.#holderItem

    if (!item) return

    const { i18n } = getGame()
    const input = await foundry.applications.api.DialogV2.prompt({
      window: { title: i18n.localize('GURPS.effectModifiers.add') },
      content: `<input type="text" name="input" autofocus placeholder="${i18n.localize('GURPS.effectModifiers.inputPlaceholder')}">`,
      rejectClose: false,
      ok: {
        label: i18n.localize('GURPS.effectModifiers.add'),
        callback: (_event: Event, button: HTMLButtonElement) =>
          button.form?.querySelector<HTMLInputElement>('[name="input"]')?.value ?? '',
      },
    })
    const modifier = input?.replace('@', ' ')

    if (!modifier) return
    if (parselink(modifier).action?.type === OtfActionType.modifier) await this.#addModifier(item, modifier)
    else ui.notifications?.warn(i18n.localize('GURPS.chatUnrecognizedFormat'))
  }

  /* ---------------------------------------- */

  static async #onClear(this: EffectModifierPanel): Promise<void> {
    const item = this.#holderItem

    if (!item) return

    const { i18n } = getGame()
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: i18n.localize('GURPS.effectModifiers.clear') },
      content: i18n.localize('GURPS.effectModifiers.clearHint'),
      rejectClose: false,
    })

    if (confirmed) await this.#saveModifiers(item, '')
  }

  /* ---------------------------------------- */

  #onContextMenu(event: MouseEvent): void {
    if (!(event.target instanceof Element)) return
    const row = event.target.closest(MODIFIER_LINK)?.closest<HTMLElement>('.me-link')

    if (!row) return

    event.preventDefault()
    event.stopPropagation()
    const { itemId, type, customModifier } = row.dataset
    const actor = this.token?.actor

    if (!actor || !itemId || type === 'maneuver') return

    if (customModifier !== undefined) {
      const item = this.#holderItem

      if (item) {
        const mods = item.system.itemModifiers.split('\n').filter(modifier => modifier.trim() !== customModifier)

        void this.#saveModifiers(item, mods.join('\n'))
      }
    } else if (itemId.startsWith('system.')) {
      void actor.sheet?.render(true)
    } else if (type === 'active-effect') {
      void actor.effects.get(itemId.slice(4))?.sheet?.render(true)
    } else {
      void actor.items.get(itemId)?.sheet?.render(true)
    }
  }

  /* ---------------------------------------- */

  async #onDrop(event: DragEvent): Promise<void> {
    const item = this.#holderItem
    const text = event.dataTransfer?.getData('text/plain')

    if (!item || !text) return

    let data: unknown

    try {
      data = JSON.parse(text)
    } catch {
      return // Text dragged from outside GURPS is not modifier data.
    }

    if (!isObject(data)) return

    let modifier: string | undefined

    if (Array.isArray(data.bucket) && data.bucket.every(entry => typeof entry === 'string')) {
      modifier = data.bucket.map(entry => entry.trim()).join(' & ')
    } else if (typeof data.otf === 'string') {
      const type = parselink(data.otf).action?.type

      if (type === OtfActionType.modifier || type === OtfActionType.damage) modifier = data.otf
    }

    if (!modifier) return

    event.preventDefault()
    event.stopPropagation()
    await this.#addModifier(item, modifier)
  }

  /* ---------------------------------------- */

  async #addModifier(item: Item.OfType<ItemType.Trait>, modifier: string): Promise<void> {
    const entry = `${modifier} (${getGame().i18n.localize('GURPS.equipmentUserCreated')})`
    const text = item.system.itemModifiers

    if (text.split('\n').some(modifier => modifier.trim() === entry)) return
    await this.#saveModifiers(item, text ? `${text.trimEnd()}\n${entry}` : entry)
  }

  /* ---------------------------------------- */

  async #saveModifiers(item: Item.OfType<ItemType.Trait>, modifiers: string): Promise<void> {
    await item.update({ system: { itemModifiers: modifiers } })
    await this.render()
  }
}

/* ---------------------------------------- */

export class EffectModifierControl {
  static readonly SETTING_SHOW_EFFECTMODIFIERS = 'tokentools-show-effectmods'
  static readonly EffectModName = 'GURPSEffectsMod'

  #panel?: EffectModifierPanel
  #visible = true

  /* ---------------------------------------- */

  constructor() {
    Hooks.once('init', () => this.#registerSetting())
    Hooks.on('getSceneControlButtons', controls => this.#createTool(controls))
    Hooks.once('ready', () => {
      this.#panel = new EffectModifierPanel()
      this.#panel.token = canvas?.tokens?.controlled.at(-1)
      this.updateVisibility()
    })
    Hooks.on('renderPlayers', (_app, html) => {
      if (!this.#panel || !this.#isVisible()) return

      // The Players root template replaces all of its children on render.
      if (this.#panel.element) html.prepend(this.#panel.element)
      else this.#panel.render({ force: true })
    })
    Hooks.on('controlToken', (token, controlled) => {
      if (!this.#panel) return
      if (controlled) this.#panel.token = token
      else if (this.#panel.token === token) this.#panel.token = canvas?.tokens?.controlled.at(-1)
      this.refresh()
    })
    Hooks.on('updateToken', ({ object: token }) => {
      if (token && (token === this.#panel?.token || game.user?.targets.has(token))) this.refresh()
    })

    const onEffectChange = (effect: ActiveEffect.Implementation) => {
      if (!this.#panel || !effect.parent) return

      if (effect.parent === this.#panel.token?.actor) {
        this.refresh()

        return
      }

      for (const target of game.user?.targets ?? []) {
        if (target.actor === effect.parent) {
          this.refresh()

          return
        }
      }
    }

    for (const hook of ['createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect'] as const) {
      Hooks.on(hook, onEffectChange)
    }

    Hooks.on('targetToken', user => {
      if (user === game.user) this.refresh()
    })
  }

  /* ---------------------------------------- */

  #isEnabled(): boolean {
    return game.settings?.get(SYSTEM_NAME, EffectModifierControl.SETTING_SHOW_EFFECTMODIFIERS) === true
  }

  /* ---------------------------------------- */

  #isVisible(): boolean {
    return this.#visible && this.#isEnabled()
  }

  /* ---------------------------------------- */

  #registerSetting(): void {
    game.settings?.register(SYSTEM_NAME, EffectModifierControl.SETTING_SHOW_EFFECTMODIFIERS, {
      name: 'GURPS.effectModifiers.setting',
      hint: 'GURPS.effectModifiers.settingHint',
      scope: 'client',
      config: true,
      type: Boolean,
      default: true,
      onChange: () => {
        this.updateVisibility()
        ui.controls?.render({ reset: true })
      },
    })
  }

  /* ---------------------------------------- */

  #createTool({ tokens }: Record<string, foundry.applications.ui.SceneControls.Control>): void {
    if (!tokens || !this.#isEnabled()) return
    const name = EffectModifierControl.EffectModName

    const tools = (tokens.tools ??= {})

    tools[name] = {
      name,
      order: 99,
      title: 'GURPS.effectModifiers.toggle',
      icon: 'fa-solid fa-rectangle-list',
      toggle: true,
      active: this.#visible,
      onChange: (_event, active) => {
        this.#visible = active
        this.updateVisibility()
      },
    }
  }

  /* ---------------------------------------- */

  updateVisibility(): void {
    if (!this.#panel) return
    if (!this.#isVisible()) this.#panel.close({ animate: false })
    else if (ui.players?.element?.isConnected) this.#panel.render({ force: true })
  }

  /* ---------------------------------------- */

  refresh(): void {
    if (this.#panel && this.#isVisible()) void this.#panel.render()
  }
}
