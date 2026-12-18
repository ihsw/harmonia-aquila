import { UserInputError } from '../errors.js'

import type { MetadataFixJsonOutputRow, MetadataFixOptions, ParsedAlbumSource } from './metadata-fix-types.js'
import { formatMetadataValues } from './organization-plan.js'

/** Release-level tags that organize-files can set album-wide, set per track, or clear (FR-1). */
export const RELEASE_FIELDS = ['barcode', 'catalogNumber', 'comment', 'label'] as const

export type ReleaseField = typeof RELEASE_FIELDS[number]
export type TextTagFix = { kind: 'clear' } | { kind: 'set', value: string }
export type ReleaseValues = Partial<Record<ReleaseField, string>>
export type ReleaseTagFix = Partial<Record<ReleaseField, TextTagFix>>

export const RELEASE_SETTER_OPTIONS = {
  barcode: 'setBarcode',
  catalogNumber: 'setCatalogNumber',
  comment: 'setComment',
  label: 'setLabel',
} as const satisfies Record<ReleaseField, keyof MetadataFixOptions>

const RELEASE_SETTER_FLAGS = {
  barcode: '--set-barcode',
  catalogNumber: '--set-catalog-number',
  comment: '--set-comment',
  label: '--set-label',
} as const satisfies Record<ReleaseField, string>

const NEW_ROW_KEYS = {
  barcode: 'newBarcode',
  catalogNumber: 'newCatalogNumber',
  comment: 'newComment',
  label: 'newLabel',
} as const satisfies Record<ReleaseField, keyof MetadataFixJsonOutputRow>

export type ReleaseRowEntries = Pick<
  MetadataFixJsonOutputRow,
  ReleaseField | typeof NEW_ROW_KEYS[ReleaseField]
>

export function isReleaseField(value: string): value is ReleaseField {
  return (RELEASE_FIELDS as readonly string[]).includes(value)
}

/** Validates `clearFields` names and returns them de-duplicated in canonical order (FR-4). */
export function parseClearFields(values: readonly string[] | undefined): ReleaseField[] {
  if (values === undefined) {
    return []
  }
  const invalid = values.filter(value => !isReleaseField(value))

  if (invalid.length > 0) {
    throw new UserInputError(
      `--clear-fields must contain only: ${RELEASE_FIELDS.join(', ')} (received ${invalid.join(', ')})`,
    )
  }
  return RELEASE_FIELDS.filter(field => values.includes(field))
}

/** Collects album-wide release setters, rejecting empty or whitespace-only values (FR-2, FR-5). */
export function normalizeReleaseSetters(options: MetadataFixOptions): ReleaseValues {
  const setters: ReleaseValues = {}

  for (const field of RELEASE_FIELDS) {
    const value = options[RELEASE_SETTER_OPTIONS[field]]

    if (value === undefined) {
      continue
    }
    if (value.trim() === '') {
      throw new UserInputError(
        `${RELEASE_SETTER_FLAGS[field]} must be non-empty; use --clear-fields ${field} to remove it`,
      )
    }
    setters[field] = value
  }
  return setters
}

/** A field cannot be cleared and set album-wide in the same run (FR-7). */
export function assertReleaseOptionConflicts(setters: ReleaseValues, clearFields: readonly ReleaseField[]): void {
  const conflicts = clearFields.filter(field => setters[field] !== undefined)

  if (conflicts.length > 0) {
    throw new UserInputError(
      conflicts.map(field => `--clear-fields ${field} conflicts with ${RELEASE_SETTER_FLAGS[field]}`).join('; '),
    )
  }
}

/** Typed APIs reject empty record strings that the CLI normalizer treats as absent (FR-5). */
export function assertNoEmptyReleaseValues(records: readonly ReleaseValues[] | undefined): void {
  records?.forEach((record, index) => {
    for (const field of RELEASE_FIELDS) {
      const value = record[field]

      if (value?.trim() === '') {
        throw new UserInputError(`setMetadata record at index ${index.toString()} has an empty ${field} value`)
      }
    }
  })
}

/** Per field: record value, then album-wide setter, then clear, otherwise unchanged (FR-6). */
export function planReleaseFix(
  record: ReleaseValues | undefined,
  setters: ReleaseValues,
  clearFields: readonly ReleaseField[],
): ReleaseTagFix {
  const fix: ReleaseTagFix = {}

  for (const field of RELEASE_FIELDS) {
    const value = record?.[field] ?? setters[field]

    if (value !== undefined) {
      fix[field] = { kind: 'set', value }
    }
    else if (clearFields.includes(field)) {
      fix[field] = { kind: 'clear' }
    }
  }
  return fix
}

function sourceReleaseValue(source: ParsedAlbumSource, field: ReleaseField): string {
  return field === 'label' ? formatMetadataValues(source.labels) : source[field]
}

/** Before/after pairs for touched release fields only; a clear reports `''` (FR-11). */
export function releaseRowEntries(source: ParsedAlbumSource, fix: ReleaseTagFix): ReleaseRowEntries {
  const entries: ReleaseRowEntries = {}

  for (const field of RELEASE_FIELDS) {
    const change = fix[field]

    if (change !== undefined) {
      entries[field] = sourceReleaseValue(source, field)
      entries[NEW_ROW_KEYS[field]] = change.kind === 'set' ? change.value : ''
    }
  }
  return entries
}

/** The label destination planning sees after the fix is applied (FR-12). */
export function effectiveLabels(source: ParsedAlbumSource, fix: ReleaseTagFix): string[] {
  const change = fix.label

  if (change === undefined) {
    return source.labels
  }
  return change.kind === 'set' ? [change.value] : []
}
