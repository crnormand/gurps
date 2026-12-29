import { Combat } from '@module/combat/index.js'
import * as Settings from '@module/util/miscellaneous-settings.js'

import { Length } from '../data/common/length.js'

export const calculateRange = (token1, token2) => {
  if (!token1 || !token2) return undefined
  if (token1 === token2) return undefined

  // TODO: Ruler shouldn't be needed here, we should be able to get the
  // SSRT value without invoking it.
  const ruler = new CONFIG.Canvas.rulerClass(game.user)

  const path = canvas.grid.measurePath([token1.document, token2.document])
  let dist = canvas.grid.isGridless ? path.distance : path.spaces

  const yards = Length.from(dist, canvas.scene.grid.units).to(Length.Unit.Yard).value

  return {
    yards: Math.ceil(dist),
    modifier: ruler.yardsToRangePenalty(yards),
  }
}

export const getRangedModifier = (source, target) => {
  const taggedModifiersSetting = game.settings.get(GURPS.SYSTEM_NAME, Settings.SETTING_USE_TAGGED_MODIFIERS)
  const rangedTag = taggedModifiersSetting.allRangedRolls.split(',')[0]
  const baseTags = `#${rangedTag}`
  let rangeModifier
  let mod = calculateRange(source, target)

  if (mod && mod.modifier !== 0) {
    rangeModifier = game.i18n.format('GURPS.rangeToTarget', {
      modifier: mod.modifier,
      name: target.actor?.name,
      distance: mod.yards,
      unit: canvas.scene.grid.units,
    })
    rangeModifier += ` ${baseTags} @combatmod`
  }

  return rangeModifier
}

/**
 * Get the relative Size Modifier between source and target for melee attacks.
 * @param {GurpsToken} source
 * @param {GurpsToken} target
 * @returns {string|undefined} a string representing the size modifier, or undefined if no modifier applies or the setting is disabled.
 */
export const getSizeModifier = (source, target) => {
  if (!source || !target) return undefined
  const taggedModifiersSetting = game.settings.get(GURPS.SYSTEM_NAME, Settings.SETTING_USE_TAGGED_MODIFIERS)
  const meleeTag = taggedModifiersSetting.allMeleeRolls.split(',')[0]
  const baseTags = `#${meleeTag}`
  let sizeModifier

  if (Combat.useSizeModifierDifferenceInMelee()) {
    const attackerSM = foundry.utils.getProperty(source.actor, 'system.profile.sizemod') || 0
    const targetSM = foundry.utils.getProperty(target.actor, 'system.profile.sizemod') || 0
    const sizeDiff = targetSM - attackerSM

    if (sizeDiff !== 0) {
      const smText = `${sizeDiff >= 0 ? '+' : ''}${sizeDiff}`

      sizeModifier = game.i18n.format('GURPS.modifiersSizeDifference', {
        sm: smText,
        sourceSM: attackerSM,
        targetSM: targetSM,
      })
      sizeModifier += ` ${baseTags} @sizemod`
    }
  }

  return sizeModifier
}

/**
 * Cleans up tags to be used in the settings
 * @param {string} tags
 * @returns {string[]}
 */
export const cleanTags = tags =>
  (tags || '')
    .split(',')
    .map(it => it.trim())
    .filter(it => !!it)
    .map(it => it.toLowerCase())
    .map(it => it.replace(/\W/g, ''))

// TODO: Convert to ApplicationV2
export class TaggedModifierSettings extends FormApplication {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      title: game.i18n.localize('GURPS.settingUseTaggedModifiers'),
      id: 'use-tagged-modifiers',
      template: 'systems/gurps/templates/tagged-modifier-settings.hbs',
      width: 500,
      closeOnSubmit: true,
      tabs: [{ navSelector: '.gurps-sheet-tabs', contentSelector: '.content', initial: 'all-rolls-tab' }],
    })
  }

  getData() {
    return {
      ...game.settings.get(GURPS.SYSTEM_NAME, Settings.SETTING_USE_TAGGED_MODIFIERS),
    }
  }

  async _updateObject(event, formData) {
    const cleanData = Object.keys(formData).reduce((acc, key) => {
      if (typeof formData[key] === 'string') {
        if (key.toLowerCase().includes('combat')) {
          acc[key] = cleanTags(formData[key])[0]
        } else {
          acc[key] = cleanTags(formData[key]).join(', ')
        }
      } else {
        acc[key] = formData[key]
      }

      return acc
    }, {})

    await game.settings.set(GURPS.SYSTEM_NAME, Settings.SETTING_USE_TAGGED_MODIFIERS, cleanData)
  }
}
