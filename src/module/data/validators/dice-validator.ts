import { DiceValidationError, type DicePlusAdds } from '@rules/dice.js'
import { parse, SyntaxError as DiceSyntaxError } from '@rules/parser/dice-parser.js'

/**
 * Validate a dice string in the format of "XdY+Z✕A" where X is the number of dice, Y is the number of sides, and Z is
 * an optional modifier and A is an optional multiplier. 'X' is required and must be a positive integer, 'Y' is
 * optional and must be a positive integer if provided, and 'Z' is optional and can be either positive or negative.
 * The multiplier accepts x, X, ✕, ×, or * and must be positive. Whitespace is allowed between terms and after the
 * multiplier symbol. An optional trailing ! sets the minimum flag.
 */
export function diceValidate(dice: string, _options = {}): boolean {
  return diceParse(dice) !== null
}

/**
 * Parse a dice string in the format of "XdY+Z✕A" where X is the number of dice, Y is the number of sides, and Z is
 * an optional modifier and A is an optional multiplier. 'X' is required and must be a positive integer, 'Y' is
 * optional and must be a positive integer if provided, and 'Z' is optional and can be either positive or negative.
 * The multiplier accepts x, X, ✕, ×, or * and must be positive. Whitespace is allowed between terms and after the
 * multiplier symbol. An optional trailing ! sets the minimum flag.
 *
 * @param dice
 * @returns {DicePlusAdds | null} A DicePlusAdds instance if the input is valid, or null if it is invalid.
 */
export function diceParse(dice: string): DicePlusAdds | null {
  if (typeof dice !== 'string') {
    return null
  }

  try {
    return parse(dice)
  } catch (error) {
    if (error instanceof DiceSyntaxError || error instanceof DiceValidationError) {
      return null
    }

    throw error
  }
}

/**
 * Normalize a dice string by parsing it and then reformatting it in a consistent way. The normalized format will be
 * "XdY+Z✕A" where X is the number of dice, Y is the number of sides, Z is the modifier (if any), and A is the
 * multiplier (if any). Modifiers will be normalized to use lowercase 'd', '+' for positive values and '-' for negative
 * values, multipliers will be normalized to use '✕', and a minimum flag will be retained as a trailing '!'.
 *
 * @param dice
 * @returns {string | null} A normalized dice string if the input is valid, or null if the input is invalid.
 */
export function diceNormalize(dice: string, useGurpsFormat = true): string | null {
  const parsedDice = diceParse(dice)

  if (!parsedDice) {
    return null
  }

  const modifier =
    parsedDice.modifier > 0 ? `+${parsedDice.modifier}` : parsedDice.modifier < 0 ? `${parsedDice.modifier}` : ''
  const multiplier = parsedDice.multiplier !== 1 ? `✕${parsedDice.multiplier}` : ''

  const sides = useGurpsFormat && parsedDice.faces === 6 ? '' : parsedDice.faces
  const minimum = parsedDice.minimum ? '!' : ''

  return `${parsedDice.number}d${sides}${modifier}${multiplier}${minimum}`
}
