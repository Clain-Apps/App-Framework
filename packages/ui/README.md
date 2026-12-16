# @app-framework/ui

Base interface for App Framework applications: custom elements styled by tag name, plus shared tokens and form styles.

```html
<link rel="stylesheet" href="node_modules/@app-framework/ui/styles.css" />
<af-theme name="light">
  <af-heading level="1">Title</af-heading>
  <af-panel>Content</af-panel>
</af-theme>
<script type="module">
  import { defineAppElements } from "@app-framework/ui";
  defineAppElements();
</script>
```

`af-theme` sets light or dark colour variables. `af-heading` exposes a heading level from 1 to 6. `af-panel` is a padded surface and accepts `tone="muted"` or `tone="accent"`. Spacing, measure, type, breakpoints, and colour live as custom properties in `styles.css`. Palettes are derived from the root ink, paper, and accent colours with `color-mix()`. Buttons, inputs, and forms inside `af-theme` use those tokens. An application overrides a token on `af-theme` or `:root` when it needs its own look.

See `examples/base.html` after `pnpm build`.

In Next.js, import this package from a client component and call `defineAppElements()` inside `useEffect`. A client component is still rendered on the server, and `HTMLElement` is not available there. Importing the package in that environment does not throw. `defineAppElements()` returns without registering until `customElements` exists. Render the tags in the page. The browser upgrades them after registration. `af-heading` sets its heading role when it connects, so that role is not in the server HTML.

```tsx
"use client";

import { useEffect } from "react";
import { defineAppElements } from "@app-framework/ui";
import "@app-framework/ui/styles.css";

export function RegisterAppElements() {
  useEffect(() => {
    defineAppElements();
  }, []);
  return null;
}
```

This package does not depend on Next.js or React. Do not add a React wrapper here.

Tabs, accordions, graphs, calendars, modals, menus, routing, and animation are not part of this version. Add an element here only when an application needs it. State stays on attributes, properties, and events.

This package does not depend on the other framework packages. The package is not on the npm registry yet. Applications install the GitHub Release file `https://github.com/Clain-Apps/App-Framework/releases/download/ui-v0.2.0/app-framework-ui-0.2.0.tgz`. They do not copy this source tree.
