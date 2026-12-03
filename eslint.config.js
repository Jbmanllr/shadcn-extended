import js from "@eslint/js"
import { plugin as shadcn } from "@shadcn/lint"
import { defineConfig } from "eslint/config"
import reactHooks from "eslint-plugin-react-hooks"
import globals from "globals"
import tseslint from "typescript-eslint"

export default defineConfig(
  {
    ignores: [
      "dist/**",
      "public/r/**",
      "coverage/**",
      "node_modules/**",
      ".scratch/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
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
      globals: {
        ...globals.node,
      },
    },
  },
  {
    // Registry component definitions style their own internals while enforcing theme tokens and valid classes.
    // Allow Base UI runtime drawer CSS variables and mobile safe-area env() padding expressions (ADR-0002, ADR-0005).
    files: ["registry/base/ui/**/*.{ts,tsx}"],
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
    // Host `Calendar` (`react-day-picker` v10) exposes a `classNames` slot-map prop that
    // `date-picker-base` must merge with `getDefaultClassNames()` and `buttonVariants()`
    // at runtime without forking host `Calendar`.
    files: ["registry/base/ui/pickers/date-picker-base.tsx"],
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
    // class constants imported from `@/hooks/use-nav-indicator` onto host
    // `NavigationMenuList` when `indicator` is enabled.
    files: ["registry/base/ui/navigation/responsive-navigation-menu-core.tsx"],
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
    // Adapted `ResponsiveSelectTrigger` mirrors stock `SelectTrigger` (`base-nova`)
    // small-size radius token `data-[size=sm]:rounded-[min(var(--radius-md),10px)]` (ADR-0008).
    files: ["registry/base/ui/pickers/responsive-select-core.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: ["layout", "rounded-[min(var(--radius-md),10px)]"],
        },
      ],
    },
  },
  {
    // `ResponsiveHeaderBar` scopes CSS transitions to morphing properties rather
    // than `transition-all` and preserves top safe-area padding (ADR-0010).
    files: ["registry/base/ui/navigation/responsive-header-core.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: [
            "layout",
            "p*-[env(safe-area-inset-*)]",
            "transition-[max-width,border-radius,height,transform]",
          ],
        },
      ],
    },
  },
  {
    // `ResponsiveHeaderNavIndicator` scopes CSS transitions strictly to indicator
    // geometry and opacity rather than `transition-all` (ADR-0010).
    files: ["registry/base/ui/navigation/responsive-header.tsx"],
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: ["layout", "transition-[transform,width,height,opacity]"],
        },
      ],
    },
  },
  {
    // Stock shadcn/ui primitives are read-only CLI output (per ADR-0002 & shadcn-guardrails).
    files: ["src/components/ui/**/*.{ts,tsx}"],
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
    // Synthetic test harnesses may exercise layout/style edge cases directly.
    files: ["tests/**/*.{ts,tsx}"],
    rules: {
      "shadcn/no-restyle": "off",
      "shadcn/no-inline-styles": "off",
      "shadcn/no-arbitrary-values": "off",
    },
  },
)
