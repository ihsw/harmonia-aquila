# Tasks: Add Release Metadata Fields to Organize Files

> ## Hard constraints (re-read before starting)
>
> - **DO NOT START** any task below until the user explicitly directs you to.
>   This file is delivered as a plan, not as a work order.
> - **No `npx`** in any form (no `--no-install`, no one-off vitest/tsc runs).
>   Any command line containing `npx` is a violation. Use
>   `./node_modules/.bin/<tool>` or `npm run <script>` exclusively (NFR-4).
> - **Scope:** only `src/commands/manage-albums/`, `src/lib/albums/`, the album
>   paths under `src/web/`, `__tests__/`, `docs/`, and
>   `.claude/skills/album-organization/SKILL.md`. No audiobook edits (NFR-7).
>   `collections/` only to repair a broken assertion, with a note. No new
>   dependencies (NFR-9). If a bug surfaces outside scope, STOP and report it.
> - After **every** source code file modification, run
>   `./node_modules/.bin/eslint <modified-file>` and fix reported issues before
>   moving on (NFR-1). Lint only the file just modified; never
>   `npm run lint -- <file>`.
> - Run whole-codebase `npm run lint` only in Phase 9, after all TypeScript
>   modifications are complete — **including not using it as a pre-flight
>   baseline**.
> - Keep every new or modified `.ts` file ≤ 200 lines; do not grow files already
>   over the limit (NFR-5). The typecheck script is `npm run build`.
> - Mark the matching `- [x]` checkbox **immediately** when each task is
>   finished, so progress is resumable.

## Phase 1 — Pre-flight

### 1.1 Baseline

- [x] Do **not** run whole-codebase `npm run lint` here.
- [x] Run `npm test`; record the test-file and test counts below.
- [x] Run `git status`; confirm the tree is clean apart from this spec folder.

### 1.2 File-size audit

- [x] Run `wc -l` on every file in `design.md` §2 "Modified files" and record
      counts. Confirm `album.rows.ts` and `set-metadata-records.ts` need the
      planned extractions and that the planner has room for three lines.

### 1.3 Audio fixture proof-of-concept

- [x] Write `__tests__/audio-fixtures.ts` per `design-testing.md` §2 (lint it).
- [x] In a throwaway test, prove `File.createFromPath` → set `tag.title` →
      `save()` → `parseFile` round-trips on the FLAC, ID3v2.3, and ID3v2.4
      fixtures. Delete the throwaway test afterwards.
- [x] Record the outcome below; if either library rejects a fixture, switch to
      the committed-fixture fallback and record how the fixtures were produced.

### 1.4 Trace validation paths

- [x] Trace the GraphQL `setMetadata` path in `album.resolver.ts`: does it pass
      through the Zod record schema, `normalizeSetMetadataRecords`, or neither?
      Record the answer; it decides where `''` record values are rejected.
- [x] Check whether `optionalString` in `request-schemas.ts` accepts `''` (so
      the central normalizer's FR-5 message is what REST callers see).
- [x] Confirm `normalizeMetadataFixOptions` runs before `parseAlbumSources` in
      `organizeAlbumFiles` (FR-7 "before any source file is parsed").

### 1.5 Library API checks

- [x] Confirm `UserTextInformationFrame.findUserTextInformationFrame` returns
      `undefined` when no frame matches, and that `Id3v2Tag.comment` setter
      targets only the empty-description `COMM` frame (read
      `node_modules/node-taglib-sharp/dist/id3v2/`). Record findings.

> Pre-flight notes:
> - **1.1 baseline:** 69 test files, 445 tests, all passing. Tree clean apart
>   from this spec folder and a pre-existing, unrelated `package-lock.json`
>   modification (left untouched).
> - **1.2 sizes:** `album.rows.ts` 197 and `set-metadata-records.ts` 183 need the
>   planned extractions; `metadata-fix-planner.ts` 189 has room for ~10 lines;
>   `organize-files.ts` 207 stays untouched.
> - **1.3 fixtures:** synthetic FLAC, ID3v2.3, and ID3v2.4 files round-trip
>   through `File.createFromPath`/`save()` and `parseFile`; taglib preserves the
>   ID3v2 major version. **Synthetic approach kept; no committed fixtures.** Saving
>   an MP3 through taglib also adds an ID3v1 tag.
> - **1.4 GraphQL:** the resolver passes `input.setMetadata` straight to
>   `organizeAlbumFiles`, where `readSetMetadata` runs the CLI's
>   `normalizeSetMetadataRecords` (no Zod). REST and MCP inline records go
>   through the same normalizer after Zod. Decision: the normalizer keeps the CLI
>   rule (`''` = absent), and the GraphQL resolver adds a targeted
>   `assertNoEmptyReleaseValues` check so GraphQL rejects `''` like REST/MCP.
> - **1.4 REST:** `optionalString` accepts `''`, so the central FR-5 message is
>   what REST callers see. `normalizeMetadataFixOptions` runs first in
>   `organizeAlbumFiles`, before `readSetMetadata` and `parseAlbumSources`.
> - **1.5 taglib:** `findUserTextInformationFrame` is `Array.find`, so it returns
>   `undefined` on no match and supports case-insensitive comparison.
>   **`Id3v2Tag.comment = ''/undefined` calls `removeFrames(COMM)` and deletes
>   every comment frame, including `iTunNORM`.** The writer therefore handles
>   `COMM` frames directly: remove descriptor-less frames, then add one fresh
>   frame on set. Because `music-metadata` falls back to an ID3v1 comment when
>   ID3v2 has none, the writer also mirrors set/clear into an existing ID3v1
>   tag's comment. The same remove-all-then-add rule applies to `TXXX` frames
>   matched case-insensitively.

## Phase 2 — Core model

### 2.1 `release-fields.ts`

- [x] Create `src/lib/albums/release-fields.ts` with `RELEASE_FIELDS`,
      `ReleaseField`, `TextTagFix`, `ReleaseValues`, `ReleaseTagFix`, and
      `RELEASE_SETTER_OPTIONS` (FR-1, `design.md` §3).
- [x] Add `parseClearFields`, `normalizeReleaseSetters`, and
      `assertReleaseOptionConflicts` with the exact messages in §3 (FR-4, FR-5,
      FR-7).
- [x] Add `planReleaseFix` (FR-6) and `releaseRowEntries` (FR-11).

### 2.2 Types

- [x] `metadata-fix-types.ts`: add the four setters and `clearFields?:
      string[]` to `MetadataFixOptions`; `clearFields` and `releaseSetters` to
      `NormalizedMetadataFixOptions`; `barcode`, `catalogNumber`, `comment` to
      `ParsedAlbumSource`; `labels` to `EffectiveAlbumMetadata`; the eight row
      keys to `MetadataFixJsonOutputRow`.
- [x] `audio-tags.ts`: add the four `TextTagFix` keys to `AudioTagFix`.

### 2.3 Reading release values

- [x] Create `src/lib/albums/release-tag-values.ts` with `readReleaseLists`
      and `readReleaseValues` (`design.md` §7).
- [x] `metadata-fix-sources.ts`: populate the three new source fields.

### 2.4 Planner

- [x] `metadata-fix-planner.ts`: call `planReleaseFix`, spread it into
      `tagFix`, spread `releaseRowEntries` into the row, and project
      `effective.labels` (§5). Confirm the file stays ≤ 200 lines.
- [x] Run `npm run build`; fix type errors from the new required fields.

### 2.5 Options

- [x] `metadata-fix-options.ts`: normalize `clearFields` and `releaseSetters`
      and call `assertReleaseOptionConflicts` from `validateOptionConflicts`.
      Do **not** add the new options to `validateSetMetadataConflicts` (FR-8).

> Phase 2 notes:
> - `AudioTagFix` and `SetMetadataRecord` now `extend` `ReleaseTagFix` /
>   `ReleaseValues` so the field names come only from `RELEASE_FIELDS` (NFR-8).
>   `SetMetadataRecord` was extended here (ahead of 5.1) because the planner
>   reads `record?.[field]`.
> - `release-fields.ts` also exports `assertNoEmptyReleaseValues` (GraphQL,
>   pre-flight 1.4) and `effectiveLabels` (FR-12).
> - `npm run build` passes; `npm test` still 69 files / 445 tests.

## Phase 3 — Writing and verification

### 3.1 Writer

- [x] Create `src/lib/albums/release-tags.ts` per `design.md` §6; never use
      `tag.publisher` or generic `tag.comment` for FLAC (FR-9).
- [x] `audio-tags.ts`: call `writeReleaseTags` just before `save()`.

### 3.2 Verification

- [x] Create `src/lib/albums/release-tag-verification.ts` with
      `findUnpersistedReleaseFields` (FR-13).
- [x] `audio-tag-verification.ts`: append release fields and add the `year`
      check (FR-14).

> Phase 3 notes:
> - The MP3 comment writer handles `COMM` frames directly (pre-flight 1.5) and
>   mirrors into an existing ID3v1 tag; `TXXX` writes remove every
>   case-insensitive match before adding one uppercase frame.
> - The round-trip suite (task 7.2) was written early to prove this phase: 15
>   tests pass. A mutation check (FLAC key changed to `ORGANIZATION`, ID3v1
>   mirror removed) made 3 tests fail, confirming they guard FR-9 and the ID3v1
>   fallback; the source was restored afterwards.
> - ID3v2.3 does not split a `TPUB` value containing `/`
>   (`Warner Bros./Warner Sunset` verifies on both versions).

## Phase 4 — Destination and summary

### 4.1 Effective labels

- [x] `organization-planner.ts`: pass `fix.effective.labels` at both
      `getArtistFilename` call sites (FR-12).

### 4.2 Summary columns

- [x] `summarize-source-dir.ts`: add `barcode`, `catalogNumber`, `comment` via
      `readReleaseValues` (FR-15).

> Phase 4 notes:
> - FR-14 made two existing tests in `organize-files-metadata.test.ts` fail:
>   their mocked read-back returned the *source* year (2005) after writing 2004,
>   i.e. they simulated a non-persisting write. Their assertions are unchanged;
>   the `parseFile` mock now returns the source once, then the written year for
>   the verification read (file 187 → 192 lines, under the limit).
> - Summary-shape suites did not need changes (they assert with partial
>   matchers).

## Phase 5 — CLI

### 5.1 Record fields

- [x] Create `src/commands/manage-albums/helpers/set-metadata-release-fields.ts`
      with `releaseValuesFromRawRecord` (`design.md` §4).
- [x] `set-metadata-records.ts`: add the four optional fields to
      `SetMetadataRecord` and merge `releaseValuesFromRawRecord` in
      `buildRecord`. Leave `REQUIRED_FIELDS` unchanged.

### 5.2 Command options

- [x] `organize-files.ts`: add `--set-label`, `--set-catalog-number`,
      `--set-barcode`, `--set-comment`, and `--clear-fields <fields...>`; update
      `CliOrganizeOptions` and the `--set-metadata` help text to mention
      release fields.

## Phase 6 — Web surfaces

### 6.1 Shared record schema

- [x] `album-set-metadata.ts`: add `barcode`, `catalogNumber`, `comment`,
      `label` as `nonEmptyString.optional()` (serves REST and MCP, NFR-8).

### 6.2 REST

- [x] `request-schemas.ts`: add the four setters and `clearFields` to
      `organizeFilesBodySchema`.
- [x] `manage-albums.controller.ts`: pass them through with `optionalEntry`.

### 6.3 MCP

- [x] `schemas/mcp/manage-albums.ts`: add the setters and `clearFields`.
- [x] `mcp-tools/manage-albums/organize-files.ts`: pass them through.

### 6.4 GraphQL rows

- [x] Move `AlbumMetadataChangesRow` into
      `src/web/modules/graphql/album-metadata-changes.row.ts`; import it from
      `album.rows.ts`. Add the eight nullable `String` fields.
- [x] `album.rows.ts`: add `barcode`, `catalogNumber`, `comment` to
      `AlbumSummaryRow`.

### 6.5 GraphQL inputs and SDL

- [x] `album.inputs.ts`: add the setters, `clearFields: [String]`, and the
      four record fields.
- [x] `album.resolver.ts`: pass the new options through; apply the record
      validation decided in task 1.4 if needed.
- [x] `schema.gql`: mirror every decorated change (FR-16); start the server
      once (`npm run web:serve` after `npm run build`) and confirm the
      regenerated SDL matches with `git diff`.

> Phase 6 notes:
> - `schema.gql` is generated with `sortSchema: true`; it was regenerated by
>   booting the app through the GraphQL test suites rather than hand-edited, and
>   the diff contains exactly the FR-16 additions.
> - The GraphQL resolver calls `assertNoEmptyReleaseValues(input.setMetadata)`
>   before `organizeAlbumFiles` (pre-flight 1.4); `UserInputError` surfaces as
>   `BAD_USER_INPUT` through `GraphqlErrorFilter`.
> - Sizes: `album.rows.ts` 197 → 151, new `album-metadata-changes.row.ts` 83,
>   `album.inputs.ts` 158, `request-schemas.ts` 182.

## Phase 7 — Tests

Create or extend each suite in `design-testing.md` §3, linting each file after
every edit.

### 7.1 Lib unit suites

- [x] `release-fields.test.ts`
- [x] `release-tags.test.ts`
- [x] `release-tag-verification.test.ts`
- [x] Extend `summarize-source-dir.test.ts`

### 7.2 Round-trip suite

- [x] `release-tags-round-trip.test.ts` on FLAC, ID3v2.3, ID3v2.4, including
      the `iTunNORM` survival, no-`ORGANIZATION`, and full-`DATE` year cases.

### 7.3 Organize-level suite

- [x] `organize-files-release-fields.test.ts` (FR-6, FR-8, FR-12, FR-17).

### 7.4 CLI suites

- [x] `set-metadata-release-fields.test.ts`
- [x] `organize-files-release-options.test.ts`

### 7.5 Surface suites

- [x] `manage-albums-release-fields.test.ts` (REST)
- [x] `album-release-fields.test.ts` (GraphQL)
- [x] `mcp.manage-albums-release-fields.test.ts` (MCP)
- [x] Web summary columns (extend or new, per `design-testing.md` §3)
- [x] Run `npm test`; note any exact-shape summary assertion updated for FR-15.

> Test notes:
> - New suites: `release-fields` (17), `release-tags` (9, mocked taglib),
>   `release-tag-verification` (8), `release-tags-round-trip` (15, real files),
>   `organize-files-release-fields` (9), `set-metadata-release-fields` (8),
>   `organize-files-release-options` (4), REST `manage-albums-release-fields`
>   (8), GraphQL `album-release-fields` (5), MCP
>   `mcp.manage-albums-release-fields` (6). Extended:
>   `summarize-source-dir.test.ts` (+1, 112 lines) and `test-helpers.ts`
>   (`barcode`, `catalognumber`, `comment` overrides).
> - Web summary columns are covered by the REST suite's summary pass-through
>   test rather than by growing `__tests__/web/summarize-source-dir.test.ts`.
> - Normalizer error paths on REST and MCP use `vi.importActual` to run the real
>   `organizeAlbumFiles` while the success paths keep it mocked.
> - No exact-shape summary assertion needed updating for FR-15.
> - `npm test`: **79 files, 535 tests, all passing** (baseline 69 / 445).

## Phase 8 — Documentation

### 8.1 Record contract

- [x] `docs/organize-files-set-metadata.md`: record fields, CLI `''`-is-absent
      rule, non-string rejection, precedence over album-wide options.

### 8.2 Organization guide

- [x] `docs/album-organization.md`: setters, `clearFields`, precedence,
      conflicts, container mapping table, effective-label destinations, and
      replace the `year` "known gap" paragraph with the new verification
      behaviour (FR-14).

### 8.3 API docs

- [x] `docs/graphql.md`: input fields, row fields, summary columns, example.
- [x] `docs/mcp-server.md`: input fields and an example call.

### 8.4 Skill

- [x] `.claude/skills/album-organization/SKILL.md`: add release-field options
      under "Choose metadata options deliberately".

## Phase 9 — Final verification

### 9.1 Whole-tree checks

- [x] `npm run lint` exits 0.
- [x] `npm run build` exits 0.
- [x] `npm test` exits 0; record counts against the 1.1 baseline.

### 9.2 Scope and size

- [x] `git --no-pager diff --stat src/commands/manage-audiobooks
      src/lib/audiobooks src/web/servers/mcp-tools/manage-audiobooks` is empty.
- [x] `wc -l` on every new and modified `.ts` file: each ≤ 200;
      `src/lib/albums/organize-files.ts` unchanged.
- [x] `grep -rn "catalogNumber\|barcode" collections/` and the
      `git diff --stat collections` output match the notes (NFR-7).

### 9.3 CLI smoke test

- [x] Using the Phase 1.3 fixtures in a temp dir, run
      `node build/dist/index.js manage-albums organize-files --source-dir <tmp>
      --dest-dir <tmp2> --set-label "Test Label" --set-catalog-number "CAT 1"
      --clear-fields comment --format json`; confirm the rows, then repeat with
      `--execute` and confirm `manage-albums summarize-source-dir` on the
      destination shows the values.

> Final notes:
> - `npm run lint` exit 0, `npm run build` exit 0, `npm test` **79 files /
>   535 tests passing** (baseline 69 / 445).
> - NFR-7 scope diff (audiobook paths and `collections/`) is empty; no Bruno
>   assertion needed changes. Every new or modified `.ts` file is ≤ 200 lines
>   (largest: `metadata-fix-planner.ts` 195); `src/lib/albums/organize-files.ts`
>   is unchanged.
> - Smoke test on two synthetic FLACs tagged `LABEL=P.M.E.D.I.A`,
>   `COMMENT=Ripped by X`: the dry run showed all four pairs; `--execute` copied
>   both tracks; `summarize-source-dir` on the destination reported the new
>   label, catalog number, and barcode with an empty comment; the source files
>   were unchanged. (Values without spaces were used only to keep the shell
>   invocation simple.)
