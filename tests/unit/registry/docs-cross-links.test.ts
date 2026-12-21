import fs from "node:fs"
import path from "node:path"
import ts from "typescript"
import { beforeAll, describe, expect, it } from "vitest"

import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import {
  extractExportMentionSymbol,
  parseLearnConceptLink,
  validateCrossLinks,
  type CanonicalPublicExportsSnapshot,
  type CrossLinkDiagnostic,
  type CrossLinkValidationResult,
} from "./docs/mdx-cross-links"
import type { ParsedMdxDocument } from "./docs/mdx-links"
import type { CreateTsProgramFn } from "./docs/mdx-reference-coverage"

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8")
}

describe("Automated Docs Cross-Links check (Quick Starts / Learn / Guides ↔ Reference)", () => {
  const parsedMdxCache = new Map<string, ParsedMdxDocument>()
  let baselineResult: CrossLinkValidationResult
  let sharedCanonicalExports: CanonicalPublicExportsSnapshot
  let createProgramCalls = 0

  beforeAll(() => {
    const countingCreateProgram: CreateTsProgramFn = (
      rootNames,
      options,
      host,
    ) => {
      createProgramCalls += 1
      return ts.createProgram(rootNames, options, host)
    }

    baselineResult = validateCrossLinks({
      rootDir: ROOT_DIR,
      createProgram: countingCreateProgram,
      parsedMdxCache,
    })
    sharedCanonicalExports = baselineResult.canonicalExports
  }, 30_000)

  it("verifies 100% bidirectional cross-links across Quick Starts, Learn, Guides, and all 284 Reference entries in a single ts.Program", () => {
    expect(createProgramCalls).toBe(1)

    const result = baselineResult

    expect(
      result.formattedErrors,
      `Cross-links check failed:\n${result.formattedErrors.join("\n")}`,
    ).toEqual([])

    expect(result.canonicalExports.exportMap.size).toBe(282)
    expect(result.canonicalExports.exportMap.get("Adaptive")?.href).toBe(
      "/docs/components/adaptive#adaptive",
    )
    expect(result.canonicalExports.exportMap.get("useStagedValue")?.href).toBe(
      "/docs/reference/hooks#usestagedvalue",
    )
    expect(
      result.canonicalExports.exportMap.get("ResponsiveProvider")?.href,
    ).toBe("/docs/reference/hooks#responsiveprovider")
    expect(
      result.canonicalExports.exportMap.get("createAdaptiveOverlayHandle")
        ?.href,
    ).toBe("/docs/reference/hooks#createadaptiveoverlayhandle")

    expect(result.directionA.quickStartFiles).toBe(3)
    expect(result.directionA.learnFiles).toBe(9)
    expect(result.directionA.guideFiles).toBe(7)
    expect(result.directionA.totalLinkedMentions).toBeGreaterThan(0)

    expect(result.directionB.componentEntriesChecked).toBe(245)
    expect(result.directionB.hookEntriesChecked).toBe(37)
    expect(result.directionB.styleEntriesChecked).toBe(2)
    expect(result.directionB.totalEntriesWithLearnBacklinks).toBe(284)
  })

  it("rejects an unlinked inline-code export mention in a Quick Start, Learn, or Guide page", () => {
    const syntheticQuickStart = `---
title: Synthetic Quick Start
description: Negative test for unlinked export mention.
---

Use \`Adaptive\` to switch component trees.
`
    const syntheticLearn = `---
title: Synthetic Learn
description: Negative test for unlinked export mention.
---

Persist state with \`useStagedValue\`.
`
    const syntheticGuide = `---
title: Synthetic Guide
description: Negative test for unlinked export mention.
---

Configure defaults via \`responsiveConfig\`.
`

    const result = validateCrossLinks({
      rootDir: ROOT_DIR,
      canonicalExports: sharedCanonicalExports,
      parsedMdxCache,
      mdxOverrides: new Map([
        ["docs/quick-start/vite.mdx", syntheticQuickStart],
        ["docs/learn/choosing-a-surface.mdx", syntheticLearn],
        ["docs/guides/tailwind-v4-breakpoints.mdx", syntheticGuide],
      ]),
    })

    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "unlinked-export-mention" &&
          diag.docPath === "docs/quick-start/vite.mdx" &&
          diag.symbol === "Adaptive",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "unlinked-export-mention" &&
          diag.docPath === "docs/learn/choosing-a-surface.mdx" &&
          diag.symbol === "useStagedValue",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "unlinked-export-mention" &&
          diag.docPath === "docs/guides/tailwind-v4-breakpoints.mdx" &&
          diag.symbol === "responsiveConfig",
      ),
    ).toBe(true)
  })

  it("rejects a second unlinked mention of the same export after the first mention was linked", () => {
    const doc = `---
title: Repeated Mentions
description: Proves every mention must be linked, not only the first.
---

First mention is linked: [\`Adaptive\`](/docs/components/adaptive#adaptive).

Second mention is left unlinked: \`Adaptive\`.
`
    const result = validateCrossLinks({
      rootDir: ROOT_DIR,
      canonicalExports: sharedCanonicalExports,
      parsedMdxCache,
      mdxOverrides: new Map([["docs/guides/tailwind-v4-breakpoints.mdx", doc]]),
    })

    const unlinkedAdaptive = result.diagnostics.filter(
      (
        diag,
      ): diag is Extract<
        CrossLinkDiagnostic,
        { readonly kind: "unlinked-export-mention" }
      > =>
        diag.kind === "unlinked-export-mention" &&
        diag.docPath === "docs/guides/tailwind-v4-breakpoints.mdx" &&
        diag.symbol === "Adaptive",
    )
    expect(unlinkedAdaptive).toHaveLength(1)
    expect(unlinkedAdaptive[0]?.line).toBe(8)
  })

  it("rejects unlinked JSX tag forms (including props/generics) and hook call forms while ignoring stock shadcn primitives, headings, and code fences", () => {
    const doc = `---
title: Forms Check
description: Negative test for JSX tags and call forms plus non-false-positive checks.
---

## \`Adaptive\` and \`useStagedValue()\`

Stock primitives \`Dialog\`, \`Drawer\`, \`Sheet\`, \`Popover\`, \`Sidebar\`, \`Calendar\`, \`Button\`, \`Input\`, tokens \`--mark-color\`, and attributes \`data-slot\` are ignored.

\`\`\`tsx
const ignored = <Adaptive />
const alsoIgnored = useStagedValue()
\`\`\`

Unlinked JSX self-closing: \`<Adaptive />\`.
Unlinked JSX with props: \`<Adaptive mobile="drawer">\`.
Unlinked JSX generic: \`<Adaptive<CustomTier>>\`.
Unlinked hook call: \`useStagedValue()\`.
Unlinked generic hook reference: \`useBreakpointValue<number, CustomTier>\`.
`

    const result = validateCrossLinks({
      rootDir: ROOT_DIR,
      canonicalExports: sharedCanonicalExports,
      parsedMdxCache,
      mdxOverrides: new Map([["docs/guides/tailwind-v4-breakpoints.mdx", doc]]),
    })

    const unlinkedInGuide = result.diagnostics.filter(
      (
        diag,
      ): diag is Extract<
        CrossLinkDiagnostic,
        { readonly kind: "unlinked-export-mention" }
      > =>
        diag.kind === "unlinked-export-mention" &&
        diag.docPath === "docs/guides/tailwind-v4-breakpoints.mdx",
    )

    expect(unlinkedInGuide.map((diag) => diag.rawCode)).toEqual([
      "<Adaptive />",
      '<Adaptive mobile="drawer">',
      "<Adaptive<CustomTier>>",
      "useStagedValue()",
      "useBreakpointValue<number, CustomTier>",
    ])

    // Confirm stock shadcn primitives do not match exportMap
    for (const stockName of [
      "Dialog",
      "Drawer",
      "Sheet",
      "Popover",
      "Sidebar",
      "Calendar",
      "Button",
      "Input",
    ]) {
      expect(
        extractExportMentionSymbol(stockName, sharedCanonicalExports.exportMap),
      ).toBeNull()
    }
  })

  it("rejects an export mention linked to the wrong route or missing its #<exportname> anchor", () => {
    const doc = `---
title: Wrong Target
description: Negative test for missing anchor or wrong route.
---

Missing anchor: [\`Adaptive\`](/docs/components/adaptive).
Wrong anchor slug: [\`useResponsiveSurface\`](/docs/reference/hooks#use-responsive-surface).
Wrong route: [\`useStagedValue\`](/docs/components/adaptive#usestagedvalue).
`

    const result = validateCrossLinks({
      rootDir: ROOT_DIR,
      canonicalExports: sharedCanonicalExports,
      parsedMdxCache,
      mdxOverrides: new Map([["docs/guides/tailwind-v4-breakpoints.mdx", doc]]),
    })

    const wrongTargets = result.diagnostics.filter(
      (
        diag,
      ): diag is Extract<
        CrossLinkDiagnostic,
        { readonly kind: "wrong-export-link-target" }
      > =>
        diag.kind === "wrong-export-link-target" &&
        diag.docPath === "docs/guides/tailwind-v4-breakpoints.mdx",
    )

    expect(
      wrongTargets.map((diag) => ({
        symbol: diag.symbol,
        foundHref: diag.foundHref,
        expectedHref: diag.expectedHref,
      })),
    ).toEqual([
      {
        symbol: "Adaptive",
        foundHref: "/docs/components/adaptive",
        expectedHref: "/docs/components/adaptive#adaptive",
      },
      {
        symbol: "useResponsiveSurface",
        foundHref: "/docs/reference/hooks#use-responsive-surface",
        expectedHref: "/docs/reference/hooks#useresponsivesurface",
      },
      {
        symbol: "useStagedValue",
        foundHref: "/docs/components/adaptive#usestagedvalue",
        expectedHref: "/docs/reference/hooks#usestagedvalue",
      },
    ])
  })

  it("rejects a component Reference export entry, a hook Reference entry, and a style Reference entry with no Learn link", () => {
    const syntheticCheckbox = `---
title: Checkbox
description: Synthetic component doc with no Learn link.
---

## API Reference

### \`Checkbox\`

Renders a checkbox with no Learn link at all.
`

    const syntheticHooks = readRepoFile("docs/reference/hooks.mdx").replace(
      /### `useStagedValue`[\s\S]*?(?=\n## |\n### |$)/,
      `### \`useStagedValue\`\n\nBuffers a draft value with no Learn link.\n`,
    )

    const syntheticStyles = `---
title: Styles
description: Synthetic styles doc missing Learn links.
---

## \`adaptive-overlay-css\`

Overlay CSS with no Learn link.

## \`patterns\`

Patterns CSS with no Learn link.
`

    const result = validateCrossLinks({
      rootDir: ROOT_DIR,
      canonicalExports: sharedCanonicalExports,
      parsedMdxCache,
      mdxOverrides: new Map([
        ["docs/components/extended-checkbox.mdx", syntheticCheckbox],
        ["docs/reference/hooks.mdx", syntheticHooks],
        ["docs/reference/styles.mdx", syntheticStyles],
      ]),
    })

    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "missing-learn-backlink" &&
          diag.docPath === "docs/components/extended-checkbox.mdx" &&
          diag.entryName === "Checkbox",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "missing-learn-backlink" &&
          diag.docPath === "docs/reference/hooks.mdx" &&
          diag.entryName === "useStagedValue",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "missing-learn-backlink" &&
          diag.docPath === "docs/reference/styles.mdx" &&
          diag.entryName === "adaptive-overlay-css",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "missing-learn-backlink" &&
          diag.docPath === "docs/reference/styles.mdx" &&
          diag.entryName === "patterns",
      ),
    ).toBe(true)
  })

  it("rejects Reference entries linking only to another Reference page or to a Learn chapter without a #<anchor> concept heading", () => {
    const syntheticCheckbox = `---
title: Checkbox
description: Synthetic component doc linking only to Reference and bare Learn chapter.
---

## API Reference

### \`Checkbox\`

See [FacetedFilter](/docs/components/faceted-filter#facetedfilter), [Hooks](/docs/reference/hooks#usestagedvalue), and [Overlay Sessions](/docs/learn/overlay-sessions).
`

    const syntheticStyles = `---
title: Styles
description: Synthetic styles doc with bare Learn chapter link and broken Learn anchor.
---

## \`adaptive-overlay-css\`

See [Overlay Sessions](/docs/learn/overlay-sessions) and [Adaptive](/docs/components/adaptive#adaptive).

## \`patterns\`

See [Nonexistent Concept](/docs/learn/styling#does-not-exist).
`

    const result = validateCrossLinks({
      rootDir: ROOT_DIR,
      canonicalExports: sharedCanonicalExports,
      parsedMdxCache,
      mdxOverrides: new Map([
        ["docs/components/extended-checkbox.mdx", syntheticCheckbox],
        ["docs/reference/styles.mdx", syntheticStyles],
      ]),
    })

    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "missing-learn-backlink" &&
          diag.docPath === "docs/components/extended-checkbox.mdx" &&
          diag.entryName === "Checkbox",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "missing-learn-backlink" &&
          diag.docPath === "docs/reference/styles.mdx" &&
          diag.entryName === "adaptive-overlay-css",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "broken-learn-backlink-anchor" &&
          diag.docPath === "docs/reference/styles.mdx" &&
          diag.entryName === "patterns",
      ),
    ).toBe(true)

    expect(parseLearnConceptLink("/docs/learn/overlay-sessions")).toBeNull()
    expect(parseLearnConceptLink("/docs/learn/overlay-sessions#")).toBeNull()
    expect(
      parseLearnConceptLink("/docs/components/adaptive#adaptive"),
    ).toBeNull()
    expect(
      parseLearnConceptLink("/docs/reference/hooks#usestagedvalue"),
    ).toBeNull()
    expect(
      parseLearnConceptLink("/docs/learn/overlay-sessions#overlay-session"),
    ).toEqual({
      route: "/docs/learn/overlay-sessions",
      anchor: "overlay-session",
    })
  })
})
