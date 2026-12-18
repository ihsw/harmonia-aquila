import { Id3v2CommentsFrame, Id3v2Tag, File as TaglibFile, TagTypes } from 'node-taglib-sharp'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const FLAC_STREAMINFO_LENGTH = 34
const MPEG_FRAME_HEADER = Buffer.from([0xFF, 0xFB, 0x90, 0x64])
const MPEG_FRAME_LENGTH = 417
const MPEG_FRAME_COUNT = 8

function uint24(value: number): Buffer {
  const bytes = Buffer.alloc(3)

  bytes.writeUIntBE(value, 0, 3)
  return bytes
}

function uint32LittleEndian(value: number): Buffer {
  const bytes = Buffer.alloc(4)

  bytes.writeUInt32LE(value)
  return bytes
}

function uint32BigEndian(value: number): Buffer {
  const bytes = Buffer.alloc(4)

  bytes.writeUInt32BE(value)
  return bytes
}

/** ID3v2 sizes store seven bits per byte, most significant group first. */
function syncsafe(value: number): Buffer {
  return Buffer.from([3, 2, 1, 0].map(group => Math.floor(value / (128 ** group)) % 128))
}

function streamInfo(): Buffer {
  const header = Buffer.alloc(10)
  const packed = Buffer.alloc(8)

  header.writeUInt16BE(4096, 0)
  header.writeUInt16BE(4096, 2)
  // 20-bit sample rate, 3-bit (channels - 1), 5-bit (bits per sample - 1), 36-bit total samples (zero).
  packed.writeBigUInt64BE((44_100n * (2n ** 44n)) + (1n * (2n ** 41n)) + (15n * (2n ** 36n)))
  return Buffer.concat([header, packed, Buffer.alloc(16)])
}

/** Builds a sample-free FLAC stream: `fLaC`, STREAMINFO, and an empty VORBIS_COMMENT block flagged last. */
export function buildFlacBytes(): Buffer {
  const vendor = Buffer.from('harmonia-aquila-tests')
  const vorbisComment = Buffer.concat([uint32LittleEndian(vendor.length), vendor, uint32LittleEndian(0)])

  return Buffer.concat([
    Buffer.from('fLaC'),
    Buffer.from([0x00]),
    uint24(FLAC_STREAMINFO_LENGTH),
    streamInfo(),
    Buffer.from([0x84]),
    uint24(vorbisComment.length),
    vorbisComment,
  ])
}

function id3v2TitleFrame(majorVersion: 3 | 4, title: string): Buffer {
  const data = Buffer.concat([Buffer.from([0x00]), Buffer.from(title, 'latin1')])
  const size = majorVersion === 4 ? syncsafe(data.length) : uint32BigEndian(data.length)

  return Buffer.concat([Buffer.from('TIT2'), size, Buffer.alloc(2), data])
}

/** Builds an MP3 holding an ID3v2.<majorVersion> tag with one TIT2 frame and a few silent MPEG-1 Layer III frames. */
export function buildMp3Bytes(majorVersion: 3 | 4): Buffer {
  const frames = id3v2TitleFrame(majorVersion, 'Fixture')
  const mpegFrame = Buffer.concat([MPEG_FRAME_HEADER, Buffer.alloc(MPEG_FRAME_LENGTH - MPEG_FRAME_HEADER.length)])

  return Buffer.concat([
    Buffer.from('ID3'),
    Buffer.from([majorVersion, 0x00, 0x00]),
    syncsafe(frames.length),
    frames,
    ...Array.from({ length: MPEG_FRAME_COUNT }, () => mpegFrame),
  ])
}

export type AudioFixtureKind = 'flac' | 'id3v2.3' | 'id3v2.4'

export const AUDIO_FIXTURE_KINDS: AudioFixtureKind[] = ['flac', 'id3v2.3', 'id3v2.4']

export async function writeAudioFixture(dir: string, kind: AudioFixtureKind, name?: string): Promise<string> {
  const extension = kind === 'flac' ? 'flac' : 'mp3'
  const filePath = join(dir, name ?? `${kind}.${extension}`)
  const bytes = kind === 'flac' ? buildFlacBytes() : buildMp3Bytes(kind === 'id3v2.3' ? 3 : 4)

  await writeFile(filePath, bytes)
  return filePath
}

/** Adds an `iTunNORM`-described COMM frame and a descriptor-less COMM frame to an MP3 fixture. */
export function seedMp3CommentFrames(filePath: string, plainComment: string): void {
  const audioFile = TaglibFile.createFromPath(filePath)

  try {
    const id3v2Tag = audioFile.getTag(TagTypes.Id3v2, true)

    if (!(id3v2Tag instanceof Id3v2Tag)) {
      throw new TypeError(`Fixture ${filePath} has no ID3v2 tag`)
    }
    const normalization = Id3v2CommentsFrame.fromDescription('iTunNORM', 'eng')

    normalization.text = ' 00000001 00000002'
    id3v2Tag.addFrame(normalization)
    id3v2Tag.comment = plainComment
    audioFile.save()
  }
  finally {
    audioFile.dispose()
  }
}
