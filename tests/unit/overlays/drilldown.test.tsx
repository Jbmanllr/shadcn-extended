// @vitest-environment jsdom
import { describe, expect, it } from "vitest"

import { createTestRoot } from "../../setup/react-client"

import {
  Drilldown,
  DrilldownBack,
  DrilldownHeader,
  DrilldownTitle,
  DrilldownTrigger,
  DrilldownView,
} from "@/components/ui/shadcn-extended/drilldown"
import { useDrilldown } from "@/hooks/use-drilldown"

describe("Drilldown unit contracts", () => {
  it("omits type attribute on non-native render anchors while preserving type=button on default buttons and forwarding explicit type", () => {
    const root = createTestRoot()

    function Harness({ stack }: { readonly stack: readonly string[] }) {
      const drilldown = useDrilldown({ defaultView: "root", stack })
      return (
        <Drilldown controller={drilldown}>
          <DrilldownView id="root">
            <DrilldownTrigger to="details">Default Trigger</DrilldownTrigger>
            <DrilldownTrigger to="details" type="submit">
              Submit Trigger
            </DrilldownTrigger>
            <DrilldownTrigger
              to="details"
              nativeButton={false}
              render={<a href="#details" data-link="trigger" />}
            >
              Link Trigger
            </DrilldownTrigger>
          </DrilldownView>
          <DrilldownView id="details" showHeader={false}>
            <DrilldownHeader>
              <DrilldownBack>Default Back</DrilldownBack>
              <DrilldownBack type="submit">Submit Back</DrilldownBack>
              <DrilldownBack
                nativeButton={false}
                render={<a href="#root" data-link="back" />}
              >
                Link Back
              </DrilldownBack>
              <DrilldownTitle>Details</DrilldownTitle>
            </DrilldownHeader>
          </DrilldownView>
        </Drilldown>
      )
    }

    root.render(<Harness stack={["root"]} />)
    const rootButtons = Array.from(
      root.container.querySelectorAll<HTMLButtonElement>("button"),
    )
    expect(
      rootButtons
        .find((button) => button.textContent?.includes("Default Trigger"))
        ?.getAttribute("type"),
    ).toBe("button")
    expect(
      rootButtons
        .find((button) => button.textContent?.includes("Submit Trigger"))
        ?.getAttribute("type"),
    ).toBe("submit")
    const triggerAnchor = root.container.querySelector<HTMLAnchorElement>(
      'a[data-link="trigger"]',
    )
    expect(triggerAnchor).not.toBeNull()
    expect(triggerAnchor!.hasAttribute("type")).toBe(false)

    root.render(<Harness stack={["root", "details"]} />)
    const detailButtons = Array.from(
      root.container.querySelectorAll<HTMLButtonElement>("button"),
    )
    expect(
      detailButtons
        .find((button) => button.textContent?.includes("Default Back"))
        ?.getAttribute("type"),
    ).toBe("button")
    expect(
      detailButtons
        .find((button) => button.textContent?.includes("Submit Back"))
        ?.getAttribute("type"),
    ).toBe("submit")
    const backAnchor = root.container.querySelector<HTMLAnchorElement>(
      'a[data-link="back"]',
    )
    expect(backAnchor).not.toBeNull()
    expect(backAnchor!.hasAttribute("type")).toBe(false)
  })
})
