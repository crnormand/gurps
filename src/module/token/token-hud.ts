import { ActorType } from '@module/actor/types.js'
import { Combat } from '@module/combat/index.js'
import { isTokenInActiveCombat } from '@module/game-utils.js'
import { getGame } from '@module/util/guards.js'
import { systemPath } from '@module/util/misc.js'
import { DeepPartial } from 'fvtt-types/utils'

const DEFAULT_MANEUVER = 'do_nothing'
const DEFAULT_MANEUVER_ICON = systemPath('icons/maneuvers/man-nothing.png')

/* ---------------------------------------- */

class GurpsTokenHUDV2<
  RenderContext extends
    foundry.applications.hud.TokenHUD.RenderContext = foundry.applications.hud.TokenHUD.RenderContext,
  Configuration extends
    foundry.applications.hud.TokenHUD.Configuration = foundry.applications.hud.TokenHUD.Configuration,
  RenderOptions extends
    foundry.applications.hud.TokenHUD.RenderOptions = foundry.applications.hud.TokenHUD.RenderOptions,
> extends foundry.applications.hud.TokenHUD<RenderContext, Configuration, RenderOptions> {
  static override DEFAULT_OPTIONS: DeepPartial<foundry.applications.hud.TokenHUD.Configuration> = {
    actions: {
      maneuver: GurpsTokenHUDV2.#onSetManeuver,
    },
  }

  /* ---------------------------------------- */

  protected override async _renderHTML(
    context: foundry.applications.api.ApplicationV2.RenderContextOf<this>,
    options: DeepPartial<foundry.applications.api.ApplicationV2.RenderOptionsOf<this>>
  ): Promise<Record<string, HTMLElement>> {
    // Core's Handlebars renderer returns an element per part; extend the HUD before its palette state is restored.
    const parts = await super._renderHTML(context, options)
    const controls = parts.hud?.querySelector('.col.right')

    if (!controls) return parts

    const token = this.object
    const actor = token?.actor

    if (!token || !actor?.isOfType(ActorType.Character) || !isTokenInActiveCombat(token)) {
      // Core expects an open palette to still have a control in the next render.
      if (this.activePalette === 'maneuvers') this.togglePalette(null)

      return parts
    }

    const current = actor.system.conditions.maneuver ?? DEFAULT_MANEUVER
    const { i18n } = getGame()
    const maneuvers = Object.entries(Combat.Maneuvers.getAllInPlay()).map(([id, maneuver]) => ({
      id,
      active: current === id,
      src: maneuver.img,
      title: i18n.localize(maneuver.label),
    }))
    const palette = await foundry.applications.handlebars.renderTemplate(systemPath('templates/hud/maneuvers.hbs'), {
      // An applied maneuver retains its icon even after the GM disables that maneuver or source.
      icon: Combat.Maneuvers.getManeuver(current)?.img ?? DEFAULT_MANEUVER_ICON,
      maneuvers,
    })

    controls.insertAdjacentHTML('beforeend', palette)

    return parts
  }

  /* ---------------------------------------- */

  static async #onSetManeuver(this: GurpsTokenHUDV2, _event: PointerEvent, target: HTMLElement): Promise<void> {
    const maneuverId = target.dataset.maneuverId

    if (maneuverId && this.actor?.isOfType(ActorType.Character)) await this.object?.setManeuver(maneuverId)
  }
}

/* ---------------------------------------- */

export { GurpsTokenHUDV2 }
