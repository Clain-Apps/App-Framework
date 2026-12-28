# App-Framework

This repository owns reusable solutions for Clain-Apps applications: packages, shared agent rules, the deploy workflow, and the capability manifest.

<!-- BEGIN:framework-rules -->

## Shared rules

These rules come from App-Framework and apply to every Clain-Apps repository. Do not edit this block here: change `standards/agents/rules.md` in App-Framework. Repository rules go outside the block and may add detail to these.

### Keeping the rules current

- The check for updates runs by itself on `pnpm dev`, `pnpm test`, each commit, and in Claude each message. Before your first task in a session, also run `node scripts/framework-sync.mjs`, unless a hook already showed its result. Act on what it prints, and mention in your reply any update it applied or any decision it needs from the owner. Never accept a breaking update without the owner's yes.
- All agent instructions live in `AGENTS.md`. Do not add `CLAUDE.md`, Cursor rules or any other file for one agent. A `CLAUDE.md` stops Claude reading `AGENTS.md`.
- A new or changed rule applies to code as you write or change it. Do not go back and rewrite existing code for it unless the owner asks.

### Core principles

Check every name and every new file against these two before finishing a change. They outrank convenience.

1. **Human-readable.** Someone who has never seen the code should know what a file, folder, function or variable is for from its name alone, and be able to read a module from top to bottom without puzzling over it.
2. **Separation of concerns.** Each folder and module has one job, and holds only code that does that job. If a file would be a surprise to find where it is, it belongs somewhere else.

### Simplicity

- Do not add a layer that only passes things along, such as a wrapper, interface or factory with a single user. Avoid duplication and boilerplate.
- Reuse existing patterns, components, utilities and design tokens before creating new ones.
- Change as little as does the job. Do not refactor nearby code in the same change, but tell the owner what you noticed that is worth fixing.
- Delete code that nothing calls. Do not leave a parameter, branch or export "for later".
- A comment says why something that is not obvious has to be this way. It does not repeat the code.

### Functions

- Do not write classes, except where the platform requires one (a custom element or an `Error` subclass). Use named functions, plain objects, and factory functions with closures for state.
- Use named function declarations for top-level definitions, not arrow functions assigned to variables.
- Move a block of logic into a named function when the name explains something the code does not.
- Put a function that has one caller inside that caller. Being inside shows that nothing else can call it, and keeps the top level of a file to its main functions, so a reader knows where to start and drills down from there.
- React components are the exception: declare each one at the top level of its file. A component declared inside another is rebuilt on every render and loses its state.
- When a second caller needs it, move it out only as far as the closest place both can reach.
- Use named exports. Use a default export only where the framework requires it.

### Naming

- Use descriptive, fully spelled-out names. Avoid abbreviations.
- Use `camelCase` for functions and variables, and `PascalCase` for types and components.
- Name a file for what it holds, in lowercase with hyphens: `load-config.ts`.
- Name things for what they mean to the product (`releaseId`), not for how the code holds them (`data`, `item`, `result`).
- A true or false value reads as a question: `isReady`, `hasIndex`.
- Do not put the type in a name (`nameString`). Do put the unit in when two could be confused (`timeoutMs`).

### Organisation

- Do not add `utils` or `helpers` folders for unrelated functions.
- Split a file when a second responsibility appears, not before.
- Give a module one file that other code imports from. Do not import the files behind it.

### Separation of concerns

- Code that draws a screen or reads what someone sent does not also talk to a database, the network or secret files.
- Keep React components thin: they show what they are given and pass on what the person did. Put calculations and decisions in plain functions outside the component.
- Check a value where it first arrives, so the code that applies the application's rules can trust it.
- Put an outside service or library (a database, a queue, the file system) behind a function named for what the application needs from it.
- Keep rules for one application out of shared modules.

### TypeScript

- Give an exported function an explicit return type.
- Do not use `any`. Treat a caught error as `unknown`, then check what it is.
- When a value can only be one of a few things, list them as a union of strings so that callers must handle each one.
- Check a value's type with a guard instead of casting it. A cast on data from outside needs a comment saying what was checked.

### Styling

- Keep component styles next to their feature.

### Testing

- A test proves one behaviour a caller can see: what is returned, the error thrown, or an effect the caller relies on.
- Name the test for that behaviour.
- Test what must never happen, not only what should.
- Use the smallest input that reaches the behaviour. Do not start a service when a function call will do.
- Put a test where the repository already puts its tests. When you change what code promises its callers, update its test in the same change.

### App-Framework

- A solution that a second application needs belongs in App-Framework. Propose it there instead of copying it.
- The Framework already solves the needs below. When an application has one, use that module: do not write your own or pick another library.
- Use a Framework module only when `framework.config.json` marks it on. To use one that is off, turn it on, follow its README in App-Framework, and tell the owner.

| Need                                                               | Module                                |
| ------------------------------------------------------------------ | ------------------------------------- |
| Keeping anything: a database, saved progress, user records         | `database`: PostgreSQL through Prisma |
| Live updates between browser and server                            | `realtime`: Socket.IO                 |
| Typed environment values                                           | `app-config`                          |
| Shared interface elements, unless the application has its own look | `ui`                                  |
| Putting the application online                                     | `deploy`                              |
| Checking and updating installed modules                            | `dev-tools`                           |

- A change to shared code that forces applications to change needs a new version and a note saying what they must change.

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
