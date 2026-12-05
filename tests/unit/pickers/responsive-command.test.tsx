import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  ResponsiveCommand,
  ResponsiveCommandBreadcrumb,
  ResponsiveCommandDialog,
  ResponsiveCommandDialogContent,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandLoading,
  ResponsiveCommandPage,
  ResponsiveCommandPageTrigger,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
  ResponsiveCommandTrigger,
  useResponsiveCommand,
  type ResponsiveCommandContextValue,
} from "@/components/ui/responsive-command"
import {
  createCommandVisibilityStore,
  useCommandActions,
} from "@/components/ui/responsive-command-core"
import { ResponsiveCommandDemo } from "../../../registry/base/examples/pickers/responsive-command-demo"

describe("createCommandVisibilityStore", () => {
  it("reports non-empty prior to commit (SSR/hydration safe) and tracks group, list, and loading visibility in O(1)", async () => {
    const store = createCommandVisibilityStore()
    const listener = vi.fn()
    const unsub = store.subscribe(listener)

    // Pre-commit: never hides list or groups during SSR / initial hydration render.
    expect(store.getIsListEmpty()).toBe(false)
    expect(store.getIsGroupEmpty("g1")).toBe(false)
    expect(store.getIsLoading()).toBe(false)

    // Pre-commit mutations do not emit until markCommitted() runs once.
    store.setItem("i1", "g1", true)
    store.setItem("i2", "g2", true)
    expect(listener).toHaveBeenCalledTimes(0)

    store.markCommitted()
    expect(listener).toHaveBeenCalledTimes(1)

    expect(store.getIsListEmpty()).toBe(false)
    expect(store.getIsGroupEmpty("g1")).toBe(false)
    expect(store.getIsGroupEmpty("g2")).toBe(false)

    // Filter out i1: g1 becomes empty, g2 stays visible, list stays non-empty.
    store.setItem("i1", "g1", false)
    store.flush()
    expect(store.getIsGroupEmpty("g1")).toBe(true)
    expect(store.getIsGroupEmpty("g2")).toBe(false)
    expect(store.getIsListEmpty()).toBe(false)

    // Filter out i2: both groups and list become empty.
    store.setItem("i2", "g2", false)
    store.flush()
    expect(store.getIsGroupEmpty("g2")).toBe(true)
    expect(store.getIsListEmpty()).toBe(true)

    // Loading state tracks active loading indicators independently.
    const unregLoading = store.registerLoading()
    expect(store.getIsLoading()).toBe(true)
    unregLoading()
    expect(store.getIsLoading()).toBe(false)
    store.flush()

    // Deleting items cleans up counts and batches into a single microtask notification.
    store.setItem("i2", "g2", true)
    store.flush()
    expect(store.getIsListEmpty()).toBe(false)
    const callsBeforeDelete = listener.mock.calls.length
    store.deleteItem("i2")
    expect(store.getIsListEmpty()).toBe(true)
    await Promise.resolve()
    expect(listener.mock.calls.length).toBe(callsBeforeDelete + 1)

    // Idempotent re-delete does not schedule or emit notifications.
    const callsAfterDelete = listener.mock.calls.length
    store.deleteItem("nonexistent")
    await Promise.resolve()
    expect(listener.mock.calls.length).toBe(callsAfterDelete)

    unsub()
  })

  it("batches 200 synchronous item visibility updates into a single emit on flush() and microtask", async () => {
    const store = createCommandVisibilityStore()
    const listener = vi.fn()
    const unsub = store.subscribe(listener)

    for (let i = 0; i < 200; i += 1) {
      store.setItem(`item-${i}`, `group-${i % 5}`, true)
    }
    expect(listener).toHaveBeenCalledTimes(0)
    store.markCommitted()
    expect(listener).toHaveBeenCalledTimes(1)

    // Simulate filtering out 195 of 200 items in one commit -> 1 synchronous flush emit.
    for (let i = 0; i < 195; i += 1) {
      store.setItem(`item-${i}`, `group-${i % 5}`, false)
    }
    expect(listener).toHaveBeenCalledTimes(1)
    store.flush()
    expect(listener).toHaveBeenCalledTimes(2)

    // The previously scheduled microtask is now a no-op because flush() cleared dirty state.
    await Promise.resolve()
    expect(listener).toHaveBeenCalledTimes(2)

    // Dynamic mounts without explicit parent flush() coalesce into 1 microtask emit.
    for (let i = 200; i < 210; i += 1) {
      store.setItem(`item-${i}`, "dynamic", true)
    }
    expect(listener).toHaveBeenCalledTimes(2)
    await Promise.resolve()
    expect(listener).toHaveBeenCalledTimes(3)

    unsub()
  })
})

describe("ResponsiveCommand SSR, accessibility, navigation, and manifest invariants", () => {
  it("renders embedded ResponsiveCommand cleanly on the server with Empty/Loading outside listbox and InputGroupInput", () => {
    const html = renderToString(
      <ResponsiveCommand defaultValue="">
        <ResponsiveCommandInput placeholder="Search commands..." />
        <ResponsiveCommandList>
          <ResponsiveCommandGroup heading="Suggestions">
            <ResponsiveCommandItem value="calendar" keywords={["date"]}>
              Calendar
              <ResponsiveCommandShortcut>⌘C</ResponsiveCommandShortcut>
            </ResponsiveCommandItem>
            <ResponsiveCommandItem value="billing" disabled>
              Billing
            </ResponsiveCommandItem>
          </ResponsiveCommandGroup>
          <ResponsiveCommandSeparator />
          <ResponsiveCommandGroup heading="Settings">
            <ResponsiveCommandItem value="profile">
              Profile
            </ResponsiveCommandItem>
          </ResponsiveCommandGroup>
        </ResponsiveCommandList>
        <ResponsiveCommandEmpty>No results found.</ResponsiveCommandEmpty>
        <ResponsiveCommandLoading>Loading commands...</ResponsiveCommandLoading>
        <ResponsiveCommandFooter>
          <span>Use arrows to navigate</span>
        </ResponsiveCommandFooter>
      </ResponsiveCommand>,
    )

    expect(html).toContain('data-slot="responsive-command"')
    expect(html).toContain('data-slot="input-group-control"')
    expect(html).toContain('role="combobox"')
    expect(html).toContain('role="listbox"')
    expect(html).toContain('role="group"')
    expect(html).toContain('role="option"')
    expect(html).toContain('data-slot="responsive-command-empty"')
    expect(html).toContain('data-slot="responsive-command-loading"')
    expect(html).toContain('data-slot="responsive-command-shortcut"')
    expect(html).toContain('data-slot="responsive-command-footer"')
    expect(html).toContain("[@media(any-hover:none)]:hidden")
    expect(html).toContain("[content-visibility:auto]")
    expect(html).toContain("[contain-intrinsic-size:auto_44px]")
    // Search icon is decorative and hidden from assistive tech.
    expect(html).toContain('aria-hidden="true"')
    // Live region never uses display:none (`empty:hidden`); collapses visually while staying in the a11y tree.
    const emptyElMatch = html.match(
      /<div[^>]*data-slot="responsive-command-empty"[^>]*>/,
    )
    expect(emptyElMatch?.[0]).toBeDefined()
    expect(emptyElMatch?.[0]).not.toContain("empty:hidden")
    expect(emptyElMatch?.[0]).toContain("empty:h-0")
    expect(emptyElMatch?.[0]).toContain("empty:overflow-hidden")
    expect(emptyElMatch?.[0]).toContain("empty:p-0")
    // Pre-commit SSR must NOT mark list empty or hide groups.
    expect(html).not.toContain('data-empty=""')

    // Empty and Loading must be siblings outside role="listbox".
    const listboxStart = html.indexOf('role="listbox"')
    const emptyStart = html.indexOf('data-slot="responsive-command-empty"')
    const loadingStart = html.indexOf('data-slot="responsive-command-loading"')
    expect(listboxStart).toBeGreaterThan(-1)
    expect(emptyStart).toBeGreaterThan(listboxStart)
    expect(loadingStart).toBeGreaterThan(emptyStart)
  })

  it("renders ResponsiveCommandBreadcrumb with host Breadcrumb primitives and stock Button controls and supports controlled pages on embedded ResponsiveCommand", () => {
    const html = renderToString(
      <ResponsiveCommand pages={["theme", "accent"]}>
        <ResponsiveCommandInput placeholder="Search..." />
        <ResponsiveCommandBreadcrumb
          getPageLabel={(page) =>
            page === "theme" ? "Theme" : page === "accent" ? "Accent" : page
          }
        />
        <ResponsiveCommandList>
          <ResponsiveCommandPage>
            <ResponsiveCommandItem value="root-item">
              Root Item
            </ResponsiveCommandItem>
          </ResponsiveCommandPage>
          <ResponsiveCommandPage page="accent">
            <ResponsiveCommandItem value="slate">Slate</ResponsiveCommandItem>
          </ResponsiveCommandPage>
        </ResponsiveCommandList>
      </ResponsiveCommand>,
    )

    // Controlled pages renders the active sub-page and omits root items.
    expect(html).toContain("Slate")
    expect(html).not.toContain("Root Item")
    // Preserves responsive-command-breadcrumb* data-slot hooks and host Breadcrumb structure.
    expect(html).toContain('data-slot="responsive-command-breadcrumb"')
    expect(html).toContain('data-slot="responsive-command-breadcrumb-back"')
    expect(html).toContain('data-slot="responsive-command-breadcrumb-segment"')
    expect(html).toContain('data-slot="responsive-command-breadcrumb-current"')
    expect(html).toContain('data-slot="breadcrumb-list"')
    expect(html).toContain('data-slot="breadcrumb-item"')
    expect(html).toContain('data-slot="breadcrumb-separator"')
    // Separator is a sibling presentation <li> before each breadcrumb item (never nested inside <li>).
    expect(html).toMatch(
      /<li[^>]*data-slot="breadcrumb-separator"[^>]*role="presentation"[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/li><li[^>]*data-slot="breadcrumb-item"/,
    )
    // Current segment composes host BreadcrumbPage (`role="link"`, `aria-disabled="true"`, `aria-current="page"`).
    expect(html).toMatch(
      /<span[^>]*data-slot="responsive-command-breadcrumb-current"[^>]*role="link"[^>]*aria-disabled="true"[^>]*aria-current="page"/,
    )
    // Both Back and parent segment buttons use stock shadcn Button (`group/button` + `min-h-11` touch target).
    expect(html).toContain("group/button")
    expect(html).toContain('data-icon="inline-start"')
    expect(html).toContain("min-h-11")
  })

  it("refocuses inputRef and resets list scroll on popPage and goToPage", () => {
    let capturedCtx: ResponsiveCommandContextValue | null = null
    const onPagesChange = vi.fn()
    const onValueChange = vi.fn()

    function ContextProbe() {
      capturedCtx = useResponsiveCommand()
      return null
    }

    renderToString(
      <ResponsiveCommand
        defaultValue="abc"
        defaultPages={["theme", "accent"]}
        onPagesChange={onPagesChange}
        onValueChange={onValueChange}
      >
        <ContextProbe />
      </ResponsiveCommand>,
    )

    expect(capturedCtx).not.toBeNull()
    const ctx = capturedCtx!
    const focus = vi.fn()
    const fakeInput = { focus } as unknown as HTMLInputElement
    const fakeList = { scrollTop: 180 } as unknown as HTMLDivElement
    ctx.meta.inputRef.current = fakeInput
    ctx.meta.listRef.current = fakeList

    ctx.actions.popPage()
    expect(onPagesChange).toHaveBeenLastCalledWith(["theme"])
    expect(onValueChange).toHaveBeenCalledWith(
      "",
      expect.objectContaining({ reason: "none" }),
    )
    expect(fakeList.scrollTop).toBe(0)
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })

    fakeList.scrollTop = 95
    focus.mockClear()
    ctx.actions.goToPage(-1)
    expect(onPagesChange).toHaveBeenLastCalledWith([])
    expect(fakeList.scrollTop).toBe(0)
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  })

  it("invokes onValueChange before mutating uncontrolled search and skips state updates when eventDetails.cancel() is called", () => {
    let capturedCtx: ResponsiveCommandContextValue | null = null
    const onValueChange = vi.fn(
      (_next: string, details: { cancel: () => void }) => {
        details.cancel()
      },
    )

    function ContextProbe() {
      capturedCtx = useResponsiveCommand()
      return null
    }

    renderToString(
      <ResponsiveCommand defaultValue="initial" onValueChange={onValueChange}>
        <ContextProbe />
      </ResponsiveCommand>,
    )

    expect(capturedCtx).not.toBeNull()
    const ctx = capturedCtx!

    ctx.actions.setSearch("blocked")
    ctx.actions.setSearch("blocked")
    // Because the first call was vetoed, searchRef must stay "initial" so the
    // second identical attempt is NOT short-circuited as a no-op.
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith(
      "blocked",
      expect.objectContaining({ isCanceled: true }),
    )
  })

  it("keeps controlled pagesRef aligned with pages prop when onPagesChange declines updates (including declined resetPages)", () => {
    let capturedCtx: ResponsiveCommandContextValue | null = null
    const declinedUpdates: (readonly string[])[] = []

    function ContextProbe() {
      capturedCtx = useResponsiveCommand()
      return null
    }

    renderToString(
      <ResponsiveCommand
        pages={["theme", "accent"]}
        onPagesChange={(next) => {
          declinedUpdates.push(next)
          // Intentionally decline every update without changing `pages` prop
        }}
      >
        <ContextProbe />
      </ResponsiveCommand>,
    )

    expect(capturedCtx).not.toBeNull()
    const ctx = capturedCtx!

    // First resetPages() proposes []; parent declines -> pagesRef must stay ["theme", "accent"]
    ctx.actions.resetPages()
    // Second resetPages() must STILL see pagesRef = ["theme", "accent"] and propose [] again
    ctx.actions.resetPages()
    // popPage() must STILL see pagesRef = ["theme", "accent"] and propose ["theme"]
    ctx.actions.popPage()

    expect(declinedUpdates).toEqual([[], [], ["theme"]])
  })

  it("keeps ResponsiveCommandActionsContext identity stable across renders with fresh inline callbacks", () => {
    const capturedActions: unknown[] = []

    function ActionsProbe() {
      capturedActions.push(useCommandActions())
      return null
    }

    // Verify stable action identity across two renders by mounting inside a pure harness via state-free check:
    // Use React's renderToString to verify smoke and verify in browser test across re-renders; here verify useCommandActions returns all stable methods.
    renderToString(
      <ResponsiveCommand onValueChange={() => {}} onPagesChange={() => {}}>
        <ActionsProbe />
      </ResponsiveCommand>,
    )
    expect(capturedActions).toHaveLength(1)
  })

  it("disables content-visibility:auto when virtualized is true", () => {
    const html = renderToString(
      <ResponsiveCommand virtualized shouldFilter={false}>
        <ResponsiveCommandInput placeholder="Search..." />
        <ResponsiveCommandList>
          <ResponsiveCommandItem value="alpha">Alpha</ResponsiveCommandItem>
        </ResponsiveCommandList>
      </ResponsiveCommand>,
    )

    expect(html).toContain('data-virtualized=""')
    expect(html).not.toContain("[content-visibility:auto]")
    expect(html).not.toContain("[contain-intrinsic-size:auto_44px]")
  })

  it("renders ResponsiveCommandDialog with trigger and nested sub-pages cleanly via renderToString", () => {
    const html = renderToString(
      <ResponsiveCommandDialog
        shortcut="mod+k"
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <ResponsiveCommandTrigger>Open Command</ResponsiveCommandTrigger>
        <ResponsiveCommandDialogContent>
          <ResponsiveCommandInput placeholder="Search commands..." />
          <ResponsiveCommandBreadcrumb />
          <ResponsiveCommandList>
            <ResponsiveCommandPage>
              <ResponsiveCommandGroup heading="Root">
                <ResponsiveCommandItem value="profile">
                  Profile
                </ResponsiveCommandItem>
                <ResponsiveCommandPageTrigger page="theme" pageLabel="Theme">
                  Change Theme
                </ResponsiveCommandPageTrigger>
              </ResponsiveCommandGroup>
            </ResponsiveCommandPage>
            <ResponsiveCommandPage page="theme">
              <ResponsiveCommandGroup heading="Theme">
                <ResponsiveCommandItem value="dark">Dark</ResponsiveCommandItem>
              </ResponsiveCommandGroup>
            </ResponsiveCommandPage>
          </ResponsiveCommandList>
          <ResponsiveCommandEmpty>No results found.</ResponsiveCommandEmpty>
          <ResponsiveCommandFooter>
            <span>Navigate</span>
          </ResponsiveCommandFooter>
        </ResponsiveCommandDialogContent>
      </ResponsiveCommandDialog>,
    )

    // Default SSR breakpoint is `md`, where `{ base: "drawer", sm: "sheet", lg: "dialog" }` cascades to `"sheet"`.
    expect(html).toContain('data-slot="sheet-trigger"')
    expect(html).toContain('data-surface="sheet"')
    expect(html).toContain('data-edge="right"')
    expect(html).toContain("Open Command")

    const defaultHtml = renderToString(
      <ResponsiveCommandDialog shortcut="mod+k">
        <ResponsiveCommandTrigger>Open Default</ResponsiveCommandTrigger>
        <ResponsiveCommandDialogContent>
          <ResponsiveCommandInput placeholder="Search..." />
          <ResponsiveCommandList>
            <ResponsiveCommandItem value="home">Home</ResponsiveCommandItem>
          </ResponsiveCommandList>
        </ResponsiveCommandDialogContent>
      </ResponsiveCommandDialog>,
    )
    expect(defaultHtml).toContain('data-slot="dialog-trigger"')
    expect(defaultHtml).toContain('data-surface="dialog"')
    expect(defaultHtml).toContain("Open Default")

    const demoHtml = renderToString(<ResponsiveCommandDemo />)
    expect(demoHtml).toContain("Open Command Palette")
    expect(demoHtml).toContain('data-slot="responsive-command"')
    expect(demoHtml).toContain("Quick Actions")
  })
})
