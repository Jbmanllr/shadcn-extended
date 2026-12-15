import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  assembleRegistryObject,
  discoverManifestPaths,
} from "../../../scripts/build-registry.mjs"
import {
  validateCoreManifestPurity,
  validateManifestDependencySync,
  validateManifestItemMetadata,
} from "../../../scripts/check-registry-invariants.mjs"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  TIER1_CAPABILITY_ISOLATION_RULES,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import { validateManifestCssMirrorSync } from "../../../scripts/lib/governance-invariants.mjs"
import { renderRootLlmsTxt } from "../../../scripts/lib/llms-catalog.mjs"
import {
  INTERNAL_UI_ITEMS,
  ROOT_DIR,
} from "../../../scripts/lib/registry-scan.mjs"
import {
  buildIsolatedCapabilityFixtures,
  validateInstalledConsumerCss,
} from "../../../scripts/lib/verify-cli-fixtures.mjs"
import { collectTargetRegistryItems } from "../../../scripts/verify-cli-install.mjs"

const PATTERNS_REL = "registry/shadcn/styles/patterns.manifest.json"
const HATCHED_SELECTOR =
  ':where(.pattern-hatched, [data-slot="grid-cell"][data-pattern="hatched"])'
const DOTTED_SELECTOR =
  ':where(.pattern-dotted, [data-slot="grid-cell"][data-pattern="dotted"])'

function readPatternsManifest(): Record<string, unknown> {
  return JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, PATTERNS_REL), "utf8"),
  ) as Record<string, unknown>
}

describe("patterns registry:style manifest, isolation & stylesheet parity (#457)", () => {
  it("discovers patterns as a zero-file, zero-dep CSS-only style in the flat registry and functional styles index without changing public UI or demo counts", () => {
    const discovered = discoverManifestPaths()
    expect(
      discovered.some(
        (entry) =>
          entry.category === "styles" &&
          entry.fullPath.endsWith("patterns.manifest.json"),
      ),
    ).toBe(true)

    const manifest = readPatternsManifest()
    expect(manifest.name).toBe("patterns")
    expect(manifest.type).toBe("registry:style")
    expect(manifest.files ?? []).toEqual([])
    expect(manifest.dependencies ?? []).toEqual([])
    expect(manifest.devDependencies ?? []).toEqual([])
    expect(manifest.registryDependencies ?? []).toEqual([])
    expect(manifest.cssVars).toBeUndefined()
    expect(manifest.css).toBeDefined()
    expect(
      Object.keys(manifest.css as Record<string, unknown>).length,
    ).toBeGreaterThan(0)

    expect(validateManifestItemMetadata(manifest, PATTERNS_REL)).toEqual([])
    expect(validateCoreManifestPurity(manifest, PATTERNS_REL)).toEqual([])

    const assembled = assembleRegistryObject()
    const patternsItem = assembled.items.find(
      (item) => item.name === "patterns",
    )
    expect(patternsItem).toBeDefined()
    expect(patternsItem?.type).toBe("registry:style")

    const publicUiCount = assembled.items.filter(
      (item) =>
        item.type === "registry:ui" &&
        typeof item.name === "string" &&
        !INTERNAL_UI_ITEMS.has(item.name),
    ).length
    const demoCount = assembled.items.filter(
      (item) => item.type === "registry:component",
    ).length
    expect(publicUiCount).toBe(28)
    expect(demoCount).toBe(28)

    const renderedLlms = renderRootLlmsTxt({ registry: assembled })
    expect(renderedLlms).toContain("`patterns`")
    expect(renderedLlms).toContain("Opt-in Functional Styles")
  })

  it("enforces strict zero-dependency capability isolation on patterns and rejects added npm, UI, or sibling style dependencies", () => {
    expect(TIER1_CAPABILITY_ISOLATION_RULES).toHaveProperty("patterns")
    expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("patterns")

    const assembled = assembleRegistryObject()
    const itemsByName = new Map(
      assembled.items.map((item) => [String(item.name), item]),
    )

    const graph = resolveTransitiveRegistryGraph(
      "patterns",
      itemsByName,
      ROOT_DIR,
    )
    expect(graph.found).toBe(true)
    expect([...graph.registryDependencies]).toEqual([])
    expect([...graph.transitiveDependencies]).toEqual([])

    expect(
      validateCapabilityIsolation(itemsByName, {
        rootDir: ROOT_DIR,
        rules: {
          patterns: TIER1_CAPABILITY_ISOLATION_RULES.patterns,
        },
      }),
    ).toEqual([])

    // Negative control: adding npm, UI, or sibling registry:style dependency fails isolation
    const pollutedMap = new Map(itemsByName)
    pollutedMap.set("patterns", {
      ...(itemsByName.get("patterns") as Record<string, unknown>),
      dependencies: ["react"],
      registryDependencies: [
        "button",
        "Jbmanllr/shadcn-extended/adaptive-overlay-css",
      ],
    })
    const capErrors = validateCapabilityIsolation(pollutedMap, {
      rootDir: ROOT_DIR,
      rules: {
        patterns: TIER1_CAPABILITY_ISOLATION_RULES.patterns,
      },
    })
    expect(capErrors.some((err) => err.includes("react"))).toBe(true)
    expect(capErrors.some((err) => err.includes("button"))).toBe(true)
    expect(capErrors.some((err) => err.includes("adaptive-overlay-css"))).toBe(
      true,
    )

    // Negative control: validateManifestDependencySync rejects host/npm deps on patterns
    const depSyncErrors = validateManifestDependencySync(
      [
        {
          ...readPatternsManifest(),
          dependencies: ["@base-ui/react"],
          registryDependencies: ["button"],
        },
      ],
      { stockUiNames: new Set(["button"]) },
    )
    expect(
      depSyncErrors.some(
        (err) => err.includes("patterns") && err.includes("button"),
      ),
    ).toBe(true)
    expect(
      depSyncErrors.some(
        (err) => err.includes("patterns") && err.includes("@base-ui/react"),
      ),
    ).toBe(true)
  })

  it("keeps patterns manifest CSS in parity with src/index.css and apps/docs/src/app.css and catches missing selectors, changed declarations, and duplicate rules", () => {
    const manifest = readPatternsManifest()
    const entries = [{ relPath: PATTERNS_REL, item: manifest }]

    const indexCssSource = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    const docsAppCssSource = fs.readFileSync(
      path.join(ROOT_DIR, "apps/docs/src/app.css"),
      "utf8",
    )

    expect(validateManifestCssMirrorSync(entries, indexCssSource)).toEqual([])
    expect(
      validateManifestCssMirrorSync(entries, docsAppCssSource, {
        indexCssPath: "apps/docs/src/app.css",
      }),
    ).toEqual([])

    // Negative control 1: missing selector in stylesheet
    const missingSelectorCss = indexCssSource.replace(
      /[ \t]*:where\([\s\S]*?\.pattern-hatched[\s\S]*?\{[\s\S]*?\}/,
      "",
    )
    const missingSelectorErrors = validateManifestCssMirrorSync(
      entries,
      missingSelectorCss,
    )
    expect(
      missingSelectorErrors.some(
        (err) =>
          err.includes("missing manifest CSS selector") &&
          err.includes("pattern-hatched"),
      ),
    ).toBe(true)

    // Negative control 2: changed declaration in stylesheet
    const changedDeclCss = indexCssSource.replace("315deg", "45deg")
    const changedDeclErrors = validateManifestCssMirrorSync(
      entries,
      changedDeclCss,
    )
    expect(
      changedDeclErrors.some(
        (err) => err.includes("drifted") && err.includes("background-image"),
      ),
    ).toBe(true)

    // Negative control 3: duplicate rule block in stylesheet
    const duplicateRuleCss = `${indexCssSource}\n@layer components {\n  ${DOTTED_SELECTOR} {\n    background-image: radial-gradient(circle, var(--pattern-color, var(--border)) calc(var(--pattern-stroke, 1px) - 0.5px), transparent calc(var(--pattern-stroke, 1px) + 0.5px));\n    background-size: var(--pattern-size, 10px) var(--pattern-size, 10px);\n    background-position: center;\n  }\n}\n`
    const duplicateMirrorErrors = validateManifestCssMirrorSync(
      entries,
      duplicateRuleCss,
    )
    expect(
      duplicateMirrorErrors.some(
        (err) => /duplicate/i.test(err) && err.includes("pattern-dotted"),
      ),
    ).toBe(true)

    // Negative control 4: duplicate rule block in consumer CSS check
    const consumerDuplicateCss = [
      `@layer components {`,
      `  ${HATCHED_SELECTOR} {`,
      `    background-image: repeating-linear-gradient(var(--hatch-angle, 315deg), var(--pattern-color, var(--border)) 0 var(--pattern-stroke, 1px), transparent var(--pattern-stroke, 1px) var(--pattern-size, 10px));`,
      `    background-size: auto;`,
      `    background-position: center;`,
      `  }`,
      `  ${HATCHED_SELECTOR} {`,
      `    background-image: repeating-linear-gradient(var(--hatch-angle, 315deg), var(--pattern-color, var(--border)) 0 var(--pattern-stroke, 1px), transparent var(--pattern-stroke, 1px) var(--pattern-size, 10px));`,
      `    background-size: auto;`,
      `    background-position: center;`,
      `  }`,
      `}`,
    ].join("\n")
    const consumerDuplicateErrors = validateInstalledConsumerCss(
      consumerDuplicateCss,
      {
        requiredCssRules: [
          {
            selector: HATCHED_SELECTOR,
            declarations: {
              "background-size": "auto",
              "background-position": "center",
            },
          },
        ],
      },
    )
    expect(
      consumerDuplicateErrors.some(
        (err) => /duplicate/i.test(err) && err.includes("pattern-hatched"),
      ),
    ).toBe(true)
  })

  it("plans a standalone T2 CLI fixture for patterns with preserved host theme, zero new files/packages, and manual CSS parity", () => {
    const assembled = assembleRegistryObject()
    const targets = collectTargetRegistryItems(assembled)
    expect(targets.styles).toContain("patterns")

    const fixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "t2",
      registryObj: assembled,
    })
    const patternsFixture = fixtures.find((f) => f.name === "patterns-standard")
    expect(patternsFixture).toBeDefined()
    expect(patternsFixture?.installSteps).toEqual([["patterns"]])
    expect(patternsFixture?.itemKind).toBe("style")
    expect(patternsFixture?.includeBaseShadcnDeps).toBe(false)
    expect(patternsFixture?.expectZeroNewFiles).toBe(true)
    expect(patternsFixture?.expectUnchangedPackages).toBe(true)
    expect(patternsFixture?.expectManualCssParity).toBe(true)
    expect(patternsFixture?.requiredBasenames).toEqual([])
    expect(patternsFixture?.initialCss).toContain(":root")
    expect(patternsFixture?.initialCss).toContain(".dark")
    expect(patternsFixture?.initialCss).toContain(".host-custom-band")
    expect(
      patternsFixture?.requiredCssRules?.some((r) =>
        r.selector.includes(".pattern-hatched"),
      ),
    ).toBe(true)
    expect(
      patternsFixture?.requiredCssRules?.some((r) =>
        r.selector.includes(".pattern-dotted"),
      ),
    ).toBe(true)

    // Manual CSS documented in docs/guides/styling.mdx matches patterns.manifest.json
    const stylingGuide = fs.readFileSync(
      path.join(ROOT_DIR, "docs/guides/styling.mdx"),
      "utf8",
    )
    expect(stylingGuide).toContain('<InstallTabs name="patterns" />')
    const cssBlockMatch = /### Manual CSS[\s\S]*?```css\n([\s\S]*?)```/.exec(
      stylingGuide,
    )
    expect(cssBlockMatch?.[1]).toBeDefined()
    expect(
      validateManifestCssMirrorSync(
        [{ relPath: PATTERNS_REL, item: readPatternsManifest() }],
        cssBlockMatch![1],
        { indexCssPath: "docs/guides/styling.mdx" },
      ),
    ).toEqual([])
  })
})
