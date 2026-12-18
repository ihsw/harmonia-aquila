/* eslint-disable max-classes-per-file -- Mocked taglib classes must support instanceof checks. */
import type { File } from 'node-taglib-sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { writeReleaseTags } from '../../../src/lib/albums/release-tags.js'

interface MockFrame { description: string, text?: string | string[] }

const { MockCommentsFrame, MockId3v1Tag, MockId3v2Tag, MockUserTextFrame, MockXiphComment } = vi.hoisted(() => {
  class HoistedFrame {
    public text: string | string[] = ''
    public constructor(public description: string) {}
  }
  class HoistedCommentsFrame extends HoistedFrame {
    public static fromDescription(description: string): HoistedCommentsFrame {
      return new HoistedCommentsFrame(description)
    }
  }
  class HoistedUserTextFrame extends HoistedFrame {
    public static fromDescription(description: string): HoistedUserTextFrame {
      return new HoistedUserTextFrame(description)
    }
  }
  class HoistedId3v2Tag {
    public static readonly language = 'XXX'
    public commentFrames: MockFrame[] = []
    public userTextFrames: MockFrame[] = []
    public readonly addFrame = vi.fn()
    public readonly getFramesByClassType = vi.fn((type: string) =>
      type === 'CommentsFrame' ? this.commentFrames : this.userTextFrames)

    public readonly removeFrame = vi.fn()
    public readonly removeFrames = vi.fn()
    public readonly setTextFrame = vi.fn()
  }
  class HoistedId3v1Tag {
    public comment = 'v1'
  }
  class HoistedXiphComment {
    public readonly removeField = vi.fn()
    public readonly setFieldAsStrings = vi.fn()
  }
  return {
    MockCommentsFrame: HoistedCommentsFrame,
    MockId3v1Tag: HoistedId3v1Tag,
    MockId3v2Tag: HoistedId3v2Tag,
    MockUserTextFrame: HoistedUserTextFrame,
    MockXiphComment: HoistedXiphComment,
  }
})

vi.mock('node-taglib-sharp', () => ({
  Id3v1Tag: MockId3v1Tag,
  Id3v2CommentsFrame: MockCommentsFrame,
  Id3v2FrameClassType: { CommentsFrame: 'CommentsFrame', UserTextInformationFrame: 'UserTextInformationFrame' },
  Id3v2FrameIdentifiers: { TPUB: 'TPUB' },
  Id3v2Tag: MockId3v2Tag,
  Id3v2UserTextInformationFrame: MockUserTextFrame,
  TagTypes: { Id3v1: 'Id3v1', Id3v2: 'Id3v2', Xiph: 'Xiph' },
  XiphComment: MockXiphComment,
}))

function makeFile(tags: Record<string, unknown>): { file: File, getTag: ReturnType<typeof vi.fn>, tag: object } {
  const getTag = vi.fn((type: string) => tags[type])
  const tag = {}

  return { file: { getTag, tag } as unknown as File, getTag, tag }
}

describe('writeReleaseTags (FLAC)', () => {
  it('writes explicit Vorbis keys and never the generic publisher accessor', () => {
    const xiph = new MockXiphComment()
    const { file, tag } = makeFile({ Xiph: xiph })

    writeReleaseTags(file, '/music/a.FLAC', {
      barcode: { kind: 'set', value: '0123' },
      catalogNumber: { kind: 'set', value: 'CAT 1' },
      comment: { kind: 'set', value: 'Note' },
      label: { kind: 'set', value: 'Label' },
    })

    expect(xiph.setFieldAsStrings.mock.calls).toEqual([
      ['BARCODE', '0123'], ['CATALOGNUMBER', 'CAT 1'], ['COMMENT', 'Note'], ['LABEL', 'Label'],
    ])
    expect(tag).toEqual({})
  })

  it('removes the mapped keys on clear', () => {
    const xiph = new MockXiphComment()
    const { file } = makeFile({ Xiph: xiph })

    writeReleaseTags(file, '/music/a.flac', { comment: { kind: 'clear' }, label: { kind: 'clear' } })

    expect(xiph.removeField.mock.calls).toEqual([['COMMENT'], ['LABEL']])
    expect(xiph.setFieldAsStrings).not.toHaveBeenCalled()
  })
})

describe('writeReleaseTags (MP3)', () => {
  let id3v2: InstanceType<typeof MockId3v2Tag>
  let id3v1: InstanceType<typeof MockId3v1Tag>

  beforeEach(() => {
    id3v2 = new MockId3v2Tag()
    id3v1 = new MockId3v1Tag()
  })

  it('sets and clears the label through TPUB', () => {
    const { file } = makeFile({ Id3v2: id3v2 })

    writeReleaseTags(file, '/music/a.mp3', { label: { kind: 'set', value: 'Label' } })
    writeReleaseTags(file, '/music/a.mp3', { label: { kind: 'clear' } })

    expect(id3v2.setTextFrame).toHaveBeenCalledWith('TPUB', 'Label')
    expect(id3v2.removeFrames).toHaveBeenCalledWith('TPUB')
  })

  it('replaces case-insensitive TXXX matches with one uppercase frame', () => {
    const stale = { description: 'catalognumber' }
    const other = { description: 'OTHER' }
    id3v2.userTextFrames = [stale, other]
    const { file } = makeFile({ Id3v2: id3v2 })

    writeReleaseTags(file, '/music/a.mp3', { catalogNumber: { kind: 'set', value: 'CAT 2' } })

    expect(id3v2.removeFrame.mock.calls).toEqual([[stale]])
    expect(id3v2.addFrame.mock.calls).toEqual([[expect.objectContaining({ description: 'CATALOGNUMBER', text: ['CAT 2'] })]])
  })

  it('removes a TXXX barcode frame on clear without adding one', () => {
    const barcode = { description: 'BARCODE' }
    id3v2.userTextFrames = [barcode]
    const { file } = makeFile({ Id3v2: id3v2 })

    writeReleaseTags(file, '/music/a.mp3', { barcode: { kind: 'clear' } })

    expect(id3v2.removeFrame.mock.calls).toEqual([[barcode]])
    expect(id3v2.addFrame).not.toHaveBeenCalled()
  })

  it('replaces only descriptor-less comment frames and mirrors ID3v1', () => {
    const normalization = { description: 'iTunNORM' }
    const plain = { description: '' }
    id3v2.commentFrames = [normalization, plain]
    const { file } = makeFile({ Id3v1: id3v1, Id3v2: id3v2 })

    writeReleaseTags(file, '/music/a.mp3', { comment: { kind: 'set', value: 'New' } })

    expect(id3v2.removeFrame.mock.calls).toEqual([[plain]])
    expect(id3v2.addFrame.mock.calls).toEqual([[expect.objectContaining({ description: '', text: 'New' })]])
    expect(id3v1.comment).toBe('New')
  })

  it('clears descriptor-less comments and the ID3v1 comment', () => {
    const plain = { description: '' }
    id3v2.commentFrames = [{ description: 'iTunNORM' }, plain]
    const { file } = makeFile({ Id3v1: id3v1, Id3v2: id3v2 })

    writeReleaseTags(file, '/music/a.mp3', { comment: { kind: 'clear' } })

    expect(id3v2.removeFrame.mock.calls).toEqual([[plain]])
    expect(id3v2.addFrame).not.toHaveBeenCalled()
    expect(id3v1.comment).toBe('')
  })
})

describe('writeReleaseTags (no-op cases)', () => {
  it('does not open any tag when no release field is touched', () => {
    const { file, getTag } = makeFile({})

    writeReleaseTags(file, '/music/a.mp3', {})

    expect(getTag).not.toHaveBeenCalled()
  })

  it('ignores unsupported extensions', () => {
    const { file, getTag } = makeFile({})

    writeReleaseTags(file, '/music/a.ogg', { label: { kind: 'set', value: 'Label' } })

    expect(getTag).not.toHaveBeenCalled()
  })
})
