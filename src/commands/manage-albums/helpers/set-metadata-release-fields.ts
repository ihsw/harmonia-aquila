import { RELEASE_FIELDS, type ReleaseValues } from '../../../lib/albums/release-fields.js'

import { createSetMetadataError } from './set-metadata-file-parsers.js'

/**
 * Optional release fields on a raw metadata record. Following the `year`/`sourceIndex` precedent,
 * an empty string (an empty CSV cell or JSON `""`) means the field is absent. Non-string values are
 * rejected rather than coerced, because a numeric JSON barcode would silently lose leading zeros.
 */
export function releaseValuesFromRawRecord(rawRecord: Record<string, unknown>, context: string): ReleaseValues {
  const values: ReleaseValues = {}

  for (const field of RELEASE_FIELDS) {
    const rawValue = rawRecord[field]

    if (rawValue === undefined || rawValue === '') {
      continue
    }
    if (typeof rawValue !== 'string' || rawValue.trim() === '') {
      throw createSetMetadataError(
        `Metadata record ${context} has an invalid ${field} ${JSON.stringify(rawValue)} (expected a non-empty string)`,
      )
    }
    values[field] = rawValue
  }
  return values
}
