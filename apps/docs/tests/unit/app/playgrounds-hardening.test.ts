import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { NavbarPlayground } from "../../../src/playgrounds/navbar-playground"
import { scenarioHasInternalAccessoryInput } from "../../../src/playgrounds/navbar-playground-scenarios"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const docsRoot = path.resolve(currentDir, "../../..")

describe("astra:F22 — NavbarPlayground render counters do not rely on stripped React <Profiler>", () => {
  it("replaces <Profiler onRender> with commit-effect probes across workbench and scenarios", () => {
    const playgroundSrc = fs.readFileSync(
      path.join(docsRoot, "src/playgrounds/navbar-playground.tsx"),
      "utf8",
    )
    const scenariosSrc = fs.readFileSync(
      path.join(docsRoot, "src/playgrounds/navbar-playground-scenarios.tsx"),
      "utf8",
    )

    expect(playgroundSrc).not.toContain("<Profiler")
    expect(scenariosSrc).not.toContain("<Profiler")
    expect(playgroundSrc).toContain("NavbarCommitProbe")
    expect(playgroundSrc).toContain("InsetCommitProbe")
    expect(scenariosSrc).toContain("NavbarCommitProbe")
    expect(scenariosSrc).toContain("InsetCommitProbe")
  })
})

describe("astra:F30 — NavbarPlayground disables 'Accessory Input + OSK' in scenarios lacking an accessory input", () => {
  it("reports internal accessory availability strictly for scenarios mounting internalInputRef and disables the button otherwise", () => {
    expect(scenarioHasInternalAccessoryInput("5")).toBe(true)
    expect(scenarioHasInternalAccessoryInput("1")).toBe(false)
    expect(scenarioHasInternalAccessoryInput("2")).toBe(false)
    expect(scenarioHasInternalAccessoryInput("11")).toBe(false)

    const hasDisabledAttr = (tag: string | undefined) =>
      typeof tag === "string" && /\sdisabled(?:=""|\s|>)/.test(tag)

    // In Scenario 1 (no accessory input), 'Accessory Input + OSK' button is rendered disabled
    const scenario1Html = renderToStaticMarkup(
      createElement(NavbarPlayground, {
        initialMode: "scenarios",
        initialScenarioId: "1",
        onBackToShowcase: () => {},
      }),
    )
    const scenario1Btn = scenario1Html.match(
      /<button[^>]*>Accessory Input \+ OSK<\/button>/,
    )
    expect(scenario1Btn).not.toBeNull()
    expect(hasDisabledAttr(scenario1Btn?.[0])).toBe(true)
    expect(scenario1Html).toContain('data-testid="osk-accessory-unavailable"')

    // In Scenario 5 (Media with accessory input), 'Accessory Input + OSK' button stays enabled
    const scenario5Html = renderToStaticMarkup(
      createElement(NavbarPlayground, {
        initialMode: "scenarios",
        initialScenarioId: "5",
        onBackToShowcase: () => {},
      }),
    )
    const scenario5Btn = scenario5Html.match(
      /<button[^>]*>Accessory Input \+ OSK<\/button>/,
    )
    expect(scenario5Btn).not.toBeNull()
    expect(hasDisabledAttr(scenario5Btn?.[0])).toBe(false)
    expect(scenario5Html).not.toContain(
      'data-testid="osk-accessory-unavailable"',
    )

    // In Workbench mode, 'Accessory Input + OSK' button is enabled
    const workbenchHtml = renderToStaticMarkup(
      createElement(NavbarPlayground, {
        initialMode: "workbench",
        onBackToShowcase: () => {},
      }),
    )
    const workbenchBtn = workbenchHtml.match(
      /<button[^>]*>Accessory Input \+ OSK<\/button>/,
    )
    expect(workbenchBtn).not.toBeNull()
    expect(hasDisabledAttr(workbenchBtn?.[0])).toBe(false)
  })
})

describe("astra:F31 — ResolutionCascadePlayground AdaptiveDialog announces its own dialog Surface, not configurable nativeTarget", () => {
  it("resolves useResponsiveSurface(undefined, 'dialog') separately for AdaptiveDialogDescription", () => {
    const src = fs.readFileSync(
      path.join(docsRoot, "src/playgrounds/resolution-cascade-playground.tsx"),
      "utf8",
    )
    expect(src).toContain('useResponsiveSurface(undefined, "dialog")')
    expect(src).toMatch(
      /<AdaptiveDialogDescription>[\s\S]*formatSurfaceLabel\(dialogSurface\.surface\)[\s\S]*<\/AdaptiveDialogDescription>/,
    )
  })
})
