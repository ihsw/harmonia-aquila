import { readFile } from 'node:fs/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { organizeAlbumFiles } from '../../../src/lib/albums/organize-files.js'
import { UserInputError } from '../../../src/lib/errors.js'
import { AlbumResolver } from '../../../src/web/modules/graphql/album.resolver.js'
import { WebPathResolver, type WebRoots } from '../../../src/web/providers/path-resolver.js'
import { createTempDir, removeTempDir } from '../../test-helpers.js'

vi.mock('../../../src/lib/albums/organize-files.js', () => ({ organizeAlbumFiles: vi.fn() }))

const record = { album: 'Album', artist: 'Artist', filename: 'track.flac', title: 'Title', trackNumber: 1 }

async function readCompleteSchema(): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const schema = await readFile('src/web/modules/graphql/schema.gql', 'utf8')

    if (schema.includes('type Mutation')) {
      return schema
    }
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  return readFile('src/web/modules/graphql/schema.gql', 'utf8')
}

describe('GraphQL album release fields', () => {
  let resolver: AlbumResolver
  let roots: WebRoots

  beforeEach(async () => {
    roots = {
      destDir: await createTempDir('graphql-release-dest-'),
      sourceDir: await createTempDir('graphql-release-source-'),
    }
    resolver = new AlbumResolver(new WebPathResolver(roots))
    vi.mocked(organizeAlbumFiles).mockReset()
    vi.mocked(organizeAlbumFiles).mockResolvedValue([])
  })

  afterEach(async () => {
    await removeTempDir(roots.destDir)
    await removeTempDir(roots.sourceDir)
  })

  it('publishes the release inputs and rows in generated SDL', async () => {
    const schema = await readCompleteSchema()

    expect(schema).toMatch(/input AlbumOrganizeFilesInput \{[^}]*clearFields: \[String!\]/s)
    expect(schema).toMatch(/input AlbumOrganizeFilesInput \{[^}]*setBarcode: String[^}]*setCatalogNumber: String[^}]*setComment: String[^}]*setLabel: String/s)
    expect(schema).toMatch(/input AlbumSetMetadataRecordInput \{[^}]*barcode: String[^}]*catalogNumber: String[^}]*comment: String[^}]*label: String/s)
    expect(schema).toMatch(/type AlbumMetadataChangesRow \{[^}]*newBarcode: String[^}]*newCatalogNumber: String[^}]*newComment: String[^}]*newLabel: String/s)
    expect(schema).toMatch(/type AlbumSummaryRow \{[^}]*barcode: String![^}]*catalogNumber: String![^}]*comment: String!/s)
  })

  it('maps release setters, clearFields, and record fields to organize options', async () => {
    const setMetadata = [{ ...record, comment: 'Note', label: 'Decca' }]

    await resolver.albumOrganizeFiles({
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

  it('returns release change pairs inside tagChanges', async () => {
    const row = {
      action: 'would copy', album: 'Album', artistFilename: 'Artist', artistFilenameStrategy: 'artist',
      destination: 'Artist/Album/01 - Title.flac', discNumber: '', discTotal: '', fileType: 'audio',
      filename: 'track.flac', tagChanges: {
        album: 'Album', artist: 'Artist', label: 'P.M.E.D.I.A', newLabel: 'La-La Land Records', title: 'Title',
      },
      titleFilename: 'Title', titleFilenameStrategy: 'title', trackNumber: '01',
    } as const
    vi.mocked(organizeAlbumFiles).mockResolvedValue([row])

    await expect(resolver.albumOrganizeFiles({ setLabel: 'La-La Land Records' })).resolves.toEqual([row])
  })

  it.each([
    [{ ...record, label: '' }, 'setMetadata record at index 0 has an empty label value'],
    [{ ...record, comment: '  ' }, 'setMetadata record at index 0 has an empty comment value'],
  ])('rejects empty record release values before organizing', async (badRecord, message) => {
    await expect(resolver.albumOrganizeFiles({ setMetadata: [badRecord] })).rejects.toThrow(new UserInputError(message))
    expect(organizeAlbumFiles).not.toHaveBeenCalled()
  })
})
