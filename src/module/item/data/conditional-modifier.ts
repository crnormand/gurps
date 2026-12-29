import { fields } from '@gurps-types/foundry/index.js'
import { DisplayConditionalModifier } from '@gurps-types/gurps/display-item.js'
import { PseudoDocument, pseudoDocumentSchema } from '@module/pseudo-document/pseudo-document.js'

/**
 * This file contains the functionally identical ReactionModifier and ConditionalModifier classes. They are separate
 * classes due to a design limitation imposed by the PseudoDocument implementation which necessitates that a
 * PseudoDocument of a given documentName can only be embedded in one location on a given parent document.
 *
 * There are other ways around this limitation, such as distinguishing between the two types of modifier using a "type"
 * field on a single class, but this would be a less clean design and would require additional checks throughout the
 * codebase to determine which type of modifier is being accessed.
 */

/* ---------------------------------------- */

class ConditionalModifier extends PseudoDocument<ConditionalModifier.Schema> {
  static override defineSchema(): ConditionalModifier.Schema {
    return conditionalModifierSchema()
  }

  /* ---------------------------------------- */

  static override get metadata(): PseudoDocument.Metadata<'ConditionalModifier'> {
    return foundry.utils.mergeObject(super.metadata, {
      documentName: 'ConditionalModifier',
      label: 'DOCUMENT.ConditionalModifier',
    })
  }

  /* ---------------------------------------- */

  static override LOCALIZATION_PREFIXES: string[] = [...super.LOCALIZATION_PREFIXES, 'GURPS.conditionalModifier']

  /* ---------------------------------------- */

  get item(): Item.Implementation {
    return this.parent.parent as Item.Implementation
  }

  /* ---------------------------------------- */

  get actor(): Actor.Implementation | null {
    return this.item.parent
  }

  /* ---------------------------------------- */

  override toDisplayItem(): DisplayConditionalModifier {
    const itemName = this.item.system.toDisplayItem?.().fullName
    const situation = game.i18n?.localize('GURPS.reactionModifier.from', { situation: this.situation, itemName }) ?? ''

    return foundry.utils.mergeObject(super.toDisplayItem(), {
      situation: situation,
      modifier: this.modifier,
      otf: {
        modifier: `${this.modifier.signedString()} ${situation}`,
      },
    })
  }
}

/* ---------------------------------------- */

class ReactionModifier extends PseudoDocument<ConditionalModifier.Schema> {
  static override defineSchema(): ConditionalModifier.Schema {
    return conditionalModifierSchema()
  }

  /* ---------------------------------------- */

  static override get metadata(): PseudoDocument.Metadata<'ReactionModifier'> {
    return foundry.utils.mergeObject(super.metadata, {
      documentName: 'ReactionModifier',
      label: 'DOCUMENT.ReactionModifier',
    })
  }

  /* ---------------------------------------- */

  static override LOCALIZATION_PREFIXES: string[] = [...super.LOCALIZATION_PREFIXES, 'GURPS.reactionModifier']

  /* ---------------------------------------- */

  get item(): Item.Implementation {
    return this.parent.parent as Item.Implementation
  }

  /* ---------------------------------------- */

  get actor(): Actor.Implementation | null {
    return this.item.parent
  }

  /* ---------------------------------------- */

  override toDisplayItem(): DisplayConditionalModifier {
    const itemName = this.item.system.toDisplayItem?.().fullName
    const situation = game.i18n?.localize('GURPS.reactionModifier.from', { situation: this.situation, itemName }) ?? ''

    return foundry.utils.mergeObject(super.toDisplayItem(), {
      situation: situation,
      modifier: this.modifier,
      otf: {
        modifier: `${this.modifier.signedString()} ${situation}`,
      },
    })
  }
}

/* ---------------------------------------- */

const conditionalModifierSchema = () => {
  return {
    ...pseudoDocumentSchema(),
    // NOTE: change from previous schema, where "modifier" was a string
    modifier: new fields.NumberField({ required: true, nullable: false, initial: 0 }),
    situation: new fields.StringField({ required: true, nullable: false }),
    modifierTags: new fields.StringField({ required: true, nullable: false }),
  }
}

/* ---------------------------------------- */

namespace ConditionalModifier {
  export type Schema = ReturnType<typeof conditionalModifierSchema>
}

/* ---------------------------------------- */

export { ConditionalModifier, ReactionModifier }
