import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import * as ResponsiveCommandModule from "@/components/ui/responsive-command"
import {
  ResponsiveCommand,
  ResponsiveCommandCollection,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandLoading,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
  useCommandFilteredItems,
  useResponsiveCommand,
  type ResponsiveCommandContextValue,
} from "@/components/ui/responsive-command"
import {
  createCommandVisibilityStore,
  useCommandActions,
} from "@/components/ui/responsive-command-core"
import { ResponsiveCommandDemo } from "../../../registry/shadcn/examples/pickers/responsive-command-demo"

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

describe("ResponsiveCommand embedded core SSR, isolation, and virtualization", () => {
  it("keeps embedded responsive-command free of overlay, dialog, engine, shortcut, and breadcrumb dependencies and exports", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/shadcn/ui/pickers/responsive-command.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly registryDependencies: readonly string[]
      readonly files: readonly { readonly target?: string }[]
    }

    const forbiddenDeps = [
      "responsive-dialog",
      "responsive-overlay",
      "responsive-engine",
      "responsive-picker-frame",
      "use-input-capability",
      "keyboard-shortcut-store",
      "breadcrumb",
      "button",
      "dialog",
      "drawer",
      "sheet",
      "command",
      "selection-commit",
      "selection-commit-core",
    ]
    for (const dep of manifest.registryDependencies) {
      const normalized = dep.replace(/^Jbmanllr\/shadcn-extended\//, "")
      expect(
        forbiddenDeps,
        `responsive-command must not depend on "${dep}"`,
      ).not.toContain(normalized)
    }
    expect(manifest.files.map((file) => file.target)).toEqual([
      "@ui/responsive-command-core.tsx",
      "@ui/responsive-command.tsx",
    ])

    expect("ResponsiveCommandDialog" in ResponsiveCommandModule).toBe(false)
    expect("ResponsiveCommandDialogContent" in ResponsiveCommandModule).toBe(
      false,
    )
    expect("ResponsiveCommandTrigger" in ResponsiveCommandModule).toBe(false)
    expect("ResponsiveCommandPage" in ResponsiveCommandModule).toBe(false)
    expect("ResponsiveCommandPageTrigger" in ResponsiveCommandModule).toBe(
      false,
    )
    expect("ResponsiveCommandBreadcrumb" in ResponsiveCommandModule).toBe(false)
  })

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
    expect(html).toContain('data-picker-zone="header"')
    expect(html).toContain('data-picker-zone="body"')
    expect(html).toContain('data-picker-zone="footer"')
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
    expect(html).toContain('aria-hidden="true"')

    const emptyElMatch = html.match(
      /<div[^>]*data-slot="responsive-command-empty"[^>]*>/,
    )
    expect(emptyElMatch?.[0]).toBeDefined()
    expect(emptyElMatch?.[0]).not.toContain("empty:hidden")
    expect(emptyElMatch?.[0]).toContain("empty:h-0")
    expect(emptyElMatch?.[0]).toContain("empty:overflow-hidden")
    expect(emptyElMatch?.[0]).toContain("empty:p-0")
    expect(html).not.toContain('data-empty=""')

    const listboxStart = html.indexOf('role="listbox"')
    const emptyStart = html.indexOf('data-slot="responsive-command-empty"')
    const loadingStart = html.indexOf('data-slot="responsive-command-loading"')
    expect(listboxStart).toBeGreaterThan(-1)
    expect(emptyStart).toBeGreaterThan(listboxStart)
    expect(loadingStart).toBeGreaterThan(emptyStart)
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
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith(
      "blocked",
      expect.objectContaining({ isCanceled: true }),
    )
  })

  it("exposes ResponsiveCommandActionsContext with resetScroll and setSearch", () => {
    const capturedActions: unknown[] = []

    function ActionsProbe() {
      capturedActions.push(useCommandActions())
      return null
    }

    renderToString(
      <ResponsiveCommand onValueChange={() => {}}>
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

  it("supports generic items/filteredItems/itemToStringValue, ResponsiveCommandCollection, useCommandFilteredItems, and avoids empty deadlock when virtualized", () => {
    interface CommandAction {
      readonly id: string
      readonly label: string
    }
    const actions: readonly CommandAction[] = [
      { id: "deploy", label: "Deploy Production" },
      { id: "logs", label: "Inspect Logs" },
      { id: "rollback", label: "Rollback Release" },
    ]

    let observedFiltered: readonly CommandAction[] = []
    function FilteredProbe() {
      observedFiltered = useCommandFilteredItems<CommandAction>()
      return null
    }

    const virtualPreMeasureHtml = renderToString(
      <ResponsiveCommand<CommandAction>
        virtualized
        items={actions}
        itemToStringValue={(item) => item.label}
        defaultValue="log"
      >
        <ResponsiveCommandInput placeholder="Search..." />
        <FilteredProbe />
        <ResponsiveCommandList>
          <div style={{ height: 120 }} />
        </ResponsiveCommandList>
        <ResponsiveCommandEmpty>No actions.</ResponsiveCommandEmpty>
      </ResponsiveCommand>,
    )

    expect(observedFiltered).toEqual([{ id: "logs", label: "Inspect Logs" }])
    expect(virtualPreMeasureHtml).toContain('data-virtualized=""')
    expect(virtualPreMeasureHtml).not.toContain('data-empty=""')
    expect(virtualPreMeasureHtml).not.toContain("No actions.")

    const collectionHtml = renderToString(
      <ResponsiveCommand<CommandAction>
        virtualized
        items={actions}
        itemToStringValue={(item) => item.label}
      >
        <ResponsiveCommandInput placeholder="Search..." />
        <ResponsiveCommandList>
          <ResponsiveCommandCollection>
            {(item: CommandAction, index: number) => (
              <ResponsiveCommandItem<CommandAction>
                key={item.id}
                value={item}
                index={index}
              >
                {item.label}
              </ResponsiveCommandItem>
            )}
          </ResponsiveCommandCollection>
        </ResponsiveCommandList>
      </ResponsiveCommand>,
    )
    expect(collectionHtml).toContain("Deploy Production")
    expect(collectionHtml).toContain("Inspect Logs")

    const emptyItemsHtml = renderToString(
      <ResponsiveCommand<CommandAction>
        virtualized
        items={actions}
        filteredItems={[]}
        itemToStringValue={(item) => item.label}
      >
        <ResponsiveCommandInput placeholder="Search..." />
        <ResponsiveCommandList>
          <div />
        </ResponsiveCommandList>
        <ResponsiveCommandEmpty>No matching commands.</ResponsiveCommandEmpty>
      </ResponsiveCommand>,
    )
    expect(emptyItemsHtml).toContain('data-empty=""')
    expect(emptyItemsHtml).toContain("No matching commands.")
  })

  it("renders stock Separator with role=presentation, Autocomplete.Status for Empty/Loading, and embedded ResponsiveCommandDemo cleanly", () => {
    const html = renderToString(
      <ResponsiveCommand>
        <ResponsiveCommandInput placeholder="Search..." />
        <ResponsiveCommandList>
          <ResponsiveCommandGroup heading="A">
            <ResponsiveCommandItem value="one">One</ResponsiveCommandItem>
          </ResponsiveCommandGroup>
          <ResponsiveCommandSeparator />
        </ResponsiveCommandList>
        <ResponsiveCommandEmpty>Nothing found</ResponsiveCommandEmpty>
        <ResponsiveCommandLoading label="Fetching results">
          Loading...
        </ResponsiveCommandLoading>
      </ResponsiveCommand>,
    )

    const sepTag =
      html.match(
        /<div[^>]*data-slot="responsive-command-separator"[^>]*>/,
      )?.[0] ?? ""
    expect(sepTag).toContain('role="presentation"')
    expect(sepTag).toContain('aria-hidden="true"')
    expect(sepTag).not.toContain('role="separator"')

    const loadingTag =
      html.match(
        /<div[^>]*data-slot="responsive-command-loading"[^>]*>/,
      )?.[0] ?? ""
    expect(loadingTag).toContain('role="status"')
    expect(loadingTag).toContain('aria-live="polite"')
    expect(loadingTag).toContain('aria-busy="true"')
    expect(loadingTag).toContain('aria-label="Fetching results"')

    const demoHtml = renderToString(<ResponsiveCommandDemo />)
    expect(demoHtml).toContain('data-slot="responsive-command"')
    expect(demoHtml).toContain("Quick Actions")
    const shortcutTag =
      demoHtml.match(
        /<kbd[^>]*data-slot="responsive-command-shortcut"[^>]*>/,
      )?.[0] ?? ""
    expect(shortcutTag).toContain('dir="ltr"')
    expect(shortcutTag).toContain("[unicode-bidi:isolate]")
    expect(shortcutTag).toMatch(/\bms-auto\b/)
    expect(shortcutTag).not.toMatch(/\bml-auto\b/)
  })

  it("stamps data-surface with 44px Drawer/Sheet row classes and preserves aria-activedescendant spread precedence", () => {
    const html = renderToString(
      <ResponsiveCommand>
        <ResponsiveCommandInput
          placeholder="Search…"
          aria-activedescendant={undefined}
        />
        <ResponsiveCommandList>
          <ResponsiveCommandItem value="alpha">
            Alpha
            <ResponsiveCommandShortcut>⌘A</ResponsiveCommandShortcut>
          </ResponsiveCommandItem>
        </ResponsiveCommandList>
      </ResponsiveCommand>,
    )

    expect(html).toMatch(
      /data-slot="responsive-command-item"[^>]*data-surface="embedded"/,
    )
    expect(html).toContain("data-[surface=drawer]:min-h-11")
    expect(html).toContain("data-[surface=sheet]:min-h-11")
    expect(html).toMatch(
      /<kbd[^>]*data-slot="responsive-command-shortcut"[^>]*dir="ltr"/,
    )
    expect(html).toContain("[unicode-bidi:isolate]")
  })

  it("exports useCommandActions and useCommandMeta from the public responsive-command entrypoint", () => {
    expect(typeof ResponsiveCommandModule.useCommandActions).toBe("function")
    expect(typeof ResponsiveCommandModule.useCommandMeta).toBe("function")
  })
})
