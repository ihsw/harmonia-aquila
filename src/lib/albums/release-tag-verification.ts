import type { IAudioMetadata } from 'music-metadata'

import { RELEASE_FIELDS, type ReleaseField, type ReleaseTagFix } from './release-fields.js'
import { readReleaseLists } from './release-tag-values.js'

/**
 * Release fields whose read-back differs from the request: a set field must read back as exactly
 * the requested value, and a cleared field must read back absent (FR-13).
 */
export function findUnpersistedReleaseFields(metadata: IAudioMetadata, fix: ReleaseTagFix): ReleaseField[] {
  const lists = readReleaseLists(metadata.common)

  return RELEASE_FIELDS.filter((field) => {
    const change = fix[field]

    if (change === undefined) {
      return false
    }
    const expected = change.kind === 'set' ? [change.value] : []

    return JSON.stringify(lists[field]) !== JSON.stringify(expected)
  })
}
