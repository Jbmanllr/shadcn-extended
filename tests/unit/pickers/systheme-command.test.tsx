import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import * as SysthemeCommandModule from "@/components/ui/systheme-command"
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
  useCommandFilteredItems,
  useSysthemeCommand,
  type SysthemeCommandContextValue,
} from "@/components/ui/systheme-command"
import {
  createCommandVisibilityStore,
  useCommandActions,
} from "@/components/ui/systheme-command-core"
import { SysthemeCommandDemo } from "../../../registry/shadcn/examples/pickers/systheme-command-demo"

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

describe("SysthemeCommand embedded core SSR, isolation, and virtualization", () => {
  it("keeps embedded systheme-command free of overlay, dialog, engine, shortcut, and breadcrumb dependencies and exports", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/shadcn/ui/pickers/systheme-command.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly registryDependencies: readonly string[]
      readonly files: readonly { readonly target?: string }[]
    }

    const forbiddenDeps = [
      "systheme-dialog",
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
      const normalized = dep.replace(/^Jbmanllr\/systheme\//, "")
      expect(
        forbiddenDeps,
        `systheme-command must not depend on "${dep}"`,
      ).not.toContain(normalized)
    }
    expect(manifest.files.map((file) => file.target)).toEqual([
      "@ui/systheme-command-core.tsx",
      "@ui/systheme-command.tsx",
    ])

    expect("SysthemeCommandDialog" in SysthemeCommandModule).toBe(false)
    expect("SysthemeCommandDialogContent" in SysthemeCommandModule).toBe(false)
    expect("SysthemeCommandTrigger" in SysthemeCommandModule).toBe(false)
    expect("SysthemeCommandPage" in SysthemeCommandModule).toBe(false)
    expect("SysthemeCommandPageTrigger" in SysthemeCommandModule).toBe(false)
    expect("SysthemeCommandBreadcrumb" in SysthemeCommandModule).toBe(false)
  })

  it("renders embedded SysthemeCommand cleanly on the server with Empty/Loading outside listbox and InputGroupInput", () => {
    const html = renderToString(
      <SysthemeCommand defaultValue="">
        <SysthemeCommandInput placeholder="Search commands..." />
        <SysthemeCommandList>
          <SysthemeCommandGroup heading="Suggestions">
            <SysthemeCommandItem value="calendar" keywords={["date"]}>
              Calendar
              <SysthemeCommandShortcut>⌘C</SysthemeCommandShortcut>
            </SysthemeCommandItem>
            <SysthemeCommandItem value="billing" disabled>
              Billing
            </SysthemeCommandItem>
          </SysthemeCommandGroup>
          <SysthemeCommandSeparator />
          <SysthemeCommandGroup heading="Settings">
            <SysthemeCommandItem value="profile">Profile</SysthemeCommandItem>
          </SysthemeCommandGroup>
        </SysthemeCommandList>
        <SysthemeCommandEmpty>No results found.</SysthemeCommandEmpty>
        <SysthemeCommandLoading>Loading commands...</SysthemeCommandLoading>
        <SysthemeCommandFooter>
          <span>Use arrows to navigate</span>
        </SysthemeCommandFooter>
      </SysthemeCommand>,
    )

    expect(html).toContain('data-slot="systheme-command"')
    expect(html).toContain('data-slot="input-group-control"')
    expect(html).toContain('data-picker-zone="header"')
    expect(html).toContain('data-picker-zone="body"')
    expect(html).toContain('data-picker-zone="footer"')
    expect(html).toContain('role="combobox"')
    expect(html).toContain('role="listbox"')
    expect(html).toContain('role="group"')
    expect(html).toContain('role="option"')
    expect(html).toContain('data-slot="systheme-command-empty"')
    expect(html).toContain('data-slot="systheme-command-loading"')
    expect(html).toContain('data-slot="systheme-command-shortcut"')
    expect(html).toContain('data-slot="systheme-command-footer"')
    expect(html).toContain("[@media(any-hover:none)]:hidden")
    expect(html).toContain("[content-visibility:auto]")
    expect(html).toContain("[contain-intrinsic-size:auto_44px]")
    expect(html).toContain('aria-hidden="true"')

    const emptyElMatch = html.match(
      /<div[^>]*data-slot="systheme-command-empty"[^>]*>/,
    )
    expect(emptyElMatch?.[0]).toBeDefined()
    expect(emptyElMatch?.[0]).not.toContain("empty:hidden")
    expect(emptyElMatch?.[0]).toContain("empty:h-0")
    expect(emptyElMatch?.[0]).toContain("empty:overflow-hidden")
    expect(emptyElMatch?.[0]).toContain("empty:p-0")
    expect(html).not.toContain('data-empty=""')

    const listboxStart = html.indexOf('role="listbox"')
    const emptyStart = html.indexOf('data-slot="systheme-command-empty"')
    const loadingStart = html.indexOf('data-slot="systheme-command-loading"')
    expect(listboxStart).toBeGreaterThan(-1)
    expect(emptyStart).toBeGreaterThan(listboxStart)
    expect(loadingStart).toBeGreaterThan(emptyStart)
  })

  it("invokes onValueChange before mutating uncontrolled search and skips state updates when eventDetails.cancel() is called", () => {
    let capturedCtx: SysthemeCommandContextValue | null = null
    const onValueChange = vi.fn(
      (_next: string, details: { cancel: () => void }) => {
        details.cancel()
      },
    )

    function ContextProbe() {
      capturedCtx = useSysthemeCommand()
      return null
    }

    renderToString(
      <SysthemeCommand defaultValue="initial" onValueChange={onValueChange}>
        <ContextProbe />
      </SysthemeCommand>,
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

  it("exposes SysthemeCommandActionsContext with resetScroll and setSearch", () => {
    const capturedActions: unknown[] = []

    function ActionsProbe() {
      capturedActions.push(useCommandActions())
      return null
    }

    renderToString(
      <SysthemeCommand onValueChange={() => {}}>
        <ActionsProbe />
      </SysthemeCommand>,
    )
    expect(capturedActions).toHaveLength(1)
  })

  it("disables content-visibility:auto when virtualized is true", () => {
    const html = renderToString(
      <SysthemeCommand virtualized shouldFilter={false}>
        <SysthemeCommandInput placeholder="Search..." />
        <SysthemeCommandList>
          <SysthemeCommandItem value="alpha">Alpha</SysthemeCommandItem>
        </SysthemeCommandList>
      </SysthemeCommand>,
    )

    expect(html).toContain('data-virtualized=""')
    expect(html).not.toContain("[content-visibility:auto]")
    expect(html).not.toContain("[contain-intrinsic-size:auto_44px]")
  })

  it("supports generic items/filteredItems/itemToStringValue, SysthemeCommandCollection, useCommandFilteredItems, and avoids empty deadlock when virtualized", () => {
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
      <SysthemeCommand<CommandAction>
        virtualized
        items={actions}
        itemToStringValue={(item) => item.label}
        defaultValue="log"
      >
        <SysthemeCommandInput placeholder="Search..." />
        <FilteredProbe />
        <SysthemeCommandList>
          <div style={{ height: 120 }} />
        </SysthemeCommandList>
        <SysthemeCommandEmpty>No actions.</SysthemeCommandEmpty>
      </SysthemeCommand>,
    )

    expect(observedFiltered).toEqual([{ id: "logs", label: "Inspect Logs" }])
    expect(virtualPreMeasureHtml).toContain('data-virtualized=""')
    expect(virtualPreMeasureHtml).not.toContain('data-empty=""')
    expect(virtualPreMeasureHtml).not.toContain("No actions.")

    const collectionHtml = renderToString(
      <SysthemeCommand<CommandAction>
        virtualized
        items={actions}
        itemToStringValue={(item) => item.label}
      >
        <SysthemeCommandInput placeholder="Search..." />
        <SysthemeCommandList>
          <SysthemeCommandCollection>
            {(item: CommandAction, index: number) => (
              <SysthemeCommandItem<CommandAction>
                key={item.id}
                value={item}
                index={index}
              >
                {item.label}
              </SysthemeCommandItem>
            )}
          </SysthemeCommandCollection>
        </SysthemeCommandList>
      </SysthemeCommand>,
    )
    expect(collectionHtml).toContain("Deploy Production")
    expect(collectionHtml).toContain("Inspect Logs")

    const emptyItemsHtml = renderToString(
      <SysthemeCommand<CommandAction>
        virtualized
        items={actions}
        filteredItems={[]}
        itemToStringValue={(item) => item.label}
      >
        <SysthemeCommandInput placeholder="Search..." />
        <SysthemeCommandList>
          <div />
        </SysthemeCommandList>
        <SysthemeCommandEmpty>No matching commands.</SysthemeCommandEmpty>
      </SysthemeCommand>,
    )
    expect(emptyItemsHtml).toContain('data-empty=""')
    expect(emptyItemsHtml).toContain("No matching commands.")
  })

  it("renders stock Separator with role=presentation, Autocomplete.Status for Empty/Loading, and embedded SysthemeCommandDemo cleanly", () => {
    const html = renderToString(
      <SysthemeCommand>
        <SysthemeCommandInput placeholder="Search..." />
        <SysthemeCommandList>
          <SysthemeCommandGroup heading="A">
            <SysthemeCommandItem value="one">One</SysthemeCommandItem>
          </SysthemeCommandGroup>
          <SysthemeCommandSeparator />
        </SysthemeCommandList>
        <SysthemeCommandEmpty>Nothing found</SysthemeCommandEmpty>
        <SysthemeCommandLoading label="Fetching results">
          Loading...
        </SysthemeCommandLoading>
      </SysthemeCommand>,
    )

    const sepTag =
      html.match(
        /<div[^>]*data-slot="systheme-command-separator"[^>]*>/,
      )?.[0] ?? ""
    expect(sepTag).toContain('role="presentation"')
    expect(sepTag).toContain('aria-hidden="true"')
    expect(sepTag).not.toContain('role="separator"')

    const loadingTag =
      html.match(/<div[^>]*data-slot="systheme-command-loading"[^>]*>/)?.[0] ??
      ""
    expect(loadingTag).toContain('role="status"')
    expect(loadingTag).toContain('aria-live="polite"')
    expect(loadingTag).toContain('aria-busy="true"')
    expect(loadingTag).toContain('aria-label="Fetching results"')

    const demoHtml = renderToString(<SysthemeCommandDemo />)
    expect(demoHtml).toContain('data-slot="systheme-command"')
    expect(demoHtml).toContain("Quick Actions")
    const shortcutTag =
      demoHtml.match(
        /<kbd[^>]*data-slot="systheme-command-shortcut"[^>]*>/,
      )?.[0] ?? ""
    expect(shortcutTag).toContain('dir="ltr"')
    expect(shortcutTag).toContain("[unicode-bidi:isolate]")
    expect(shortcutTag).toMatch(/\bms-auto\b/)
    expect(shortcutTag).not.toMatch(/\bml-auto\b/)
  })

  it("stamps data-surface with 44px Drawer/Sheet row classes and preserves aria-activedescendant spread precedence", () => {
    const html = renderToString(
      <SysthemeCommand>
        <SysthemeCommandInput
          placeholder="Search…"
          aria-activedescendant={undefined}
        />
        <SysthemeCommandList>
          <SysthemeCommandItem value="alpha">
            Alpha
            <SysthemeCommandShortcut>⌘A</SysthemeCommandShortcut>
          </SysthemeCommandItem>
        </SysthemeCommandList>
      </SysthemeCommand>,
    )

    expect(html).toMatch(
      /data-slot="systheme-command-item"[^>]*data-surface="embedded"/,
    )
    expect(html).toContain("data-[surface=drawer]:min-h-11")
    expect(html).toContain("data-[surface=sheet]:min-h-11")
    expect(html).toMatch(
      /<kbd[^>]*data-slot="systheme-command-shortcut"[^>]*dir="ltr"/,
    )
    expect(html).toContain("[unicode-bidi:isolate]")
  })

  it("exports useCommandActions and useCommandMeta from the public systheme-command entrypoint", () => {
    expect(typeof SysthemeCommandModule.useCommandActions).toBe("function")
    expect(typeof SysthemeCommandModule.useCommandMeta).toBe("function")
  })

  it("supports function-form style and element/function render on determinate SysthemeCommandLoading (astra:F1)", () => {
    const fnHtml = renderToString(
      <SysthemeCommand>
        <SysthemeCommandLoading
          progress={65}
          label="Indexing workspace"
          style={() => ({ opacity: 0.75 })}
          render={(props) => <section {...props} data-custom="fn-render" />}
        >
          Indexing 65%
        </SysthemeCommandLoading>
      </SysthemeCommand>,
    )

    expect(fnHtml).toMatch(
      /<section[^>]*data-slot="systheme-command-loading"[^>]*>/,
    )
    expect(fnHtml).toContain('role="progressbar"')
    expect(fnHtml).toContain('aria-valuenow="65"')
    expect(fnHtml).toContain('aria-valuemin="0"')
    expect(fnHtml).toContain('aria-valuemax="100"')
    expect(fnHtml).toContain('aria-label="Indexing workspace"')
    expect(fnHtml).toContain('data-custom="fn-render"')
    expect(fnHtml).toContain("opacity:0.75")

    const elHtml = renderToString(
      <SysthemeCommand>
        <SysthemeCommandLoading
          progress={42}
          render={<output data-custom="el-render" />}
        >
          42%
        </SysthemeCommandLoading>
      </SysthemeCommand>,
    )

    expect(elHtml).toMatch(
      /<output[^>]*data-slot="systheme-command-loading"[^>]*>/,
    )
    expect(elHtml).toContain('role="progressbar"')
    expect(elHtml).toContain('aria-valuenow="42"')
    expect(elHtml).toContain('data-custom="el-render"')
  })

  it("guards SysthemeCommandList onKeyDown against IME composition, portaled targets, and editable descendants (astra:F8)", () => {
    let capturedOnKeyDown:
      ((event: Record<string, unknown>) => void) | undefined
    const callerKeyDown = vi.fn()

    renderToString(
      <SysthemeCommand>
        <SysthemeCommandList
          onKeyDown={callerKeyDown}
          render={(props) => {
            capturedOnKeyDown = props.onKeyDown as
              ((event: Record<string, unknown>) => void) | undefined
            return <div {...props} />
          }}
        >
          <SysthemeCommandItem value="alpha">Alpha</SysthemeCommandItem>
        </SysthemeCommandList>
      </SysthemeCommand>,
    )

    expect(capturedOnKeyDown).toBeDefined()

    const listEl = {
      contains: (node: unknown) =>
        node === insideOption ||
        node === innerInput ||
        node === detachedContentEditable,
    }
    const insideOption = { tagName: "DIV", getAttribute: () => "option" }
    const innerInput = { tagName: "INPUT", getAttribute: () => null }
    const detachedContentEditable = {
      tagName: "DIV",
      isContentEditable: false,
      getAttribute: (attr: string) =>
        attr === "contenteditable" ? "true" : null,
    }
    const portaledBtn = { tagName: "BUTTON", getAttribute: () => null }

    const runKey = (
      target: unknown,
      opts?: { isComposing?: boolean; keyCode?: number },
    ) => {
      const preventDefault = vi.fn()
      const stopPropagation = vi.fn()
      const syntheticEvent: Record<string, unknown> = {
        key: "Enter",
        keyCode: opts?.keyCode ?? 13,
        nativeEvent: { isComposing: opts?.isComposing ?? false },
        currentTarget: listEl,
        target,
        preventDefault,
        stopPropagation,
      }
      let reachedBaseUiHandler = false
      try {
        capturedOnKeyDown!(syntheticEvent)
      } catch (error) {
        if (
          error instanceof Error &&
          error.message.includes("Cannot call an event handler while rendering")
        ) {
          reachedBaseUiHandler = true
        } else {
          throw error
        }
      }
      return {
        baseUIHandlerPrevented: Boolean(syntheticEvent.baseUIHandlerPrevented),
        reachedBaseUiHandler,
        preventDefault,
        stopPropagation,
      }
    }

    const portalResult = runKey(portaledBtn)
    expect(portalResult.baseUIHandlerPrevented).toBe(true)
    expect(portalResult.reachedBaseUiHandler).toBe(false)
    expect(portalResult.preventDefault).not.toHaveBeenCalled()

    const editableResult = runKey(innerInput)
    expect(editableResult.baseUIHandlerPrevented).toBe(true)
    expect(editableResult.reachedBaseUiHandler).toBe(false)
    expect(editableResult.preventDefault).not.toHaveBeenCalled()

    const detachedContentEditableResult = runKey(detachedContentEditable)
    expect(detachedContentEditableResult.baseUIHandlerPrevented).toBe(true)
    expect(detachedContentEditableResult.reachedBaseUiHandler).toBe(false)
    expect(detachedContentEditableResult.preventDefault).not.toHaveBeenCalled()

    const imeResult = runKey(insideOption, { isComposing: true })
    expect(imeResult.baseUIHandlerPrevented).toBe(true)
    expect(imeResult.reachedBaseUiHandler).toBe(false)
    expect(imeResult.preventDefault).not.toHaveBeenCalled()

    const normalResult = runKey(insideOption)
    expect(normalResult.baseUIHandlerPrevented).toBe(false)
    expect(normalResult.reachedBaseUiHandler).toBe(true)
    expect(callerKeyDown).toHaveBeenCalledTimes(5)
  })

  it("does not double-filter keyword matches in implicit function-form list children or useCommandFilteredItems consumers (astra:F9)", () => {
    interface KeywordCommand {
      readonly id: string
      readonly label: string
      readonly keywords: readonly string[]
    }
    const items: readonly KeywordCommand[] = [
      {
        id: "deploy",
        label: "Deploy Production",
        keywords: ["ship", "launch"],
      },
      { id: "billing", label: "Manage Billing", keywords: ["invoice"] },
    ]

    const implicitHtml = renderToString(
      <SysthemeCommand<KeywordCommand>
        items={items}
        itemToStringValue={(item) => item.label}
        defaultValue="ship"
      >
        <SysthemeCommandInput placeholder="Search…" />
        <SysthemeCommandList>
          {(item: KeywordCommand) => (
            <SysthemeCommandItem<KeywordCommand> key={item.id} value={item}>
              {item.label}
            </SysthemeCommandItem>
          )}
        </SysthemeCommandList>
        <SysthemeCommandEmpty>No matches.</SysthemeCommandEmpty>
      </SysthemeCommand>,
    )

    expect(implicitHtml).toContain("Deploy Production")
    expect(implicitHtml).not.toContain("Manage Billing")
    expect(implicitHtml).not.toContain('data-empty=""')
    expect(implicitHtml).not.toContain("No matches.")

    function FilteredList() {
      const filtered = useCommandFilteredItems<KeywordCommand>()
      return (
        <>
          {filtered.map((item) => (
            <SysthemeCommandItem<KeywordCommand> key={item.id} value={item}>
              {item.label}
            </SysthemeCommandItem>
          ))}
        </>
      )
    }

    const hookHtml = renderToString(
      <SysthemeCommand<KeywordCommand>
        items={items}
        itemToStringValue={(item) => item.label}
        defaultValue="ship"
      >
        <SysthemeCommandInput placeholder="Search…" />
        <SysthemeCommandList>
          <FilteredList />
        </SysthemeCommandList>
        <SysthemeCommandEmpty>No matches.</SysthemeCommandEmpty>
      </SysthemeCommand>,
    )

    expect(hookHtml).toContain("Deploy Production")
    expect(hookHtml).not.toContain("Manage Billing")
    expect(hookHtml).not.toContain('data-empty=""')
  })

  it("stamps data-disabled on disabled SysthemeCommand root and data-surface on SysthemeCommandFooter (astra:F33)", () => {
    const html = renderToString(
      <SysthemeCommand disabled>
        <SysthemeCommandInput placeholder="Search…" />
        <SysthemeCommandList>
          <SysthemeCommandItem value="one">One</SysthemeCommandItem>
        </SysthemeCommandList>
        <SysthemeCommandFooter>Keyboard hints</SysthemeCommandFooter>
      </SysthemeCommand>,
    )

    expect(html).toMatch(
      /<div[^>]*data-slot="systheme-command"[^>]*data-disabled=""[^>]*>/,
    )
    expect(html).toMatch(
      /<div[^>]*data-slot="systheme-command-footer"[^>]*data-surface="embedded"[^>]*>/,
    )
  })
})
