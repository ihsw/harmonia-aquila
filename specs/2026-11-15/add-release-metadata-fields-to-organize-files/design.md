# Design: Add Release Metadata Fields to Organize Files

> Scope reminder: only `src/commands/manage-albums/`, `src/lib/albums/`, the
> album paths under `src/web/`, `__tests__/`, `docs/`, and the
> album-organization skill. No audiobook edits (NFR-7), no new dependencies
> (NFR-9), no `npx` (NFR-4). Testing detail lives in
> [design-testing.md](design-testing.md).

## 1. Overview

Four release fields enter through three input channels — album-wide setters,
per-record `setMetadata` fields, and `clearFields` — converge on one
`ReleaseTagFix` per track (FR-6), and leave through three consumers: the tag
writer, the plan row, and destination planning (label only, FR-12).
Post-write verification then reads them back, together with `year` (FR-13,
FR-14).

The model mirrors existing code deliberately:

- `TextTagFix = { kind: 'clear' } | { kind: 'set', value: string }` mirrors
  `NumericTagFix`, because these fields — unlike `year` — can be cleared.
- Container-specific raw writes mirror `writeProducers` (Xiph field vs ID3v2
  frame), because two of the four fields have no generic `Tag` accessor and the
  generic `Tag.publisher` writes the wrong FLAC field (`requirements.md` §1).
- Value and name validation happens once, in `normalizeMetadataFixOptions`
  (album-wide) and the record normalizers (per-record), so every surface reports
  the same `UserInputError` text (REST 400, GraphQL `BAD_USER_INPUT`, MCP tool
  error, CLI `command.error`).

## 2. File layout

### New files

```
src/lib/albums/release-fields.ts             (~110 LOC — tuple, types, option parsing, precedence, row entries)
src/lib/albums/release-tag-values.ts         (~40 LOC — read release values/lists from music-metadata common)
src/lib/albums/release-tags.ts               (~90 LOC — Xiph + ID3v2 writers)
src/lib/albums/release-tag-verification.ts  (~40 LOC — read-back comparison)
src/commands/manage-albums/helpers/set-metadata-release-fields.ts  (~45 LOC — CLI record field validation)
src/web/modules/graphql/album-metadata-changes.row.ts              (~85 LOC — split from album.rows.ts)
```

### Modified files

| File | Change |
| --- | --- |
| `src/lib/albums/metadata-fix-types.ts` | options, normalized options, source, effective, row fields |
| `src/lib/albums/metadata-fix-options.ts` | normalize setters + `clearFields`; call conflict check |
| `src/lib/albums/metadata-fix-sources.ts` | read `barcode`, `catalogNumber`, `comment` |
| `src/lib/albums/metadata-fix-planner.ts` | merge `planReleaseFix` into `tagFix`, row, effective labels |
| `src/lib/albums/organization-planner.ts` | `fix.source.labels` → `fix.effective.labels` (2 sites) |
| `src/lib/albums/audio-tags.ts` | `AudioTagFix` release keys; call `writeReleaseTags` |
| `src/lib/albums/audio-tag-verification.ts` | add `year` check; append release check |
| `src/lib/albums/summarize-source-dir.ts` | three new row columns |
| `src/commands/manage-albums/organize-files.ts` | five new options + `CliOrganizeOptions` |
| `src/commands/manage-albums/helpers/set-metadata-records.ts` | record type + call extracted helper |
| `src/web/schemas/album-set-metadata.ts` | four optional record fields |
| `src/web/schemas/request-schemas.ts` | REST body setters + `clearFields` |
| `src/web/schemas/mcp/manage-albums.ts` | MCP input setters + `clearFields` |
| `src/web/controllers/manage-albums.controller.ts` | pass-through via `optionalEntry` |
| `src/web/modules/graphql/album.inputs.ts` | input fields + record fields |
| `src/web/modules/graphql/album.resolver.ts` | pass-through |
| `src/web/modules/graphql/album.rows.ts` | import split row; summary columns |
| `src/web/modules/graphql/schema.gql` | SDL for all of the above |
| `src/web/servers/mcp-tools/manage-albums/organize-files.ts` | pass-through |

### Files explicitly NOT modified

- `src/lib/albums/organize-files.ts` (207 lines, over NFR-5) — options flow
  through `OrganizeFilesOptions = MetadataFixOptions & …` untouched.
- `src/lib/albums/concatenate-set-metadata.ts` — `assertNoDiscFieldsInRecords`
  stays disc-only (FR-8).
- `src/lib/albums/organize-files-execution.ts` — already calls
  `writeAudioTagFix` then `verifyTagFix` on the temporary copy.
- `src/lib/albums/validate.ts`, `album-art-planner.ts`, `disc-metadata.ts`.
- `set-metadata-file-parsers.ts` — optional CSV columns already flow through.

## 3. Release-field model (`release-fields.ts`)

```ts
export const RELEASE_FIELDS = ['barcode', 'catalogNumber', 'comment', 'label'] as const
export type ReleaseField = typeof RELEASE_FIELDS[number]
export type TextTagFix = { kind: 'clear' } | { kind: 'set', value: string }
export type ReleaseValues = Partial<Record<ReleaseField, string>>
export type ReleaseTagFix = Partial<Record<ReleaseField, TextTagFix>>

export const RELEASE_SETTER_OPTIONS = {
  barcode: 'setBarcode', catalogNumber: 'setCatalogNumber',
  comment: 'setComment', label: 'setLabel',
} as const satisfies Record<ReleaseField, string>

export function parseClearFields(values: string[] | undefined): ReleaseField[]
export function normalizeReleaseSetters(options: MetadataFixOptions): ReleaseValues
export function assertReleaseOptionConflicts(setters: ReleaseValues, clear: ReleaseField[]): void
export function planReleaseFix(record: ReleaseValues | undefined, setters: ReleaseValues,
  clear: ReleaseField[]): ReleaseTagFix
export function releaseRowEntries(source: ParsedAlbumSource, fix: ReleaseTagFix): ReleaseRowEntries
```

`AudioTagFix` gains flat optional keys `barcode`, `catalogNumber`, `comment`,
`label` (each `TextTagFix`), so `verifyTagFix`'s `Object.keys(fix).length === 0`
short-circuit keeps working and a release-only fix still verifies.

Precedence (FR-6), per field:

```ts
const value = record?.[field] ?? setters[field]
if (value !== undefined) fix[field] = { kind: 'set', value }
else if (clear.includes(field)) fix[field] = { kind: 'clear' }
```

`parseClearFields` rejects unknown names with
`--clear-fields must contain only: barcode, catalogNumber, comment, label`,
then de-duplicates (FR-4). `normalizeReleaseSetters` rejects whitespace-only
setters with `--set-label must be non-empty; use --clear-fields label to remove
it` (FR-5). `assertReleaseOptionConflicts` throws
`--clear-fields label conflicts with --set-label` (FR-7). All three run inside
`normalizeMetadataFixOptions`, which executes before any source is parsed.

`NormalizedMetadataFixOptions` gains `clearFields: ReleaseField[]` and
`releaseSetters: ReleaseValues`; `MetadataFixOptions` gains the four raw
setters plus `clearFields?: string[]`.

## 4. Input surfaces

| Surface | Album-wide setters | `clearFields` | Record fields |
| --- | --- | --- | --- |
| CLI | `--set-label <label>` etc. | `--clear-fields <fields...>` (commander variadic) | `set-metadata-release-fields.ts` |
| REST | `optionalString(...)` in `organizeFilesBodySchema` | `z.array(z.string()).optional()` | shared Zod record schema |
| MCP | `z.string().optional()` | `z.array(z.string()).optional()` | shared Zod record schema (NFR-8) |
| GraphQL | `@Field(() => String, { nullable: true })` | `@Field(() => [String], { nullable: true })` | `AlbumSetMetadataRecordInput` |

Web schemas stay deliberately loose on names and emptiness for setters and
`clearFields`; the central normalizer owns those messages (§3). The Zod record
schema adds `nonEmptyString.optional()` for each record field, which rejects
`''` and whitespace on REST and MCP.

CLI records follow the `year`/`sourceIndex` precedent: `''` (empty CSV cell or
JSON `""`) means absent. `set-metadata-release-fields.ts` rejects non-string
values — a JSON barcode typed as a number would lose leading zeros — and
whitespace-only strings:

```ts
export function releaseValuesFromRawRecord(raw: Record<string, unknown>, context: string): ReleaseValues {
  const values: ReleaseValues = {}
  for (const field of RELEASE_FIELDS) {
    const value = raw[field]
    if (value === undefined || value === '') continue
    if (typeof value !== 'string' || value.trim() === '') {
      throw createSetMetadataError(`Metadata record ${context} has an invalid ${field} ${JSON.stringify(value)} (expected a non-empty string)`)
    }
    values[field] = value
  }
  return values
}
```

The GraphQL resolver's record path MUST be traced (task 1.4): if it bypasses
both the Zod schema and `normalizeSetMetadataRecords`, add the same check there.

## 5. Planning

`planSource` in `metadata-fix-planner.ts` (189 lines) gains three lines — the
`planReleaseFix` call, a `...release` spread into `tagFix`, and a
`...releaseRowEntries(source, release)` spread into the row. All logic lives in
`release-fields.ts` so the planner stays ≤ 200 lines (NFR-5).

`EffectiveAlbumMetadata` gains `labels: string[]`, projected as
`set → [value]`, `clear → []`, otherwise `source.labels`.
`organization-planner.ts` passes `fix.effective.labels` to `getArtistFilename`
at both call sites. A cleared label then flows into the existing
`missingFields` check (FR-12). Untouched labels give identical destinations
(FR-17).

Row entries (FR-11), emitted only for touched fields:

```json
{ "label": "P.M.E.D.I.A", "newLabel": "La-La Land Records",
  "catalogNumber": "", "newCatalogNumber": "LLLCD 1670",
  "comment": "Ripped by X", "newComment": "" }
```

Before values come from `ParsedAlbumSource`, which gains `barcode`,
`catalogNumber`, and `comment` strings read by `readReleaseValues` (§7);
`labels` already exists, and the row uses `formatMetadataValues(source.labels)`.

## 6. Tag writing (`release-tags.ts`)

`writeAudioTagFix` calls `writeReleaseTags(audioFile, filePath, tagFix)`
immediately before `audioFile.save()`.

```ts
const XIPH_FIELDS = { barcode: 'BARCODE', catalogNumber: 'CATALOGNUMBER',
  comment: 'COMMENT', label: 'LABEL' } as const satisfies Record<ReleaseField, string>
const ID3V2_USER_TEXT = { barcode: 'BARCODE', catalogNumber: 'CATALOGNUMBER' } as const

function writeXiphRelease(xiph: XiphComment, field: ReleaseField, change: TextTagFix): void {
  if (change.kind === 'set') xiph.setFieldAsStrings(XIPH_FIELDS[field], change.value)
  else xiph.removeField(XIPH_FIELDS[field])
}
```

ID3v2 per field:

| Field | Set | Clear |
| --- | --- | --- |
| `label` | `id3v2Tag.setTextFrame(Id3v2FrameIdentifiers.TPUB, value)` | `id3v2Tag.removeFrames(Id3v2FrameIdentifiers.TPUB)` |
| `catalogNumber`, `barcode` | remove case-insensitive `TXXX` matches, then `fromDescription(desc)` with `text = [value]` + `addFrame` | remove case-insensitive `TXXX` matches |
| `comment` | remove descriptor-less `CommentsFrame`s, add one `fromDescription('')` frame; mirror into an existing ID3v1 tag | remove descriptor-less `CommentsFrame`s; clear an existing ID3v1 comment |

Rules:

- The generic `audioFile.tag.publisher` and `audioFile.tag.comment` MUST NOT
  be used for FLAC; Xiph keys are explicit (FR-9).
- New `TXXX` frames use the uppercase description `music-metadata` maps
  (`TXXX:CATALOGNUMBER`, `TXXX:BARCODE`).
- `Id3v2Tag.comment` MUST NOT be used: clearing it calls `removeFrames(COMM)`
  and deletes `iTunNORM`-style frames too (pre-flight 1.5). Direct
  `CommentsFrame` handling keeps them (FR-10). The ID3v1 mirror matters because
  `music-metadata` falls back to an ID3v1 comment when ID3v2 has none.
- `TXXX` updates remove every case-insensitive match, then add one uppercase
  frame, so duplicates cannot survive.
- Writes happen only on the temporary destination copy, as today.

## 7. Reading and verification

`release-tag-values.ts` exports:

```ts
export function readReleaseLists(common: ICommonTagsResult): Record<ReleaseField, string[]>
// label → common.label ?? [], catalogNumber → common.catalognumber ?? [],
// barcode → common.barcode ? [common.barcode] : [],
// comment → texts of common.comment entries whose descriptor is '' or undefined
export function readReleaseValues(common: ICommonTagsResult): Record<ReleaseField, string>
// first entry of each list, '' when empty
```

`metadata-fix-sources.ts` and `summarize-source-dir.ts` use
`readReleaseValues`; the summary keeps its existing `label` column (first
label) and gains `barcode`, `catalogNumber`, and `comment` (FR-15).

`release-tag-verification.ts` exports
`findUnpersistedReleaseFields(metadata, fix): ReleaseField[]`. For each touched
field it compares `readReleaseLists(...)[field]` with `[value]` (set) or `[]`
(clear). `findUnpersistedTagFields` appends these names and adds
`['year', fix.year === undefined || common.year === fix.year]` (FR-14). The
error text stays `Metadata was not persisted: <fields> (requested …)` (FR-13).

## 8. GraphQL

`AlbumMetadataChangesRow` moves from `album.rows.ts` (197 lines) into
`album-metadata-changes.row.ts`, gaining eight nullable `String` fields;
`AlbumOrganizeFilesRow` imports it. `AlbumSummaryRow` gains `barcode`,
`catalogNumber`, and `comment` as non-null `String` (always present, `''` when
absent). `AlbumOrganizeFilesInput` gains the setters and `clearFields`;
`AlbumSetMetadataRecordInput` gains the four record fields. `schema.gql` is
updated to match the decorated classes (FR-16).

## 9. Risk table

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| FLAC label written to `ORGANIZATION` via `Tag.publisher` | Medium | FR-9 table; round-trip test asserts `common.label` |
| `TXXX` description case mismatch leaves the value unreadable or duplicated | Medium | Case-insensitive lookup, uppercase writes; round-trip test |
| `Id3v2Tag.comment` clobbers `iTunNORM`/descriptor `COMM` frames | Medium | FR-10 round-trip test; fallback to direct `CommentsFrame` handling |
| `year` verification false rejection (why the gap existed) | Medium | Compare the integer `common.year` only; round-trips on FLAC full `DATE`, ID3v2.3 `TYER`, ID3v2.4 `TDRC` |
| Synthetic audio fixtures rejected by taglib or music-metadata | Medium | Pre-flight proof-of-concept (task 1.3); fallback in `design-testing.md` §2 |
| `album.rows.ts` / `set-metadata-records.ts` exceed 200 lines | High | Planned extractions (§2) |
| GraphQL record path skips validation, accepting `''` | Medium | Task 1.4 traces it before assuming |
| JSON barcode sent as a number loses leading zeros | Medium | Non-string values rejected (§4) |
| Summary additions break exact-shape assertions | Low | Update suites; Bruno has no summary-shape assertions on these keys |
| `allowMultipleAlbums` applies one label across distinct albums | Low | Documented; per-record values cover mixed runs |

## 10. Verification

After every source code file edit: `./node_modules/.bin/eslint <modified-file>`
(NFR-1).

At the end of the spec:

1. `npm run lint` — must exit 0
2. `npm run build` — must exit 0
3. `npm test` — must exit 0
4. `git --no-pager diff --stat src/commands/manage-audiobooks src/lib/audiobooks src/web/servers/mcp-tools/manage-audiobooks`
   — must be empty
5. `wc -l` on every new and modified `.ts` file — each ≤ 200, except
   `src/lib/albums/organize-files.ts`, which must be unchanged

## 11. Open decisions (defaults chosen; flip before implementation if wanted)

1. **Record beats album-wide clear.** Default: a record value overrides
   `clearFields` for that track. Alternative: reject the combination.
2. **Clear representation.** Default: `newX: ''`. Alternatives: `null`, or a
   `clearedFields: string[]` row entry.
3. **FLAC label clear scope.** Default: remove `LABEL` only (what
   `music-metadata` can verify). Alternative: also remove `ORGANIZATION` and
   `PUBLISHER`, which other players may read.
4. **No barcode/catalog format checks.** Default: any non-empty string.
5. **Comment scope.** Default: only the descriptor-less comment.
6. **Non-string JSON values.** Default: reject. Alternative: coerce numbers to
   strings.
