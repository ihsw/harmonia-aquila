# Design (testing): Add Release Metadata Fields to Organize Files

Companion to [design.md](design.md). Every suite named here is new unless
marked "extend"; suites already near or over 200 lines are not grown (NFR-5).

## 1. Strategy

Existing tag tests mock `node-taglib-sharp` (`audio-tags.test.ts`) and
`music-metadata` (`audio-tag-verification.test.ts`). Mocks prove that the
writer *calls* the intended API, but none of the traps in `requirements.md` §1
can be caught that way: `Tag.publisher` writing `ORGANIZATION`, `TXXX`
description case, and `COMM` frame clobbering only show up when a real file is
written by one library and read by the other. The spec therefore uses three
layers:

| Layer | Purpose | Libraries |
| --- | --- | --- |
| Unit (mocked) | option parsing, precedence, rows, call shapes | both mocked |
| Round-trip (real files) | FR-9, FR-10, FR-13, FR-14 against real containers | both real |
| Surface | CLI, REST, GraphQL, MCP accept, reject, and pass through identically | lib mocked at `organizeAlbumFiles` or `parseFile`, matching each existing suite |

## 2. Synthetic audio fixtures

No `.flac` or `.mp3` files are committed today. Add
`__tests__/audio-fixtures.ts` (≤ 120 lines) that writes minimal files into a
temp dir created with `createTempDir` from `__tests__/test-helpers.ts`:

- **FLAC:** `fLaC` marker, a `STREAMINFO` block (44.1 kHz, 16-bit, stereo, 0
  samples), and an empty `VORBIS_COMMENT` block flagged last.
- **MP3:** an ID3v2 header (`major` 3 or 4, caller's choice) followed by a few
  silent MPEG-1 Layer III frames (`FF FB 90 64`, 417-byte frames).
- A `seedMp3CommentFrames(path)` helper that uses `node-taglib-sharp` to add an
  `iTunNORM`-described `COMM` frame and a descriptor-less `COMM` frame before
  the writer runs (FR-10 setup).

Task 1.3 is a proof-of-concept that `File.createFromPath`, `save()`, and
`parseFile` all accept these files. **Fallback** if either library rejects
them: commit ≤ 10 KB fixtures under `__tests__/fixtures/audio/` (silent FLAC,
ID3v2.3 MP3, ID3v2.4 MP3) and record how they were produced in a task note. No
new dependency is allowed either way (NFR-9).

## 3. Suites

| Suite | Covers |
| --- | --- |
| `__tests__/lib/albums/release-fields.test.ts` | `parseClearFields` (unknown names, duplicates, empty list), setter validation messages, FR-7 conflict, FR-6 precedence matrix (record × setter × clear), `releaseRowEntries` before/after and `''` for clears |
| `__tests__/lib/albums/release-tags.test.ts` | mocked writer: Xiph keys `LABEL`/`CATALOGNUMBER`/`BARCODE`/`COMMENT`, `removeField` on clear, never `tag.publisher`; ID3v2 `TPUB` set/remove; `TXXX` find-case-insensitive → update, create when missing, remove on clear; `comment` set/clear |
| `__tests__/lib/albums/release-tag-verification.test.ts` | `findUnpersistedReleaseFields` set/clear matches and mismatches per field via `makeAudioMetadata`; descriptor-carrying comments ignored; `year` match, mismatch, and absent-from-fix |
| `__tests__/lib/albums/release-tags-round-trip.test.ts` | real FLAC, ID3v2.3, ID3v2.4: set all four → `parseFile` reads them; clear all four → absent; `iTunNORM` `COMM` survives; FLAC never gains `ORGANIZATION`; `year` written on a FLAC with a full `DATE` verifies |
| `__tests__/lib/albums/organize-files-release-fields.test.ts` | dry-run rows through `organizeAlbumFiles`; record overrides; release fields with `setMetadata`, `discStrategy: concatenate`, and `allowMultipleAlbums` (FR-8); `artistFilenameStrategy: label` destinations and the cleared-label error (FR-12); parity fixture without new options (FR-17) |
| `__tests__/commands/manage-albums/helpers/set-metadata-release-fields.test.ts` | CLI JSON and CSV: values accepted verbatim, `''` absent, whitespace and non-string rejected with the record context |
| `__tests__/commands/manage-albums/organize-files-release-options.test.ts` | commander parsing of `--set-*` and variadic `--clear-fields`, error surfacing through `command.error` |
| `__tests__/web/manage-albums-release-fields.test.ts` | REST body pass-through; 400 for unknown `clearFields`, conflict, empty record field |
| `__tests__/web/graphql/album-release-fields.test.ts` | input → resolver options; `newLabel` etc. in `tagChanges`; summary columns; `BAD_USER_INPUT` errors; record `''` rejected (task 1.4 outcome) |
| `__tests__/web/mcp.manage-albums-release-fields.test.ts` | MCP input pass-through, shared Zod record schema rejection, tool-error content |
| `__tests__/lib/albums/summarize-source-dir.test.ts` (extend, 90 lines) | `barcode`, `catalogNumber`, `comment` columns and `''` defaults |
| `__tests__/web/summarize-source-dir.test.ts` (extend if ≤ 180 lines, else new) | REST/MCP summary rows include the new columns |

## 4. Parity guards

- Existing assertions MUST NOT be rewritten to accommodate new keys when no new
  option is used (FR-17). If one breaks, the implementation is wrong.
- Exact-shape summary assertions are the exception: FR-15 adds columns by
  design. Update those assertions and note each one in tasks.
- `organize-files-tag-verification.test.ts` keeps passing unchanged; the new
  `year` check only fires when `year` is in the fix.
- Before finishing, `grep -rn "label\|catalogNumber\|barcode" collections/`
  confirms no Bruno assertion needs a change (NFR-7).
