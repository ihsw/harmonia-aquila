# `web ui` subcommand — TSX hello-world (src/ui + src/web/ui-*)

Adds `harmonia-aquila web ui`: a second, standalone NestJS application that serves a single
hello-world page authored in TSX, rendered by React 18, routed by TanStack Router, and styled
with `@blueprintjs/core`. All four browser libraries are already declared dependencies and
currently unused; the spec adds the bundler (`esbuild`, the only new dependency), a DOM `lib`,
and the HTTP surface. The boundary that matters: the UI runs as its own Nest app, **not** on the
existing `AppModule`, so `web ui` never requires `--source-dir` or `--dest-dir`.

Scope: **new `src/ui/`, `src/web/ui-*`, `src/commands/web/ui.ts` only.** No changes to
`src/web/main.ts`, `src/web/modules/app.module.ts`, `src/commands/web/serve.ts`, or `src/lib`.

- [requirements.md](./requirements.md)
- [design.md](./design.md)
- [tasks.md](./tasks.md)
