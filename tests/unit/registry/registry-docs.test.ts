import fs from "node:fs"
import path from "node:path"
import { vi, describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import { validateManifestItemMetadata } from "../../../scripts/check-registry-invariants.mjs"
import { validateManifestCssMirrorSync } from "../../../scripts/lib/invariants/manifest-css-governance.mjs"
import {
  collectLlmsCatalogInputs,
  discoverComponentDocExtensions,
  renderLlmsCatalogAppendix,
  renderRootLlmsTxt,
  syncRootLlmsTxt,
} from "../../../scripts/lib/llms-catalog.mjs"
import {
  INTERNAL_UI_ITEMS,
  ROOT_DIR,
  walkFiles,
} from "../../../scripts/lib/registry-scan.mjs"
import { withTempDir } from "../../setup/registry-test-helpers"
import {
  collectLandmarkCollisions,
  collectSmokeFixtureImportedDemos,
  collectStrictMdxComponentDocs,
  escapeRegExp,
  findOversizedScreenshotTitles,
  FORBIDDEN_REGISTRY_METADATA_KEYS,
  getBrowserScreenshotPrefix,
  validateMdxDocument,
  validateSiteMdxTree,
} from "./docs/registry-docs-helpers"
describe("Registry documentation & metadata coverage", () => {
  it("validates complete metadata across every assembled registry item", () => {
    const registry = assembleRegistryObject()
    expect(registry.items.length).toBeGreaterThan(0)

    for (const item of registry.items) {
      expect(
        validateManifestItemMetadata(
          item,
          `${String(item.name)}.manifest.json`,
        ),
      ).toEqual([])
    }
  })

  it("rejects manifests missing Base UI base-* docs or containing :root/.dark cssVars", () => {
    const violations = validateManifestItemMetadata(
      {
        name: "bad-item",
        type: "registry:ui",
        title: "Bad Item",
        description: "Missing Base UI docs and polluting theme cssVars.",
        docs: "Install and use.",
        cssVars: {
          light: { background: "white" },
          dark: { background: "black" },
        },
        categories: ["responsive"],
      },
      "bad-item.manifest.json",
    )
    expect(violations.some((msg) => /base-\*/i.test(msg))).toBe(true)
    expect(violations.some((msg) => /cssVars/i.test(msg))).toBe(true)
  })

  it("keeps docs/components (.mdx only), public/llms.txt, README.md, demos, and the root smoke fixture bidirectionally aligned with the assembled catalog", () => {
    const registry = assembleRegistryObject()
    const totalCount = registry.items.length
    expect(totalCount).toBeGreaterThan(0)

    const llmsPath = path.join(ROOT_DIR, "public", "llms.txt")
    expect(fs.existsSync(llmsPath), "Missing public/llms.txt").toBe(true)

    const llmsContent = fs.readFileSync(llmsPath, "utf8")
    const expectedLlmsContent = renderRootLlmsTxt({
      ...collectLlmsCatalogInputs({ registry }),
      siteUrl: null,
    })
    expect(
      llmsContent,
      "public/llms.txt is out of sync with canonical renderRootLlmsTxt output (run `pnpm registry:sync`)",
    ).toBe(expectedLlmsContent)
    const readmeContent = fs.readFileSync(
      path.join(ROOT_DIR, "README.md"),
      "utf8",
    )

    for (const item of registry.items) {
      const name = String(item.name)
      expect(llmsContent, `public/llms.txt missing item ${name}`).toContain(
        name,
      )
    }

    const publicUiNames = registry.items
      .filter(
        (item) =>
          item.type === "registry:ui" &&
          typeof item.name === "string" &&
          !INTERNAL_UI_ITEMS.has(item.name),
      )
      .map((item) => String(item.name))
      .sort((a, b) => a.localeCompare(b, "en"))
    const publicHookNames = registry.items
      .filter((item) => item.type === "registry:hook")
      .map((item) => String(item.name))
      .sort((a, b) => a.localeCompare(b, "en"))
    const styleNames = registry.items
      .filter((item) => item.type === "registry:style")
      .map((item) => String(item.name))
      .sort((a, b) => a.localeCompare(b, "en"))
    const demoNames = registry.items
      .filter((item) => item.type === "registry:component")
      .map((item) => String(item.name))
      .sort((a, b) => a.localeCompare(b, "en"))

    expect(publicUiNames.length).toBeGreaterThan(0)
    expect(publicHookNames.length).toBeGreaterThan(0)
    expect(styleNames).toContain("adaptive-overlay-css")
    expect(styleNames).toContain("patterns")
    expect(demoNames.length).toBeGreaterThan(0)

    expect(readmeContent).toContain(`${totalCount} registry items`)
    expect(readmeContent).toContain(
      `${publicUiNames.length} public UI components`,
    )
    expect(readmeContent).toContain(`${publicHookNames.length} public hooks`)
    expect(readmeContent).toContain(`${demoNames.length} runnable demos`)

    expect(llmsContent).toContain(`${totalCount} Registry Items`)
    expect(llmsContent).toContain(
      `${publicUiNames.length} Public UI Components`,
    )
    expect(llmsContent).toContain(`${publicHookNames.length} Public Hooks`)
    expect(llmsContent).toContain(
      `${styleNames.length} Opt-in Functional ${styleNames.length === 1 ? "Style" : "Styles"}`,
    )
    expect(llmsContent).toContain(`${demoNames.length} Runnable Demos`)
    expect(llmsContent).toContain("Bar Item Display")
    expect(llmsContent).toContain("Navigation Rail")
    expect(llmsContent).toContain("DST Disambiguation")
    expect(llmsContent).toContain("`input-group`")

    const glossaryContent = fs.readFileSync(
      path.join(ROOT_DIR, "GLOSSARY.md"),
      "utf8",
    )
    const pickerGlossaryTerms = [
      "Wall Time",
      "Time View",
      "Time Granularity",
      "Hour Cycle",
      "Time Slot",
      "Time Range",
      "Overnight Window",
      "Partial Selection",
      "DST Disambiguation",
    ] as const
    for (const term of pickerGlossaryTerms) {
      expect(
        glossaryContent,
        `GLOSSARY.md missing picker glossary term "${term}"`,
      ).toContain(`**${term}**:`)
      expect(
        llmsContent,
        `public/llms.txt missing picker glossary term "${term}"`,
      ).toContain(term)
    }
    expect(glossaryContent).not.toContain("**TimeGrid**:")
    expect(glossaryContent).not.toContain("**ColumnGoal**:")

    const docsComponentsDir = path.join(ROOT_DIR, "docs", "components")
    const { slugs: docSlugs, errors: componentDocErrors } =
      collectStrictMdxComponentDocs(docsComponentsDir)
    expect(componentDocErrors).toEqual([])
    expect(docSlugs).toHaveLength(28)
    expect(publicUiNames).toHaveLength(28)

    const docNames = [...docSlugs].sort((a, b) => a.localeCompare(b, "en"))
    expect(docNames).toEqual(publicUiNames)

    for (const name of publicUiNames) {
      const docRelPath = `docs/components/${name}.mdx`
      const docBoundaryRe = new RegExp(`${escapeRegExp(docRelPath)}(?![a-z])`)
      expect(readmeContent, `README.md missing ${docRelPath}`).toMatch(
        docBoundaryRe,
      )
    }

    expect(
      readmeContent,
      "README.md must reference .mdx component docs exclusively",
    ).not.toMatch(/docs\/components\/[a-z0-9-]+\.md(?![a-z])/i)

    const mdxErrors = validateSiteMdxTree(
      ROOT_DIR,
      new Set(publicUiNames),
      new Set(demoNames),
    )
    expect(mdxErrors).toEqual([])

    for (const hookName of publicHookNames) {
      expect(readmeContent, `README.md missing hook ${hookName}`).toContain(
        hookName,
      )
    }
    for (const styleName of styleNames) {
      expect(readmeContent, `README.md missing style ${styleName}`).toContain(
        styleName,
      )
    }

    expect(demoNames).toEqual(
      publicUiNames
        .map((name) => `${name}-demo`)
        .sort((a, b) => a.localeCompare(b, "en")),
    )

    const importedDemos = collectSmokeFixtureImportedDemos(
      path.join(
        ROOT_DIR,
        "tests",
        "components",
        "foundation",
        "showcase-smoke.test.tsx",
      ),
    )
    for (const demoName of demoNames) {
      expect(
        importedDemos.has(demoName),
        `showcase-smoke.test.tsx missing import for demo "${demoName}"`,
      ).toBe(true)
    }

    const adrDir = path.join(ROOT_DIR, "docs", "adr")
    const adrFiles = fs
      .readdirSync(adrDir)
      .filter((entry) => entry.endsWith(".md"))
      .sort()
    expect(adrFiles.length).toBeGreaterThan(0)
    const latestAdrRelPath = `docs/adr/${adrFiles[adrFiles.length - 1]}`
    expect(
      readmeContent,
      `README.md missing latest ADR ${latestAdrRelPath}`,
    ).toContain(latestAdrRelPath)

    for (const name of publicUiNames) {
      const docRelPath = `docs/components/${name}.mdx`
      const docBoundaryRe = new RegExp(`${escapeRegExp(docRelPath)}(?![a-z])`)
      expect(llmsContent, `public/llms.txt missing ${docRelPath}`).toMatch(
        docBoundaryRe,
      )
    }

    expect(
      llmsContent,
      "public/llms.txt must reference .mdx component docs exclusively",
    ).not.toMatch(/docs\/components\/[a-z0-9-]+\.md(?![a-z])/i)

    for (const adrFile of adrFiles) {
      const adrRelPath = `docs/adr/${adrFile}`
      expect(llmsContent, `public/llms.txt missing ${adrRelPath}`).toContain(
        adrRelPath,
      )
    }
  })

  it("keeps literal ARIA landmark aria-labels globally unique per role across shipped demos, pure playgrounds, and the root smoke fixture", () => {
    const examplesDir = path.join(ROOT_DIR, "registry", "shadcn", "examples")
    const playgroundsDir = path.join(
      ROOT_DIR,
      "apps",
      "docs",
      "src",
      "playgrounds",
    )
    const smokeFixturePath = path.join(
      ROOT_DIR,
      "tests",
      "components",
      "foundation",
      "showcase-smoke.test.tsx",
    )
    const scannedFiles = [
      ...walkFiles(examplesDir).filter((filePath) => /\.tsx?$/.test(filePath)),
      ...walkFiles(playgroundsDir).filter(
        (filePath) =>
          /\.tsx?$/.test(filePath) &&
          !path.basename(filePath).startsWith("navbar-playground"),
      ),
      smokeFixturePath,
    ]

    const sources = scannedFiles.map((filePath) => ({
      rel: path.relative(ROOT_DIR, filePath).split(path.sep).join("/"),
      src: fs.readFileSync(filePath, "utf8"),
    }))
    const scannedRelSet = new Set(sources.map((entry) => entry.rel))
    expect(
      scannedRelSet.has("tests/components/foundation/showcase-smoke.test.tsx"),
    ).toBe(true)
    expect(
      scannedRelSet.has(
        "apps/docs/src/playgrounds/faceted-filter-showcase.tsx",
      ),
    ).toBe(true)
    expect(
      scannedRelSet.has(
        "apps/docs/src/playgrounds/time-pickers/time-pickers-playground.tsx",
      ),
    ).toBe(true)
    expect(
      scannedRelSet.has(
        "apps/docs/src/playgrounds/time-pickers/time-pickers-playground-time.tsx",
      ),
    ).toBe(true)
    expect(
      scannedRelSet.has(
        "apps/docs/src/playgrounds/time-pickers/time-pickers-playground-datetime.tsx",
      ),
    ).toBe(true)
    expect(
      scannedRelSet.has(
        "apps/docs/src/playgrounds/time-pickers/time-pickers-playground-adaptive.tsx",
      ),
    ).toBe(true)
    expect(
      scannedRelSet.has("apps/docs/src/playgrounds/navbar-playground.tsx"),
    ).toBe(false)

    const collisions = collectLandmarkCollisions(sources)

    expect(
      collisions,
      `Duplicate landmark role+aria-label across demos, playgrounds, and showcase smoke fixture causes axe landmark-unique failure: ${collisions.join("; ")}`,
    ).toEqual([])
  })

  it("catches duplicate landmark labels across relocated playgrounds and examples while allowing distinct roles", () => {
    const collisions = collectLandmarkCollisions([
      {
        rel: "tests/components/foundation/showcase-smoke.test.tsx",
        src: `export function App() { return <nav aria-label={"Workspace" as const} /> }`,
      },
      {
        rel: "apps/docs/src/playgrounds/faceted-filter-showcase.tsx",
        src: `export function S() { return (<><section aria-label="Workspace" /><div role={"navigation" satisfies string} aria-label="Workspace" /></>) }`,
      },
      {
        rel: "registry/shadcn/examples/navigation/sample-demo.tsx",
        src: `export function D() { return (<><aside aria-label="Filters" /><aside aria-label="Filters" /></>) }`,
      },
    ])

    expect(collisions).toEqual([
      '"navigation:workspace" at tests/components/foundation/showcase-smoke.test.tsx:1, apps/docs/src/playgrounds/faceted-filter-showcase.tsx:1',
      '"complementary:filters" at registry/shadcn/examples/navigation/sample-demo.tsx:1, registry/shadcn/examples/navigation/sample-demo.tsx:1',
    ])
  })

  it("keeps browser test screenshot basenames <= 240 bytes (below POSIX 255-byte NAME_MAX)", () => {
    const componentsTestsDir = path.join(ROOT_DIR, "tests", "components")
    const violations: string[] = []

    for (const filePath of walkFiles(componentsTestsDir)) {
      if (!/\.test\.tsx?$/.test(filePath)) {
        continue
      }
      const rel = path
        .relative(componentsTestsDir, filePath)
        .split(path.sep)
        .join("/")
      const prefix = getBrowserScreenshotPrefix(rel)
      const src = fs.readFileSync(filePath, "utf8")
      violations.push(...findOversizedScreenshotTitles(rel, src, prefix))
    }

    expect(
      violations,
      `Oversized browser test titles trigger ENAMETOOLONG on Playwright failure screenshots:\n${violations.join("\n")}`,
    ).toEqual([])
  })

  it("applies the 24-byte WebKit screenshot prefix to nested navbar WebKit and picker *-webkit suites and fails oversized titles", () => {
    expect(
      Buffer.byteLength(
        getBrowserScreenshotPrefix("navigation/navbar/navbar-core.test.tsx"),
        "utf8",
      ),
    ).toBe(24)
    expect(
      Buffer.byteLength(
        getBrowserScreenshotPrefix("pickers/time/time-picker-webkit.test.tsx"),
        "utf8",
      ),
    ).toBe(24)
    expect(
      Buffer.byteLength(
        getBrowserScreenshotPrefix("pickers/time/time-picker-views.test.tsx"),
        "utf8",
      ),
    ).toBe(19)

    // 217-byte title fits Chromium (19 + 217 + 4 = 240B) but exceeds WebKit (24 + 217 + 4 = 245B > 240B).
    const boundaryTitle = "a".repeat(217)
    const sampleSource = `it(${JSON.stringify(boundaryTitle)}, () => {})`

    const navbarRel = "navigation/navbar/navbar-layout-scroll.test.tsx"
    const pickerWebkitRel = "pickers/time/time-picker-webkit.test.tsx"
    const pickerChromiumRel = "pickers/time/time-picker-views.test.tsx"

    expect(
      findOversizedScreenshotTitles(
        navbarRel,
        sampleSource,
        getBrowserScreenshotPrefix(navbarRel),
      ),
    ).toHaveLength(1)
    expect(
      findOversizedScreenshotTitles(
        pickerWebkitRel,
        sampleSource,
        getBrowserScreenshotPrefix(pickerWebkitRel),
      ),
    ).toHaveLength(1)
    expect(
      findOversizedScreenshotTitles(
        pickerChromiumRel,
        sampleSource,
        getBrowserScreenshotPrefix(pickerChromiumRel),
      ),
    ).toEqual([])
  })

  it("unwraps chained Vitest modifiers and .each/.for calls in the screenshot basename guard", () => {
    const longSuite = "suite ".repeat(20).trim()
    const longTitle = "title ".repeat(22).trim()
    const violations = findOversizedScreenshotTitles(
      "sample.test.tsx",
      `
        describe.concurrent.skip(${JSON.stringify(longSuite)}, () => {
          it.skip(${JSON.stringify(longTitle)}, () => {})
          it.only(${JSON.stringify(longTitle)}, () => {})
          test.each(["a", "b"])(${JSON.stringify(`${longTitle} %s`)}, () => {})
          test.for([1, 2])(${JSON.stringify(`${longTitle} %i`)}, () => {})
          test.each\`a | b\`(${JSON.stringify(`${longTitle} $a`)}, () => {})
          it("short title", () => {})
        })
        describe.skip.each(["x"])(${JSON.stringify(longSuite)}, () => {
          it(${JSON.stringify(longTitle)}, () => {})
        })
      `,
      "browser--chromium--",
    )

    expect(violations).toHaveLength(6)
    expect(
      violations.every((entry) => entry.startsWith("sample.test.tsx:")),
    ).toBe(true)
  })
})

describe("Shared llms catalog renderer & registry:sync integration", () => {
  it("renders extension-aware .md/.mdx links, optional SITE_URL pointer, and reusable catalog appendix deterministically", () => {
    const registry = {
      items: [
        { name: "alert-drawer", type: "registry:ui" },
        { name: "navbar", type: "registry:ui" },
        { name: "command-panel", type: "registry:ui" },
        { name: "use-commands", type: "registry:hook" },
        { name: "use-search", type: "registry:hook" },
        { name: "style-a", type: "registry:style" },
        { name: "style-b", type: "registry:style" },
        { name: "navbar-demo", type: "registry:component" },
        { name: "alert-drawer-demo", type: "registry:component" },
      ],
    }
    const glossaryTerms = [
      { term: "Action Bar", summary: "A toolbar for selections." },
    ]
    const adrs = [{ fileName: "0001-example.md", title: "Example decision" }]

    const mixedExtensions = new Map<string, ".md" | ".mdx">([
      ["alert-drawer", ".mdx"],
      ["navbar", ".mdx"],
      ["command-panel", ".md"],
    ])

    const withoutSiteUrl = renderRootLlmsTxt({
      registry,
      componentDocExtensions: mixedExtensions,
      glossaryTerms,
      adrs,
    })
    expect(withoutSiteUrl).toContain("docs/components/alert-drawer.mdx")
    expect(withoutSiteUrl).toContain("docs/components/navbar.mdx")
    expect(withoutSiteUrl).toContain("docs/components/command-panel.md")
    expect(withoutSiteUrl).not.toContain("docs/components/alert-drawer.md)")
    expect(withoutSiteUrl).not.toContain("/llms.txt)")

    const withSiteUrl = renderRootLlmsTxt({
      registry,
      componentDocExtensions: mixedExtensions,
      glossaryTerms,
      adrs,
      siteUrl: "https://shadcn-extended.dev/",
    })
    expect(withSiteUrl).toContain("https://shadcn-extended.dev/llms.txt")

    const appendix = renderLlmsCatalogAppendix({
      registry,
      glossaryTerms,
      adrs,
    })
    expect(appendix).toContain("9 Registry Items")
    expect(appendix).toContain("3 Public UI Components")
    expect(appendix).toContain("2 Public Hooks")
    expect(appendix).toContain("2 Opt-in Functional Styles")
    expect(appendix).toContain("2 Runnable Demos")
    expect(appendix).toContain("**Action Bar**")
    expect(appendix).toContain("Example decision")
    expect(appendix).toContain("docs/adr/0001-example.md")

    const zeroStyleAppendix = renderLlmsCatalogAppendix({
      registry: {
        items: [
          {
            name: "alpha",
            type: "registry:ui",
            description: "Alpha.",
            meta: { tier: 1 },
          },
        ],
      },
    })
    expect(zeroStyleAppendix).not.toContain("Opt-in Functional Style")
  })

  it("discovers component extensions, glossary terms and decisions for the repository catalog", () => {
    const { componentDocExtensions, glossaryTerms, adrs } =
      collectLlmsCatalogInputs({ registry: assembleRegistryObject() })
    expect(componentDocExtensions.get("navbar")).toBe(".mdx")
    expect(glossaryTerms).toContainEqual(
      expect.objectContaining({
        term: "DST Disambiguation",
        summary: expect.stringContaining("Wall Time"),
      }),
    )
    expect(adrs).toContainEqual(
      expect.objectContaining({
        fileName: expect.stringMatching(/^0015-/),
        title: expect.stringContaining("Standalone"),
      }),
    )
  })

  it("rejects duplicate .md and .mdx files for the same component slug in discoverComponentDocExtensions", () => {
    withTempDir("shadcn-extended-llms-dup-", (tmpDir) => {
      fs.writeFileSync(path.join(tmpDir, "alert-drawer.md"), "# MD\n")
      fs.writeFileSync(path.join(tmpDir, "alert-drawer.mdx"), "---\n---\n")

      expect(() => discoverComponentDocExtensions(tmpDir)).toThrow(
        /alert-drawer/,
      )
    })
  })

  it("syncs custom output llms.txt deterministically using the provided single assembled registry", () => {
    withTempDir("shadcn-extended-llms-sync-", (tmpDir) => {
      const registry = assembleRegistryObject()
      const targetPath = path.join(tmpDir, "llms.txt")

      const first = syncRootLlmsTxt(registry, {
        outputPath: targetPath,
        siteUrl: "https://docs.example.com",
      })
      expect(first.changed).toBe(true)
      expect(fs.readFileSync(targetPath, "utf8")).toContain(
        "https://docs.example.com/llms.txt",
      )

      const second = syncRootLlmsTxt(registry, {
        outputPath: targetPath,
        siteUrl: "https://docs.example.com",
      })
      expect(second.changed).toBe(false)
      expect(second.content).toBe(first.content)
    })
  })

  it("derives host primitives dynamically from registryDependencies (including alert, card, label) and ignores ambient SITE_URL when siteUrl is null", () => {
    const registry = assembleRegistryObject()
    const rendered = renderRootLlmsTxt({
      ...collectLlmsCatalogInputs({ registry }),
      siteUrl: null,
    })
    for (const primitive of [
      "alert",
      "card",
      "label",
      "dialog",
      "input-group",
    ]) {
      expect(rendered).toContain(`\`${primitive}\``)
    }

    const synthetic = renderRootLlmsTxt({
      registry: {
        items: [
          {
            name: "alpha",
            type: "registry:ui",
            description: "Alpha component.",
            registryDependencies: [
              "zebra-host",
              "alpha-host",
              "Jbmanllr/shadcn-extended/internal-dep",
              "https://example.com/r/other.json",
              "@shadcn-extended/ns-dep",
            ],
            meta: { tier: 1 },
          },
        ],
      },
      siteUrl: null,
    })
    expect(synthetic).toContain(
      "(`alpha-host`, `zebra-host`, or any pre-existing host `command`)",
    )
    expect(synthetic).not.toContain("`internal-dep`")
    expect(synthetic).not.toContain("`ns-dep`")

    withTempDir("shadcn-extended-llms-no-env-leak-", (tmpDir) => {
      const targetPath = path.join(tmpDir, "llms.txt")
      const prevSiteUrl = process.env.SITE_URL
      process.env.SITE_URL = "https://ambient-leak.example.test"
      try {
        const result = syncRootLlmsTxt(registry, {
          outputPath: targetPath,
          siteUrl: null,
        })
        expect(result.content).not.toContain("ambient-leak.example.test")
        expect(fs.readFileSync(targetPath, "utf8")).not.toContain(
          "ambient-leak.example.test",
        )
      } finally {
        if (prevSiteUrl === undefined) {
          delete process.env.SITE_URL
        } else {
          process.env.SITE_URL = prevSiteUrl
        }
      }
    })
  })
})

describe("Strict .mdx-only component docs parity and single-pass MDX schema validator", () => {
  const publicUiSlugs = new Set([
    "alert-drawer",
    "drawer-keyboard-shell",
    "command-panel",
    "faceted-filter",
    "navbar",
  ])
  const demoSlugs = new Set([
    "alert-drawer-demo",
    "command-panel-demo",
    "navbar-demo",
  ])

  const VALID_COMPONENT_MDX = `---
title: Alert Drawer
description: Non-dismissible confirmation Drawer surface with role="alertdialog" and Cancel-first focus.
component: alert-drawer
related:
  - drawer-keyboard-shell
  - command-panel
  - faceted-filter
playground: /playgrounds/navbar
status: new
---

<ComponentPreview name="alert-drawer-demo" />

## Installation

<InstallTabs name="alert-drawer" />

## Usage

\`\`\`tsx
# Comment inside code block is allowed
export function Example() {
  return <AlertDrawer><Button>Open</Button></AlertDrawer>
}
\`\`\`

Inline code like \`<Callout />\` and \`# Heading\` and links like [Base UI](https://base-ui.com) are allowed.

## API Reference

<auto-type-table
  path="registry/shadcn/ui/overlays/alert-drawer.tsx"
  name="AlertDrawerProps"
/>

## Source

<ComponentSource name="alert-drawer" />

## Related

<RelatedComponents />
`

  it("accepts a valid component MDX with all 5 self-closing allowlisted tags and reads each .mdx file once", () => {
    expect(
      validateMdxDocument({
        filePath: "docs/components/alert-drawer.mdx",
        content: VALID_COMPONENT_MDX,
        kind: "component",
        publicUiSlugs,
        demoSlugs,
      }),
    ).toEqual([])

    withTempDir("shadcn-extended-mdx-single-read-", (tmpRoot) => {
      const compDir = path.join(tmpRoot, "docs", "components")
      const guidesDir = path.join(tmpRoot, "docs", "guides")
      fs.mkdirSync(compDir, { recursive: true })
      fs.mkdirSync(guidesDir, { recursive: true })
      fs.writeFileSync(
        path.join(compDir, "alert-drawer.mdx"),
        VALID_COMPONENT_MDX,
        "utf8",
      )
      fs.writeFileSync(
        path.join(compDir, "command-panel.mdx"),
        VALID_COMPONENT_MDX.replaceAll("alert-drawer", "command-panel")
          .replace("Alert Drawer", "Command Panel")
          .replace("- command-panel", "- alert-drawer"),
        "utf8",
      )
      fs.writeFileSync(
        path.join(guidesDir, "getting-started.mdx"),
        `---
title: Getting Started
description: Install and configure shadcn-extended in a Base UI project.
---

## Install

<InstallTabs package="@internationalized/date" />

<RelatedComponents names={["alert-drawer", "command-panel"]} />
`,
        "utf8",
      )

      const { slugs, errors: dirErrors } =
        collectStrictMdxComponentDocs(compDir)
      expect(dirErrors).toEqual([])
      expect(slugs).toEqual(["alert-drawer", "command-panel"])

      const readSpy = vi.spyOn(fs, "readFileSync")
      try {
        const treeErrors = validateSiteMdxTree(
          tmpRoot,
          publicUiSlugs,
          demoSlugs,
        )
        expect(treeErrors).toEqual([])
        const mdxReads = readSpy.mock.calls.filter(([filePath]) =>
          String(filePath).endsWith(".mdx"),
        )
        expect(mdxReads).toHaveLength(3)
      } finally {
        readSpy.mockRestore()
      }
    })
  })

  it("rejects any .md component docs (standalone or alongside .mdx)", () => {
    withTempDir("shadcn-extended-mdx-only-check-", (tmpDir) => {
      fs.writeFileSync(path.join(tmpDir, "alert-drawer.md"), "# MD\n")
      fs.writeFileSync(
        path.join(tmpDir, "alert-drawer.mdx"),
        VALID_COMPONENT_MDX,
      )
      fs.writeFileSync(path.join(tmpDir, "command-panel.md"), "# Legacy\n")
      const { slugs, errors } = collectStrictMdxComponentDocs(tmpDir)
      expect(slugs).toEqual(["alert-drawer"])
      expect(errors).toHaveLength(2)
      expect(errors[0]).toMatch(/\.md component documentation is forbidden/i)
      expect(errors[0]).toContain("alert-drawer.md")
      expect(errors[1]).toContain("command-panel.md")
    })
  })

  it("validates decoded YAML values in MDX frontmatter", () => {
    const validate = (fields: string) =>
      validateMdxDocument({
        filePath: "docs/guides/example.mdx",
        content: `---\n${fields}\n---\n\n## Usage\n`,
        kind: "guide",
        publicUiSlugs,
      })
    expect(
      validate(
        [
          '"title": "Shapes: #1"',
          "description: >-",
          "  Two lines",
          "  of text.",
          "related: [alert-drawer, command-panel] # see also",
        ].join("\n"),
      ),
    ).toEqual([])

    for (const title of ["false", "42", "null", "{value: nested}"]) {
      expect(validate(`title: ${title}\ndescription: Hello`)).toEqual([
        'docs/guides/example.mdx: Frontmatter requires non-empty string "title"',
      ])
    }
  })

  it("reports invalid YAML at the MDX file and still checks its body", () => {
    for (const invalid of [
      "title: [unterminated",
      "title: Other\ntitle: Duplicated",
      "\ttitle: Indented",
    ]) {
      const errors = validateMdxDocument({
        filePath: "docs/guides/example.mdx",
        content: `---\n${invalid}\ndescription: Text\n---\n# Extra title\n`,
        kind: "guide",
        publicUiSlugs,
      })
      expect(errors).toContainEqual(
        expect.stringMatching(
          /^docs\/guides\/example\.mdx: .*frontmatter.*line/i,
        ),
      )
      expect(errors).toContainEqual(
        expect.stringMatching(/example\.mdx:\d+: Body ATX/),
      )
    }
  })

  it("rejects invalid frontmatter, self/duplicate/out-of-range related slugs, and duplicated registry.json metadata", () => {
    const missingFrontmatter = validateMdxDocument({
      filePath: "docs/components/alert-drawer.mdx",
      content: "## Overview\n",
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })
    expect(missingFrontmatter[0]).toMatch(/frontmatter/i)

    const badSchema = validateMdxDocument({
      filePath: "docs/components/alert-drawer.mdx",
      content: `---
title: ""
description: "[link](https://example.com) ${"x".repeat(160)}"
component: command-panel
related:
  - alert-drawer
  - drawer-keyboard-shell
  - drawer-keyboard-shell
  - unknown-slug
playground: /not-a-playground
status: deprecated
categories:
  - overlay
tier: "1"
adaptation: breakpoint
usesInputCapability: "false"
dependencies:
  - react
registryDependencies:
  - dialog
files:
  - foo.tsx
demoName: alert-drawer-demo
---

## Overview
`,
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })

    const joined = badSchema.join("\n")
    expect(joined).toContain('"title"')
    expect(joined).toContain("exceeds 160 chars")
    expect(joined).toContain("plain text")
    expect(joined).toContain("does not match filename slug")
    expect(joined).toContain("must not reference self")
    expect(joined).toContain("duplicate slug")
    expect(joined).toContain("unknown public UI slug")
    expect(joined).toContain("playground")
    expect(joined).toContain("status")
    for (const forbiddenKey of FORBIDDEN_REGISTRY_METADATA_KEYS) {
      expect(joined).toContain(`"${forbiddenKey}"`)
    }
  })

  it("rejects body # Title (ATX, Setext, and HTML <h1>) while permitting ## headings", () => {
    const atxErrors = validateMdxDocument({
      filePath: "docs/components/alert-drawer.mdx",
      content: VALID_COMPONENT_MDX.replace("## Installation", "# Alert Drawer"),
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })
    expect(atxErrors.some((msg) => /ATX "# Title"/i.test(msg))).toBe(true)

    const setextErrors = validateMdxDocument({
      filePath: "docs/components/alert-drawer.mdx",
      content: VALID_COMPONENT_MDX.replace(
        "## Installation",
        "Alert Drawer\n============",
      ),
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })
    expect(setextErrors.some((msg) => /Setext <h1>/i.test(msg))).toBe(true)

    const htmlH1Errors = validateMdxDocument({
      filePath: "docs/components/alert-drawer.mdx",
      content: `${VALID_COMPONENT_MDX}\n<h1 className="x">Heading</h1>\n`,
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })
    expect(htmlH1Errors.some((msg) => /<h1>/i.test(msg))).toBe(true)
  })

  it("rejects disallowed JSX/HTML tags, non-self-closing allowlisted tags, wrapped prose, and invalid tag props", () => {
    const badJsxErrors = validateMdxDocument({
      filePath: "docs/components/alert-drawer.mdx",
      content: `---
title: Alert Drawer
description: Non-dismissible confirmation Drawer surface with role="alertdialog" and Cancel-first focus.
component: alert-drawer
related:
  - drawer-keyboard-shell
  - action-bar
---

<Callout title="Note" />

<div>Wrapped prose inside HTML</div>

<ComponentPreview name="alert-drawer-demo">
  Wrapped prose inside allowlisted tag
</ComponentPreview>

<InstallTabs name="alert-drawer" package="foo" />

<RelatedComponents names={["action-bar"]} />
`,
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })

    const joined = badJsxErrors.join("\n")
    expect(joined).toContain('Disallowed JSX/HTML tag "<Callout>"')
    expect(joined).toContain('Disallowed JSX/HTML tag "<div>"')
    expect(joined).toContain('Closing tag "</div>" is forbidden')
    expect(joined).toContain('Tag "<ComponentPreview>" must be self-closing')
    expect(joined).toContain('Closing tag "</ComponentPreview>" is forbidden')
    expect(joined).toContain(
      '<InstallTabs /> requires non-empty "name" XOR "package"',
    )
    expect(joined).toContain(
      "<RelatedComponents /> must be zero-arg on component docs",
    )
  })

  it('allows paired <Aside title="...">...</Aside> while rejecting missing title, open, self-closing, nested, unclosed, or stray closing Aside tags', () => {
    const validAsideErrors = validateMdxDocument({
      filePath: "docs/guides/aside-valid.mdx",
      content: `---
title: Aside Guide
description: Verifies valid collapsible Aside usage in MDX docs.
---

## Overview

<Aside title="Why swaps wait for IME composition">
Composition updates the DOM outside React state.

\`\`\`tsx
const x = 1
\`\`\`
</Aside>
`,
      kind: "guide",
      publicUiSlugs,
      demoSlugs,
    })
    expect(validAsideErrors).toEqual([])

    const invalidAsideErrors = validateMdxDocument({
      filePath: "docs/guides/aside-invalid.mdx",
      content: `---
title: Invalid Aside Guide
description: Verifies malformed Aside tags fail MDX validation.
---

<Aside title="Self closing" />

<Aside>
Missing title
</Aside>

<Aside title="Open by default" open>
Should stay closed
</Aside>

</Aside>

<Aside title="Outer">
<Aside title="Nested">
Inner
</Aside>
</Aside>

<Aside title="Unclosed">
Trailing prose
`,
      kind: "guide",
      publicUiSlugs,
      demoSlugs,
    })

    const joined = invalidAsideErrors.join("\n")
    expect(joined).toContain('Tag "<Aside>" must wrap content')
    expect(joined).toContain('<Aside> requires a non-empty string "title" prop')
    expect(joined).toContain("<Aside> must stay closed by default")
    expect(joined).toContain('Unexpected closing tag "</Aside>"')
    expect(joined).toContain('Nested "<Aside>" is not allowed')
    expect(joined).toContain('Unclosed tag "<Aside>"')
  })

  it("keeps styling.mdx manual CSS in parity with patterns.manifest.json and marks grid-intersections experimental", () => {
    const assembled = assembleRegistryObject()
    const patternsItem = assembled.items.find(
      (item) => item.name === "patterns",
    )
    expect(patternsItem).toBeDefined()

    const stylingGuide = fs.readFileSync(
      path.join(ROOT_DIR, "docs/reference/styles.mdx"),
      "utf8",
    )
    expect(stylingGuide).toContain('<InstallTabs name="patterns" />')
    const cssBlockMatch = /### Manual CSS[\s\S]*?```css\n([\s\S]*?)```/.exec(
      stylingGuide,
    )
    expect(cssBlockMatch?.[1]).toBeDefined()
    expect(
      validateManifestCssMirrorSync(
        [
          {
            relPath: "registry/shadcn/styles/patterns.manifest.json",
            item: patternsItem!,
          },
        ],
        cssBlockMatch![1],
        { indexCssPath: "docs/reference/styles.mdx" },
      ),
    ).toEqual([])

    const intersectionsItem = assembled.items.find(
      (item) => item.name === "grid-intersections",
    )
    expect(
      (intersectionsItem?.meta as Record<string, unknown> | undefined)
        ?.experimental,
    ).toBe(true)
  })
})
