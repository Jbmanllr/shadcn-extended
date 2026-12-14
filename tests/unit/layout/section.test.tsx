import fs from "node:fs"
import path from "node:path"
import { createRef } from "react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  SECTION_ELEMENTS,
  Section,
  type SectionElement,
} from "@/components/ui/shadcn-extended/section"

import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import {
  extractCssRuleBlocks,
  parseCssDeclarationMap,
  splitTopLevelCssSelectors,
  stripCssComments,
} from "../../../scripts/lib/css-syntax.mjs"
import { validateManifestCssMirrorSync } from "../../../scripts/lib/governance-invariants.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { validateInstalledConsumerCss } from "../../../scripts/lib/verify-cli-fixtures.mjs"
import { formatRegistryCssTree } from "../../../apps/docs/src/lib/catalog/installation"
import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../setup/rolldown-bundle-helper"

const SECTION_MANIFEST_REL = "registry/shadcn/ui/layout/section.manifest.json"
const SECTION_MANIFEST_PATH = path.join(ROOT_DIR, SECTION_MANIFEST_REL)

interface EdgeMarkupCounts {
  readonly wrappers: number
  readonly excludedSideElements: number
}

function countSectionEdgeMarkup(
  markup: string,
  expectedHostCount: number,
  expectedContentCount: number,
): EdgeMarkupCounts {
  const openTags = [...markup.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)]
  const sectionHostTags = openTags.filter((match) =>
    /\bdata-slot="section"/.test(match[2] ?? ""),
  )
  const totalElements = openTags.length
  const expectedMinimumElements = expectedHostCount + expectedContentCount
  const wrappers = Math.max(0, totalElements - expectedMinimumElements)
  const excludedSideElements = openTags.filter((match) => {
    const attrs = match[2] ?? ""
    return (
      /\bdata-section-rule\b/.test(attrs) ||
      /\bdata-rule-(?:top|bottom)\b/.test(attrs) ||
      /\baria-hidden="true"/.test(attrs)
    )
  }).length
  expect(sectionHostTags).toHaveLength(expectedHostCount)
  return { wrappers, excludedSideElements }
}

function countCssSelectorOccurrences(
  cssSource: string,
  selector: string,
): number {
  const blocks = extractCssRuleBlocks(stripCssComments(cssSource))
  let count = 0
  for (const block of blocks) {
    for (const sel of splitTopLevelCssSelectors(block.prelude)) {
      if (sel.replace(/\s+/g, " ").trim() === selector) {
        count += 1
      }
    }
  }
  return count
}

describe("Section SSR markup, polymorphism, reserved attributes, and edge budgets", () => {
  it("renders a single default <section data-slot='section'> with rules omitted or false", () => {
    const defaultHtml = renderToString(
      <Section>
        <h2>Overview</h2>
      </Section>,
    )
    expect(defaultHtml).toBe(
      '<section class="relative w-full" data-slot="section"><h2>Overview</h2></section>',
    )
    expect(defaultHtml).not.toContain("data-rules")

    const explicitFalseHtml = renderToString(
      <Section rules={false}>
        <h2>Overview</h2>
      </Section>,
    )
    expect(explicitFalseHtml).toBe(defaultHtml)
  })

  it("sets data-rules only for eligible sides (true, shorthand, top, bottom)", () => {
    const shorthandHtml = renderToString(
      <Section rules>
        <p>Both</p>
      </Section>,
    )
    const explicitTrueHtml = renderToString(
      <Section rules={true}>
        <p>Both</p>
      </Section>,
    )
    const topHtml = renderToString(
      <Section rules="top">
        <p>Top</p>
      </Section>,
    )
    const bottomHtml = renderToString(
      <Section rules="bottom">
        <p>Bottom</p>
      </Section>,
    )

    expect(shorthandHtml).toContain('data-rules="top bottom"')
    expect(explicitTrueHtml).toBe(shorthandHtml)
    expect(topHtml).toContain('data-rules="top"')
    expect(topHtml).not.toContain("bottom")
    expect(bottomHtml).toContain('data-rules="bottom"')
    expect(bottomHtml).not.toContain("top")
  })

  it("renders all nine ADR-0032 native host elements while keeping data-slot='section'", () => {
    expect(SECTION_ELEMENTS).toEqual([
      "div",
      "section",
      "article",
      "aside",
      "header",
      "footer",
      "main",
      "nav",
      "form",
    ])

    for (const tag of SECTION_ELEMENTS) {
      const html = renderToString(
        <Section as={tag} id={`band-${tag}`} dir="rtl">
          <p>{tag}</p>
        </Section>,
      )
      expect(html.startsWith(`<${tag} `)).toBe(true)
      expect(html.endsWith(`</${tag}>`)).toBe(true)
      expect(html).toContain('data-slot="section"')
      expect(html).toContain(`id="band-${tag}"`)
      expect(html).toContain('dir="rtl"')
    }

    const formHtml = renderToString(
      <Section as="form" action="/subscribe" method="post" noValidate>
        <input name="email" type="email" />
      </Section>,
    )
    expect(formHtml).toContain('action="/subscribe"')
    expect(formHtml).toContain('method="post"')
    expect(formHtml).toMatch(/novalidate/i)
  })

  it("protects reserved data-slot and data-rules against untyped and narrowed spreads while forwarding unrelated data-* attributes", () => {
    const untypedConflict: Record<string, unknown> = {
      "data-slot": "forged-slot",
      "data-rules": "top bottom",
      "data-testid": "hero-band",
      "data-category": "marketing",
    }

    const offHtml = renderToString(
      <Section {...(untypedConflict as object)}>
        <p>Plain</p>
      </Section>,
    )
    expect(offHtml).toContain('data-slot="section"')
    expect(offHtml).not.toContain("forged-slot")
    expect(offHtml).not.toContain("data-rules")
    expect(offHtml).toContain('data-testid="hero-band"')
    expect(offHtml).toContain('data-category="marketing"')

    const narrowedConflict: {
      readonly id: string
      readonly className?: string
    } = {
      id: "narrow-band",
      className: "bg-muted",
      ...({
        "data-slot": "override",
        "data-rules": "top bottom",
        "data-testid": "narrow-test",
        "data-category": "article",
      } as object),
    }

    const topOnlyHtml = renderToString(
      <Section rules="top" {...narrowedConflict}>
        <p>Top only</p>
      </Section>,
    )
    expect(topOnlyHtml).toContain('data-slot="section"')
    expect(topOnlyHtml).toContain('data-rules="top"')
    expect(topOnlyHtml).not.toContain('data-rules="top bottom"')
    expect(topOnlyHtml).toContain('data-testid="narrow-test"')
    expect(topOnlyHtml).toContain('data-category="article"')
    expect(topOnlyHtml).toContain("bg-muted")

    // Untyped unsupported host falls back safely to <section>
    const badHostProps: Record<string, unknown> = { as: "ul" }
    const fallbackHtml = renderToString(
      <Section {...(badHostProps as object)}>
        <p>Fallback</p>
      </Section>,
    )
    expect(fallbackHtml.startsWith("<section ")).toBe(true)
    expect(fallbackHtml).toContain('data-slot="section"')
  })

  it("enforces compile-time polymorphic host inference and rejects unsupported tags, custom components, and reserved overrides", () => {
    const _compileTimeGuards = () => {
      function CustomHost({ children }: { readonly children?: string }) {
        return <div>{children}</div>
      }

      const sectionRef = createRef<HTMLElement>()
      const divRef = createRef<HTMLDivElement>()
      const formRef = createRef<HTMLFormElement>()

      const validDefault = (
        <Section
          ref={sectionRef}
          aria-labelledby="h1"
          data-testid="default-section"
          data-category="editorial"
          onClick={(event) => {
            const target: HTMLElement = event.currentTarget
            return target.tagName
          }}
        >
          <h2 id="h1">Title</h2>
        </Section>
      )

      const validDiv = (
        <Section
          as="div"
          ref={divRef}
          rules
          onClick={(event) => {
            const target: HTMLDivElement = event.currentTarget
            return target.tagName
          }}
        >
          Visual band
        </Section>
      )

      const validForm = (
        <Section
          as="form"
          ref={formRef}
          action="/save"
          method="post"
          noValidate
          rules="bottom"
          onSubmit={(event) => {
            const target: HTMLFormElement = event.currentTarget
            return target.checkValidity()
          }}
        >
          <button type="submit">Save</button>
        </Section>
      )

      const allNine = SECTION_ELEMENTS.map((tag: SectionElement) => (
        <Section key={tag} as={tag} rules="top" />
      ))

      // @ts-expect-error Section rejects form action prop on default <section>
      const badFormPropOnDefault = <Section action="/wrong" />

      // @ts-expect-error Section rejects form action prop on as="div"
      const badFormPropOnDiv = <Section as="div" action="/wrong" />

      // @ts-expect-error ul is excluded by ADR-0032
      const badUl = <Section as="ul" />
      // @ts-expect-error ol is excluded by ADR-0032
      const badOl = <Section as="ol" />
      // @ts-expect-error li is excluded by ADR-0032
      const badLi = <Section as="li" />
      // @ts-expect-error a is excluded on Section by ADR-0032
      const badAnchor = <Section as="a" href="/" />
      // @ts-expect-error button is excluded on Section by ADR-0032
      const badButton = <Section as="button" />
      // @ts-expect-error custom components are excluded by ADR-0032
      const badCustom = <Section as={CustomHost} />

      // @ts-expect-error Section reserves data-slot attribute
      const badSlot = <Section data-slot="custom" />
      // @ts-expect-error Section reserves data-rules attribute
      const badRulesAttr = <Section data-rules="top" />
      // @ts-expect-error rules only accepts boolean | "top" | "bottom"
      const badRulesValue = <Section rules="horizontal" />

      return [
        validDefault,
        validDiv,
        validForm,
        allNine,
        badFormPropOnDefault,
        badFormPropOnDiv,
        badUl,
        badOl,
        badLi,
        badAnchor,
        badButton,
        badCustom,
        badSlot,
        badRulesAttr,
        badRulesValue,
      ]
    }

    expect(typeof _compileTimeGuards).toBe("function")
  })

  it("counts zero edge wrappers and zero excluded-side elements across three Section hosts (with negative control)", () => {
    const offMarkup = renderToStaticMarkup(
      <>
        <Section>
          <p>One</p>
        </Section>
        <Section as="div">
          <p>Two</p>
        </Section>
        <Section as="article" rules={false}>
          <p>Three</p>
        </Section>
      </>,
    )
    const onMarkup = renderToStaticMarkup(
      <>
        <Section rules>
          <p>One</p>
        </Section>
        <Section as="div" rules="top">
          <p>Two</p>
        </Section>
        <Section as="article" rules="bottom">
          <p>Three</p>
        </Section>
      </>,
    )

    expect(countSectionEdgeMarkup(offMarkup, 3, 3)).toEqual({
      wrappers: 0,
      excludedSideElements: 0,
    })
    expect(countSectionEdgeMarkup(onMarkup, 3, 3)).toEqual({
      wrappers: 0,
      excludedSideElements: 0,
    })

    // Negative controls: injecting an edge wrapper or excluded-side decorative element must be caught
    const injectedWrapperMarkup = `<div class="edge-wrapper">${onMarkup}</div>`
    expect(
      countSectionEdgeMarkup(injectedWrapperMarkup, 3, 3).wrappers,
    ).toBeGreaterThan(0)

    const injectedSideMarkup = onMarkup.replace(
      "<p>Two</p>",
      '<span aria-hidden="true" data-rule-bottom=""></span><p>Two</p>',
    )
    expect(
      countSectionEdgeMarkup(injectedSideMarkup, 3, 3).excludedSideElements,
    ).toBeGreaterThan(0)
  })

  it("ships zero edge-only client JavaScript bytes and pulls zero other layout or UI dependencies in production Rolldown bundles", async () => {
    const offBundle = await bundleFixture(`
      import { Section } from "@/components/ui/shadcn-extended/section"
      export function App() {
        return (
          <>
            <Section><p>A</p></Section>
            <Section as="div"><p>B</p></Section>
            <Section as="article"><p>C</p></Section>
          </>
        )
      }
    `)
    const onBundle = await bundleFixture(`
      import { Section } from "@/components/ui/shadcn-extended/section"
      export function App() {
        return (
          <>
            <Section rules><p>A</p></Section>
            <Section as="div" rules="top"><p>B</p></Section>
            <Section as="article" rules="bottom"><p>C</p></Section>
          </>
        )
      }
    `)

    // Zero extra runtime edge-painting code modules or client listeners shipped
    expect(
      findActiveModulesMatching(
        onBundle,
        /responsive-engine|use-responsive-surface|@base-ui|lucide-react|corner-marks|container|grid/,
      ),
    ).toEqual([])
    expect(
      onBundle.renderedModules.get("registry/shadcn/ui/layout/section.tsx"),
    ).toBe(
      offBundle.renderedModules.get("registry/shadcn/ui/layout/section.tsx"),
    )
    expect(onBundle.code).not.toContain("ResizeObserver")
    expect(onBundle.code).not.toContain("getBoundingClientRect")
    expect(onBundle.code).not.toContain("matchMedia")
    expect(onBundle.code).not.toContain("use client")

    // Negative control: injecting edge-only client helper code onto the same 3 hosts increases bundle bytes
    const injectedEdgeJsBundle = await bundleFixture(`
      import { Section } from "@/components/ui/shadcn-extended/section"
      export function paintEdgeClientSide(el: HTMLElement) {
        return el.getBoundingClientRect().width
      }
      export function App() {
        return (
          <>
            <Section rules><p>A</p></Section>
            <Section as="div" rules="top"><p>B</p></Section>
            <Section as="article" rules="bottom"><p>C</p></Section>
          </>
        )
      }
    `)
    expect(injectedEdgeJsBundle.rawBytes).toBeGreaterThan(onBundle.rawBytes)
    expect(injectedEdgeJsBundle.code).toContain("getBoundingClientRect")
  })

  it("keeps section.manifest.json CSS mirrored once in both src/index.css and apps/docs/src/app.css with negative controls", () => {
    const manifest = JSON.parse(
      fs.readFileSync(SECTION_MANIFEST_PATH, "utf8"),
    ) as { readonly name: string; readonly css?: Record<string, unknown> }
    const indexCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    const docsCss = fs.readFileSync(
      path.join(ROOT_DIR, "apps/docs/src/app.css"),
      "utf8",
    )

    expect(manifest.name).toBe("section")
    expect(manifest.css).toBeDefined()
    const selectors = Object.keys(manifest.css ?? {})
    expect(selectors).toEqual([
      ':where([data-slot="section"][data-rules~="top"])::before',
      ':where([data-slot="section"][data-rules~="bottom"])::after',
    ])

    expect(
      validateManifestCssMirrorSync(
        [{ relPath: SECTION_MANIFEST_REL, item: manifest }],
        indexCss,
        { indexCssPath: "src/index.css" },
      ),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(
        [{ relPath: SECTION_MANIFEST_REL, item: manifest }],
        docsCss,
        { indexCssPath: "apps/docs/src/app.css" },
      ),
    ).toEqual([])

    for (const selector of selectors) {
      expect(countCssSelectorOccurrences(indexCss, selector)).toBe(1)
      expect(countCssSelectorOccurrences(docsCss, selector)).toBe(1)
    }

    // Negative controls: missing selector, changed declaration, and duplicate rule are caught
    const strippedDocsCss = docsCss.replace(selectors[0], ".unrelated-selector")
    expect(
      validateManifestCssMirrorSync(
        [{ relPath: SECTION_MANIFEST_REL, item: manifest }],
        strippedDocsCss,
        { indexCssPath: "apps/docs/src/app.css" },
      ).length,
    ).toBeGreaterThan(0)

    const mutatedDeclCss = docsCss.replace(
      "border-block-start-color: var(--section-rule-color, var(--border));",
      "border-block-start-color: red;",
    )
    expect(
      validateManifestCssMirrorSync(
        [{ relPath: SECTION_MANIFEST_REL, item: manifest }],
        mutatedDeclCss,
        { indexCssPath: "apps/docs/src/app.css" },
      ).length,
    ).toBeGreaterThan(0)

    const duplicatedCss = `${docsCss}\n${selectors[0]} { content: ""; }\n`
    expect(countCssSelectorOccurrences(duplicatedCss, selectors[0])).toBe(2)

    // Verify expected token defaults are declared directly in the stylesheet
    const topBlock = extractCssRuleBlocks(stripCssComments(indexCss)).find(
      (block) =>
        splitTopLevelCssSelectors(block.prelude).some(
          (sel) => sel.replace(/\s+/g, " ").trim() === selectors[0],
        ),
    )
    expect(topBlock).toBeDefined()
    const decls = parseCssDeclarationMap(topBlock?.directDecls ?? "")
    expect(decls.get("border-block-start-color")).toBe(
      "var(--section-rule-color, var(--border))",
    )
    expect(decls.get("border-block-start-width")).toBe(
      "var(--section-rule-width, 1px)",
    )
    expect(decls.get("border-block-start-style")).toBe(
      "var(--section-rule-style, solid)",
    )
    expect(decls.get("opacity")).toBe("var(--section-rule-opacity, 1)")
    expect(decls.get("visibility")).toBe(
      "var(--section-rule-block-start-visibility, var(--section-rule-visibility, inherit))",
    )

    // Manual CSS tree output matches installed consumer CSS requirements with single-copy uniqueness
    const manualCss = formatRegistryCssTree(manifest.css)
    const manualRules = Object.entries(manifest.css ?? {}).map(
      ([selector, declarations]) => ({
        selector,
        maxOccurrences: 1,
        declarations: declarations as Readonly<Record<string, string>>,
      }),
    )
    expect(
      validateInstalledConsumerCss(manualCss, {
        requiredCssRules: manualRules,
      }),
    ).toEqual([])
    expect(
      validateInstalledConsumerCss(`${manualCss}\n${manualCss}`, {
        requiredCssRules: manualRules,
      }).some((err) => err.includes("duplicated selector")),
    ).toBe(true)
  })

  it("enforces standalone capability isolation on section (zero layout, Sheet, or Base UI dependencies) with negative controls", () => {
    expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("section")
    const registry = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "registry.json"), "utf8"),
    ) as {
      readonly items: ReadonlyArray<{
        readonly name: string
        readonly [k: string]: unknown
      }>
    }
    const itemsByName = new Map(
      registry.items.map((item) => [item.name, item] as const),
    )

    const graph = resolveTransitiveRegistryGraph(
      "section",
      itemsByName,
      ROOT_DIR,
    )
    expect(graph.found).toBe(true)
    expect(Array.from(graph.registryDependencies)).toEqual([])
    expect(
      Array.from(graph.transitiveDependencies).filter(
        (dep) => dep !== "react" && dep !== "cn",
      ),
    ).toEqual([])

    for (const forbidden of [
      "patterns",
      "corner-marks",
      "container",
      "grid",
      "grid-intersections",
      "sheet",
    ]) {
      const errors = validateCapabilityIsolation([
        {
          name: "section",
          type: "registry:ui",
          dependencies: ["cn"],
          registryDependencies: [forbidden],
          files: [],
        },
      ])
      expect(
        errors.some(
          (err) => err.includes("section") && err.includes(forbidden),
        ),
        `Expected capability isolation failure when section depends on "${forbidden}"`,
      ).toBe(true)
    }
  })
})
