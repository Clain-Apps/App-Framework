# Shared agent rules

`rules.md` is the one copy of the rules every Clain-Apps repository follows. Each repository holds a
synced copy inside the marked block of its `AGENTS.md`, which Claude, Codex, Grok and Cursor read.

## Publish a change

1. Edit `rules.md`, or a file listed under `files` in `release.json`.
2. Add a release to the top of `releases` in `release.json` and set `version` to match.
   - `breaking: false` is applied by each repository on its own, and reported.
   - `breaking: true` waits for the owner's yes. Add `migration`: what a repository must change.
3. Run `pnpm test`. It prints the fingerprint to record if the content changed.
4. Run `node scripts/framework-sync.mjs` to refresh this repository, then push to `main`.

A change is breaking when code that followed the old rules now breaks the new ones, or when a
repository has to move, rename or remove something.

## Add a repository that did not start from App-Template

Copy `scripts/framework-sync.mjs` into it and run `node scripts/framework-sync.mjs`.

Dropping a file from `files` removes it from every repository on its next check.
