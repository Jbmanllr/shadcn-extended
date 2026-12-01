import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  ResponsiveCommand,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandLoading,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
  createCommandVisibilityStore,
} from "@/components/ui/responsive-command"

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
)

describe("createCommandVisibilityStore", () => {
  it("reports non-empty prior to commit (SSR/hydration safe) and tracks group, list, and loading visibility in O(1)", () => {
    const store = createCommandVisibilityStore()
    const listener = vi.fn()
    const unsub = store.subscribe(listener)

    // Pre-commit: never hides list or groups during SSR / initial hydration render.
    expect(store.getIsListEmpty()).toBe(false)
    expect(store.getIsGroupEmpty("g1")).toBe(false)
    expect(store.getIsLoading()).toBe(false)

    // Commit with 2 items across 2 groups.
    store.setItem("i1", "g1", true)
    store.setItem("i2", "g2", true)
    store.markCommitted()

    expect(store.getIsListEmpty()).toBe(false)
    expect(store.getIsGroupEmpty("g1")).toBe(false)
    expect(store.getIsGroupEmpty("g2")).toBe(false)

    // Filter out i1: g1 becomes empty, g2 stays visible, list stays non-empty.
    store.setItem("i1", "g1", false)
    expect(store.getIsGroupEmpty("g1")).toBe(true)
    expect(store.getIsGroupEmpty("g2")).toBe(false)
    expect(store.getIsListEmpty()).toBe(false)

    // Filter out i2: both groups and list become empty.
    store.setItem("i2", "g2", false)
    expect(store.getIsGroupEmpty("g2")).toBe(true)
    expect(store.getIsListEmpty()).toBe(true)

    // Loading state tracks active loading indicators independently.
    const unregLoading = store.registerLoading()
    expect(store.getIsLoading()).toBe(true)
    unregLoading()
    expect(store.getIsLoading()).toBe(false)

    // Deleting items cleans up counts and idempotent re-delete does not notify unnecessarily.
    store.setItem("i2", "g2", true)
    expect(store.getIsListEmpty()).toBe(false)
    const callsBeforeDelete = listener.mock.calls.length
    store.deleteItem("i2")
    expect(store.getIsListEmpty()).toBe(true)
    expect(listener.mock.calls.length).toBeGreaterThan(callsBeforeDelete)

    const callsAfterDelete = listener.mock.calls.length
    store.deleteItem("nonexistent")
    expect(listener.mock.calls.length).toBe(callsAfterDelete)

    unsub()
  })
})

describe("ResponsiveCommand SSR and manifest invariants", () => {
  it("renders embedded ResponsiveCommand cleanly on the server with Empty/Loading outside listbox", () => {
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

  it("declares zero-dependency keyboard-shortcut-store and ADR-0007-compliant responsive-command manifests", () => {
    const shortcutManifest = JSON.parse(
      fs.readFileSync(
        path.join(
          rootDir,
          "registry/base/lib/keyboard-shortcut-store.manifest.json",
        ),
        "utf8",
      ),
    ) as {
      name: string
      type: string
      dependencies: string[]
      registryDependencies: string[]
      meta: { base: string; tier: number }
    }

    expect(shortcutManifest.name).toBe("keyboard-shortcut-store")
    expect(shortcutManifest.type).toBe("registry:lib")
    expect(shortcutManifest.dependencies).toEqual([])
    expect(shortcutManifest.registryDependencies).toEqual([])
    expect(shortcutManifest.meta).toEqual({ base: "base", tier: 2 })

    const commandManifest = JSON.parse(
      fs.readFileSync(
        path.join(rootDir, "registry/base/ui/responsive-command.manifest.json"),
        "utf8",
      ),
    ) as {
      name: string
      type: string
      dependencies: string[]
      registryDependencies: string[]
      files: Array<{ path: string; type: string }>
      meta: { base: string; tier: number }
    }

    expect(commandManifest.name).toBe("responsive-command")
    expect(commandManifest.type).toBe("registry:ui")
    expect(commandManifest.meta).toEqual({ base: "base", tier: 2 })
    expect(commandManifest.dependencies).not.toContain("cmdk")
    expect(
      commandManifest.dependencies.some((d) => d.startsWith("@radix-ui/")),
    ).toBe(false)
    expect(commandManifest.registryDependencies).not.toContain("command")
    expect(
      commandManifest.registryDependencies.some((d) =>
        d.includes("selection-commit"),
      ),
    ).toBe(false)
    expect(
      commandManifest.files.some(
        (f) => path.basename(f.path) === "command.tsx",
      ),
    ).toBe(false)
  })
})
