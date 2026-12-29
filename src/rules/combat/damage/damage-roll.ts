import { DicePlusAdds } from '@rules/dice.js'

export class DamageRoll {
  readonly dice: DicePlusAdds
  readonly type: DamageRoll.Type

  constructor(dice: DicePlusAdds, type: DamageRoll.Type) {
    this.dice = dice
    this.type = type
  }

  add(value: number): DamageRoll {
    return new DamageRoll(this.dice.add(value), this.type)
  }

  get numberDice(): number {
    return this.dice.number
  }

  get modifier(): number {
    return this.dice.modifier
  }

  /**
   * B378: A negative modifier can’t reduce damage below 0 if the attack does crushing damage, or below 1 if it does
   * any other type of damage.
   * @param value
   * @returns
   */
  adjustDamage(value: number): number {
    const minimum = this.type === DamageRoll.CRUSHING ? 0 : 1

    return Math.max(value, minimum)
  }

  toString(): string {
    return `${this.dice.toString()} ${this.type.abbreviation}`
  }
}

interface DamageRollType {
  name: string
  abbreviation: string
  woundingModifier: number
}

export namespace DamageRoll {
  export type Type = DamageRollType

  export const CRUSHING: Type = {
    name: 'Crushing',
    abbreviation: 'cr',
    woundingModifier: 1,
  }
}
