import js from "@eslint/js"
import { plugin as shadcn } from "@shadcn/lint"
import { defineConfig } from "eslint/config"
import reactHooks from "eslint-plugin-react-hooks"
import globals from "globals"
import tseslint from "typescript-eslint"

import {
  BUTTON_NATIVE_BUTTON_RESTRICTIONS,
  NO_EXIT_BEFORE_CLEANUP,
  SHADCN_RULES,
  SHADCN_SETTINGS,
  TYPESCRIPT_RULES,
} from "../../scripts/lib/eslint-policy.mjs"

export default defineConfig(
  {
    ignores: [
      "build/**",
      ".react-router/**",
      ".source/**",
      ".cache/**",
      "src/.generated/**",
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
      ...TYPESCRIPT_RULES,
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
    settings: SHADCN_SETTINGS,
    rules: {
      ...SHADCN_RULES,
    },
  },
  {
    // Enforce acyclic DAG (.generated <- shared <- lib <- (components, build) <- routes)
    // and block forbidden third-party runtimes across apps/docs/src/shared/**.
    files: ["src/shared/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "^(?:(?:\\.\\./)+|~/)(?:lib|components|build|routes)(?:/|$)",
              message:
                "src/shared/** must obey the acyclic DAG (.generated <- shared <- lib <- (components, build) <- routes) and cannot import from lib/, components/, build/, or routes/.",
            },
            {
              regex:
                "^(?:motion|framer-motion|@ai-sdk|@radix-ui|cmdk|vaul)(?:/|$)",
              message:
                "Do not import forbidden animation, AI SDK, or non-Base-UI packages in src/shared/**.",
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
      "no-restricted-syntax": ["error", NO_EXIT_BEFORE_CLEANUP],
    },
  },
)
