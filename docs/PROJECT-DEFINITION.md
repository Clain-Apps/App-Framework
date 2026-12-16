# Project definition

App-Framework is the shared source for Clain-Apps applications. It holds packages, Cursor standards, the deploy workflow, and the list of implemented capabilities.

## Why it exists

Each new app was solving the same generic problems again. Those solutions belong here once.

## Ownership

| Repository | Owns |
| --- | --- |
| App-Framework | Packages, standards, deploy workflow, capability manifest, catalogue |
| App-Template | Next.js starter, landing page, thin deploy caller |
| An application | Product screens, data, business rules, and which optional modules are on |

## How updates reach an application

An application changes only when someone updates that application.

- A package update is a new GitHub Release, then a dependency change in the application.
- A standards update is a new standards version, then `framework upgrade` in the application.
- A deploy update on `main` applies on the application's next deploy.

Publishing a package or editing this repository does not rewrite an application's product code.
