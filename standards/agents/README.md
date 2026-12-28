# Shared agent rules

`rules.md` is the one copy of the rules every Clain-Apps repository follows. Each repository holds a
synced copy inside the marked block of its `AGENTS.md`, the only instruction file: there is no `CLAUDE.md` or other file for one agent.

## Publish a change

1. Edit `rules.md`, or a file listed under `files` in `release.json`. A new module goes in the
   table of needs in `rules.md`, so that agents use it. A test fails until it does.
2. Add a release to the top of `releases` in `release.json` and set `version` to match.
   - `breaking: false` is applied by each repository on its own, and reported.
   - `breaking: true` waits for the owner's yes. Add `migration`: what a repository must change.
3. Run `pnpm test`. It prints the fingerprint to record if the content changed.
4. Run `node scripts/framework-sync.mjs` to refresh this repository, then push to `main`.

A change is breaking when a repository has to change something now to keep working, and the sync
cannot make that change itself. A new or changed coding rule is not breaking: it applies to code as
it is written or changed, not to code that already exists.

## Add a repository that did not start from App-Template

Copy `scripts/framework-sync.mjs` into it and run `node scripts/framework-sync.mjs`. Then, so that
ordinary work triggers the check, put `node scripts/framework-sync.mjs --quiet &&` in front of its
`dev` and `test` scripts, and run the same command in its pre-commit hook.

Dropping a file from `files` removes it from every repository on its next check.
