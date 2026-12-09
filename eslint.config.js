import js from "@eslint/js"
import { plugin as shadcn } from "@shadcn/lint"
import { defineConfig } from "eslint/config"
import reactHooks from "eslint-plugin-react-hooks"
import globals from "globals"
import tseslint from "typescript-eslint"

import {
  CORE_ALWAYS_FORBIDDEN_PACKAGES,
  CORE_FORBIDDEN_ROOT_BARRELS,
  CORE_FORBIDDEN_STYLE_ALIASES,
} from "./scripts/lib/core-purity-invariants.mjs"

const CORE_RESTRICTED_PATHS = [
  ...[...CORE_FORBIDDEN_ROOT_BARRELS].map((name) => ({
    name,
    message: `[core-purity-c1] Root '${name}' barrel imports are forbidden in registry/core/. Use subpath imports instead.`,
  })),
  ...CORE_ALWAYS_FORBIDDEN_PACKAGES.filter((pkg) => !pkg.endsWith("/")).map(
    (name) => ({
      name,
      message: `[core-purity-c1] Style/UI/icon package '${name}' is forbidden in style-agnostic registry/core/.`,
    }),
  ),
  ...CORE_FORBIDDEN_STYLE_ALIASES.map((name) => ({
    name,
    message: `[core-purity-c1] Host style-helper alias '${name}' is forbidden in style-agnostic registry/core/.`,
  })),
]

const CORE_RESTRICTED_SUBPATH_GROUPS = [
  ...CORE_ALWAYS_FORBIDDEN_PACKAGES.map((pkg) =>
    pkg.endsWith("/") ? `${pkg}*` : `${pkg}/*`,
  ),
  ...CORE_FORBIDDEN_STYLE_ALIASES.flatMap((alias) => [
    `${alias}/*`,
    `${alias}/**`,
  ]),
]

export default defineConfig(
  {
    ignores: [
      "dist/**",
      "packages/*/dist/**",
      "apps/docs/**",
      "!apps/docs/src/playgrounds/**",
      "public/r/**",
      "coverage/**",
      "node_modules/**",
      ".scratch/**",
      ".agents/**",
      ".claude/**",
      ".vitest/**",
      "test-results/**",
      "playwright-report/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  reactHooks.configs.flat["recommended-latest"],
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      shadcn,
    },
    settings: {
      shadcn: {
        ui: "@/components/ui",
        note: "Follow AGENTS.md, GLOSSARY.md, and ADR-0004 (semantic theme tokens only; no raw colors or inline styles).",
      },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
      "shadcn/no-raw-colors": "error",
      "shadcn/no-unknown-classes": "error",
      "shadcn/no-arbitrary-values": ["error", { allow: ["layout"] }],
      "shadcn/no-inline-styles": "error",
      "shadcn/require-static-classes": "error",
      "shadcn/no-restyle": ["error", { allow: ["layout"] }],
    },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.node,
      },
    },
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "TryStatement[finalizer] CallExpression[callee.object.name='process'][callee.property.name='exit']",
          message:
            "Avoid process.exit() inside try/finally — it skips finally cleanup. Set process.exitCode and return instead.",
        },
      ],
    },
  },
  {
    // Registry component definitions style their own internals while enforcing theme tokens and valid classes.
    // Wave 3 audit recorded 278 legitimate wrapper spacing/motion/typography hits across 32 `registry/shadcn/ui/**`
    // files; stock-first / zero-restyle enforcement for `registry/shadcn/ui/**` is carried by
    // `[stock-first-zero-restyle]` in `pnpm registry:check`.
    // Allow Base UI runtime drawer CSS variables and mobile safe-area env() padding expressions (ADR-0002, ADR-0005).
    files: ["registry/shadcn/ui/**/*.{ts,tsx}"],
    rules: {
      "shadcn/no-restyle": "off",
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: [
            "layout",
            "p*-[*var(--drawer-*)*]",
            "p*-[*env(safe-area-inset-*)*]",
            "p*-[env(safe-area-inset-*)]",
          ],
        },
      ],
    },
  },
  {
    // Core Purity Rule C1 (Spec #308 / ADR-0017): style-agnostic core modules
    // (`registry/core/**`) must never import styling helpers, consumer UI, icons,
    // stylesheets, forbidden UI/motion packages, root barrels, or runtime `@base-ui/react/*`
    // (type-only `@base-ui/react/*` subpath imports are explicitly allowed).
    files: ["registry/core/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: CORE_RESTRICTED_PATHS,
          patterns: [
            {
              group: ["@base-ui/react/*"],
              allowTypeImports: true,
              message:
                "[core-purity-c1] Runtime '@base-ui/react/*' imports are forbidden in registry/core/. Use `import type` only.",
            },
            {
              group: [
                "@/components/ui/*",
                "@/components/ui/**",
                "@/components/*",
                "@/components/**",
              ],
              message:
                "[core-purity-c1] Consumer UI/component imports are forbidden in style-agnostic registry/core/.",
            },
            {
              group: CORE_RESTRICTED_SUBPATH_GROUPS,
              message:
                "[core-purity-c1] Style, UI, icon, and forbidden packages are disallowed in style-agnostic registry/core/.",
            },
            {
              regex: "\\.(?:css|scss|sass|less|styl)(?:\\?.*)?$",
              message:
                "[core-purity-c1] Stylesheet imports are forbidden in style-agnostic registry/core/.",
            },
          ],
        },
      ],
    },
  },
  {
    // Core Purity Rule C2: headless core providers must not render intrinsic DOM/SVG JSX or className/style attributes.
    files: ["registry/core/providers/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.name=/^[a-z]/]",
          message:
            "[core-purity-c2] Intrinsic DOM/SVG JSX elements are forbidden in headless registry/core/providers/.",
        },
        {
          selector: "JSXAttribute[name.name=/^(?:className|style)$/]",
          message:
            "[core-purity-c2] JSX 'className' and 'style' attributes are forbidden in headless registry/core/providers/.",
        },
      ],
    },
  },
  {
    // Host `Calendar` (`react-day-picker` v10) exposes a `classNames` slot-map prop that
    // `calendar-adapter` must merge with `getDefaultClassNames()` and `buttonVariants()`
    // at runtime without forking host `Calendar`.
    files: ["registry/shadcn/ui/pickers/shared/calendar-adapter.tsx"],
    rules: {
      "shadcn/require-static-classes": [
        "error",
        {
          ignoreImports: ["@/components/ui/calendar"],
        },
      ],
    },
  },
  {
    // `ResponsiveNavigationMenuList` merges the shared static `NAV_INDICATOR_*`
    // class constants imported from `@/components/ui/nav-indicator-classes` onto host
    // `NavigationMenuList` when `indicator` is enabled.
    files: [
      "registry/shadcn/ui/navigation/responsive-navigation-menu-core.tsx",
    ],
    rules: {
      "shadcn/require-static-classes": [
        "error",
        {
          ignoreImports: ["@/components/ui/navigation-menu"],
        },
      ],
    },
  },
  {
    // `ResponsiveSheetContentShell` inherits host `<SheetContent>` gap into its inner flex wrapper without hardcoding a preset gap scale.
    files: ["registry/shadcn/ui/foundation/responsive-overlay.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: [
            "layout",
            "gap-[inherit]",
            "p*-[*var(--drawer-*)*]",
            "p*-[*env(safe-area-inset-*)*]",
            "p*-[env(safe-area-inset-*)]",
          ],
        },
      ],
    },
  },
  {
    // `ActionSheetSubContent` narrows Sheet drill-down transitions explicitly to `translate,opacity`.
    files: ["registry/shadcn/ui/foundation/responsive-action-sheet.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: ["layout", "transition-[translate,opacity]"],
        },
      ],
    },
  },
  {
    // `Navbar` content preserves safe-area padding expressions alongside both
    // orientation-scoped morphing transition lists (ADR-0012).
    files: ["registry/shadcn/ui/navigation/navbar/navbar-content.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: [
            "layout",
            "p*-[*var(--navbar-safe-area-*)*]",
            "transition-[max-width,border-radius,height,transform]",
            "transition-[width,max-width,border-radius,height,transform]",
            "transition-[width,max-height,border-radius,transform]",
          ],
        },
      ],
    },
  },
  {
    // `Navbar` structural parts preserve safe-area padding expressions,
    // `forced-colors` system active-link highlights, and orientation-scoped
    // transition lists (ADR-0012).
    files: ["registry/shadcn/ui/navigation/navbar/navbar-parts.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: [
            "layout",
            "p*-[*var(--navbar-safe-area-*)*]",
            "bg-[Highlight]",
            "text-[HighlightText]",
            "transition-[max-width,border-radius,height,transform]",
            "transition-[width,max-height,border-radius,transform]",
            "transition-[max-width,opacity,visibility,padding,margin]",
            "transition-[max-width,opacity,visibility]",
            "transition-[width,opacity,visibility,margin]",
          ],
        },
      ],
    },
  },
  {
    // `ScrollProgress` preserves `forced-colors` system highlights and safe-area corner placement tokens.
    files: ["registry/shadcn/ui/navigation/scroll-progress.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: [
            "layout",
            "bg-[Highlight]",
            "stroke-[Highlight]",
            "stroke-[GrayText]",
            "top-[*env(safe-area-inset-*)*]",
            "bottom-[*env(safe-area-inset-*)*]",
            "left-[*env(safe-area-inset-*)*]",
            "right-[*env(safe-area-inset-*)*]",
          ],
        },
      ],
    },
  },
  {
    // `TimePickerBase` Columns scroller exposes CSS opt-in `--time-picker-scroll-snap`
    // and zero-re-render overflow `mask-image` fades.
    files: ["registry/shadcn/ui/pickers/time/time-picker-base-views.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: [
            "layout",
            "[scroll-snap-type:var(--time-picker-scroll-snap,none)]",
            "[mask-image:*]",
          ],
        },
      ],
    },
  },
  {
    // `TimePickerBase` List view exposes the cascade-safe private `--_tp-row-h`
    // surface token and zero-re-render overflow `mask-image` fades.
    files: ["registry/shadcn/ui/pickers/time/time-picker-base-items.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: [
            "layout",
            "[--_tp-row-h:2.25rem]",
            "[--_tp-row-h:2.75rem]",
            "[--_tp-row-h:3rem]",
            "[mask-image:*]",
          ],
        },
      ],
    },
  },
  {
    // Stock shadcn/ui primitives and generated host hooks/utilities are read-only CLI output (per ADR-0002 & shadcn-guardrails).
    files: [
      "src/components/ui/**/*.{ts,tsx}",
      "src/hooks/use-mobile.ts",
      "src/hooks/use-highlighted-code.ts",
      "src/lib/highlighter.tsx",
    ],
    rules: {
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/exhaustive-deps": "off",
      "react-hooks/immutability": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/purity": "off",
      "shadcn/no-raw-colors": "off",
      "shadcn/no-unknown-classes": "off",
      "shadcn/no-arbitrary-values": "off",
      "shadcn/no-inline-styles": "off",
      "shadcn/require-static-classes": "off",
      "shadcn/no-restyle": "off",
    },
  },
  {
    // Base UI <Button render={<Link|a|div|span ...>} /> requires nativeButton={false} and forbids button `type`.
    files: [
      "registry/shadcn/**/*.{ts,tsx}",
      "apps/docs/src/playgrounds/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXOpeningElement[name.name='Button']:has(JSXAttribute[name.name='render'] > JSXExpressionContainer > JSXElement > JSXOpeningElement[name.name=/^(Link|a|div|span)$/]):not(:has(JSXAttribute[name.name='nativeButton'][value.expression.value=false]))",
          message:
            "Base UI <Button render={<Link|a|div|span ...>} /> requires nativeButton={false} to avoid dev console errors and invalid button semantics.",
        },
        {
          selector:
            "JSXOpeningElement[name.name='Button']:has(JSXAttribute[name.name='nativeButton'][value.expression.value=false]):has(JSXAttribute[name.name='type'])",
          message:
            "Do not pass HTML button `type` alongside `nativeButton={false}` on <Button> (rendered host element is not a native <button>).",
        },
      ],
    },
  },
  {
    // Synthetic test harnesses may exercise layout/style edge cases directly.
    files: ["tests/**/*.{ts,tsx}"],
    rules: {
      "shadcn/no-restyle": "off",
      "shadcn/no-inline-styles": "off",
      "shadcn/no-arbitrary-values": "off",
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name='dispatchTouchDrag'][arguments.1.value=0][arguments.2.value>=150]",
          message:
            "Use dispatchVerticalSwipeDismiss() for Drawer swipe-dismissal instead of fixed-distance dispatchTouchDrag(el, 0, >=150), which flakes on tall Drawers. If testing intentional non-dismissal, disable this line with a reason.",
        },
      ],
    },
  },
)
