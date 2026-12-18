import { DataModel } from '@gurps-types/foundry/index.js'
import { ActionType, MeleeAttackSchema, RangedAttackSchema } from '@module/action/index.js'
import { parseBlock } from '@module/action/parse-attack.js'
import { CharacterSchema } from '@module/actor/data/character.js'
import { HitLocationSchemaV2 } from '@module/actor/data/hit-location-entry.js'
import { MoveModes, MoveModeV2 } from '@module/actor/data/move-mode.js'
import { ActorType } from '@module/actor/types.js'
import { BaseItemModel } from '@module/item/data/base.js'
import { EquipmentSchema } from '@module/item/data/equipment.js'
import { SkillSchema } from '@module/item/data/skill.js'
import { SpellSchema } from '@module/item/data/spell.js'
import { TraitSchema } from '@module/item/data/trait.js'
import { ItemType } from '@module/item/types.js'
import { HitLocationRole } from '@rules/hit-locations/types.js'
import { AnyMutableObject, AnyObject } from 'fvtt-types/utils'

import { HitLocation, hitlocationDictionary } from '../../hitlocation/hitlocation.js'
import { getGame } from '../../util/guards.js'
import { createDataIsOfType, createStandardTrackers, promptDeletionOfMigratedItems } from '../helpers.js'
import { ImportSettings } from '../index.js'

import { rtfToText } from './rtf-to-text.js'
import { GCAAttackMode, GCACharacter, GCATrait } from './schema.js'

/**
 * NOTE: Some parts of this importer are not fully implemented and cannot be without pretty significantly
 * complicating the importer. These should be implemented later, as specified per item below:
 * - Some Ads/Disads have names which change depending on the level of the Ad/Disad. GGA currently has
 *   no data model field to support this functionality, but it should be added at some point.
 * - Some attacks use unconvential damage strings. For example "slam+2" for shields, or the prefix "~"
 *   to indicate a leveled attack (e.g. Fireball). The damage dice parsing system does not currently
 *   support this functionality, but should be expanded to do so at some point.
 */

class GcaImporter {
  actor?: Actor.OfType<ActorType.Character>
  input: GCACharacter
  output: DataModel.CreateData<CharacterSchema>
  hitLocationsToDelete: string[]
  items: Item.CreateData[]
  existingItems: Item.Stored[]
  img: string

  /* ---------------------------------------- */

  constructor(input: GCACharacter) {
    this.input = input
    this.output = {}
    this.hitLocationsToDelete = []
    this.existingItems = []

    this.items = []
    this.img = ''
  }

  /* ---------------------------------------- */

  static async importCharacter(
    input: GCACharacter,
    actor?: Actor.OfType<ActorType.Character>
  ): Promise<Actor.OfType<ActorType.Character>> {
    return await new GcaImporter(input).#importCharacter(actor)
  }

  /* ---------------------------------------- */

  async #importCharacter(actor?: Actor.OfType<ActorType.Character>) {
    const _id = foundry.utils.randomID()
    const type = ActorType.Character
    const name = this.input.name ?? 'Imported Character'

    // Set actor as a GcaImporter property for easier reference.
    if (actor) {
      this.actor = actor
      this.existingItems = actor.items.contents
    }

    this.#importPortrait()
    this.#importAttributes()
    this.#importProfile()
    await this.#importHitLocations()
    this.#importItems()
    this.#importPointTotals()
    this.#importMiscValues()
    await promptDeletionOfMigratedItems(this.actor)
    createStandardTrackers(this)

    if (actor) {
      // When importing into existing actor, save count and uses for equipment with ignoreImportQty flag
      const savedEquipmentCounts = this.#saveEquipmentCountsIfNecessary(
        actor.items.contents.filter(item => item.isOfType(ItemType.Equipment))
      )

      // Remove obsolete collection entries before applying the imported data.
      const hitLocationDeletions: Actor.UpdateData = Object.fromEntries(
        this.hitLocationsToDelete.map(id => [`system.hitlocationsV2.${id}`, _del])
      )

      if (this.hitLocationsToDelete.length > 0) await actor.update(hitLocationDeletions, { render: false })

      // Update actor with new system data and create new items
      await actor.update({
        name,
        img: this.img,
        system: this.output,
      })

      // Restore saved counts and uses in raw item data before creating embedded documents
      this.#restoreEquipmentCountsAndUses(savedEquipmentCounts)

      await this.#deleteImportedItems(actor)

      this.existingItems = actor.items.contents

      const itemsToUpdate = this.items.filter(itemData => this.#existingItemId(itemData))
      const itemsToCreate = this.items.filter(itemData => !this.#existingItemId(itemData))

      await actor.updateEmbeddedDocuments('Item', itemsToUpdate, { recursive: false })
      await actor.createEmbeddedDocuments('Item', itemsToCreate, { keepId: true })
    } else {
      // @ts-expect-error: Actor shows as stored type, but is not stored.
      actor = await Actor.create({
        _id,
        name,
        type,
        img: this.img,
        system: this.output,
        items: this.items,
      })
    }

    if (!actor) {
      throw new Error('Failed to create GURPS actor during import.')
    }

    return actor
  }

  /* ---------------------------------------- */

  #restoreEquipmentCountsAndUses(savedEquipmentCounts: Map<string, { quantity: number; uses: number }>) {
    if (savedEquipmentCounts.size > 0) {
      for (const itemData of this.items) {
        if (createDataIsOfType(itemData, ItemType.Equipment)) {
          const system = itemData.system

          if (system && system.importid && savedEquipmentCounts.has(system.importid)) {
            system.count = savedEquipmentCounts.get(system.importid)!.quantity
            system.uses = savedEquipmentCounts.get(system.importid)!.uses
            system.ignoreImportQty = true
          }
        }
      }
    }
  }

  /* ---------------------------------------- */

  #existingItemId(itemData: Item.CreateData): string | null {
    const system = itemData.system as AnyObject
    const id = system?.importid

    if (!id) return null

    const existingId = this.existingItems.find(existing => existing.system.importid === id)?._id ?? null

    return existingId || null
  }

  /* ---------------------------------------- */

  /**
   * Removes any items on the actor imported from an external program.
   * This function does not discriminate between GCS or GCA imported items,
   * as there could theoretically be cases in which items are imported from GCA,
   * then from GCS, or vice versa. Not sure why anyone would do that, but we're accounting
   * for it here.
   *
   * @param actor - The affected actor
   */
  async #deleteImportedItems(actor: Actor.OfType<ActorType.Character>) {
    const importedItems = actor.items.filter(item => {
      const system = item.system as { importFrom: string }

      return ['GCS', 'GCA'].includes(system?.importFrom)
    })

    await actor.deleteEmbeddedDocuments(
      'Item',
      importedItems.map(i => i.id!)
    )
  }

  /* ---------------------------------------- */

  #saveEquipmentCountsIfNecessary(items: Item.OfType<ItemType.Equipment>[]) {
    const savedEquipmentCounts = new Map<string, { quantity: number; uses: number }>()

    items.forEach(item => {
      const system = item.system

      if (system && system.importFrom === 'GCA' && system.ignoreImportQty && system.importid) {
        savedEquipmentCounts.set(system.importid, { quantity: system.count, uses: system.uses })
      }
    })

    return savedEquipmentCounts
  }

  /* ---------------------------------------- */

  #importPortrait() {
    if (this.actor) {
      // If actor exists, assume we're keeping the current portrait unless otherwise specified
      this.img = this.actor.img ?? ''
      const isDefaultImage = this.img === (this.actor.constructor as typeof Actor).DEFAULT_ICON

      if (!ImportSettings.overwritePortrait && !isDefaultImage) return
    }

    if (!game.user?.hasPermission('FILES_UPLOAD')) {
      ui.notifications?.warn(
        `User "${game.user?.name}" does not have permissions to upload a portrait to the user directory.
Portrait will not be imported.`
      )

      return
    }

    if (!this.input.vitals?.portraitimage) {
      // No portrait provided. Don't import.
      return
    }

    this.img = `data:image/png;base64,${this.input.vitals?.portraitimage}`
  }

  /* ---------------------------------------- */

  #importAttributes() {
    this.output.attributes = { ST: {}, DX: {}, IQ: {}, HT: {} }

    for (const key of ['ST', 'DX', 'IQ', 'HT', 'QN', 'WILL', 'PERCEPTION'] as const) {
      const attribute = this.input.traits.attributes.find(attr => attr.name.toLowerCase() === key.toLowerCase())

      this.output.attributes[key === 'PERCEPTION' ? 'PER' : key] = {
        importedValue: attribute?.score ?? 10,
        points: attribute?.points ?? 0,
      }
    }

    const basicSpeed = this.input.traits.attributes.find(attr => attr.name === 'Basic Speed')

    this.output.basicspeed = {
      value: basicSpeed?.score ?? 5,
      points: basicSpeed?.points ?? 0,
    }

    const basicMove = this.input.traits.attributes.find(attr => attr.name === 'Basic Move')

    this.output.basicmove = {
      value: basicMove?.score ?? 5,
      points: basicMove?.points ?? 0,
    }

    const dodge = this.input.traits.attributes.find(attr => attr.name === 'Dodge')

    this.output.dodge = {
      value: dodge?.score ?? 8,
    }

    // TODO: check if we can implement this in any way with the current character schema
    // const parry = this.input.traits.attributes.find(attr => attr.name === 'Parry')
    // this.output.parry = parry?.score ?? 0

    for (const key of ['HP', 'FP', 'QP'] as const) {
      const attribute = this.input.traits.attributes.find(attr => attr.symbol?.toLowerCase() === key.toLowerCase())

      if (attribute) {
        this.output[key] = {
          min: 0,
          max: attribute.score,
          // NOTE: apparently GCA does not store injury?
          damage: 0,
          points: attribute.points,
        }
      } else {
        this.output[key] = {
          min: 0,
          max: 10,
          damage: 0,
          points: 0,
        }
      }
    }

    const otherAttributeKeys = {
      frightcheck: 'Fright Check',
      vision: 'Vision',
      hearing: 'Hearing',
      tastesmell: 'Taste/Smell',
      touch: 'Touch',
    }

    for (const [gga, gca] of Object.entries(otherAttributeKeys)) {
      const attribute = this.input.traits.attributes.find(attr => attr.name === gca)

      if (attribute) {
        this.output[gga as 'frightcheck' | 'vision' | 'tastesmell' | 'touch'] = attribute.score
      } else {
        this.output[gga as 'frightcheck' | 'vision' | 'tastesmell' | 'touch'] = 10
      }
    }

    // Import Basic Thrust and Basic Swing damage
    const st = this.output.attributes?.ST?.importedValue ?? 0

    let basicDamageEntry = this.input.basicdamages.find(damageEntry => damageEntry.st === st)

    if (!basicDamageEntry) {
      console.error(`GURPS | Failed to import basic damages: No entry corresponding to ST value "${st}"`)
      basicDamageEntry = { st: 0, thbase: '1', thadd: '-6', swbase: '1', swadd: '-6' }
    }

    const thrust = `${basicDamageEntry.thbase}d${basicDamageEntry.thadd === '0' ? '' : basicDamageEntry.thadd}`
    const swing = `${basicDamageEntry.swbase}d${basicDamageEntry.swadd === '0' ? '' : basicDamageEntry.swadd}`

    this.output.thrust = thrust
    this.output.swing = swing

    const modeWithSameName = (referenceMode: DataModel.CreateData<DataModel.SchemaOf<MoveModeV2>>) =>
      this.actor && [...this.actor.system.moveV2.values()].find(mode => mode.name === referenceMode.name)
    const modesAreEqual = (
      newMode: DataModel.CreateData<DataModel.SchemaOf<MoveModeV2>>,
      oldMode: MoveModeV2
    ): boolean =>
      newMode.name === oldMode.name && newMode.basic === oldMode.basic && newMode.enhanced === oldMode.enhanced

    // Import speeds for move modes(based on attributes in GGA)
    const groundMove: DataModel.CreateData<DataModel.SchemaOf<MoveModeV2>> = {
      name: MoveModes.Ground,
      ...this.#importMoveType('Ground Move'),
    }

    const airMove: DataModel.CreateData<DataModel.SchemaOf<MoveModeV2>> = {
      name: MoveModes.Air,
      ...this.#importMoveType('Air Move'),
    }

    const waterMove: DataModel.CreateData<DataModel.SchemaOf<MoveModeV2>> = {
      name: MoveModes.Water,
      ...this.#importMoveType('Water Move'),
    }

    const spaceMove: DataModel.CreateData<DataModel.SchemaOf<MoveModeV2>> = {
      name: MoveModes.Space,
      ...this.#importMoveType('Space Move'),
    }

    const allModes = [groundMove, airMove, waterMove, spaceMove]
    let currentMoveModeId: string | null = null

    for (const mode of allModes) {
      const previousMode = modeWithSameName(mode)
      const isGroundMove = mode === groundMove

      if (previousMode) {
        mode._id = previousMode._id
        if (modesAreEqual(mode, previousMode)) continue
      }

      this.output.moveV2 ||= {}
      this.output.moveV2[mode._id as string] = mode

      if (isGroundMove) currentMoveModeId = mode._id as string
    }

    this.output._currentMoveModeId = (currentMoveModeId ?? groundMove._id) as string
  }

  /* ---------------------------------------- */

  #importMoveType(moveType: string) {
    const basicMove = this.input.traits.attributes.find(attr => attr.name.toLowerCase() === moveType.toLowerCase())
    // NOTE: This may need localization.
    const enhancedMove = this.input.traits.attributes.find(
      attr => attr.name.toLowerCase() === `Enhanced ${moveType}`.toLowerCase()
    )

    return {
      _id: foundry.utils.randomID(),
      basic: basicMove?.score ?? 0,
      enhanced: enhancedMove?.score ?? 0,
    }
  }

  /* ---------------------------------------- */

  #importProfile() {
    const { vitals } = this.input

    const SM = this.input.traits.attributes.find(attr => attr.symbol === 'SM')
    const TL = this.input.traits.attributes.find(attr => attr.symbol === 'TL')

    const authorCreatedRaw = this.input.author?.datecreated
    let createdDate = authorCreatedRaw ? new Date(authorCreatedRaw) : new Date()

    if (isNaN(createdDate.getTime())) {
      createdDate = new Date()
    }

    const createdon = createdDate.toISOString()
    const modifiedon = new Date().toISOString()

    this.output.profile = {
      title: '',
      height: vitals?.height ?? '',
      weight: vitals?.weight ?? '',
      age: vitals?.age ?? '',
      race: vitals?.race ?? '',
      birthday: '',
      religion: '',
      gender: '',
      eyes: '',
      hair: '',
      hand: '',
      skin: '',
      sizemod: SM?.score ?? 0,
      techlevel: `${TL?.score ?? 0}`,
      createdon,
      modifiedon,
      player: this.input.player ?? '',
    }
  }

  /* ---------------------------------------- */

  async #importHitLocations() {
    this.output.bodyplan = this.input.bodytype ?? 'Humanoid'

    const table = hitlocationDictionary?.[this.input.bodytype ?? 'Humanoid']

    this.output.hitlocationsV2 = this.input.hitlocationtable.hitlocationlines.reduce(
      (acc: Record<string, DataModel.CreateData<HitLocationSchemaV2>>, location) => {
        const id = foundry.utils.randomID()

        // Some properties of the hit location are stored not in the hit location table, but in the body table.
        // These are different but related tables. All locations in "hitlocationtable" *should* be in "body".
        // However, different names may be in use. We're accounting for these possibilities.
        let lookupName = location.location

        if (lookupName === 'Eye') lookupName = 'Eyes'
        if (lookupName === 'Foot') lookupName = 'Feet'
        if (lookupName === 'Hand') lookupName = 'Hands'

        const bodyLocation = this.input.body?.find(bodyPart => bodyPart.name === lookupName)

        if (!bodyLocation) {
          console.error(
            `Failed to import hit location table entry "${location.location}". No matching body part found.`
          )

          return acc
        }

        let roll = ''

        if (table) {
          const [_, standardEntry] = HitLocation.findTableEntry(table, location.location)

          if (standardEntry) {
            roll = standardEntry.roll
          }
        }

        const dr = parseInt(bodyLocation.dr)

        const totalDR = Number.isNaN(dr) ? 0 : dr

        // Try to determine the role of the hit location. This is used in the Damage Calculator to determine crippling
        // damage and other effects.
        const tempEntry = hitlocationDictionary![this.output.bodyplan!.toLowerCase()]
        const entry = Object.values(tempEntry).find((entry: any) => entry.id === location.location) as
          | { id?: string; role?: string }
          | undefined

        let role = entry?.role ?? entry?.id ?? null

        if (!Object.values(HitLocationRole).includes(role as any)) role = null

        const newLocation: DataModel.CreateData<HitLocationSchemaV2> = {
          _id: id,
          where: location.location ?? '',
          importedDR: totalDR,
          _dr: totalDR,
          rollText: roll,
          penalty: Number(location.penalty) || 0,
          role: role as HitLocationRole | null,
          _damageType: null,
          drCap: totalDR,
        }

        acc[id] = newLocation

        return acc
      },
      {}
    )

    await this.#promptHitLocationOverwrite()
  }

  /* ---------------------------------------- */

  async #promptHitLocationOverwrite() {
    // No need to run this if there is no existing actor
    if (!this.actor) return

    const currentHitLocationIds = this.actor.system.hitlocationsV2.map(location => location._id)

    // On first import, always replace the hit location table
    if (this.actor && !this.actor.system.profile.modifiedon && !this.actor.system.additionalresources.importname) {
      this.hitLocationsToDelete = currentHitLocationIds

      return
    }

    const currentBodyPlan = this.actor.system.bodyplan

    // Remove derived values / all values not proper to the hit location on its own.
    const currentHitLocations: Record<string, AnyMutableObject> = Object.fromEntries(
      this.actor.system.hitlocationsV2.map(hitLocation => {
        const location = hitLocation.toObject() as AnyMutableObject

        delete location.flags
        delete location.img
        delete location.name
        delete location.sort
        delete location._damageType
        delete location.drCap
        delete location.drItem
        delete location.drMod

        return [location._id, location]
      })
    )

    const bodyPlansAreEqual = () => {
      const oldLocations = Object.values(currentHitLocations).map(({ _id, ...rest }) => rest)

      const newLocations = Object.values(
        this.output.hitlocationsV2 as Record<string, foundry.data.fields.SchemaField.CreateData<HitLocationSchemaV2>>
      ).map(({ where, importedDR, penalty, _dr, rollText, split, role, ..._rest }) => ({
        where,
        importedDR,
        penalty,
        _dr,
        rollText,
        split,
        role,
      }))

      if (oldLocations.length !== newLocations.length) return false

      for (let i = 0; i < oldLocations.length; i++) {
        if (!foundry.utils.equals(oldLocations[i], newLocations[i] as AnyObject)) return false
      }

      return true
    }

    const statsDifference = currentBodyPlan !== this.output.bodyplan || !bodyPlansAreEqual()

    // If there is no difference between hit location tables, keep the old ones.
    if (!statsDifference) {
      this.output.hitlocationsV2 = currentHitLocations

      return
    }

    const automaticOverwrite = ImportSettings.overwriteBodyPlan

    if (automaticOverwrite === 'overwrite') {
      this.hitLocationsToDelete = currentHitLocationIds

      return // Automatically overwrite from file.
    } else if (automaticOverwrite === 'keep') {
      // Automatically ignore values from file.
      this.output.bodyplan = currentBodyPlan
      this.output.hitlocationsV2 = currentHitLocations

      return
    }

    const overwriteOption: 'keep' | 'overwrite' | null = await foundry.applications.api.DialogV2.wait({
      window: {
        title: game.i18n!.localize('GURPS.importer.promptBodyPlan.title'),
      },
      content: game.i18n!.format('GURPS.importer.promptBodyPlan.content', {
        currentBodyPlan,
        bodyplan: `${this.output.bodyplan}`,
      }),
      modal: true,
      buttons: [
        {
          action: 'keep',
          label: game.i18n!.localize('GURPS.dialog.keep'),
          icon: 'fa-regular fa-square',
          default: true,
        },
        {
          action: 'overwrite',
          label: game.i18n!.localize('GURPS.dialog.overwrite'),
          icon: 'fa-solid fa-edit',
        },
      ],
    })

    if (overwriteOption === 'keep') {
      this.output.bodyplan = currentBodyPlan
      this.output.hitlocationsV2 = currentHitLocations
    } else {
      this.hitLocationsToDelete = currentHitLocationIds
    }
  }

  /* ---------------------------------------- */

  #importItems() {
    const parentsOnly = (items: GCATrait[]) => items.filter(item => !item.parentkey)

    parentsOnly(this.input.traits.advantages)?.forEach(trait => this.#importTrait(trait))
    parentsOnly(this.input.traits.disadvantages)?.forEach(trait => this.#importTrait(trait))
    parentsOnly(this.input.traits.cultures)?.forEach(trait => this.#importTrait(trait))
    parentsOnly(this.input.traits.languages)?.forEach(trait => this.#importTrait(trait))
    parentsOnly(this.input.traits.perks)?.forEach(trait => this.#importTrait(trait))
    parentsOnly(this.input.traits.quirks)?.forEach(trait => this.#importTrait(trait))
    parentsOnly(this.input.traits.skills)?.forEach(skill => this.#importSkill(skill))
    parentsOnly(this.input.traits.spells)?.forEach(spell => this.#importSpell(spell))
    parentsOnly(this.input.traits.equipment)?.forEach(equipment => this.#importEquipment(equipment))
  }

  /* ---------------------------------------- */

  #importPointTotals() {
    this.output.totalpoints = {
      attributes: 0,
      race: 0,
      ads: 0,
      disads: 0,
      quirks: 0,
      skills: 0,
      spells: 0,
      total: 0,
      unspent: 0,
    }
  }

  /* ---------------------------------------- */

  #importMiscValues() {}

  /* ---------------------------------------- */

  #importItem(
    item: GCATrait,
    containedBy: string | null = null
  ): [DataModel.CreateData<DataModel.SchemaOf<BaseItemModel>>, string] {
    const modifierNames = (item.modifiers?.map(modifier => modifier.shortname ?? modifier.name) ?? []).join(', ')

    const notes =
      (modifierNames ? `(${modifierNames})` : '') +
      rtfToText(item.ref?.notes ?? '') +
      rtfToText(item.ref?.usernotes ?? '') +
      rtfToText(item.ref?.itemnotes ?? '')

    const system: DataModel.CreateData<DataModel.SchemaOf<BaseItemModel>> = {
      // name: item.name ?? '',
      notes,
      pageref: item.ref?.page ?? '',
      vttNotes: item.ref?.vttnotes ?? '',
      importFrom: 'GCA',
      actions: {},
      _reactions: {},
      _conditionalmods: {},
      containedBy,
      importid: `k${item.$idkey}`,
    }

    let id = foundry.utils.randomID()
    const existingItemId = this.#existingItemId({ system, type: 'base', name: '' })

    if (existingItemId) id = existingItemId

    if (item.attackmodes) {
      system.actions = Object.fromEntries(
        item.attackmodes
          .map((action: GCAAttackMode) => this.#importWeapon(action))
          .filter((weapon: DataModel.CreateData<MeleeAttackSchema | RangedAttackSchema>) => {
            if (!weapon._id || typeof weapon._id !== 'string') {
              console.error('GURPS | Failed to import weapon: No _id set.')
              console.error(weapon)

              return false
            }

            return true
          })
          .map(action => [action._id, action])
      )
    }

    if (item.bonuses) {
      system._reactions = Object.fromEntries(
        (
          item.bonuses.filter(
            bonus => ['reaction', 'appealing', 'unappealing'].includes(bonus.targetname) && bonus.value
          ) ?? []
        ).map(bonus => {
          const _id = foundry.utils.randomID()

          const amount = bonus.value

          //we need to add a qualifier to the situation if the bonus is appealing or unappealing, since otherwise GGA will aggregate the bonus with other bonuses that have the same situation, which is not what we want.
          const qualifier =
            bonus.targetname === 'appealing'
              ? 'with those attracted to members of your sex '
              : bonus.notes
                ? `${bonus.notes} `
                : ''

          return [
            _id,
            {
              _id,
              modifier: amount,
              situation: ` ${qualifier}from '${item.name}'`,
              modifierTags: '',
            },
          ]
        })
      )
    }

    if (item.conditionals) {
      system._conditionalmods = Object.fromEntries(
        (item.conditionals.filter(bonus => !!bonus.value) ?? []).map(bonus => {
          const _id = foundry.utils.randomID()

          const amount = bonus.value

          //we need to add a qualifier to the situation if the bonus is appealing or unappealing, since otherwise GGA will aggregate the bonus with other bonuses that have the same situation, which is not what we want.
          const qualifier = bonus.notes ? ` ${bonus.notes}` : ''

          return [
            _id,
            {
              _id,
              modifier: amount,
              situation: ` to ${bonus.targetname}${qualifier} from '${item.name}'`,
              modifierTags: '',
            },
          ]
        })
      )
    }

    return [system, id]
  }

  /* ---------------------------------------- */

  #importWeapon(weapon: GCAAttackMode): DataModel.CreateData<MeleeAttackSchema | RangedAttackSchema> {
    if (weapon.reach !== null) return this.#importMeleeWeapon(weapon)

    return this.#importRangedWeapon(weapon)
  }

  /* ---------------------------------------- */

  #importMeleeWeapon(weapon: GCAAttackMode): DataModel.CreateData<MeleeAttackSchema> {
    // Set name to null so that it inherists the parent item's name by default.
    const name = null
    const type = ActionType.MeleeAttack
    const _id = foundry.utils.randomID()

    let damage = weapon.chardamage ?? ''

    if (weapon.chardamtype) damage += ` ${weapon.chardamtype}`

    const level = weapon.charskillscore ?? 0

    const block = parseBlock(weapon.charblockscore ?? '')
    // The GCA block value is the pre-calculated block value. We're getting
    // the expected block value given 0 block modifier to see if the weapon
    // has any block bonus.
    const blockLevelDifference = Math.floor(level / 2) + 3

    block.modifier = (block.modifier ?? 0) - blockLevelDifference

    let parry = weapon.parry

    const baseParry = Number(parry ?? '')

    if (!isNaN(baseParry)) {
      const parryBonus = this.input.traits.attributes.find(attr => attr.name === 'Parry')?.score ?? 0

      parry = (baseParry + parryBonus).toString()
    }

    return {
      name,
      type,
      _id,
      baseParryPenalty: -4,
      block,
      damage,
      importedLevel: level,
      itemModifiers: '',
      mode: weapon.name ?? '',
      modifierTags: '',
      notes: weapon.notes ?? '',
      parry,
      reach: weapon.charreach ?? '',
      st: weapon.charminst ?? '',
    }
  }

  #importRangedWeapon(weapon: GCAAttackMode): DataModel.CreateData<RangedAttackSchema> {
    // Set name to null so that it inherists the parent item's name by default.
    const name = null
    const type = ActionType.RangedAttack
    const _id = foundry.utils.randomID()

    let damage = weapon.chardamage ?? ''

    if (weapon.chardamtype) damage += ` ${weapon.chardamtype}`

    const level = weapon.charskillscore ?? 0

    const halfDamageRange = weapon.charrangehalfdam ?? ''
    const maxRange = weapon.charrangemax ?? ''
    const range = halfDamageRange && maxRange ? `${halfDamageRange}/${maxRange}` : halfDamageRange || maxRange || ''

    return {
      name,
      type,
      _id,
      acc: weapon.characc ?? '',
      damage,
      importedLevel: level,
      itemModifiers: '',
      mode: weapon.name ?? '',
      modifierTags: '',
      notes: weapon.notes ?? '',
      range,
      bulk: weapon.charbulk ?? '',
      rateOfFire: weapon.rof ?? '',
      recoil: weapon.charrcl ?? '',
      shots: weapon.charshots ?? '',
      st: weapon.charminst ?? '',
    }
  }

  /* ---------------------------------------- */

  /**
   * Imports the GCA-schema'd Trait and converts it to a GGA Trait ("feature"").
   * TODO: trait.calcs.levelnames is a comma delimited list (as a string), with optional
   * quote marks. Valid formats include: "foo","bar,"baz" or foo, bar, baz.
   * This decides what the "names" of levels of a trait are. This is used for traits
   * such as:
   * - Trading Character Points for Money (DFRPG:A95)
   * - Combat Reflexes (B43)
   * Ideally this should be implemented in a similar way to how it is done in GCA, for greater
   * parity and data retention.
   */
  #importTrait(trait: GCATrait, containedBy: string | null = null): void {
    const type = ItemType.Trait

    let name = trait.name || getGame().i18n.localize('TYPES.Item.feature')

    if (trait.nameext) {
      name += ` (${trait.nameext})`
    }

    const crRegex = /\[\s*CR: (\d{1,2})\s*\]/i

    const isLeveled = trait.calcs.cost?.includes('/') ?? false

    const [baseSystem, _id] = this.#importItem(trait, containedBy)

    const system: DataModel.CreateData<TraitSchema> = {
      ...baseSystem,
      cr: null,
      level: isLeveled ? (trait.level ?? 0) : null,
      userdesc: rtfToText(trait.ref?.description ?? ''),
      points: trait.points ?? 0,
    }

    if (crRegex.test(name)) {
      system.cr = parseInt(name.match(crRegex)?.[1] ?? '0')
      name = name.replace(crRegex, '').trim()
    }

    trait
      .getChildren([
        ...this.input.traits.advantages,
        ...this.input.traits.disadvantages,
        ...this.input.traits.perks,
        ...this.input.traits.quirks,
        ...this.input.traits.cultures,
        ...this.input.traits.languages,
      ])
      ?.forEach((child: GCATrait) => this.#importTrait(child, _id))

    const item: Item.CreateData = {
      _id,
      type,
      name,
      system,
    }

    this.items.push(item)
  }

  /* ---------------------------------------- */

  #importSkill(skill: GCATrait, containedBy: string | null = null): void {
    const type = ItemType.Skill
    let name = skill.name || getGame().i18n.localize('TYPES.Item.skill')

    if (skill.nameext) {
      name += ` (${skill.nameext})`
    }

    const [baseSystem, _id] = this.#importItem(skill, containedBy)

    const description = rtfToText(skill.ref?.description ?? '')
    const system: DataModel.CreateData<SkillSchema> = {
      ...baseSystem,
      points: skill.points ?? 0,
      difficulty: skill.type ?? '',
      relativelevel: `${skill.stepoff}${skill.step}`,
      importedLevel: skill.level ?? 0,
      notes: [baseSystem.notes, description].filter(Boolean).join('\n'),
    }

    skill.getChildren(this.input.traits.skills)?.forEach((child: GCATrait) => this.#importSkill(child, _id))

    const item: Item.CreateData = {
      _id,
      type,
      name,
      system,
    }

    this.items.push(item)
  }

  /* ---------------------------------------- */

  #importSpell(spell: GCATrait, containedBy: string | null = null): void {
    const type = ItemType.Spell
    const name = spell.name || getGame().i18n.localize('TYPES.Item.spell')

    let spellClass = ''
    let spellResist = ''

    if (spell.ref?.class?.includes('/')) {
      ;[spellClass, spellResist] = spell.ref.class.split('/')
    } else {
      spellClass = spell.ref?.class ?? ''
    }

    let spellCost = ''
    let spellMaintain = ''

    if (spell.ref?.castingcost?.includes('/')) {
      ;[spellCost, spellMaintain] = spell.ref.castingcost.split('/')
    } else {
      spellCost = spell.ref?.castingcost ?? ''
      spellMaintain = spell.ref?.castingcost ?? ''
    }

    // Trim hidden colleges (those starting with ~)
    const college =
      spell.cat
        ?.split(',')
        .map(collegeName => collegeName.trim())
        .filter(collegeName => !collegeName.startsWith('~'))
        .join(', ') ?? ''

    const [baseSystem, _id] = this.#importItem(spell, containedBy)

    const description = rtfToText(spell.ref?.description ?? '')
    const system: DataModel.CreateData<SpellSchema> = {
      ...baseSystem,
      points: spell.points ?? 0,
      difficulty: spell.type ?? '',
      relativelevel: `${spell.stepoff}${spell.step}`,
      importedLevel: spell.level ?? 0,
      class: spellClass,
      college,
      cost: spellCost,
      maintain: spellMaintain,
      duration: spell.ref?.duration ?? '',
      resist: spellResist,
      casttime: spell.ref?.time ?? '',
      notes: [baseSystem.notes, description].filter(Boolean).join('\n'),
    }

    spell.getChildren(this.input.traits.spells)?.forEach((child: GCATrait) => this.#importSpell(child, _id))

    const item: Item.CreateData = {
      _id,
      type,
      name,
      system,
    }

    this.items.push(item)
  }

  /* ---------------------------------------- */

  #importEquipment(equipment: GCATrait, containedBy: string | null = null): void {
    const type = ItemType.Equipment
    const name = equipment.name || getGame().i18n.localize('TYPES.Item.equipment')

    const [baseSystem, _id] = this.#importItem(equipment, containedBy)

    const legalityclass = equipment.ref?.description?.match(/LC:(\d)/)?.[1] ?? ''

    const description = rtfToText(equipment.ref?.description ?? '')
    const system: DataModel.CreateData<EquipmentSchema> = {
      ...baseSystem,
      count: equipment.count ?? 1,
      weight: parseFloat(equipment.calcs.postformulaweight ?? '0') || 0,
      cost: parseFloat(equipment.calcs.postformulacost ?? '0') || 0,
      location: '',
      _carried: true,
      equipped: true,
      legalityclass,
      techlevel: equipment.tl ?? '',
      categories: equipment.cat,
      uses: 0,
      maxuses: 0,
      notes: [baseSystem.notes, description].filter(Boolean).join('\n'),
    }

    equipment.getChildren(this.input.traits.equipment)?.forEach((child: GCATrait) => this.#importEquipment(child, _id))

    const item: Item.CreateData = {
      _id,
      type,
      name,
      system,
    }

    this.items.push(item)
  }
}

/* ---------------------------------------- */

export { GcaImporter }
