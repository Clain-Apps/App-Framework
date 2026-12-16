# @app-framework/dev-tools

`framework` adopts App-Framework in an application, reports which modules are on, and applies selected updates.

```bash
framework doctor --cwd <application>
framework modules --cwd <application>
framework adopt --cwd <application>
framework add <module> --cwd <application>
framework upgrade --cwd <application>
framework deploy enable --cwd <application>
```

Install the GitHub Release file:

```bash
pnpm add -D https://github.com/Clain-Apps/App-Framework/releases/download/dev-tools-v0.1.1/app-framework-dev-tools-0.1.1.tgz
```

The application-facing contract is [`docs/consumer-contract.md`](../../docs/consumer-contract.md).
