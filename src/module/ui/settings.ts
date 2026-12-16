export const SHOW_EFFECT_MODIFIERS = 'ui.showEffectModifiers'

/* ---------------------------------------- */

export function registerSettings(): void {
  const settings = game.settings

  if (!settings) throw new Error('GURPS | UI module requires game.settings to be available!')

  settings.register(GURPS.SYSTEM_NAME, SHOW_EFFECT_MODIFIERS, {
    name: 'GURPS.effectModifiers.setting',
    hint: 'GURPS.effectModifiers.settingHint',
    scope: 'client',
    config: true,
    type: Boolean,
    default: true,
    onChange: () => {
      GURPS.EffectModifierControl.updateVisibility()
      ui.controls?.render({ reset: true })
    },
  })

  // Move the serialized client value before the scene controls read the setting.
  const storage = settings.storage.get('client')
  const legacyKey = `${GURPS.SYSTEM_NAME}.tokentools-show-effectmods`
  const newKey = `${GURPS.SYSTEM_NAME}.${SHOW_EFFECT_MODIFIERS}`
  const legacyValue = storage?.getItem(legacyKey)

  if (storage && 'setItem' in storage && (legacyValue === 'true' || legacyValue === 'false')) {
    if (storage.getItem(newKey) === null) storage.setItem(newKey, legacyValue)
    storage.removeItem(legacyKey)
  }
}
