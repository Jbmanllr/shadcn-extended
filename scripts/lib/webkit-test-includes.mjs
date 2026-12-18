/**
 * Canonical glob list for the Vitest `browser-webkit` project.
 * Imported by both `vitest.config.ts` and the CI workflow parity test so every
 * collected WebKit spec is guaranteed to trigger `webkit_parity="true"` in CI.
 */
export const WEBKIT_TEST_INCLUDES = Object.freeze([
  "tests/components/foundation/**/*-webkit.test.{ts,tsx}",
  "tests/components/layout/**/*.test.{ts,tsx}",
  "tests/components/overlays/**/*-webkit.test.{ts,tsx}",
  "tests/components/navigation/**/*overflow-measurement*.test.{ts,tsx}",
  "tests/components/navigation/navbar/navbar-*.test.{ts,tsx}",
  "tests/components/pickers/**/*-webkit.test.{ts,tsx}",
])
