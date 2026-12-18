import { describe, expect, it } from 'vitest'

import type { ParsedAlbumSource } from '../../../src/lib/albums/metadata-fix-types.js'
import {
  assertNoEmptyReleaseValues,
  assertReleaseOptionConflicts,
  effectiveLabels,
  normalizeReleaseSetters,
  parseClearFields,
  planReleaseFix,
  releaseRowEntries,
} from '../../../src/lib/albums/release-fields.js'
import { UserInputError } from '../../../src/lib/errors.js'

function makeSource(overrides: Partial<ParsedAlbumSource> = {}): ParsedAlbumSource {
  return {
    album: 'Album', albumArtists: [], artist: 'Artist', artists: ['Artist'], barcode: '', catalogNumber: '',
    comment: '', discNumber: null, discTotal: null, filename: '01.flac', grouping: '', labels: [],
    originalAlbum: '', producers: [], sourcePath: '/src/01.flac', subtitle: '', title: 'Title',
    trackNumber: 1, year: null, ...overrides,
  }
}

describe('parseClearFields', () => {
  it('returns an empty list when absent or empty', () => {
    expect(parseClearFields(undefined)).toEqual([])
    expect(parseClearFields([])).toEqual([])
  })

  it('de-duplicates into canonical order', () => {
    expect(parseClearFields(['label', 'comment', 'label'])).toEqual(['comment', 'label'])
  })

  it('rejects unknown names and lists the valid ones', () => {
    expect(() => parseClearFields(['label', 'genre'])).toThrow(new UserInputError(
      '--clear-fields must contain only: barcode, catalogNumber, comment, label (received genre)',
    ))
  })
})

describe('normalizeReleaseSetters', () => {
  it('collects provided setters verbatim', () => {
    expect(normalizeReleaseSetters({ setBarcode: '0123', setLabel: ' Label ' }))
      .toEqual({ barcode: '0123', label: ' Label ' })
  })

  it.each([
    ['setBarcode', '--set-barcode', 'barcode'],
    ['setCatalogNumber', '--set-catalog-number', 'catalogNumber'],
    ['setComment', '--set-comment', 'comment'],
    ['setLabel', '--set-label', 'label'],
  ] as const)('rejects a blank %s and points at clearFields', (option, flag, field) => {
    expect(() => normalizeReleaseSetters({ [option]: '  ' })).toThrow(
      `${flag} must be non-empty; use --clear-fields ${field} to remove it`,
    )
    expect(() => normalizeReleaseSetters({ [option]: '' })).toThrow(UserInputError)
  })
})

describe('assertReleaseOptionConflicts', () => {
  it('rejects a field that is both cleared and set album-wide', () => {
    expect(() => {
      assertReleaseOptionConflicts({ comment: 'x', label: 'y' }, ['comment', 'label'])
    }).toThrow(
      '--clear-fields comment conflicts with --set-comment; --clear-fields label conflicts with --set-label',
    )
  })

  it('allows clearing a different field than the one set', () => {
    expect(() => {
      assertReleaseOptionConflicts({ label: 'y' }, ['comment'])
    }).not.toThrow()
  })
})

describe('assertNoEmptyReleaseValues', () => {
  it('rejects empty or blank record values with the record index', () => {
    expect(() => {
      assertNoEmptyReleaseValues([{ label: 'ok' }, { barcode: '' }])
    }).toThrow(
      'setMetadata record at index 1 has an empty barcode value',
    )
    expect(() => {
      assertNoEmptyReleaseValues([{ comment: ' ' }])
    }).toThrow(UserInputError)
  })

  it('accepts absent records and non-empty values', () => {
    expect(() => {
      assertNoEmptyReleaseValues(undefined)
    }).not.toThrow()
    expect(() => {
      assertNoEmptyReleaseValues([{ label: 'Label' }, {}])
    }).not.toThrow()
  })
})

describe('planReleaseFix', () => {
  it('prefers the record value, then the album-wide setter, then a clear', () => {
    expect(planReleaseFix(
      { comment: 'record comment', label: 'record label' },
      { catalogNumber: 'CAT', comment: 'album comment' },
      ['barcode', 'label'],
    )).toEqual({
      barcode: { kind: 'clear' },
      catalogNumber: { kind: 'set', value: 'CAT' },
      comment: { kind: 'set', value: 'record comment' },
      label: { kind: 'set', value: 'record label' },
    })
  })

  it('leaves untouched fields out of the fix', () => {
    expect(planReleaseFix(undefined, {}, [])).toEqual({})
  })
})

describe('releaseRowEntries', () => {
  it('emits before/after pairs only for touched fields, with an empty string for clears', () => {
    const source = makeSource({ barcode: '999', comment: 'Ripped by X', labels: ['A', 'B'] })

    expect(releaseRowEntries(source, {
      comment: { kind: 'clear' },
      label: { kind: 'set', value: 'La-La Land Records' },
    })).toEqual({ comment: 'Ripped by X', label: 'A; B', newComment: '', newLabel: 'La-La Land Records' })
  })

  it('reports an absent source value as an empty string', () => {
    expect(releaseRowEntries(makeSource(), { catalogNumber: { kind: 'set', value: 'LLLCD 1670' } }))
      .toEqual({ catalogNumber: '', newCatalogNumber: 'LLLCD 1670' })
  })
})

describe('effectiveLabels', () => {
  it('projects set, clear, and untouched labels', () => {
    const source = makeSource({ labels: ['Old'] })

    expect(effectiveLabels(source, { label: { kind: 'set', value: 'New' } })).toEqual(['New'])
    expect(effectiveLabels(source, { label: { kind: 'clear' } })).toEqual([])
    expect(effectiveLabels(source, {})).toEqual(['Old'])
  })
})
