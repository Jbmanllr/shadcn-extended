import { StrictMode } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import type { OverlayModalMode } from "@/lib/responsive-engine"

import adaptiveOverlayCssManifest from "../../../../registry/shadcn/styles/adaptive-overlay-css.manifest.json"
import {
  emulateReducedMotion,
  nextFrames,
  resetEmulation,
  supportsCdp,
  waitMs,
} from "../../../setup/browser-helpers"

interface RemovedCssRule {
  readonly parent: CSSStyleSheet | CSSGroupingRule
  readonly index: number
  readonly cssText: string
}

const MANIFEST_STYLE_ATTR = "data-adaptive-overlay-css-manifest-test"

function compileManifestCss(cssObj: Record<string, unknown>): string {
  const blocks: string[] = []
  for (const [key, value] of Object.entries(cssObj)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      continue
    }
    const trimmed = key.trim()
    if (trimmed.startsWith("@")) {
      const inner = compileManifestCss(value as Record<string, unknown>)
      if (inner.length > 0) {
        blocks.push(`${trimmed} {\n${inner}\n}`)
      }
      continue
    }
    const decls: string[] = []
    for (const [prop, propVal] of Object.entries(value)) {
      if (typeof propVal === "string" || typeof propVal === "number") {
        decls.push(`  ${prop}: ${propVal};`)
      }
    }
    if (decls.length > 0) {
      blocks.push(`${trimmed} {\n${decls.join("\n")}\n}`)
    }
  }
  return blocks.join("\n\n")
}

function isMirroredAdaptiveOverlayRule(
  rule: CSSStyleRule,
  inReducedMotionMedia: boolean,
): boolean {
  const sel = rule.selectorText
  if (
    sel.includes("data-adaptive-swapped") ||
    sel.includes("data-non-modal") ||
    sel.includes('data-slot="dialog-close"') ||
    sel.includes('data-slot="sheet-close"')
  ) {
    return true
  }
  if (inReducedMotionMedia && sel.includes('data-slot="dialog-overlay"')) {
    return true
  }
  return false
}

function stripMirroredOverlayRulesFromContainer(
  parent: CSSStyleSheet | CSSGroupingRule,
  inReducedMotionMedia: boolean,
  removed: RemovedCssRule[],
): void {
  const matchingIndices: number[] = []
  const rules = parent.cssRules
  for (let i = 0; i < rules.length; i += 1) {
    const rule = rules[i]
    if (rule instanceof CSSMediaRule) {
      const nextReducedMotion =
        inReducedMotionMedia ||
        /prefers-reduced-motion\s*:\s*reduce/i.test(rule.conditionText)
      stripMirroredOverlayRulesFromContainer(rule, nextReducedMotion, removed)
    } else if (rule instanceof CSSStyleRule) {
      if (isMirroredAdaptiveOverlayRule(rule, inReducedMotionMedia)) {
        matchingIndices.push(i)
      }
    }
  }
  for (let j = matchingIndices.length - 1; j >= 0; j -= 1) {
    const idx = matchingIndices[j]
    const rule = parent.cssRules[idx]
    removed.push({ parent, index: idx, cssText: rule.cssText })
    parent.deleteRule(idx)
  }
}

/**
 * Temporarily removes the mirrored `adaptive-overlay-css` rules from
 * `src/index.css` while preserving Tailwind utilities and `tw-animate-css`
 * animations so tests prove `adaptive-overlay-css.manifest.json` works on its
 * own without relying on `src/index.css` mirrors or `DrawerKeyboardShell`.
 */
function isolateAdaptiveOverlayCssEnvironment(): {
  readonly injectManifestCss: () => HTMLStyleElement
  readonly restore: () => void
} {
  const removed: RemovedCssRule[] = []
  let injectedStyle: HTMLStyleElement | null = null

  for (const sheet of Array.from(document.styleSheets)) {
    const owner = sheet.ownerNode
    if (owner instanceof Element && owner.hasAttribute(MANIFEST_STYLE_ATTR)) {
      continue
    }
    try {
      stripMirroredOverlayRulesFromContainer(sheet, false, removed)
    } catch {
      // Ignore cross-origin sheets if any exist.
    }
  }

  return {
    injectManifestCss() {
      if (injectedStyle !== null) {
        return injectedStyle
      }
      const styleEl = document.createElement("style")
      styleEl.setAttribute(MANIFEST_STYLE_ATTR, "true")
      styleEl.textContent = compileManifestCss(adaptiveOverlayCssManifest.css)
      document.head.appendChild(styleEl)
      injectedStyle = styleEl
      return styleEl
    },
    restore() {
      if (injectedStyle !== null) {
        injectedStyle.remove()
        injectedStyle = null
      }
      // Restore in reverse removal order (ascending index per parent).
      for (let i = removed.length - 1; i >= 0; i -= 1) {
        const entry = removed[i]
        entry.parent.insertRule(entry.cssText, entry.index)
      }
    },
  }
}

interface AdaptiveDialogSheetHarnessProps {
  readonly modal?: OverlayModalMode
  readonly onFreshEnterAnimation?: () => void
  readonly onSwappedEnterAnimation?: () => void
  readonly onBackgroundClick?: () => void
}

function AdaptiveDialogSheetHarness({
  modal = true,
  onFreshEnterAnimation,
  onSwappedEnterAnimation,
  onBackgroundClick,
}: AdaptiveDialogSheetHarnessProps) {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dialog",
    responsive: { base: "sheet", md: "dialog" },
    modal,
  })
  const rootProps = overlay.getRootProps()
  const triggerProps = overlay.getTriggerProps({
    "data-testid": "open-zero-drawer-overlay",
  })
  const contentProps = overlay.getContentProps({
    onAnimationStart: (event: React.AnimationEvent<HTMLElement>) => {
      if (event.currentTarget.hasAttribute("data-open")) {
        if (event.currentTarget.hasAttribute("data-adaptive-swapped")) {
          onSwappedEnterAnimation?.()
        } else {
          onFreshEnterAnimation?.()
        }
      }
    },
  })

  return (
    <div>
      <button
        type="button"
        data-testid="background-action"
        onClick={onBackgroundClick}
      >
        Background action
      </button>
      <Adaptive
        overlay={overlay}
        base={
          <Sheet {...rootProps}>
            <SheetTrigger {...triggerProps}>Open Overlay</SheetTrigger>
            <SheetContent {...contentProps} side={overlay.edge ?? "right"}>
              <SheetHeader>
                <SheetTitle>Zero-Drawer Adaptive Sheet</SheetTitle>
                <SheetDescription>Sheet surface</SheetDescription>
              </SheetHeader>
              <p>Sheet content without DrawerKeyboardShell</p>
            </SheetContent>
          </Sheet>
        }
        md={
          <Dialog {...rootProps}>
            <DialogTrigger {...triggerProps}>Open Overlay</DialogTrigger>
            <DialogContent {...contentProps}>
              <DialogHeader>
                <DialogTitle>Zero-Drawer Adaptive Dialog</DialogTitle>
                <DialogDescription>Dialog surface</DialogDescription>
              </DialogHeader>
              <p>Dialog content without DrawerKeyboardShell</p>
            </DialogContent>
          </Dialog>
        }
      />
    </div>
  )
}

describe("adaptive-overlay-css zero-Drawer (#372)", () => {
  let restoreCss: (() => void) | null = null

  afterEach(async () => {
    restoreCss?.()
    restoreCss = null
    await resetEmulation()
    await page.viewport(1280, 800)
  })

  it("suppresses [data-adaptive-swapped] enter animations on Sheet <-> Dialog Surface Swap", async () => {
    const env = isolateAdaptiveOverlayCssEnvironment()
    restoreCss = env.restore
    env.injectManifestCss()

    let freshEnterAnims = 0
    let swappedEnterAnims = 0

    await page.viewport(1024, 760)
    await render(
      <StrictMode>
        <AdaptiveDialogSheetHarness
          onFreshEnterAnimation={() => {
            freshEnterAnims += 1
          }}
          onSwappedEnterAnimation={() => {
            swappedEnterAnims += 1
          }}
        />
      </StrictMode>,
    )

    // Anti-vacuous baseline: fresh Dialog open runs its normal enter animation.
    await page.getByTestId("open-zero-drawer-overlay").click()
    await expect
      .element(page.getByText("Zero-Drawer Adaptive Dialog"))
      .toBeVisible()
    await expect
      .poll(() => freshEnterAnims, { timeout: 2000 })
      .toBeGreaterThan(0)
    expect(document.querySelector('[data-slot="drawer-popup"]')).toBeNull()

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="dialog-content"]'), {
        timeout: 2000,
      })
      .toBeNull()

    // Open Sheet at mobile width, then live Surface Swap Sheet -> Dialog.
    await page.viewport(400, 760)
    await nextFrames(2)
    await page.getByTestId("open-zero-drawer-overlay").click()
    await expect
      .element(page.getByText("Zero-Drawer Adaptive Sheet"))
      .toBeVisible()

    // Swap Sheet -> Dialog
    await page.viewport(1024, 760)
    await expect
      .element(page.getByText("Zero-Drawer Adaptive Dialog"))
      .toBeVisible()

    const swappedDialog = document.querySelector<HTMLElement>(
      '[data-slot="dialog-content"]',
    )
    expect(swappedDialog).not.toBeNull()
    expect(swappedDialog?.hasAttribute("data-adaptive-swapped")).toBe(true)
    const dialogStyle = getComputedStyle(swappedDialog!)
    expect(dialogStyle.animationName).toBe("none")
    expect(dialogStyle.animationDuration).toBe("0s")
    expect(dialogStyle.transitionDuration).toBe("0s")
    await waitMs(150)
    expect(swappedEnterAnims).toBe(0)

    // Swap back Dialog -> Sheet
    await page.viewport(400, 760)
    await expect
      .element(page.getByText("Zero-Drawer Adaptive Sheet"))
      .toBeVisible()

    const swappedSheet = document.querySelector<HTMLElement>(
      '[data-slot="sheet-content"]',
    )
    expect(swappedSheet).not.toBeNull()
    expect(swappedSheet?.hasAttribute("data-adaptive-swapped")).toBe(true)
    const sheetStyle = getComputedStyle(swappedSheet!)
    expect(sheetStyle.animationName).toBe("none")
    expect(sheetStyle.animationDuration).toBe("0s")
    expect(sheetStyle.transitionDuration).toBe("0s")
    expect(swappedEnterAnims).toBe(0)
  })

  it("hides non-modal Dialog and Sheet backdrops via :has(~ ...[data-non-modal])", async () => {
    const env = isolateAdaptiveOverlayCssEnvironment()
    restoreCss = env.restore

    // Anti-vacuous baseline before injecting adaptive-overlay-css:
    // modal="trap-focus" mounts stock DialogOverlay/SheetOverlay alongside
    // Base UI <FocusGuard> siblings and sets data-non-modal via useAdaptiveOverlay.
    await page.viewport(1024, 760)
    const baselineMount = await render(
      <StrictMode>
        <AdaptiveDialogSheetHarness modal="trap-focus" />
      </StrictMode>,
    )
    try {
      await page.getByTestId("open-zero-drawer-overlay").click()
      await expect
        .element(page.getByText("Zero-Drawer Adaptive Dialog"))
        .toBeVisible()
      const baselineDialogOverlay = document.querySelector<HTMLElement>(
        '[data-slot="dialog-overlay"]',
      )
      expect(baselineDialogOverlay).not.toBeNull()
      expect(getComputedStyle(baselineDialogOverlay!).display).not.toBe("none")

      await page.viewport(400, 760)
      await expect
        .element(page.getByText("Zero-Drawer Adaptive Sheet"))
        .toBeVisible()
      const baselineSheetOverlay = document.querySelector<HTMLElement>(
        '[data-slot="sheet-overlay"]',
      )
      expect(baselineSheetOverlay).not.toBeNull()
      expect(getComputedStyle(baselineSheetOverlay!).display).not.toBe("none")
    } finally {
      await baselineMount.unmount()
    }

    // Now inject ONLY the CSS compiled from adaptive-overlay-css.manifest.json.
    env.injectManifestCss()
    await nextFrames(2)

    for (const modalMode of ["trap-focus", false] as const) {
      let backgroundClicks = 0

      // 1. Non-modal Dialog (desktop)
      await page.viewport(1024, 760)
      const dialogMount = await render(
        <StrictMode>
          <AdaptiveDialogSheetHarness
            modal={modalMode}
            onBackgroundClick={() => {
              backgroundClicks += 1
            }}
          />
        </StrictMode>,
      )
      try {
        await page.getByTestId("open-zero-drawer-overlay").click()
        await expect
          .element(page.getByText("Zero-Drawer Adaptive Dialog"))
          .toBeVisible()

        const dialogContent = document.querySelector<HTMLElement>(
          '[data-slot="dialog-content"]',
        )
        expect(dialogContent?.hasAttribute("data-non-modal")).toBe(true)

        const dialogOverlay = document.querySelector<HTMLElement>(
          '[data-slot="dialog-overlay"]',
        )
        if (modalMode === "trap-focus") {
          expect(dialogOverlay).not.toBeNull()
        }
        if (dialogOverlay !== null) {
          expect(getComputedStyle(dialogOverlay).display).toBe("none")
        }

        // Background remains interactive while non-modal Dialog is open.
        await page.getByTestId("background-action").click()
        expect(backgroundClicks).toBe(1)
      } finally {
        await dialogMount.unmount()
      }

      // 2. Non-modal Sheet (mobile)
      await page.viewport(400, 760)
      await nextFrames(2)
      const sheetMount = await render(
        <StrictMode>
          <AdaptiveDialogSheetHarness
            modal={modalMode}
            onBackgroundClick={() => {
              backgroundClicks += 1
            }}
          />
        </StrictMode>,
      )
      try {
        await page.getByTestId("open-zero-drawer-overlay").click()
        await expect
          .element(page.getByText("Zero-Drawer Adaptive Sheet"))
          .toBeVisible()

        const sheetContent = document.querySelector<HTMLElement>(
          '[data-slot="sheet-content"]',
        )
        expect(sheetContent?.hasAttribute("data-non-modal")).toBe(true)

        const sheetOverlay = document.querySelector<HTMLElement>(
          '[data-slot="sheet-overlay"]',
        )
        if (modalMode === "trap-focus") {
          expect(sheetOverlay).not.toBeNull()
        }
        if (sheetOverlay !== null) {
          expect(getComputedStyle(sheetOverlay).display).toBe("none")
        }

        // Background remains interactive while non-modal Sheet is open.
        await page.getByTestId("background-action").click()
        expect(backgroundClicks).toBe(2)
      } finally {
        await sheetMount.unmount()
      }
    }

    // Modal Dialog still renders a visible backdrop when data-non-modal is absent.
    await page.viewport(1024, 760)
    await render(
      <StrictMode>
        <AdaptiveDialogSheetHarness modal={true} />
      </StrictMode>,
    )
    await page.getByTestId("open-zero-drawer-overlay").click()
    await expect
      .element(page.getByText("Zero-Drawer Adaptive Dialog"))
      .toBeVisible()
    const modalDialogOverlay = document.querySelector<HTMLElement>(
      '[data-slot="dialog-overlay"]',
    )
    expect(modalDialogOverlay).not.toBeNull()
    expect(getComputedStyle(modalDialogOverlay!).display).not.toBe("none")
  })

  it("disables DialogOverlay animation/transition under prefers-reduced-motion: reduce", async () => {
    if (!supportsCdp()) {
      return
    }
    const env = isolateAdaptiveOverlayCssEnvironment()
    restoreCss = env.restore
    env.injectManifestCss()

    await emulateReducedMotion("reduce")
    await page.viewport(1024, 760)

    await render(
      <StrictMode>
        <AdaptiveDialogSheetHarness modal={true} />
      </StrictMode>,
    )

    await page.getByTestId("open-zero-drawer-overlay").click()
    await expect
      .element(page.getByText("Zero-Drawer Adaptive Dialog"))
      .toBeVisible()

    const dialogOverlay = document.querySelector<HTMLElement>(
      '[data-slot="dialog-overlay"]',
    )
    expect(dialogOverlay).not.toBeNull()
    const style = getComputedStyle(dialogOverlay!)
    expect(style.animationName).toBe("none")
    expect(style.animationDuration).toBe("0s")
    expect(style.transitionDuration).toBe("0s")
  })
})
