import { memo, useLayoutEffect, useState, type ReactNode } from "react"
import { Field } from "@base-ui/react/field"
import { afterEach, describe, expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { Adaptive } from "@/components/ui/adaptive"
import { Button } from "@/components/ui/button"
import {
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
} from "@/components/ui/drawer-surface"
import {
  PickerFormField,
  usePickerFormField,
} from "@/components/ui/picker-form-field"
import {
  PickerApply,
  PickerCancel,
  PickerFooter,
  PickerPreset,
  PickerShell,
  PickerShellContent,
  PickerShellDescription,
  PickerShellHeader,
  PickerShellPanel,
  PickerShellTitle,
  PickerShellTrigger,
  PickerValue,
  usePickerExternalInputTriggerGuard,
  usePickerRootIdOwner,
  usePickerShell,
  usePickerShellChrome,
  usePickerShellOpen,
} from "@/components/ui/picker-shell"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { useSelectionCommitContext } from "@/components/ui/selection-commit"
import {
  SheetSurfaceContent,
  SheetSurfaceDescription,
  SheetSurfaceHeader,
  SheetSurfaceRoot,
  SheetSurfaceTitle,
  SheetSurfaceTrigger,
} from "@/components/ui/sheet-surface"
import {
  AdaptiveTimePicker,
  AdaptiveTimePickerColumns,
  AdaptiveTimePickerContent,
  AdaptiveTimePickerHeader,
  AdaptiveTimePickerTitle,
  AdaptiveTimePickerTrigger,
  AdaptiveTimePickerValue,
} from "@/components/ui/adaptive-time-picker"
import {
  TimePicker,
  TimePickerPreset,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/time-picker"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayChangeEventDetails,
} from "@/hooks/use-adaptive-overlay"
import { runAxe } from "../../../setup/axe"

afterEach(async () => {
  vi.restoreAllMocks()
  await page.viewport(1280, 800)
})

async function waitForTick() {
  await new Promise((resolve) => {
    window.setTimeout(resolve, 25)
  })
}

describe("PickerShell & adaptive overlay seam hardening", () => {
  it("handles controlled open Scenarios 1-6 (W1-b) cleanly with zero spurious callbacks", async () => {
    await page.viewport(1280, 800)

    const onValueChange = vi.fn()
    const onCancel = vi.fn()
    const onDirtyDismissAttempt = vi.fn()
    const discardInput = vi.fn()
    const flushInput = vi.fn(() => true)

    let mode: "ignore" | "cancel-details" | "accept" = "ignore"
    let setExternalOpen: ((open: boolean) => void) | null = null
    let shellOpenObserved: boolean | null = null

    function PendingInputProbe() {
      const shell = usePickerShell<string | null>()
      const commit = useSelectionCommitContext<string | null>()
      shellOpenObserved = shell.state.open
      useLayoutEffect(() => {
        return shell.actions.registerPendingInput({
          flushPendingInput: flushInput,
          discardPendingInput: discardInput,
        })
      }, [shell.actions])
      return (
        <div>
          <span data-testid="draft-value">{commit.state.value ?? "none"}</span>
          <span data-testid="committed-value">
            {commit.state.committedValue ?? "none"}
          </span>
          <span data-testid="dirty-flag">{String(commit.state.isDirty)}</span>
          <button
            type="button"
            data-testid="stage-15"
            onClick={() => commit.actions.select("15:00")}
          >
            Stage 15:00
          </button>
          <button
            type="button"
            data-testid="stage-16"
            onClick={() => commit.actions.select("16:00")}
          >
            Stage 16:00
          </button>
        </div>
      )
    }

    function Harness({
      dismissPolicy,
    }: {
      readonly dismissPolicy: "discard" | "commit"
    }) {
      const [open, setOpen] = useState(true)
      setExternalOpen = setOpen
      return (
        <PickerShell<string | null>
          surface="popover"
          emptyValue={null}
          defaultValue="09:00"
          commitMode="staged"
          dismissPolicy={dismissPolicy}
          open={open}
          onOpenChange={(
            nextOpen: boolean,
            details: AdaptiveOverlayChangeEventDetails,
          ) => {
            if (!nextOpen && mode === "cancel-details") {
              details.cancel()
              return
            }
            if (!nextOpen && mode === "ignore") {
              return
            }
            setOpen(nextOpen)
          }}
          onValueChange={onValueChange}
          onCancel={onCancel}
          onDirtyDismissAttempt={onDirtyDismissAttempt}
        >
          <PickerShellTrigger render={<Button variant="outline" />}>
            <PickerValue<string | null> placeholder="Pick" />
          </PickerShellTrigger>
          <PickerShellContent>
            <PickerShellHeader>
              <PickerShellTitle>Controlled shell</PickerShellTitle>
            </PickerShellHeader>
            <PendingInputProbe />
            <PickerFooter>
              <PickerCancel>Cancel</PickerCancel>
              <PickerApply>Apply</PickerApply>
            </PickerFooter>
          </PickerShellContent>
        </PickerShell>
      )
    }

    const screen = await render(<Harness dismissPolicy="discard" />)

    // Stage a draft while open={true}
    await userEvent.click(screen.getByTestId("stage-15"))
    await expect
      .element(screen.getByTestId("draft-value"))
      .toHaveTextContent("15:00")
    await expect
      .element(screen.getByTestId("dirty-flag"))
      .toHaveTextContent("true")

    // Scenario 2: Ignored controlled Escape keeps draft, pending input, and openRef intact
    mode = "ignore"
    await userEvent.keyboard("{Escape}")
    await waitForTick()
    await expect
      .element(screen.getByTestId("draft-value"))
      .toHaveTextContent("15:00")
    await expect
      .element(screen.getByTestId("dirty-flag"))
      .toHaveTextContent("true")
    expect(shellOpenObserved).toBe(true)
    expect(onCancel).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onDirtyDismissAttempt).not.toHaveBeenCalled()
    expect(discardInput).not.toHaveBeenCalled()

    // Scenario 3: details.cancel() preserves draft and pending input with zero callbacks
    mode = "cancel-details"
    await userEvent.keyboard("{Escape}")
    await waitForTick()
    await expect
      .element(screen.getByTestId("draft-value"))
      .toHaveTextContent("15:00")
    expect(onCancel).not.toHaveBeenCalled()
    expect(discardInput).not.toHaveBeenCalled()

    // Scenario 4: External open: true -> false -> true silently discards without resurrecting draft
    setExternalOpen!(false)
    await waitForTick()
    expect(onCancel).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onDirtyDismissAttempt).not.toHaveBeenCalled()
    expect(discardInput).toHaveBeenCalledTimes(1)

    setExternalOpen!(true)
    await expect
      .element(screen.getByTestId("draft-value"))
      .toHaveTextContent("09:00")
    await expect
      .element(screen.getByTestId("dirty-flag"))
      .toHaveTextContent("false")

    // Scenario 1: Accepted controlled Escape settles once per dismissPolicy="discard"
    await userEvent.click(screen.getByTestId("stage-15"))
    await expect
      .element(screen.getByTestId("draft-value"))
      .toHaveTextContent("15:00")
    discardInput.mockClear()
    mode = "accept"
    await userEvent.keyboard("{Escape}")
    await waitForTick()
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(discardInput).toHaveBeenCalledTimes(1)

    // Scenario 5: Explicit Apply settles once without duplicate callbacks
    setExternalOpen!(true)
    await userEvent.click(screen.getByTestId("stage-15"))
    onValueChange.mockClear()
    onCancel.mockClear()
    await userEvent.click(page.getByRole("button", { name: "Apply" }))
    await waitForTick()
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith("15:00")
    expect(onCancel).not.toHaveBeenCalled()

    // Scenario 6: Explicit Cancel settles once without duplicate callbacks
    setExternalOpen!(true)
    await userEvent.click(screen.getByTestId("stage-16"))
    onCancel.mockClear()
    await userEvent.click(page.getByRole("button", { name: "Cancel" }))
    await waitForTick()
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it("enforces cancelable onValueChange veto ordering before uncontrolled state mutation", async () => {
    await page.viewport(1280, 800)

    let veto = true
    const onValueChange = vi.fn((_next: string | null) => {
      if (veto) {
        return false
      }
      return undefined
    })

    function Harness() {
      return (
        <PickerShell<string | null>
          surface="popover"
          emptyValue={null}
          defaultValue="09:00"
          defaultOpen
          commitMode="immediate"
          onValueChange={onValueChange}
        >
          <PickerShellTrigger render={<Button variant="outline" />}>
            <PickerValue<string | null> placeholder="Pick" />
          </PickerShellTrigger>
          <PickerShellContent>
            <PickerShellHeader>
              <PickerShellTitle>Veto test</PickerShellTitle>
            </PickerShellHeader>
            <PickerPreset<string | null> value="11:00">11:00</PickerPreset>
          </PickerShellContent>
        </PickerShell>
      )
    }

    const screen = await render(<Harness />)

    // Vetoed select: value stays 09:00 and popover stays open
    await userEvent.click(page.getByRole("button", { name: "11:00" }))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith("11:00")
    await expect
      .element(screen.getByRole("button", { name: "09:00" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("button", { name: "11:00" }))
      .toBeVisible()

    // Allowed select: value mutates to 11:00 and popover closes
    veto = false
    await userEvent.click(page.getByRole("button", { name: "11:00" }))
    expect(onValueChange).toHaveBeenCalledTimes(2)
    await expect
      .element(screen.getByRole("button", { name: "11:00" }))
      .toBeVisible()
  })

  it("dissociates form='' fields from ancestor forms and reset listeners (D1)", async () => {
    const onAssociatedReset = vi.fn()
    const onDissociatedReset = vi.fn()

    function AssociatedField() {
      const controller = usePickerFormField({
        form: undefined,
        isControlled: false,
        defaultValue: "09:00",
        emptyValue: null,
        onFormReset: onAssociatedReset,
      })
      return (
        <PickerFormField
          controller={controller}
          name="associated"
          value="09:00"
        />
      )
    }

    function DissociatedField() {
      const controller = usePickerFormField({
        form: "",
        isControlled: false,
        defaultValue: "10:00",
        emptyValue: null,
        onFormReset: onDissociatedReset,
      })
      return (
        <PickerFormField
          controller={controller}
          name="dissociated"
          form=""
          value="10:00"
        />
      )
    }

    const screen = await render(
      <form data-testid="outer-form">
        <AssociatedField />
        <DissociatedField />
        <button type="reset">Reset</button>
      </form>,
    )

    const formEl = screen.getByTestId("outer-form").element() as HTMLFormElement
    const dissociatedInput = formEl.querySelector<HTMLInputElement>(
      'input[name="dissociated"]',
    )!
    expect(dissociatedInput.form).toBeNull()

    const fd = new FormData(formEl)
    expect(fd.get("associated")).toBe("09:00")
    expect(fd.get("dissociated")).toBeNull()

    await userEvent.click(screen.getByRole("button", { name: "Reset" }))
    await waitForTick()
    expect(onAssociatedReset).toHaveBeenCalledTimes(1)
    expect(onDissociatedReset).not.toHaveBeenCalled()
  })

  it("syncs custom element and function render ids across inline Panel, Popover, Drawer, and Sheet", async () => {
    // 1. Inline PickerPanel with element-form and function-form render ids
    function InlineHarness() {
      const [fnId, setFnId] = useState("inline-fn-desc-1")
      return (
        <div>
          <PickerShell<string | null>
            surface="popover"
            emptyValue={null}
            defaultValue="09:00"
            renderOverlay={({ children }) => <>{children}</>}
          >
            <PickerShellPanel>
              <PickerShellHeader>
                <PickerShellTitle render={<h3 id="inline-el-title" />}>
                  Inline Title
                </PickerShellTitle>
                <PickerShellDescription
                  render={(props) => <p {...props} id={fnId} />}
                >
                  Inline Description
                </PickerShellDescription>
              </PickerShellHeader>
            </PickerShellPanel>
          </PickerShell>
          <button
            type="button"
            data-testid="swap-id"
            onClick={() => setFnId("inline-fn-desc-2")}
          >
            Swap ID
          </button>
        </div>
      )
    }

    const inlineScreen = await render(<InlineHarness />)
    const panelEl = inlineScreen.container.querySelector(
      '[data-slot="picker-panel"]',
    )!
    expect(panelEl.getAttribute("aria-labelledby")).toBe("inline-el-title")
    expect(panelEl.getAttribute("aria-describedby")).toBe("inline-fn-desc-1")
    const inlineViolations = await runAxe(inlineScreen.container)
    expect(inlineViolations.violations).toHaveLength(0)

    await userEvent.click(inlineScreen.getByTestId("swap-id"))
    expect(panelEl.getAttribute("aria-describedby")).toBe("inline-fn-desc-2")
    inlineScreen.unmount()

    // 2. PickerShell renderOverlay + <Adaptive overlay={overlay}> across stock Popover, DrawerSurface, and SheetSurface
    function AdaptiveSurfaceOverlayHost({
      surface,
      open,
      onOpenChange,
      children,
    }: {
      readonly surface: "popover" | "drawer" | "sheet"
      readonly open: boolean
      readonly onOpenChange: (
        nextOpen: boolean,
        details: AdaptiveOverlayChangeEventDetails,
      ) => void
      readonly children: ReactNode
    }) {
      const overlay = useAdaptiveOverlay({ open, onOpenChange })
      const rootProps = overlay.getRootProps()
      const { modal: _popoverModal, ...popoverRootProps } = rootProps

      if (surface === "drawer") {
        return (
          <Adaptive
            overlay={overlay}
            base={
              <DrawerSurfaceRoot {...rootProps} edge="bottom">
                {children}
              </DrawerSurfaceRoot>
            }
          />
        )
      }
      if (surface === "sheet") {
        return (
          <Adaptive
            overlay={overlay}
            base={
              <SheetSurfaceRoot {...rootProps}>{children}</SheetSurfaceRoot>
            }
          />
        )
      }
      return (
        <Adaptive
          overlay={overlay}
          base={
            <Popover {...popoverRootProps} modal={false}>
              {children}
            </Popover>
          }
        />
      )
    }

    for (const surface of ["popover", "drawer", "sheet"] as const) {
      await page.viewport(surface === "popover" ? 1280 : 375, 812)
      const titleId = `resp-${surface}-title`
      const descId = `resp-${surface}-desc`

      const respScreen = await render(
        <PickerShell<string | null>
          surface={surface}
          emptyValue={null}
          defaultValue="09:00"
          defaultOpen
          renderOverlay={({ open, onOpenChange, children }) => (
            <AdaptiveSurfaceOverlayHost
              surface={surface}
              open={open}
              onOpenChange={(nextOpen, details) =>
                onOpenChange(
                  nextOpen,
                  details as Parameters<typeof onOpenChange>[1],
                )
              }
            >
              {children}
            </AdaptiveSurfaceOverlayHost>
          )}
        >
          {surface === "drawer" ? (
            <>
              <DrawerSurfaceTrigger
                edge="bottom"
                render={<Button variant="outline" />}
              >
                Open {surface}
              </DrawerSurfaceTrigger>
              <DrawerSurfaceContent edge="bottom">
                <DrawerSurfaceHeader edge="bottom">
                  <DrawerSurfaceTitle
                    edge="bottom"
                    render={(props) => <h2 {...props} id={titleId} />}
                  >
                    {surface} Title
                  </DrawerSurfaceTitle>
                  <DrawerSurfaceDescription
                    edge="bottom"
                    render={(props) => <p {...props} id={descId} />}
                  >
                    {surface} Description
                  </DrawerSurfaceDescription>
                </DrawerSurfaceHeader>
              </DrawerSurfaceContent>
            </>
          ) : surface === "sheet" ? (
            <>
              <SheetSurfaceTrigger
                edge="right"
                render={<Button variant="outline" />}
              >
                Open {surface}
              </SheetSurfaceTrigger>
              <SheetSurfaceContent edge="right">
                <SheetSurfaceHeader edge="right">
                  <SheetSurfaceTitle edge="right" render={<h2 id={titleId} />}>
                    {surface} Title
                  </SheetSurfaceTitle>
                  <SheetSurfaceDescription
                    edge="right"
                    render={<p id={descId} />}
                  >
                    {surface} Description
                  </SheetSurfaceDescription>
                </SheetSurfaceHeader>
              </SheetSurfaceContent>
            </>
          ) : (
            <>
              <PopoverTrigger render={<Button variant="outline" />}>
                Open {surface}
              </PopoverTrigger>
              <PopoverContent>
                <PopoverHeader>
                  <PopoverTitle id={titleId} render={<h2 />}>
                    {surface} Title
                  </PopoverTitle>
                  <PopoverDescription
                    id={descId}
                    render={(props) => <p {...props} />}
                  >
                    {surface} Description
                  </PopoverDescription>
                </PopoverHeader>
              </PopoverContent>
            </>
          )}
        </PickerShell>,
      )

      const dialog = page.getByRole("dialog")
      await expect.element(dialog).toBeVisible()
      const dialogEl = dialog.element()
      expect(dialogEl.getAttribute("aria-labelledby")).toBe(titleId)
      expect(dialogEl.getAttribute("aria-describedby")).toBe(descId)
      const respViolations = await runAxe(document.body)
      expect(respViolations.violations).toHaveLength(0)
      respScreen.unmount()
    }
  })

  it("hides inline trigger pre-paint and coordinates label htmlFor root id ownership cleanly", async () => {
    let parentRenderCount = 0

    function ExternalInput({ enabled }: { readonly enabled: boolean }) {
      const claimedId = usePickerRootIdOwner(
        "external-input",
        undefined,
        enabled,
      )
      const showTrigger = usePickerExternalInputTriggerGuard({
        componentName: "TestPicker",
        enabled: true,
      })
      return (
        <div>
          <input id={claimedId} data-testid="owned-input" aria-label="Time" />
          {showTrigger ? (
            <button type="button" data-testid="ext-trigger">
              Open
            </button>
          ) : null}
        </div>
      )
    }

    function InlineHarness() {
      parentRenderCount += 1
      const [inputEnabled, setInputEnabled] = useState(true)
      return (
        <div>
          <label htmlFor="root-field-id">Meeting time</label>
          <PickerShell<string | null>
            id="root-field-id"
            surface="popover"
            emptyValue={null}
            defaultValue="09:00"
            renderOverlay={({ children }) => <>{children}</>}
          >
            <ExternalInput enabled={inputEnabled} />
            <PickerShellPanel>
              <PickerShellHeader>
                <PickerShellTitle>Inline</PickerShellTitle>
              </PickerShellHeader>
            </PickerShellPanel>
          </PickerShell>
          <button
            type="button"
            data-testid="toggle-owner"
            onClick={() => setInputEnabled((prev) => !prev)}
          >
            Toggle
          </button>
        </div>
      )
    }

    const screen = await render(<InlineHarness />)
    const firstPaintTriggerPresent =
      screen.container.querySelector('[data-testid="ext-trigger"]') !== null

    // External overlay trigger is hidden pre-paint on inline picker (zero post-paint flicker)
    expect(firstPaintTriggerPresent).toBe(false)
    // Zero full-tree parent re-render on inline mount!
    expect(parentRenderCount).toBe(1)

    // <label htmlFor="root-field-id"> focuses the owning input
    const input = screen
      .getByTestId("owned-input")
      .element() as HTMLInputElement
    expect(input.id).toBe("root-field-id")
    await userEvent.click(screen.getByText("Meeting time"))
    expect(document.activeElement).toBe(input)

    // Toggling enabled=false releases root id without duplicate ids
    await userEvent.click(screen.getByTestId("toggle-owner"))
    expect(input.id).toBe("")
  })

  it("isolates shell chrome, explicit PickerValue, and click-only PickerPreset from Staged Draft edits", async () => {
    await page.viewport(1280, 800)

    let chromeRenderCount = 0
    let explicitValueRenders = 0
    let clickOnlyPresetRenders = 0

    const MemoChromeProbe = memo(function MemoChromeProbe() {
      usePickerShellChrome()
      chromeRenderCount += 1
      return <span data-testid="chrome-probe">chrome</span>
    })

    const MemoExplicitValue = memo(function MemoExplicitValue() {
      return (
        <PickerValue<string | null>
          value="Fixed Label"
          format={(v) => {
            explicitValueRenders += 1
            return v ?? ""
          }}
        />
      )
    })

    const MemoClickOnlyPreset = memo(function MemoClickOnlyPreset() {
      return (
        <PickerPreset<string | null>
          value="10:00"
          isActive={false}
          render={(props) => {
            clickOnlyPresetRenders += 1
            return <button type="button" {...props} />
          }}
        >
          10:00 Preset
        </PickerPreset>
      )
    })

    function DraftMutator() {
      const commit = useSelectionCommitContext<string | null>()
      return (
        <div>
          <span data-testid="draft-readout">
            {commit.state.value ?? "none"}
          </span>
          <button
            type="button"
            data-testid="stage-11"
            onClick={() => commit.actions.select("11:00")}
          >
            Stage 11:00
          </button>
          <button
            type="button"
            data-testid="stage-12"
            onClick={() => commit.actions.select("12:00")}
          >
            Stage 12:00
          </button>
        </div>
      )
    }

    const screen = await render(
      <PickerShell<string | null>
        surface="popover"
        emptyValue={null}
        defaultValue="09:00"
        commitMode="staged"
        defaultOpen
      >
        <PickerShellTrigger render={<Button variant="outline" />}>
          <MemoExplicitValue />
        </PickerShellTrigger>
        <PickerShellContent>
          <PickerShellHeader>
            <PickerShellTitle>Isolation</PickerShellTitle>
          </PickerShellHeader>
          <MemoChromeProbe />
          <MemoClickOnlyPreset />
          <DraftMutator />
          <PickerFooter />
        </PickerShellContent>
      </PickerShell>,
    )

    await expect.element(screen.getByTestId("chrome-probe")).toBeVisible()
    const chromeBefore = chromeRenderCount
    const valueBefore = explicitValueRenders
    const presetBefore = clickOnlyPresetRenders

    await userEvent.click(screen.getByTestId("stage-11"))
    await expect
      .element(screen.getByTestId("draft-readout"))
      .toHaveTextContent("11:00")
    await userEvent.click(screen.getByTestId("stage-12"))
    await expect
      .element(screen.getByTestId("draft-readout"))
      .toHaveTextContent("12:00")

    expect(chromeRenderCount).toBe(chromeBefore)
    expect(explicitValueRenders).toBe(valueBefore)
    expect(clickOnlyPresetRenders).toBe(presetBefore)
    await screen.unmount()

    // Verify AdaptiveTimePicker stabilizes inline responsive maps without JSON serialization
    const stringifySpy = vi.spyOn(JSON, "stringify")
    const parseSpy = vi.spyOn(JSON, "parse")
    function TimePickerStabilizeHarness() {
      const [tick, setTick] = useState(0)
      return (
        <div>
          <button
            type="button"
            data-testid="rerender-tp"
            onClick={() => setTick((t) => t + 1)}
          >
            Tick {tick}
          </button>
          <AdaptiveTimePicker
            responsive={{ base: "popover" }}
            defaultValue="09:00"
          >
            <AdaptiveTimePickerTrigger render={<Button variant="outline" />}>
              <AdaptiveTimePickerValue placeholder="Pick time" />
            </AdaptiveTimePickerTrigger>
            <AdaptiveTimePickerContent>
              <AdaptiveTimePickerHeader>
                <AdaptiveTimePickerTitle>Pick time</AdaptiveTimePickerTitle>
              </AdaptiveTimePickerHeader>
              <AdaptiveTimePickerColumns />
            </AdaptiveTimePickerContent>
          </AdaptiveTimePicker>
        </div>
      )
    }

    const tpScreen = await render(<TimePickerStabilizeHarness />)
    await userEvent.click(tpScreen.getByTestId("rerender-tp"))
    const serializedResponsiveCalls = stringifySpy.mock.calls.filter(([arg]) =>
      JSON.stringify(arg)?.includes("popover"),
    )
    expect(serializedResponsiveCalls).toHaveLength(0)
    expect(parseSpy).not.toHaveBeenCalled()
    stringifySpy.mockRestore()
    parseSpy.mockRestore()
  })

  it("computes 0px flex gap on standalone PickerShellContent (overriding stock PopoverContent gap-2.5)", async () => {
    const screen = await render(
      <main className="p-4">
        <PickerShell<string | null>
          surface="popover"
          emptyValue={null}
          defaultValue="09:00"
          defaultOpen
        >
          <PickerShellTrigger render={<Button variant="outline" />}>
            Open
          </PickerShellTrigger>
          <PickerShellContent data-testid="shell-popover-gap">
            <PickerShellHeader>
              <PickerShellTitle>Title</PickerShellTitle>
            </PickerShellHeader>
            <div>Body</div>
          </PickerShellContent>
        </PickerShell>
      </main>,
    )
    try {
      await expect.element(page.getByTestId("shell-popover-gap")).toBeVisible()
      const popup = page
        .getByTestId("shell-popover-gap")
        .element() as HTMLElement
      const computed = getComputedStyle(popup)
      expect(computed.rowGap).toBe("0px")
      expect(computed.columnGap).toBe("0px")
    } finally {
      await screen.unmount()
    }
  })

  it("mounts inline PickerShellPanel and sole usePickerRootIdOwner with zero post-mount re-renders and isolates chrome from open toggles", async () => {
    let panelBodyRenders = 0
    let soleOwnerRenders = 0
    let chromeRenders = 0
    let openObserverValue: boolean | null = null

    const MemoPanelChild = memo(function MemoPanelChild() {
      panelBodyRenders += 1
      return <span data-testid="panel-child">Body</span>
    })

    const MemoChromeOnly = memo(function MemoChromeOnly() {
      usePickerShellChrome()
      chromeRenders += 1
      return <span data-testid="chrome-only">Chrome</span>
    })

    function OpenObserver() {
      openObserverValue = usePickerShellOpen()
      return <span data-testid="open-state">{String(openObserverValue)}</span>
    }

    function SoleIdClaimant() {
      soleOwnerRenders += 1
      const id = usePickerRootIdOwner("external-input")
      return <input id={id} data-testid="sole-claimant" aria-label="Sole" />
    }

    function Harness() {
      const [open, setOpen] = useState(false)
      const [showDesc, setShowDesc] = useState(true)
      const [explicitLabelledBy, setExplicitLabelledBy] = useState<
        string | undefined
      >(undefined)
      return (
        <div>
          <button
            type="button"
            data-testid="toggle-open"
            onClick={() => setOpen((prev) => !prev)}
          >
            Toggle Open
          </button>
          <button
            type="button"
            data-testid="toggle-desc"
            onClick={() => setShowDesc((prev) => !prev)}
          >
            Toggle Desc
          </button>
          <button
            type="button"
            data-testid="set-explicit-label"
            onClick={() =>
              setExplicitLabelledBy((prev) =>
                prev === undefined ? "custom-ext-label" : undefined,
              )
            }
          >
            Toggle Explicit Label
          </button>
          <span id="custom-ext-label">External Label</span>
          <PickerShell<string | null>
            id="sole-root-id"
            surface="popover"
            emptyValue={null}
            defaultValue="09:00"
            open={open}
            onOpenChange={setOpen}
            renderOverlay={({ children }) => <>{children}</>}
          >
            <SoleIdClaimant />
            <MemoChromeOnly />
            <OpenObserver />
            <PickerShellPanel aria-labelledby={explicitLabelledBy}>
              <PickerShellHeader>
                <PickerShellTitle id="inline-panel-title">
                  Inline Heading
                </PickerShellTitle>
                {showDesc ? (
                  <PickerShellDescription id="inline-panel-desc">
                    Inline Description
                  </PickerShellDescription>
                ) : null}
              </PickerShellHeader>
              <MemoPanelChild />
            </PickerShellPanel>
          </PickerShell>
        </div>
      )
    }

    const screen = await render(<Harness />)
    try {
      const panelEl = screen.container.querySelector(
        '[data-slot="picker-panel"]',
      )!
      expect(panelEl.getAttribute("aria-labelledby")).toBe("inline-panel-title")
      expect(panelEl.getAttribute("aria-describedby")).toBe("inline-panel-desc")
      expect(
        (screen.getByTestId("sole-claimant").element() as HTMLInputElement).id,
      ).toBe("sole-root-id")
      // Zero synchronous post-mount setState re-renders
      expect(panelBodyRenders).toBe(1)
      expect(soleOwnerRenders).toBe(1)

      // Toggling open does not re-render PickerShellChromeContext-only consumers
      const chromeBeforeOpen = chromeRenders
      await userEvent.click(screen.getByTestId("toggle-open"))
      await expect
        .element(screen.getByTestId("open-state"))
        .toHaveTextContent("true")
      expect(chromeRenders).toBe(chromeBeforeOpen)

      // Explicit aria-labelledby takes precedence and restores registered title on removal
      await userEvent.click(screen.getByTestId("set-explicit-label"))
      expect(panelEl.getAttribute("aria-labelledby")).toBe("custom-ext-label")
      await userEvent.click(screen.getByTestId("set-explicit-label"))
      expect(panelEl.getAttribute("aria-labelledby")).toBe("inline-panel-title")

      // Unmounting Description removes aria-describedby cleanly
      await userEvent.click(screen.getByTestId("toggle-desc"))
      expect(panelEl.hasAttribute("aria-describedby")).toBe(false)
    } finally {
      await screen.unmount()
    }
  })

  it("elides unowned sr-only inputs while preserving nameless form reset and direct Field.Root inheritance", async () => {
    const screen = await render(
      <div>
        <form data-testid="nameless-form">
          <TimePicker defaultValue="14:30">
            <TimePickerTrigger data-testid="nameless-trigger">
              <TimePickerValue />
            </TimePickerTrigger>
            <TimePickerPreset value="09:00" data-testid="preset-09">
              09:00
            </TimePickerPreset>
          </TimePicker>
          <button type="reset">Reset Nameless</button>
        </form>
        <Field.Root name="meetingTime" invalid>
          <TimePicker defaultValue="10:15">
            <TimePickerTrigger data-testid="field-trigger">
              <TimePickerValue />
            </TimePickerTrigger>
          </TimePicker>
        </Field.Root>
      </div>,
    )
    try {
      const formEl = screen.getByTestId("nameless-form").element()
      // Unowned TimePicker emits ZERO sr-only <input> DOM nodes
      expect(formEl.querySelectorAll("input")).toHaveLength(0)

      // Mutating then resetting the enclosing <form> restores defaultValue via fallbackElementRef
      await userEvent.click(screen.getByTestId("preset-09"))
      await expect
        .element(screen.getByTestId("nameless-trigger"))
        .toHaveTextContent("09:00")
      await userEvent.click(
        screen.getByRole("button", { name: "Reset Nameless" }),
      )
      await waitForTick()
      await expect
        .element(screen.getByTestId("nameless-trigger"))
        .toHaveTextContent("14:30")

      // Direct Field.Root inherits name and invalid onto stock Input proxy
      const fieldInput = screen.container.querySelector<HTMLInputElement>(
        'input[name="meetingTime"]',
      )
      expect(fieldInput).not.toBeNull()
      expect(fieldInput?.value).toBe("10:15")
      expect(fieldInput?.getAttribute("aria-invalid")).toBe("true")
      expect(fieldInput?.hasAttribute("data-invalid")).toBe(true)
    } finally {
      await screen.unmount()
    }
  })

  it("attaches at most one ResizeObserver per scrollable column with zero getBoundingClientRect calls on resize ticks and settles batched scroll centering", async () => {
    await page.viewport(1280, 800)

    const OriginalResizeObserver = window.ResizeObserver
    const observerRecords: Array<{
      readonly callback: ResizeObserverCallback
      readonly observed: Element[]
      disconnected: boolean
    }> = []

    class TrackingResizeObserver implements ResizeObserver {
      private readonly record: {
        readonly callback: ResizeObserverCallback
        readonly observed: Element[]
        disconnected: boolean
      }
      constructor(callback: ResizeObserverCallback) {
        this.record = { callback, observed: [], disconnected: false }
        observerRecords.push(this.record)
      }
      observe(target: Element) {
        this.record.observed.push(target)
      }
      unobserve(target: Element) {
        const idx = this.record.observed.indexOf(target)
        if (idx !== -1) this.record.observed.splice(idx, 1)
      }
      disconnect() {
        this.record.disconnected = true
      }
    }

    window.ResizeObserver = TrackingResizeObserver
    const screen = await render(
      <AdaptiveTimePicker
        responsive={{ base: "popover" }}
        granularity="second"
        hourCycle={12}
        locale="en-US"
        defaultValue="14:30:45"
        defaultOpen
      >
        <AdaptiveTimePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveTimePickerValue placeholder="Pick time" />
        </AdaptiveTimePickerTrigger>
        <AdaptiveTimePickerContent>
          <AdaptiveTimePickerHeader>
            <AdaptiveTimePickerTitle>Pick time</AdaptiveTimePickerTitle>
          </AdaptiveTimePickerHeader>
          <AdaptiveTimePickerColumns />
        </AdaptiveTimePickerContent>
      </AdaptiveTimePicker>,
    )

    try {
      await expect.element(page.getByRole("dialog")).toBeVisible()
      // Wait 1 frame for batched centering to settle
      await new Promise((resolve) =>
        requestAnimationFrame(() => resolve(undefined)),
      )

      const columnLists = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[data-slot="time-picker-column-list"]',
        ),
      )
      expect(columnLists).toHaveLength(4)

      // Each scrollable column attaches AT MOST ONE ResizeObserver
      for (const list of columnLists) {
        const matchingObservers = observerRecords.filter((rec) =>
          rec.observed.includes(list),
        )
        expect(matchingObservers).toHaveLength(1)
      }

      // Multi-column scrollTop and overflow attributes settled cleanly
      expect(columnLists[0]!.scrollTop).toBeGreaterThan(0)
      expect(columnLists[1]!.scrollTop).toBeGreaterThan(0)
      expect(columnLists[2]!.scrollTop).toBeGreaterThan(0)
      expect(columnLists[1]!.hasAttribute("data-overflow-start")).toBe(true)
      expect(columnLists[1]!.hasAttribute("data-overflow-end")).toBe(true)

      // ResizeObserver ticks read entry.contentRect.height with ZERO getBoundingClientRect() calls
      const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect")
      for (const list of columnLists) {
        const rec = observerRecords.find((r) => r.observed.includes(list))!
        rec.callback(
          [
            {
              target: list,
              contentRect: { height: 220 } as DOMRectReadOnly,
            } as unknown as ResizeObserverEntry,
          ],
          {} as ResizeObserver,
        )
      }
      await Promise.resolve()
      expect(rectSpy).not.toHaveBeenCalled()
      rectSpy.mockRestore()
    } finally {
      await screen.unmount()
      window.ResizeObserver = OriginalResizeObserver
    }

    // All observers disconnected cleanly on unmount
    const columnObservers = observerRecords.filter((rec) =>
      rec.observed.some(
        (el) => el.getAttribute("data-slot") === "time-picker-column-list",
      ),
    )
    expect(columnObservers).toHaveLength(4)
    for (const rec of columnObservers) {
      expect(rec.disconnected).toBe(true)
    }
  })
})
