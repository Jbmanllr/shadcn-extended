import { memo, useLayoutEffect, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { Button } from "@/components/ui/button"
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
} from "@/components/ui/picker-shell"
import { useSelectionCommitContext } from "@/components/ui/selection-commit"
import {
  ResponsivePickerShell,
  ResponsivePickerShellContent,
  ResponsivePickerShellDescription,
  ResponsivePickerShellHeader,
  ResponsivePickerShellTitle,
  ResponsivePickerShellTrigger,
} from "@/components/ui/responsive-picker-shell"
import type { ResponsivePopoverChangeEventDetails } from "@/components/ui/responsive-popover"
import {
  ResponsiveTimePicker,
  ResponsiveTimePickerColumns,
  ResponsiveTimePickerContent,
  ResponsiveTimePickerHeader,
  ResponsiveTimePickerTitle,
  ResponsiveTimePickerTrigger,
  ResponsiveTimePickerValue,
} from "@/components/ui/responsive-time-picker"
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

describe("PickerShell & ResponsivePickerShell hardening", () => {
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
        <ResponsivePickerShell<string | null>
          responsive={{ base: "popover" }}
          emptyValue={null}
          defaultValue="09:00"
          commitMode="staged"
          dismissPolicy={dismissPolicy}
          open={open}
          onOpenChange={(
            nextOpen: boolean,
            details: ResponsivePopoverChangeEventDetails,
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
          <ResponsivePickerShellTrigger render={<Button variant="outline" />}>
            <PickerValue<string | null> placeholder="Pick" />
          </ResponsivePickerShellTrigger>
          <ResponsivePickerShellContent>
            <ResponsivePickerShellHeader>
              <ResponsivePickerShellTitle>
                Controlled shell
              </ResponsivePickerShellTitle>
            </ResponsivePickerShellHeader>
            <PendingInputProbe />
            <PickerFooter>
              <PickerCancel>Cancel</PickerCancel>
              <PickerApply>Apply</PickerApply>
            </PickerFooter>
          </ResponsivePickerShellContent>
        </ResponsivePickerShell>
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
        <ResponsivePickerShell<string | null>
          responsive={{ base: "popover" }}
          emptyValue={null}
          defaultValue="09:00"
          defaultOpen
          commitMode="immediate"
          onValueChange={onValueChange}
        >
          <ResponsivePickerShellTrigger render={<Button variant="outline" />}>
            <PickerValue<string | null> placeholder="Pick" />
          </ResponsivePickerShellTrigger>
          <ResponsivePickerShellContent>
            <ResponsivePickerShellHeader>
              <ResponsivePickerShellTitle>Veto test</ResponsivePickerShellTitle>
            </ResponsivePickerShellHeader>
            <PickerPreset<string | null> value="11:00">11:00</PickerPreset>
          </ResponsivePickerShellContent>
        </ResponsivePickerShell>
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

    // 2. ResponsivePickerShell across Popover, Drawer, and Sheet
    for (const surface of ["popover", "drawer", "sheet"] as const) {
      await page.viewport(surface === "popover" ? 1280 : 375, 812)
      const titleId = `resp-${surface}-title`
      const descId = `resp-${surface}-desc`

      const respScreen = await render(
        <ResponsivePickerShell<string | null>
          responsive={{ base: surface }}
          emptyValue={null}
          defaultValue="09:00"
          defaultOpen
        >
          <ResponsivePickerShellTrigger render={<Button variant="outline" />}>
            Open {surface}
          </ResponsivePickerShellTrigger>
          <ResponsivePickerShellContent>
            <ResponsivePickerShellHeader>
              <ResponsivePickerShellTitle
                render={
                  surface === "drawer" ? (
                    (props) => <h2 {...props} id={titleId} />
                  ) : (
                    <h2 id={titleId} />
                  )
                }
              >
                {surface} Title
              </ResponsivePickerShellTitle>
              <ResponsivePickerShellDescription
                render={
                  surface === "sheet" ? (
                    <p id={descId} />
                  ) : (
                    (props) => <p {...props} id={descId} />
                  )
                }
              >
                {surface} Description
              </ResponsivePickerShellDescription>
            </ResponsivePickerShellHeader>
          </ResponsivePickerShellContent>
        </ResponsivePickerShell>,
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
      <ResponsivePickerShell<string | null>
        responsive={{ base: "popover" }}
        emptyValue={null}
        defaultValue="09:00"
        commitMode="staged"
        defaultOpen
      >
        <ResponsivePickerShellTrigger render={<Button variant="outline" />}>
          <MemoExplicitValue />
        </ResponsivePickerShellTrigger>
        <ResponsivePickerShellContent>
          <ResponsivePickerShellHeader>
            <ResponsivePickerShellTitle>Isolation</ResponsivePickerShellTitle>
          </ResponsivePickerShellHeader>
          <MemoChromeProbe />
          <MemoClickOnlyPreset />
          <DraftMutator />
          <PickerFooter />
        </ResponsivePickerShellContent>
      </ResponsivePickerShell>,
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

    // Verify ResponsiveTimePicker stabilizes inline responsive maps without JSON serialization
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
          <ResponsiveTimePicker
            responsive={{ base: "popover" }}
            defaultValue="09:00"
          >
            <ResponsiveTimePickerTrigger render={<Button variant="outline" />}>
              <ResponsiveTimePickerValue placeholder="Pick time" />
            </ResponsiveTimePickerTrigger>
            <ResponsiveTimePickerContent>
              <ResponsiveTimePickerHeader>
                <ResponsiveTimePickerTitle>Pick time</ResponsiveTimePickerTitle>
              </ResponsiveTimePickerHeader>
              <ResponsiveTimePickerColumns />
            </ResponsiveTimePickerContent>
          </ResponsiveTimePicker>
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
})
