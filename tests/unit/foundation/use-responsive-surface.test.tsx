import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  ResponsiveProvider,
  useResponsiveConfig,
} from "@/components/ui/responsive-provider"
import {
  useHasAnyHover,
  useHasCoarsePointer,
  useInputCapability,
} from "@/hooks/use-input-capability"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import { responsiveConfig } from "@/lib/responsive-config"
import type {
  ResponsiveInput,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

function DialogSurfaceProbe({
  responsive,
}: {
  readonly responsive?: ResponsiveOverlayInput<"dialog">
}) {
  const resolved = useResponsiveSurface(responsive, "dialog")
  const edge = "edge" in resolved ? resolved.edge : "none"
  const swipe = "swipeDirection" in resolved ? resolved.swipeDirection : "none"

  return (
    <output
      data-surface={resolved.surface}
      data-edge={edge}
      data-swipe={swipe}
    />
  )
}

function SheetSurfaceProbe({
  responsive,
}: {
  readonly responsive?: ResponsiveInput<"sheet" | "drawer">
}) {
  const resolved = useResponsiveSurface(responsive, "sheet")
  return <output data-surface={resolved.surface} data-edge={resolved.edge} />
}

function CombinedCapabilityProbe() {
  const surface = useResponsiveSurface<"dialog" | "drawer" | "sheet">(
    undefined,
    "dialog",
  )
  const capability = useInputCapability()
  const hasCoarse = useHasCoarsePointer()
  const hasAnyHover = useHasAnyHover()
  const edge = "edge" in surface ? surface.edge : "none"

  return (
    <output
      data-surface={surface.surface}
      data-edge={edge}
      data-capability={capability}
      data-coarse={String(hasCoarse)}
      data-hover={String(hasAnyHover)}
    />
  )
}

describe("use-responsive-surface and ResponsiveProvider SSR", () => {
  it("renders deterministic SSR snapshots with zero Provider using ssrBreakpoint 'md'", () => {
    const defaultHtml = renderToString(<DialogSurfaceProbe />)
    expect(defaultHtml).toContain('data-surface="dialog"')
    expect(defaultHtml).toContain('data-edge="none"')

    const lgHtml = renderToString(<DialogSurfaceProbe responsive="lg" />)
    expect(lgHtml).toContain('data-surface="drawer"')
    expect(lgHtml).toContain('data-edge="bottom"')
    expect(lgHtml).toContain('data-swipe="down"')

    const baseHtml = renderToString(<DialogSurfaceProbe responsive="base" />)
    expect(baseHtml).toContain('data-surface="dialog"')

    const emptyMapHtml = renderToString(<DialogSurfaceProbe responsive={{}} />)
    expect(emptyMapHtml).toContain('data-surface="drawer"')
    expect(emptyMapHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(<SheetSurfaceProbe responsive="md" />)
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="right"')
  })

  it("merges partial ResponsiveProvider overrides and populates InputCapabilityContext without mutating global config", () => {
    const snapshotBefore = structuredClone(responsiveConfig)

    const html = renderToString(
      <ResponsiveProvider
        defaultResponsive="lg"
        defaultEdge={{ drawer: "top" }}
        ssrBreakpoint="sm"
        inputCapability="coarse"
      >
        <CombinedCapabilityProbe />
        <ResponsiveProvider defaultEdge={{ sheet: "left" }}>
          <DialogSurfaceProbe responsive={{ base: "sheet" }} />
        </ResponsiveProvider>
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="top"')
    expect(html).toContain('data-capability="coarse"')
    expect(html).toContain('data-coarse="true"')
    expect(html).toContain('data-hover="false"')
    expect(html).toContain('data-surface="sheet"')
    expect(html).toContain('data-edge="left"')

    // Global responsiveConfig must remain untouched.
    expect(responsiveConfig).toEqual(snapshotBefore)
  })

  it("supports custom Breakpoints via ResponsiveProvider during SSR", () => {
    const html = renderToString(
      <ResponsiveProvider
        breakpoints={{ xs: "30rem", md: "48rem" } as const}
        defaultResponsive="md"
        ssrBreakpoint="xs"
        defaultEdge={{ drawer: "left", sheet: "right" }}
      >
        <DialogSurfaceProbe />
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="left"')
    expect(html).toContain('data-swipe="left"')
  })

  it("includes 'sheet' in useResponsiveSurface return type when input can be undefined and preserves parent config for structurally equal inline props", () => {
    function ConfigAndSheetProbe() {
      const config = useResponsiveConfig()
      const maybeInput: ResponsiveInput<"dialog"> | undefined = undefined
      const resolved = useResponsiveSurface(maybeInput, "dialog")
      return (
        <output
          data-surface={resolved.surface}
          data-same-config={String(config === responsiveConfig)}
        />
      )
    }

    const html = renderToString(
      <ResponsiveProvider
        breakpoints={{ ...responsiveConfig.breakpoints }}
        defaultResponsive="md"
      >
        <ConfigAndSheetProbe />
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-surface="dialog"')
    // Structurally identical inline breakpoints preserve the default config reference directly.
    expect(html).toContain('data-same-config="true"')
  })

  it("declares exact capability-scoped registry dependencies without coupling to use-input-capability or drawer", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/base/hooks/use-responsive-surface.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly name: string
      readonly type: string
      readonly dependencies: readonly string[]
      readonly registryDependencies: readonly string[]
      readonly files: ReadonlyArray<{
        readonly path: string
        readonly type: string
      }>
    }

    expect(manifest.name).toBe("use-responsive-surface")
    expect(manifest.type).toBe("registry:hook")
    expect(manifest.dependencies).toEqual([])
    expect(manifest.registryDependencies).toEqual([
      "Jbmanllr/shadcn-extended/responsive-engine",
      "Jbmanllr/shadcn-extended/media-query-store",
      "Jbmanllr/shadcn-extended/input-capability-context",
    ])
    expect(manifest.files).toEqual([
      {
        path: "registry/base/lib/responsive-config-context.ts",
        type: "registry:lib",
      },
      {
        path: "registry/base/hooks/use-responsive-surface.ts",
        type: "registry:hook",
      },
      {
        path: "registry/base/ui/foundation/responsive-provider.tsx",
        type: "registry:ui",
        target: "@ui/responsive-provider.tsx",
      },
    ])
  })
})
