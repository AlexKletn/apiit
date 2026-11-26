# Project instructions

Follow the [code quality agreement](CODE_QUALITY.md) when writing, editing, or
reviewing code in this repository.

Follow the [commit message convention](COMMIT_CONVENTIONS.md) when creating
commits. See [CONTRIBUTING.md](CONTRIBUTING.md) for the contributor workflow.

Use `NOTES.local.md` in the repository root for machine-specific paths and
development notes. Git ignores this file.

## Verifying a change

Run checks from the Apiit repository root. For a focused change, start with the
Jest suite that covers the affected module. Before submitting code changes,
run ESLint, the TypeScript build, and the full test suite.

```sh
npm exec -- eslint --ext .ts src tests
npm run build
npm exec -- jest --runInBand
```

For public API changes, run `npm run build:docs` and check usage through the
package entry point.

## TypeScript conventions

- Write short public API documentation as TSDoc comments. Put longer usage
  explanations in the README. Keep implementation comments focused on why.
- Group implementation by responsibility under `src/` and expose the public API
  through `src/lib.ts`. Keep URL and payload preparation, transport, and response
  parsing in their respective modules.
- Treat tests that encode public behavior as a contract. Change their expected
  results when the intended contract changes.
- Measure before claiming a performance improvement. Use the runtime and request
  workload relevant to the affected code.
