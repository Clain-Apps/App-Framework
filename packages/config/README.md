# @app-framework/app-config

Typed environment configuration for Node.js applications.

Define server-only and browser-safe values, then load them from an environment record. Invalid and missing values are reported together. `loadPublicConfig` never reads server keys. `loadConfig` refuses to run when the runtime is `browser`.

This package has no runtime dependencies and does not read a secrets manager or remote configuration service.

The package is not on the npm registry yet. Install the GitHub Release file:

```bash
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/app-config-v0.1.0/app-framework-app-config-0.1.0.tgz
```
