import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ActionBarDemo } from "../../../registry/shadcn/examples/navigation/action-bar-demo"

import {
  ActionBar,
  ActionBarAction,
  ActionBarClear,
  ActionBarContent,
  ActionBarCount,
  ActionBarGroup,
  ActionBarInput,
  ActionBarLink,
  ActionBarSeparator,
  useActionBarActions,
  useActionBarOpen,
} from "@/components/ui/shadcn-extended/action-bar"

interface RegistryManifest {
  readonly name: string
  readonly type: string
  readonly dependencies?: readonly string[]
  readonly registryDependencies?: readonly string[]
  readonly files?: ReadonlyArray<{
    readonly path: string
    readonly type: string
    readonly target?: string
  }>
  readonly categories?: readonly string[]
  readonly meta?: {
    readonly base?: string
    readonly tier?: number
  }
}

function readManifest(relativePath: string): RegistryManifest {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), relativePath), "utf8"),
  ) as RegistryManifest
}

describe("ActionBar unit contracts", () => {
  it("declares exact manifest metadata and zero overlay-shell dependencies for action-bar", () => {
    const manifest = readManifest(
      "registry/shadcn/ui/navigation/action-bar.manifest.json",
    )

    expect(manifest.name).toBe("action-bar")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.meta).toEqual({ base: "base", tier: 1 })
    expect(manifest.dependencies).toEqual(["@base-ui/react", "cn"])
    expect(manifest.dependencies).not.toContain("class-variance-authority")
    expect(manifest.dependencies).not.toContain("lucide-react")
    expect(manifest.files).toEqual([
      {
        path: "registry/shadcn/ui/navigation/action-bar.tsx",
        type: "registry:ui",
        target: "@ui/shadcn-extended/action-bar.tsx",
      },
    ])
    expect(manifest.registryDependencies).toEqual([
      "badge",
      "button",
      "input",
      "Jbmanllr/shadcn-extended/keyboard-shortcut-store",
      "Jbmanllr/shadcn-extended/react-utils",
      "Jbmanllr/shadcn-extended/use-virtual-keyboard",
    ])
    for (const forbidden of [
      "drawer",
      "sheet",
      "dropdown-menu",
      "Jbmanllr/shadcn-extended/drawer-surface",
      "Jbmanllr/shadcn-extended/sheet-surface",
      "Jbmanllr/shadcn-extended/menu-list",
      "Jbmanllr/shadcn-extended/adaptive",
    ]) {
      expect(manifest.registryDependencies).not.toContain(forbidden)
    }
  })

  it("keeps action-bar.tsx free of overlay shells, cva, matchMedia, data-testid, and impure top-level calls", () => {
    const source = readFileSync(
      resolve(process.cwd(), "registry/shadcn/ui/navigation/action-bar.tsx"),
      "utf8",
    )

    expect(source).not.toMatch(/sheet-surface|drawer-surface/)
    expect(source).not.toMatch(/class-variance-authority|\bcva\s*\(/)
    expect(source).not.toMatch(
      /\b(?:Drawer|Sheet|DropdownMenu|MenuList|Adaptive)\b/,
    )
    expect(source).not.toMatch(/\bmatchMedia\b/)
    expect(source).not.toContain("data-testid")
    expect(source).not.toContain(".displayName")
    expect(source).not.toContain("as never")
    expect(source).not.toContain("transition-all")

    // Every top-level createContext(...) and Object.freeze(...) must carry /*#__PURE__*/
    const createContextMatches = source.match(/createContext\s*[<(]/g) ?? []
    const pureCreateContextMatches =
      source.match(/\/\*#__PURE__\*\/\s*createContext\s*[<(]/g) ?? []
    expect(createContextMatches.length).toBeGreaterThan(0)
    expect(pureCreateContextMatches).toHaveLength(createContextMatches.length)

    const freezeMatches = source.match(/Object\.freeze\s*\(/g) ?? []
    const pureFreezeMatches =
      source.match(/\/\*#__PURE__\*\/\s*Object\.freeze\s*\(/g) ?? []
    expect(freezeMatches.length).toBeGreaterThan(0)
    expect(pureFreezeMatches).toHaveLength(freezeMatches.length)
  })

  it("renders deterministic SSR output for closed, open, position, anchor, orientation, and subparts", () => {
    const closedHtml = renderToString(
      <ActionBar>
        <ActionBarContent>
          <ActionBarCount count={0}>0 selected</ActionBarCount>
          <ActionBarClear />
        </ActionBarContent>
      </ActionBar>,
    )
    const closedHtmlRepeat = renderToString(
      <ActionBar>
        <ActionBarContent>
          <ActionBarCount count={0}>0 selected</ActionBarCount>
          <ActionBarClear />
        </ActionBarContent>
      </ActionBar>,
    )

    expect(closedHtml).toBe(closedHtmlRepeat)
    expect(closedHtml).toContain('data-slot="action-bar-content"')
    expect(closedHtml).toContain('data-closed=""')
    expect(closedHtml).not.toContain('data-open=""')
    expect(closedHtml).toContain('data-position="bottom"')
    expect(closedHtml).toContain('data-anchor="center"')
    expect(closedHtml).toContain('aria-hidden="true"')
    expect(closedHtml).toContain('data-slot="action-bar-live-region"')
    expect(closedHtml).toContain('role="status"')

    const openHtml = renderToString(
      <ActionBar defaultOpen position="top" anchor="end" orientation="vertical">
        <ActionBarContent
          aria-label="Bulk edit toolbar"
          render={<section data-custom-bar="true" />}
        >
          <ActionBarCount count={3}>3 selected</ActionBarCount>
          <ActionBarSeparator />
          <ActionBarGroup>
            <ActionBarAction>Archive</ActionBarAction>
            <ActionBarLink href="#export">Export</ActionBarLink>
            <ActionBarInput aria-label="Filter tag" placeholder="Add tag" />
          </ActionBarGroup>
          <ActionBarClear />
        </ActionBarContent>
      </ActionBar>,
    )

    expect(openHtml).toContain('data-open=""')
    expect(openHtml).not.toContain('data-closed=""')
    expect(openHtml).toContain('data-position="top"')
    expect(openHtml).toContain('data-anchor="end"')
    expect(openHtml).toContain('data-orientation="vertical"')
    expect(openHtml).toContain('data-custom-bar="true"')
    expect(openHtml).toContain('aria-label="Bulk edit toolbar"')
    expect(openHtml).toContain('data-slot="action-bar-count"')
    expect(openHtml).toContain('data-slot="action-bar-separator"')
    expect(openHtml).toContain('data-slot="action-bar-group"')
    expect(openHtml).toContain('data-slot="action-bar-action"')
    expect(openHtml).toContain('data-slot="action-bar-link"')
    expect(openHtml).toContain('data-slot="action-bar-input"')
    expect(openHtml).toContain('data-slot="action-bar-clear"')
    expect(openHtml).toContain('aria-label="Clear selection"')
  })

  it("suppresses the screen-reader live region when announcements={false}", () => {
    const html = renderToString(
      <ActionBar open announcements={false}>
        <ActionBarContent>
          <ActionBarCount count={2}>2 selected</ActionBarCount>
        </ActionBarContent>
      </ActionBar>,
    )

    expect(html).not.toContain('data-slot="action-bar-live-region"')
    expect(html).not.toContain('role="status"')
  })

  it("exposes open state via useActionBarOpen and throws clear context guard errors outside <ActionBar>", () => {
    let observedOpen: boolean | undefined
    function OpenProbe() {
      observedOpen = useActionBarOpen()
      return null
    }
    renderToString(
      <ActionBar defaultOpen>
        <OpenProbe />
      </ActionBar>,
    )
    expect(observedOpen).toBe(true)

    function ActionsProbe() {
      useActionBarActions()
      return null
    }

    expect(() => renderToString(<OpenProbe />)).toThrow(
      /useActionBarOpen must be used within <ActionBar>/,
    )
    expect(() => renderToString(<ActionsProbe />)).toThrow(
      /useActionBarActions must be used within <ActionBar>/,
    )
    expect(() =>
      renderToString(
        <ActionBarContent>
          <span>Orphan</span>
        </ActionBarContent>,
      ),
    ).toThrow(/ActionBarContent must be used within <ActionBar>/)
    expect(() => renderToString(<ActionBarCount count={1} />)).toThrow(
      /ActionBarCount must be used within <ActionBar>/,
    )
    expect(() => renderToString(<ActionBarClear />)).toThrow(
      /ActionBarClear must be used within <ActionBar>/,
    )
  })

  it("declares exact manifest dependencies for action-bar-demo and renders demo SSR cleanly", () => {
    const demoManifest = readManifest(
      "registry/shadcn/examples/navigation/action-bar-demo.manifest.json",
    )

    expect(demoManifest.name).toBe("action-bar-demo")
    expect(demoManifest.type).toBe("registry:component")
    expect(demoManifest.dependencies).toEqual(["lucide-react"])
    expect(demoManifest.registryDependencies).toEqual(
      expect.arrayContaining([
        "badge",
        "button",
        "checkbox",
        "drawer",
        "dropdown-menu",
        "Jbmanllr/shadcn-extended/action-bar",
        "Jbmanllr/shadcn-extended/adaptive",
        "Jbmanllr/shadcn-extended/menu-list",
        "Jbmanllr/shadcn-extended/use-adaptive-overlay",
      ]),
    )

    const demoHtml = renderToString(<ActionBarDemo />)
    expect(demoHtml).toContain('aria-label="Action bar interactive demo"')
    expect(demoHtml).toContain("<h4")
    expect(demoHtml).not.toContain("<main")
    expect(demoHtml).not.toContain("<h1")
    expect(demoHtml).toContain("Q4 Launch Plan")
  })
})
