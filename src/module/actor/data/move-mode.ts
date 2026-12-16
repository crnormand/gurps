import { fields, DataModel } from '@gurps-types/foundry/index.js'
import { PseudoDocument, pseudoDocumentSchema } from '@module/pseudo-document/pseudo-document.js'

// Reserve a namespace for presets so ordinary custom names remain custom.
const MoveModes = {
  Ground: 'preset:ground',
  Air: 'preset:air',
  Water: 'preset:water',
  Space: 'preset:space',
  SpiderClimb: 'preset:spiderClimb',
} as const

const moveModeLabels: Record<string, string> = {
  [MoveModes.Ground]: 'GURPS.pseudo.moveMode.modes.ground',
  [MoveModes.Air]: 'GURPS.pseudo.moveMode.modes.air',
  [MoveModes.Water]: 'GURPS.pseudo.moveMode.modes.water',
  [MoveModes.Space]: 'GURPS.pseudo.moveMode.modes.space',
  [MoveModes.SpiderClimb]: 'GURPS.pseudo.moveMode.modes.spiderClimb',
}

function moveModeLabelKey(mode: string): string {
  return Object.hasOwn(moveModeLabels, mode) ? moveModeLabels[mode] : mode
}

class MoveModeV2 extends PseudoDocument<MoveSchema> {
  static override LOCALIZATION_PREFIXES: string[] = [...super.LOCALIZATION_PREFIXES, 'GURPS.pseudo.moveMode']

  static override defineSchema(): MoveSchema {
    return moveSchema()
  }

  /* ---------------------------------------- */

  static override get metadata(): PseudoDocument.Metadata<'MoveMode'> {
    return foundry.utils.mergeObject(super.metadata, {
      documentName: 'MoveMode',
      label: 'DOCUMENT.MoveMode',
    })
  }

  get modeLabelKey(): string {
    return moveModeLabelKey(this.mode)
  }
}

/* ---------------------------------------- */

const moveSchema = () => {
  return {
    ...pseudoDocumentSchema(),
    /* The name of this move mode */
    mode: new fields.StringField({ required: true, nullable: false }),
    /* The "basic" value of this move mode, this is the normal move value for the mode. */
    basic: new fields.NumberField({ required: true, nullable: false, initial: 0 }),
    /* The enhanced move value for this move mode.*/
    enhanced: new fields.NumberField({ required: true, nullable: true }),
  }
}

type MoveSchema = ReturnType<typeof moveSchema>

function groundMoveForBasicMove(move: number): DataModel.CreateData<MoveSchema> {
  return {
    _id: foundry.utils.randomID(),
    mode: MoveModes.Ground,
    basic: move,
    enhanced: 0,
  }
}

/* ---------------------------------------- */

export { MoveModes, MoveModeV2, groundMoveForBasicMove, moveModeLabelKey }
