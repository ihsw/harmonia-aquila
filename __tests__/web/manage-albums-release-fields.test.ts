import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { organizeAlbumFiles } from '../../src/lib/albums/organize-files.js'
import type * as OrganizeModule from '../../src/lib/albums/organize-files.js'
import { summarizeAlbumSourceDir } from '../../src/lib/albums/summarize-source-dir.js'
import { ManageAlbumsController } from '../../src/web/controllers/manage-albums.controller.js'
import { normalizeWebRoots, WebPathResolver, type WebRoots } from '../../src/web/providers/path-resolver.js'
import { createTempDir, removeTempDir } from '../test-helpers.js'

vi.mock('../../src/lib/albums/organize-files.js', () => ({ organizeAlbumFiles: vi.fn() }))
vi.mock('../../src/lib/albums/summarize-source-dir.js', () => ({ summarizeAlbumSourceDir: vi.fn() }))

const record = { album: 'Album', artist: 'Artist', filename: '01.flac', title: 'One', trackNumber: 1 }

function badRequest(message: string): unknown {
  return { response: { error: 'Bad Request', message: expect.stringContaining(message) as unknown, statusCode: 400 } }
}

describe('REST organize-files release fields', () => {
  let controller: ManageAlbumsController
  let roots: WebRoots

  beforeEach(async () => {
    roots = await normalizeWebRoots({
      destDir: await createTempDir('rest-release-dest-'),
      sourceDir: await createTempDir('rest-release-source-'),
    })
    controller = new ManageAlbumsController(new WebPathResolver(roots))
    vi.mocked(organizeAlbumFiles).mockReset()
    vi.mocked(organizeAlbumFiles).mockResolvedValue([])
    vi.mocked(summarizeAlbumSourceDir).mockReset()
  })

  afterEach(async () => {
    await removeTempDir(roots.destDir)
    await removeTempDir(roots.sourceDir)
  })

  it('passes album-wide setters, clearFields, and record fields through', async () => {
    const setMetadata = [{ ...record, comment: 'Note', label: 'Decca' }]

    await controller.organizeFiles({
      clearFields: ['barcode'], setCatalogNumber: 'CAT 1', setComment: 'All', setLabel: 'Label', setMetadata,
    })

    expect(organizeAlbumFiles).toHaveBeenCalledWith({
      clearFields: ['barcode'],
      destDir: roots.destDir,
      setCatalogNumber: 'CAT 1',
      setComment: 'All',
      setLabel: 'Label',
      setMetadataRecords: setMetadata,
      sourceDir: roots.sourceDir,
    })
  })

  it.each([
    ['an empty record label', { setMetadata: [{ ...record, label: '' }] }, 'must be a non-empty string'],
    ['a non-array clearFields', { clearFields: 'label' }, 'clearFields must be a string array'],
    ['a non-string setter', { setBarcode: 123 }, 'setBarcode must be a string'],
  ])('rejects %s with HTTP 400 before organizing', async (_label, body, message) => {
    await expect(controller.organizeFiles(body)).rejects.toMatchObject(badRequest(message))
    expect(organizeAlbumFiles).not.toHaveBeenCalled()
  })

  it.each([
    [{ clearFields: ['genre'] }, '--clear-fields must contain only'],
    [{ clearFields: ['label'], setLabel: 'X' }, '--clear-fields label conflicts with --set-label'],
    [{ setBarcode: ' ' }, '--set-barcode must be non-empty'],
  ])('maps normalizer failures for %j to HTTP 400', async (body, message) => {
    const actual = await vi.importActual<typeof OrganizeModule>('../../src/lib/albums/organize-files.js')
    vi.mocked(organizeAlbumFiles).mockImplementation(actual.organizeAlbumFiles)

    await expect(controller.organizeFiles(body)).rejects.toMatchObject(badRequest(message))
  })

  it('carries the release summary columns through', async () => {
    const row = { barcode: '0826924167021', catalogNumber: 'LLLCD 1670', comment: 'Note', filename: 'a.flac' }
    vi.mocked(summarizeAlbumSourceDir).mockResolvedValue([{ ...row } as never])

    await expect(controller.summarizeSourceDir({ dirName: '.' })).resolves.toEqual([row])
  })
})
