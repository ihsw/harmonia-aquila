import {
  type File,
  Id3v1Tag,
  Id3v2CommentsFrame,
  Id3v2FrameClassType,
  Id3v2FrameIdentifiers,
  Id3v2Tag,
  Id3v2UserTextInformationFrame,
  TagTypes,
  XiphComment,
} from 'node-taglib-sharp'
import { extname } from 'node:path'

import { RELEASE_FIELDS, type ReleaseField, type ReleaseTagFix, type TextTagFix } from './release-fields.js'

/**
 * Vorbis comment keys `music-metadata` maps back to each release field. The generic
 * `Tag.publisher` accessor is deliberately avoided: it writes `ORGANIZATION`, which
 * `music-metadata` never reads as the label (FR-9).
 */
const XIPH_FIELDS = {
  barcode: 'BARCODE',
  catalogNumber: 'CATALOGNUMBER',
  comment: 'COMMENT',
  label: 'LABEL',
} as const satisfies Record<ReleaseField, string>

/** `TXXX` descriptions `music-metadata` maps to `common.barcode` / `common.catalognumber`. */
const ID3V2_USER_TEXT_DESCRIPTIONS = {
  barcode: 'BARCODE',
  catalogNumber: 'CATALOGNUMBER',
} as const

type ReleaseChange = readonly [ReleaseField, TextTagFix]

function releaseChanges(fix: ReleaseTagFix): ReleaseChange[] {
  return RELEASE_FIELDS.flatMap((field) => {
    const change = fix[field]

    return change === undefined ? [] : [[field, change] as const]
  })
}

function changeValue(change: TextTagFix): string | undefined {
  return change.kind === 'set' ? change.value : undefined
}

function writeXiphReleaseTags(audioFile: File, changes: ReleaseChange[]): void {
  const xiphComment = audioFile.getTag(TagTypes.Xiph, true)

  if (!(xiphComment instanceof XiphComment)) {
    return
  }
  for (const [field, change] of changes) {
    if (change.kind === 'set') {
      xiphComment.setFieldAsStrings(XIPH_FIELDS[field], change.value)
    }
    else {
      xiphComment.removeField(XIPH_FIELDS[field])
    }
  }
}

function writeLabelFrame(id3v2Tag: Id3v2Tag, value: string | undefined): void {
  const publisherFrame = Id3v2FrameIdentifiers.TPUB

  if (publisherFrame === undefined) {
    throw new Error('node-taglib-sharp does not expose the ID3v2 TPUB frame identifier')
  }
  if (value === undefined) {
    id3v2Tag.removeFrames(publisherFrame)
    return
  }
  id3v2Tag.setTextFrame(publisherFrame, value)
}

/** Removes every case-insensitive match first so a stale or differently-cased frame cannot survive. */
function writeUserTextFrame(id3v2Tag: Id3v2Tag, description: string, value: string | undefined): void {
  const matches = id3v2Tag
    .getFramesByClassType<Id3v2UserTextInformationFrame>(Id3v2FrameClassType.UserTextInformationFrame)
    .filter(frame => frame.description.toUpperCase() === description)

  for (const frame of matches) {
    id3v2Tag.removeFrame(frame)
  }
  if (value !== undefined) {
    const frame = Id3v2UserTextInformationFrame.fromDescription(description)

    frame.text = [value]
    id3v2Tag.addFrame(frame)
  }
}

/**
 * `Id3v2Tag.comment` is not used: clearing it removes every `COMM` frame, including
 * descriptor frames such as `iTunNORM` (FR-10). Only descriptor-less frames are replaced. An
 * existing ID3v1 comment is mirrored because `music-metadata` falls back to it when ID3v2 has
 * no comment frame at all.
 */
function writeCommentFrames(audioFile: File, id3v2Tag: Id3v2Tag, value: string | undefined): void {
  const plainFrames = id3v2Tag
    .getFramesByClassType<Id3v2CommentsFrame>(Id3v2FrameClassType.CommentsFrame)
    .filter(frame => frame.description === '')

  for (const frame of plainFrames) {
    id3v2Tag.removeFrame(frame)
  }
  if (value !== undefined) {
    const frame = Id3v2CommentsFrame.fromDescription('', Id3v2Tag.language)

    frame.text = value
    id3v2Tag.addFrame(frame)
  }
  const id3v1Tag = audioFile.getTag(TagTypes.Id3v1, false)

  if (id3v1Tag instanceof Id3v1Tag) {
    id3v1Tag.comment = value ?? ''
  }
}

function writeId3v2ReleaseTags(audioFile: File, changes: ReleaseChange[]): void {
  const id3v2Tag = audioFile.getTag(TagTypes.Id3v2, true)

  if (!(id3v2Tag instanceof Id3v2Tag)) {
    return
  }
  for (const [field, change] of changes) {
    const value = changeValue(change)

    if (field === 'label') {
      writeLabelFrame(id3v2Tag, value)
    }
    else if (field === 'comment') {
      writeCommentFrames(audioFile, id3v2Tag, value)
    }
    else {
      writeUserTextFrame(id3v2Tag, ID3V2_USER_TEXT_DESCRIPTIONS[field], value)
    }
  }
}

/** Applies set/clear release changes to an open taglib file; the caller saves it. */
export function writeReleaseTags(audioFile: File, filePath: string, fix: ReleaseTagFix): void {
  const changes = releaseChanges(fix)

  if (changes.length === 0) {
    return
  }
  const extension = extname(filePath).toLowerCase()

  if (extension === '.flac') {
    writeXiphReleaseTags(audioFile, changes)
    return
  }
  if (extension === '.mp3') {
    writeId3v2ReleaseTags(audioFile, changes)
  }
}
