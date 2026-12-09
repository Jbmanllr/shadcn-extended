import js from "@eslint/js"
import { plugin as shadcn } from "@shadcn/lint"
import { defineConfig } from "eslint/config"
import reactHooks from "eslint-plugin-react-hooks"
import globals from "globals"
import tseslint from "typescript-eslint"

const BUTTON_NATIVE_BUTTON_RESTRICTIONS = [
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
]

const STYLE_DOM_ATTR_RESTRICTIONS = [
  {
    selector:
      "CallExpression[callee.property.name=/^(setAttribute|removeAttribute)$/][arguments.0.value=/^(data-docs-scope|data-style|data-sidebar-variant)$/]",
    message:
      "Mutate data-docs-scope, data-style, and data-sidebar-variant only through src/lib/style-preference.ts helpers (single owner).",
  },
]

export default defineConfig(
  {
    ignores: [
      "build/**",
      ".react-router/**",
      ".source/**",
      ".cache/**",
      "src/.generated/**",
      "src/styled-ui/**",
      "public/r/**",
      "node_modules/**",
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
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
      "no-restricted-syntax": [
        "error",
        ...BUTTON_NATIVE_BUTTON_RESTRICTIONS,
        ...STYLE_DOM_ATTR_RESTRICTIONS,
      ],
    },
  },
  {
    // Canonical owner of documentElement style/scope/sidebar attributes.
    files: ["src/lib/style-preference.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...BUTTON_NATIVE_BUTTON_RESTRICTIONS],
    },
  },
  {
    // Shared interactive playgrounds are imported by root browser tests and follow
    // the same @shadcn/lint semantic token and static class rules as registry code.
    files: ["src/playgrounds/**/*.{ts,tsx}"],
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
      "shadcn/no-raw-colors": "error",
      "shadcn/no-unknown-classes": "error",
      "shadcn/no-arbitrary-values": ["error", { allow: ["layout"] }],
      "shadcn/no-inline-styles": "error",
      "shadcn/require-static-classes": "error",
      "shadcn/no-restyle": ["error", { allow: ["layout"] }],
    },
  },
  {
    // Enforce acyclic DAG (.generated <- families <- lib <- (components, build) <- routes)
    // and block forbidden third-party runtimes across apps/docs/src/families/**.
    files: ["src/families/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "^(?:(?:\\.\\./)+|~/)(?:lib|components|build|routes)(?:/|$)",
              message:
                "src/families/** must obey the acyclic DAG (.generated <- families <- lib <- (components, build) <- routes) and cannot import from lib/, components/, build/, or routes/.",
            },
            {
              regex:
                "^(?:motion|framer-motion|@ai-sdk|@radix-ui|cmdk|vaul)(?:/|$)",
              message:
                "Do not import forbidden animation, AI SDK, or non-Base-UI packages in src/families/**.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.node,
      },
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
)
