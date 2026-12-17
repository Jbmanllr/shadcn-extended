import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { loadOverlayManifests } from "../../../setup/registry-test-helpers"
import {
  collectManifestCssSelectors,
  countCssSelectorOccurrences,
  findForbiddenThemeSelectorsInManifestCss,
  findForbiddenThemeTokensInManifestCss,
  flattenManifestCss,
  hasIndexedCssSelector,
  indexStylesheetRules,
  verifyStylesheetRule,
} from "../../../../scripts/lib/css-syntax.mjs"
import {
  validateManifestCssMirrorSync,
  validateSplitSurfaceCssGovernance,
} from "../../../../scripts/lib/invariants/manifest-css-governance.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"
import { validateInstalledConsumerCss } from "../../../../scripts/lib/verify-cli-fixtures.mjs"

describe("css-syntax — ADR-0030 boundary", () => {
  it("keeps scripts/lib/css-syntax.mjs free of TypeScript and Node built-in imports and decouples ast-inspector from css-syntax", () => {
    const cssSyntaxSource = fs.readFileSync(
      path.join(ROOT_DIR, "scripts/lib/css-syntax.mjs"),
      "utf8",
    )
    expect(cssSyntaxSource).not.toMatch(/from\s+["']typescript["']/)
    expect(cssSyntaxSource).not.toMatch(/from\s+["']node:/)
    expect(cssSyntaxSource).not.toMatch(
      /import\s*\(\s*["'](?:typescript|node:)/,
    )

    const astInspectorSource = fs.readFileSync(
      path.join(ROOT_DIR, "scripts/lib/invariants/ast-inspector.mjs"),
      "utf8",
    )
    expect(astInspectorSource).not.toMatch(
      /from\s+["']\.\.\/css-syntax\.mjs["']/,
    )

    const manifestCssGovSource = fs.readFileSync(
      path.join(ROOT_DIR, "scripts/lib/invariants/manifest-css-governance.mjs"),
      "utf8",
    )
    expect(manifestCssGovSource).not.toMatch(/from\s+["']typescript["']/)
    expect(manifestCssGovSource).not.toMatch(/from\s+["']node:/)
    expect(manifestCssGovSource).not.toMatch(
      /from\s+["'](?:\.\/ast-inspector|\.\.\/registry-scan)\.mjs["']/,
    )

    const corePurityPolicySource = fs.readFileSync(
      path.join(ROOT_DIR, "scripts/lib/invariants/core-purity-policy.mjs"),
      "utf8",
    )
    expect(corePurityPolicySource).not.toMatch(/\bimport\b/)

    const eslintConfigSource = fs.readFileSync(
      path.join(ROOT_DIR, "eslint.config.js"),
      "utf8",
    )
    expect(eslintConfigSource).toMatch(
      /from\s+["']\.\/scripts\/lib\/invariants\/core-purity-policy\.mjs["']/,
    )
    expect(eslintConfigSource).not.toMatch(/core-purity-invariants/)

    const runnerSource = fs.readFileSync(
      path.join(ROOT_DIR, "scripts/check-registry-invariants.mjs"),
      "utf8",
    )
    expect(runnerSource).not.toMatch(/^\s*export\s*\{/m)
  })
})

describe("css-syntax — canonical manifest CSS walker & flattener", () => {
  it("flattens nested at-rules, top-level comma selectors, nested selector blocks, and normalized declarations while omitting empty rules", () => {
    const manifestCss = {
      "@layer components": {
        ':where([data-slot="grid-guide"], [data-slot="grid-cell"])': {
          "Border-Color": "var(--border)",
          "z-index": 3,
          display: "block!important",
        },
        "@container style(--_g-style:  dash-dot)": {
          ".alpha::before, .beta::before": {
            "background-image": "none",
          },
        },
        ".empty-block": {},
      },
      ".outer": {
        color: "red",
        ".inner": {
          opacity: "0.5",
        },
        "@media (any-pointer:  coarse)": {
          ".touch": {
            "min-width": "2.75rem",
          },
        },
      },
    }

    const rules = flattenManifestCss(manifestCss)
    expect(
      rules.map((rule) => ({
        atRules: rule.atRules,
        rawSelector: rule.rawSelector,
        normalizedSelector: rule.normalizedSelector,
        declarations: Object.fromEntries(rule.declarations),
      })),
    ).toEqual([
      {
        atRules: ["@layer components"],
        rawSelector:
          ':where([data-slot="grid-guide"], [data-slot="grid-cell"])',
        normalizedSelector:
          ':where([data-slot="grid-guide"], [data-slot="grid-cell"])',
        declarations: {
          "border-color": "var(--border)",
          "z-index": "3",
          display: "block !important",
        },
      },
      {
        atRules: [
          "@layer components",
          "@container style(--_g-style: dash-dot)",
        ],
        rawSelector: ".alpha::before",
        normalizedSelector: ".alpha::before",
        declarations: { "background-image": "none" },
      },
      {
        atRules: [
          "@layer components",
          "@container style(--_g-style: dash-dot)",
        ],
        rawSelector: ".beta::before",
        normalizedSelector: ".beta::before",
        declarations: { "background-image": "none" },
      },
      {
        atRules: [],
        rawSelector: ".outer",
        normalizedSelector: ".outer",
        declarations: { color: "red" },
      },
      {
        atRules: [],
        rawSelector: ".inner",
        normalizedSelector: ".inner",
        declarations: { opacity: "0.5" },
      },
      {
        atRules: ["@media (any-pointer: coarse)"],
        rawSelector: ".touch",
        normalizedSelector: ".touch",
        declarations: { "min-width": "2.75rem" },
      },
    ])

    // Non-object inputs safely return empty arrays
    expect(flattenManifestCss(null)).toEqual([])
    expect(flattenManifestCss(undefined)).toEqual([])
    expect(flattenManifestCss([])).toEqual([])
  })

  it("collects selectors recursively across at-rules, nested selector blocks, comma lists, and empty blocks", () => {
    const selectors = collectManifestCssSelectors({
      "@layer components": {
        ".first, .second": { display: "none" },
        ".empty": {},
      },
      ".outer": {
        color: "red",
        ".nested": { opacity: "0" },
      },
    })

    expect(selectors).toEqual([
      ".first",
      ".second",
      ".empty",
      ".outer",
      ".nested",
    ])
  })

  it("detects forbidden theme selectors and tokens across empty blocks, direct at-rule tokens, and nested selectors while ignoring lookalikes and quoted strings", () => {
    const selectorHits = findForbiddenThemeSelectorsInManifestCss({
      ":root": {},
      "@media (prefers-color-scheme: dark)": {
        ".dark": { "--custom": "1" },
      },
      ".wrapper": {
        "html.dark": { "--custom": "2" },
      },
      ".dark-mode": { display: "block" },
      ".dark_theme": { display: "block" },
      "[data-token='--my:root']": { display: "block" },
      "--my:root": { display: "block" },
      [String.raw`\.dark`]: { display: "block" },
    })

    expect(selectorHits).toEqual([
      { token: ":root", selector: ":root", atRules: [] },
      {
        token: ".dark",
        selector: ".dark",
        atRules: ["@media (prefers-color-scheme: dark)"],
      },
      { token: ".dark", selector: "html.dark", atRules: [] },
    ])

    const tokenHits = findForbiddenThemeTokensInManifestCss({
      "@theme inline": {
        "--color-primary": "var(--primary)",
      },
      "@custom-variant dark (&:is(.dark *))": {},
      '[data-slot="dialog-overlay"]': {
        "--radius-md": "0.5rem",
        "--background": "#fff",
        "--_g-color": "var(--border)",
        "--mark-stroke": "1px",
      },
    })

    expect(
      tokenHits.map((hit) => [hit.kind, hit.token, hit.selector, hit.atRules]),
    ).toEqual([
      ["at-rule", "@theme inline", "@theme inline", []],
      ["token", "--color-primary", "@theme inline", ["@theme inline"]],
      [
        "at-rule",
        "@custom-variant dark (&:is(.dark *))",
        "@custom-variant dark (&:is(.dark *))",
        [],
      ],
      ["token", "--radius-md", '[data-slot="dialog-overlay"]', []],
      ["token", "--background", '[data-slot="dialog-overlay"]', []],
    ])
  })
})

describe("css-syntax — unified stylesheet indexer (strict vs consumer modes)", () => {
  const sampleStylesheet = `
    /* [data-slot="ignored"] { display: none; } */
    @layer components {
      [data-slot='sheet-overlay']:has(~ [data-slot='sheet-content'][data-non-modal]) {
        display: NONE !important;
        content: ';';
      }
      @media (any-pointer: coarse) {
        .close::after {
          min-width: 2.75rem;
        }
      }
    }
    .dup { opacity: 1; }
    .dup { opacity: 0.5; }
  `

  it("enforces exact @layer, quote, and case fidelity in strict mode while normalizing quotes, case, and @layer in consumer mode", () => {
    const strictIndex = indexStylesheetRules(sampleStylesheet, {
      matchMode: "strict",
    })
    const consumerIndex = indexStylesheetRules(sampleStylesheet, {
      matchMode: "consumer",
    })

    // Consumer mode strips @layer, normalizes single/double quotes, and folds declaration value case
    expect(
      verifyStylesheetRule(consumerIndex, {
        selector:
          '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal])',
        declarations: {
          display: "none !important",
          content: '";"',
        },
      }),
    ).toEqual([])

    // Strict mode rejects missing @layer wrapper and quote/case drift
    const strictUnlayeredIssues = verifyStylesheetRule(strictIndex, {
      selector:
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal])',
      declarations: { display: "none !important" },
    })
    expect(strictUnlayeredIssues).toEqual([
      expect.objectContaining({ kind: "missing" }),
    ])

    const strictLayeredDriftIssues = verifyStylesheetRule(strictIndex, {
      atRules: ["@layer components"],
      selector:
        "[data-slot='sheet-overlay']:has(~ [data-slot='sheet-content'][data-non-modal])",
      declarations: { display: "none !important", content: '";"' },
    })
    expect(strictLayeredDriftIssues).toEqual([
      expect.objectContaining({
        kind: "declaration",
        property: "display",
        expected: "none !important",
        actual: "NONE !important",
      }),
      expect.objectContaining({
        kind: "declaration",
        property: "content",
        expected: '";"',
        actual: "';'",
      }),
    ])

    // Duplicate rule detection reports copy count and checks merged declarations
    expect(
      verifyStylesheetRule(strictIndex, {
        selector: ".dup",
        declarations: { opacity: "0.5" },
      }),
    ).toEqual([
      expect.objectContaining({
        kind: "duplicate",
        selector: ".dup",
        copyCount: 2,
      }),
    ])

    expect(
      verifyStylesheetRule(strictIndex, {
        selector: ".dup",
        declarations: { opacity: "1" },
      }),
    ).toEqual([
      expect.objectContaining({ kind: "duplicate", copyCount: 2 }),
      expect.objectContaining({
        kind: "declaration",
        property: "opacity",
        expected: "1",
        actual: "0.5",
      }),
    ])

    // Present selector lookup respects mode normalization and ignores comments
    expect(
      hasIndexedCssSelector(
        consumerIndex,
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal])',
      ),
    ).toBe(true)
    expect(hasIndexedCssSelector(consumerIndex, '[data-slot="ignored"]')).toBe(
      false,
    )
    expect(
      countCssSelectorOccurrences(strictIndex, [".dup", ".close::after"]),
    ).toEqual(
      new Map([
        [".dup", 2],
        [".close::after", 1],
      ]),
    )
  })

  it("reprojects an existing StylesheetRuleIndex across modes without re-parsing and integrates with mirror and consumer validators", () => {
    const css = `
      @layer components {
        [data-slot="card"] { display: flex; }
      }
      @media (prefers-reduced-motion: reduce) {
        [data-slot="card"] { animation: none; }
      }
    `
    const consumerIndex = indexStylesheetRules(css, { matchMode: "consumer" })
    const strictFromConsumer = indexStylesheetRules(consumerIndex, {
      matchMode: "strict",
    })
    const freshStrict = indexStylesheetRules(css, { matchMode: "strict" })

    expect(indexStylesheetRules(consumerIndex, { matchMode: "consumer" })).toBe(
      consumerIndex,
    )
    expect(indexStylesheetRules(consumerIndex, { matchMode: "strict" })).toBe(
      strictFromConsumer,
    )
    expect(strictFromConsumer.entries).toEqual(freshStrict.entries)
    expect(strictFromConsumer.selectorCounts).toEqual(
      freshStrict.selectorCounts,
    )

    // Reusing one index across consumer validation and strict mirror validation works cleanly
    const manifestItem = {
      name: "card",
      css: {
        "@layer components": {
          '[data-slot="card"]': { display: "flex" },
        },
        "@media (prefers-reduced-motion: reduce)": {
          '[data-slot="card"]': { animation: "none" },
        },
      },
    }
    expect(
      validateInstalledConsumerCss(consumerIndex, {
        requiredCssRules: [
          { selector: '[data-slot="card"]', declarations: { display: "flex" } },
        ],
        forbiddenCssSelectors: ['[data-slot="forbidden"]'],
      }),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(
        [{ relPath: "card.manifest.json", item: manifestItem }],
        consumerIndex,
      ),
    ).toEqual([])

    // Invalid matchMode fails fast
    expect(() =>
      indexStylesheetRules(css, {
        matchMode: "loose" as unknown as "strict",
      }),
    ).toThrow(RangeError)
  })

  it("shares a pre-indexed StylesheetRuleIndex with validateSplitSurfaceCssGovernance and catches nested @media adjacent combinators", () => {
    const overlays = loadOverlayManifests()
    const indexCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    const strictIndex = indexStylesheetRules(indexCss, { matchMode: "strict" })

    expect(
      validateSplitSurfaceCssGovernance({
        ...overlays,
        indexCssSource: strictIndex,
      }),
    ).toEqual([])

    const nestedAdjacentErrors = validateSplitSurfaceCssGovernance({
      ...overlays,
      adaptiveOverlayCssManifest: {
        ...overlays.adaptiveOverlayCssManifest,
        css: {
          ...(overlays.adaptiveOverlayCssManifest.css as Record<
            string,
            unknown
          >),
          "@media (min-width: 1px)": {
            '[data-slot="dialog-overlay"]:has(+ [data-slot="dialog-content"][data-non-modal])':
              { display: "none" },
          },
        },
      },
      indexCssSource: strictIndex,
    })
    expect(
      nestedAdjacentErrors.some((err) => err.includes("adjacent sibling '+'")),
    ).toBe(true)
  })
})
