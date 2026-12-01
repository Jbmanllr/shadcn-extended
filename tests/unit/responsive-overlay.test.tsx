import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  ResponsiveOverlayProvider,
  hasAccessibleDialogName,
  hasVerticalDrawerInTable,
  resolveDrawerSnapPoints,
  resolveSurfaceModal,
  useResponsiveOverlay,
  useResponsiveOverlayController,
} from "@/components/ui/responsive-overlay"
import { compileResponsiveTable } from "@/lib/responsive-engine"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("resolveSurfaceModal", () => {
  const popoverDefaults = {
    popover: false,
    drawer: true,
    sheet: true,
  } as const

  it("returns surface defaults when modal prop is undefined", () => {
    expect(resolveSurfaceModal(undefined, "popover", popoverDefaults)).toBe(
      false,
    )
    expect(resolveSurfaceModal(undefined, "drawer", popoverDefaults)).toBe(true)
    expect(resolveSurfaceModal(undefined, "sheet", popoverDefaults)).toBe(true)
    expect(resolveSurfaceModal(undefined, "dialog", true)).toBe(true)
  })

  it("applies scalar boolean and trap-focus overrides across all Surfaces", () => {
    expect(resolveSurfaceModal(false, "drawer", popoverDefaults)).toBe(false)
    expect(resolveSurfaceModal(true, "popover", popoverDefaults)).toBe(true)
    expect(resolveSurfaceModal("trap-focus", "sheet", popoverDefaults)).toBe(
      "trap-focus",
    )
  })

  it("applies per-Surface map entries and falls back to defaults for omitted Surfaces", () => {
    const map = { popover: "trap-focus", drawer: false } as const
    expect(resolveSurfaceModal(map, "popover", popoverDefaults)).toBe(
      "trap-focus",
    )
    expect(resolveSurfaceModal(map, "drawer", popoverDefaults)).toBe(false)
    expect(resolveSurfaceModal(map, "sheet", popoverDefaults)).toBe(true)
  })
})

describe("resolveDrawerSnapPoints vertical-only guard", () => {
  const onSnapPointChange = vi.fn()
  const snapConfig = {
    snapPoints: [0.4, 1],
    snapPoint: 0.4,
    defaultSnapPoint: 0.4,
    onSnapPointChange,
    snapToSequentialPoints: true,
  }

  it("forwards snapPoints* when resolved Surface is a vertical Drawer (bottom or top)", () => {
    const compiled = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      {
        base: { surface: "drawer", edge: "bottom" },
        sm: { surface: "drawer", edge: "top" },
        md: "dialog",
      },
      "dialog",
    )

    expect(hasVerticalDrawerInTable(compiled)).toBe(true)

    const bottomResult = resolveDrawerSnapPoints(
      snapConfig,
      compiled.table.base,
      compiled,
    )
    expect(bottomResult.shouldWarnNoVerticalDrawer).toBe(false)
    expect(bottomResult.snapPointsProps).toEqual(snapConfig)

    const topResult = resolveDrawerSnapPoints(
      snapConfig,
      compiled.table.sm,
      compiled,
    )
    expect(topResult.shouldWarnNoVerticalDrawer).toBe(false)
    expect(topResult.snapPointsProps).toEqual(snapConfig)
  })

  it("strips snapPoints* to undefined on horizontal Drawer edges without warning when another Breakpoint is vertical", () => {
    const compiled = compileResponsiveTable<"sheet" | "drawer">(
      {
        base: { surface: "drawer", edge: "bottom" },
        md: { surface: "drawer", edge: "right" },
      },
      "sheet",
    )

    const rightResult = resolveDrawerSnapPoints(
      snapConfig,
      compiled.table.md,
      compiled,
    )
    expect(rightResult.hasVerticalDrawerBreakpoint).toBe(true)
    expect(rightResult.shouldWarnNoVerticalDrawer).toBe(false)
    expect(rightResult.snapPointsProps).toEqual({
      snapPoints: undefined,
      snapPoint: undefined,
      defaultSnapPoint: undefined,
      onSnapPointChange: undefined,
      snapToSequentialPoints: undefined,
    })
  })

  it("strips snapPoints* and flags a warning strictly when NO configured Breakpoint resolves to a vertical Drawer edge", () => {
    const horizontalOnly = compileResponsiveTable<"sheet" | "drawer">(
      {
        base: { surface: "drawer", edge: "left" },
        md: { surface: "drawer", edge: "right" },
      },
      "sheet",
    )

    const result = resolveDrawerSnapPoints(
      snapConfig,
      horizontalOnly.table.base,
      horizontalOnly,
    )
    expect(result.hasVerticalDrawerBreakpoint).toBe(false)
    expect(result.shouldWarnNoVerticalDrawer).toBe(true)
    expect(result.snapPointsProps.snapPoints).toBeUndefined()
    expect(result.snapPointsProps.defaultSnapPoint).toBeUndefined()
    expect(result.snapPointsProps.onSnapPointChange).toBeUndefined()
    expect(result.snapPointsProps.snapToSequentialPoints).toBeUndefined()

    // Non-drawer-only config (responsive="base" -> dialog everywhere) also warns when snapPoints passed
    const dialogOnly = compileResponsiveTable("base", "dialog")
    const dialogResult = resolveDrawerSnapPoints(
      snapConfig,
      dialogOnly.table.base,
      dialogOnly,
    )
    expect(dialogResult.hasVerticalDrawerBreakpoint).toBe(false)
    expect(dialogResult.shouldWarnNoVerticalDrawer).toBe(true)

    // Empty or omitted snapPoints never warns even on horizontal-only drawers
    const noSnapResult = resolveDrawerSnapPoints(
      undefined,
      horizontalOnly.table.base,
      horizontalOnly,
    )
    expect(noSnapResult.shouldWarnNoVerticalDrawer).toBe(false)
  })
})

describe("hasAccessibleDialogName", () => {
  it("accepts non-empty aria-label or aria-labelledby and rejects empty or missing attributes", () => {
    const createStubElement = (attrs: Record<string, string | null>) =>
      ({
        getAttribute: (name: string) => attrs[name] ?? null,
      }) as unknown as Element

    expect(
      hasAccessibleDialogName(createStubElement({ "aria-label": "Settings" })),
    ).toBe(true)
    expect(
      hasAccessibleDialogName(
        createStubElement({ "aria-labelledby": "dialog-title-1" }),
      ),
    ).toBe(true)
    expect(
      hasAccessibleDialogName(createStubElement({ "aria-label": "   " })),
    ).toBe(false)
    expect(
      hasAccessibleDialogName(createStubElement({ "aria-labelledby": "" })),
    ).toBe(false)
    expect(hasAccessibleDialogName(createStubElement({}))).toBe(false)
  })
})

function SsrConsumerProbe() {
  const { state } = useResponsiveOverlay<"dialog" | "drawer" | "sheet">()
  return (
    <div
      data-surface={state.surface}
      data-open={String(state.open)}
      data-modal={String(state.modal)}
    />
  )
}

function SsrOverlayProbe({ useHandle }: { readonly useHandle?: boolean }) {
  const handle = useHandle
    ? createResponsiveOverlayHandle<{ readonly label: string }>()
    : undefined
  const controller = useResponsiveOverlayController({
    responsive: "md",
    nativeSurface: "dialog",
    defaultModal: true,
    handle,
  })

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SsrConsumerProbe />
    </ResponsiveOverlayProvider>
  )
}

describe("useResponsiveOverlayController SSR", () => {
  it("renders deterministically on the server with and without a handle", () => {
    const withoutHandle = renderToString(<SsrOverlayProbe />)
    expect(withoutHandle).toContain('data-surface="dialog"')
    expect(withoutHandle).toContain('data-open="false"')
    expect(withoutHandle).toContain('data-modal="true"')

    const withHandle = renderToString(<SsrOverlayProbe useHandle />)
    expect(withHandle).toContain('data-surface="dialog"')
    expect(withHandle).toContain('data-open="false"')
  })
})
