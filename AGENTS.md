# App-Framework

This repository owns reusable solutions for Clain-Apps applications: packages, Cursor standards, the deploy workflow, and the capability manifest.

## Do

- Put a recurring solution here when a second application needs the same behaviour.
- Add a package, standard, or workflow only when the implementation exists.
- Record a recurring idea with no implementation in `REUSABLE_PATTERNS_CATALOGUE.md`.
- Keep deploy host, user, path, and domain in `.github/workflows/deploy.yml`.
- Publish package changes as a new GitHub Release by bumping the package version.

## Do not

- Add a Next.js starter or product screen here. That belongs in App-Template or the application.
- Copy package source into an application.
- Give one application a private deploy pipeline.
- Treat a catalogue row as installable before it is in `capabilities/manifest.json`.
- Put application secrets in this repository.

Read `framework.config.json` in an application to see which modules that application uses.
