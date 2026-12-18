# Requirements: Add Release Metadata Fields to Organize Files

## 1. Background

`manage-albums organize-files` repairs tags on destination copies through
`writeAudioTagFix` in `src/lib/albums/audio-tags.ts` (`node-taglib-sharp`) and
re-reads every written copy with `music-metadata` in
`src/lib/albums/audio-tag-verification.ts` before publishing it. Today the
writable set is album, album artists, artists, title, track/disc numbers,
producers, and year. **Release-level tags cannot be written at all:**

- **Label** is read (`summarize-source-dir` reports `label`;
  `artistFilenameStrategy: label` uses it for destination folders) but never
  written. A 2026-11-15 library audit found a Gladiator rip whose `LABEL` is the
  uploader tag `P.M.E.D.I.A` instead of La-La Land Records, and there is no way
  to correct or remove it.
- **Catalog number**, **barcode**, and **comment** are neither reported nor
  writable, so MusicBrainz-sourced values (e.g. `LLLCD 1670`,
  `826924167021`) cannot be recorded.

Two library traps shape the design:

1. `node-taglib-sharp`'s generic `Tag.publisher` writes the FLAC field
   `ORGANIZATION`, which `music-metadata` does not map (its Vorbis mapper reads
   `LABEL`). A naive implementation would write a label that the summary,
   validation, and post-write verification can never see.
2. Catalog number and barcode have no generic `Tag` accessor; they live in raw
   fields (`CATALOGNUMBER`/`BARCODE` Vorbis comments, `TXXX` frames in ID3v2),
   exactly the shape the producers writer already handles per container.

Separately, `docs/album-organization.md` records a deliberate gap: `year` is
written but never verified. This spec closes it.

This spec follows the 2026-08-06 spec `add-year-to-set-metadata` (the
per-record field model across four surfaces) and the 2026-08-07 spec
`fix-id3v23-tag-verification` (container-aware verification).

## 2. Goal

Callers can set four release fields album-wide or per track, clear them
explicitly, see the before/after values in the dry-run plan, and rely on
post-write verification for them and for `year`. Runs that use none of the new
options behave exactly as they do today.

## 3. Scope

### In scope

- New module(s) under `src/lib/albums/` for release-field planning, tag
  writing, and verification (see `design.md` §2).
- `src/lib/albums/` — `audio-tags.ts`, `audio-tag-verification.ts`,
  `metadata-fix-types.ts`, `metadata-fix-options.ts`, `metadata-fix-sources.ts`,
  `metadata-fix-planner.ts`, `organization-planner.ts`,
  `summarize-source-dir.ts`.
- `src/commands/manage-albums/` — `organize-files.ts` options and
  `helpers/set-metadata-records.ts` (plus an extracted helper).
- `src/web/schemas/` — `album-set-metadata.ts`, `request-schemas.ts`,
  `mcp/manage-albums.ts`.
- `src/web/` pass-through wiring — `controllers/manage-albums.controller.ts`,
  `modules/graphql/album.resolver.ts`, `modules/graphql/album.inputs.ts`,
  `modules/graphql/album.rows.ts` (split), `modules/graphql/schema.gql`,
  `servers/mcp-tools/manage-albums/organize-files.ts`.
- Tests under `__tests__/`; docs in `docs/` and
  `.claude/skills/album-organization/SKILL.md`.

### Out of scope

- Any other tag (ISRC, MusicBrainz IDs, genre, original year, lyrics, ASIN,
  media, release country, script/language).
- Multi-valued release fields — each field holds one string.
- Clearing any field other than the four release fields (e.g. no
  `clearFields: ["year"]`).
- Barcode or catalog-number format validation (checksums, digit-only rules).
- New `manage-albums validate` rules; `validate` gains no repair options.
- Filename or path templating from the new fields, except the existing
  `artistFilenameStrategy: label` path (FR-12).
- Audio formats beyond `.flac` and `.mp3`; ID3v1; ID3v2 tags inside FLAC.
- Bruno collection changes, unless an existing assertion breaks.
- `manage-audiobooks` in any form. New dependencies.

## 4. Functional Requirements

- **FR-1 — Field set.** The release fields MUST be exactly `label`,
  `catalogNumber`, `barcode`, and `comment`, each holding a single string. Their
  names MUST be defined once (a shared `as const` tuple) and reused by every
  surface.
- **FR-2 — Album-wide setters.** `organize-files` MUST accept `setLabel`,
  `setCatalogNumber`, `setBarcode`, and `setComment` on every surface: CLI
  `--set-label`, `--set-catalog-number`, `--set-barcode`, `--set-comment`;
  REST body; GraphQL `AlbumOrganizeFilesInput`; MCP
  `manage_albums_organize_files` input. Each applies to every selected track.
- **FR-3 — Per-track fields.** `setMetadata` records MUST accept optional
  `label`, `catalogNumber`, `barcode`, and `comment` on every surface (CLI JSON
  and CSV manifests, REST/MCP Zod record schema, GraphQL
  `AlbumSetMetadataRecordInput`). On the CLI, an empty string (an empty CSV
  cell or JSON `""`) MUST mean "absent", matching the `year` and `sourceIndex`
  precedent.
- **FR-4 — Clear option.** `organize-files` MUST accept `clearFields`, a list of
  release-field names (CLI `--clear-fields <fields...>`; JSON array on REST and
  MCP; `[String!]` on GraphQL). An unknown name MUST be rejected with a
  `UserInputError` listing the valid names. Duplicate names MUST be
  de-duplicated; an empty list MUST be a no-op.
- **FR-5 — Value validation.** Every supplied release value MUST be a string
  that is non-empty after trimming. Whitespace-only values, non-string values
  (e.g. a JSON number barcode), album-wide empty strings, and — on REST,
  GraphQL, and MCP — empty record strings MUST be rejected with a message
  naming the option or record; an album-wide rejection MUST point the caller to
  `clearFields`. Accepted values MUST be written verbatim (not trimmed or
  case-normalized).
- **FR-6 — Precedence.** For each track and field, the effective action MUST be:
  the record's value if its `setMetadata` record supplies the field; otherwise
  the album-wide setter; otherwise a clear if `clearFields` names the field;
  otherwise no change.
- **FR-7 — Conflicts.** Naming a field in `clearFields` while also passing its
  album-wide setter MUST fail with a `UserInputError` before any source file is
  parsed. A record value overriding an album-wide clear is NOT a conflict
  (FR-6).
- **FR-8 — Compatibility.** The new options MUST be accepted together with
  `setMetadata` (they MUST NOT join `validateSetMetadataConflicts`), with every
  `discStrategy` including `concatenate`, with `albumDirs`/`--source-dirs`, and
  with `allowMultipleAlbums`. `assertNoDiscFieldsInRecords` MUST NOT reject
  release fields.
- **FR-9 — Container mapping.** Writes MUST target the fields `music-metadata`
  reads back:

  | Field | FLAC (Vorbis comment) | MP3 (ID3v2.3 / ID3v2.4) |
  | --- | --- | --- |
  | `label` | `LABEL` | `TPUB` |
  | `catalogNumber` | `CATALOGNUMBER` | `TXXX` description `CATALOGNUMBER` |
  | `barcode` | `BARCODE` | `TXXX` description `BARCODE` |
  | `comment` | `COMMENT` | `COMM` with an empty description |

  FLAC writes MUST NOT use the generic `Tag.publisher` accessor. A clear MUST
  remove the mapped field or frame.
- **FR-10 — Isolation.** Setting or clearing a release field MUST NOT change any
  other field or frame, including other `TXXX` frames and `COMM` frames whose
  description is non-empty (e.g. `iTunNORM`).
- **FR-11 — Plan rows.** When and only when a release field is touched, the
  `tagChanges` row MUST emit a before/after pair — `label`/`newLabel`,
  `catalogNumber`/`newCatalogNumber`, `barcode`/`newBarcode`,
  `comment`/`newComment`. The before value is the source value (`''` when
  absent); the after value is the written string, or `''` for a clear.
- **FR-12 — Destination label.** Destination planning with
  `artistFilenameStrategy: label` MUST use the effective label (after FR-6), not
  the source label. A cleared effective label under that strategy MUST surface
  the existing missing-field error.
- **FR-13 — Release verification.** After execution writes a destination copy,
  verification MUST confirm every set release field reads back as the requested
  value and every cleared field reads back absent or empty; a mismatch MUST
  fail with the existing `Metadata was not persisted: <fields>` error naming the
  field.
- **FR-14 — Year verification.** Verification MUST confirm a written `year`
  reads back as `common.year === year` for FLAC, ID3v2.3, and ID3v2.4. The
  "known gap" paragraph in `docs/album-organization.md` MUST be replaced.
- **FR-15 — Summary output.** `summarize-source-dir` rows MUST gain `barcode`,
  `catalogNumber`, and `comment` strings (`''` when absent) on every surface,
  including GraphQL `AlbumSummaryRow`. Existing columns MUST be unchanged.
- **FR-16 — GraphQL.** Decorated classes and `schema.gql` MUST declare the new
  input fields (setters, `clearFields`, record fields) and the eight row fields
  from FR-11 as nullable `String`.
- **FR-17 — Parity.** A run passing none of the new options MUST produce
  byte-identical plan rows, tag fixes, and destinations to the current
  implementation.
- **FR-18 — Documentation.** `docs/organize-files-set-metadata.md`,
  `docs/album-organization.md`, `docs/graphql.md`, `docs/mcp-server.md`, and the
  album-organization skill MUST document the options, record fields,
  precedence, `clearFields`, container mapping, and verification.

## 5. Non-Functional Requirements

- **NFR-1 — Lint after every source code file modification.** After every
  modification of a source code file under `src/` or `__tests__/`, run
  `./node_modules/.bin/eslint <modified-file>` and fix reported issues before
  moving on. Do not use `npm run lint -- <file>` (the script's hardcoded paths
  lint the whole tree). Whole-codebase `npm run lint` is reserved for final
  verification after all TypeScript modifications are complete.
- **NFR-2 — Build.** `npm run build` MUST exit 0.
- **NFR-3 — Tests.** `npm test` MUST exit 0.
- **NFR-4 — No `npx`.** Forbidden in all forms. Use `./node_modules/.bin/<tool>`
  or `npm run <script>`.
- **NFR-5 — File size ≤ 200 lines.** New and modified `.ts` files MUST NOT exceed
  200 lines. Files already over the limit (`src/lib/albums/organize-files.ts`,
  any test suite) MUST NOT grow; add new test files instead. The generated SDL
  `schema.gql` is exempt.
- **NFR-6 — Strict TypeScript.** No `any`, no `@ts-` escapes, no `as` casts on
  tag frames beyond `instanceof` narrowing.
- **NFR-7 — Scope discipline.** `git --no-pager diff --stat
  src/commands/manage-audiobooks src/lib/audiobooks
  src/web/servers/mcp-tools/manage-audiobooks` MUST be empty. Changes under
  `collections/` are allowed only to repair an existing assertion broken by
  FR-15, and MUST be recorded as a task note.
- **NFR-8 — Single source of truth.** REST and MCP MUST keep sharing
  `albumSetMetadataRecordSchema`; release-field names come only from the FR-1
  tuple.
- **NFR-9 — No new dependencies.**

## 6. Acceptance Criteria

1. A dry run with `setLabel: "La-La Land Records"`, `setCatalogNumber:
   "LLLCD 1670"`, `clearFields: ["comment"]` reports `label`/`newLabel`,
   `catalogNumber`/`newCatalogNumber`, and `comment`/`newComment: ""` on every
   row; executing it writes FLAC `LABEL`/`CATALOGNUMBER`, removes `COMMENT`, and
   a follow-up summary shows the new values.
2. The same request on an ID3v2.3 and an ID3v2.4 MP3 writes `TPUB`,
   `TXXX:CATALOGNUMBER`, and removes the empty-description `COMM` frame while an
   `iTunNORM` `COMM` frame survives (FR-10).
3. A record `comment` overrides `setComment`, and a record `label` overrides a
   `clearFields: ["label"]` for that track only (FR-6).
4. `clearFields: ["label"]` with `setLabel` fails before parsing (FR-7);
   `clearFields: ["genre"]`, `setBarcode: " "`, a REST record `label: ""`, and
   a CLI JSON record `"barcode": 826924167021` each fail with a message naming
   the input, while a CLI CSV empty `label` cell is treated as absent (FR-3,
   FR-4, FR-5).
5. `artistFilenameStrategy: label` with `setLabel: "X"` plans `X/<album>/…`;
   with `clearFields: ["label"]` it fails with the missing-field error (FR-12).
6. A simulated non-persisting write of any release field or `year` fails
   verification naming that field (FR-13, FR-14).
7. All four surfaces produce identical `tagChanges` for the same input; runs
   without the new options match pre-change output (FR-17).
8. `npm run lint`, `npm run build`, and `npm test` exit 0; NFR-7's diff is
   empty.
