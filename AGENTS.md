# App-Framework

This repository owns reusable solutions for Clain-Apps applications: packages, shared agent rules, the deploy workflow, and the capability manifest.

<!-- BEGIN:framework-rules -->

## Shared rules

These rules come from App-Framework and apply to every Clain-Apps repository. Do not edit this block here: change `standards/agents/rules.md` in App-Framework. Repository rules go outside the block and may add detail to these.

### Keeping the rules current

Before your first task in a session, run `node scripts/framework-sync.mjs`, unless a session-start hook already showed its result. Act on what it prints, and mention in your reply any update it applied or any decision it needs from the owner. Never accept a breaking update without the owner's yes.

### Core principles

Check every name and every new file against these two before finishing a change. They outrank convenience.

1. **Human-readable.** Someone who has never seen the code should know what a file, folder, function or variable is for from its name alone, and be able to read a module from top to bottom without puzzling over it.
2. **Separation of concerns.** Each folder and module has one job, and holds only code that does that job. If a file would be a surprise to find where it is, it belongs somewhere else.

### Simplicity

- Favour the simplest implementation that clearly expresses its purpose.
- Avoid unnecessary abstractions, wrappers, duplication and boilerplate. Prefer a direct function over a new abstraction that has one caller.
- Reuse existing patterns, components, utilities and design tokens before creating new ones.
- Change the smallest surface that does the job. Do not refactor neighbouring code in the same change.
- Delete code that no caller uses. Do not leave a parameter, branch or export "for later".
- A comment says why a non-obvious constraint exists. It does not repeat the code.

### Code style

- Do not write classes, except where the platform requires one (a custom element or an `Error` subclass). Use named functions, plain objects, and factory functions with closures for state.
- Use named function declarations for top-level definitions, not arrow functions assigned to variables.
- Use named exports. Use a default export only where the framework requires it.
- Extract meaningful blocks of logic into clearly named functions.
- Keep a helper next to its only caller. Share it when a second caller needs the same behaviour.

### Naming

- Use descriptive, fully spelled-out names. Avoid abbreviations.
- Use `camelCase` for functions and variables, and `PascalCase` for types and components.
- Name a file for the module it holds, in lowercase with hyphens: `load-config.ts`.
- Prefer a name from the domain (`releaseId`) over a name from the mechanism (`data`, `item`, `result`).
- A boolean reads as a question: `isReady`, `hasIndex`.
- Do not put the type in a name (`nameString`). Do put the unit in when two could be confused (`timeoutMs`).

### Organisation

- Organise code by feature and responsibility, with a predictable folder structure.
- Do not add `utils` or `helpers` folders for unrelated functions.
- Split a file when a second responsibility appears, not before.
- Keep a module's public entry small. Callers import that entry, not a file buried inside it.
- Do not edit or import generated output.
- Follow the repository's existing architecture and conventions.

### Separation of concerns

- A module that renders or parses input does not also open a database, a network client or a file of secrets.
- Validate a value at the boundary that receives it. Domain rules accept values that are already validated.
- Hide a vendor's API (client, queue, filesystem) behind a function the domain can call.
- Keep rules for one application out of shared modules.

### TypeScript

- Give an exported function an explicit return type.
- Do not use `any`. Treat a caught error as `unknown`, then narrow it.
- Model a closed set as a union of string literals when callers must handle every case.
- Use a guard or a narrower type rather than a cast. A cast at a boundary needs a comment saying what was checked.

### Styling

- Keep component styles next to their feature.
- Use the repository's shared styling conventions and design tokens for common visual elements.

### Testing

- A test proves one behaviour a caller can observe: a return value, a thrown error, or a side effect that is part of the contract.
- Name the test for that behaviour.
- Cover the failure path that protects an invariant, not only the happy path.
- Use the smallest input that reaches the behaviour. Do not start a service when a function call will do.
- Put a test where the repository already puts its tests. A change to a contract updates its test in the same change.

### App-Framework

- A solution that a second application needs belongs in App-Framework. Propose it there instead of copying it.
- Use a Framework module only when `framework.config.json` marks it on.
- A breaking change to a shared contract needs a new version and a note saying what callers must change.

<!-- END:framework-rules -->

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

The shared rules below are published from [`standards/agents`](standards/agents/README.md).

## Interface elements

New shared interface pieces go in `packages/ui` as `af-` custom elements styled by tag name, registered from `defineAppElements()`, with state on attributes, properties and events. Do not add a React component, a utility-class stylesheet, or a separate package for one control. Do not add tabs, accordions, graphs, calendars, modals, menus, routing or animation until a consuming application needs that element.
