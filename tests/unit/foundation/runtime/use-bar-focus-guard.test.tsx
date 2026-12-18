// @vitest-environment jsdom

import { act, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  createNavbarHandle,
  Navbar,
  NavbarClose,
  NavbarContent,
  NavbarProvider,
  NavbarTrigger,
  type BarFocusOnOpen,
} from "@/components/ui/shadcn-extended/navbar"
import { createTestRoot } from "../../../setup/react-client"

afterEach(() => {
  vi.restoreAllMocks()
})

function openViaKeyboardTrigger(trigger: HTMLElement): void {
  act(() => {
    trigger.focus()
    trigger.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    )
    trigger.click()
  })
}

function clickElement(element: HTMLElement): void {
  act(() => {
    element.click()
  })
}

const nativeMatches = Element.prototype.matches

function disableMatchesOn(element: HTMLElement): void {
  Object.defineProperty(element, "matches", {
    configurable: true,
    value(selector: string) {
      if (selector === ":disabled") {
        throw new Error("Simulated unsupported :disabled selector")
      }
      return nativeMatches.call(this, selector)
    },
  })
}

describe("useBarRuntime focus guard, fieldset-disabled, and activeElement verification", () => {
  it("skips controls disabled via ancestor <fieldset disabled> (via :disabled and fallback walk) and focuses the next enabled control with preventScroll", () => {
    const root = createTestRoot()
    const handle = createNavbarHandle()

    root.render(
      <NavbarProvider
        edge="top"
        behavior="toggleable"
        focusOnOpen="first"
        handle={handle}
      >
        <NavbarTrigger data-testid="trigger">Open</NavbarTrigger>
        <Navbar aria-label="Fieldset nav">
          <NavbarContent>
            <fieldset disabled>
              <button type="button" data-testid="btn-css-disabled">
                Disabled via CSS matches
              </button>
              <button type="button" data-testid="btn-fallback-disabled">
                Disabled via fallback walk
              </button>
            </fieldset>
            <a href="/settings" data-testid="enabled-link">
              Settings
            </a>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )

    const trigger = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="trigger"]',
    )!
    const btnCss = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="btn-css-disabled"]',
    )!
    const btnFallback = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="btn-fallback-disabled"]',
    )!
    const enabledLink = root.container.querySelector<HTMLAnchorElement>(
      '[data-testid="enabled-link"]',
    )!

    Object.defineProperty(btnFallback, "matches", {
      configurable: true,
      value: undefined,
    })
    const cssFocusSpy = vi.spyOn(btnCss, "focus")
    const fallbackFocusSpy = vi.spyOn(btnFallback, "focus")
    const linkFocusSpy = vi.spyOn(enabledLink, "focus")

    openViaKeyboardTrigger(trigger)

    expect(document.activeElement).toBe(enabledLink)
    expect(cssFocusSpy).not.toHaveBeenCalled()
    expect(fallbackFocusSpy).not.toHaveBeenCalled()
    expect(linkFocusSpy).toHaveBeenCalledWith({ preventScroll: true })
  })

  it("honors HTML first-<legend> exemption and non-form <a> links inside <fieldset disabled>, while rejecting second-<legend> and nested-fieldset controls", () => {
    const root = createTestRoot()

    function FirstLegendScene() {
      return (
        <NavbarProvider
          edge="top"
          behavior="toggleable"
          focusOnOpen="first"
          defaultOpen={false}
        >
          <NavbarTrigger data-testid="trigger-1">Open 1</NavbarTrigger>
          <Navbar aria-label="First legend nav">
            <NavbarContent>
              <fieldset disabled>
                <legend>
                  <button type="button" data-testid="first-legend-btn">
                    First legend action
                  </button>
                </legend>
              </fieldset>
            </NavbarContent>
          </Navbar>
        </NavbarProvider>
      )
    }

    root.render(<FirstLegendScene />)
    const trigger1 = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="trigger-1"]',
    )!
    const firstLegendBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="first-legend-btn"]',
    )!
    disableMatchesOn(firstLegendBtn)

    openViaKeyboardTrigger(trigger1)
    expect(document.activeElement).toBe(firstLegendBtn)

    // Second <legend> and nested <fieldset><legend> inside an outer disabled fieldset are skipped; <a> succeeds
    root.render(
      <NavbarProvider
        key="second-scene"
        edge="top"
        behavior="toggleable"
        focusOnOpen="first"
        defaultOpen={false}
      >
        <NavbarTrigger data-testid="trigger-2">Open 2</NavbarTrigger>
        <Navbar aria-label="Second legend nav">
          <NavbarContent>
            <fieldset disabled>
              <legend>Group heading</legend>
              <legend>
                <button type="button" data-testid="second-legend-btn">
                  Second legend
                </button>
              </legend>
              <fieldset>
                <legend>
                  <button type="button" data-testid="nested-legend-btn">
                    Nested legend
                  </button>
                </legend>
              </fieldset>
              <a href="/help" data-testid="fieldset-link">
                Help
              </a>
            </fieldset>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )

    const trigger2 = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="trigger-2"]',
    )!
    const secondLegendBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="second-legend-btn"]',
    )!
    const nestedLegendBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="nested-legend-btn"]',
    )!
    const fieldsetLink = root.container.querySelector<HTMLAnchorElement>(
      '[data-testid="fieldset-link"]',
    )!
    disableMatchesOn(secondLegendBtn)
    disableMatchesOn(nestedLegendBtn)
    disableMatchesOn(fieldsetLink)

    const secondFocusSpy = vi.spyOn(secondLegendBtn, "focus")
    const nestedFocusSpy = vi.spyOn(nestedLegendBtn, "focus")

    openViaKeyboardTrigger(trigger2)

    expect(document.activeElement).toBe(fieldsetLink)
    expect(secondFocusSpy).not.toHaveBeenCalled()
    expect(nestedFocusSpy).not.toHaveBeenCalled()
  })

  it("verifies activeElement after focus() and advances to the next candidate, container fallback, or leaves focus untouched when container rejects focus", () => {
    const root = createTestRoot()

    function CandidateScene({
      sceneKey,
      focusOnOpen = "first",
      includeSecondButton = true,
    }: {
      readonly sceneKey: string
      readonly focusOnOpen?: BarFocusOnOpen
      readonly includeSecondButton?: boolean
    }) {
      return (
        <NavbarProvider
          key={sceneKey}
          edge="top"
          behavior="toggleable"
          focusOnOpen={focusOnOpen}
          defaultOpen={false}
        >
          <NavbarTrigger data-testid="trigger">Open</NavbarTrigger>
          <Navbar data-testid="nav" aria-label="Fallback nav">
            <NavbarContent>
              <button type="button" data-testid="unfocusable-btn">
                Unfocusable
              </button>
              {includeSecondButton ? (
                <button type="button" data-testid="real-btn">
                  Focusable
                </button>
              ) : null}
            </NavbarContent>
          </Navbar>
        </NavbarProvider>
      )
    }

    // 1. First candidate rejects focus -> advances to second candidate
    root.render(<CandidateScene sceneKey="advance" includeSecondButton />)
    const trigger1 = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="trigger"]',
    )!
    const unfocusable1 = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="unfocusable-btn"]',
    )!
    const realBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="real-btn"]',
    )!
    vi.spyOn(unfocusable1, "focus").mockImplementation(() => {})

    openViaKeyboardTrigger(trigger1)
    expect(document.activeElement).toBe(realBtn)

    // 2. Every candidate rejects focus -> falls back to container (<nav tabIndex=-1>)
    root.render(
      <CandidateScene
        sceneKey="container-fallback"
        includeSecondButton={false}
      />,
    )
    const trigger2 = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="trigger"]',
    )!
    const nav2 = root.container.querySelector<HTMLElement>(
      '[data-testid="nav"]',
    )!
    const unfocusable2 = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="unfocusable-btn"]',
    )!
    vi.spyOn(unfocusable2, "focus").mockImplementation(() => {})

    openViaKeyboardTrigger(trigger2)
    expect(document.activeElement).toBe(nav2)

    // 3. Container also rejects focus -> leaves focus on trigger without engaging data-locked
    root.render(
      <CandidateScene
        sceneKey="non-focusable-container"
        includeSecondButton={false}
      />,
    )
    const trigger3 = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="trigger"]',
    )!
    const nav3 = root.container.querySelector<HTMLElement>(
      '[data-testid="nav"]',
    )!
    const unfocusable3 = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="unfocusable-btn"]',
    )!
    vi.spyOn(unfocusable3, "focus").mockImplementation(() => {})
    vi.spyOn(nav3, "focus").mockImplementation(() => {})

    openViaKeyboardTrigger(trigger3)
    expect(document.activeElement).toBe(trigger3)
    expect(nav3.hasAttribute("data-locked")).toBe(false)
  })

  it("rejects triggers disabled via disabled/<fieldset disabled>/aria-disabled, disconnected, or unresponsive focus() on voluntary close, and restores valid triggers with preventScroll", () => {
    const root = createTestRoot()

    function RestoreHarness({
      fieldsetDisabled,
      triggerDisabled,
      ariaDisabled,
      mountTrigger,
      disableTriggerMatches = false,
    }: {
      readonly fieldsetDisabled: boolean
      readonly triggerDisabled: boolean
      readonly ariaDisabled: boolean
      readonly mountTrigger: boolean
      readonly disableTriggerMatches?: boolean
    }) {
      return (
        <NavbarProvider
          edge="top"
          behavior="toggleable"
          focusOnOpen="first"
          defaultOpen={false}
        >
          <fieldset disabled={fieldsetDisabled}>
            {mountTrigger ? (
              <NavbarTrigger
                data-testid="restore-trigger"
                disabled={triggerDisabled}
                aria-disabled={ariaDisabled ? "true" : undefined}
              >
                Toggle
              </NavbarTrigger>
            ) : null}
          </fieldset>
          <Navbar data-testid="restore-nav" aria-label="Restore nav">
            <NavbarContent>
              <a href="#home" data-testid="inside-link">
                Home
              </a>
              <NavbarClose data-testid="restore-close">Close</NavbarClose>
            </NavbarContent>
          </Navbar>
          <button type="button" data-testid="outside-btn">
            Outside
          </button>
          <span data-disable-matches={String(disableTriggerMatches)} />
        </NavbarProvider>
      )
    }

    const baseProps = {
      fieldsetDisabled: false,
      triggerDisabled: false,
      ariaDisabled: false,
      mountTrigger: true,
    }

    // 1. Valid connected trigger receives focus with { preventScroll: true }
    root.render(<RestoreHarness {...baseProps} />)
    const trigger = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="restore-trigger"]',
    )!
    const insideLink = root.container.querySelector<HTMLAnchorElement>(
      '[data-testid="inside-link"]',
    )!
    const closeBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="restore-close"]',
    )!
    const triggerFocusSpy = vi.spyOn(trigger, "focus")

    openViaKeyboardTrigger(trigger)
    expect(document.activeElement).toBe(insideLink)
    triggerFocusSpy.mockClear()

    clickElement(closeBtn)
    expect(document.activeElement).toBe(trigger)
    expect(triggerFocusSpy).toHaveBeenCalledWith({ preventScroll: true })

    // 2. Trigger disabled via ancestor <fieldset disabled> (:disabled check) is skipped
    openViaKeyboardTrigger(trigger)
    expect(document.activeElement).toBe(insideLink)
    root.render(<RestoreHarness {...baseProps} fieldsetDisabled />)
    triggerFocusSpy.mockClear()
    clickElement(closeBtn)
    expect(triggerFocusSpy).not.toHaveBeenCalled()

    // 3. Trigger disabled via ancestor <fieldset disabled> (fallback walk when matches unavailable) is skipped
    root.render(<RestoreHarness {...baseProps} />)
    openViaKeyboardTrigger(trigger)
    root.render(
      <RestoreHarness {...baseProps} fieldsetDisabled disableTriggerMatches />,
    )
    disableMatchesOn(trigger)
    triggerFocusSpy.mockClear()
    clickElement(closeBtn)
    expect(triggerFocusSpy).not.toHaveBeenCalled()

    // 4. Natively disabled trigger and aria-disabled trigger are skipped
    root.render(<RestoreHarness {...baseProps} />)
    openViaKeyboardTrigger(trigger)
    root.render(<RestoreHarness {...baseProps} triggerDisabled />)
    triggerFocusSpy.mockClear()
    clickElement(closeBtn)
    expect(triggerFocusSpy).not.toHaveBeenCalled()

    root.render(<RestoreHarness {...baseProps} />)
    openViaKeyboardTrigger(trigger)
    root.render(<RestoreHarness {...baseProps} ariaDisabled />)
    triggerFocusSpy.mockClear()
    clickElement(closeBtn)
    expect(triggerFocusSpy).not.toHaveBeenCalled()

    // 5. Disconnected trigger is skipped safely without throwing
    root.render(<RestoreHarness {...baseProps} />)
    openViaKeyboardTrigger(trigger)
    root.render(<RestoreHarness {...baseProps} mountTrigger={false} />)
    triggerFocusSpy.mockClear()
    clickElement(closeBtn)
    expect(triggerFocusSpy).not.toHaveBeenCalled()

    // 6. Unresponsive trigger focus() does not throw and leaves activeElement off trigger
    root.render(<RestoreHarness {...baseProps} />)
    const remountedTrigger = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="restore-trigger"]',
    )!
    openViaKeyboardTrigger(remountedTrigger)
    const unresponsiveSpy = vi
      .spyOn(remountedTrigger, "focus")
      .mockImplementation(() => {})
    clickElement(closeBtn)
    expect(unresponsiveSpy).toHaveBeenCalledWith({ preventScroll: true })
    expect(document.activeElement).not.toBe(remountedTrigger)
  })

  it("clears focus-within Retraction Lock automatically when <Navbar> unmounts inside a live <NavbarProvider>", () => {
    const root = createTestRoot()
    let setMountedBar!: (next: boolean) => void

    function UnmountBarHarness() {
      const [mountedBar, setMounted] = useState(true)
      setMountedBar = setMounted
      return (
        <NavbarProvider edge="top" behavior="retractable">
          {mountedBar ? (
            <Navbar data-testid="bar" aria-label="Retractable">
              <NavbarContent>
                <input
                  type="text"
                  aria-label="Bar search"
                  data-testid="bar-input"
                />
              </NavbarContent>
            </Navbar>
          ) : null}
        </NavbarProvider>
      )
    }

    root.render(<UnmountBarHarness />)
    const bar = root.container.querySelector<HTMLElement>(
      '[data-testid="bar"]',
    )!
    const input = root.container.querySelector<HTMLInputElement>(
      '[data-testid="bar-input"]',
    )!

    act(() => {
      input.focus()
    })
    expect(bar.hasAttribute("data-locked")).toBe(true)

    act(() => {
      setMountedBar(false)
    })
    act(() => {
      setMountedBar(true)
    })

    const remountedBar = root.container.querySelector<HTMLElement>(
      '[data-testid="bar"]',
    )!
    expect(remountedBar.hasAttribute("data-locked")).toBe(false)
  })

  it("treats ARIA role='spinbutton' as editable across pointer Retraction Lock, touch focusOnOpen skipping, and toggleable Escape suppression via dom-utils", () => {
    const root = createTestRoot()

    // 1. Pointer focus on role="spinbutton" inside a retractable bar engages Retraction Lock
    root.render(
      <NavbarProvider edge="top" behavior="retractable">
        <Navbar data-testid="retract-bar" aria-label="Retractable spinbutton">
          <NavbarContent>
            <button type="button" data-testid="plain-btn">
              Menu
            </button>
            <span
              role="spinbutton"
              tabIndex={0}
              aria-label="Hour"
              data-testid="bar-spinbutton"
            >
              10
            </span>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )

    const retractBar = root.container.querySelector<HTMLElement>(
      '[data-testid="retract-bar"]',
    )!
    const plainBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="plain-btn"]',
    )!
    const barSpinbutton = root.container.querySelector<HTMLElement>(
      '[data-testid="bar-spinbutton"]',
    )!

    act(() => {
      plainBtn.dispatchEvent(new Event("pointerdown", { bubbles: true }))
      plainBtn.focus()
    })
    expect(retractBar.hasAttribute("data-locked")).toBe(false)

    act(() => {
      barSpinbutton.dispatchEvent(new Event("pointerdown", { bubbles: true }))
      barSpinbutton.focus()
    })
    expect(retractBar.hasAttribute("data-locked")).toBe(true)

    // 2. Touch focusOnOpen="first" skips leading role="spinbutton" and Escape inside spinbutton or Shadow DOM input does not dismiss
    root.render(
      <div>
        <div data-testid="shadow-host" />
        <NavbarProvider
          key="toggleable-spin"
          edge="top"
          behavior="toggleable"
          focusOnOpen="first"
          defaultOpen={false}
        >
          <NavbarTrigger data-testid="touch-trigger">Open</NavbarTrigger>
          <Navbar data-testid="toggle-bar" aria-label="Toggleable spinbutton">
            <NavbarContent>
              <span
                role="spinbutton"
                tabIndex={0}
                aria-label="Minute"
                data-testid="leading-spinbutton"
              >
                30
              </span>
              <a href="/next" data-testid="after-spinbutton-link">
                Next
              </a>
            </NavbarContent>
          </Navbar>
        </NavbarProvider>
      </div>,
    )

    const touchTrigger = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="touch-trigger"]',
    )!
    const toggleBar = root.container.querySelector<HTMLElement>(
      '[data-testid="toggle-bar"]',
    )!
    const leadingSpinbutton = root.container.querySelector<HTMLElement>(
      '[data-testid="leading-spinbutton"]',
    )!
    const afterLink = root.container.querySelector<HTMLAnchorElement>(
      '[data-testid="after-spinbutton-link"]',
    )!
    const shadowHost = root.container.querySelector<HTMLDivElement>(
      '[data-testid="shadow-host"]',
    )!
    const shadowRoot = shadowHost.attachShadow({ mode: "open" })
    const shadowInput = document.createElement("input")
    shadowInput.type = "text"
    shadowRoot.append(shadowInput)

    act(() => {
      const pointerDown = new Event("pointerdown", { bubbles: true })
      Object.defineProperty(pointerDown, "pointerType", { value: "touch" })
      touchTrigger.dispatchEvent(pointerDown)
      touchTrigger.click()
    })
    expect(toggleBar.hasAttribute("data-open")).toBe(true)
    expect(document.activeElement).toBe(afterLink)

    // Escape from spinbutton and open Shadow DOM input must keep bar open
    act(() => {
      leadingSpinbutton.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      )
      shadowInput.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      )
    })
    expect(toggleBar.hasAttribute("data-open")).toBe(true)

    // Escape from non-editable link dismisses bar cleanly
    act(() => {
      afterLink.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      )
    })
    expect(toggleBar.hasAttribute("data-closed")).toBe(true)
  })
})
