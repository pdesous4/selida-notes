# Contributing to Selida Notes

Thanks for wanting to help. Bug reports, ideas and pull requests are all welcome.

## Reporting bugs and ideas

- **Bugs:** open an issue with the bug report form. Steps to reproduce matter most, and if a particular slide deck triggers it, say so (or attach one you're allowed to share).
- **Ideas:** open an issue with the feature request form, describing the problem in a lecture first, then any solution you have in mind.
- **Security problems:** please don't open an issue; follow [SECURITY.md](SECURITY.md) instead.

## Getting set up

You need Windows and Node.js 22 or newer. The app is Windows-only for now (file locking, paths and the installer all assume it), so develop natively on Windows rather than in WSL.

```bash
npm install
npm run dev
```

The commands for linting, type checking and tests are in the [README](README.md#development).

## How work is organised

- **[docs/spec.md](docs/spec.md) is the source of truth.** It holds the goals, every decision so far, and the backlog. Anything it marks as open is still open, so please raise it in an issue before building on one choice or the other.
- **Thin slices.** Each change is one small, separately tested piece of the backlog, on its own branch, in its own pull request. A pull request that does one thing is much easier to review than one that does five.
- **Discuss larger changes first.** For anything touching more than a couple of files, a short plan in the issue saves rework.
- **Record decisions.** If your change settles something, add it to the spec in the same pull request.

## Code conventions

- **TypeScript in strict mode.** No `any` without a comment explaining why.
- **Keep `src/notes-format/` free of UI and Electron imports**, so the notes format stays easy to test and reuse.
- **Never lose the user's text.** Anything that writes notes goes through the atomic write helper (`src/main/fs-atomic.ts`: temp file, then rename, with retries, because Windows briefly locks files).
- **Sanitize names used in file paths.** Course and deck names end up in file names, and Windows forbids characters like `: ? * " < > | /` (see `src/notes-format/sanitize.ts`).
- **Treat paths from the page as untrusted.** Main-process handlers check them with `src/main/library-guard.ts`; new handlers should too.
- **Prefer small, permissively licensed dependencies** (MIT, Apache 2.0, ISC). Mention any other license in the pull request.
- **Formatting is Prettier's** (`npm run format`), and ESLint must pass.
- **Comments explain why**, not what: the reason a line exists, the bug it prevents, the decision behind it.

## Tests

Every change needs a way to show it works:

- **Unit tests** (Vitest) for logic, especially anything in `src/notes-format/` or `src/shared/`.
- **End-to-end tests** (Playwright, in `e2e/`) for anything you can see or click. They launch the real app on small synthetic slide decks generated in `e2e/fixtures.ts`, so no real lecture slides are needed. A good test fails on the old code and passes on the new.

Before opening a pull request, run:

```bash
npm run lint
npm run typecheck
npm run test
npm run e2e
```

CI runs the same checks on Windows for every pull request.

## Commits and pull requests

- Commit messages are a short imperative summary ("Keep the slide label in view when changing slides"), with one logical change per commit.
- In the pull request, say what changed, why, and how you verified it (which tests you added or ran).
- If you changed how something looks, include a screenshot. `npm run screenshots` regenerates the README images if your change affects them.

## License

By contributing, you agree that your contributions are licensed under the project's [MIT License](LICENSE).
