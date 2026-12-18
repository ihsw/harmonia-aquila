import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { releaseValuesFromRawRecord } from '../../../../src/commands/manage-albums/helpers/set-metadata-release-fields.js'
import { parseSetMetadataFile } from '../../../../src/commands/manage-albums/helpers/set-metadata.js'
import { createTempDir, createTempFile, removeTempDir } from '../../../test-helpers.js'

const base = { album: 'Album', artist: 'Artist', filename: '01.flac', title: 'One', trackNumber: 1 }

describe('releaseValuesFromRawRecord', () => {
  it('keeps non-empty strings verbatim and treats empty strings as absent', () => {
    expect(releaseValuesFromRawRecord({ barcode: '', catalogNumber: ' CAT 1 ', label: 'Label' }, 'at index 0'))
      .toEqual({ catalogNumber: ' CAT 1 ', label: 'Label' })
  })

  it.each([
    ['barcode', 826924167021],
    ['comment', '   '],
    ['label', null],
    ['catalogNumber', ['CAT']],
  ])('rejects %s value %j with the record context', (field, value) => {
    expect(() => releaseValuesFromRawRecord({ [field]: value }, 'at index 3')).toThrow(
      `Metadata record at index 3 has an invalid ${field} ${JSON.stringify(value)} (expected a non-empty string)`,
    )
  })
})

describe('parseSetMetadataFile release fields', () => {
  let dir: string

  beforeEach(async () => {
    dir = await createTempDir('set-metadata-release-')
  })

  afterEach(async () => {
    await removeTempDir(dir)
  })

  it('reads release fields from a JSON manifest', async () => {
    const path = await createTempFile(dir, 'metadata.json', JSON.stringify([
      { ...base, barcode: '0826924167021', comment: 'Note', label: '' },
    ]))

    await expect(parseSetMetadataFile(path)).resolves.toEqual([{ ...base, barcode: '0826924167021', comment: 'Note' }])
  })

  it('reads release columns from a CSV manifest and treats empty cells as absent', async () => {
    const path = await createTempFile(dir, 'metadata.csv', [
      'filename,artist,album,trackNumber,title,label,catalogNumber,barcode,comment',
      '01.flac,Artist,Album,1,One,La-La Land Records,LLLCD 1670,,',
      '02.flac,Artist,Album,2,Two,,,0826924167021,"Note, with comma"',
    ].join('\n'))

    await expect(parseSetMetadataFile(path)).resolves.toEqual([
      { ...base, catalogNumber: 'LLLCD 1670', label: 'La-La Land Records' },
      { ...base, barcode: '0826924167021', comment: 'Note, with comma', filename: '02.flac', title: 'Two', trackNumber: 2 },
    ])
  })

  it('rejects a numeric JSON barcode that would lose leading zeros', async () => {
    const path = await createTempFile(dir, 'metadata.json', JSON.stringify([{ ...base, barcode: 826924167021 }]))

    await expect(parseSetMetadataFile(path)).rejects.toThrow('has an invalid barcode 826924167021')
  })
})
