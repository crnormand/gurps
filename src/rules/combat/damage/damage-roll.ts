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
