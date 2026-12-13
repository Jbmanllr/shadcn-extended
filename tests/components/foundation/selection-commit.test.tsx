import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import { edgeToDrawerSwipeDirection } from "@/lib/overlay-surface-contract"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitProvider,
  SelectionCommitReset,
  areDateRangesEqual,
  areSetValuesEqual,
  useSelectionCommit,
  useSelectionCommitContext,
  type PendingInputController,
  type SelectionCommitInput,
  type SelectionCommitInputGuard,
  type SelectionCommitOpenChangeDetails,
  type SelectionDateRange,
  type StagedDismissPolicy,
} from "@/components/ui/shadcn-extended/selection-commit"
import type {
  Breakpoint,
  EdgeDirection,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import { runAxe } from "../../setup/axe"
import {
  dispatchVerticalSwipeDismiss,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

const OPTIONS = ["alpha", "beta", "gamma"] as const

interface MultiSelectHarnessProps {
  readonly responsive?: ResponsiveOverlayInput<"popover">
  readonly commitMode?: SelectionCommitInput
  readonly dismissPolicy?: StagedDismissPolicy
  readonly defaultValue?: string[]
  readonly resetValue?: string[]
  readonly defaultOpen?: boolean
  readonly showAllActions?: boolean
  readonly footerVisibility?: "staged" | "always"
  readonly isDraftValid?: (value: string[]) => boolean
  readonly onValueChange?: (next: string[]) => void
  readonly onCancel?: (
    draft: string[],
    details?: SelectionCommitOpenChangeDetails,
  ) => void
  readonly onDirtyDismissAttempt?: (
    details: SelectionCommitOpenChangeDetails,
  ) => void
  readonly exposeHandleOpenChange?: (
    fn: (nextOpen: boolean, details: SelectionCommitOpenChangeDetails) => void,
  ) => void
}

function parseSurfaceToken(token: string): {
  readonly surface: "drawer" | "sheet" | "popover"
  readonly edge: EdgeDirection | undefined
} {
  if (token === "drawer" || token.startsWith("drawer-")) {
    const rawEdge = token.slice("drawer-".length)
    const edge: EdgeDirection =
      rawEdge === "top" || rawEdge === "left" || rawEdge === "right"
        ? rawEdge
        : "bottom"
    return { surface: "drawer", edge }
  }
  if (token === "sheet" || token.startsWith("sheet-")) {
    const rawEdge = token.slice("sheet-".length)
    const edge: EdgeDirection =
      rawEdge === "top" || rawEdge === "bottom" || rawEdge === "left"
        ? rawEdge
        : "right"
    return { surface: "sheet", edge }
  }
  return { surface: "popover", edge: undefined }
}

function MultiSelectPickerHarness({
  responsive = { base: "drawer", md: "sheet", lg: "popover" },
  defaultOpen = false,
  commitMode,
  dismissPolicy,
  defaultValue = [],
  resetValue,
  showAllActions = true,
  footerVisibility = "staged",
  isDraftValid,
  onValueChange,
  onCancel,
  onDirtyDismissAttempt,
  exposeHandleOpenChange,
}: MultiSelectHarnessProps) {
  const resolved = useResponsiveSurface(responsive, "popover")
  const edge = "edge" in resolved ? resolved.edge : undefined
  const [open, setOpen] = useState(defaultOpen)

  const commit = useSelectionCommit<string[]>({
    open,
    defaultValue,
    resetValue,
    emptyValue: [],
    onValueChange,
    surface: resolved.surface,
    edge,
    commitMode,
    defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
    dismissPolicy,
    isEqual: areSetValuesEqual,
    isDraftValid,
    requestClose: () => {
      setOpen(false)
    },
    onCancel,
    onDirtyDismissAttempt,
  })

  exposeHandleOpenChange?.(commit.handleOpenChange)

  const overlay = useAdaptiveOverlay({
    open,
    onOpenChange: (nextOpen, details) => {
      commit.handleOpenChange(nextOpen, details)
      if (!details.isCanceled) {
        setOpen(nextOpen)
      }
    },
  })
  const rootProps = overlay.getRootProps()
  const { modal: _popoverModal, ...popoverRootProps } = rootProps
  const triggerProps = overlay.getTriggerProps({
    "data-testid": "open-picker",
  })
  const contentProps = overlay.getContentProps({
    className: "p-0",
    "data-testid": "picker-content",
  })

  const renderPickerBody = (header: ReactNode) => (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0">{header}</div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-1 p-3">
          {OPTIONS.map((option) => {
            const selected = commit.state.value.includes(option)
            return (
              <button
                key={option}
                type="button"
                data-testid={`opt-${option}`}
                aria-pressed={selected}
                onClick={() => {
                  commit.actions.select((prev) =>
                    prev.includes(option)
                      ? prev.filter((item) => item !== option)
                      : [...prev, option],
                  )
                }}
              >
                {option} {selected ? "(selected)" : ""}
              </button>
            )
          })}
          <button
            type="button"
            data-testid="discard-draft"
            onClick={() => {
              commit.actions.discard()
            }}
          >
            Discard draft
          </button>
          <button
            type="button"
            data-testid="programmatic-clear"
            onClick={() => {
              commit.actions.clear()
            }}
          >
            Programmatic clear
          </button>
        </div>
      </div>
      {showAllActions ? (
        <SelectionCommitFooter visibility={footerVisibility}>
          <SelectionCommitClear />
          <SelectionCommitReset />
          <SelectionCommitCancel />
          <SelectionCommitApply />
        </SelectionCommitFooter>
      ) : (
        <SelectionCommitFooter visibility={footerVisibility} />
      )}
    </div>
  )

  const renderSurfaceBranch = (token: string): ReactNode => {
    const parsed = parseSurfaceToken(token)
    const triggerLabel = `Open Picker (${commit.state.committedValue.length})`

    if (parsed.surface === "drawer") {
      const drawerEdge = parsed.edge ?? "bottom"
      return (
        <Drawer
          {...rootProps}
          swipeDirection={edgeToDrawerSwipeDirection(drawerEdge)}
        >
          <DrawerTrigger {...triggerProps}>{triggerLabel}</DrawerTrigger>
          <DrawerContent {...contentProps}>
            {renderPickerBody(
              <DrawerHeader>
                <DrawerTitle>Select tags</DrawerTitle>
                <DrawerDescription>Choose one or more tags.</DrawerDescription>
              </DrawerHeader>,
            )}
          </DrawerContent>
        </Drawer>
      )
    }

    if (parsed.surface === "sheet") {
      const sheetEdge = parsed.edge ?? "right"
      return (
        <Sheet {...rootProps}>
          <SheetTrigger {...triggerProps}>{triggerLabel}</SheetTrigger>
          <SheetContent {...contentProps} side={sheetEdge}>
            {renderPickerBody(
              <SheetHeader>
                <SheetTitle>Select tags</SheetTitle>
                <SheetDescription>Choose one or more tags.</SheetDescription>
              </SheetHeader>,
            )}
          </SheetContent>
        </Sheet>
      )
    }

    return (
      <Popover {...popoverRootProps} modal={false}>
        <PopoverTrigger {...triggerProps}>{triggerLabel}</PopoverTrigger>
        <PopoverContent {...contentProps}>
          {renderPickerBody(
            <PopoverHeader>
              <PopoverTitle>Select tags</PopoverTitle>
              <PopoverDescription>Choose one or more tags.</PopoverDescription>
            </PopoverHeader>,
          )}
        </PopoverContent>
      </Popover>
    )
  }

  const adaptiveBranches: Partial<Record<Breakpoint, ReactNode>> = {}
  if (typeof responsive === "string") {
    adaptiveBranches.base = renderSurfaceBranch("drawer")
    adaptiveBranches[responsive] = renderSurfaceBranch("popover")
  } else {
    for (const [tier, value] of Object.entries(responsive)) {
      if (typeof value === "string") {
        adaptiveBranches[tier as Breakpoint] = renderSurfaceBranch(value)
      }
    }
  }

  return (
    <SelectionCommitProvider value={commit.contextValue}>
      <div
        data-testid="commit-telemetry"
        data-surface={commit.meta.activeSurface}
        data-edge={commit.meta.edge ?? "none"}
        data-meta-keys={Object.keys(commit.meta).sort().join(",")}
        data-mode={commit.state.mode}
        data-dirty={String(commit.state.isDirty)}
        data-empty={String(commit.state.isEmpty)}
        data-can-commit={String(commit.state.canCommit)}
        data-can-clear={String(commit.state.canClear)}
        data-can-reset={String(commit.state.canReset)}
        data-reset-value={commit.state.resetValue.join(",")}
        data-committed={commit.state.committedValue.join(",")}
        data-draft={commit.state.value.join(",")}
        data-open={String(open)}
      />
      <Adaptive overlay={overlay} {...adaptiveBranches} />
    </SelectionCommitProvider>
  )
}

function ContextConsumerReadout() {
  const { state, meta } = useSelectionCommitContext<
    SelectionDateRange | undefined
  >()
  return (
    <div
      data-testid="range-readout"
      data-mode={state.mode}
      data-dirty={String(state.isDirty)}
      data-can-commit={String(state.canCommit)}
      data-from={state.value?.from?.toISOString() ?? ""}
      data-to={state.value?.to?.toISOString() ?? ""}
      data-committed-from={state.committedValue?.from?.toISOString() ?? ""}
      data-committed-to={state.committedValue?.to?.toISOString() ?? ""}
      data-surface={meta.activeSurface}
    />
  )
}

function DateRangeImmediateHarness({
  onValueChange,
}: {
  readonly onValueChange: (next: SelectionDateRange | undefined) => void
}) {
  const responsive = { base: "drawer", lg: "popover" } as const
  const resolved = useResponsiveSurface(responsive, "popover")
  const edge = "edge" in resolved ? resolved.edge : undefined
  const [open, setOpen] = useState(false)
  const [range, setRange] = useState<SelectionDateRange | undefined>(undefined)

  const DAY_1 = new Date("2026-07-10T00:00:00.000Z")
  const DAY_2 = new Date("2026-07-15T00:00:00.000Z")

  const commit = useSelectionCommit<SelectionDateRange | undefined>({
    value: range,
    isControlled: true,
    emptyValue: undefined,
    onValueChange: (next) => {
      setRange(next)
      onValueChange(next)
    },
    surface: resolved.surface,
    edge,
    defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
    isEqual: areDateRangesEqual,
    isDraftValid: (draft) =>
      draft === undefined ||
      (draft.from !== undefined && draft.to !== undefined),
    closeOnImmediateSelect: true,
    requestClose: () => {
      setOpen(false)
    },
  })

  const overlay = useAdaptiveOverlay({
    open,
    onOpenChange: (nextOpen, details) => {
      commit.handleOpenChange(nextOpen, details)
      if (!details.isCanceled) {
        setOpen(nextOpen)
      }
    },
  })
  const rootProps = overlay.getRootProps()
  const { modal: _popoverModal, ...popoverRootProps } = rootProps
  const triggerProps = overlay.getTriggerProps({
    "data-testid": "open-range",
  })
  const contentProps = overlay.getContentProps({
    className: "p-0",
  })

  const renderRangeBody = (header: ReactNode) => (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0">{header}</div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex gap-2 p-3">
          <button
            type="button"
            data-testid="pick-half"
            onClick={() => {
              commit.actions.select({ from: DAY_1, to: undefined })
            }}
          >
            Pick start
          </button>
          <button
            type="button"
            data-testid="pick-complete"
            onClick={() => {
              commit.actions.select({ from: DAY_1, to: DAY_2 })
            }}
          >
            Pick end
          </button>
        </div>
      </div>
      <SelectionCommitFooter />
    </div>
  )

  return (
    <SelectionCommitProvider value={commit.contextValue}>
      <ContextConsumerReadout />
      <Adaptive
        overlay={overlay}
        base={
          <Drawer {...rootProps} swipeDirection="down">
            <DrawerTrigger {...triggerProps}>Open Range</DrawerTrigger>
            <DrawerContent {...contentProps}>
              {renderRangeBody(
                <DrawerHeader>
                  <DrawerTitle>Date range</DrawerTitle>
                </DrawerHeader>,
              )}
            </DrawerContent>
          </Drawer>
        }
        lg={
          <Popover {...popoverRootProps} modal={false}>
            <PopoverTrigger {...triggerProps}>Open Range</PopoverTrigger>
            <PopoverContent {...contentProps}>
              {renderRangeBody(
                <PopoverHeader>
                  <PopoverTitle>Date range</PopoverTitle>
                </PopoverHeader>,
              )}
            </PopoverContent>
          </Popover>
        }
      />
    </SelectionCommitProvider>
  )
}

describe("selection-commit in real Chromium", () => {
  it("supports immediate mode on Native Surface and full staged Apply/Clear/Reset/Cancel lifecycle with 44px touch targets on Drawer & Sheet", async () => {
    await page.viewport(1280, 800)
    const onValueChange = vi.fn()
    const onCancel = vi.fn()

    const view = await render(
      <MultiSelectPickerHarness
        defaultValue={["alpha"]}
        onValueChange={onValueChange}
        onCancel={onCancel}
      />,
    )

    const telemetry = page.getByTestId("commit-telemetry")
    await expect.element(telemetry).toHaveAttribute("data-surface", "native")
    await expect.element(telemetry).toHaveAttribute("data-mode", "immediate")
    await expect
      .element(telemetry)
      .toHaveAttribute("data-meta-keys", "activeSurface,edge")

    // Desktop Native Surface ("popover"): immediate commit, no footer rendered.
    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-beta")).toBeVisible()
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).toBeNull()

    await page.getByTestId("opt-beta").click()
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["alpha", "beta"])
    await userEvent.keyboard("{Escape}")
    await expect.element(telemetry).toHaveAttribute("data-open", "false")

    // Mobile Drawer ("drawer"): staged commit, 44px touch targets, Clear/Reset/Apply/Cancel.
    await page.viewport(390, 844)
    await expect.element(telemetry).toHaveAttribute("data-surface", "drawer")
    await expect.element(telemetry).toHaveAttribute("data-edge", "bottom")
    await expect
      .element(telemetry)
      .toHaveAttribute("data-meta-keys", "activeSurface,edge")
    await expect.element(telemetry).toHaveAttribute("data-mode", "staged")

    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-gamma")).toBeVisible()

    const resetBtn = document.querySelector(
      '[data-slot="selection-commit-reset"]',
    ) as HTMLButtonElement
    const applyBtn = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement
    const clearBtn = document.querySelector(
      '[data-slot="selection-commit-clear"]',
    ) as HTMLButtonElement
    const cancelBtn = document.querySelector(
      '[data-slot="selection-commit-cancel"]',
    ) as HTMLButtonElement

    // Verify 44px touch targets on Drawer.
    expect(applyBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(clearBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(resetBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(cancelBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    // Reset is enabled when committed value ("alpha,beta") differs from default baseline ("alpha").
    expect(resetBtn.disabled).toBe(false)

    // Edit staged draft: does NOT call onValueChange yet, keeps Reset enabled.
    await page.getByTestId("opt-gamma").click()
    expect(onValueChange).toHaveBeenCalledTimes(1)
    await expect.element(telemetry).toHaveAttribute("data-dirty", "true")
    await expect
      .element(telemetry)
      .toHaveAttribute("data-draft", "alpha,beta,gamma")
    await expect
      .element(telemetry)
      .toHaveAttribute("data-committed", "alpha,beta")
    expect(resetBtn.disabled).toBe(false)

    // Clear empties Staged Draft without closing.
    await userEvent.click(clearBtn)
    await expect.element(telemetry).toHaveAttribute("data-empty", "true")
    await expect.element(telemetry).toHaveAttribute("data-open", "true")
    expect(onValueChange).toHaveBeenCalledTimes(1)

    // Reset restores configured default baseline ("alpha") into Staged Draft without closing and disables Reset.
    await userEvent.click(resetBtn)
    await expect.element(telemetry).toHaveAttribute("data-dirty", "true")
    await expect.element(telemetry).toHaveAttribute("data-draft", "alpha")
    await expect.element(telemetry).toHaveAttribute("data-open", "true")
    expect(resetBtn.disabled).toBe(true)

    // Programmatic discard() reverts Staged Draft back to committedValue ("alpha,beta") without closing or firing onCancel.
    await page.getByTestId("discard-draft").click()
    await expect.element(telemetry).toHaveAttribute("data-dirty", "false")
    await expect.element(telemetry).toHaveAttribute("data-draft", "alpha,beta")
    await expect.element(telemetry).toHaveAttribute("data-open", "true")
    expect(onCancel).not.toHaveBeenCalled()
    expect(resetBtn.disabled).toBe(false)

    // Edit again and click Apply -> fires onValueChange once and closes.
    await page.getByTestId("opt-gamma").click()
    await userEvent.click(applyBtn)
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["alpha", "beta", "gamma"])
    await expect
      .poll(() => telemetry.element().getAttribute("data-open"), {
        timeout: 2000,
      })
      .toBe("false")

    // Reopen and click Apply when clean -> closes WITHOUT firing onValueChange.
    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-alpha")).toBeVisible()
    const applyBtnClean = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement
    await userEvent.click(applyBtnClean)
    expect(onValueChange).toHaveBeenCalledTimes(2)
    await expect
      .poll(() => telemetry.element().getAttribute("data-open"), {
        timeout: 2000,
      })
      .toBe("false")

    // Switch to Sheet (800x800): verify Cancel discards + calls onCancel + closes + 44px targets.
    await page.viewport(800, 800)
    await expect.element(telemetry).toHaveAttribute("data-surface", "sheet")
    await expect
      .element(telemetry)
      .toHaveAttribute("data-meta-keys", "activeSurface,edge")
    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-alpha")).toBeVisible()

    const sheetApply = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement
    const sheetCancel = document.querySelector(
      '[data-slot="selection-commit-cancel"]',
    ) as HTMLButtonElement
    expect(sheetApply.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    await page.getByTestId("opt-alpha").click()
    await expect.element(telemetry).toHaveAttribute("data-dirty", "true")
    await userEvent.click(sheetCancel)
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledTimes(2)
    await expect
      .poll(() => telemetry.element().getAttribute("data-open"), {
        timeout: 2000,
      })
      .toBe("false")

    // Zero axe violations on open Sheet & Drawer.
    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-alpha")).toBeVisible()
    const sheetAxe = await runAxe()
    expect(sheetAxe.violations).toEqual([])

    await view.unmount()
  })

  it("cancels item-press closure in staged mode and enforces dismissPolicy discard, commit, and prevent (including Drawer swipe bounce-back)", async () => {
    await page.viewport(390, 844)

    // 1. dismissPolicy="discard" (default) + item-press cancellation
    const onValueChangeDiscard = vi.fn()
    const onCancelDiscard = vi.fn()
    const openChangeBox: {
      current:
        | ((
            nextOpen: boolean,
            details: SelectionCommitOpenChangeDetails,
          ) => void)
        | null
    } = { current: null }

    const discardView = await render(
      <MultiSelectPickerHarness
        defaultValue={["alpha"]}
        dismissPolicy="discard"
        onValueChange={onValueChangeDiscard}
        onCancel={onCancelDiscard}
        exposeHandleOpenChange={(fn) => {
          openChangeBox.current = fn
        }}
      />,
    )

    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-beta")).toBeVisible()
    await page.getByTestId("opt-beta").click()

    // item-press in staged mode must be canceled.
    let itemPressCanceled = false
    openChangeBox.current?.(false, {
      reason: "item-press",
      cancel() {
        itemPressCanceled = true
      },
      get isCanceled() {
        return itemPressCanceled
      },
    })
    expect(itemPressCanceled).toBe(true)

    await userEvent.keyboard("{Escape}")
    expect(onValueChangeDiscard).not.toHaveBeenCalled()
    expect(onCancelDiscard).toHaveBeenCalledTimes(1)
    await expect
      .poll(
        () =>
          page
            .getByTestId("commit-telemetry")
            .element()
            .getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")
    await discardView.unmount()

    // 2. dismissPolicy="commit": commits valid dirty draft, discards invalid dirty draft.
    const onValueChangeCommit = vi.fn()
    const onCancelCommit = vi.fn()
    const commitView = await render(
      <MultiSelectPickerHarness
        defaultValue={["alpha"]}
        dismissPolicy="commit"
        isDraftValid={(draft) => draft.length >= 2}
        onValueChange={onValueChangeCommit}
        onCancel={onCancelCommit}
      />,
    )

    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-beta")).toBeVisible()
    await page.getByTestId("opt-beta").click()
    await userEvent.keyboard("{Escape}")
    expect(onValueChangeCommit).toHaveBeenCalledTimes(1)
    expect(onValueChangeCommit).toHaveBeenLastCalledWith(["alpha", "beta"])
    await expect
      .poll(
        () =>
          page
            .getByTestId("commit-telemetry")
            .element()
            .getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")

    // Clear is disabled when emptyValue violates isDraftValid; deselect beta to create invalid draft (length 1 < 2) and dismiss -> must discard, not commit!
    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-beta")).toBeVisible()
    const clearBtn = document.querySelector(
      '[data-slot="selection-commit-clear"]',
    ) as HTMLButtonElement
    expect(clearBtn.disabled).toBe(true)
    await page.getByTestId("opt-beta").click()
    await userEvent.keyboard("{Escape}")
    expect(onValueChangeCommit).toHaveBeenCalledTimes(1)
    expect(onCancelCommit).toHaveBeenCalledTimes(1)
    await commitView.unmount()

    // 3. dismissPolicy="prevent": blocks Escape, backdrop, close-watcher, and Drawer swipe ONLY when dirty; Apply/Cancel always close.
    const onValueChangePrevent = vi.fn()
    const onCancelPrevent = vi.fn()
    const onDirtyDismissAttempt = vi.fn()
    const preventOpenChangeBox: {
      current:
        | ((
            nextOpen: boolean,
            details: SelectionCommitOpenChangeDetails,
          ) => void)
        | null
    } = { current: null }

    const preventView = await render(
      <MultiSelectPickerHarness
        defaultValue={["alpha"]}
        dismissPolicy="prevent"
        onValueChange={onValueChangePrevent}
        onCancel={onCancelPrevent}
        onDirtyDismissAttempt={onDirtyDismissAttempt}
        exposeHandleOpenChange={(fn) => {
          preventOpenChangeBox.current = fn
        }}
      />,
    )

    const telemetry = page.getByTestId("commit-telemetry")

    // When clean, Escape closes normally with zero onDirtyDismissAttempt.
    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-beta")).toBeVisible()
    await userEvent.keyboard("{Escape}")
    expect(onDirtyDismissAttempt).not.toHaveBeenCalled()
    await expect
      .poll(() => telemetry.element().getAttribute("data-open"), {
        timeout: 2000,
      })
      .toBe("false")

    // Open and make dirty.
    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-beta")).toBeVisible()
    await page.getByTestId("opt-beta").click()
    await expect.element(telemetry).toHaveAttribute("data-dirty", "true")

    // Escape is canceled when dirty.
    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(1)
    await expect.element(telemetry).toHaveAttribute("data-open", "true")

    // Backdrop click (outside-press) is canceled when dirty.
    const backdrop = document.querySelector(
      '[data-slot="drawer-overlay"]',
    ) as HTMLElement
    expect(backdrop).not.toBeNull()
    const session = cdp()
    await session.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: 10,
      y: 10,
      button: "left",
      clickCount: 1,
    })
    await session.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: 10,
      y: 10,
      button: "left",
      clickCount: 1,
    })
    await nextFrames(4)
    expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(2)
    await expect.element(telemetry).toHaveAttribute("data-open", "true")

    // CloseWatcher dismissal is canceled when dirty.
    let closeWatcherCanceled = false
    preventOpenChangeBox.current?.(false, {
      reason: "close-watcher",
      cancel() {
        closeWatcherCanceled = true
      },
      get isCanceled() {
        return closeWatcherCanceled
      },
    })
    expect(closeWatcherCanceled).toBe(true)
    expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(3)

    // Real CDP touch swipe dismissal on Drawer is canceled and bounces back!
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })
    const drawerPopup = document.querySelector(
      '[data-slot="drawer-popup"]',
    ) as HTMLElement
    expect(drawerPopup).not.toBeNull()
    await dispatchVerticalSwipeDismiss(drawerPopup)
    await nextFrames(8)
    expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(4)
    await expect.element(telemetry).toHaveAttribute("data-open", "true")
    await expect.element(telemetry).toHaveAttribute("data-draft", "alpha,beta")

    // Explicit Cancel ALWAYS closes even under dismissPolicy="prevent" and fires onCancel once.
    const cancelBtn = document.querySelector(
      '[data-slot="selection-commit-cancel"]',
    ) as HTMLButtonElement
    await userEvent.click(cancelBtn)
    expect(onCancelPrevent).toHaveBeenCalledTimes(1)
    await expect
      .poll(() => telemetry.element().getAttribute("data-open"), {
        timeout: 2000,
      })
      .toBe("false")

    // Reopen, edit, and verify explicit Apply ALWAYS closes and commits once.
    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-gamma")).toBeVisible()
    await page.getByTestId("opt-gamma").click()
    const applyBtn = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement
    await userEvent.click(applyBtn)
    expect(onValueChangePrevent).toHaveBeenCalledTimes(1)
    expect(onValueChangePrevent).toHaveBeenLastCalledWith(["alpha", "gamma"])
    await expect
      .poll(() => telemetry.element().getAttribute("data-open"), {
        timeout: 2000,
      })
      .toBe("false")

    await preventView.unmount()
  })

  it("keeps the opening policy after restoring the initial value, and never latches or flashes footer for transient immediate half-ranges", async () => {
    // 1. Live Breakpoint resize from dirty staged Drawer -> immediate Popover latches staged.
    await page.viewport(390, 844)
    const onValueChange = vi.fn()

    const view = await render(
      <MultiSelectPickerHarness
        defaultValue={["alpha"]}
        onValueChange={onValueChange}
      />,
    )

    const telemetry = page.getByTestId("commit-telemetry")
    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-beta")).toBeVisible()
    await page.getByTestId("opt-beta").click()
    await expect.element(telemetry).toHaveAttribute("data-dirty", "true")
    await expect.element(telemetry).toHaveAttribute("data-mode", "staged")

    // Resize to desktop Popover (whose resolvedMode is "immediate").
    await page.viewport(1280, 800)
    await expect.element(telemetry).toHaveAttribute("data-surface", "native")
    // Effective mode MUST latch to "staged" with draft and footer intact!
    await expect.element(telemetry).toHaveAttribute("data-mode", "staged")
    await expect.element(telemetry).toHaveAttribute("data-draft", "alpha,beta")
    expect(onValueChange).not.toHaveBeenCalled()
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).not.toBeNull()

    // Returning to the original value keeps Apply and Cancel until closure.
    await page.getByTestId("opt-beta").click()
    await expect.element(telemetry).toHaveAttribute("data-dirty", "false")
    await expect.element(telemetry).toHaveAttribute("data-mode", "staged")
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).not.toBeNull()

    await view.unmount()

    // 2. Transient immediate draft (half-range) never triggers latch or flashes SelectionCommitFooter.
    await page.viewport(1280, 800)
    const onRangeChange = vi.fn()
    const rangeView = await render(
      <DateRangeImmediateHarness onValueChange={onRangeChange} />,
    )

    const readout = page.getByTestId("range-readout")
    await page.getByTestId("open-range").click()
    await expect.element(page.getByTestId("pick-half")).toBeVisible()

    // First click: half-range preview -> dirty but staged=false -> mode stays immediate, no footer flash, no commit!
    await page.getByTestId("pick-half").click()
    await expect.element(readout).toHaveAttribute("data-dirty", "true")
    await expect.element(readout).toHaveAttribute("data-can-commit", "false")
    await expect.element(readout).toHaveAttribute("data-mode", "immediate")
    expect(onRangeChange).not.toHaveBeenCalled()
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).toBeNull()

    // Escape discards transient half-range cleanly.
    await userEvent.keyboard("{Escape}")
    await expect.element(readout).toHaveAttribute("data-dirty", "false")
    expect(onRangeChange).not.toHaveBeenCalled()

    // Reopen and pick complete range -> commits once and closes.
    await page.getByTestId("open-range").click()
    await expect.element(page.getByTestId("pick-complete")).toBeVisible()
    await page.getByTestId("pick-complete").click()
    expect(onRangeChange).toHaveBeenCalledTimes(1)
    await expect
      .element(readout)
      .toHaveAttribute("data-committed-to", "2026-07-15T00:00:00.000Z")

    await rangeView.unmount()
  })

  it("exposes minimal SelectionCommitMeta ({ activeSurface, edge }) across all four Drawer Edge Directions", async () => {
    await page.viewport(390, 844)

    for (const edge of ["bottom", "top", "left", "right"] as const) {
      const view = await render(
        <MultiSelectPickerHarness
          responsive={{ base: `drawer-${edge}`, lg: "popover" }}
        />,
      )
      const telemetry = page.getByTestId("commit-telemetry")
      await expect.element(telemetry).toHaveAttribute("data-surface", "drawer")
      await expect.element(telemetry).toHaveAttribute("data-edge", edge)
      await expect
        .element(telemetry)
        .toHaveAttribute("data-meta-keys", "activeSurface,edge")
      await view.unmount()
    }
  })

  it("applies Reset in immediate mode without closing and makes Clear a no-op when canClear is false", async () => {
    await page.viewport(1280, 800)
    const onValueChange = vi.fn()

    const view = await render(
      <MultiSelectPickerHarness
        defaultValue={["alpha"]}
        resetValue={["beta"]}
        footerVisibility="always"
        isDraftValid={(draft) => draft.length >= 1}
        onValueChange={onValueChange}
      />,
    )

    const telemetry = page.getByTestId("commit-telemetry")
    await expect.element(telemetry).toHaveAttribute("data-mode", "immediate")
    await expect.element(telemetry).toHaveAttribute("data-can-clear", "false")
    await expect.element(telemetry).toHaveAttribute("data-can-reset", "true")
    await expect.element(telemetry).toHaveAttribute("data-reset-value", "beta")

    await page.getByTestId("open-picker").click()
    await expect.element(page.getByTestId("opt-beta")).toBeVisible()

    const clearBtn = document.querySelector(
      '[data-slot="selection-commit-clear"]',
    ) as HTMLButtonElement
    const resetBtn = document.querySelector(
      '[data-slot="selection-commit-reset"]',
    ) as HTMLButtonElement
    expect(clearBtn.disabled).toBe(true)
    expect(resetBtn.disabled).toBe(false)

    // Programmatic clear() is a no-op when canClear is false.
    await page.getByTestId("programmatic-clear").click()
    expect(onValueChange).not.toHaveBeenCalled()
    await expect.element(telemetry).toHaveAttribute("data-committed", "alpha")

    // Clicking Reset in immediate mode commits resetValue ("beta") immediately without closing.
    await userEvent.click(resetBtn)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["beta"])
    await expect.element(telemetry).toHaveAttribute("data-committed", "beta")
    await expect.element(telemetry).toHaveAttribute("data-open", "true")
    await expect.element(telemetry).toHaveAttribute("data-can-reset", "false")
    expect(resetBtn.disabled).toBe(true)

    await view.unmount()
  })

  it("shares current reset policy and callbacks between the rendered controls and stable actions", async () => {
    const original = vi.fn()
    const updated = vi.fn()
    function ResetHarness() {
      const [changed, setChanged] = useState(false)
      const commit = useSelectionCommit<string>({
        value: "09:00",
        resetValue: changed ? "12:00" : "10:00",
        emptyValue: "",
        surface: "popover",
        isDraftValid: (value) =>
          value === "09:00" || (changed && value === "12:00"),
        onValueChange: changed ? updated : original,
      })
      return (
        <>
          <button type="button" onClick={() => setChanged(true)}>
            Update policy
          </button>
          <button
            type="button"
            disabled={!commit.state.canReset}
            onClick={commit.actions.reset}
          >
            Reset time
          </button>
        </>
      )
    }

    const view = await render(<ResetHarness />)
    try {
      const reset = page.getByRole("button", { name: "Reset time" })
      await expect.element(reset).toBeDisabled()
      await page.getByRole("button", { name: "Update policy" }).click()
      await expect.element(reset).toBeEnabled()
      await reset.click()
      expect(updated).toHaveBeenCalledExactlyOnceWith("12:00")
      expect(original).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("honors a synchronous change to closeOnCommit during onValueChange", async () => {
    const requestClose = vi.fn()
    const committed = vi.fn()
    function CommitHarness() {
      const [closeOnCommit, setCloseOnCommit] = useState(true)
      const { actions } = useSelectionCommit<string>({
        emptyValue: "",
        surface: "drawer",
        commitMode: "staged",
        closeOnCommit,
        requestClose,
        onValueChange: () => flushSync(() => setCloseOnCommit(false)),
      })
      return (
        <button
          type="button"
          onClick={() => {
            actions.select("12:00")
            actions.commit(committed)
          }}
        >
          Schedule
        </button>
      )
    }

    const view = await render(<CommitHarness />)
    try {
      await page.getByRole("button", { name: "Schedule" }).click()
      expect(committed).toHaveBeenCalledExactlyOnceWith("12:00")
      expect(requestClose).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("keeps actions and handleOpenChange referentially stable across controlled value updates and honors consumer onOpenChange details.cancel() before draft settlement", async () => {
    await page.viewport(390, 844)
    const capturedActions: Array<unknown> = []
    const capturedHandlers: Array<unknown> = []
    const onCancel = vi.fn()
    const onValueChange = vi.fn()

    function ControlledVetoHarness() {
      const [value, setValue] = useState<string[]>(["alpha"])
      const [open, setOpen] = useState(true)
      const [vetoClose, setVetoClose] = useState(true)

      const commit = useSelectionCommit<string[]>({
        value,
        isControlled: true,
        emptyValue: [],
        onValueChange: (next) => {
          setValue(next)
          onValueChange(next)
        },
        surface: "drawer",
        edge: "bottom",
        commitMode: "staged",
        dismissPolicy: "discard",
        isEqual: areSetValuesEqual,
        requestClose: () => {
          setOpen(false)
        },
        onCancel,
      })

      capturedActions.push(commit.actions)
      capturedHandlers.push(commit.handleOpenChange)

      return (
        <div>
          <div
            data-testid="controlled-telemetry"
            data-open={String(open)}
            data-dirty={String(commit.state.isDirty)}
            data-draft={commit.state.value.join(",")}
            data-committed={commit.state.committedValue.join(",")}
          />
          <button
            type="button"
            data-testid="edit-draft"
            onClick={() => {
              commit.actions.select(["alpha", "beta"])
            }}
          >
            Edit draft
          </button>
          <button
            type="button"
            data-testid="update-controlled"
            onClick={() => {
              setValue(["gamma"])
            }}
          >
            Update controlled
          </button>
          <button
            type="button"
            data-testid="toggle-veto"
            onClick={() => {
              setVetoClose(false)
            }}
          >
            Allow close
          </button>
          <button
            type="button"
            data-testid="attempt-dismiss"
            onClick={() => {
              let canceled = false
              const details: SelectionCommitOpenChangeDetails = {
                reason: "escape-key",
                get isCanceled() {
                  return canceled
                },
                cancel() {
                  canceled = true
                },
              }
              commit.handleOpenChange(false, details, (nextOpen, d) => {
                if (!nextOpen && vetoClose) {
                  d.cancel()
                }
              })
              if (!details.isCanceled) {
                setOpen(false)
              }
            }}
          >
            Attempt dismiss
          </button>
        </div>
      )
    }

    const view = await render(<ControlledVetoHarness />)
    const telemetry = page.getByTestId("controlled-telemetry")

    await page.getByTestId("update-controlled").click()
    await expect.element(telemetry).toHaveAttribute("data-committed", "gamma")
    expect(capturedActions.length).toBeGreaterThanOrEqual(2)
    expect(new Set(capturedActions).size).toBe(1)
    expect(new Set(capturedHandlers).size).toBe(1)

    await page.getByTestId("edit-draft").click()
    await expect.element(telemetry).toHaveAttribute("data-dirty", "true")
    await expect.element(telemetry).toHaveAttribute("data-draft", "alpha,beta")

    // Vetoing dismissal in consumer onOpenChange preserves the dirty Staged Draft and skips onCancel.
    await page.getByTestId("attempt-dismiss").click()
    await expect.element(telemetry).toHaveAttribute("data-open", "true")
    await expect.element(telemetry).toHaveAttribute("data-dirty", "true")
    await expect.element(telemetry).toHaveAttribute("data-draft", "alpha,beta")
    expect(onCancel).not.toHaveBeenCalled()

    // Allowing dismissal discards the Staged Draft and invokes onCancel once.
    await page.getByTestId("toggle-veto").click()
    await page.getByTestId("attempt-dismiss").click()
    await expect.element(telemetry).toHaveAttribute("data-open", "false")
    await expect.element(telemetry).toHaveAttribute("data-dirty", "false")
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onValueChange).not.toHaveBeenCalled()

    await view.unmount()
  })

  it("registers pending inputs with zero root re-renders, zero inputGuard identity changes, and zero Apply subscription while guarding Clear/Reset/Cancel", async () => {
    await page.viewport(390, 844)
    const renderedGuards: SelectionCommitInputGuard[] = []

    function RegisteredInput({
      registerPendingInput,
      label,
    }: {
      readonly registerPendingInput: (
        controller: PendingInputController,
      ) => () => void
      readonly label: string
    }) {
      useLayoutEffect(
        () =>
          registerPendingInput({
            flushPendingInput: () => true,
            discardPendingInput: () => {},
          }),
        [registerPendingInput],
      )
      return <input aria-label={label} defaultValue="09:00" />
    }

    function ChildInputHost({
      registerPendingInput,
    }: {
      readonly registerPendingInput: (
        controller: PendingInputController,
      ) => () => void
    }) {
      const [showFirst, setShowFirst] = useState(true)
      const [showSecond, setShowSecond] = useState(false)

      return (
        <div>
          {showFirst ? (
            <RegisteredInput
              registerPendingInput={registerPendingInput}
              label="Start time"
            />
          ) : null}
          {showSecond ? (
            <RegisteredInput
              registerPendingInput={registerPendingInput}
              label="End time"
            />
          ) : null}
          <button
            type="button"
            data-testid="toggle-first-input"
            onClick={() => {
              setShowFirst((prev) => !prev)
            }}
          >
            Toggle first
          </button>
          <button
            type="button"
            data-testid="toggle-second-input"
            onClick={() => {
              setShowSecond((prev) => !prev)
            }}
          >
            Toggle second
          </button>
        </div>
      )
    }

    function ZeroCascadePickerRoot() {
      const commit = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        resetValue: "08:00",
        emptyValue: null,
        surface: "drawer",
        edge: "bottom",
        commitMode: "staged",
      })
      renderedGuards.push(commit.inputGuard)

      return (
        <SelectionCommitProvider
          value={commit.contextValue}
          inputGuard={commit.inputGuard}
        >
          <ChildInputHost registerPendingInput={commit.registerPendingInput} />
          <SelectionCommitFooter>
            <SelectionCommitClear />
            <SelectionCommitReset />
            <SelectionCommitCancel />
            <SelectionCommitApply />
          </SelectionCommitFooter>
        </SelectionCommitProvider>
      )
    }

    const view = await render(<ZeroCascadePickerRoot />)
    await nextFrames(2)

    const clearBtn = document.querySelector(
      '[data-slot="selection-commit-clear"]',
    ) as HTMLButtonElement
    const resetBtn = document.querySelector(
      '[data-slot="selection-commit-reset"]',
    ) as HTMLButtonElement
    const cancelBtn = document.querySelector(
      '[data-slot="selection-commit-cancel"]',
    ) as HTMLButtonElement
    const applyBtn = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement

    // Initial mount with 1 registered input: ZERO extra root re-renders, stable inputGuard!
    expect(renderedGuards).toHaveLength(1)
    expect(new Set(renderedGuards).size).toBe(1)
    expect(clearBtn.getAttribute("data-selection-commit-discard-input")).toBe(
      "",
    )
    expect(resetBtn.getAttribute("data-selection-commit-discard-input")).toBe(
      "",
    )
    expect(cancelBtn.getAttribute("data-selection-commit-discard-input")).toBe(
      "",
    )
    expect(
      applyBtn.getAttribute("data-selection-commit-discard-input"),
    ).toBeNull()

    // mousedown on Clear prevents default while pending inputs are registered (blur-before-click guard)
    const mouseDownEvent = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      button: 0,
    })
    clearBtn.dispatchEvent(mouseDownEvent)
    expect(mouseDownEvent.defaultPrevented).toBe(true)

    // Registering a 2nd input (1 -> 2) triggers zero root re-renders
    await page.getByTestId("toggle-second-input").click()
    await nextFrames(2)
    expect(renderedGuards).toHaveLength(1)
    expect(clearBtn.getAttribute("data-selection-commit-discard-input")).toBe(
      "",
    )

    // Unmounting 1st input (2 -> 1) keeps discard attribute intact with zero root re-renders
    await page.getByTestId("toggle-first-input").click()
    await nextFrames(2)
    expect(renderedGuards).toHaveLength(1)
    expect(clearBtn.getAttribute("data-selection-commit-discard-input")).toBe(
      "",
    )

    // Unmounting 2nd input (1 -> 0) clears discard attribute on Clear/Reset/Cancel with ZERO root re-renders
    await page.getByTestId("toggle-second-input").click()
    await nextFrames(2)
    expect(renderedGuards).toHaveLength(1)
    expect(new Set(renderedGuards).size).toBe(1)
    expect(
      clearBtn.getAttribute("data-selection-commit-discard-input"),
    ).toBeNull()
    expect(
      resetBtn.getAttribute("data-selection-commit-discard-input"),
    ).toBeNull()
    expect(
      cancelBtn.getAttribute("data-selection-commit-discard-input"),
    ).toBeNull()

    await view.unmount()

    // Verify SelectionCommitApply incurs zero subscription on inputGuard
    const subscribeSpy = vi.fn(() => () => {})
    const spyGuard: SelectionCommitInputGuard = {
      subscribe: subscribeSpy,
      getSnapshot: () => true,
      getServerSnapshot: () => false,
      hasRegisteredPendingInputs: () => true,
    }

    function ApplyOnlyProbe() {
      const commit = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        surface: "drawer",
        commitMode: "staged",
      })
      return (
        <SelectionCommitProvider
          value={commit.contextValue}
          inputGuard={spyGuard}
        >
          <SelectionCommitApply />
        </SelectionCommitProvider>
      )
    }

    const applyView = await render(<ApplyOnlyProbe />)
    await nextFrames(2)
    expect(subscribeSpy).not.toHaveBeenCalled()
    await applyView.unmount()
  })

  it("preserves dirty pending inputs on forbidden clear() and resynchronizes visible input text on vetoed dismissPolicy=commit", async () => {
    await page.viewport(390, 844)
    const onValueChange = vi.fn((_next: string | null) => false as const)

    function PendingInputContractHarness({
      defaultValue,
      canClear,
      isDraftValid,
    }: {
      readonly defaultValue: string | null
      readonly canClear?: boolean | undefined
      readonly isDraftValid?: ((value: string | null) => boolean) | undefined
    }) {
      const commit = useSelectionCommit<string | null>({
        defaultValue,
        emptyValue: null,
        canClear,
        isDraftValid,
        onValueChange,
        surface: "drawer",
        commitMode: "staged",
        dismissPolicy: "commit",
      })

      const { actions, registerPendingInput } = commit
      const [draftText, setDraftText] = useState<string | null>(null)
      const draftTextRef = useRef<string | null>(null)

      useLayoutEffect(
        () =>
          registerPendingInput({
            flushPendingInput: () => {
              if (draftTextRef.current !== null) {
                actions.select(draftTextRef.current, { close: false })
              }
              return true
            },
            discardPendingInput: () => {
              draftTextRef.current = null
              setDraftText(null)
            },
            hasDirtyPendingInput: () => draftTextRef.current !== null,
          }),
        [actions, registerPendingInput],
      )

      const visibleText = draftText ?? commit.state.value ?? ""

      return (
        <div>
          <input
            aria-label="Time value"
            data-testid="pending-time-input"
            value={visibleText}
            onChange={(event) => {
              draftTextRef.current = event.target.value
              setDraftText(event.target.value)
            }}
          />
          <button
            type="button"
            data-testid="invoke-clear"
            onClick={() => {
              commit.actions.clear()
            }}
          >
            Clear
          </button>
          <button
            type="button"
            data-testid="invoke-dismiss"
            onClick={() => {
              let canceled = false
              commit.handleOpenChange(false, {
                reason: "outside-press",
                get isCanceled() {
                  return canceled
                },
                cancel() {
                  canceled = true
                },
              })
            }}
          >
            Dismiss
          </button>
        </div>
      )
    }

    // 1. Forbidden clear (canClear: false) leaves dirty pending input untouched
    const disabledView = await render(
      <PendingInputContractHarness defaultValue="09:00" canClear={false} />,
    )
    const disabledInput = page.getByTestId("pending-time-input")
    await disabledInput.fill("15:30")
    await expect.element(disabledInput).toHaveValue("15:30")
    await page.getByTestId("invoke-clear").click()
    await expect.element(disabledInput).toHaveValue("15:30")
    expect(onValueChange).not.toHaveBeenCalled()

    // Vetoed dismissPolicy="commit" flushes "15:30" -> onValueChange returns false -> input resyncs back to "09:00"
    await page.getByTestId("invoke-dismiss").click()
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("15:30")
    await expect.element(disabledInput).toHaveValue("09:00")
    await disabledView.unmount()

    // 2. Forbidden clear (emptyValue fails isDraftValid) leaves dirty pending input untouched
    onValueChange.mockClear()
    const invalidEmptyView = await render(
      <PendingInputContractHarness
        defaultValue="09:00"
        isDraftValid={(value) => value !== null}
      />,
    )
    const invalidEmptyInput = page.getByTestId("pending-time-input")
    await invalidEmptyInput.fill("16:45")
    await page.getByTestId("invoke-clear").click()
    await expect.element(invalidEmptyInput).toHaveValue("16:45")
    expect(onValueChange).not.toHaveBeenCalled()
    await invalidEmptyView.unmount()

    // 3. Permitted clear on already-empty value discards dirty pending input back to ""
    onValueChange.mockClear()
    const emptyPermittedView = await render(
      <PendingInputContractHarness defaultValue={null} />,
    )
    const emptyInput = page.getByTestId("pending-time-input")
    await emptyInput.fill("17:00")
    await expect.element(emptyInput).toHaveValue("17:00")
    await page.getByTestId("invoke-clear").click()
    await expect.element(emptyInput).toHaveValue("")
    expect(onValueChange).not.toHaveBeenCalled()
    await emptyPermittedView.unmount()
  })
})
