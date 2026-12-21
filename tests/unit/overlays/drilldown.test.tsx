// @vitest-environment jsdom
import { act, useState } from "react"
import { describe, expect, it, onTestFinished } from "vitest"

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

  it("replaces and cleans up pointer-focus blur listeners and data-drilldown-pointer-focus on persistent external resolveFocus targets", () => {
    const externalTarget = document.createElement("button")
    externalTarget.type = "button"
    externalTarget.textContent = "External focus target"
    document.body.appendChild(externalTarget)
    onTestFinished(() => externalTarget.remove())

    const activeBlurListeners = new Set<EventListenerOrEventListenerObject>()
    const origAdd = externalTarget.addEventListener.bind(externalTarget)
    const origRemove = externalTarget.removeEventListener.bind(externalTarget)
    externalTarget.addEventListener = (
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | AddEventListenerOptions,
    ) => {
      if (listener !== null) {
        if (type === "blur") {
          activeBlurListeners.add(listener)
        }
        origAdd(type, listener, options)
      }
    }
    externalTarget.removeEventListener = (
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | EventListenerOptions,
    ) => {
      if (listener !== null) {
        if (type === "blur") {
          activeBlurListeners.delete(listener)
        }
        origRemove(type, listener, options)
      }
    }

    const root = createTestRoot()

    function PointerHarness() {
      const controller = useDrilldown({ defaultView: "root" })
      return (
        <Drilldown controller={controller} resolveFocus={() => externalTarget}>
          <DrilldownView id="root" title="Root">
            <DrilldownTrigger to="sub" tabIndex={-1}>
              Go Sub
            </DrilldownTrigger>
          </DrilldownView>
          <DrilldownView id="sub" title="Sub">
            <DrilldownTrigger to="leaf" tabIndex={-1}>
              Go Leaf
            </DrilldownTrigger>
          </DrilldownView>
          <DrilldownView id="leaf" title="Leaf">
            <DrilldownTrigger to="deep" tabIndex={-1}>
              Go Deep
            </DrilldownTrigger>
          </DrilldownView>
          <DrilldownView id="deep" title="Deep">
            <span>Done</span>
          </DrilldownView>
        </Drilldown>
      )
    }

    root.render(<PointerHarness />)

    for (const targetView of ["sub", "leaf", "deep"]) {
      const trigger = root.container.querySelector<HTMLButtonElement>(
        `[data-drilldown-trigger-to="${targetView}"]`,
      )
      expect(trigger).not.toBeNull()
      act(() => {
        trigger!.dispatchEvent(new Event("pointerdown", { bubbles: true }))
        trigger!.click()
      })
      expect(externalTarget.hasAttribute("data-drilldown-pointer-focus")).toBe(
        true,
      )
      expect(activeBlurListeners.size).toBe(1)
    }

    // Unmounting clears both the marker attribute and the active blur listener
    root.unmount()
    expect(externalTarget.hasAttribute("data-drilldown-pointer-focus")).toBe(
      false,
    )
    expect(activeBlurListeners.size).toBe(0)
  })

  it("does not steal focus on controlled forward/back transitions when container is closed, inert, hidden, or aria-hidden, while preserving focus moves when visible", () => {
    const outsideButton = document.createElement("button")
    outsideButton.type = "button"
    outsideButton.textContent = "Outside"
    document.body.appendChild(outsideButton)
    onTestFinished(() => outsideButton.remove())

    type View = "root" | "child"
    let setStackFn!: (next: readonly View[]) => void

    function ControlledContainerHarness({
      inactiveAttr,
    }: {
      readonly inactiveAttr:
        "data-closed" | "inert" | "hidden" | "aria-hidden" | null
    }) {
      const [stack, setStack] = useState<readonly View[]>(["root"])
      setStackFn = setStack
      const controller = useDrilldown<View>({
        stack,
        onStackChange: setStack,
      })
      const wrapperProps =
        inactiveAttr === "data-closed"
          ? { "data-closed": "" }
          : inactiveAttr === "inert"
            ? { inert: true }
            : inactiveAttr === "hidden"
              ? { hidden: true }
              : inactiveAttr === "aria-hidden"
                ? { "aria-hidden": true as const }
                : {}

      return (
        <div {...wrapperProps}>
          <Drilldown controller={controller}>
            <DrilldownView id="root">
              <DrilldownTrigger to="child">Go child</DrilldownTrigger>
            </DrilldownView>
            <DrilldownView id="child" title="Child">
              <button type="button">Child action</button>
            </DrilldownView>
          </Drilldown>
        </div>
      )
    }

    for (const inactiveAttr of [
      "data-closed",
      "inert",
      "hidden",
      "aria-hidden",
    ] as const) {
      const root = createTestRoot()
      outsideButton.focus()
      expect(document.activeElement).toBe(outsideButton)

      root.render(<ControlledContainerHarness inactiveAttr={inactiveAttr} />)
      act(() => {
        setStackFn(["root", "child"])
      })
      expect(document.activeElement).toBe(outsideButton)

      act(() => {
        setStackFn(["root"])
      })
      expect(document.activeElement).toBe(outsideButton)
      root.unmount()
    }

    // Visible container still moves focus on controlled forward and back transitions
    const visibleRoot = createTestRoot()
    outsideButton.focus()
    visibleRoot.render(<ControlledContainerHarness inactiveAttr={null} />)

    act(() => {
      setStackFn(["root", "child"])
    })
    const backButton = visibleRoot.container.querySelector<HTMLButtonElement>(
      '[data-slot="drilldown-back"]',
    )
    expect(backButton).not.toBeNull()
    expect(document.activeElement).toBe(backButton)

    act(() => {
      setStackFn(["root"])
    })
    const childTrigger = visibleRoot.container.querySelector<HTMLButtonElement>(
      '[data-drilldown-trigger-to="child"]',
    )
    expect(childTrigger).not.toBeNull()
    expect(document.activeElement).toBe(childTrigger)
  })
})
