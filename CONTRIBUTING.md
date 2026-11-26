# Contributing to Apiit

[Русская версия](CONTRIBUTING.ru.md) · [README](README.md)

Follow the [code quality agreement](CODE_QUALITY.md) and write commit messages in
English using [Conventional Commits](COMMIT_CONVENTIONS.md). Keep changes in the
responsible TypeScript module under `src/`. Add or update the corresponding
Jest tests under `tests/` when behavior changes.

Before submitting a pull request, run these checks from the Apiit repository
root. See [AGENTS.md](AGENTS.md) for guidance on choosing checks.

```sh
npm ci
npm exec -- eslint --ext .ts src tests
npm run build
npm exec -- jest --runInBand
```

If you change the public API, update the usage examples and run
`npm run build:docs`. Describe what changed and how you verified it. For
runtime-specific changes, include the browser or Node.js version you used.
