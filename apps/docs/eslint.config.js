import { defineConfig } from "eslint/config"

import {
  BUTTON_NATIVE_BUTTON_RESTRICTIONS,
  SHADCN_CONFIG,
  workspaceLintConfig,
  SOURCE_LANGUAGE_OPTIONS,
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
  ...workspaceLintConfig(import.meta.dirname),
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error", ...BUTTON_NATIVE_BUTTON_RESTRICTIONS],
    },
  },
  {
    // Shared interactive playgrounds are imported by root browser tests and follow
    // the same @shadcn/lint semantic token and static class rules as registry code.
    files: ["src/playgrounds/**/*.{ts,tsx}"],
    ...SHADCN_CONFIG,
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
    languageOptions: SOURCE_LANGUAGE_OPTIONS,
  },
)
