// TODO: Convert to ApplicationV2
export default class GurpsActiveEffectListSheet extends Application {
  constructor(actor, options) {
    super(options)

    this.actor = actor
  }

  /* ---------------------------------------- */

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ['sheet'],
      width: 400,
      height: 'auto',
      resizable: false,
    })
  }

  /* ---------------------------------------- */

  get template() {
    return 'systems/gurps/templates/actor/active-effects-list.hbs'
  }

  /* ---------------------------------------- */

  getData() {
    const sheetData = super.getData()

    sheetData.effects = this.actor.getEmbeddedCollection('ActiveEffect').contents.filter(it => !it.isManeuver)

    return sheetData
  }

  /* ---------------------------------------- */

  get title() {
    let name = this.actor?.name || 'UNKNOWN'

    return game.i18n.format('GURPS.effect.listTitle', { name: name })
  }

  /* ---------------------------------------- */

  activateListeners(html) {
    super.activateListeners(html)

    this.actor.apps[this.appId] = this
    html.find('.effect-control').on('click', this._onEffectControl.bind(this))
  }

  /* ---------------------------------------- */

  close(options) {
    delete this.actor.apps[this.appId]

    return super.close(options)
  }

  /* ---------------------------------------- */

  async _onEffectControl(event) {
    event.preventDefault()
    const target = event.currentTarget
    const effect = target.dataset.effectId ? this.actor.effects.get(target.dataset.effectId) : null

    switch (target.dataset.action) {
      case 'create':
        await this.actor.createEmbeddedDocuments('ActiveEffect', [
          {
            name: game.i18n.localize('GURPS.effectNew'),
            label: game.i18n.localize('GURPS.effectNew'),
            icon: 'icons/svg/aura.svg',
            disabled: true,
          },
        ])

        return
      case 'delete':
        return effect.delete()
      case 'edit':
        return effect?.sheet?.render({ force: true })
      case 'disable':
        return effect.update({ disabled: !target.checked })
    }
  }
}
