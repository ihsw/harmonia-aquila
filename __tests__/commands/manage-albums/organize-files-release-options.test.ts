import { Command } from 'commander'
import { parseFile } from 'music-metadata'
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { type OrganizeFilesJsonOutput, registerOrganizeFilesCommand } from '../../../src/commands/manage-albums/organize-files.js'
import { createTempDir, createTempFile, makeAudioMetadata, removeTempDir } from '../../test-helpers.js'

vi.mock('music-metadata', () => ({ parseFile: vi.fn() }))

function makeProgram(): Command {
  const program = new Command()

  registerOrganizeFilesCommand(program)
  return program
}

describe('organize-files release options', () => {
  let sourceDir: string
  let destDir: string
  let infoSpy: Mock
  let stderrSpy: Mock

  beforeEach(async () => {
    sourceDir = await createTempDir('organize-release-cli-src-')
    destDir = await createTempDir('organize-release-cli-dst-')
    infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    vi.spyOn(console, 'table').mockImplementation(() => undefined)
    stderrSpy = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
    vi.mocked(parseFile).mockReset()
    await createTempFile(sourceDir, 'track01.flac')
    vi.mocked(parseFile).mockResolvedValue(makeAudioMetadata({
      album: 'Album', artist: 'Artist', comment: [{ text: 'Old' }], title: 'One', track: { no: 1, of: null },
    }))
  })

  afterEach(async () => {
    await removeTempDir(sourceDir)
    await removeTempDir(destDir)
    vi.restoreAllMocks()
  })

  it('maps the setter flags and variadic --clear-fields into the plan', async () => {
    await makeProgram().parseAsync([
      'node', 's', 'organize-files', '--source-dir', sourceDir, '--dest-dir', destDir,
      '--set-label', 'La-La Land Records', '--set-catalog-number', 'LLLCD 1670', '--set-barcode', '0826924167021',
      '--clear-fields', 'comment', 'comment', '--format', 'json',
    ])

    const rows = JSON.parse(String(infoSpy.mock.calls[0]?.[0])) as OrganizeFilesJsonOutput
    const audioRow = rows.find(row => row.fileType === 'audio')

    expect(audioRow?.tagChanges).toMatchObject({
      comment: 'Old', newBarcode: '0826924167021', newCatalogNumber: 'LLLCD 1670', newComment: '',
      newLabel: 'La-La Land Records',
    })
  })

  it.each([
    [['--clear-fields', 'genre'], '--clear-fields must contain only: barcode, catalogNumber, comment, label'],
    [['--set-comment', ' '], '--set-comment must be non-empty; use --clear-fields comment to remove it'],
    [['--set-label', 'X', '--clear-fields', 'label'], '--clear-fields label conflicts with --set-label'],
  ])('reports %j through command.error', async (extraArgs, message) => {
    vi.spyOn(process, 'exit').mockImplementation((): never => {
      throw new Error('exit')
    })

    await expect(makeProgram().parseAsync([
      'node', 's', 'organize-files', '--source-dir', sourceDir, '--dest-dir', destDir, ...extraArgs,
    ])).rejects.toThrow('exit')
    expect(stderrSpy.mock.calls.map(call => String(call[0])).join('')).toContain(message)
  })
})
