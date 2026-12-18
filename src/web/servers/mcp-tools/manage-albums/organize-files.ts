import { organizeAlbumFiles } from '../../../../lib/albums/organize-files.js'
import {
  MANAGE_ALBUMS_ORGANIZE_FILES_TOOL_NAME,
  manageAlbumsOrganizeFilesInputSchema,
} from '../../../schemas/mcp/manage-albums.js'
import { optionalEntry } from '../../../schemas/request-schemas.js'
import { jsonToolContent, optionalNumberEntry } from '../helpers.js'
import { defineWebMcpTool, type WebMcpToolContext, type WebMcpToolRegistration } from '../types.js'

async function resolveOrganizeSourceOptions(
  context: WebMcpToolContext,
  input: {
    albumDir?: string | undefined
    albumDirs?: string[] | undefined
  },
): Promise<{ sourceDir: string } | { sourceDirs: string[] }> {
  if (input.albumDir !== undefined && input.albumDirs !== undefined) {
    throw new Error('albumDir conflicts with albumDirs')
  }
  if (input.albumDirs !== undefined) {
    return {
      sourceDirs: await Promise.all(input.albumDirs.map((albumDir, index) => context.pathResolver.resolveSource(albumDir, `albumDirs[${String(index)}]`))),
    }
  }
  if (input.albumDir === undefined) {
    throw new Error('albumDir is required when albumDirs is absent')
  }
  return {
    sourceDir: await context.pathResolver.resolveSource(input.albumDir, 'albumDir'),
  }
}

export function createManageAlbumsOrganizeFilesTool(
  context: WebMcpToolContext,
): WebMcpToolRegistration {
  return defineWebMcpTool({
    handler: async (input) => {
      return jsonToolContent(await organizeAlbumFiles({
        destDir: context.pathResolver.destDir,
        ...(await resolveOrganizeSourceOptions(context, input)),
        ...optionalEntry('albumArtStrategy', input.albumArtStrategy),
        ...optionalEntry('albumArtistsStrategy', input.albumArtistsStrategy),
        ...optionalEntry('albumStrategy', input.albumStrategy),
        ...optionalEntry('allowMultipleAlbums', input.allowMultipleAlbums),
        ...optionalEntry('artistFilenameStrategy', input.artistFilenameStrategy),
        ...optionalEntry('clearFields', input.clearFields),
        ...optionalEntry('destinationStrategy', input.destinationStrategy),
        ...optionalEntry('discStrategy', input.discStrategy),
        ...optionalEntry('execute', input.execute),
        ...optionalEntry('ignoreAudioFilesWithoutTracks', input.ignoreAudioFilesWithoutTracks),
        ...optionalEntry('ignoreNonAudioFiles', input.ignoreNonAudioFiles),
        ...optionalNumberEntry('limit', input.limit),
        ...optionalEntry('producerStrategy', input.producerStrategy),
        ...optionalEntry('resetTrack', input.resetTrack),
        ...optionalEntry('setAlbum', input.setAlbum),
        ...optionalEntry('setAlbumArtist', input.setAlbumArtist),
        ...optionalEntry('setArtist', input.setArtist),
        ...optionalEntry('setBarcode', input.setBarcode),
        ...optionalEntry('setCatalogNumber', input.setCatalogNumber),
        ...optionalEntry('setComment', input.setComment),
        ...optionalEntry('setLabel', input.setLabel),
        ...optionalEntry('setMetadataRecords', input.setMetadata),
        ...optionalEntry('swapArtistAlbumartist', input.swapArtistAlbumartist),
        ...optionalEntry('titleFilenameStrategy', input.titleFilenameStrategy),
      }))
    },
    name: MANAGE_ALBUMS_ORGANIZE_FILES_TOOL_NAME,
    options: {
      annotations: {
        readOnlyHint: false,
      },
      description: 'Plan metadata repairs and organize audio plus adjacent album art from manage_albums_list into the configured destination. Set allowMultipleAlbums to organize a source holding more than one album in one call; album art is excluded when several albums resolve.',
      inputSchema: manageAlbumsOrganizeFilesInputSchema,
      title: 'Manage albums organize files',
    },
  })
}
