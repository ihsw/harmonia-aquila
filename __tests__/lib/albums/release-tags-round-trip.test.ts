import { parseFile } from 'music-metadata'
import {
  Id3v1Tag,
  Id3v2Tag,
  Id3v2UserTextInformationFrame,
  File as TaglibFile,
  TagTypes,
  XiphComment,
} from 'node-taglib-sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { verifyTagFix } from '../../../src/lib/albums/audio-tag-verification.js'
import { type AudioTagFix, writeAudioTagFix } from '../../../src/lib/albums/audio-tags.js'
import { readReleaseLists } from '../../../src/lib/albums/release-tag-values.js'
import { AUDIO_FIXTURE_KINDS, seedMp3CommentFrames, writeAudioFixture } from '../../audio-fixtures.js'
import { createTempDir, removeTempDir } from '../../test-helpers.js'

const setAll: AudioTagFix = {
  barcode: { kind: 'set', value: '826924167021' },
  catalogNumber: { kind: 'set', value: 'LLLCD 1670' },
  comment: { kind: 'set', value: 'Remastered 25th anniversary edition' },
  label: { kind: 'set', value: 'La-La Land Records' },
}
const clearAll: AudioTagFix = {
  barcode: { kind: 'clear' },
  catalogNumber: { kind: 'clear' },
  comment: { kind: 'clear' },
  label: { kind: 'clear' },
}

function editTaglibFile(path: string, edit: (audioFile: TaglibFile) => void): void {
  const audioFile = TaglibFile.createFromPath(path)

  try {
    edit(audioFile)
    audioFile.save()
  }
  finally {
    audioFile.dispose()
  }
}

async function nativeIds(path: string): Promise<string[]> {
  const metadata = await parseFile(path)

  return Object.values(metadata.native).flat().map(tag => tag.id)
}

describe('release tags round-trip through node-taglib-sharp and music-metadata', () => {
  let dir: string

  beforeEach(async () => {
    dir = await createTempDir('release-tags-')
  })

  afterEach(async () => {
    await removeTempDir(dir)
  })

  it.each(AUDIO_FIXTURE_KINDS)('sets then clears every release field on %s', async (kind) => {
    const path = await writeAudioFixture(dir, kind)

    writeAudioTagFix(path, setAll)
    await expect(verifyTagFix(path, setAll)).resolves.toBeUndefined()
    expect(readReleaseLists((await parseFile(path)).common)).toEqual({
      barcode: ['826924167021'],
      catalogNumber: ['LLLCD 1670'],
      comment: ['Remastered 25th anniversary edition'],
      label: ['La-La Land Records'],
    })

    writeAudioTagFix(path, clearAll)
    await expect(verifyTagFix(path, clearAll)).resolves.toBeUndefined()
    expect(readReleaseLists((await parseFile(path)).common)).toEqual({
      barcode: [], catalogNumber: [], comment: [], label: [],
    })
  })

  it('writes the FLAC label to LABEL and never to ORGANIZATION', async () => {
    const path = await writeAudioFixture(dir, 'flac')

    writeAudioTagFix(path, { label: { kind: 'set', value: 'Walt Disney Records' } })

    const ids = await nativeIds(path)
    expect(ids).toContain('LABEL')
    expect(ids).not.toContain('ORGANIZATION')
  })

  it.each(['id3v2.3', 'id3v2.4'] as const)('keeps descriptor comment frames on %s', async (kind) => {
    const path = await writeAudioFixture(dir, kind)

    seedMp3CommentFrames(path, 'old comment')
    writeAudioTagFix(path, { comment: { kind: 'set', value: 'new comment' } })
    const afterSet = (await parseFile(path)).common.comment ?? []
    expect(afterSet.map(comment => [comment.descriptor, comment.text])).toEqual(expect.arrayContaining([
      ['iTunNORM', ' 00000001 00000002'],
      ['', 'new comment'],
    ]))
    expect(afterSet.filter(comment => comment.descriptor === '')).toHaveLength(1)

    writeAudioTagFix(path, { comment: { kind: 'clear' } })
    const afterClear = (await parseFile(path)).common.comment ?? []
    expect(afterClear.map(comment => comment.descriptor)).toEqual(['iTunNORM'])
  })

  it('clears an ID3v1-only comment that music-metadata would otherwise fall back to', async () => {
    const path = await writeAudioFixture(dir, 'id3v2.4')

    editTaglibFile(path, (audioFile) => {
      const id3v1Tag = audioFile.getTag(TagTypes.Id3v1, true)
      if (!(id3v1Tag instanceof Id3v1Tag)) {
        throw new TypeError('expected an ID3v1 tag')
      }
      id3v1Tag.comment = 'v1 comment'
    })
    expect(readReleaseLists((await parseFile(path)).common).comment).toEqual(['v1 comment'])

    writeAudioTagFix(path, { comment: { kind: 'clear' } })
    await expect(verifyTagFix(path, { comment: { kind: 'clear' } })).resolves.toBeUndefined()
  })

  it.each(['id3v2.3', 'id3v2.4'] as const)('replaces a differently-cased TXXX frame on %s', async (kind) => {
    const path = await writeAudioFixture(dir, kind)

    editTaglibFile(path, (audioFile) => {
      const id3v2Tag = audioFile.getTag(TagTypes.Id3v2, true)
      if (!(id3v2Tag instanceof Id3v2Tag)) {
        throw new TypeError('expected an ID3v2 tag')
      }
      const frame = Id3v2UserTextInformationFrame.fromDescription('catalognumber')
      frame.text = ['OLD 1']
      id3v2Tag.addFrame(frame)
    })
    writeAudioTagFix(path, { catalogNumber: { kind: 'set', value: 'NEW 2' } })

    expect((await nativeIds(path)).filter(id => id.toUpperCase() === 'TXXX:CATALOGNUMBER'))
      .toEqual(['TXXX:CATALOGNUMBER'])
    expect((await parseFile(path)).common.catalognumber).toEqual(['NEW 2'])
  })

  it.each(['id3v2.3', 'id3v2.4'] as const)('keeps a slash inside the label on %s', async (kind) => {
    const path = await writeAudioFixture(dir, kind)
    const fix: AudioTagFix = { label: { kind: 'set', value: 'Warner Bros./Warner Sunset' } }

    writeAudioTagFix(path, fix)
    await expect(verifyTagFix(path, fix)).resolves.toBeUndefined()
  })

  it.each(AUDIO_FIXTURE_KINDS)('verifies a written year on %s', async (kind) => {
    const path = await writeAudioFixture(dir, kind)

    writeAudioTagFix(path, { year: 1993 })
    await expect(verifyTagFix(path, { year: 1993 })).resolves.toBeUndefined()
    await expect(verifyTagFix(path, { year: 2001 })).rejects.toThrow('Metadata was not persisted: year')
  })

  it('verifies a year written over a full FLAC DATE', async () => {
    const path = await writeAudioFixture(dir, 'flac')

    editTaglibFile(path, (audioFile) => {
      const xiphComment = audioFile.getTag(TagTypes.Xiph, true)
      if (!(xiphComment instanceof XiphComment)) {
        throw new TypeError('expected a Xiph comment')
      }
      xiphComment.setFieldAsStrings('DATE', '2010-07-09')
    })
    writeAudioTagFix(path, { year: 2010 })
    await expect(verifyTagFix(path, { year: 2010 })).resolves.toBeUndefined()
  })
})
