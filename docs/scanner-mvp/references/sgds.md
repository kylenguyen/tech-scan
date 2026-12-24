# SGDS web components in React

Package `@govtechsg/sgds-web-component` 3.34.0 (Lit web components with React wrappers). Verified on
2026-12-24 with React 19.3, Vite 8.4, Vitest 5.1 and jsdom 31: the wrappers render, and
`userEvent.click` on an `SgdsButton` fires its `onClick`. No polyfill is needed.

## Imports

```tsx
// once, in src/main.tsx, before the app's own CSS
import "@govtechsg/sgds-web-component/themes/day.css";   // colour, type and spacing tokens (imports root.css)
import "@govtechsg/sgds-web-component/css/fouc.css";     // hides undefined custom elements until they load

// in components
import { SgdsButton, SgdsBadge } from "@govtechsg/sgds-web-component/react";
```

Do not import `css/sgds.css` or `css/utility.css`: both are Tailwind source, and `vite build` fails with
`Unable to resolve @import "tailwindcss/theme.css"`. Layout classes live in the app's own `src/styles.css`.

## Events

Custom events are `onSgds<Name>` props (`sgds-change` → `onSgdsChange`). Native `onClick` works on
`SgdsButton`. `event.target` is the custom element.

## Components used, and the props this project uses

| Component | Props | Notes |
|---|---|---|
| `SgdsMainnav` | `brandHref`, `expand="lg"` | brand content goes in a child with `slot="brand"`; put the user menu in a child with `slot="end"` |
| `SgdsMainnavItem` | `active` | wrap a React Router `<Link>` as the child |
| `SgdsButton` | `variant="primary" \| "outline" \| "ghost"`, `tone="brand" \| "danger" \| "neutral"`, `size="sm" \| "md"`, `disabled`, `loading`, `type`, `ariaLabel`, `onClick` | |
| `SgdsBadge` | `variant="primary" \| "accent" \| "success" \| "danger" \| "warning" \| "cyan" \| "purple" \| "neutral" \| "info"`, `outlined` | pillar A `primary`, B `cyan`, C `purple` |
| `SgdsAlert` | `variant="info" \| "success" \| "danger" \| "warning" \| "neutral"`, `title`, `show` | pass `show` to make it visible |
| `SgdsCard` | `hideBorder`, `tinted`, `noPadding` | slots `title`, `description`; plain children also render |
| `SgdsProgressBar` | `value` (0–100), `label`, `ariaLabel` | |
| `SgdsSpinner` | `size="sm" \| "md"`, `label` | |
| `SgdsStatusDot` | `tone="success" \| "neutral" \| "warning" \| "danger" \| "accent"` | |

## Tokens for the app's own CSS

Colours: `--sgds-bg-default`, `--sgds-surface-default`, `--sgds-color-default`, `--sgds-color-subtle`,
`--sgds-color-muted`, `--sgds-color-fixed-light`, `--sgds-border-color-default`, `--sgds-border-color-muted`,
`--sgds-primary-color-default`, `--sgds-primary-surface-default`, `--sgds-danger-color-default`.
Type: `--sgds-font-family-body`, `--sgds-font-family-heading`, `--sgds-font-family-mono`.
Spacing and shape: `--sgds-gap-sm`, `--sgds-gap-md`, `--sgds-gap-lg`, `--sgds-border-radius-sm`,
`--sgds-border-radius-md`.

## In tests (jsdom)

- Shadow DOM content is not visible to Testing Library queries. Query the light-DOM children instead: put the
  visible text as children (`<SgdsButton>Shortlist</SgdsButton>`), and find it with `getByText` or
  `getByRole` on the elements you render yourself.
- `userEvent.click(screen.getByText("Shortlist"))` triggers the button's `onClick`.
- Keyboard shortcuts are tested with `userEvent.keyboard("j")` on `document.body`.
