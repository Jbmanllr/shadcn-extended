import { useEffect, useRef, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  SysthemeCommand,
  SysthemeCommandCollection,
  SysthemeCommandEmpty,
  SysthemeCommandFooter,
  SysthemeCommandGroup,
  SysthemeCommandInput,
  SysthemeCommandItem,
  SysthemeCommandList,
  SysthemeCommandLoading,
  SysthemeCommandSeparator,
  SysthemeCommandShortcut,
  useCommandActions,
  useCommandFilteredItems,
  useCommandMeta,
  useSysthemeCommand,
} from "@/components/ui/systheme-command"
import {
  SysthemeCommandBreadcrumb,
  SysthemeCommandDialog,
  SysthemeCommandDialogContent,
  SysthemeCommandPage,
  SysthemeCommandPageTrigger,
  useCommandPagesActions,
} from "@/components/ui/systheme-command-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { useCommandShortcut } from "@/lib/keyboard-shortcut-store"
import { SysthemeCommandDemo } from "../../../registry/shadcn/examples/pickers/systheme-command-demo"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

function EmbeddedCommandHarness({
  onSelect,
  loading = false,
  shouldFilter = true,
  virtualized = false,
  highlightItemOnHover,
  filter,
  defaultValue = "",
}: {
  readonly onSelect?: (value: string) => void
  readonly loading?: boolean
  readonly shouldFilter?: boolean
  readonly virtualized?: boolean
  readonly highlightItemOnHover?: boolean
  readonly filter?: (
    value: string,
    search: string,
    keywords?: readonly string[],
  ) => boolean | number
  readonly defaultValue?: string
}) {
  return (
    <main className="mx-auto w-96 p-4">
      <SysthemeCommand
        defaultValue={defaultValue}
        shouldFilter={shouldFilter}
        virtualized={virtualized}
        highlightItemOnHover={highlightItemOnHover}
        filter={filter}
      >
        <SysthemeCommandInput
          data-testid="command-input"
          placeholder="Type a command or search..."
        />
        <SysthemeCommandList data-testid="command-list">
          <SysthemeCommandGroup
            data-testid="group-suggestions"
            heading="Suggestions"
          >
            <SysthemeCommandItem
              data-testid="item-calendar"
              value="calendar"
              keywords={["date", "schedule"]}
              onSelect={onSelect}
            >
              Calendar
              <SysthemeCommandShortcut data-testid="shortcut-calendar">
                ⌘C
              </SysthemeCommandShortcut>
            </SysthemeCommandItem>
            <SysthemeCommandItem
              data-testid="item-cafe"
              value="café"
              onSelect={onSelect}
            >
              Café Menu
            </SysthemeCommandItem>
            <SysthemeCommandItem
              data-testid="item-email"
              value="e-mail"
              onSelect={onSelect}
            >
              E-mail Preferences
            </SysthemeCommandItem>
          </SysthemeCommandGroup>
          <SysthemeCommandSeparator data-testid="command-separator" />
          <SysthemeCommandGroup data-testid="group-settings" heading="Settings">
            <SysthemeCommandItem
              data-testid="item-profile"
              value="profile"
              onSelect={onSelect}
            >
              Profile
            </SysthemeCommandItem>
            <SysthemeCommandItem
              data-testid="item-billing"
              value="billing"
              disabled
              onSelect={onSelect}
            >
              Billing (Disabled)
            </SysthemeCommandItem>
          </SysthemeCommandGroup>
        </SysthemeCommandList>
        <SysthemeCommandEmpty data-testid="command-empty">
          No results found.
        </SysthemeCommandEmpty>
        {loading ? (
          <SysthemeCommandLoading data-testid="command-loading">
            Loading commands...
          </SysthemeCommandLoading>
        ) : null}
        <SysthemeCommandFooter data-testid="command-footer">
          <span>Use arrow keys to navigate</span>
        </SysthemeCommandFooter>
      </SysthemeCommand>
    </main>
  )
}

describe("SysthemeCommand", () => {
  it("hydrates SSR HTML with zero console warnings or errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const element = <EmbeddedCommandHarness />
    const container = document.createElement("div")
    container.innerHTML = renderToString(element)
    document.body.appendChild(container)

    const root = hydrateRoot(container, element)
    await nextFrames(4)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    const input = page.getByTestId("command-input")
    await userEvent.click(input)
    await userEvent.type(input, "cafe")

    await expect.element(page.getByTestId("item-cafe")).toBeVisible()
    await expect
      .element(page.getByTestId("group-settings"))
      .toHaveAttribute("hidden", "")

    root.unmount()
    container.remove()
  })

  it("filters via accent-/punctuation-insensitive Intl.Collator + keywords, hides empty groups via hidden, renders Empty/Loading outside listbox, and passes axe-core with zero violations", async () => {
    const view = await render(<EmbeddedCommandHarness />)
    await nextFrames(3)

    // 1. Populated state: zero axe violations.
    const populatedAxe = await runAxe()
    expect(populatedAxe.violations).toEqual([])

    const listEl = page.getByTestId("command-list").element() as HTMLElement
    const emptyEl = page.getByTestId("command-empty").element() as HTMLElement
    expect(listEl.contains(emptyEl)).toBe(false)
    expect(listEl.hasAttribute("data-empty")).toBe(false)

    const input = page.getByTestId("command-input")
    await userEvent.click(input)

    // 2. Accent-insensitive match ("cafe" -> "café") hides empty Settings group via `hidden`.
    await userEvent.type(input, "cafe")
    await expect.element(page.getByTestId("item-cafe")).toBeVisible()
    await expect
      .element(page.getByTestId("group-suggestions"))
      .not.toHaveAttribute("hidden")
    await expect
      .element(page.getByTestId("group-settings"))
      .toHaveAttribute("hidden", "")

    const filteredAxe = await runAxe()
    expect(filteredAxe.violations).toEqual([])

    // 3. Punctuation-insensitive match ("email" -> "e-mail").
    await userEvent.clear(input)
    await userEvent.type(input, "email")
    await expect.element(page.getByTestId("item-email")).toBeVisible()
    await expect
      .element(page.getByTestId("group-settings"))
      .toHaveAttribute("hidden", "")

    // 4. Keyword match ("schedule" -> "calendar").
    await userEvent.clear(input)
    await userEvent.type(input, "schedule")
    await expect.element(page.getByTestId("item-calendar")).toBeVisible()

    // 5. No-match state: hides both groups, sets data-empty (hidden) on listbox, shows Empty outside listbox, zero axe violations.
    await userEvent.clear(input)
    await userEvent.type(input, "zzz-no-match")
    await expect
      .element(page.getByTestId("command-list"))
      .toHaveAttribute("data-empty", "")
    expect(getComputedStyle(listEl).display).toBe("none")
    await expect
      .element(page.getByTestId("command-empty"))
      .toHaveTextContent("No results found.")
    await expect.element(page.getByTestId("command-empty")).toBeVisible()

    const emptyAxe = await runAxe()
    expect(emptyAxe.violations).toEqual([])

    await view.unmount()

    // 6. Loading state outside listbox suppresses Empty and passes axe-core with zero violations.
    const loadingView = await render(
      <EmbeddedCommandHarness loading defaultValue="zzz-no-match" />,
    )
    await nextFrames(3)

    const loadingList = page
      .getByTestId("command-list")
      .element() as HTMLElement
    const loadingEl = page
      .getByTestId("command-loading")
      .element() as HTMLElement
    const emptyWhileLoading = page
      .getByTestId("command-empty")
      .element() as HTMLElement
    expect(loadingList.contains(loadingEl)).toBe(false)
    expect(loadingEl.textContent).toContain("Loading commands...")
    expect(emptyWhileLoading.textContent).toBe("")

    const loadingAxe = await runAxe()
    expect(loadingAxe.violations).toEqual([])

    await loadingView.unmount()
  })

  it("ignores item-press in onValueChange so search text stays intact while running onSelect, and supports focusableWhenDisabled", async () => {
    const selected: string[] = []
    const view = await render(
      <EmbeddedCommandHarness
        onSelect={(val) => {
          selected.push(val)
        }}
      />,
    )
    await nextFrames(3)

    const input = page.getByTestId("command-input")
    await userEvent.click(input)
    await userEvent.type(input, "cal")

    // First matching item auto-highlights and pressing Enter triggers onSelect without overwriting input.
    await expect
      .element(page.getByTestId("item-calendar"))
      .toHaveAttribute("data-highlighted", "")
    await userEvent.keyboard("{Enter}")

    expect(selected).toEqual(["calendar"])
    await expect.element(input).toHaveValue("cal")

    // Pointer click on matching item also triggers onSelect without overwriting search text.
    await userEvent.clear(input)
    await userEvent.type(input, "prof")
    await userEvent.click(page.getByTestId("item-profile"))
    expect(selected).toEqual(["calendar", "profile"])
    await expect.element(input).toHaveValue("prof")

    // Disabled item has data-disabled, remains keyboard-highlightable (focusableWhenDisabled), and never runs onSelect.
    await userEvent.clear(input)
    await userEvent.type(input, "billing")
    const billingItem = page.getByTestId("item-billing")
    await expect.element(billingItem).toHaveAttribute("data-disabled", "")
    await expect.element(billingItem).toHaveAttribute("data-highlighted", "")
    await userEvent.keyboard("{Enter}")
    expect(selected).toEqual(["calendar", "profile"])

    await view.unmount()
  })

  it("supports custom filter, shouldFilter={false}, and disables content-visibility:auto when virtualized", async () => {
    // 1. Custom prefix filter.
    const prefixView = await render(
      <EmbeddedCommandHarness
        filter={(value, search) =>
          value.toLowerCase().startsWith(search.toLowerCase())
        }
      />,
    )
    await nextFrames(2)

    const prefixInput = page.getByTestId("command-input")
    await userEvent.click(prefixInput)
    await userEvent.type(prefixInput, "al")
    // "al" is a substring of "calendar", NOT a prefix -> no matches under custom prefix filter.
    await expect
      .element(page.getByTestId("command-empty"))
      .toHaveTextContent("No results found.")

    // Non-virtualized items carry content-visibility: auto and contain-intrinsic-size: auto 44px.
    await userEvent.clear(prefixInput)
    const nonVirtItem = page
      .getByTestId("item-calendar")
      .element() as HTMLElement
    const nonVirtStyle = getComputedStyle(nonVirtItem)
    expect(nonVirtStyle.contentVisibility).toBe("auto")
    expect(nonVirtStyle.containIntrinsicHeight).toBe("auto 44px")

    await prefixView.unmount()

    // 2. shouldFilter={false} + virtualized={true} escape hatch.
    const virtView = await render(
      <EmbeddedCommandHarness shouldFilter={false} virtualized />,
    )
    await nextFrames(2)

    const virtInput = page.getByTestId("command-input")
    await userEvent.click(virtInput)
    await userEvent.type(virtInput, "zzz-external-query")

    // All items remain visible when shouldFilter={false}.
    await expect.element(page.getByTestId("item-calendar")).toBeVisible()
    await expect.element(page.getByTestId("item-profile")).toBeVisible()

    // content-visibility: auto is disabled when virtualized={true}.
    const virtItem = page.getByTestId("item-calendar").element() as HTMLElement
    expect(getComputedStyle(virtItem).contentVisibility).toBe("visible")

    await virtView.unmount()
  })

  it("drives highlightItemOnHover from useInputCapability (!isCoarse) and hides Shortcut/Footer under any-hover: none", async () => {
    // 1. Fine pointer (hover capable): hovering highlights items, Shortcut & Footer visible.
    const fineView = await render(
      <ResponsiveProvider inputCapability="fine">
        <EmbeddedCommandHarness />
      </ResponsiveProvider>,
    )
    await nextFrames(3)

    const fineCafe = page.getByTestId("item-cafe")
    await userEvent.hover(fineCafe)
    await expect.element(fineCafe).toHaveAttribute("data-highlighted", "")

    const fineShortcut = page
      .getByTestId("shortcut-calendar")
      .element() as HTMLElement
    const fineFooter = page
      .getByTestId("command-footer")
      .element() as HTMLElement
    expect(getComputedStyle(fineShortcut).display).not.toBe("none")
    expect(getComputedStyle(fineFooter).display).not.toBe("none")

    await fineView.unmount()

    // 2. Coarse pointer + pure touch emulation (any-hover: none): hover does NOT highlight, Shortcut & Footer hidden via CSS.
    await emulateCoarseTouch(390, 844, {
      setViewport: false,
      settleFrames: 0,
    })

    const coarseView = await render(
      <ResponsiveProvider inputCapability="coarse">
        <EmbeddedCommandHarness highlightItemOnHover={false} />
      </ResponsiveProvider>,
    )
    await nextFrames(3)

    expect(window.matchMedia("(any-hover: none)").matches).toBe(true)

    const coarseShortcut = page
      .getByTestId("shortcut-calendar")
      .element() as HTMLElement
    const coarseFooter = page
      .getByTestId("command-footer")
      .element() as HTMLElement
    expect(getComputedStyle(coarseShortcut).display).toBe("none")
    expect(getComputedStyle(coarseFooter).display).toBe("none")

    // Hovering an item with highlightItemOnHover={false} must not highlight it.
    const coarseProfileEl = page
      .getByTestId("item-profile")
      .element() as HTMLElement
    coarseProfileEl.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }),
    )
    coarseProfileEl.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true }),
    )
    await nextFrames(2)
    expect(coarseProfileEl.hasAttribute("data-highlighted")).toBe(false)

    await coarseView.unmount()

    // 3. SysthemeCommandDialog automatically derives highlightItemOnHover={!isCoarse} from useInputCapability.
    const coarseDialogView = await render(
      <ResponsiveProvider inputCapability="coarse">
        <SysthemeCommandDialog defaultOpen responsive={{ base: "dialog" }}>
          <SysthemeCommandDialogContent>
            <SysthemeCommandInput placeholder="Search..." />
            <SysthemeCommandList>
              <SysthemeCommandItem value="first">First</SysthemeCommandItem>
              <SysthemeCommandItem
                data-testid="dialog-item-second"
                value="second"
              >
                Second
              </SysthemeCommandItem>
            </SysthemeCommandList>
          </SysthemeCommandDialogContent>
        </SysthemeCommandDialog>
      </ResponsiveProvider>,
    )
    await nextFrames(3)
    const coarseDialogSecond = page
      .getByTestId("dialog-item-second")
      .element() as HTMLElement
    coarseDialogSecond.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }),
    )
    coarseDialogSecond.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true }),
    )
    await nextFrames(2)
    expect(coarseDialogSecond.hasAttribute("data-highlighted")).toBe(false)

    await coarseDialogView.unmount()
  })

  it("wires useCommandShortcut in real DOM with LIFO order and contenteditable suppression vs input allowance", async () => {
    const events: string[] = []

    function PrimaryLayer() {
      useCommandShortcut("mod+k", () => {
        events.push("primary")
      })
      return null
    }

    function SecondaryLayer({ active }: { readonly active: boolean }) {
      useCommandShortcut(
        active ? "mod+k" : false,
        () => {
          events.push("secondary")
        },
        { ignoreEditable: "contenteditable" },
      )
      return null
    }

    function ShortcutHarness() {
      const [showSecondary, setShowSecondary] = useState(true)

      return (
        <main className="flex flex-col gap-2 p-4">
          <PrimaryLayer />
          <SecondaryLayer active={showSecondary} />
          <button
            type="button"
            data-testid="toggle-secondary"
            onClick={() => setShowSecondary((prev) => !prev)}
          >
            Toggle secondary
          </button>
          <input
            type="text"
            aria-label="Regular text input"
            data-testid="regular-input"
          />
          <div
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-label="Rich editor"
            data-testid="rich-editor"
          >
            Editable text
          </div>
        </main>
      )
    }

    const view = await render(<ShortcutHarness />)
    await nextFrames(2)

    const isMac = /mac|iphone|ipad|ipod/i.test(navigator.platform)
    const modInit = isMac ? { metaKey: true } : { ctrlKey: true }

    // 1. Inside regular <input>, default ignoreEditable="contenteditable" ALLOWS mod+k -> LIFO triggers secondary only.
    const regularInput = page
      .getByTestId("regular-input")
      .element() as HTMLInputElement
    regularInput.focus()
    regularInput.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "k",
        bubbles: true,
        cancelable: true,
        ...modInit,
      }),
    )
    expect(events).toEqual(["secondary"])

    // 2. Inside contenteditable="true", mod+k is suppressed.
    const richEditor = page
      .getByTestId("rich-editor")
      .element() as HTMLDivElement
    richEditor.focus()
    richEditor.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "k",
        bubbles: true,
        cancelable: true,
        ...modInit,
      }),
    )
    expect(events).toEqual(["secondary"])

    // 3. Disabling secondary restores primary handler.
    await userEvent.click(page.getByTestId("toggle-secondary"))
    regularInput.focus()
    regularInput.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "k",
        bubbles: true,
        cancelable: true,
        ...modInit,
      }),
    )
    expect(events).toEqual(["secondary", "primary"])

    await view.unmount()
  })

  it("invokes controlled onValueChange when PageTrigger, Breadcrumb, and Escape pop clear search (SPEC-6)", async () => {
    const changes: string[] = []

    function ControlledPagedCommand() {
      const [query, setQuery] = useState("")
      return (
        <main className="p-4">
          <SysthemeCommandDialog
            defaultOpen
            responsive={{ base: "dialog" }}
            value={query}
            onValueChange={(next) => {
              changes.push(next)
              setQuery(next)
            }}
          >
            <SysthemeCommandDialogContent>
              <SysthemeCommandInput
                data-testid="ctrl-cmd-input"
                placeholder="Search..."
              />
              <SysthemeCommandBreadcrumb data-testid="ctrl-cmd-breadcrumb" />
              <SysthemeCommandList>
                <SysthemeCommandPage>
                  <SysthemeCommandPageTrigger
                    data-testid="ctrl-trigger-theme"
                    page="theme"
                    pageLabel="Theme"
                    value="change theme"
                  >
                    Change Theme
                  </SysthemeCommandPageTrigger>
                </SysthemeCommandPage>
                <SysthemeCommandPage page="theme">
                  <SysthemeCommandItem
                    data-testid="ctrl-item-dark"
                    value="dark"
                  >
                    Dark
                  </SysthemeCommandItem>
                </SysthemeCommandPage>
              </SysthemeCommandList>
            </SysthemeCommandDialogContent>
          </SysthemeCommandDialog>
          <output data-testid="ctrl-query-output">{query}</output>
        </main>
      )
    }

    const view = await render(<ControlledPagedCommand />)
    const input = page.getByTestId("ctrl-cmd-input")

    // Type query and navigate into sub-page -> controlled query resets to "".
    await userEvent.click(input)
    await userEvent.type(input, "theme")
    await expect.element(input).toHaveValue("theme")
    await page.getByTestId("ctrl-trigger-theme").click()
    await expect.element(page.getByTestId("ctrl-item-dark")).toBeVisible()
    await expect.element(input).toHaveValue("")
    await expect
      .element(page.getByTestId("ctrl-query-output"))
      .toHaveTextContent("")
    expect(changes.at(-1)).toBe("")

    // Type query on sub-page and click Breadcrumb Back -> controlled query resets to "".
    await userEvent.type(input, "da")
    await expect.element(input).toHaveValue("da")
    await userEvent.click(
      document.querySelector(
        '[data-slot="systheme-command-breadcrumb-back"]',
      ) as HTMLElement,
    )
    await expect.element(page.getByTestId("ctrl-trigger-theme")).toBeVisible()
    await expect.element(input).toHaveValue("")
    expect(changes.at(-1)).toBe("")

    // Re-enter sub-page, type query, press Escape -> pops sub-page and clears controlled query.
    await page.getByTestId("ctrl-trigger-theme").click()
    await expect.element(page.getByTestId("ctrl-item-dark")).toBeVisible()
    await userEvent.type(input, "da")
    await expect.element(input).toHaveValue("da")
    await userEvent.keyboard("{Escape}")
    await expect.element(page.getByTestId("ctrl-trigger-theme")).toBeVisible()
    await expect.element(input).toHaveValue("")
    expect(changes.at(-1)).toBe("")

    await view.unmount()
  })

  it("respects cancelable onValueChange veto before mutating uncontrolled search via typing or setSearch", async () => {
    const vetoSpy = vi.fn((_next: string, details: { cancel: () => void }) => {
      details.cancel()
    })

    function ProgrammaticSetter() {
      const { actions } = useSysthemeCommand()
      return (
        <button
          type="button"
          data-testid="programmatic-set-search"
          onClick={() => actions.setSearch("override")}
        >
          Set search
        </button>
      )
    }

    const view = await render(
      <main className="p-4">
        <SysthemeCommand defaultValue="cal" onValueChange={vetoSpy}>
          <SysthemeCommandInput
            data-testid="veto-cmd-input"
            placeholder="Search..."
          />
          <ProgrammaticSetter />
          <SysthemeCommandList>
            <SysthemeCommandItem data-testid="veto-item-cal" value="calendar">
              Calendar
            </SysthemeCommandItem>
            <SysthemeCommandItem data-testid="veto-item-set" value="settings">
              Settings
            </SysthemeCommandItem>
          </SysthemeCommandList>
        </SysthemeCommand>
      </main>,
    )

    const input = page.getByTestId("veto-cmd-input")
    await expect.element(input).toHaveValue("cal")
    await expect.element(page.getByTestId("veto-item-cal")).toBeVisible()

    // Typing into uncontrolled input is vetoed before internal search mutates.
    await userEvent.click(input)
    await userEvent.type(input, "z")
    expect(vetoSpy).toHaveBeenCalled()
    await expect.element(input).toHaveValue("cal")
    await expect.element(page.getByTestId("veto-item-cal")).toBeVisible()

    // Programmatic setSearch is also vetoed before mutating internal search.
    const callsBefore = vetoSpy.mock.calls.length
    await userEvent.click(page.getByTestId("programmatic-set-search"))
    expect(vetoSpy.mock.calls.length).toBe(callsBefore + 1)
    await expect.element(input).toHaveValue("cal")

    await view.unmount()
  })

  it("isolates open ShadowRoot input and contenteditable from global shortcuts while preserving contenteditable=false islands", async () => {
    const slashSpy = vi.fn()
    const modKSpy = vi.fn()

    function ShadowDomShortcutHarness() {
      const hostRef = useRef<HTMLDivElement | null>(null)
      useCommandShortcut("/", slashSpy)
      useCommandShortcut("mod+k", modKSpy)

      useEffect(() => {
        const host = hostRef.current
        if (host === null || host.shadowRoot !== null) {
          return
        }
        const shadow = host.attachShadow({ mode: "open" })
        shadow.innerHTML = `
          <input data-shadow-input type="text" aria-label="Shadow input" />
          <div data-shadow-ce contenteditable="true" tabindex="0">
            Editable
            <span data-shadow-island contenteditable="false">
              <button data-shadow-island-btn type="button">Island</button>
            </span>
          </div>
        `
      }, [])

      return (
        <main className="p-4">
          <div ref={hostRef} data-testid="shadow-host" />
        </main>
      )
    }

    const view = await render(<ShadowDomShortcutHarness />)
    await nextFrames(3)

    const host = page.getByTestId("shadow-host").element() as HTMLDivElement
    const shadow = host.shadowRoot!
    expect(shadow).not.toBeNull()

    const shadowInput = shadow.querySelector<HTMLInputElement>(
      "[data-shadow-input]",
    )!
    const shadowCe = shadow.querySelector<HTMLDivElement>("[data-shadow-ce]")!
    const shadowIslandBtn = shadow.querySelector<HTMLButtonElement>(
      "[data-shadow-island-btn]",
    )!
    const isMac = /mac|iphone|ipad|ipod/i.test(navigator.platform)

    // 1. Typing "/" inside open ShadowRoot <input> MUST NOT trigger global "/" shortcut
    shadowInput.focus()
    shadowInput.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "/",
        code: "Slash",
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    )
    expect(slashSpy).not.toHaveBeenCalled()

    // 2. Pressing mod+k inside open ShadowRoot contenteditable MUST NOT trigger global mod+k
    shadowCe.focus()
    shadowCe.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "k",
        code: "KeyK",
        bubbles: true,
        composed: true,
        cancelable: true,
        ...(isMac ? { metaKey: true } : { ctrlKey: true }),
      }),
    )
    expect(modKSpy).not.toHaveBeenCalled()

    // 3. Pressing mod+k or "/" inside contenteditable="false" island MUST trigger global shortcut
    shadowIslandBtn.focus()
    shadowIslandBtn.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "k",
        code: "KeyK",
        bubbles: true,
        composed: true,
        cancelable: true,
        ...(isMac ? { metaKey: true } : { ctrlKey: true }),
      }),
    )
    expect(modKSpy).toHaveBeenCalledTimes(1)

    shadowIslandBtn.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "/",
        code: "Slash",
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    )
    expect(slashSpy).toHaveBeenCalledTimes(1)

    await view.unmount()
  })

  it("guards Backspace and embedded Escape against IME composition, keeps actions context stable, and avoids coarse touch focus ambush", async () => {
    const seenActions = new Set<unknown>()
    const seenPageActions = new Set<unknown>()

    function ActionsStabilityProbe() {
      const actions = useCommandActions()
      const pageActions = useCommandPagesActions()
      useEffect(() => {
        seenActions.add(actions)
      }, [actions])
      useEffect(() => {
        seenPageActions.add(pageActions)
      }, [pageActions])
      return null
    }

    function HardeningHarness() {
      const [tick, setTick] = useState(0)
      return (
        <main className="p-4">
          <SysthemeCommandDialog
            defaultOpen
            responsive={{ base: "dialog" }}
            defaultPages={["theme"]}
            onValueChange={() => {}}
            onPagesChange={() => {}}
          >
            <SysthemeCommandDialogContent>
              <button
                type="button"
                data-testid="rerender-inline-handlers"
                onClick={() => setTick((n) => n + 1)}
              >
                Rerender {tick}
              </button>
              <ActionsStabilityProbe />
              <SysthemeCommandInput
                data-testid="hardening-input"
                placeholder="Search..."
              />
              <SysthemeCommandBreadcrumb />
              <SysthemeCommandList>
                <SysthemeCommandPage>
                  <SysthemeCommandPageTrigger
                    data-testid="hardening-page-trigger"
                    page="theme"
                    pageLabel="Theme"
                  >
                    Theme
                  </SysthemeCommandPageTrigger>
                </SysthemeCommandPage>
                <SysthemeCommandPage page="theme">
                  <SysthemeCommandPageTrigger
                    data-testid="hardening-nested-trigger"
                    page="accent"
                    pageLabel="Accent"
                  >
                    Accent
                  </SysthemeCommandPageTrigger>
                </SysthemeCommandPage>
                <SysthemeCommandPage page="accent">
                  <SysthemeCommandItem
                    data-testid="hardening-leaf"
                    value="blue"
                  >
                    Blue
                  </SysthemeCommandItem>
                </SysthemeCommandPage>
              </SysthemeCommandList>
            </SysthemeCommandDialogContent>
          </SysthemeCommandDialog>
        </main>
      )
    }

    const view = await render(<HardeningHarness />)
    await nextFrames(3)

    // 1. Fresh inline onValueChange/onPagesChange handlers preserve command and page actions identity
    expect(seenActions.size).toBe(1)
    expect(seenPageActions.size).toBe(1)
    await userEvent.click(page.getByTestId("rerender-inline-handlers"))
    await userEvent.click(page.getByTestId("rerender-inline-handlers"))
    await nextFrames(2)
    expect(seenActions.size).toBe(1)
    expect(seenPageActions.size).toBe(1)

    // 2. IME composition guards Backspace and embedded Escape from popping sub-pages
    const input = page
      .getByTestId("hardening-input")
      .element() as HTMLInputElement
    input.focus()

    const composingBackspace = new KeyboardEvent("keydown", {
      key: "Backspace",
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(composingBackspace, "isComposing", { value: true })
    input.dispatchEvent(composingBackspace)

    const keyCode229Backspace = new KeyboardEvent("keydown", {
      key: "Backspace",
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    })
    input.dispatchEvent(keyCode229Backspace)

    const composingEscape = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(composingEscape, "isComposing", { value: true })
    input.dispatchEvent(composingEscape)

    const keyCode229Escape = new KeyboardEvent("keydown", {
      key: "Escape",
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    })
    input.dispatchEvent(keyCode229Escape)
    await nextFrames(2)
    await expect
      .element(page.getByTestId("hardening-nested-trigger"))
      .toBeVisible()

    // 3. Coarse-touch sub-page trigger & breadcrumb taps do NOT ambush-focus inactive search input
    await emulateCoarseTouch(390, 844)
    await nextFrames(3)

    input.blur()
    expect(document.activeElement).not.toBe(input)

    await userEvent.click(page.getByTestId("hardening-nested-trigger"))
    await expect.element(page.getByTestId("hardening-leaf")).toBeVisible()
    expect(document.activeElement).not.toBe(input)

    const backBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="systheme-command-breadcrumb-back"]',
    )!
    await userEvent.click(backBtn)
    await expect
      .element(page.getByTestId("hardening-nested-trigger"))
      .toBeVisible()
    expect(document.activeElement).not.toBe(input)

    // When search input IS already active on coarse touch, pushing a page keeps focus in input
    input.focus()
    expect(document.activeElement).toBe(input)
    await userEvent.click(page.getByTestId("hardening-nested-trigger"))
    await expect.element(page.getByTestId("hardening-leaf")).toBeVisible()
    expect(document.activeElement).toBe(input)

    await view.unmount()
  })

  it("preserves search when controlled pages declines onPagesChange", async () => {
    const onPagesChange = vi.fn()

    const view = await render(
      <main className="p-4">
        <SysthemeCommandDialog
          defaultOpen
          responsive={{ base: "dialog" }}
          pages={[]}
          onPagesChange={onPagesChange}
        >
          <SysthemeCommandDialogContent>
            <SysthemeCommandInput
              data-testid="declined-cmd-input"
              placeholder="Search..."
            />
            <SysthemeCommandList>
              <SysthemeCommandPage>
                <SysthemeCommandPageTrigger
                  data-testid="declined-push-theme"
                  page="theme"
                  pageLabel="Theme"
                  value="theme"
                >
                  Theme
                </SysthemeCommandPageTrigger>
              </SysthemeCommandPage>
              <SysthemeCommandPage page="theme">
                <SysthemeCommandItem value="dark">Dark</SysthemeCommandItem>
              </SysthemeCommandPage>
            </SysthemeCommandList>
          </SysthemeCommandDialogContent>
        </SysthemeCommandDialog>
      </main>,
    )

    const input = page.getByTestId("declined-cmd-input")
    await userEvent.click(input)
    await userEvent.type(input, "the")
    await expect.element(input).toHaveValue("the")

    // Clicking trigger calls onPagesChange(["theme"]), which parent declines (pages stays [])
    await userEvent.click(page.getByTestId("declined-push-theme"))
    await nextFrames(3)
    expect(onPagesChange).toHaveBeenCalledWith(["theme"])
    await expect.element(input).toHaveValue("the")
    await expect.element(page.getByTestId("declined-push-theme")).toBeVisible()

    await view.unmount()
  })

  it("supports virtualized={true} with generic items, SysthemeCommandCollection, keyboard navigation, and empty transitions", async () => {
    interface ActionItem {
      readonly id: string
      readonly label: string
    }

    const ITEMS: readonly ActionItem[] = Array.from({ length: 12 }, (_, i) => ({
      id: `action-${i}`,
      label: `Action ${i}`,
    }))
    const onSelect = vi.fn()
    const onHighlight = vi.fn()

    function VirtualizedRows() {
      const filtered = useCommandFilteredItems<ActionItem>()
      return (
        <SysthemeCommandCollection>
          {(item: ActionItem, index: number) => (
            <SysthemeCommandItem
              key={item.id}
              value={item}
              index={index}
              data-testid={`virt-item-${item.id}`}
              data-filtered-count={filtered.length}
              onSelect={onSelect}
            >
              {item.label}
            </SysthemeCommandItem>
          )}
        </SysthemeCommandCollection>
      )
    }

    function VirtualizedHarness() {
      return (
        <main className="mx-auto w-96 p-4">
          <SysthemeCommand<ActionItem>
            virtualized
            items={ITEMS}
            itemToStringValue={(item) => item.label}
            onItemHighlighted={onHighlight}
          >
            <SysthemeCommandInput
              data-testid="virt-input"
              placeholder="Filter virtualized actions..."
            />
            <SysthemeCommandList data-testid="virt-list">
              <VirtualizedRows />
            </SysthemeCommandList>
            <SysthemeCommandEmpty data-testid="virt-empty">
              No virtualized actions
            </SysthemeCommandEmpty>
          </SysthemeCommand>
        </main>
      )
    }

    const view = await render(<VirtualizedHarness />)
    await nextFrames(3)

    // Pre-measure / initial mount must NOT deadlock into data-empty!
    const list = page.getByTestId("virt-list")
    await expect.element(list).not.toHaveAttribute("data-empty")
    await expect.element(page.getByTestId("virt-item-action-0")).toBeVisible()

    const input = page.getByTestId("virt-input")
    await userEvent.click(input)
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}")
    await nextFrames(2)
    expect(onSelect).toHaveBeenCalledWith(ITEMS[1])
    expect(onHighlight).toHaveBeenCalled()

    // Filtering down to zero matches flips data-empty and surfaces <Autocomplete.Status> empty state
    await userEvent.type(input, "zzzz-no-match")
    await nextFrames(3)
    await expect.element(list).toHaveAttribute("data-empty", "")
    await expect.element(page.getByTestId("virt-empty")).toBeVisible()

    // Clearing restores items cleanly
    await userEvent.clear(input)
    await nextFrames(3)
    await expect.element(list).not.toHaveAttribute("data-empty")

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    await view.unmount()
  })

  it("resets stale activeIndex on sub-page switch and renders axe-clean Separator + Autocomplete.Status Empty/Loading", async () => {
    const onSelect = vi.fn()

    function SubpageHarness() {
      const [loading, setLoading] = useState(false)
      return (
        <main className="mx-auto w-96 p-4">
          <SysthemeCommandDialog defaultOpen responsive={{ base: "dialog" }}>
            <SysthemeCommandDialogContent>
              <button
                type="button"
                data-testid="toggle-cmd-loading"
                onClick={() => setLoading((prev) => !prev)}
              >
                Toggle loading
              </button>
              <SysthemeCommandInput
                data-testid="subpage-input"
                placeholder="Search..."
              />
              <SysthemeCommandBreadcrumb />
              <SysthemeCommandList data-testid="subpage-list">
                <SysthemeCommandPage>
                  <SysthemeCommandGroup heading="Root">
                    <SysthemeCommandItem value="r0">Root 0</SysthemeCommandItem>
                    <SysthemeCommandItem value="r1">Root 1</SysthemeCommandItem>
                    <SysthemeCommandItem value="r2">Root 2</SysthemeCommandItem>
                    <SysthemeCommandSeparator data-testid="subpage-sep" />
                    <SysthemeCommandPageTrigger
                      data-testid="open-short-subpage"
                      page="short"
                      pageLabel="Short"
                      value="short"
                    >
                      Open Short Page
                    </SysthemeCommandPageTrigger>
                  </SysthemeCommandGroup>
                </SysthemeCommandPage>
                <SysthemeCommandPage page="short">
                  <SysthemeCommandItem
                    data-testid="short-item-0"
                    value="short-0"
                    closeOnSelect={false}
                    onSelect={onSelect}
                  >
                    Short 0
                  </SysthemeCommandItem>
                </SysthemeCommandPage>
              </SysthemeCommandList>
              {loading ? (
                <SysthemeCommandLoading
                  label="Fetching items"
                  data-testid="subpage-loading"
                >
                  Loading...
                </SysthemeCommandLoading>
              ) : null}
              <SysthemeCommandEmpty data-testid="subpage-empty">
                No matches
              </SysthemeCommandEmpty>
            </SysthemeCommandDialogContent>
          </SysthemeCommandDialog>
        </main>
      )
    }

    const view = await render(<SubpageHarness />)
    await nextFrames(3)

    // Separator uses presentation role inside listbox so axe stays clean
    const sep = page.getByTestId("subpage-sep")
    await expect.element(sep).toHaveAttribute("role", "presentation")
    await expect.element(sep).toHaveAttribute("aria-hidden", "true")

    // Highlight index 3 ("Open Short Page") and enter the 1-item sub-page
    const input = page.getByTestId("subpage-input")
    await userEvent.click(input)
    await userEvent.keyboard(
      "{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}",
    )
    await nextFrames(4)

    await expect.element(page.getByTestId("short-item-0")).toBeVisible()

    // aria-activedescendant must never point to an unmounted root option
    const activeDesc = (input.element() as HTMLInputElement).getAttribute(
      "aria-activedescendant",
    )
    if (activeDesc) {
      expect(document.getElementById(activeDesc)).not.toBeNull()
    }

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    // ArrowDown + Enter on the 1-item sub-page activates Short 0
    await userEvent.keyboard("{ArrowDown}{Enter}")
    await nextFrames(2)
    expect(onSelect).toHaveBeenCalledWith("short-0")

    // Indeterminate Loading mounts via Autocomplete.Status with role="status" + aria-label
    await userEvent.click(page.getByTestId("toggle-cmd-loading"))
    await nextFrames(2)
    const loadingEl = page.getByTestId("subpage-loading")
    await expect.element(loadingEl).toBeVisible()
    await expect.element(loadingEl).toHaveAttribute("role", "status")
    await expect
      .element(loadingEl)
      .toHaveAttribute("aria-label", "Fetching items")

    await view.unmount()
  })

  it("blocks Base UI Enter during IME isComposing, guards Enter when empty, warns on items+static JSX, and isolates actions/meta/memoized items", async () => {
    // 1. IME isComposing (with keyCode=13, not 229) calls preventBaseUIHandler() so Enter never selects highlighted item.
    const imeSelected: string[] = []
    const imeView = await render(
      <EmbeddedCommandHarness
        onSelect={(val) => {
          imeSelected.push(val)
        }}
      />,
    )
    await nextFrames(3)

    const imeInput = page
      .getByTestId("command-input")
      .element() as HTMLInputElement
    await userEvent.click(page.getByTestId("command-input"))
    await userEvent.type(page.getByTestId("command-input"), "cal")
    await expect
      .element(page.getByTestId("item-calendar"))
      .toHaveAttribute("data-highlighted", "")

    const composingEnter = new KeyboardEvent("keydown", {
      key: "Enter",
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(composingEnter, "isComposing", { value: true })
    imeInput.dispatchEvent(composingEnter)
    await nextFrames(2)
    expect(imeSelected).toEqual([])

    // Empty filtered list strips aria-activedescendant and guards Enter from triggering stale selection.
    await userEvent.type(page.getByTestId("command-input"), "zzz-no-match")
    await expect
      .element(page.getByTestId("command-list"))
      .toHaveAttribute("data-empty", "")
    expect(imeInput.getAttribute("aria-activedescendant")).toBeNull()
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    expect(imeSelected).toEqual([])
    await imeView.unmount()

    // 2. Passing `items` alongside static JSX SysthemeCommandItem without SysthemeCommandCollection emits dev warning & still filters.
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const staticItemsView = await render(
      <main className="w-96 p-4">
        <SysthemeCommand items={["Calendar", "Settings"]}>
          <SysthemeCommandInput
            data-testid="static-items-input"
            placeholder="Search…"
          />
          <SysthemeCommandList>
            <SysthemeCommandItem data-testid="static-item-cal" value="Calendar">
              Calendar
            </SysthemeCommandItem>
            <SysthemeCommandItem data-testid="static-item-set" value="Settings">
              Settings
            </SysthemeCommandItem>
          </SysthemeCommandList>
        </SysthemeCommand>
      </main>,
    )
    await nextFrames(3)

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("SysthemeCommandCollection"),
    )
    await userEvent.click(page.getByTestId("static-items-input"))
    await userEvent.type(page.getByTestId("static-items-input"), "set")
    await expect.element(page.getByTestId("static-item-set")).toBeVisible()
    expect(document.querySelector('[data-testid="static-item-cal"]')).toBeNull()
    await staticItemsView.unmount()

    // 3. Typing does NOT re-render useCommandActions / useCommandMeta consumers or memoized items when shouldFilter={false}.
    const commitCounts = { actions: 0, meta: 0, child: 0 }

    function ActionsOnlyConsumer() {
      useCommandActions()
      useEffect(() => {
        commitCounts.actions += 1
      })
      return null
    }
    function MetaOnlyConsumer() {
      useCommandMeta()
      useEffect(() => {
        commitCounts.meta += 1
      })
      return null
    }
    function ItemLabelProbe({ text }: { readonly text: string }) {
      useEffect(() => {
        commitCounts.child += 1
      })
      return <span>{text}</span>
    }

    const isoView = await render(
      <main className="w-96 p-4">
        <SysthemeCommand shouldFilter={false}>
          <ActionsOnlyConsumer />
          <MetaOnlyConsumer />
          <SysthemeCommandInput
            data-testid="iso-cmd-input"
            placeholder="Search…"
          />
          <SysthemeCommandList>
            <SysthemeCommandItem value="alpha">
              <ItemLabelProbe text="Alpha" />
            </SysthemeCommandItem>
          </SysthemeCommandList>
        </SysthemeCommand>
      </main>,
    )
    await nextFrames(3)

    const actionsBefore = commitCounts.actions
    const metaBefore = commitCounts.meta
    const childBefore = commitCounts.child
    await userEvent.click(page.getByTestId("iso-cmd-input"))
    await userEvent.type(page.getByTestId("iso-cmd-input"), "xyz")
    await nextFrames(2)
    expect(commitCounts.actions).toBe(actionsBefore)
    expect(commitCounts.meta).toBe(metaBefore)
    expect(commitCounts.child).toBe(childBefore)
    await isoView.unmount()

    // 4. Coarse pointer shorter sub-page switch resyncs activeIndex to 0 without open ping-pong or input blur.
    await emulateCoarseTouch(390, 844, {
      setViewport: false,
      settleFrames: 0,
    })
    const coarseSelected: string[] = []
    const coarseSubpageView = await render(
      <ResponsiveProvider inputCapability="coarse">
        <SysthemeCommandDialog defaultOpen responsive={{ base: "dialog" }}>
          <SysthemeCommandDialogContent>
            <SysthemeCommandInput
              data-testid="coarse-sub-input"
              placeholder="Search…"
            />
            <SysthemeCommandList>
              <SysthemeCommandPage>
                <SysthemeCommandItem value="r0">Root 0</SysthemeCommandItem>
                <SysthemeCommandItem value="r1">Root 1</SysthemeCommandItem>
                <SysthemeCommandPageTrigger
                  data-testid="coarse-open-short"
                  page="short"
                  value="short"
                >
                  Open Short
                </SysthemeCommandPageTrigger>
              </SysthemeCommandPage>
              <SysthemeCommandPage page="short">
                <SysthemeCommandItem
                  data-testid="coarse-short-0"
                  value="short-0"
                  closeOnSelect={false}
                  onSelect={(val) => coarseSelected.push(val)}
                >
                  Short 0
                </SysthemeCommandItem>
              </SysthemeCommandPage>
            </SysthemeCommandList>
          </SysthemeCommandDialogContent>
        </SysthemeCommandDialog>
      </ResponsiveProvider>,
    )
    await nextFrames(3)

    const coarseInput = page
      .getByTestId("coarse-sub-input")
      .element() as HTMLInputElement
    coarseInput.focus()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{Enter}")
    await expect.element(page.getByTestId("coarse-short-0")).toBeVisible()
    await nextFrames(2)

    // Input stayed focused, aria-activedescendant points to mounted option 0, ArrowDown + Enter selects short-0.
    expect(document.activeElement).toBe(coarseInput)
    const activeId = coarseInput.getAttribute("aria-activedescendant")
    expect(activeId).not.toBeNull()
    expect(document.getElementById(activeId!)).toBe(
      page.getByTestId("coarse-short-0").element(),
    )
    await userEvent.keyboard("{ArrowDown}{Enter}")
    await nextFrames(2)
    expect(coarseSelected).toEqual(["short-0"])
    await coarseSubpageView.unmount()
  })

  it("renders expanded SysthemeCommandDemo with loading, custom filter, and virtualized collection axe-clean", async () => {
    const view = await render(
      <main className="p-4">
        <SysthemeCommandDemo />
      </main>,
    )
    await nextFrames(3)

    expect((await runAxe(document.body)).violations).toEqual([])
    await userEvent.click(page.getByRole("button", { name: /Loading: idle/i }))
    await expect
      .element(page.getByRole("button", { name: /Loading: indeterminate/i }))
      .toBeVisible()
    await userEvent.click(
      page.getByRole("button", { name: /Loading: indeterminate/i }),
    )
    await expect
      .element(
        page.getByRole("progressbar", { name: "Indexing inline commands" }),
      )
      .toBeVisible()
    await userEvent.click(page.getByRole("button", { name: /Mode: items/i }))
    await expect
      .element(page.getByRole("button", { name: /Mode: filteredItems/i }))
      .toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])

    await view.unmount()
  })
})
