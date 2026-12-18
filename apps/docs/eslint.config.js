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
    files: ["src/**/*.{ts,tsx}", "tests/**/*.{ts,tsx}"],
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
    // Enforce acyclic docs DAG across every source layer:
    //   .generated <- shared <- lib <- (components, build, playgrounds) <- routes
    //   recipes stay strictly self-contained copyable examples.
    files: ["src/shared/**/*.{ts,tsx,mjs}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "^(?:(?:\\.\\./)+|~/)(?:lib|components|build|routes|playgrounds|recipes)(?:/|$)",
              message:
                "src/shared/** must obey the acyclic docs DAG and cannot import from lib/, components/, build/, routes/, playgrounds/, or recipes/.",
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
    files: ["src/lib/**/*.{ts,tsx,mjs}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "^(?:(?:\\.\\./)+|~/)(?:components|build|routes|playgrounds|recipes)(?:/|$)",
              message:
                "src/lib/** must obey the acyclic docs DAG and cannot import from components/, build/, routes/, playgrounds/, or recipes/.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/recipes/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "^(?:(?:\\.\\./)+|~/)(?:shared|lib|components|build|routes|playgrounds|\\.generated)(?:/|$)",
              message:
                "src/recipes/** must remain self-contained copyable examples and cannot import docs-app modules.",
            },
            {
              regex: "^(?:react-router|fumadocs-)",
              message:
                "src/recipes/** must remain self-contained copyable examples and cannot import react-router or fumadocs-*.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?:(?:\\.\\./)+|~/)(?:build|routes)(?:/|$)",
              message:
                "src/components/** must obey the acyclic docs DAG and cannot import from build/ or routes/.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/build/**/*.{ts,tsx,mjs}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "^(?:(?:\\.\\./)+|~/)(?:components|routes|playgrounds)(?:/|$)",
              message:
                "src/build/** must obey the acyclic docs DAG and cannot import from components/, routes/, or playgrounds/.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/playgrounds/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?:(?:\\.\\./)+|~/)(?:build|routes|components)(?:/|$)",
              message:
                "src/playgrounds/** must obey the acyclic docs DAG and cannot import from build/, routes/, or components/.",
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
