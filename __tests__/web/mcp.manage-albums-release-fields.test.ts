import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { organizeAlbumFiles } from '../../src/lib/albums/organize-files.js'
import type * as OrganizeModule from '../../src/lib/albums/organize-files.js'
import { MANAGE_ALBUMS_ORGANIZE_FILES_TOOL_NAME } from '../../src/web/schemas/mcp/manage-albums.js'

import { callMcpTool, closeWebMcpTestApp, createWebMcpTestApp, getToolText, listMcpTools, type WebMcpTestApp } from './mcp-test-helpers.js'

vi.mock('../../src/lib/albums/organize-files.js', () => ({ organizeAlbumFiles: vi.fn() }))

const record = { album: 'Album', artist: 'Artist', filename: 'track.flac', title: 'Title', trackNumber: 1 }

describe('web MCP organize release fields', () => {
  let testApp: WebMcpTestApp | undefined

  beforeEach(async () => {
    testApp = await createWebMcpTestApp()
    vi.mocked(organizeAlbumFiles).mockReset()
    vi.mocked(organizeAlbumFiles).mockResolvedValue([])
  })

  afterEach(async () => {
    await closeWebMcpTestApp(testApp)
    testApp = undefined
  })

  it('advertises the release inputs in the tool schema', async () => {
    const { tools } = await listMcpTools(requireTestApp())
    const properties = tools.find(tool => tool.name === MANAGE_ALBUMS_ORGANIZE_FILES_TOOL_NAME)?.inputSchema.properties

    expect(properties).toMatchObject({
      clearFields: { items: { type: 'string' }, type: 'array' },
      setBarcode: { type: 'string' },
      setCatalogNumber: { type: 'string' },
      setComment: { type: 'string' },
      setLabel: { type: 'string' },
      setMetadata: { items: { properties: { barcode: { type: 'string' }, label: { type: 'string' } } } },
    })
  })

  it('maps release inputs and record fields to organize options', async () => {
    const setMetadata = [{ ...record, catalogNumber: 'CAT 2', label: 'Decca' }]

    await callTool({ albumDir: 'music/', clearFields: ['comment'], setBarcode: '0123', setLabel: 'Label', setMetadata })

    expect(organizeAlbumFiles).toHaveBeenCalledWith({
      clearFields: ['comment'],
      destDir: requireTestApp().destDir,
      setBarcode: '0123',
      setLabel: 'Label',
      setMetadataRecords: setMetadata,
      sourceDir: `${requireTestApp().sourceDir}/music`,
    })
  })

  it.each([
    ['an empty record label', { setMetadata: [{ ...record, label: '' }] }],
    ['a numeric record barcode', { setMetadata: [{ ...record, barcode: 826924167021 }] }],
    ['a non-array clearFields', { clearFields: 'label' }],
  ])('rejects %s through the shared schema', async (_label, extra) => {
    const response = await callTool({ albumDir: 'music/', ...extra })

    expect(getToolText(response)).toContain('Invalid arguments')
    expect(organizeAlbumFiles).not.toHaveBeenCalled()
  })

  it('returns normalizer failures as tool error content', async () => {
    const actual = await vi.importActual<typeof OrganizeModule>('../../src/lib/albums/organize-files.js')
    vi.mocked(organizeAlbumFiles).mockImplementation(actual.organizeAlbumFiles)

    const response = await callTool({ albumDir: 'music/', clearFields: ['label'], setLabel: 'X' })

    expect(getToolText(response)).toContain('--clear-fields label conflicts with --set-label')
  })

  function callTool(toolArguments: Record<string, unknown>) {
    return callMcpTool(requireTestApp(), MANAGE_ALBUMS_ORGANIZE_FILES_TOOL_NAME, toolArguments)
  }

  function requireTestApp(): WebMcpTestApp {
    if (testApp === undefined) {
      throw new Error('Expected test app to be initialized')
    }
    return testApp
  }
})
