import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveSheetDemo } from "../../../registry/base/examples/overlays/responsive-sheet-demo"
import {
  ResponsiveSheet,
  ResponsiveSheetBody,
  ResponsiveSheetClose,
  ResponsiveSheetContent,
  ResponsiveSheetDescription,
  ResponsiveSheetFooter,
  ResponsiveSheetHeader,
  ResponsiveSheetTitle,
  ResponsiveSheetTrigger,
  type ResponsiveSheetContentProps,
  type ResponsiveSheetProps,
} from "@/components/ui/responsive-sheet"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

interface RegistryManifest {
  readonly name: string
  readonly type: string
  readonly dependencies: readonly string[]
  readonly registryDependencies: readonly string[]
  readonly files: ReadonlyArray<{
    readonly path: string
    readonly type: string
  }>
}

function readManifest(relativePath: string): RegistryManifest {
  return JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8"),
  ) as RegistryManifest
}

describe("ResponsiveSheet SSR, manifests, and type contracts", () => {
  it("declares exact registryDependencies and dependencies for responsive-sheet and responsive-sheet-demo", () => {
    const sheetManifest = readManifest(
      "registry/base/ui/overlays/responsive-sheet.manifest.json",
    )
    expect(sheetManifest.name).toBe("responsive-sheet")
    expect(sheetManifest.type).toBe("registry:ui")
    expect(sheetManifest.dependencies).toEqual(["@base-ui/react", "cn"])
    expect(sheetManifest.dependencies).not.toContain("lucide-react")
    expect(sheetManifest.registryDependencies).toEqual([
      "sheet",
      "drawer",
      "button",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-engine",
    ])
    expect(sheetManifest.files).toEqual([
      {
        path: "registry/base/ui/overlays/responsive-sheet.tsx",
        type: "registry:ui",
        target: "@ui/responsive-sheet.tsx",
      },
    ])

    const demoManifest = readManifest(
      "registry/base/examples/overlays/responsive-sheet-demo.manifest.json",
    )
    expect(demoManifest.name).toBe("responsive-sheet-demo")
    expect(demoManifest.type).toBe("registry:component")
    expect(demoManifest.registryDependencies).toEqual([
      "button",
      "field",
      "input",
      "Jbmanllr/shadcn-extended/responsive-sheet",
    ])
    expect(demoManifest.files).toEqual([
      {
        path: "registry/base/examples/overlays/responsive-sheet-demo.tsx",
        type: "registry:component",
      },
    ])
  })

  it("exports all 9 composable parts and resolves default responsive='md' deterministically to right Sheet on SSR", () => {
    const tree = (
      <ResponsiveSheet>
        <ResponsiveSheetTrigger>Open sheet</ResponsiveSheetTrigger>
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Filters</ResponsiveSheetTitle>
            <ResponsiveSheetDescription>
              Refine results.
            </ResponsiveSheetDescription>
          </ResponsiveSheetHeader>
          <ResponsiveSheetBody>Body content</ResponsiveSheetBody>
          <ResponsiveSheetFooter>
            <ResponsiveSheetClose>Done</ResponsiveSheetClose>
          </ResponsiveSheetFooter>
        </ResponsiveSheetContent>
      </ResponsiveSheet>
    )

    const firstPass = renderToString(tree)
    const secondPass = renderToString(tree)

    expect(firstPass).toBe(secondPass)
    expect(firstPass).toContain('data-slot="sheet-trigger"')
    expect(firstPass).toContain('data-surface="sheet"')
    expect(firstPass).toContain('data-edge="right"')
    expect(firstPass).toContain("Open sheet")
    expect(firstPass).not.toContain('data-slot="drawer-trigger"')
  })

  it("renders Drawer trigger on SSR when responsive resolves to Drawer at ssrBreakpoint", () => {
    const html = renderToString(
      <ResponsiveSheet
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "drawer", edge: "right" },
        }}
      >
        <ResponsiveSheetTrigger>Open drawer</ResponsiveSheetTrigger>
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Drawer title</ResponsiveSheetTitle>
          </ResponsiveSheetHeader>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )

    expect(html).toContain('data-slot="drawer-trigger"')
    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="right"')
    expect(html).toContain("Open drawer")
    expect(html).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders deterministically on SSR with a detached createResponsiveOverlayHandle", () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()

    const html = renderToString(
      <div>
        <ResponsiveSheetTrigger
          handle={handle}
          id="detached-1"
          payload={{ label: "Row 1" }}
        >
          Inspect Row 1
        </ResponsiveSheetTrigger>
        <ResponsiveSheet handle={handle}>
          {({ payload }) => (
            <ResponsiveSheetContent>
              <ResponsiveSheetHeader>
                <ResponsiveSheetTitle>
                  {payload?.label ?? "Details"}
                </ResponsiveSheetTitle>
              </ResponsiveSheetHeader>
            </ResponsiveSheetContent>
          )}
        </ResponsiveSheet>
      </div>,
    )

    expect(html).toContain('data-slot="sheet-trigger"')
    expect(html).toContain('id="detached-1"')
    expect(html).toContain("Inspect Row 1")
  })

  it("renders the runnable ResponsiveSheetDemo deterministically on SSR", () => {
    const first = renderToString(<ResponsiveSheetDemo />)
    const second = renderToString(<ResponsiveSheetDemo />)
    expect(first).toBe(second)
    expect(first).toContain('data-slot="sheet-trigger"')
    expect(first).toContain("Edit profile")
  })

  it("enforces 2-way surface union, omits side from Content, and restricts showCloseButton to scalar boolean", () => {
    const validResponsive: ResponsiveSheetProps["responsive"] = {
      base: { surface: "drawer", edge: "bottom" },
      md: { surface: "sheet", edge: "left" },
    }
    expect(validResponsive).toBeDefined()

    const invalidSurface: ResponsiveSheetProps["responsive"] = {
      // @ts-expect-error "dialog" is not in the 2-way ResponsiveSheetSurface union
      md: "dialog",
    }
    expect(invalidSurface).toBeDefined()

    const invalidContentProps: ResponsiveSheetContentProps = {
      // @ts-expect-error side is intentionally omitted from ResponsiveSheetContent
      side: "left",
    }
    expect(invalidContentProps).toBeDefined()

    const invalidShowCloseButton: ResponsiveSheetContentProps = {
      // @ts-expect-error showCloseButton is scalar boolean on ResponsiveSheetContent
      showCloseButton: { sheet: true, drawer: false },
    }
    expect(invalidShowCloseButton).toBeDefined()

    const rootSymmetryProps: ResponsiveSheetProps = {
      actionsRef: { current: null },
      defaultTriggerId: "trigger-1",
      drawerProps: { showSwipeHandle: true, disablePointerDismissal: true },
      sheetProps: { disablePointerDismissal: true },
    }
    expect(rootSymmetryProps.defaultTriggerId).toBe("trigger-1")

    const contentWithCustomCloseIcon: ResponsiveSheetContentProps = {
      showCloseButton: true,
      closeIcon: <span aria-hidden="true">×</span>,
    }
    expect(contentWithCustomCloseIcon.closeIcon).toBeDefined()

    const invalidDrawerProp: ResponsiveSheetProps["drawerProps"] = {
      // @ts-expect-error onOpenChangeComplete belongs on ResponsiveSheet root, not drawerProps
      onOpenChangeComplete: () => {},
    }
    expect(invalidDrawerProp).toBeDefined()

    const invalidSheetProp: ResponsiveSheetProps["sheetProps"] = {
      // @ts-expect-error onOpenChangeComplete belongs on ResponsiveSheet root, not sheetProps
      onOpenChangeComplete: () => {},
    }
    expect(invalidSheetProp).toBeDefined()
  })

  it("imports zero icon libraries in responsive-sheet.tsx", () => {
    const source = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "registry/base/ui/overlays/responsive-sheet.tsx",
      ),
      "utf8",
    )
    expect(source).not.toContain("lucide-react")
    expect(source).toContain("ResponsiveSheetContentShell")
  })
})
