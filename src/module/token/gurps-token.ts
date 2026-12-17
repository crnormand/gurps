import { Document } from '@gurps-types/foundry/index.js'
import { ActorType } from '@module/actor/types.js'

import { Combat } from '../combat/index.js'
import { isCombatActive, isTokenInActiveCombat } from '../game-utils.js'
import { TokenActions } from '../token-actions.js'

class GurpsToken extends foundry.canvas.placeables.Token {
  #maneuverIcons = new WeakSet<PIXI.Sprite>()

  /* ---------------------------------------- */

  protected override async _drawEffect(src: string, tint?: PIXI.ColorSource | null): Promise<PIXI.Sprite | undefined> {
    const icon = await super._drawEffect(src, tint)

    if (
      icon &&
      this.actor?.appliedEffects.some(effect => effect.img === src && Combat.Maneuvers.isActiveEffectManeuver(effect))
    ) {
      this.#maneuverIcons.add(icon)
    }

    return icon
  }

  /* ---------------------------------------- */

  protected override _refreshEffects(): void {
    // Foundry stores its background graphics and centered overlay on the effect container.
    const effects = this.effects as (PIXI.Container & { bg: PIXI.Graphics; overlay: PIXI.Sprite | null }) | undefined
    const maneuver = effects?.children.find(
      (child): child is PIXI.Sprite =>
        child instanceof PIXI.Sprite && child !== effects.overlay && this.#maneuverIcons.has(child)
    )

    if (!effects || !maneuver) return super._refreshEffects()

    // Let Foundry lay out and paint the ordinary icons without reserving a grid slot for the maneuver.
    effects.removeChild(maneuver)

    try {
      super._refreshEffects()
    } finally {
      effects.addChild(maneuver)
    }

    const scale = canvas!.dimensions!.uiScale
    const size = 20 * scale // Match Foundry's status icon dimensions.
    const insetSize = size - 2 * scale

    maneuver.width = maneuver.height = size
    maneuver.position.set(Math.max(0, this.document.getSize().width - size), 0)
    effects.bg.drawRoundedRect(maneuver.x + scale, scale, insetSize, insetSize, 2 * scale)
  }

  /* ---------------------------------------- */

  protected override _onCreate(
    data: foundry.data.fields.SchemaField.CreateData<Token.Schema>,
    options: Document.Database.OnCreateOptionsForName<'Scene'>,
    userId: string
  ): void {
    super._onCreate(data, options, userId)
    const actor = this.actor

    if (actor && actor.isOfType(ActorType.Character)) {
      const maneuverText = actor.system.conditions.maneuver

      actor.replaceManeuver(maneuverText ?? 'Do Nothing')
    }
  }

  /* ---------------------------------------- */

  /**
   * We use this function because maneuvers are special Active Effects: maneuvers don't apply
   * outside of combat, and only one maneuver can be active simultaneously. So we really don't
   * deactivate the old maneuver and then activate the new one -- we simply update the singleton
   * maneuver data to match the new maneuver's data.
   */
  async setManeuver(maneuverId: string): Promise<void> {
    // if not in combat, do nothing
    if (!isCombatActive() || !isTokenInActiveCombat(this)) return

    const maneuver = Combat.Maneuvers.get(maneuverId)

    if (!maneuver) return

    maneuver.name = game.i18n?.localize(maneuver.name ?? maneuver.label) ?? maneuver.name

    const actions = await TokenActions.fromToken(this)

    await actions.selectManeuver(maneuver, game.combat?.round)

    const activeManeuvers = Combat.Maneuvers.getActiveEffectManeuvers(
      Array.from(this.actor?.effects.values() ?? []) as ActiveEffect.Implementation[]
    )

    // if there is a single active effect maneuver, update its data
    if (activeManeuvers.length === 1) {
      if (activeManeuvers[0].getFlag('gurps', 'name') !== maneuverId) {
        await activeManeuvers[0].update(maneuver)
      }
    } else {
      if (activeManeuvers.length > 1) {
        await this.actor?.deleteEmbeddedDocuments(
          'ActiveEffect',
          (activeManeuvers as { id: string }[]).map(activeManeuver => activeManeuver.id!)
        )
      }

      maneuver.statuses = Array.from(new Set([maneuver.id, ...(maneuver.statuses ?? [])]))
      await this.actor?.createEmbeddedDocuments('ActiveEffect', [maneuver])
    }
  }

  /* ---------------------------------------- */

  protected override _onDelete(options: Document.Database.OnDeleteOptionsForName<'Scene'>, userId: string): void {
    this.removeManeuver()
    super._onDelete(options, userId)
  }

  /* ---------------------------------------- */

  /**
   * Assumes that this token is not in combat any more -- if so, updating the manuever will only
   * update the actor's data model, and not add/update the active effect that represents that
   * Maneuver.
   */
  async removeManeuver(): Promise<void> {
    const maneuvers = Combat.Maneuvers.getActiveEffectManeuvers(
      Array.from(this.actor?.effects.values() ?? []) as ActiveEffect.Implementation[]
    )

    this.actor?.deleteEmbeddedDocuments(
      'ActiveEffect',
      maneuvers.map(activeManeuver => activeManeuver.id!)
    )
  }
}

export { GurpsToken }
