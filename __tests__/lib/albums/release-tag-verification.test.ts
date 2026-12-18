import { describe, expect, it } from 'vitest'

import { findUnpersistedTagFields } from '../../../src/lib/albums/audio-tag-verification.js'
import { readReleaseLists, readReleaseValues } from '../../../src/lib/albums/release-tag-values.js'
import { findUnpersistedReleaseFields } from '../../../src/lib/albums/release-tag-verification.js'
import { makeAudioMetadata } from '../../test-helpers.js'

const written = makeAudioMetadata({
  barcode: '826924167021',
  catalognumber: ['LLLCD 1670'],
  comment: [{ descriptor: 'iTunNORM', text: ' 0001' }, { descriptor: '', text: 'Note' }],
  label: ['La-La Land Records'],
  year: 2025,
})

describe('readReleaseLists / readReleaseValues', () => {
  it('ignores descriptor comments and reports empty lists for absent fields', () => {
    expect(readReleaseLists(written.common)).toEqual({
      barcode: ['826924167021'],
      catalogNumber: ['LLLCD 1670'],
      comment: ['Note'],
      label: ['La-La Land Records'],
    })
    expect(readReleaseValues(makeAudioMetadata({ comment: [{ text: '' }] }).common)).toEqual({
      barcode: '', catalogNumber: '', comment: '', label: '',
    })
  })

  it('treats a comment without a descriptor key as the plain comment', () => {
    expect(readReleaseValues(makeAudioMetadata({ comment: [{ text: 'Vorbis note' }] }).common).comment)
      .toBe('Vorbis note')
  })
})

describe('findUnpersistedReleaseFields', () => {
  it('accepts read-backs matching every set field', () => {
    expect(findUnpersistedReleaseFields(written, {
      barcode: { kind: 'set', value: '826924167021' },
      catalogNumber: { kind: 'set', value: 'LLLCD 1670' },
      comment: { kind: 'set', value: 'Note' },
      label: { kind: 'set', value: 'La-La Land Records' },
    })).toEqual([])
  })

  it('names set fields whose read-back differs', () => {
    expect(findUnpersistedReleaseFields(written, {
      catalogNumber: { kind: 'set', value: 'OTHER' },
      label: { kind: 'set', value: 'P.M.E.D.I.A' },
    })).toEqual(['catalogNumber', 'label'])
  })

  it('requires cleared fields to read back absent', () => {
    expect(findUnpersistedReleaseFields(written, { barcode: { kind: 'clear' }, comment: { kind: 'clear' } }))
      .toEqual(['barcode', 'comment'])
    expect(findUnpersistedReleaseFields(makeAudioMetadata({
      comment: [{ descriptor: 'iTunNORM', text: ' 0001' }],
    }), { barcode: { kind: 'clear' }, comment: { kind: 'clear' } })).toEqual([])
  })

  it('rejects a second plain comment that survived a set', () => {
    const metadata = makeAudioMetadata({ comment: [{ descriptor: '', text: 'Note' }, { text: 'Stale' }] })

    expect(findUnpersistedReleaseFields(metadata, { comment: { kind: 'set', value: 'Note' } })).toEqual(['comment'])
  })
})

describe('findUnpersistedTagFields year and release integration', () => {
  it('verifies year when requested and ignores it otherwise', () => {
    expect(findUnpersistedTagFields(written, { year: 2025 })).toEqual([])
    expect(findUnpersistedTagFields(written, { year: 2000 })).toEqual(['year'])
    expect(findUnpersistedTagFields(makeAudioMetadata({}), {})).toEqual([])
  })

  it('appends release mismatches after the core fields', () => {
    expect(findUnpersistedTagFields(written, {
      label: { kind: 'clear' },
      title: 'Missing',
      year: 1999,
    })).toEqual(['title', 'year', 'label'])
  })
})
