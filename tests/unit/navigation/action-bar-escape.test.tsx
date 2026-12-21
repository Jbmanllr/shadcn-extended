// @vitest-environment jsdom

import { act } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  ActionBar,
  ActionBarAction,
  ActionBarClear,
  ActionBarContent,
  ActionBarInput,
} from "@/components/ui/shadcn-extended/action-bar"
import { createTestRoot } from "../../setup/react-client"

afterEach(() => {
  vi.restoreAllMocks()
})

function dispatchEscape(target: EventTarget): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    composed: true,
    cancelable: true,
  })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

describe("ActionBar Escape dismissal with dom-utils", () => {
  it("keeps ActionBar open on Escape from external role='spinbutton' and open Shadow DOM editable targets while still dismissing from internal inputs and external non-editable controls", () => {
    const root = createTestRoot()
    const onOpenChange = vi.fn()

    root.render(
      <div>
        <span
          role="spinbutton"
          tabIndex={0}
          aria-label="Hour segment"
          data-testid="external-spinbutton"
        >
          12
        </span>
        <div data-testid="shadow-host" />
        <ActionBar defaultOpen onOpenChange={onOpenChange}>
          <ActionBarContent aria-label="Selection actions">
            <ActionBarInput
              aria-label="Tag input"
              data-testid="internal-input"
            />
            <ActionBarClear />
          </ActionBarContent>
        </ActionBar>
      </div>,
    )

    const content = root.container.querySelector<HTMLElement>(
      '[data-slot="action-bar-content"]',
    )!
    const externalSpinbutton = root.container.querySelector<HTMLElement>(
      '[data-testid="external-spinbutton"]',
    )!
    const internalInput = root.container.querySelector<HTMLInputElement>(
      '[data-testid="internal-input"]',
    )!
    const shadowHost = root.container.querySelector<HTMLDivElement>(
      '[data-testid="shadow-host"]',
    )!
    const shadowRoot = shadowHost.attachShadow({ mode: "open" })
    const shadowInput = document.createElement("input")
    shadowInput.type = "text"
    const shadowSpinbutton = document.createElement("span")
    shadowSpinbutton.setAttribute("role", "spinbutton")
    shadowSpinbutton.tabIndex = 0
    shadowRoot.append(shadowInput, shadowSpinbutton)

    expect(content.hasAttribute("data-open")).toBe(true)

    // 1. External ARIA spinbutton (ADR-0033 DateField / TimeField segment) must not dismiss ActionBar
    const spinEvent = dispatchEscape(externalSpinbutton)
    expect(spinEvent.defaultPrevented).toBe(false)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(content.hasAttribute("data-open")).toBe(true)

    // 2. Open Shadow DOM <input> retargets event.target to shadowHost, but composedPath() blocks dismissal
    const shadowInputEvent = dispatchEscape(shadowInput)
    expect(shadowInputEvent.defaultPrevented).toBe(false)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(content.hasAttribute("data-open")).toBe(true)

    // 3. Open Shadow DOM role="spinbutton" also blocks dismissal via composedPath()
    const shadowSpinEvent = dispatchEscape(shadowSpinbutton)
    expect(shadowSpinEvent.defaultPrevented).toBe(false)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(content.hasAttribute("data-open")).toBe(true)

    // 4. Escape inside ActionBar's own editable input still dismisses ActionBar
    const internalEvent = dispatchEscape(internalInput)
    expect(internalEvent.defaultPrevented).toBe(true)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false)
    expect(onOpenChange.mock.calls[0]?.[1]?.reason).toBe("escape-key")
    expect(content.hasAttribute("data-closed")).toBe(true)

    // 5. Re-mount open and verify Escape from external non-editable button dismisses ActionBar
    onOpenChange.mockClear()
    root.render(
      <div>
        <button type="button" data-testid="external-button-2">
          Outside action
        </button>
        <ActionBar key="reopen" defaultOpen onOpenChange={onOpenChange}>
          <ActionBarContent aria-label="Selection actions">
            <ActionBarClear />
          </ActionBarContent>
        </ActionBar>
      </div>,
    )
    const externalButton2 = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="external-button-2"]',
    )!
    const buttonEvent = dispatchEscape(externalButton2)
    expect(buttonEvent.defaultPrevented).toBe(true)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange.mock.calls[0]?.[1]?.reason).toBe("escape-key")
  })

  it("ignores Escape when disabled on ActionBar or ActionBarContent and restores dismissal once re-enabled", () => {
    const root = createTestRoot()
    const onOpenChange = vi.fn()

    root.render(
      <ActionBar open disabled onOpenChange={onOpenChange}>
        <ActionBarContent aria-label="Disabled selection actions">
          <ActionBarAction>Archive</ActionBarAction>
        </ActionBarContent>
      </ActionBar>,
    )

    const barDisabledEvent = dispatchEscape(document)
    expect(barDisabledEvent.defaultPrevented).toBe(false)
    expect(onOpenChange).not.toHaveBeenCalled()

    root.render(
      <ActionBar open onOpenChange={onOpenChange}>
        <ActionBarContent disabled aria-label="Disabled content actions">
          <ActionBarAction>Archive</ActionBarAction>
        </ActionBarContent>
      </ActionBar>,
    )

    const contentDisabledEvent = dispatchEscape(document)
    expect(contentDisabledEvent.defaultPrevented).toBe(false)
    expect(onOpenChange).not.toHaveBeenCalled()

    root.render(
      <ActionBar open disabled={false} onOpenChange={onOpenChange}>
        <ActionBarContent aria-label="Re-enabled actions">
          <ActionBarAction>Archive</ActionBarAction>
        </ActionBarContent>
      </ActionBar>,
    )

    const enabledEvent = dispatchEscape(document)
    expect(enabledEvent.defaultPrevented).toBe(true)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false)
    expect(onOpenChange.mock.calls[0]?.[1]?.reason).toBe("escape-key")
  })

  it("blurs focus out of the closing ActionBar when the previously focused fallback became disabled or hidden", () => {
    const root = createTestRoot()

    function renderHarness(open: boolean) {
      root.render(
        <div>
          <button type="button" data-testid="row-trigger">
            Row checkbox
          </button>
          <ActionBar open={open} onOpenChange={() => {}}>
            <ActionBarContent aria-label="Selection actions">
              <ActionBarAction data-testid="bar-action">
                Archive
              </ActionBarAction>
            </ActionBarContent>
          </ActionBar>
        </div>,
      )
    }

    renderHarness(false)
    const trigger = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="row-trigger"]',
    )!
    trigger.focus()
    expect(document.activeElement).toBe(trigger)

    renderHarness(true)
    const actionBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="bar-action"]',
    )!
    const barContent = root.container.querySelector<HTMLElement>(
      '[data-slot="action-bar-content"]',
    )!
    actionBtn.focus()
    expect(document.activeElement).toBe(actionBtn)

    // Fallback became disabled while bar was open
    trigger.disabled = true
    renderHarness(false)
    expect(barContent.getAttribute("aria-hidden")).toBe("true")
    expect(barContent.contains(document.activeElement)).toBe(false)

    // Re-open with enabled trigger, then mark trigger hidden before closing
    trigger.disabled = false
    trigger.focus()
    renderHarness(true)
    actionBtn.focus()
    expect(document.activeElement).toBe(actionBtn)
    trigger.hidden = true
    renderHarness(false)
    expect(barContent.getAttribute("aria-hidden")).toBe("true")
    expect(barContent.contains(document.activeElement)).toBe(false)
  })
})
