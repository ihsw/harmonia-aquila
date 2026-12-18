# Add Release Metadata Fields to Organize Files

Plan for writing, clearing, verifying, and reporting four release-level tags —
`label`, `catalogNumber`, `barcode`, and `comment` — through
`manage-albums organize-files` on every surface (CLI, REST, GraphQL, MCP), plus
closing the `year` post-write verification gap and surfacing the new fields in
`summarize-source-dir`.

Scope: **`src/commands/manage-albums/`, `src/lib/albums/`, `src/web/` album
paths, `__tests__/`, and `docs/` only.** No audiobook changes, no new
dependencies.

- [Requirements](requirements.md)
- [Design](design.md)
- [Testing design](design-testing.md)
- [Tasks](tasks.md)

This specification is planning-only. Do not begin implementation until directed.
