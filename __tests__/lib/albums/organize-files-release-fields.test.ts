import { parseFile } from 'music-metadata'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { writeAudioTagFix } from '../../../src/lib/albums/audio-tags.js'
import type { MetadataFixJsonOutputRow } from '../../../src/lib/albums/metadata-fix-types.js'
import { organizeAlbumFiles, type OrganizeFilesJsonOutput } from '../../../src/lib/albums/organize-files.js'
import { createTempDir, createTempFile, makeAudioMetadata, removeTempDir } from '../../test-helpers.js'

vi.mock('music-metadata', () => ({ parseFile: vi.fn() }))
vi.mock('../../../src/lib/albums/audio-tags.js', () => ({ writeAudioTagFix: vi.fn() }))

const RELEASE_ROW_KEYS = [
  'barcode', 'catalogNumber', 'comment', 'label', 'newBarcode', 'newCatalogNumber', 'newComment', 'newLabel',
]

function tagChanges(rows: OrganizeFilesJsonOutput): MetadataFixJsonOutputRow[] {
  return rows.flatMap(row => row.fileType === 'audio' ? [row.tagChanges] : [])
}

function sourceMetadata(title: string, trackNumber: number) {
  return makeAudioMetadata({
    album: 'Gladiator', albumartist: 'Hans Zimmer', artist: 'Hans Zimmer', comment: [{ text: 'Ripped by X' }],
    label: ['P.M.E.D.I.A'], title, track: { no: trackNumber, of: null },
  })
}

describe('organize-files release fields', () => {
  let destDir: string
  let sourceDir: string

  beforeEach(async () => {
    sourceDir = await createTempDir('organize-release-src-')
    destDir = await createTempDir('organize-release-dst-')
    vi.mocked(parseFile).mockReset()
    vi.mocked(writeAudioTagFix).mockReset()
    await createTempFile(sourceDir, '01.flac', 'one')
    await createTempFile(sourceDir, '02.flac', 'two')
    vi.mocked(parseFile).mockImplementation(path => Promise.resolve(path.endsWith('01.flac')
      ? sourceMetadata('One', 1)
      : sourceMetadata('Two', 2)))
  })

  afterEach(async () => {
    await removeTempDir(sourceDir)
    await removeTempDir(destDir)
    vi.restoreAllMocks()
  })

  it('plans album-wide sets and clears as before/after pairs', async () => {
    const rows = await organizeAlbumFiles({
      clearFields: ['comment'], destDir, setCatalogNumber: 'LLLCD 1670', setLabel: 'La-La Land Records', sourceDir,
    })

    const expectedPairs = {
      catalogNumber: '', comment: 'Ripped by X', label: 'P.M.E.D.I.A',
      newCatalogNumber: 'LLLCD 1670', newComment: '', newLabel: 'La-La Land Records',
    }

    expect(tagChanges(rows)).toHaveLength(2)
    for (const changes of tagChanges(rows)) {
      expect(changes).toMatchObject(expectedPairs)
      expect(changes).not.toHaveProperty('newBarcode')
    }
  })

  it('lets a record value override the album-wide setter and an album-wide clear', async () => {
    const records = [
      { album: 'Gladiator', artist: 'Hans Zimmer', comment: 'Track note', filename: '01.flac', label: 'Decca', title: 'One', trackNumber: 1 },
      { album: 'Gladiator', artist: 'Hans Zimmer', filename: '02.flac', title: 'Two', trackNumber: 2 },
    ]

    const rows = await organizeAlbumFiles({
      clearFields: ['label'], destDir, setComment: 'Album note', setMetadataRecords: records, sourceDir,
    })

    expect(tagChanges(rows).map(changes => [changes.newComment, changes.newLabel])).toEqual([
      ['Track note', 'Decca'],
      ['Album note', ''],
    ])
  })

  it('rejects a cleared field that is also set album-wide before reading any source', async () => {
    await expect(organizeAlbumFiles({ clearFields: ['label'], destDir, setLabel: 'X', sourceDir }))
      .rejects.toThrow('--clear-fields label conflicts with --set-label')
    expect(parseFile).not.toHaveBeenCalled()
  })

  it('uses the effective label for label-based destinations', async () => {
    const rows = await organizeAlbumFiles({
      artistFilenameStrategy: 'label', destDir, setLabel: 'La-La Land Records', sourceDir,
    })

    expect(rows.map(row => row.destination)).toEqual([
      'La-La Land Records/Gladiator/01 - One.flac',
      'La-La Land Records/Gladiator/02 - Two.flac',
    ])
  })

  it('surfaces the missing-field error when a label-based destination loses its label', async () => {
    await expect(organizeAlbumFiles({ artistFilenameStrategy: 'label', clearFields: ['label'], destDir, sourceDir }))
      .rejects.toThrow('01.flac is missing required metadata: label')
  })

  it('accepts release options with allowMultipleAlbums', async () => {
    const rows = await organizeAlbumFiles({ allowMultipleAlbums: true, destDir, setBarcode: '0123', sourceDir })

    expect(tagChanges(rows).map(changes => changes.newBarcode)).toEqual(['0123', '0123'])
  })

  it('accepts release options and record fields under concatenate', async () => {
    const secondDir = await createTempDir('organize-release-src2-')

    try {
      await createTempFile(secondDir, '01.flac', 'disc two')
      const rows = await organizeAlbumFiles({
        destDir, discStrategy: 'concatenate', setLabel: 'Decca', sourceDirs: [sourceDir, secondDir],
      })

      expect(tagChanges(rows).map(changes => changes.newLabel))
        .toEqual(['Decca', 'Decca', 'Decca'])
    }
    finally {
      await removeTempDir(secondDir)
    }
  })

  it('leaves rows free of release keys when no release option is used (parity)', async () => {
    const rows = await organizeAlbumFiles({ destDir, sourceDir })

    for (const changes of tagChanges(rows)) {
      expect(Object.keys(changes).filter(key => RELEASE_ROW_KEYS.includes(key))).toEqual([])
    }
    expect(rows.map(row => row.destination)).toEqual(['Hans Zimmer/Gladiator/01 - One.flac', 'Hans Zimmer/Gladiator/02 - Two.flac'])
  })

  it('passes release changes to the tag writer on execute', async () => {
    vi.mocked(parseFile).mockImplementation(path => Promise.resolve(path.startsWith(destDir)
      ? makeAudioMetadata({ label: ['Decca'] })
      : sourceMetadata(path.endsWith('01.flac') ? 'One' : 'Two', path.endsWith('01.flac') ? 1 : 2)))

    await organizeAlbumFiles({ clearFields: ['comment'], destDir, execute: true, setLabel: 'Decca', sourceDir })

    expect(vi.mocked(writeAudioTagFix).mock.calls.map(call => call[1])).toEqual([1, 2].map(() => ({
      comment: { kind: 'clear' },
      label: { kind: 'set', value: 'Decca' },
    })))
  })
})
