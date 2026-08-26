---
name: spec-generation
description: Generate requirements, design, and task specifications for this repository. Use when the user asks to create, write, or draft a spec, asks for requirements, design, or tasks documents, or asks to plan a non-trivial change, refactor, or migration before implementation starts.
---

# Skill: Spec Generation

Authoritative procedure for generating specs in this repository. Use this
skill whenever the user asks for a "spec", "requirements + design + tasks",
or any planning artifact that will guide implementation work.

This skill formalizes patterns observed across the existing specs under
`specs/<YYYY-MM-DD>/`. Reuse the exemplars in §8 as concrete reference
examples when in doubt.

---

## 1. When to use this skill

Trigger on any user request that:

- Asks to "create a spec" / "write a spec" / "draft a spec".
- Asks for "requirements", "design", and/or "tasks" for a non-trivial
  change (anything bigger than a one-file edit).
- Asks to "plan" a refactor, migration, package extraction, or
  cross-package wiring change.
- Mentions phrases like "before we start, write up…", "let's do this in
  three docs", or otherwise implies a planning artifact precedes work.

Do **not** trigger for trivial typo fixes, single-config edits, or
questions answerable without a plan.

---

## 2. Hard rules

These are established repository conventions, observable in every spec
under `specs/`. They are non-negotiable and apply to every spec you
generate:

1. **Folder name = today's date in `YYYY-MM-DD`.** Place the spec at
   `specs/<YYYY-MM-DD>/<feature-slug>/`. The date folder is the parent;
   the slug folder is its child. Reuse an existing date folder if you
   are emitting multiple specs the same day.
2. **`feature-slug`** is kebab-case, descriptive, and mirrors the verb
   of the work (e.g. `migrate-…`, `refactor-…`, `wire-…`,
   `extract-…`, `…-folder-parity`).
3. **Do not start tasks** after generating the spec. Hand the plan to
   the user and stop. Wait for explicit "start" / "execute" /
   "proceed with tasks" before touching implementation files.
4. **Every `requirements.md` MUST include an NFR that mandates linting
   the exact modified source file after every source code file
   modification** and fixing reported issues before the change is
   considered complete. Phrase it as
   `NFR-<n> — Lint after every source code file modification` and require
   `./node_modules/.bin/eslint <modified-file>` rather than whole-codebase
   linting during per-file edits. Do **not** prescribe
   `npm run lint -- <modified-file>`: the `lint` script is
   `eslint ./src ./__tests__`, so npm appends that path instead of
   replacing the hardcoded ones and the whole tree is linted anyway.
5. **Every `tasks.md` MUST have a `- [ ]` checkbox under every task
   heading** so progress is resumable. Sub-tasks are also checkboxes.
6. **Mark `- [x]` immediately** when each task is finished — not at the
   end. Restate this rule inside the tasks file's "Hard constraints"
   blockquote so an implementing agent re-reads it.
7. **No `npx`.** Encode this as an explicit NFR in `requirements.md`
   ("NFR — No `npx`") and again in the `tasks.md` "Hard constraints"
   blockquote.

---

## 3. Files to produce

For every spec, emit at minimum:

```
specs/<YYYY-MM-DD>/<feature-slug>/
  requirements.md
  design.md
  tasks.md
```

Optionally add a short `README.md` (≤ 15 lines) when the spec benefits
from a one-paragraph orientation + links to the three files. See
`specs/2026-07-23/add-manage-albums-list/README.md` for the canonical
shape.

Templates live alongside this skill at:

- `templates/requirements.template.md`
- `templates/design.template.md`
- `templates/tasks.template.md`
- `templates/README.template.md`

Copy a template, fill the placeholders, and delete sections that do not
apply (better to drop a section than to leave it empty).

---

## 4. Workflow

Follow this sequence, stopping after step 5:

1. **Locate today's date folder.** If `specs/<YYYY-MM-DD>/` does not
   exist, create it. Choose a kebab-case `<feature-slug>` and create
   `specs/<YYYY-MM-DD>/<feature-slug>/`.
2. **Read related specs.** If the work continues a prior spec
   (e.g. "wire-…" follows "migrate-…"), read its `tasks.md` and
   `design.md` first so you can cross-link and avoid contradicting
   prior decisions.
3. **Generate `requirements.md`** from the template. Numbered FRs and
   NFRs in RFC 2119 style (MUST / MAY / MUST NOT). Always include the
   lint-per-source-code-edit NFR and the no-`npx` NFR.
4. **Generate `design.md`** from the template. Reference FR-/NFR-
   numbers from `requirements.md` to anchor decisions. Prefer
   "modified vs not-modified" file lists, before/after code blocks,
   and a component-by-component mapping table.
5. **Generate `tasks.md`** from the template. Phase the work
   (Pre-flight → per-file edits → Verification → Documentation).
   Every task heading MUST have at least one `- [ ]` subtask. Open
   the file with a "Hard constraints (re-read before starting)"
   blockquote that restates: do-not-start, no-`npx`, scope limits,
   lint-after-every-source-code-edit using
   `./node_modules/.bin/eslint <modified-file>`, mark-`[x]`-immediately, and
   reserve whole-codebase `npm run lint` for the final verification phase
   after all TypeScript modifications are complete (including not using
   whole-codebase lint as a pre-flight baseline).
6. **STOP.** Do not run lint, do not edit source. Tell the user the
   spec is ready and which folder it lives in. Wait for them to
   direct execution.

---

## 5. Style conventions

- **Title rows** of each file use the same human-readable name
  (`# Requirements: <Title>`, `# Design: <Title>`, `# Tasks: <Title>`).
- **RFC 2119 keywords** — `MUST`, `MUST NOT`, `MAY`, `SHOULD` — for FRs
  and NFRs in `requirements.md`.
- **FR-/NFR- numbering** is stable within a spec and is referenced
  verbatim from `design.md` and `tasks.md`.
- **Scope sections** explicitly enumerate "In scope" and "Out of scope"
  bullets. Out-of-scope items prevent silent scope creep.
- **Hard constraints blockquote** at the top of `tasks.md` is the
  agent's "re-read before starting" prompt.
- **Tables** are preferred over prose for file-by-file mappings,
  before/after deltas, risk registers, and coverage parity.
- **Risk Table** in `design.md` has columns `Risk | Likelihood |
  Mitigation`.
- **Verification section** in `design.md` lists the exact shell
  commands (no `npx`) that prove the spec is done.
- **Inline notes** in `tasks.md` are blockquoted (`> note:`) under the
  relevant phase to record context discovered while executing.
- **Line limit reminder.** Each spec file should stay readable; aim for
  ≤ 300 lines. Split into multiple files (`design-<topic>.md`) if
  exceeded.

---

## 6. Standard NFR catalogue

Use these wordings when applicable. They appear in nearly every spec:

- `NFR — Lint after every source code file modification.` Mandatory. The
  required command form is `./node_modules/.bin/eslint <modified-file>` so
  only the file just modified is linted during implementation.
  Whole-codebase `npm run lint` is reserved for the final verification
  phase after all TypeScript modifications are complete.
- `NFR — No npx.` Mandatory. Forbid `npx` in **all**
  forms (no `--no-install`, no one-off vitest invocations). Tell the
  agent to use `./node_modules/.bin/<tool>` or `npm run <script>`.
- `NFR — File size ≤ 200 lines.` The established convention across the
  specs in this repository.
- `NFR — Strict TypeScript / no any.`
- `NFR — Build and type-check (`npm run build`) MUST exit 0.`
- `NFR — Tests (`npm test`) MUST exit 0.`
- `NFR — Scope discipline.` E.g. `git diff --stat <forbidden-path>` is
  empty after the spec.
- `NFR — No new dependencies` (when applicable; otherwise list the
  permitted additions in `requirements.md` §3 In scope).
- `NFR — Behavioral parity.` When refactoring, name the observable
  invariants that MUST hold (status codes, JSON shapes, URL paths,
  etc.).

---

## 7. Anti-patterns to avoid

- ❌ Starting implementation immediately after writing the spec.
- ❌ Forgetting the date folder (writing `specs/<feature-slug>/`
  directly).
- ❌ Tasks without checkboxes, or checkboxes only at the phase level.
- ❌ Using `npx` in any example command in `tasks.md` or `design.md`.
- ❌ Using `pnpm`/`yarn` examples — this project is `npm`-based.
- ❌ Vague FRs ("the code should be cleaner"). Every FR is testable
  and observable.
- ❌ Omitting "Out of scope". A bare "In scope" list invites drift.
- ❌ Skipping the lint NFR.
- ❌ Prescribing `npm run lint -- <modified-file>` as a per-file lint. The
  `lint` script has hardcoded paths, so that command lints the whole tree.
- ❌ Widening the blast radius mid-spec — for example editing `src/web/**`
  from a spec scoped to `src/commands/**` — without an explicit, justified
  scope expansion.

---

## 8. Reference specs

When unsure, study these as exemplars:

| Spec | Why it's a good reference |
| ---- | ------------------------- |
| `specs/2026-07-23/add-manage-albums-list/` | Clean additive feature across CLI, REST, GraphQL, and MCP; tight scope; typical NFR set; canonical `README.md`. |
| `specs/2026-07-19/reorganize-web-files/` | Folder-restructure spec with a file-by-file move table and thoroughly phased tasks. |
| `specs/2026-07-19/refactor-mcp-tool-registration/` | Pattern-shift refactor; before/after code blocks and a component-by-component mapping table. |
| `specs/2026-08-01/migrate-fix-tags-into-organize-files/` | Migration folding one command into another; rich parity tables and firm out-of-scope discipline. |
| `specs/2026-08-06/allow-multiple-albums-in-organize-files/` | Large spec split into `design.md` + `design-testing.md` once the line target was exceeded. |
| `specs/2026-07-19/add-remaining-mcp-tools/` | Follows a prior spec; demonstrates the "The 2026-MM-DD spec `<slug>` …" cross-reference convention. |
| `specs/2026-08-25/migrate-mcp-typescript-sdk-v2/` | Most recent spec; current NFR wording and acceptance-criteria style. |
