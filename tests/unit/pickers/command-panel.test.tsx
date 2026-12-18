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
import * as CommandPanelCoreModule from "@/components/ui/shadcn-extended/command-panel-core"
import { CommandPanelDemo } from "../../../registry/shadcn/examples/pickers/command-panel-demo"

describe("CommandPanel SSR pre-commit visibility and sealed seam", () => {
  it("reports non-empty and non-loading prior to commit during SSR even when zero declarative items match", () => {
    const html = renderToString(
      <CommandPanel defaultValue="zzz-no-match">
        <CommandPanelInput placeholder="Search commands..." />
        <CommandPanelList>
          <CommandPanelGroup heading="Suggestions">
            <CommandPanelItem value="calendar">Calendar</CommandPanelItem>
          </CommandPanelGroup>
          <CommandPanelSeparator />
          <CommandPanelGroup heading="Settings">
            <CommandPanelItem value="profile">Profile</CommandPanelItem>
          </CommandPanelGroup>
        </CommandPanelList>
        <CommandPanelEmpty>No results found.</CommandPanelEmpty>
        <CommandPanelLoading>Loading commands...</CommandPanelLoading>
      </CommandPanel>,
    )

    // Pre-commit SSR snapshot stays hydration-safe: non-empty list/groups,
    // hidden empty copy, and non-busy listbox before client effects run.
    expect(html).not.toContain('data-empty=""')
    expect(html).not.toContain("No results found.")
    expect(html).not.toMatch(
      /<div[^>]*data-slot="command-panel-group"[^>]*\shidden(?:=""|(?=\s|>))/,
    )
    expect(html).not.toMatch(
      /<div[^>]*data-slot="command-panel-separator"[^>]*\shidden(?:=""|(?=\s|>))/,
    )
    expect(html).not.toMatch(
      /<div[^>]*data-slot="command-panel-list"[^>]*aria-busy="true"/,
    )
    // Declarative non-matching items themselves are still filtered out during render.
    expect(html).not.toContain("Calendar")
    expect(html).not.toContain("Profile")
  })

  it("seals visibility store, item stringifiers, and raw bridge internals inside command-panel-core", () => {
    const forbiddenCoreExports = [
      "createCommandVisibilityStore",
      "stringifyCommandItem",
      "extractCommandItemKeywords",
      "useCommandFilter",
      "useCommandItemsEmptyState",
      "useCommandInternal",
      "useOptionalCommandInternal",
    ] as const

    for (const symbol of forbiddenCoreExports) {
      expect(
        symbol in CommandPanelCoreModule,
        `command-panel-core must keep "${symbol}" private`,
      ).toBe(false)
    }

    const forbiddenPublicExports = [
      ...forbiddenCoreExports,
      "useCommandIsListEmpty",
      "useCommandListState",
      "useCommandList",
      "useCommandLoadingRegistration",
      "useCommandIsGroupEmpty",
      "useCommandItem",
    ] as const

    for (const symbol of forbiddenPublicExports) {
      expect(
        symbol in CommandPanelModule,
        `command-panel must not expose internal symbol "${symbol}"`,
      ).toBe(false)
    }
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

  it("filters labeled, value-bearing, inherited, primitive, nullish, and custom-stringified items through CommandPanel", () => {
    const filterItemsThroughPanel = <ItemValue,>(
      items: readonly ItemValue[],
      search: string,
      itemToStringValue?: (item: ItemValue) => string,
    ): readonly ItemValue[] => {
      let observed: readonly ItemValue[] = []
      function Probe() {
        observed = useCommandFilteredItems<ItemValue>()
        return null
      }
      renderToString(
        <CommandPanel<ItemValue>
          items={items}
          defaultValue={search}
          itemToStringValue={itemToStringValue}
        >
          <Probe />
        </CommandPanel>,
      )
      return observed
    }

    const filterDeclarativeThroughPanel = <ItemValue,>(
      entries: readonly { readonly id: string; readonly value: ItemValue }[],
      search: string,
      itemToStringValue?: (item: ItemValue) => string,
    ): string =>
      renderToString(
        <CommandPanel<ItemValue>
          defaultValue={search}
          itemToStringValue={itemToStringValue}
        >
          <CommandPanelList>
            {entries.map((entry) => (
              <CommandPanelItem<ItemValue> key={entry.id} value={entry.value}>
                {`item:${entry.id}`}
              </CommandPanelItem>
            ))}
          </CommandPanelList>
        </CommandPanel>,
      )

    const labeledFrance = { label: "France" }
    const emptyLabel = { label: "" }
    const zeroLabel = { label: 0 }
    const nullLabelWithValue = { label: null, value: "fr" }
    const undefinedLabelWithValue = { label: undefined, value: "fr" }
    const nullLabelOnly = { label: null }
    const undefinedLabelOnly = { label: undefined }
    const valueOnly = { value: "fr" }
    const nullValue = { value: null }
    const undefinedValue = { value: undefined }
    const plainObject = {}
    const inheritedLabel = Object.create({ label: "Inherited Label" }) as object
    const inheritedValue = Object.create({ value: "inherited-val" }) as object

    const mixedItems: readonly unknown[] = [
      labeledFrance,
      emptyLabel,
      zeroLabel,
      nullLabelWithValue,
      undefinedLabelWithValue,
      nullLabelOnly,
      undefinedLabelOnly,
      valueOnly,
      nullValue,
      undefinedValue,
      plainObject,
      inheritedLabel,
      inheritedValue,
      "France",
      42,
      null,
      undefined,
    ]

    expect(filterItemsThroughPanel(mixedItems, "france")).toEqual([
      labeledFrance,
      "France",
    ])
    expect(filterItemsThroughPanel(mixedItems, "0")).toEqual([zeroLabel])
    expect(filterItemsThroughPanel(mixedItems, "fr")).toEqual([
      labeledFrance,
      nullLabelWithValue,
      undefinedLabelWithValue,
      valueOnly,
      "France",
    ])
    expect(filterItemsThroughPanel(mixedItems, "null")).toEqual([nullValue])
    expect(filterItemsThroughPanel(mixedItems, "undefined")).toEqual([
      undefinedValue,
    ])
    expect(filterItemsThroughPanel(mixedItems, "object")).toEqual([
      nullLabelOnly,
      undefinedLabelOnly,
      plainObject,
    ])
    expect(filterItemsThroughPanel(mixedItems, "inherited label")).toEqual([
      inheritedLabel,
    ])
    expect(filterItemsThroughPanel(mixedItems, "inherited-val")).toEqual([
      inheritedValue,
    ])
    expect(filterItemsThroughPanel(mixedItems, "42")).toEqual([42])

    // Empty label stringifies to "" rather than falling back to "[object Object]" or matching non-empty queries.
    expect(filterItemsThroughPanel([emptyLabel], "object")).toEqual([])
    expect(filterItemsThroughPanel([null, undefined], "null")).toEqual([])
    expect(filterItemsThroughPanel([null, undefined], "undefined")).toEqual([])

    // Custom itemToStringValue overrides label/value and is never invoked for nullish items.
    const customStringify = vi.fn((item: { readonly id: string } | null) =>
      item === null ? "no" : item.id,
    )
    const customEntry = { id: "x", label: "Ignored" }
    expect(
      filterItemsThroughPanel([customEntry, null], "x", customStringify),
    ).toEqual([customEntry])
    expect(
      filterItemsThroughPanel([customEntry, null], "ignored", customStringify),
    ).toEqual([])
    expect(
      filterItemsThroughPanel([customEntry, null], "no", customStringify),
    ).toEqual([])
    expect(customStringify).not.toHaveBeenCalledWith(null)

    // Declarative CommandPanelItem filtering applies the exact same stringification rules.
    const declarativeNullHtml = filterDeclarativeThroughPanel<unknown>(
      [
        { id: "null-item", value: null },
        { id: "null-value", value: { value: null } },
        { id: "inherited-label", value: inheritedLabel },
        { id: "zero-label", value: zeroLabel },
      ],
      "null",
    )
    expect(declarativeNullHtml).toContain("item:null-value")
    expect(declarativeNullHtml).not.toContain("item:null-item")
    expect(declarativeNullHtml).not.toContain("item:inherited-label")

    const declarativeZeroHtml = filterDeclarativeThroughPanel<unknown>(
      [
        { id: "zero-label", value: zeroLabel },
        { id: "empty-label", value: emptyLabel },
      ],
      "0",
    )
    expect(declarativeZeroHtml).toContain("item:zero-label")
    expect(declarativeZeroHtml).not.toContain("item:empty-label")

    const declarativeCustomSpy = vi.fn(
      (item: { readonly id: string } | null) =>
        item === null ? "no" : item.id,
    )
    const declarativeCustomHtml = filterDeclarativeThroughPanel(
      [
        { id: "null-item", value: null },
        { id: "custom-item", value: customEntry },
      ],
      "no",
      declarativeCustomSpy,
    )
    expect(declarativeCustomHtml).not.toContain("item:null-item")
    expect(declarativeCustomHtml).not.toContain("item:custom-item")
    expect(declarativeCustomSpy).not.toHaveBeenCalledWith(null)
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
            {(item: { readonly items?: unknown; readonly label?: string }) => (
              <CommandPanelItem key={item.label ?? "plain-object"} value={item}>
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
