export interface DiceData {
  number: number
  modifier: number | undefined
  faces: number | undefined
  multiplier: number | undefined
}

export const MINUS = '−'
export const MULTIPLY = '×'

// B9: Dice+Adds System
// To figure combat damage, and for many other things, GURPS uses the “dice+adds” system. If a weapon does “4d+2”
// damage, this is shorthand for “roll 4 dice and add 2 to the total.” Likewise, “3d-3” means “roll 3 dice and subtract
// 3 from the total.”
//
// If you see just “2d,” that means “roll 2 dice.” For instance, if an adventure says, “The base is guarded by 5d human
// soldiers and 2d+1 robots,” that’s short for, “Roll 5 dice for the number of human guards at the base. Then roll 2
// dice, and add 1, for the number of robots.”
//
// For really huge numbers, dice can be multiplied. For example, "2dx10" means "roll 2 dice and multiply by 10."
export class DicePlusAdds {
  private readonly data: DiceData
  private readonly minimum: boolean
  private readonly flavorText: string

  constructor(data: DiceData, minimum = false, flavorText?: string) {
    // Prevent bad data...
    if (data.number < 1) {
      throw new Error('Number of dice must be at least 1')
    }

    if (data.faces !== undefined && data.faces < 1) {
      throw new Error('Number of faces must be at least 1')
    }

    if (data.multiplier !== undefined && data.multiplier < 1) {
      throw new Error('Multiplier must be at least 1')
    }

    this.data = data
    this.minimum = minimum
    this.flavorText = flavorText ?? ''
  }

  get number(): number {
    return this.data.number
  }

  get modifier(): number {
    return this.data.modifier ?? 0
  }

  get faces(): number {
    return this.data.faces ?? 6
  }

  get multiplier(): number {
    return this.data.multiplier ?? 1
  }

  setFlavorText(flavorText: string): DicePlusAdds {
    return new DicePlusAdds(this.data, this.minimum, flavorText)
  }

  setMinimum(minimum: boolean): DicePlusAdds {
    return new DicePlusAdds(this.data, minimum, this.flavorText)
  }

  /**
   * @returns the DicePlusAdds value as a GURPS dice string.
   */
  toString(): string {
    const facesStr = this.faces === 6 ? '' : `${this.faces}`
    const modifierStr = this.modifier === 0 ? '' : (this.modifier > 0 ? '+' : MINUS) + Math.abs(this.modifier)
    const multiplierStr = this.multiplier === 1 ? '' : `${MULTIPLY}${this.multiplier}`
    const minimumStr = this.minimum ? '!' : ''
    const flavorTextStr = this.flavorText ? `"${this.flavorText}" ` : ''

    // E.g., "Flavor Text" 2d6!−3×5
    return flavorTextStr + ` ${this.number}d${facesStr}${modifierStr}${multiplierStr}${minimumStr}`.trim()
  }

  /**
   *
   * @returns the DicePlusAdds value as a Foundry dice string.
   */
  formula(): string {
    const dieStr = `${this.number}d${this.faces}`
    const modifierStr = this.modifier === 0 ? '' : (this.modifier > 0 ? '+ ' : '- ') + Math.abs(this.modifier)
    const multiplierStr = this.multiplier === 1 ? '' : `* ${this.multiplier}`
    const flavorTextStr = this.flavorText ? `[${this.flavorText}]` : ''

    const diceTerm = this.flavorText
      ? '(' + [dieStr, modifierStr, multiplierStr].filter(Boolean).join(' ') + ')'
      : [dieStr, modifierStr, multiplierStr].filter(Boolean).join(' ')

    return [diceTerm, flavorTextStr].filter(Boolean).join('')
  }

  add(value: number): DicePlusAdds {
    return new DicePlusAdds(
      {
        number: this.number,
        modifier: this.modifier + value,
        faces: this.faces,
        multiplier: this.multiplier,
      },
      this.minimum,
      this.flavorText
    )
  }
}

export namespace Dice {
  /**
   * Converts a GGA dice string into a DicePlusAdds instance.
   * @param value
   * @returns
   */
  export function factory(value: string): DicePlusAdds {
    const match = value.match(/^(?<number>\d+)d(?<faces>\d+)?(?<modifier>[+\-−]\d+)?(?<multiplier>[xX*×]\d+)?$/)

    if (!match) {
      throw new Error('Invalid dice format')
    }

    const number = parseInt(match.groups!.number, 10)
    const faces = match.groups!.faces ? parseInt(match.groups!.faces, 10) : undefined
    const modifier = match.groups!.modifier ? parseInt(match.groups!.modifier.replace(MINUS, '-'), 10) : undefined
    const multiplier = match.groups!.multiplier ? parseInt(match.groups!.multiplier.slice(1), 10) : undefined

    return new DicePlusAdds({ number, faces, modifier, multiplier })
  }
}
