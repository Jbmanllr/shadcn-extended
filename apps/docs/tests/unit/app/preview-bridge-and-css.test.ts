import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it, vi } from "vitest"

import {
  measureUsableStageWidth,
  parsePreviewSyncMessage,
  PREVIEW_SYNC_MESSAGE_TYPE,
  readPreviewSyncEvent,
} from "../../../src/lib/preview-protocol"
import {
  createPreviewStore,
  readDomSurfaceState,
  shouldApplyPreviewDocumentSync,
  SSR_PREVIEW_STATE,
} from "../../../src/routes/preview.$demo"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const docsRoot = path.resolve(currentDir, "../../..")

describe("astra:F4 — preview postMessage handshake recovery & event.source validation", () => {
  it("supports ping on PreviewSyncMessage and enforces expectedSource === window.parent in readPreviewSyncEvent", () => {
    const origin = "https://docs.systheme.dev"
    const parentWindow = { name: "parent" }
    const rogueWindow = { name: "rogue" }

    expect(
      parsePreviewSyncMessage({
        type: PREVIEW_SYNC_MESSAGE_TYPE,
        style: "vega",
        ping: true,
      }),
    ).toEqual({
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      style: "vega",
      ping: true,
    })

    expect(
      parsePreviewSyncMessage({
        type: PREVIEW_SYNC_MESSAGE_TYPE,
        ping: "yes",
      }),
    ).toBeNull()

    // Rejects same-origin messages whose event.source !== expectedSource (e.g. sibling iframe)
    expect(
      readPreviewSyncEvent(
        {
          origin,
          source: rogueWindow,
          data: { type: PREVIEW_SYNC_MESSAGE_TYPE, style: "lyra", ping: true },
        },
        origin,
        parentWindow,
      ),
    ).toBeNull()

    // Accepts messages from window.parent with matching origin
    expect(
      readPreviewSyncEvent(
        {
          origin,
          source: parentWindow,
          data: { type: PREVIEW_SYNC_MESSAGE_TYPE, style: "lyra", ping: true },
        },
        origin,
        parentWindow,
      ),
    ).toEqual({
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      style: "lyra",
      ping: true,
    })
  })

  it("initiates host-side sync recovery on mount and iframe onLoad, and checks window.parent in preview route", () => {
    const componentPreviewSrc = fs.readFileSync(
      path.join(docsRoot, "src/components/component-preview.tsx"),
      "utf8",
    )
    const previewRouteSrc = fs.readFileSync(
      path.join(docsRoot, "src/routes/preview.$demo.tsx"),
      "utf8",
    )

    expect(componentPreviewSrc).toContain("onLoad=")
    expect(componentPreviewSrc).toContain("ping: true")
    expect(previewRouteSrc).toContain("window.parent")
  })
})

describe("astra:F5 — readDomSurfaceState prioritizes open portaled overlays and expanded triggers", () => {
  type FakeEl = {
    readonly attrs: Record<string, string>
    getAttribute: (name: string) => string | null
    hasAttribute: (name: string) => boolean
  }

  function fakeEl(attrs: Record<string, string>): FakeEl {
    return {
      attrs,
      getAttribute: (name) =>
        Object.hasOwn(attrs, name) ? attrs[name]! : null,
      hasAttribute: (name) => Object.hasOwn(attrs, name),
    }
  }

  it("reports a secondary open portaled AlertDialog instead of the first passive Sheet trigger", () => {
    const firstPassiveTrigger = fakeEl({
      "data-surface": "sheet",
      "data-edge": "right",
    })
    const expandedSecondTrigger = fakeEl({
      "data-surface": "alert-dialog",
      "aria-expanded": "true",
    })
    const openPortaledAlertDialog = fakeEl({
      role: "alertdialog",
      "data-surface": "alert-dialog",
      "data-open": "",
    })

    const root = {
      querySelector: (selector: string) => {
        if (selector === "[data-surface]") return firstPassiveTrigger
        return null
      },
      querySelectorAll: (selector: string) => {
        if (selector.includes("aria-expanded")) return [expandedSecondTrigger]
        return [firstPassiveTrigger, expandedSecondTrigger]
      },
    } as unknown as HTMLDivElement

    const docWithOpenPortal = {
      body: {
        querySelectorAll: (selector: string) => {
          if (selector.includes("data-open")) return [openPortaledAlertDialog]
          return []
        },
      },
    } as unknown as Document

    expect(readDomSurfaceState(root, docWithOpenPortal)).toEqual({
      surface: "alert-dialog",
    })

    // When no portal is open, an expanded trigger still takes precedence over first passive trigger
    const docNoPortal = {
      body: {
        querySelectorAll: () => [],
      },
    } as unknown as Document
    expect(readDomSurfaceState(root, docNoPortal)).toEqual({
      surface: "alert-dialog",
    })

    // When nothing is open or expanded, falls back to first passive [data-surface] inside root
    const passiveRoot = {
      querySelector: (selector: string) =>
        selector === "[data-surface]" ? firstPassiveTrigger : null,
      querySelectorAll: () => [],
    } as unknown as HTMLDivElement
    expect(readDomSurfaceState(passiveRoot, docNoPortal)).toEqual({
      surface: "sheet",
      edge: "right",
    })
  })
})

describe("astra:F6 — preview hydration skips writing SSR_PREVIEW_STATE before client snapshot syncs", () => {
  it("guards DOM sync effect against initial SSR_PREVIEW_STATE hydration flush", () => {
    vi.stubGlobal("window", {
      location: {
        pathname: "/preview/systheme-dialog-demo",
        search: "?style=vega&theme=dark",
      },
      localStorage: {
        getItem: () => null,
      },
      matchMedia: () => ({ matches: false }),
    })

    try {
      const store = createPreviewStore()
      // During hydrateRoot passive effect flush, runtime is SSR_PREVIEW_STATE while live snapshot is client state
      expect(shouldApplyPreviewDocumentSync(SSR_PREVIEW_STATE, store)).toBe(
        false,
      )

      // Once React re-renders with store.getSnapshot(), sync runs cleanly with vega/dark
      const clientRuntime = store.getSnapshot()
      expect(clientRuntime.style).toBe("vega")
      expect(clientRuntime.theme).toBe("dark")
      expect(shouldApplyPreviewDocumentSync(clientRuntime, store)).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe("astra:F15 — preview breakpoint telemetry uses responsive-config media queries instead of hardcoded 16px pixels", () => {
  it("resolves iframe telemetry breakpoint via useCompiledBreakpointValue and prefers telemetry.breakpoint on host", () => {
    const previewRouteSrc = fs.readFileSync(
      path.join(docsRoot, "src/routes/preview.$demo.tsx"),
      "utf8",
    )
    const componentPreviewSrc = fs.readFileSync(
      path.join(docsRoot, "src/components/component-preview.tsx"),
      "utf8",
    )

    expect(previewRouteSrc).toContain("useCompiledBreakpointValue")
    expect(previewRouteSrc).not.toContain("resolveBreakpointFromWidth(")
    expect(componentPreviewSrc).toContain(
      "telemetry?.breakpoint ?? resolveBreakpointFromWidth(effectiveWidthPx)",
    )
  })
})

describe("astra:F16 — ComponentPreview measures usable content-box width excluding horizontal padding", () => {
  it("subtracts horizontal padding from clientWidth and prefers ResizeObserver contentBoxSize", () => {
    vi.stubGlobal("getComputedStyle", () => ({
      paddingLeft: "8px",
      paddingRight: "8px",
    }))

    try {
      const stageEl = { clientWidth: 360 } as unknown as HTMLElement
      expect(measureUsableStageWidth(stageEl)).toBe(344)

      // ResizeObserver contentBoxSize is already padding-excluded
      const entryWithContentBox = {
        contentBoxSize: [{ inlineSize: 336.4, blockSize: 480 }],
        contentRect: { width: 336.4, height: 480 },
      } as unknown as ResizeObserverEntry
      expect(measureUsableStageWidth(stageEl, entryWithContentBox)).toBe(336)

      // Falls back to contentRect.width if contentBoxSize is unavailable
      const entryWithContentRect = {
        contentRect: { width: 344, height: 480 },
      } as unknown as ResizeObserverEntry
      expect(measureUsableStageWidth(stageEl, entryWithContentRect)).toBe(344)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe("astra:F17 & neon:F4 — simulated-input.css menubar slots, fine reset, and Selection Commit element targeting", () => {
  it("covers all menubar coarse slots, resets fine native menu min-height, and targets Selection Commit action slots directly", () => {
    const css = fs.readFileSync(
      path.join(docsRoot, "src/styles/simulated-input.css"),
      "utf8",
    )

    // astra:F17 coarse menubar slots
    expect(css).toContain(
      'html[data-simulated-input="coarse"] [data-slot="menubar-checkbox-item"]',
    )
    expect(css).toContain(
      'html[data-simulated-input="coarse"] [data-slot="menubar-radio-item"]',
    )
    expect(css).toContain(
      'html[data-simulated-input="coarse"] [data-slot="menubar-sub-trigger"]',
    )

    // astra:F17 fine min-height reset across dropdown/context/menubar slots
    for (const slot of [
      "dropdown-menu-item",
      "dropdown-menu-checkbox-item",
      "dropdown-menu-radio-item",
      "dropdown-menu-sub-trigger",
      "context-menu-item",
      "context-menu-checkbox-item",
      "context-menu-radio-item",
      "context-menu-sub-trigger",
      "menubar-item",
      "menubar-checkbox-item",
      "menubar-radio-item",
      "menubar-sub-trigger",
      "menubar-trigger",
    ]) {
      expect(css).toContain(
        `html[data-simulated-input="fine"] [data-slot="${slot}"]`,
      )
    }

    // neon:F4 direct Selection Commit action button targeting (coarse & fine, preserving drawer/sheet on fine)
    for (const slot of [
      "selection-commit-apply",
      "selection-commit-cancel",
      "selection-commit-clear",
      "selection-commit-reset",
    ]) {
      expect(css).toContain(`[data-slot="${slot}"]`)
    }
    expect(css).toMatch(
      /html\[data-simulated-input="coarse"\][\s\S]*selection-commit-apply[\s\S]*--selection-commit-action-min:\s*2\.75rem/,
    )
    expect(css).toMatch(
      /html\[data-simulated-input="fine"\][\s\S]*selection-commit-apply[\s\S]*:not\(\[data-surface="drawer"\],\s*\[data-surface="sheet"\]\)[\s\S]*--selection-commit-action-min:\s*auto/,
    )
  })
})
