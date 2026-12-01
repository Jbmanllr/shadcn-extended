import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  ActionSheetCheckboxItem,
  ActionSheetDrilldownProvider,
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ResponsiveMenuProvider,
  interceptActionSheetEscapeDismiss,
  useResponsiveMenu,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
)

function createMockOverlayContext(
  overrides?: Partial<
    ResponsiveOverlayContextValue<"drawer" | "sheet">["state"]
  >,
): ResponsiveOverlayContextValue<"drawer" | "sheet"> {
  return {
    state: {
      resolved: {
        surface: "drawer",
        edge: "bottom",
        swipeDirection: "down",
      },
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
      open: true,
      modal: true,
      payload: undefined,
      activeTriggerId: null,
      openedWithoutTrigger: false,
      ...overrides,
    },
    actions: {
      setOpen: vi.fn(),
      close: vi.fn(),
      onOpenChange: vi.fn(),
      setTriggerElement: vi.fn(),
    },
    meta: {
      triggerRef: { current: null },
      handle: undefined,
      resolveFinalFocus: () => true,
    },
  }
}

function createFakeDetails(
  reason: string,
): ResponsiveOverlayChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: new Event("keydown"),
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function MenuContextProbe() {
  const { state } = useResponsiveMenu()
  return (
    <output
      data-surface={state.surface}
      data-edge={state.edge ?? "none"}
      data-open={String(state.open)}
      data-submenu={String(state.isSubmenu)}
    />
  )
}

describe("responsive-action-sheet unit contract", () => {
  it("layers ResponsiveMenuContext over ResponsiveOverlayContext and supports nested submenu overrides", () => {
    const overlayCtx = createMockOverlayContext({
      surface: "sheet",
      edge: "right",
      open: true,
    })

    const html = renderToString(
      <ResponsiveOverlayProvider value={overlayCtx}>
        <ResponsiveMenuProvider>
          <MenuContextProbe />
          <ResponsiveMenuProvider isSubmenu>
            <MenuContextProbe />
          </ResponsiveMenuProvider>
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>,
    )

    expect(html).toContain(
      'data-surface="sheet" data-edge="right" data-open="true" data-submenu="false"',
    )
    expect(html).toContain(
      'data-surface="sheet" data-edge="right" data-open="true" data-submenu="true"',
    )
  })

  it("renders Action Sheet primitives SSR-safely with ARIA roles, Shortcut null on Drawer, and Shortcut CSS hide on Sheet", () => {
    const drawerHtml = renderToString(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <ActionSheetList aria-label="Drawer actions">
          <ActionSheetGroup>
            <ActionSheetLabel>Actions</ActionSheetLabel>
            <ActionSheetItem>
              Open
              <ActionSheetShortcut>⌘O</ActionSheetShortcut>
            </ActionSheetItem>
            <ActionSheetItem variant="destructive" inset disabled>
              Delete
            </ActionSheetItem>
            <ActionSheetCheckboxItem defaultChecked>
              Show toolbar
            </ActionSheetCheckboxItem>
          </ActionSheetGroup>
          <ActionSheetSeparator />
          <ActionSheetRadioGroup defaultValue="compact">
            <ActionSheetRadioItem value="compact">Compact</ActionSheetRadioItem>
            <ActionSheetRadioItem value="comfortable">
              Comfortable
            </ActionSheetRadioItem>
          </ActionSheetRadioGroup>
        </ActionSheetList>
      </ResponsiveMenuProvider>,
    )

    expect(drawerHtml).toContain('role="menu"')
    expect(drawerHtml).toContain('role="group"')
    expect(drawerHtml).toContain('role="menuitem"')
    expect(drawerHtml).toContain('role="menuitemcheckbox"')
    expect(drawerHtml).toContain('aria-checked="true"')
    expect(drawerHtml).toContain('role="menuitemradio"')
    expect(drawerHtml).toContain('role="separator"')
    expect(drawerHtml).toContain('data-variant="destructive"')
    expect(drawerHtml).toContain("min-h-11")
    // Drawer omits ActionSheetShortcut completely
    expect(drawerHtml).not.toContain("⌘O")

    const sheetHtml = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <ActionSheetDrilldownProvider>
          <ActionSheetList aria-label="Sheet actions">
            <ActionSheetItem>
              Open
              <ActionSheetShortcut>⌘O</ActionSheetShortcut>
            </ActionSheetItem>
            <ActionSheetSub id="more">
              <ActionSheetSubTrigger>More</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem>Nested</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetList>
        </ActionSheetDrilldownProvider>
      </ResponsiveMenuProvider>,
    )

    expect(sheetHtml).toContain("⌘O")
    expect(sheetHtml).toContain("[@media(any-hover:none)]:hidden")
  })

  it("intercepts escape-key and close-watcher dismissals via details.cancel() only when drill-down depth > 0", () => {
    let depth = 2
    const pop = vi.fn(() => {
      if (depth > 0) {
        depth -= 1
        return true
      }
      return false
    })
    const onOpenChange = vi.fn()

    // escape-key at depth 2 -> canceled and popped once
    const escDetails = createFakeDetails("escape-key")
    expect(
      interceptActionSheetEscapeDismiss(false, escDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(true)
    expect(escDetails.isCanceled).toBe(true)
    expect(pop).toHaveBeenCalledTimes(1)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(depth).toBe(1)

    // close-watcher at depth 1 -> canceled and popped to 0
    const cwDetails = createFakeDetails("close-watcher")
    expect(
      interceptActionSheetEscapeDismiss(false, cwDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(true)
    expect(cwDetails.isCanceled).toBe(true)
    expect(pop).toHaveBeenCalledTimes(2)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(depth).toBe(0)

    // escape-key at depth 0 -> NOT canceled, forwarded to onOpenChange
    const rootEscDetails = createFakeDetails("escape-key")
    expect(
      interceptActionSheetEscapeDismiss(false, rootEscDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(false)
    expect(rootEscDetails.isCanceled).toBe(false)
    expect(onOpenChange).toHaveBeenCalledWith(false, rootEscDetails)

    // outside-press at depth 1 -> NOT intercepted, closes entire Sheet
    depth = 1
    const outsideDetails = createFakeDetails("outside-press")
    expect(
      interceptActionSheetEscapeDismiss(false, outsideDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(false)
    expect(outsideDetails.isCanceled).toBe(false)
    expect(onOpenChange).toHaveBeenCalledWith(false, outsideDetails)
  })

  it("declares exact manifest dependencies and imports zero @base-ui/react/menu or motion/react", () => {
    const manifestPath = path.join(
      rootDir,
      "registry",
      "base",
      "ui",
      "responsive-action-sheet.manifest.json",
    )
    const sourcePath = path.join(
      rootDir,
      "registry",
      "base",
      "ui",
      "responsive-action-sheet.tsx",
    )

    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      name: string
      type: string
      dependencies: string[]
      registryDependencies: string[]
    }

    expect(manifest.name).toBe("responsive-action-sheet")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.dependencies).toEqual(
      expect.arrayContaining(["@base-ui/react", "cn", "lucide-react"]),
    )
    expect(manifest.dependencies).not.toContain("motion/react")
    expect(manifest.dependencies).not.toContain("motion")
    expect(manifest.registryDependencies).toEqual(
      expect.arrayContaining([
        "drawer",
        "sheet",
        "Jbmanllr/shadcn-extended/responsive-overlay",
      ]),
    )

    const source = fs.readFileSync(sourcePath, "utf8")
    expect(source).not.toMatch(/["']@base-ui\/react\/menu["']/)
    expect(source).not.toMatch(/["']motion(\/react)?["']/)
  })
})
