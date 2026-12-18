import type { ICommonTagsResult } from 'music-metadata'

import type { ReleaseField } from './release-fields.js'

type CommonComment = NonNullable<ICommonTagsResult['comment']>[number]

/**
 * Comments carrying a descriptor (iTunes `iTunNORM`, `iTunPGAP`, …) are machine data, not the
 * user-facing comment, so only descriptor-less entries count as the release comment.
 */
function plainCommentTexts(comments: CommonComment[] | undefined): string[] {
  return (comments ?? [])
    .filter(comment => comment.descriptor === undefined || comment.descriptor === '')
    .flatMap(comment => comment.text === undefined || comment.text === '' ? [] : [comment.text])
}

/** Every value `music-metadata` exposes for each release field; empty when the field is absent. */
export function readReleaseLists(common: ICommonTagsResult): Record<ReleaseField, string[]> {
  return {
    barcode: common.barcode === undefined || common.barcode === '' ? [] : [common.barcode],
    catalogNumber: common.catalognumber ?? [],
    comment: plainCommentTexts(common.comment),
    label: common.label ?? [],
  }
}

/** The first value of each release field, or `''` when absent (summary and plan-row display). */
export function readReleaseValues(common: ICommonTagsResult): Record<ReleaseField, string> {
  const lists = readReleaseLists(common)

  return {
    barcode: lists.barcode[0] ?? '',
    catalogNumber: lists.catalogNumber[0] ?? '',
    comment: lists.comment[0] ?? '',
    label: lists.label[0] ?? '',
  }
}
