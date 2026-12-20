import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import { GRID_BREAKPOINTS } from "@/components/ui/shadcn-extended/grid-breakpoints"

import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../../../tests/setup/rolldown-bundle-helper"
import {
  GridBreakpointScope,
  useGridBreakpointScope,
} from "../../prototypes/grid-breakpoint-scope"
import { ResponsiveProviderGridBridge } from "../../prototypes/responsive-provider-grid-bridge"
import {
  DEFAULT_CONTAINER_BREAKPOINTS,
  DEFAULT_VIEWPORT_BREAKPOINTS,
  discoverHostBreakpoints,
  escapeCssIdent,
  generateScopeCss,
  getActiveScopeRuleCount,
  getAdoptedScopeCssText,
  getAdoptedScopeSheetCount,
  removeScopeRule,
  upsertScopeRule,
  validateBreakpointLength,
} from "../../prototypes/scope-engine"
import type { UseGridBreakpointScopeResult } from "../../prototypes/types"

interface MockStyleRule {
  readonly style: { getPropertyValue(prop: string): string }
  readonly cssRules?: readonly MockRule[]
}

interface MockMediaRule {
  readonly media: { readonly mediaText: string }
  readonly conditionText?: string
  readonly cssRules: readonly MockRule[]
}

interface MockContainerRule {
  readonly containerName?: string
  readonly containerQuery?: string
  readonly conditionText: string
  readonly cssRules: readonly MockRule[]
}

interface MockLayerBlockRule {
  readonly name: string
  readonly cssRules: readonly MockRule[]
}

interface MockScopeRule {
  readonly start: string
  readonly end?: string
  readonly cssRules: readonly MockRule[]
}

type MockRule =
  | MockStyleRule
  | MockMediaRule
  | MockContainerRule
  | MockLayerBlockRule
  | MockScopeRule

function makeStyleRule(decls: Record<string, string>): MockStyleRule {
  return {
    style: {
      getPropertyValue(prop: string) {
        return decls[prop] ?? ""
      },
    },
  }
}

function makeMockDocument(options: {
  readonly sheets?: readonly (
    | { readonly cssRules: readonly MockRule[] }
    | { readonly throwsSecurityError: true }
  )[]
  readonly rootTokens?: Readonly<Record<string, string>>
}): Document {
  const styleSheets = (options.sheets ?? []).map((sheet) => {
    if ("throwsSecurityError" in sheet) {
      return {
        get cssRules() {
          throw new DOMException(
            "Cannot access rules on cross-origin stylesheet",
            "SecurityError",
          )
        },
      }
    }
    return sheet
  })
  const rootTokens = options.rootTokens ?? {}
  const docElement = {}
  return {
    styleSheets,
    adoptedStyleSheets: [],
    documentElement: docElement,
    defaultView: {
      getComputedStyle(el: unknown) {
        if (el !== docElement) {
          return { getPropertyValue: () => "" }
        }
        return {
          getPropertyValue(prop: string) {
            return rootTokens[prop] ?? ""
          },
        }
      },
    },
  } as unknown as Document
}

describe("validateBreakpointLength", () => {
  it("accepts positive finite CSS length values with safe units and trims surrounding whitespace", () => {
    expect(validateBreakpointLength("816px")).toBe("816px")
    expect(validateBreakpointLength(" 48rem ")).toBe("48rem")
    expect(validateBreakpointLength("40.5em")).toBe("40.5em")
    expect(validateBreakpointLength(".75rem")).toBe(".75rem")
    expect(validateBreakpointLength("50vw")).toBe("50vw")
    expect(validateBreakpointLength("30cqi")).toBe("30cqi")
    expect(validateBreakpointLength("12Q")).toBe("12Q")
  })

  it("rejects empty, zero, negative, malformed, non-string, and CSS injection inputs with a deduplicated dev warning", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    expect(
      validateBreakpointLength("", { mode: "viewport", tier: "md" }),
    ).toBeNull()
    expect(
      validateBreakpointLength("0px", { mode: "viewport", tier: "md" }),
    ).toBeNull()
    expect(
      validateBreakpointLength("0.0rem", { mode: "viewport", tier: "md" }),
    ).toBeNull()
    expect(
      validateBreakpointLength("-10px", { mode: "viewport", tier: "md" }),
    ).toBeNull()
    expect(
      validateBreakpointLength("abc", { mode: "viewport", tier: "md" }),
    ).toBeNull()
    expect(
      validateBreakpointLength("816 px", { mode: "viewport", tier: "md" }),
    ).toBeNull()
    expect(
      validateBreakpointLength("816px) { body { color: red; } } (", {
        mode: "viewport",
        tier: "md",
      }),
    ).toBeNull()
    expect(
      validateBreakpointLength("816px; color: red", {
        mode: "viewport",
        tier: "md",
      }),
    ).toBeNull()
    expect(
      validateBreakpointLength("10px\n}", { mode: "viewport", tier: "md" }),
    ).toBeNull()
    expect(
      validateBreakpointLength("url(https://evil.test)", {
        mode: "viewport",
        tier: "md",
      }),
    ).toBeNull()
    expect(
      validateBreakpointLength("calc(48rem + 2px)", {
        mode: "viewport",
        tier: "md",
      }),
    ).toBeNull()
    expect(
      validateBreakpointLength(816, { mode: "viewport", tier: "md" }),
    ).toBeNull()

    const countAfterFirstPass = warnSpy.mock.calls.length
    expect(countAfterFirstPass).toBe(12)

    // Repeating the same invalid input must be deduplicated.
    expect(
      validateBreakpointLength("abc", { mode: "viewport", tier: "md" }),
    ).toBeNull()
    expect(warnSpy.mock.calls.length).toBe(countAfterFirstPass)

    // Silent mode suppresses warnings.
    expect(
      validateBreakpointLength("not-a-length-silent", { silent: true }),
    ).toBeNull()
    expect(warnSpy.mock.calls.length).toBe(countAfterFirstPass)
  })
})

describe("discoverHostBreakpoints", () => {
  it("falls back to canonical Tailwind v4 defaults when no document is provided", () => {
    const baseline = discoverHostBreakpoints(null)
    expect(baseline.viewport.widths).toEqual(DEFAULT_VIEWPORT_BREAKPOINTS)
    expect(baseline.container.widths).toEqual(DEFAULT_CONTAINER_BREAKPOINTS)
    expect(baseline.viewport.hasAuthoritativeCssom).toBe(false)
    expect(baseline.container.hasAuthoritativeCssom).toBe(false)
    expect(baseline.viewport.deletedTiers.size).toBe(0)
    expect(baseline.container.deletedTiers.size).toBe(0)
  })

  it("discovers customized @theme widths, custom registered keys, and deleted host variants via same-origin CSSOM declaration values without relying on selectorText", () => {
    const customContainerTable = {
      ...GRID_BREAKPOINTS.container,
      card: {
        columns: "@card/grid-space:[--_grid-cols:var(--_gc-card)]",
        rows: "@card/grid-space:[--_grid-rows:var(--_gr-card)]",
        colStart:
          "@card/grid-space:[--_c-start-cq:var(--_cs-card)] @card/grid-space:[--_c-start-num-cq:var(--_csn-card)]",
        rowStart: "@card/grid-space:[--_r-start-cq:var(--_rs-card)]",
        colSpan: "@card/grid-space:[--_c-span-cq:var(--_cp-card)]",
        rowSpan: "@card/grid-space:[--_r-span-cq:var(--_rp-card)]",
        unitCell: "@card/grid-space:[--_sq-a-cq:var(--_sqa-cq-card)]",
        cutV: "@card/grid-space:[--_cut-v:var(--_cv-card)] @card/grid-space:[--_cut-v-tier:var(--_cvt-card)]",
        cutH: "@card/grid-space:[--_cut-h:var(--_ch-card)] @card/grid-space:[--_cut-h-tier:var(--_cht-card)]",
        markX:
          "@card/grid-space:[--_mxc-cq:var(--_mxc-c-card)] @card/grid-space:[--_mxk-cq:var(--_mxk-c-card)]",
        markY:
          "@card/grid-space:[--_myc-cq:var(--_myc-c-card)] @card/grid-space:[--_myk-cq:var(--_myk-c-card)]",
      },
    }

    const doc = makeMockDocument({
      sheets: [
        {
          cssRules: [
            {
              name: "utilities",
              cssRules: [
                {
                  media: { mediaText: "(width >= 42rem)" },
                  cssRules: [
                    makeStyleRule({ "--_grid-cols": "var(--_gc-sm)" }),
                  ],
                },
                {
                  media: { mediaText: "(min-width: 48rem)" },
                  cssRules: [
                    makeStyleRule({ "--_c-start-vp": "var(--_cs-md)" }),
                  ],
                },
                // lg is intentionally omitted (deleted via --breakpoint-lg: initial)
                {
                  media: { mediaText: "(width >= 80rem)" },
                  cssRules: [
                    makeStyleRule({ "--_mxc-vp": "var(--_mxc-v-xl)" }),
                  ],
                },
                {
                  media: { mediaText: "(width >= 96rem)" },
                  cssRules: [
                    makeStyleRule({ "--_grid-cols": "var(--_gc-2xl)" }),
                  ],
                },
                {
                  containerName: "grid-space",
                  containerQuery: "(width >= 22rem)",
                  conditionText: "grid-space (width >= 22rem)",
                  cssRules: [
                    makeStyleRule({ "--_grid-cols": "var(--_gc-card)" }),
                  ],
                },
                {
                  containerName: "grid-space",
                  conditionText: "grid-space (min-width: 30rem)",
                  cssRules: [
                    makeStyleRule({ "--_grid-cols": "var(--_gc-md)" }),
                  ],
                },
                // Non-grid-space container must be ignored!
                {
                  containerName: "sidebar",
                  containerQuery: "(width >= 99rem)",
                  conditionText: "sidebar (width >= 99rem)",
                  cssRules: [
                    makeStyleRule({ "--_grid-cols": "var(--_gc-md)" }),
                  ],
                },
              ],
            },
            // Any @scope block in styleSheets must be ignored so overrides never self-pollute.
            {
              start: '([data-grid-bp-vp="vp-1"])',
              end: "([data-grid-bp-vp])",
              cssRules: [
                {
                  media: { mediaText: "(width >= 999px)" },
                  cssRules: [
                    makeStyleRule({ "--_grid-cols": "var(--_gc-md)" }),
                  ],
                },
              ],
            },
          ],
        },
      ],
    })

    const baseline = discoverHostBreakpoints(doc, {
      container: customContainerTable,
    })

    expect(baseline.viewport.hasAuthoritativeCssom).toBe(true)
    expect(baseline.viewport.widths.sm).toBe("42rem")
    expect(baseline.viewport.widths.md).toBe("48rem")
    expect(baseline.viewport.widths.xl).toBe("80rem")
    expect(baseline.viewport.widths["2xl"]).toBe("96rem")
    // Deleted host variant lg MUST NOT be resurrected to canonical 64rem!
    expect(baseline.viewport.widths.lg).toBeUndefined()
    expect(baseline.viewport.deletedTiers.has("lg")).toBe(true)

    expect(baseline.container.hasAuthoritativeCssom).toBe(true)
    expect(baseline.container.widths.card).toBe("22rem")
    expect(baseline.container.widths.md).toBe("30rem")
    expect(baseline.container.deletedTiers.has("sm")).toBe(true)
  })

  it("handles cross-origin SecurityError gracefully by falling back to :root tokens and canonical Tailwind defaults", () => {
    const doc = makeMockDocument({
      sheets: [{ throwsSecurityError: true }],
      rootTokens: {
        "--breakpoint-sm": "44rem",
        "--container-md": "31rem",
      },
    })

    const baseline = discoverHostBreakpoints(doc)

    expect(baseline.viewport.hadCrossOriginError).toBe(true)
    expect(baseline.viewport.hasAuthoritativeCssom).toBe(false)
    expect(baseline.viewport.widths.sm).toBe("44rem")
    expect(baseline.viewport.widths.md).toBe("48rem")
    expect(baseline.viewport.widths.lg).toBe("64rem")
    expect(baseline.viewport.deletedTiers.size).toBe(0)

    expect(baseline.container.hadCrossOriginError).toBe(true)
    expect(baseline.container.hasAuthoritativeCssom).toBe(false)
    expect(baseline.container.widths.md).toBe("31rem")
    expect(baseline.container.widths.sm).toBe("24rem")
  })
})

describe("escapeCssIdent & generateScopeCss", () => {
  it("escapes Tailwind arbitrary-property utility tokens per CSSOM identifier rules (including leading digits and @)", () => {
    expect(escapeCssIdent("2xl:[--_grid-cols:var(--_gc-2xl)]")).toBe(
      "\\32 xl\\:\\[--_grid-cols\\:var\\(--_gc-2xl\\)\\]",
    )
    expect(
      escapeCssIdent("@3xs/grid-space:[--_grid-cols:var(--_gc-3xs)]"),
    ).toBe("\\@3xs\\/grid-space\\:\\[--_grid-cols\\:var\\(--_gc-3xs\\)\\]")
    expect(escapeCssIdent("md:[--_c-start-vp:var(--_cs-md)]")).toBe(
      "md\\:\\[--_c-start-vp\\:var\\(--_cs-md\\)\\]",
    )
  })

  it("emits explicit donut @scope with :where() (0,0,0) mode-qualified resets, initial [data-grid-mark-tiers] reset, and full active-tier viewport ladder", () => {
    const css = generateScopeCss({
      mode: "viewport",
      scopeId: "vp-test-1",
      overrides: { md: "816px" },
    })

    // Explicit donut @scope (never implicit `@scope {`)
    expect(css).toContain(
      '@scope ([data-grid-bp-vp="vp-test-1"]) to ([data-grid-bp-vp]) {',
    )
    expect(css).not.toMatch(/@scope\s*\{/)
    expect(css).not.toContain("@layer")

    // Step 1: mode-qualified :where() resets for shared Grid & cut properties
    expect(css).toContain(
      ':where(:scope[data-slot="grid"][data-responsive="viewport"], [data-slot="grid"][data-responsive="viewport"])',
    )
    expect(css).toContain(
      ':where(:scope[data-slot="grid"][data-responsive="viewport"] > [data-slot="grid-cell"][data-solid], [data-slot="grid"][data-responsive="viewport"] > [data-slot="grid-cell"][data-solid])',
    )
    expect(css).not.toContain(':not([data-responsive="viewport"])')

    // Step 1: [data-grid-mark-tiers] MUST reset --_mxk-vp to initial (never 0)
    expect(css).toContain(
      ':where([data-grid-mark-tiers^="viewport:"]) { --_mxc-vp: initial; --_mxk-vp: initial; }',
    )

    // Step 2: full active-tier ladder in static key order with overridden md=816px
    const smIdx = css.indexOf("@media (width >= 40rem)")
    const mdIdx = css.indexOf("@media (width >= 816px)")
    const lgIdx = css.indexOf("@media (width >= 64rem)")
    const xlIdx = css.indexOf("@media (width >= 80rem)")
    const twoXlIdx = css.indexOf("@media (width >= 96rem)")
    expect(smIdx).toBeGreaterThan(0)
    expect(mdIdx).toBeGreaterThan(smIdx)
    expect(lgIdx).toBeGreaterThan(mdIdx)
    expect(xlIdx).toBeGreaterThan(lgIdx)
    expect(twoXlIdx).toBeGreaterThan(xlIdx)

    // All 16 declarations across the 11 slots emitted for overridden md
    expect(css).toContain("--_grid-cols: var(--_gc-md);")
    expect(css).toContain("--_grid-rows: var(--_gr-md);")
    expect(css).toContain("--_c-start-vp: var(--_cs-md);")
    expect(css).toContain("--_c-start-num-vp: var(--_csn-md);")
    expect(css).toContain("--_r-start-vp: var(--_rs-md);")
    expect(css).toContain("--_c-span-vp: var(--_cp-md);")
    expect(css).toContain("--_r-span-vp: var(--_rp-md);")
    expect(css).toContain("--_sq-a-vp: var(--_sqa-vp-md);")
    expect(css).toContain("--_cut-v: var(--_cv-md);")
    expect(css).toContain("--_cut-v-tier: var(--_cvt-md);")
    expect(css).toContain("--_cut-h: var(--_ch-md);")
    expect(css).toContain("--_cut-h-tier: var(--_cht-md);")
    expect(css).toContain("--_mxc-vp: var(--_mxc-v-md);")
    expect(css).toContain("--_mxk-vp: var(--_mxk-v-md);")
    expect(css).toContain("--_myc-vp: var(--_myc-v-md);")
    expect(css).toContain("--_myk-vp: var(--_myk-v-md);")
  })

  it("emits strictly container-qualified resets and @container grid-space queries without touching viewport grids", () => {
    const css = generateScopeCss({
      mode: "container",
      scopeId: "cq-test-1",
      overrides: { md: "480px" },
    })

    expect(css).toContain(
      '@scope ([data-grid-bp-cq="cq-test-1"]) to ([data-grid-bp-cq]) {',
    )
    expect(css).toContain(
      ':where(:scope[data-slot="grid"]:not([data-responsive="viewport"]), [data-slot="grid"]:not([data-responsive="viewport"]))',
    )
    expect(css).toContain(
      ':where(:scope[data-slot="grid"]:not([data-responsive="viewport"]) > [data-slot="grid-cell"][data-solid], [data-slot="grid"]:not([data-responsive="viewport"]) > [data-slot="grid-cell"][data-solid])',
    )
    expect(css).toContain(
      ':where([data-grid-mark-tiers^="container:"]) { --_mxc-cq: initial; --_mxk-cq: initial; }',
    )
    expect(css).toContain("@container grid-space (width >= 480px)")
    expect(css).not.toContain("@media")
  })

  it("omits deleted host variants from the ladder and supports custom breakpointTable keys like card", () => {
    const cardEntry = {
      columns: "@card/grid-space:[--_grid-cols:var(--_gc-card)]",
      rows: "@card/grid-space:[--_grid-rows:var(--_gr-card)]",
      colStart:
        "@card/grid-space:[--_c-start-cq:var(--_cs-card)] @card/grid-space:[--_c-start-num-cq:var(--_csn-card)]",
      rowStart: "@card/grid-space:[--_r-start-cq:var(--_rs-card)]",
      colSpan: "@card/grid-space:[--_c-span-cq:var(--_cp-card)]",
      rowSpan: "@card/grid-space:[--_r-span-cq:var(--_rp-card)]",
      unitCell: "@card/grid-space:[--_sq-a-cq:var(--_sqa-cq-card)]",
      cutV: "@card/grid-space:[--_cut-v:var(--_cv-card)] @card/grid-space:[--_cut-v-tier:var(--_cvt-card)]",
      cutH: "@card/grid-space:[--_cut-h:var(--_ch-card)] @card/grid-space:[--_cut-h-tier:var(--_cht-card)]",
      markX:
        "@card/grid-space:[--_mxc-cq:var(--_mxc-c-card)] @card/grid-space:[--_mxk-cq:var(--_mxk-c-card)]",
      markY:
        "@card/grid-space:[--_myc-cq:var(--_myc-c-card)] @card/grid-space:[--_myk-cq:var(--_myk-c-card)]",
    }
    const customContainerTable = {
      "3xs": GRID_BREAKPOINTS.container["3xs"],
      "2xs": GRID_BREAKPOINTS.container["2xs"],
      xs: GRID_BREAKPOINTS.container.xs,
      card: cardEntry,
      sm: GRID_BREAKPOINTS.container.sm,
      md: GRID_BREAKPOINTS.container.md,
      lg: GRID_BREAKPOINTS.container.lg,
      xl: GRID_BREAKPOINTS.container.xl,
      "2xl": GRID_BREAKPOINTS.container["2xl"],
      "3xl": GRID_BREAKPOINTS.container["3xl"],
      "4xl": GRID_BREAKPOINTS.container["4xl"],
      "5xl": GRID_BREAKPOINTS.container["5xl"],
      "6xl": GRID_BREAKPOINTS.container["6xl"],
      "7xl": GRID_BREAKPOINTS.container["7xl"],
    }

    const vpCss = generateScopeCss({
      mode: "viewport",
      scopeId: "vp-deleted",
      overrides: { md: "816px" },
      baseline: {
        widths: { sm: "42rem", md: "48rem", xl: "80rem", "2xl": "96rem" },
        deletedTiers: new Set(["lg"]),
        hasAuthoritativeCssom: true,
        hadCrossOriginError: false,
      },
    })

    expect(vpCss).toContain("@media (width >= 42rem)")
    expect(vpCss).toContain("@media (width >= 816px)")
    expect(vpCss).not.toContain("--_gc-lg")
    expect(vpCss).not.toContain("@media (width >= 64rem)")

    const cqCss = generateScopeCss({
      mode: "container",
      scopeId: "cq-custom",
      overrides: { md: "30rem" },
      breakpointTable: customContainerTable,
      baseline: {
        widths: {
          ...DEFAULT_CONTAINER_BREAKPOINTS,
          card: "22rem",
        },
        deletedTiers: new Set(),
        hasAuthoritativeCssom: true,
        hadCrossOriginError: false,
      },
    })

    expect(cqCss).toContain("@container grid-space (width >= 22rem)")
    expect(cqCss).toContain("--_grid-cols: var(--_gc-card);")
    expect(cqCss).toContain("@container grid-space (width >= 30rem)")
  })

  it("warns in dev when an override breaks ascending order (md >= lg) while preserving static key cascade order", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const css = generateScopeCss({
      mode: "viewport",
      scopeId: "vp-non-asc",
      overrides: { md: "1100px" },
    })

    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("Non-ascending")

    // Static key order MUST be preserved: md (1100px) still emitted BEFORE lg (64rem)
    const mdIdx = css.indexOf("@media (width >= 1100px)")
    const lgIdx = css.indexOf("@media (width >= 64rem)")
    expect(mdIdx).toBeGreaterThan(0)
    expect(lgIdx).toBeGreaterThan(mdIdx)
  })

  it("returns empty string when overrides are empty", () => {
    expect(
      generateScopeCss({
        mode: "viewport",
        scopeId: "vp-empty",
        overrides: {},
      }),
    ).toBe("")
  })
})

describe("ref-counted adoptedStyleSheets manager", () => {
  class FakeCSSStyleSheet {
    text = ""
    replaceCalls = 0
    replaceSync(next: string) {
      this.text = next
      this.replaceCalls += 1
    }
  }

  function makeAdoptableDoc(): {
    doc: Document
    existingSheet: FakeCSSStyleSheet
  } {
    const existingSheet = new FakeCSSStyleSheet()
    const doc = {
      adoptedStyleSheets: [existingSheet],
      styleSheets: [],
      defaultView: {
        CSSStyleSheet: FakeCSSStyleSheet,
      },
    } as unknown as Document
    return { doc, existingSheet }
  }

  it("shares a single CSSStyleSheet across multiple scopes per document, updates in place, and tears down cleanly to 0 sheets", () => {
    const { doc, existingSheet } = makeAdoptableDoc()
    const { doc: otherDoc } = makeAdoptableDoc()

    expect(getAdoptedScopeSheetCount(doc)).toBe(0)
    expect(getActiveScopeRuleCount(doc)).toBe(0)

    const css1 = generateScopeCss({
      mode: "viewport",
      scopeId: "vp-1",
      overrides: { md: "816px" },
    })
    const css2 = generateScopeCss({
      mode: "container",
      scopeId: "cq-1",
      overrides: { md: "480px" },
    })
    const css3 = generateScopeCss({
      mode: "viewport",
      scopeId: "vp-2",
      overrides: { sm: "600px" },
    })

    upsertScopeRule(doc, "viewport", "vp-1", css1)
    expect(getAdoptedScopeSheetCount(doc)).toBe(1)
    expect(getActiveScopeRuleCount(doc)).toBe(1)
    expect(doc.adoptedStyleSheets).toHaveLength(2)
    expect(doc.adoptedStyleSheets[0]).toBe(existingSheet)

    upsertScopeRule(doc, "container", "cq-1", css2)
    upsertScopeRule(doc, "viewport", "vp-2", css3)
    expect(getAdoptedScopeSheetCount(doc)).toBe(1)
    expect(getActiveScopeRuleCount(doc)).toBe(3)
    expect(doc.adoptedStyleSheets).toHaveLength(2)

    // Unrelated document remains isolated at 0 sheets.
    expect(getAdoptedScopeSheetCount(otherDoc)).toBe(0)
    expect(getActiveScopeRuleCount(otherDoc)).toBe(0)

    const managedSheet = doc
      .adoptedStyleSheets[1] as unknown as FakeCSSStyleSheet
    const callsBeforeNoop = managedSheet.replaceCalls
    // Re-upserting identical CSS is a no-op (no redundant replaceSync).
    upsertScopeRule(doc, "viewport", "vp-1", css1)
    expect(managedSheet.replaceCalls).toBe(callsBeforeNoop)

    // Updating vp-1 replaces in place without creating another stylesheet.
    const css1Updated = generateScopeCss({
      mode: "viewport",
      scopeId: "vp-1",
      overrides: { md: "840px" },
    })
    upsertScopeRule(doc, "viewport", "vp-1", css1Updated)
    expect(getAdoptedScopeSheetCount(doc)).toBe(1)
    expect(getAdoptedScopeCssText(doc)).toContain("@media (width >= 840px)")
    expect(getAdoptedScopeCssText(doc)).not.toContain("@media (width >= 816px)")

    // Removing scopes decrements cleanly; removing the last one detaches the sheet.
    removeScopeRule(doc, "viewport", "vp-1")
    expect(getAdoptedScopeSheetCount(doc)).toBe(1)
    expect(getActiveScopeRuleCount(doc)).toBe(2)

    removeScopeRule(doc, "container", "cq-1")
    removeScopeRule(doc, "viewport", "vp-2")
    expect(getAdoptedScopeSheetCount(doc)).toBe(0)
    expect(getActiveScopeRuleCount(doc)).toBe(0)
    expect(getAdoptedScopeCssText(doc)).toBe("")
    expect(doc.adoptedStyleSheets).toEqual([existingSheet])
  })
})

describe("GridBreakpointScope, useGridBreakpointScope, and ResponsiveProviderGridBridge (SSR & contracts)", () => {
  it("renders a stable display:contents wrapper with deterministic scope attributes and zero SSR warnings", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const inactiveHtml = renderToString(
      createElement(
        GridBreakpointScope,
        { "data-testid": "scope-inactive" },
        createElement("span", null, "child"),
      ),
    )
    expect(inactiveHtml).toContain('data-testid="scope-inactive"')
    expect(inactiveHtml).toContain("display:contents")
    expect(inactiveHtml).not.toContain("data-grid-bp-vp")
    expect(inactiveHtml).not.toContain("data-grid-bp-cq")

    const activeHtml = renderToString(
      createElement(
        GridBreakpointScope,
        {
          viewport: { md: "816px" },
          container: { md: "480px" },
          "data-testid": "scope-active",
        },
        createElement("span", null, "child"),
      ),
    )
    expect(activeHtml).toContain('data-testid="scope-active"')
    expect(activeHtml).toContain("display:contents")
    expect(activeHtml).toMatch(/data-grid-bp-vp="vp-[^"]+"/)
    expect(activeHtml).toMatch(/data-grid-bp-cq="cq-[^"]+"/)

    // SSR renders must never warn about useLayoutEffect or hydration.
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("merges nested partial overrides, creates explicit reset-to-host boundaries on null, and keeps viewport/container independent", () => {
    const captured: Record<string, UseGridBreakpointScopeResult> = {}

    function Probe({
      label,
      viewport,
      container,
    }: {
      label: string
      viewport?: { md?: string | null; sm?: string | null } | null
      container?: { md?: string | null } | null
    }) {
      captured[label] = useGridBreakpointScope({ viewport, container })
      return null
    }

    renderToString(
      createElement(
        GridBreakpointScope,
        { viewport: { sm: "600px", md: "816px" }, container: { sm: "360px" } },
        createElement(Probe, { label: "passthrough" }),
        createElement(Probe, {
          label: "partial-clear-md",
          viewport: { md: null },
        }),
        createElement(Probe, {
          label: "clear-all-parent-keys",
          viewport: { sm: null, md: null },
        }),
        createElement(Probe, {
          label: "full-reset-host",
          viewport: null,
        }),
        createElement(Probe, {
          label: "container-only",
          container: { md: "480px" },
        }),
      ),
    )

    // Passthrough inherits effective overrides without creating a redundant attribute.
    expect(captured.passthrough?.effectiveViewportOverrides).toEqual({
      sm: "600px",
      md: "816px",
    })
    expect(captured.passthrough?.scopeProps).toEqual({})
    expect(captured.passthrough?.activeViewportScopeId).toBeUndefined()

    // Clearing only md preserves sm and allocates an inner active viewport scope.
    expect(captured["partial-clear-md"]?.effectiveViewportOverrides).toEqual({
      sm: "600px",
    })
    expect(captured["partial-clear-md"]?.activeViewportScopeId).toBeDefined()
    expect(captured["partial-clear-md"]?.scopeProps["data-grid-bp-vp"]).toBe(
      captured["partial-clear-md"]?.activeViewportScopeId,
    )

    // Clearing every parent key back to null creates a "host" donut boundary with 0 rules.
    expect(
      captured["clear-all-parent-keys"]?.effectiveViewportOverrides,
    ).toEqual({})
    expect(
      captured["clear-all-parent-keys"]?.activeViewportScopeId,
    ).toBeUndefined()
    expect(
      captured["clear-all-parent-keys"]?.scopeProps["data-grid-bp-vp"],
    ).toBe("host")

    // Explicit viewport={null} creates a "host" donut limit boundary with no active rule.
    expect(captured["full-reset-host"]?.effectiveViewportOverrides).toEqual({})
    expect(captured["full-reset-host"]?.activeViewportScopeId).toBeUndefined()
    expect(captured["full-reset-host"]?.scopeProps["data-grid-bp-vp"]).toBe(
      "host",
    )

    // Container override leaves viewport untouched (passthrough) and merges container overrides.
    expect(
      captured["container-only"]?.scopeProps["data-grid-bp-vp"],
    ).toBeUndefined()
    expect(captured["container-only"]?.activeContainerScopeId).toBeDefined()
    expect(captured["container-only"]?.effectiveContainerOverrides).toEqual({
      sm: "360px",
      md: "480px",
    })
  })

  it("bridges only overridden Grid viewport keys from ResponsiveProvider and stays inactive when none are overridden", () => {
    const defaultHtml = renderToString(
      createElement(ResponsiveProvider, {
        children: createElement(
          ResponsiveProviderGridBridge,
          { "data-testid": "bridge-default" },
          createElement("span", null, "grid"),
        ),
      }),
    )
    expect(defaultHtml).not.toContain("data-grid-bp-vp")
    expect(defaultHtml).not.toContain("data-grid-bp-cq")

    const customNonGridHtml = renderToString(
      createElement(ResponsiveProvider, {
        breakpoints: { tablet: "700px", desktop: "1200px" },
        defaultResponsive: "desktop",
        ssrBreakpoint: "desktop",
        children: createElement(
          ResponsiveProviderGridBridge,
          { "data-testid": "bridge-custom" },
          createElement("span", null, "grid"),
        ),
      }),
    )
    expect(customNonGridHtml).not.toContain("data-grid-bp-vp")

    let bridgedCapture: UseGridBreakpointScopeResult | undefined
    function CaptureChild() {
      bridgedCapture = useGridBreakpointScope()
      return null
    }

    const overriddenHtml = renderToString(
      createElement(ResponsiveProvider, {
        breakpoints: { md: "816px" },
        children: createElement(
          ResponsiveProviderGridBridge,
          {
            container: { md: "480px" },
            "data-testid": "bridge-active",
          },
          createElement(CaptureChild),
        ),
      }),
    )
    expect(overriddenHtml).toMatch(/data-grid-bp-vp="vp-[^"]+"/)
    expect(overriddenHtml).toMatch(/data-grid-bp-cq="cq-[^"]+"/)
    expect(bridgedCapture?.effectiveViewportOverrides).toEqual({ md: "816px" })
    expect(bridgedCapture?.effectiveContainerOverrides).toEqual({ md: "480px" })
  })
})

describe("base Grid Rolldown bundle isolation", () => {
  it(
    "ships 0 B of scope-engine, GridBreakpointScope, or ResponsiveProvider code in a base Grid production bundle",
    { timeout: 20_000 },
    async () => {
      const bundle = await bundleFixture(`
import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"

export function BaseGridOnly() {
  return (
    <Grid responsive="viewport" columns={{ base: 1, sm: 2, md: 3 }}>
      <GridCell colSpan={{ base: 1, md: 2 }}>One</GridCell>
      <GridCell>Two</GridCell>
      <GridMark x={{ base: 1, md: 2 }} y={1} />
    </Grid>
  )
}
`)
      expect(
        findActiveModulesMatching(
          bundle,
          /registry\/shadcn\/ui\/layout\/grid\//,
        ).length,
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(
          bundle,
          /(?:scope-engine|grid-breakpoint-scope|responsive-provider-grid-bridge|responsive-provider|use-responsive-surface|responsive-engine)/i,
        ),
      ).toEqual([])
      expect(bundle.code).not.toMatch(
        /adoptedStyleSheets|data-grid-bp-vp|data-grid-bp-cq|matchMedia|ResizeObserver/,
      )
    },
  )

  it(
    "ships 0 B of Core (ResponsiveProvider / responsive-engine) in standalone Mechanism A GridBreakpointScope bundles",
    { timeout: 20_000 },
    async () => {
      const bundle = await bundleFixture(`
import { GridBreakpointScope, useGridBreakpointScope } from "${import.meta.dirname}/../../prototypes/grid-breakpoint-scope"

export { GridBreakpointScope, useGridBreakpointScope }
`)
      expect(
        findActiveModulesMatching(
          bundle,
          /research\/grid-live-breakpoints-450\/prototypes\/scope-engine\.ts/,
        ).length,
      ).toBe(1)
      expect(findActiveModulesMatching(bundle, /registry\/core\//)).toEqual([])
      expect(bundle.code).not.toMatch(
        /ResponsiveProvider|matchMedia|ResizeObserver/,
      )
    },
  )
})
