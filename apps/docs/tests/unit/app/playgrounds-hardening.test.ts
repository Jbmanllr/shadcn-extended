import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { NavbarPlayground } from "../../../src/playgrounds/navbar-playground"
import { scenarioHasInternalAccessoryInput } from "../../../src/playgrounds/navbar-playground-scenarios"

describe("astra:F30 — NavbarPlayground disables 'Accessory Input + OSK' in scenarios lacking an accessory input", () => {
  it("reports internal accessory availability strictly for scenarios mounting internalInputRef and disables the button otherwise", () => {
    expect(scenarioHasInternalAccessoryInput("5")).toBe(true)
    expect(scenarioHasInternalAccessoryInput("1")).toBe(false)
    expect(scenarioHasInternalAccessoryInput("2")).toBe(false)
    expect(scenarioHasInternalAccessoryInput("11")).toBe(false)

    const hasDisabledAttr = (tag: string | undefined) =>
      typeof tag === "string" && /\sdisabled(?:=""|\s|>)/.test(tag)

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
