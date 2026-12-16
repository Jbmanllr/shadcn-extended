import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import * as CommandPanelModule from "@/components/ui/shadcn-extended/command-panel"
import {
  CommandPanel,
  CommandPanelCollection,
  CommandPanelEmpty,
  CommandPanelFooter,
  CommandPanelGroup,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
  CommandPanelLoading,
  CommandPanelSeparator,
  CommandPanelShortcut,
  useCommandActions,
  useCommandFilteredItems,
  useCommandMeta,
  useCommandPanel,
  type CommandPanelContextValue,
  type CommandPanelMeta,
  type CommandPanelStableActions,
} from "@/components/ui/shadcn-extended/command-panel"
import {
  createCommandVisibilityStore,
  stringifyCommandItem,
} from "@/components/ui/shadcn-extended/command-panel-core"
import { CommandPanelDemo } from "../../../registry/shadcn/examples/pickers/command-panel-demo"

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

    store.setItem("i1", "g1", false)
    store.flush()
    expect(store.getIsGroupEmpty("g1")).toBe(true)
    expect(store.getIsGroupEmpty("g2")).toBe(false)
    expect(store.getIsListEmpty()).toBe(false)

    store.setItem("i2", "g2", false)
    store.flush()
    expect(store.getIsGroupEmpty("g2")).toBe(true)
    expect(store.getIsListEmpty()).toBe(true)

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

describe("CommandPanel embedded core SSR, isolation, and virtualization", () => {
  it("keeps embedded command-panel free of overlay, dialog, engine, shortcut, and breadcrumb dependencies and exports", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/shadcn/ui/pickers/command-panel.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly registryDependencies: readonly string[]
      readonly files: readonly { readonly target?: string }[]
    }

    const forbiddenDeps = [
      "responsive-engine",
      "use-input-capability",
      "keyboard-shortcut-store",
      "breadcrumb",
      "button",
      "dialog",
      "drawer",
      "sheet",
      "command",
      "picker-value-utils",
      "selection-commit",
      "selection-commit-core",
    ]
    for (const dep of manifest.registryDependencies) {
      const normalized = dep.replace(/^Jbmanllr\/shadcn-extended\//, "")
      expect(
        forbiddenDeps,
        `command-panel must not depend on "${dep}"`,
      ).not.toContain(normalized)
    }
    expect(manifest.files.map((file) => file.target)).toEqual([
      "@ui/shadcn-extended/command-panel-core.tsx",
      "@ui/shadcn-extended/command-panel.tsx",
    ])
  })

  it("renders embedded CommandPanel cleanly on the server with Empty/Loading outside listbox and InputGroupInput", () => {
    const html = renderToString(
      <CommandPanel defaultValue="">
        <CommandPanelInput placeholder="Search commands..." />
        <CommandPanelList>
          <CommandPanelGroup heading="Suggestions">
            <CommandPanelItem value="calendar" keywords={["date"]}>
              Calendar
              <CommandPanelShortcut>⌘C</CommandPanelShortcut>
            </CommandPanelItem>
            <CommandPanelItem value="billing" disabled>
              Billing
            </CommandPanelItem>
          </CommandPanelGroup>
          <CommandPanelSeparator />
          <CommandPanelGroup heading="Settings">
            <CommandPanelItem value="profile">Profile</CommandPanelItem>
          </CommandPanelGroup>
        </CommandPanelList>
        <CommandPanelEmpty>No results found.</CommandPanelEmpty>
        <CommandPanelLoading>Loading commands...</CommandPanelLoading>
        <CommandPanelFooter>
          <span>Use arrows to navigate</span>
        </CommandPanelFooter>
      </CommandPanel>,
    )

    expect(html).toContain('data-slot="command-panel"')
    expect(html).toContain('data-slot="input-group-control"')
    expect(html).toContain('data-picker-zone="header"')
    expect(html).toContain('data-picker-zone="body"')
    expect(html).toContain('data-picker-zone="footer"')
    expect(html).toContain('role="combobox"')
    expect(html).toContain('role="listbox"')
    expect(html).toContain('role="group"')
    expect(html).toContain('role="option"')
    expect(html).toContain('data-slot="command-panel-empty"')
    expect(html).toContain('data-slot="command-panel-loading"')
    expect(html).toContain('data-slot="command-panel-shortcut"')
    expect(html).toContain('data-slot="command-panel-footer"')
    expect(html).toContain("[@media(any-hover:none)]:hidden")
    expect(html).toContain("[content-visibility:auto]")
    expect(html).toContain("[contain-intrinsic-size:auto_44px]")
    expect(html).toContain('aria-hidden="true"')

    const emptyElMatch = html.match(
      /<div[^>]*data-slot="command-panel-empty"[^>]*>/,
    )
    expect(emptyElMatch?.[0]).toBeDefined()
    expect(emptyElMatch?.[0]).not.toContain("empty:hidden")
    expect(emptyElMatch?.[0]).toContain("empty:h-0")
    expect(emptyElMatch?.[0]).toContain("empty:overflow-hidden")
    expect(emptyElMatch?.[0]).toContain("empty:p-0")
    expect(html).not.toContain('data-empty=""')

    const listboxStart = html.indexOf('role="listbox"')
    const emptyStart = html.indexOf('data-slot="command-panel-empty"')
    const loadingStart = html.indexOf('data-slot="command-panel-loading"')
    expect(listboxStart).toBeGreaterThan(-1)
    expect(emptyStart).toBeGreaterThan(listboxStart)
    expect(loadingStart).toBeGreaterThan(emptyStart)
  })

  it("invokes onValueChange before mutating uncontrolled search and skips state updates when eventDetails.cancel() is called", () => {
    let capturedCtx: CommandPanelContextValue | null = null
    const onValueChange = vi.fn(
      (_next: string, details: { cancel: () => void }) => {
        details.cancel()
      },
    )

    function ContextProbe() {
      capturedCtx = useCommandPanel()
      return null
    }

    renderToString(
      <CommandPanel defaultValue="initial" onValueChange={onValueChange}>
        <ContextProbe />
      </CommandPanel>,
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

  it("exposes CommandPanelActionsContext with resetScroll and setSearch and keeps visibilityStore off public useCommandMeta", () => {
    const capturedActions: CommandPanelStableActions[] = []
    const capturedMeta: CommandPanelMeta[] = []
    const capturedContext: CommandPanelContextValue[] = []

    function ContextProbes() {
      capturedActions.push(useCommandActions())
      capturedMeta.push(useCommandMeta())
      capturedContext.push(useCommandPanel())
      return null
    }

    renderToString(
      <CommandPanel onValueChange={() => {}}>
        <ContextProbes />
      </CommandPanel>,
    )

    expect(capturedActions).toHaveLength(1)
    expect(capturedMeta).toHaveLength(1)
    expect(capturedContext).toHaveLength(1)

    const actions = capturedActions[0]!
    const meta = capturedMeta[0]!
    const ctx = capturedContext[0]!

    expect(Object.keys(actions).sort()).toEqual(["resetScroll", "setSearch"])
    expect("closeDialog" in actions).toBe(false)
    expect(typeof actions.setSearch).toBe("function")
    expect(typeof actions.resetScroll).toBe("function")
    expect(ctx.actions.setSearch).toBe(actions.setSearch)
    expect(ctx.actions.resetScroll).toBe(actions.resetScroll)

    expect(Object.keys(meta).sort()).toEqual([
      "hasItemsProp",
      "inputRef",
      "listRef",
    ])
    expect("visibilityStore" in meta).toBe(false)
    expect("surface" in meta).toBe(false)
    expect("isDialog" in meta).toBe(false)
    expect(ctx.meta).toBe(meta)
    expect("visibilityStore" in ctx.meta).toBe(false)

    expect(Object.keys(ctx.state).sort()).toEqual([
      "search",
      "shouldFilter",
      "virtualized",
    ])
    expect("isCoarse" in ctx.state).toBe(false)
  })

  it("disables content-visibility:auto when virtualized is true", () => {
    const html = renderToString(
      <CommandPanel virtualized shouldFilter={false}>
        <CommandPanelInput placeholder="Search..." />
        <CommandPanelList>
          <CommandPanelItem value="alpha">Alpha</CommandPanelItem>
        </CommandPanelList>
      </CommandPanel>,
    )

    expect(html).toContain('data-virtualized=""')
    expect(html).not.toContain("[content-visibility:auto]")
    expect(html).not.toContain("[contain-intrinsic-size:auto_44px]")
  })

  it("supports generic items/filteredItems/itemToStringValue, CommandPanelCollection, useCommandFilteredItems, and avoids empty deadlock when virtualized", () => {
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
      <CommandPanel<CommandAction>
        virtualized
        items={actions}
        itemToStringValue={(item) => item.label}
        defaultValue="log"
      >
        <CommandPanelInput placeholder="Search..." />
        <FilteredProbe />
        <CommandPanelList>
          <div style={{ height: 120 }} />
        </CommandPanelList>
        <CommandPanelEmpty>No actions.</CommandPanelEmpty>
      </CommandPanel>,
    )

    expect(observedFiltered).toEqual([{ id: "logs", label: "Inspect Logs" }])
    expect(virtualPreMeasureHtml).toContain('data-virtualized=""')
    expect(virtualPreMeasureHtml).not.toContain('data-empty=""')
    expect(virtualPreMeasureHtml).not.toContain("No actions.")

    const collectionHtml = renderToString(
      <CommandPanel<CommandAction>
        virtualized
        items={actions}
        itemToStringValue={(item) => item.label}
      >
        <CommandPanelInput placeholder="Search..." />
        <CommandPanelList>
          <CommandPanelCollection>
            {(item: CommandAction, index: number) => (
              <CommandPanelItem<CommandAction>
                key={item.id}
                value={item}
                index={index}
              >
                {item.label}
              </CommandPanelItem>
            )}
          </CommandPanelCollection>
        </CommandPanelList>
      </CommandPanel>,
    )
    expect(collectionHtml).toContain("Deploy Production")
    expect(collectionHtml).toContain("Inspect Logs")

    const emptyItemsHtml = renderToString(
      <CommandPanel<CommandAction>
        virtualized
        items={actions}
        filteredItems={[]}
        itemToStringValue={(item) => item.label}
      >
        <CommandPanelInput placeholder="Search..." />
        <CommandPanelList>
          <div />
        </CommandPanelList>
        <CommandPanelEmpty>No matching commands.</CommandPanelEmpty>
      </CommandPanel>,
    )
    expect(emptyItemsHtml).toContain('data-empty=""')
    expect(emptyItemsHtml).toContain("No matching commands.")
  })

  it("renders stock Separator with role=presentation, Autocomplete.Status for Empty/Loading, and embedded CommandPanelDemo cleanly", () => {
    const html = renderToString(
      <CommandPanel>
        <CommandPanelInput placeholder="Search..." />
        <CommandPanelList>
          <CommandPanelGroup heading="A">
            <CommandPanelItem value="one">One</CommandPanelItem>
          </CommandPanelGroup>
          <CommandPanelSeparator />
        </CommandPanelList>
        <CommandPanelEmpty>Nothing found</CommandPanelEmpty>
        <CommandPanelLoading label="Fetching results">
          Loading...
        </CommandPanelLoading>
      </CommandPanel>,
    )

    const sepTag =
      html.match(/<div[^>]*data-slot="command-panel-separator"[^>]*>/)?.[0] ??
      ""
    expect(sepTag).toContain('role="presentation"')
    expect(sepTag).toContain('aria-hidden="true"')
    expect(sepTag).not.toContain('role="separator"')

    const loadingTag =
      html.match(/<div[^>]*data-slot="command-panel-loading"[^>]*>/)?.[0] ?? ""
    expect(loadingTag).toContain('role="status"')
    expect(loadingTag).toContain('aria-live="polite"')
    expect(loadingTag).toContain('aria-busy="true"')
    expect(loadingTag).toContain('aria-label="Fetching results"')

    const demoHtml = renderToString(<CommandPanelDemo />)
    expect(demoHtml).toContain('data-slot="command-panel"')
    expect(demoHtml).toContain("Quick Actions")
    const shortcutTag =
      demoHtml.match(
        /<kbd[^>]*data-slot="command-panel-shortcut"[^>]*>/,
      )?.[0] ?? ""
    expect(shortcutTag).toContain('dir="ltr"')
    expect(shortcutTag).toContain("[unicode-bidi:isolate]")
    expect(shortcutTag).toMatch(/\bms-auto\b/)
    expect(shortcutTag).not.toMatch(/\bml-auto\b/)
  })

  it("cascades Drawer/Sheet CSS custom properties to 44px rows without dead data-surface attributes and preserves shortcut isolation", () => {
    const html = renderToString(
      <CommandPanel>
        <CommandPanelInput
          placeholder="Search…"
          aria-activedescendant={undefined}
        />
        <CommandPanelList>
          <CommandPanelItem value="alpha">
            Alpha
            <CommandPanelShortcut>⌘A</CommandPanelShortcut>
          </CommandPanelItem>
        </CommandPanelList>
      </CommandPanel>,
    )

    expect(html).toContain("rounded-(--command-inset,var(--radius-xl))")
    expect(html).toContain(
      "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--command-inset:0px]",
    )
    expect(html).toContain(
      "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--command-background:transparent]",
    )
    expect(html).toContain(
      "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--command-target:2.75rem]",
    )
    expect(html).toContain("min-h-(--command-target)")
    expect(html).toContain("any-pointer-coarse:min-h-11")
    expect(html).not.toContain("data-surface=")
    expect(html).not.toContain("data-[surface=drawer]:min-h-11")
    expect(html).not.toContain("data-[surface=sheet]:min-h-11")
    expect(html).toMatch(
      /<kbd[^>]*data-slot="command-panel-shortcut"[^>]*dir="ltr"/,
    )
    expect(html).toContain("[unicode-bidi:isolate]")
  })

  it("exports useCommandActions and useCommandMeta while omitting retired overlay bridge exports", () => {
    expect(typeof CommandPanelModule.useCommandActions).toBe("function")
    expect(typeof CommandPanelModule.useCommandMeta).toBe("function")
    expect("CommandPanelBody" in CommandPanelModule).toBe(false)
    expect("useCommandSearch" in CommandPanelModule).toBe(false)
  })

  it("supports function-form style and element/function render on determinate CommandPanelLoading (astra:F1)", () => {
    const fnHtml = renderToString(
      <CommandPanel>
        <CommandPanelLoading
          progress={65}
          label="Indexing workspace"
          style={() => ({ opacity: 0.75 })}
          render={(props) => <section {...props} data-custom="fn-render" />}
        >
          Indexing 65%
        </CommandPanelLoading>
      </CommandPanel>,
    )

    expect(fnHtml).toMatch(
      /<section[^>]*data-slot="command-panel-loading"[^>]*>/,
    )
    expect(fnHtml).toContain('role="progressbar"')
    expect(fnHtml).toContain('aria-valuenow="65"')
    expect(fnHtml).toContain('aria-valuemin="0"')
    expect(fnHtml).toContain('aria-valuemax="100"')
    expect(fnHtml).toContain('aria-label="Indexing workspace"')
    expect(fnHtml).toContain('data-custom="fn-render"')
    expect(fnHtml).toContain("opacity:0.75")

    const elHtml = renderToString(
      <CommandPanel>
        <CommandPanelLoading
          progress={42}
          render={<output data-custom="el-render" />}
        >
          42%
        </CommandPanelLoading>
      </CommandPanel>,
    )

    expect(elHtml).toMatch(
      /<output[^>]*data-slot="command-panel-loading"[^>]*>/,
    )
    expect(elHtml).toContain('role="progressbar"')
    expect(elHtml).toContain('aria-valuenow="42"')
    expect(elHtml).toContain('data-custom="el-render"')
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
      <CommandPanel<KeywordCommand>
        items={items}
        itemToStringValue={(item) => item.label}
        defaultValue="ship"
      >
        <CommandPanelInput placeholder="Search…" />
        <CommandPanelList>
          {(item: KeywordCommand) => (
            <CommandPanelItem<KeywordCommand> key={item.id} value={item}>
              {item.label}
            </CommandPanelItem>
          )}
        </CommandPanelList>
        <CommandPanelEmpty>No matches.</CommandPanelEmpty>
      </CommandPanel>,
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
            <CommandPanelItem<KeywordCommand> key={item.id} value={item}>
              {item.label}
            </CommandPanelItem>
          ))}
        </>
      )
    }

    const hookHtml = renderToString(
      <CommandPanel<KeywordCommand>
        items={items}
        itemToStringValue={(item) => item.label}
        defaultValue="ship"
      >
        <CommandPanelInput placeholder="Search…" />
        <CommandPanelList>
          <FilteredList />
        </CommandPanelList>
        <CommandPanelEmpty>No matches.</CommandPanelEmpty>
      </CommandPanel>,
    )

    expect(hookHtml).toContain("Deploy Production")
    expect(hookHtml).not.toContain("Manage Billing")
    expect(hookHtml).not.toContain('data-empty=""')
  })

  it("stamps data-disabled on disabled CommandPanel root and footer zone/touch classes on CommandPanelFooter (astra:F33)", () => {
    const html = renderToString(
      <CommandPanel disabled>
        <CommandPanelInput placeholder="Search…" />
        <CommandPanelList>
          <CommandPanelItem value="one">One</CommandPanelItem>
        </CommandPanelList>
        <CommandPanelFooter>Keyboard hints</CommandPanelFooter>
      </CommandPanel>,
    )

    expect(html).toMatch(
      /<div[^>]*data-slot="command-panel"[^>]*data-disabled=""[^>]*>/,
    )
    const footerTag =
      html.match(/<div[^>]*data-slot="command-panel-footer"[^>]*>/)?.[0] ?? ""
    expect(footerTag).toContain('data-picker-zone="footer"')
    expect(footerTag).toContain("[@media(any-hover:none)]:hidden")
    expect(html).not.toContain("data-surface=")
  })

  it("stringifies labeled, value-bearing, inherited, primitive, and nullish items cleanly via stringifyCommandItem", () => {
    expect(stringifyCommandItem({ label: "France" })).toBe("France")
    expect(stringifyCommandItem({ label: "" })).toBe("")
    expect(stringifyCommandItem({ label: 0 })).toBe("0")
    expect(stringifyCommandItem({ label: null, value: "fr" })).toBe("fr")
    expect(stringifyCommandItem({ label: undefined, value: "fr" })).toBe("fr")
    expect(stringifyCommandItem({ label: null })).toBe("[object Object]")
    expect(stringifyCommandItem({ label: undefined })).toBe("[object Object]")

    expect(stringifyCommandItem({ value: "fr" })).toBe("fr")
    expect(stringifyCommandItem({ value: null })).toBe("null")
    expect(stringifyCommandItem({ value: undefined })).toBe("undefined")
    expect(stringifyCommandItem({})).toBe("[object Object]")

    const inheritedLabel = Object.create({ label: "Inherited Label" }) as object
    const inheritedValue = Object.create({ value: "inherited-val" }) as object
    expect(stringifyCommandItem(inheritedLabel)).toBe("Inherited Label")
    expect(stringifyCommandItem(inheritedValue)).toBe("inherited-val")

    expect(stringifyCommandItem("France")).toBe("France")
    expect(stringifyCommandItem(42)).toBe("42")
    expect(stringifyCommandItem(null)).toBe("")
    expect(stringifyCommandItem(undefined)).toBe("")
    expect(
      stringifyCommandItem({ id: "x", label: "Ignored" }, (item) => item.id),
    ).toBe("x")
    expect(
      stringifyCommandItem(null as { readonly id: string } | null, () => "no"),
    ).toBe("")
  })

  it("distinguishes grouped item arrays from flat objects with non-array items fields in CommandPanel", () => {
    const emptyGroupHtml = renderToString(
      <CommandPanel items={[{ items: [] }]}>
        <CommandPanelInput placeholder="Search…" />
        <CommandPanelList>
          <div />
        </CommandPanelList>
        <CommandPanelEmpty>No grouped items.</CommandPanelEmpty>
      </CommandPanel>,
    )
    expect(emptyGroupHtml).toContain('data-empty=""')
    expect(emptyGroupHtml).toContain("No grouped items.")

    const labeledGroupHtml = renderToString(
      <CommandPanel
        items={[
          { value: "G1", items: ["alpha", "beta"] },
          { value: "grp", items: ["gamma"] },
        ]}
        defaultValue="beta"
      >
        <CommandPanelInput placeholder="Search…" />
        <CommandPanelList>
          {(group: {
            readonly value: string
            readonly items: readonly string[]
          }) => (
            <CommandPanelGroup
              key={group.value}
              heading={group.value}
              items={group.items}
            >
              <CommandPanelCollection>
                {(item: string) => (
                  <CommandPanelItem key={item} value={item}>
                    {item}
                  </CommandPanelItem>
                )}
              </CommandPanelCollection>
            </CommandPanelGroup>
          )}
        </CommandPanelList>
        <CommandPanelEmpty>No grouped items.</CommandPanelEmpty>
      </CommandPanel>,
    )
    expect(labeledGroupHtml).not.toContain('data-empty=""')
    expect(labeledGroupHtml).toContain("beta")
    expect(labeledGroupHtml).not.toContain("alpha")
    expect(labeledGroupHtml).not.toContain("gamma")

    const nonArrayItemsPropHtml = renderToString(
      <CommandPanel<{ readonly items?: unknown; readonly label?: string }>
        items={[
          { items: "not-an-array", label: "String items field" },
          { items: null, label: "Null items field" },
          {},
        ]}
      >
        <CommandPanelInput placeholder="Search…" />
        <CommandPanelList>
          <CommandPanelCollection>
            {(
              item: { readonly items?: unknown; readonly label?: string },
              index: number,
            ) => (
              <CommandPanelItem key={index} value={item}>
                {item.label ?? "Plain object"}
              </CommandPanelItem>
            )}
          </CommandPanelCollection>
        </CommandPanelList>
        <CommandPanelEmpty>No flat items.</CommandPanelEmpty>
      </CommandPanel>,
    )
    expect(nonArrayItemsPropHtml).not.toContain('data-empty=""')
    expect(nonArrayItemsPropHtml).toContain("String items field")
    expect(nonArrayItemsPropHtml).toContain("Null items field")
    expect(nonArrayItemsPropHtml).toContain("Plain object")

    const primitiveFlatHtml = renderToString(
      <CommandPanel items={["group", "single"]}>
        <CommandPanelInput placeholder="Search…" />
        <CommandPanelList>
          <CommandPanelCollection>
            {(item: string) => (
              <CommandPanelItem key={item} value={item}>
                {item}
              </CommandPanelItem>
            )}
          </CommandPanelCollection>
        </CommandPanelList>
        <CommandPanelEmpty>No flat items.</CommandPanelEmpty>
      </CommandPanel>,
    )
    expect(primitiveFlatHtml).not.toContain('data-empty=""')
    expect(primitiveFlatHtml).toContain("group")
    expect(primitiveFlatHtml).toContain("single")
  })
})
