import { UserInputError } from '../errors.js'

import type {
  AlbumArtistsStrategy,
  AlbumArtStrategy,
  AlbumStrategy,
  DestinationStrategy,
  DiscStrategy,
  MetadataFixOptions,
  NormalizedMetadataFixOptions,
  ProducerStrategy,
} from './metadata-fix-types.js'
import { assertReleaseOptionConflicts, normalizeReleaseSetters, parseClearFields } from './release-fields.js'

function parseDestinationStrategy(value: string | undefined): DestinationStrategy {
  const strategy = value ?? 'error'

  if (strategy !== 'error' && strategy !== 'ignore' && strategy !== 'overwrite') {
    throw new UserInputError('--destination-strategy must be one of: error, ignore, overwrite')
  }
  return strategy
}

function parseAlbumArtistsStrategy(value: string | undefined): AlbumArtistsStrategy {
  const strategy = value ?? 'no change'

  if (strategy !== 'no change' && strategy !== 'aggregate' && strategy !== 'blank') {
    throw new UserInputError('--album-artists-strategy must be one of: no change, aggregate, blank')
  }
  return strategy
}

function parseAlbumStrategy(value: string | undefined): AlbumStrategy {
  const strategy = value ?? 'no change'

  if (strategy !== 'no change' && strategy !== 'grouping' && strategy !== 'originalalbum') {
    throw new UserInputError('--album-strategy must be one of: no change, grouping, originalalbum')
  }
  return strategy
}

function parseDiscStrategy(value: string | undefined): DiscStrategy {
  const strategy = value ?? 'no change'

  if (strategy !== 'concatenate' && strategy !== 'no change' && strategy !== 'infer') {
    throw new UserInputError('--disc-strategy must be one of: no change, infer, concatenate')
  }
  return strategy
}

export function parseAlbumArtStrategy(value: string | undefined): AlbumArtStrategy | undefined {
  if (value === undefined) {
    return undefined
  }
  if (value !== 'first' && value !== 'last' && value !== 'neither') {
    throw new UserInputError('--album-art-strategy must be one of: first, last, neither')
  }
  return value
}

function parseProducerStrategy(value: string | undefined): ProducerStrategy {
  const strategy = value ?? 'no change'

  if (!['no change', 'blank', 'aggregate', 'copy-from-album-artists'].includes(strategy)) {
    throw new UserInputError(
      '--producer-strategy must be one of: no change, blank, aggregate, copy-from-album-artists',
    )
  }
  return strategy as ProducerStrategy
}

function validateOptionConflicts(options: NormalizedMetadataFixOptions): void {
  if (options.swapArtistAlbumartist && options.albumArtistsStrategy !== 'no change') {
    throw new UserInputError('--swap-artist-albumartist conflicts with --album-artists-strategy')
  }
  if (options.setAlbumArtist !== undefined && options.albumArtistsStrategy !== 'no change') {
    throw new UserInputError('--set-album-artist conflicts with --album-artists-strategy')
  }
  if (options.setAlbumArtist !== undefined && options.swapArtistAlbumartist) {
    throw new UserInputError('--set-album-artist conflicts with --swap-artist-albumartist')
  }
  if (options.setArtist !== undefined && options.swapArtistAlbumartist) {
    throw new UserInputError('--set-artist conflicts with --swap-artist-albumartist')
  }
  if (options.setAlbum !== undefined && options.albumStrategy !== 'no change') {
    throw new UserInputError('--set-album conflicts with --album-strategy')
  }
  if (options.discStrategy === 'infer' && options.resetTrack) {
    throw new UserInputError('--disc-strategy infer conflicts with --reset-track')
  }
  assertReleaseOptionConflicts(options.releaseSetters, options.clearFields)
  validateSetMetadataConflicts(options)
}

function validateSetMetadataConflicts(options: NormalizedMetadataFixOptions): void {
  if (options.setMetadata !== undefined && options.setMetadataRecords !== undefined) {
    throw new UserInputError('--set-metadata conflicts with inline setMetadata records')
  }
  if (options.setMetadata === undefined && options.setMetadataRecords === undefined) {
    return
  }
  const conflicts = [
    options.setArtist === undefined ? undefined : '--set-artist',
    options.setAlbum === undefined ? undefined : '--set-album',
    options.albumStrategy === 'no change' ? undefined : '--album-strategy',
    options.resetTrack ? '--reset-track' : undefined,
    options.swapArtistAlbumartist ? '--swap-artist-albumartist' : undefined,
  ].filter((value): value is string => value !== undefined)

  if (conflicts.length > 0) {
    throw new UserInputError(`--set-metadata conflicts with ${conflicts.join(', ')}`)
  }
}

export function normalizeMetadataFixOptions(options: MetadataFixOptions): NormalizedMetadataFixOptions {
  const normalized: NormalizedMetadataFixOptions = {
    albumArtistsStrategy: parseAlbumArtistsStrategy(options.albumArtistsStrategy),
    albumStrategy: parseAlbumStrategy(options.albumStrategy),
    clearFields: parseClearFields(options.clearFields),
    destinationStrategy: parseDestinationStrategy(options.destinationStrategy),
    discStrategy: parseDiscStrategy(options.discStrategy),
    producerStrategy: parseProducerStrategy(options.producerStrategy),
    releaseSetters: normalizeReleaseSetters(options),
    resetTrack: options.resetTrack === true,
    setAlbum: options.setAlbum,
    setAlbumArtist: options.setAlbumArtist,
    setArtist: options.setArtist,
    setMetadata: options.setMetadata,
    setMetadataRecords: options.setMetadataRecords,
    swapArtistAlbumartist: options.swapArtistAlbumartist === true,
  }

  validateOptionConflicts(normalized)
  return normalized
}
