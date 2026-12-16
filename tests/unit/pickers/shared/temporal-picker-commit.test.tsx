// @vitest-environment jsdom
import { act, useState, type RefObject } from "react"
import { flushSync } from "react-dom"
import { renderToString } from "react-dom/server"
import {
  BuddhistCalendar,
  CalendarDate,
  GregorianCalendar,
  JapaneseCalendar,
  parseZonedDateTime,
  Time,
  toCalendar,
  type ZonedDateTime,
} from "@internationalized/date"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  TemporalPicker,
  TemporalPickerApply,
  TemporalPickerCancel,
  TemporalPickerClear,
  TemporalPickerContent,
  TemporalPickerFooter,
  TemporalPickerPanel,
  TemporalPickerReset,
  TemporalPickerTitle,
  TemporalPickerTrigger,
  TemporalPickerValue,
  useTemporalPicker,
} from "@/components/ui/shadcn-extended/temporal-picker"
import {
  createOverlayContentStore,
  deriveTemporalCommitSnapshot,
  INACTIVE_DRAFT,
  useTemporalSession,
  type TemporalOverlayOpenDetails,
  type UseTemporalSessionResult,
} from "@/components/ui/shadcn-extended/temporal-picker-core"
import { IncompleteFieldContext } from "@/components/ui/shadcn-extended/temporal-segments"
import { createCancelableChangeDetails } from "@/lib/react-utils"
import { NOOP } from "@/lib/runtime-primitives"
import { createTestRoot, renderHook } from "../../../setup/react-client"

function makeEscapeDetails(): TemporalOverlayOpenDetails {
  return createCancelableChangeDetails({
    reason: "escape-key" as const,
    event: new KeyboardEvent("keydown", { key: "Escape" }),
    trigger: undefined,
    preventUnmountOnClose: NOOP,
  })
}

function makeOutsidePressDetails(): TemporalOverlayOpenDetails {
  return createCancelableChangeDetails({
    reason: "outside-press" as const,
    event: new MouseEvent("mousedown"),
    trigger: undefined,
    preventUnmountOnClose: NOOP,
  })
}

function makeTriggerPressDetails(): TemporalOverlayOpenDetails {
  return createCancelableChangeDetails({
    reason: "trigger-press" as const,
    event: new MouseEvent("click"),
    trigger: undefined,
    preventUnmountOnClose: NOOP,
  })
}

function makeNoneDetails(
  event: Event = new Event("none"),
): TemporalOverlayOpenDetails {
  return createCancelableChangeDetails({
    reason: "none" as const,
    event,
    trigger: undefined,
    preventUnmountOnClose: NOOP,
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("deriveTemporalCommitSnapshot", () => {
  const basePolicy = {
    emptyValue: null as string | null,
    resetValue: "09:00" as string | null,
    resolvedMode: "immediate" as const,
    isEqual: (a: string | null, b: string | null) => Object.is(a, b),
    isDraftValid: (value: string | null) => value !== "invalid",
  }

  it("derives value, dirty, empty, canCommit, canClear, canReset, and staged latch accurately", () => {
    const clean = deriveTemporalCommitSnapshot(
      basePolicy,
      "09:00",
      INACTIVE_DRAFT,
    )
    expect(clean).toEqual({
      value: "09:00",
      isDirty: false,
      isEmpty: false,
      canCommit: true,
      canClear: true,
      isClearAllowed: true,
      canReset: false,
      mode: "immediate",
    })

    // Dirty staged draft latches staged mode even if resolvedMode flipped to immediate.
    const dirtyStaged = deriveTemporalCommitSnapshot(basePolicy, "09:00", {
      active: true,
      value: "11:00",
      staged: true,
    })
    expect(dirtyStaged.isDirty).toBe(true)
    expect(dirtyStaged.mode).toBe("staged")
    expect(dirtyStaged.canReset).toBe(true)

    // Transient invalid immediate draft (e.g. half-range) never latches staged mode.
    const transientImmediate = deriveTemporalCommitSnapshot(
      basePolicy,
      "09:00",
      {
        active: true,
        value: "invalid",
        staged: false,
      },
    )
    expect(transientImmediate.isDirty).toBe(true)
    expect(transientImmediate.canCommit).toBe(false)
    expect(transientImmediate.mode).toBe("immediate")

    // Required policy forbids emptyValue, disabling clear even when non-empty.
    const requiredSnap = deriveTemporalCommitSnapshot(
      { ...basePolicy, isDraftValid: (v) => v !== null && v !== "invalid" },
      "09:00",
      INACTIVE_DRAFT,
    )
    expect(requiredSnap.isClearAllowed).toBe(false)
    expect(requiredSnap.canClear).toBe(false)
    expect(requiredSnap.canCommit).toBe(true)
  })
})

describe("TemporalPicker SSR, footer/action styling, and CSS custom-property gating", () => {
  it("hides default footer in immediate mode, shows Clear + Apply in staged mode, and respects visibility='always'", () => {
    const immediateHtml = renderToString(
      <TemporalPicker<Time, Time | null>
        slot="time-picker"
        defaultValue={new Time(9)}
        commitMode="immediate"
        toDraft={(v) => v}
        resolve={(v) => ({ value: v })}
        format={(v) => v.toString()}
        serialize={(v) => v?.toString() ?? ""}
      >
        <TemporalPickerFooter />
      </TemporalPicker>,
    )
    expect(immediateHtml).not.toContain('data-slot="selection-commit-footer"')

    const alwaysHtml = renderToString(
      <TemporalPicker<Time, Time | null>
        slot="time-picker"
        defaultValue={new Time(9)}
        commitMode="immediate"
        toDraft={(v) => v}
        resolve={(v) => ({ value: v })}
        format={(v) => v.toString()}
        serialize={(v) => v?.toString() ?? ""}
      >
        <TemporalPickerFooter visibility="always">
          <TemporalPickerClear />
          <TemporalPickerReset />
          <TemporalPickerCancel />
          <TemporalPickerApply />
        </TemporalPickerFooter>
      </TemporalPicker>,
    )
    expect(alwaysHtml).toContain('data-slot="selection-commit-footer"')
    expect(alwaysHtml).toContain('data-picker-zone="footer"')
    expect(alwaysHtml).toContain('data-mode="immediate"')
    expect(alwaysHtml).toContain('data-slot="selection-commit-clear"')
    expect(alwaysHtml).toContain('data-slot="selection-commit-reset"')
    expect(alwaysHtml).not.toContain('data-slot="selection-commit-apply"')
    expect(alwaysHtml).not.toContain('data-slot="selection-commit-cancel"')

    const stagedHtml = renderToString(
      <TemporalPicker<Time, Time | null>
        slot="time-picker"
        defaultValue={new Time(9)}
        commitMode="staged"
        toDraft={(v) => v}
        resolve={(v) => ({ value: v })}
        format={(v) => v.toString()}
        serialize={(v) => v?.toString() ?? ""}
      >
        <TemporalPickerFooter>
          <TemporalPickerClear>Wipe</TemporalPickerClear>
          <TemporalPickerReset>Default</TemporalPickerReset>
          <TemporalPickerCancel>Close</TemporalPickerCancel>
          <TemporalPickerApply>Confirm</TemporalPickerApply>
        </TemporalPickerFooter>
      </TemporalPicker>,
    )
    expect(stagedHtml).toContain('data-slot="selection-commit-footer"')
    expect(stagedHtml).toContain('data-mode="staged"')
    expect(stagedHtml).toContain(">Wipe<")
    expect(stagedHtml).toContain(">Default<")
    expect(stagedHtml).toContain(">Close<")
    expect(stagedHtml).toContain(">Confirm<")
    // Discard actions carry data-selection-commit-discard-input; Apply does not.
    expect(
      stagedHtml.match(/data-selection-commit-discard-input=""/g),
    ).toHaveLength(3)
    const applyTag =
      /<button[^>]*data-slot="selection-commit-apply"[^>]*>/.exec(
        stagedHtml,
      )?.[0]
    expect(applyTag).not.toContain("data-selection-commit-discard-input")
  })

  it("omits bg-popover on footer, omits px-4 on actions, and gates 44px touch targets with :where() custom property", () => {
    const html = renderToString(
      <TemporalPicker<Time, Time | null>
        slot="time-picker"
        defaultValue={new Time(9)}
        commitMode="staged"
        toDraft={(v) => v}
        resolve={(v) => ({ value: v })}
        format={(v) => v.toString()}
        serialize={(v) => v?.toString() ?? ""}
      >
        <TemporalPickerFooter />
      </TemporalPicker>,
    )

    const footerTag = /<div[^>]*data-slot="selection-commit-footer"[^>]*>/.exec(
      html,
    )?.[0]
    expect(footerTag).toContain("border-t")
    expect(footerTag).toContain("border-border")
    expect(footerTag).not.toContain("bg-popover")

    const applyTag =
      /<button[^>]*data-slot="selection-commit-apply"[^>]*>/.exec(html)?.[0]
    expect(applyTag).not.toContain("px-4")
    expect(applyTag).toContain("[--selection-commit-action-min:auto]")
    expect(applyTag).toContain(
      "any-pointer-coarse:[--selection-commit-action-min:2.75rem]",
    )
    expect(applyTag).toContain(
      "data-[surface=drawer]:[--selection-commit-action-min:2.75rem]",
    )
    expect(applyTag).toContain(
      "data-[surface=sheet]:[--selection-commit-action-min:2.75rem]",
    )
    expect(applyTag).toContain(
      "[:where(&amp;)]:min-h-(--selection-commit-action-min)",
    )
    expect(applyTag).toContain(
      "[:where(&amp;)]:min-w-(--selection-commit-action-min)",
    )
    expect(applyTag).toContain(
      "min-h-(--picker-target,var(--selection-commit-action-min))",
    )
  })

  it("derives Clear and Reset disabled states from required and defaultValue", () => {
    const html = renderToString(
      <TemporalPicker<Time, Time | null>
        slot="time-picker"
        defaultValue={new Time(9)}
        required
        commitMode="staged"
        toDraft={(v) => v}
        resolve={(v) => ({ value: v })}
        format={(v) => v.toString()}
        serialize={(v) => v?.toString() ?? ""}
      >
        <TemporalPickerFooter>
          <TemporalPickerClear />
          <TemporalPickerReset />
          <TemporalPickerApply />
        </TemporalPickerFooter>
      </TemporalPicker>,
    )
    expect(html).toMatch(
      /data-slot="selection-commit-clear"[^>]*disabled=""|disabled=""[^>]*data-slot="selection-commit-clear"/,
    )
    expect(html).toMatch(
      /data-slot="selection-commit-reset"[^>]*disabled=""|disabled=""[^>]*data-slot="selection-commit-reset"/,
    )
  })
})

describe("useTemporalSession lifecycle contracts", () => {
  interface HarnessProps {
    open?: boolean
    commitMode?: "immediate" | "staged"
    dismissPolicy?: "discard" | "commit" | "prevent"
    incomplete?: boolean
    preventOpen?: boolean
    isDraftValid?: (v: string | null) => boolean
  }

  function setupSession(
    overrides: Partial<
      Parameters<typeof useTemporalSession<string | null>>[0]
    > = {},
    initialProps: HarnessProps = {},
  ) {
    let committed: string | null = "09:00"
    const contentStore = createOverlayContentStore()
    contentStore.register()
    const popoverActionsRef: RefObject<null> = { current: null }
    const onCommitValue = vi.fn((next: string | null) => {
      committed = next
    })
    const onDiscardInputs = vi.fn()
    const onCancel = vi.fn()
    const onDirtyDismissAttempt = vi.fn()
    const onOpenChange = vi.fn()

    const hook = renderHook(
      (props: HarnessProps) =>
        useTemporalSession<string | null>({
          open: props.open,
          defaultOpen: true,
          onOpenChange,
          preventOpen: props.preventOpen ?? false,
          closeOnSelect: true,
          commitMode: props.commitMode ?? "staged",
          dismissPolicy: props.dismissPolicy ?? "discard",
          onDirtyDismissAttempt,
          onCancel,
          committedValue: committed,
          getCommittedValue: () => committed,
          emptyValue: null,
          resetValue: "09:00",
          isEqual: (a, b) => Object.is(a, b),
          isDraftValid: props.isDraftValid ?? ((v) => v !== "invalid"),
          isIncomplete: () => props.incomplete ?? false,
          onCommitValue,
          onDiscardInputs,
          contentStore,
          popoverActionsRef,
          ...overrides,
        }),
      {
        open: undefined,
        commitMode: "staged",
        dismissPolicy: "discard",
        incomplete: false,
        preventOpen: false,
        ...initialProps,
      },
    )

    return {
      hook,
      getCommitted: () => committed,
      setCommittedExternal: (next: string | null) => {
        committed = next
      },
      onCommitValue,
      onDiscardInputs,
      onCancel,
      onDirtyDismissAttempt,
      onOpenChange,
    }
  }

  it("enforces cancelable onOpenChange veto ordering, preventOpen, and dismissPolicy='prevent' while dirty or incomplete", () => {
    const s = setupSession()
    s.hook.rerender({
      open: undefined,
      commitMode: "staged",
      dismissPolicy: "prevent",
      incomplete: false,
      preventOpen: true,
    })

    // 1. preventOpen cancels nextOpen=true before notifying onOpenChange
    const openDetails = makeTriggerPressDetails()
    act(() => {
      s.hook.current.onOverlayOpenChange(true, openDetails)
    })
    expect(openDetails.isCanceled).toBe(true)
    expect(s.onOpenChange).not.toHaveBeenCalled()

    // 2. dismissPolicy='prevent' blocks Escape & Alt+ArrowUp keydown while dirty staged
    s.hook.rerender({
      open: undefined,
      commitMode: "staged",
      dismissPolicy: "prevent",
      incomplete: false,
      preventOpen: false,
    })
    act(() => {
      s.hook.current.actions.select("11:00")
    })
    expect(s.hook.current.snapshot.isDirty).toBe(true)

    for (const details of [
      makeEscapeDetails(),
      makeOutsidePressDetails(),
      makeNoneDetails(
        new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true }),
      ),
    ]) {
      act(() => {
        s.hook.current.onOverlayOpenChange(false, details)
      })
      expect(details.isCanceled).toBe(true)
    }
    expect(s.onDirtyDismissAttempt).toHaveBeenCalledTimes(3)
    expect(s.onOpenChange).not.toHaveBeenCalled()
    expect(s.hook.current.open).toBe(true)

    // 3. dismissPolicy='prevent' also blocks when clean draft has an incomplete segment
    act(() => {
      s.hook.current.actions.select("09:00")
    })
    s.hook.rerender({
      open: undefined,
      commitMode: "staged",
      dismissPolicy: "prevent",
      incomplete: true,
      preventOpen: false,
    })
    const incompleteDismiss = makeOutsidePressDetails()
    act(() => {
      s.hook.current.onOverlayOpenChange(false, incompleteDismiss)
    })
    expect(incompleteDismiss.isCanceled).toBe(true)
    expect(s.onDirtyDismissAttempt).toHaveBeenCalledTimes(4)

    // 4. Consumer onOpenChange details.cancel() aborts uncontrolled close & draft settlement
    s.hook.rerender({
      open: undefined,
      commitMode: "staged",
      dismissPolicy: "discard",
      incomplete: false,
      preventOpen: false,
    })
    act(() => {
      s.hook.current.actions.select("14:00")
    })
    s.onOpenChange.mockImplementationOnce((_open, details) => {
      details.cancel()
    })
    const vetoed = makeOutsidePressDetails()
    act(() => {
      s.hook.current.onOverlayOpenChange(false, vetoed)
    })
    expect(vetoed.isCanceled).toBe(true)
    expect(s.hook.current.open).toBe(true)
    expect(s.hook.current.snapshot.value).toBe("14:00")
    expect(s.onCancel).not.toHaveBeenCalled()

    // 5. Allowed dismissal settles and closes
    const allowed = makeOutsidePressDetails()
    act(() => {
      s.hook.current.onOverlayOpenChange(false, allowed)
    })
    expect(allowed.isCanceled).toBe(false)
    expect(s.hook.current.open).toBe(false)
    expect(s.onCancel).toHaveBeenCalledTimes(1)
    expect(s.onDiscardInputs).toHaveBeenCalledTimes(1)
  })

  it("handles dismissPolicy='commit' ordering, veto rollback, and incomplete rejection", () => {
    const s = setupSession()
    s.hook.rerender({
      open: undefined,
      commitMode: "staged",
      dismissPolicy: "commit",
      incomplete: false,
    })
    act(() => {
      s.hook.current.actions.select("15:00")
    })

    // Vetoed close in onOpenChange must not commit
    s.onOpenChange.mockImplementationOnce((_open, details) => details.cancel())
    act(() => {
      s.hook.current.onOverlayOpenChange(false, makeOutsidePressDetails())
    })
    expect(s.onCommitValue).not.toHaveBeenCalled()
    expect(s.hook.current.snapshot.value).toBe("15:00")

    // Incomplete input prevents commit on dismiss and discards inputs + fires onCancel
    s.hook.rerender({
      open: undefined,
      commitMode: "staged",
      dismissPolicy: "commit",
      incomplete: true,
    })
    act(() => {
      s.hook.current.onOverlayOpenChange(false, makeOutsidePressDetails())
    })
    expect(s.onCommitValue).not.toHaveBeenCalled()
    expect(s.onCancel).toHaveBeenCalledTimes(1)
    expect(s.onDiscardInputs).toHaveBeenCalledTimes(1)

    // Vetoed onCommitValue returning false discards inputs without calling onCancel
    const vetoCommit = vi.fn(() => false as const)
    const s2 = setupSession({ onCommitValue: vetoCommit })
    s2.hook.rerender({
      open: undefined,
      commitMode: "staged",
      dismissPolicy: "commit",
      incomplete: false,
    })
    act(() => {
      s2.hook.current.actions.select("16:00")
    })
    act(() => {
      s2.hook.current.onOverlayOpenChange(false, makeOutsidePressDetails())
    })
    expect(vetoCommit).toHaveBeenCalledWith("16:00")
    expect(s2.onDiscardInputs).toHaveBeenCalledTimes(1)
    expect(s2.onCancel).not.toHaveBeenCalled()

    // Valid dismissal commits cleanly
    const s3 = setupSession()
    s3.hook.rerender({
      open: undefined,
      commitMode: "staged",
      dismissPolicy: "commit",
      incomplete: false,
    })
    act(() => {
      s3.hook.current.actions.select("17:00")
    })
    act(() => {
      s3.hook.current.onOverlayOpenChange(false, makeOutsidePressDetails())
    })
    expect(s3.onCommitValue).toHaveBeenCalledWith("17:00")
    expect(s3.getCommitted()).toBe("17:00")
    expect(s3.onCancel).not.toHaveBeenCalled()
  })

  it("treats clear() as a strict no-op when clearing is forbidden and discards incomplete inputs when already empty", () => {
    const sRequired = setupSession()
    sRequired.hook.rerender({
      open: undefined,
      commitMode: "immediate",
      dismissPolicy: "discard",
      incomplete: true,
      isDraftValid: (v) => v !== null,
    })
    act(() => {
      sRequired.hook.current.actions.clear()
    })
    expect(sRequired.onDiscardInputs).not.toHaveBeenCalled()
    expect(sRequired.onCommitValue).not.toHaveBeenCalled()

    const sEmpty = setupSession()
    sEmpty.setCommittedExternal(null)
    sEmpty.hook.rerender({
      open: undefined,
      commitMode: "immediate",
      dismissPolicy: "discard",
      incomplete: true,
    })
    act(() => {
      sEmpty.hook.current.actions.clear()
    })
    expect(sEmpty.onDiscardInputs).toHaveBeenCalledTimes(1)
    expect(sEmpty.onCommitValue).not.toHaveBeenCalled()
  })

  it("enforces onCommitValue veto ordering before clearing draft and closing in immediate mode", () => {
    let veto = true
    const onCommit = vi.fn((_next: string | null) => (veto ? false : undefined))
    const s = setupSession(
      { onCommitValue: onCommit },
      { commitMode: "immediate", dismissPolicy: "discard", incomplete: false },
    )

    act(() => {
      s.hook.current.actions.select("12:00")
    })
    expect(onCommit).toHaveBeenCalledWith("12:00")
    expect(s.hook.current.open).toBe(true)

    veto = false
    act(() => {
      s.hook.current.actions.select("12:00", { close: false })
    })
    expect(s.hook.current.open).toBe(true)

    act(() => {
      s.hook.current.actions.select("13:00", { close: true })
    })
    expect(s.hook.current.open).toBe(false)
  })

  it("arms controlled close before notifying (supporting flushSync), rolls back on cancel/throw, and expires via RAF or queueMicrotask without setTimeout", () => {
    const queuedFrames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextFrameId++
      queuedFrames.set(id, cb)
      return id
    })
    const cafSpy = vi.fn((id: number) => {
      queuedFrames.delete(id)
    })
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")
    vi.stubGlobal("requestAnimationFrame", rafSpy)
    vi.stubGlobal("cancelAnimationFrame", cafSpy)

    const s = setupSession()
    s.hook.rerender({
      open: true,
      commitMode: "staged",
      dismissPolicy: "discard",
    })
    act(() => {
      s.hook.current.actions.select("15:00")
    })
    setTimeoutSpy.mockClear()
    rafSpy.mockClear()
    cafSpy.mockClear()

    // 1. Pending close is armed BEFORE onOpenChange runs and expires after 2 frames
    let armedDuringNotify = false
    s.onOpenChange.mockImplementationOnce(() => {
      armedDuringNotify = queuedFrames.size === 1
    })
    act(() => {
      s.hook.current.onOverlayOpenChange(false, makeEscapeDetails())
    })
    expect(armedDuringNotify).toBe(true)
    expect(setTimeoutSpy).not.toHaveBeenCalled()
    expect(s.onCancel).not.toHaveBeenCalled()

    const [f1Id, f1Cb] = [...queuedFrames.entries()][0]!
    queuedFrames.delete(f1Id)
    f1Cb(16)
    expect(rafSpy).toHaveBeenCalledTimes(2)
    const secondId = [...queuedFrames.keys()][0]!

    // New action cancels queued frame immediately
    act(() => {
      s.hook.current.actions.select("16:00")
    })
    expect(cafSpy).toHaveBeenCalledWith(secondId)
    expect(queuedFrames.size).toBe(0)

    // 2. Consumer veto rolls back armed close immediately
    s.onOpenChange.mockImplementationOnce((_open, details) => {
      expect(queuedFrames.size).toBe(1)
      details.cancel()
    })
    act(() => {
      s.hook.current.onOverlayOpenChange(false, makeOutsidePressDetails())
    })
    expect(queuedFrames.size).toBe(0)

    // 3. Consumer throw rolls back armed close immediately
    s.onOpenChange.mockImplementationOnce(() => {
      expect(queuedFrames.size).toBe(1)
      throw new Error("consumer boom")
    })
    expect(() =>
      s.hook.current.onOverlayOpenChange(false, makeOutsidePressDetails()),
    ).toThrow("consumer boom")
    expect(queuedFrames.size).toBe(0)

    // 4. Re-entrant close isn't clobbered by outer veto
    s.onOpenChange.mockImplementationOnce((_open, details) => {
      s.hook.current.onOverlayOpenChange(false, makeOutsidePressDetails())
      details.cancel()
    })
    act(() => {
      s.hook.current.onOverlayOpenChange(false, makeEscapeDetails())
    })
    expect(queuedFrames.size).toBe(1)

    // 5. Fallback to queueMicrotask when requestAnimationFrame is unavailable
    const queuedMicrotasks: Array<() => void> = []
    const microtaskSpy = vi.fn((cb: () => void) => {
      queuedMicrotasks.push(cb)
    })
    vi.stubGlobal("requestAnimationFrame", undefined)
    vi.stubGlobal("queueMicrotask", microtaskSpy)
    setTimeoutSpy.mockClear()

    act(() => {
      s.hook.current.actions.select("17:00")
    })
    act(() => {
      s.hook.current.onOverlayOpenChange(false, makeEscapeDetails())
    })
    expect(setTimeoutSpy).not.toHaveBeenCalled()
    expect(microtaskSpy).toHaveBeenCalledTimes(1)
    queuedMicrotasks.shift()!()

    // External open: true -> false after expiration discards silently (no onCancel)
    s.hook.rerender({
      open: false,
      commitMode: "staged",
      dismissPolicy: "discard",
    })
    expect(s.onCancel).not.toHaveBeenCalled()
    expect(s.onDiscardInputs).toHaveBeenCalledTimes(1)
    expect(s.hook.current.snapshot.isDirty).toBe(false)
  })

  it("settles controlled dismissal synchronously when onOpenChange calls flushSync(() => setOpen(false))", () => {
    const onCancel = vi.fn()
    const onCommit = vi.fn()
    let captured: UseTemporalSessionResult<string | null> | null = null
    const contentStore = createOverlayContentStore()
    contentStore.register()

    function FlushSyncHarness() {
      const [open, setOpen] = useState(true)
      captured = useTemporalSession<string | null>({
        open,
        onOpenChange: (next) => {
          flushSync(() => setOpen(next))
        },
        preventOpen: false,
        closeOnSelect: true,
        commitMode: "staged",
        dismissPolicy: "commit",
        onCancel,
        committedValue: "09:00",
        getCommittedValue: () => "09:00",
        emptyValue: null,
        resetValue: "09:00",
        isEqual: Object.is,
        isDraftValid: () => true,
        isIncomplete: () => false,
        onCommitValue: onCommit,
        onDiscardInputs: NOOP,
        contentStore,
        popoverActionsRef: { current: null },
      })
      return <div data-open={String(open)} />
    }

    const root = createTestRoot()
    root.render(<FlushSyncHarness />)
    act(() => {
      captured!.actions.select("14:30")
    })
    act(() => {
      captured!.onOverlayOpenChange(false, makeOutsidePressDetails())
    })
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("14:30")
    expect(onCancel).not.toHaveBeenCalled()
  })

  it("handles controlled-open explicit commit() and cancel() without double onCancel/settleDismissal and returns false on veto or incomplete", () => {
    const onCancel = vi.fn()
    const onCommit = vi.fn()
    const onDiscardInputs = vi.fn()
    const onOpenChange = vi.fn()
    let captured: UseTemporalSessionResult<string | null> | null = null
    let setHarnessOpen: ((next: boolean) => void) | null = null
    let setHarnessIncomplete: ((next: boolean) => void) | null = null
    let setHarnessDismissPolicy:
      ((next: "discard" | "commit" | "prevent") => void) | null = null
    let commitVeto = false
    // Unmounted PopoverContent (external surface) exercises explicit close via
    // onOverlayOpenChange -> schedulePendingControlledClose(details, true).
    const contentStore = createOverlayContentStore()
    contentStore.markMounted()

    function ControlledExplicitHarness() {
      const [open, setOpen] = useState(true)
      const [incomplete, setIncomplete] = useState(false)
      const [dismissPolicy, setDismissPolicy] = useState<
        "discard" | "commit" | "prevent"
      >("commit")
      setHarnessOpen = setOpen
      setHarnessIncomplete = setIncomplete
      setHarnessDismissPolicy = setDismissPolicy
      captured = useTemporalSession<string | null>({
        open,
        onOpenChange: (next, details) => {
          onOpenChange(next, details)
          flushSync(() => setOpen(next))
        },
        preventOpen: false,
        closeOnSelect: true,
        commitMode: "staged",
        dismissPolicy,
        onCancel,
        committedValue: "09:00",
        getCommittedValue: () => "09:00",
        emptyValue: null,
        resetValue: "09:00",
        isEqual: Object.is,
        isDraftValid: (v) => v !== "invalid",
        isIncomplete: () => incomplete,
        onCommitValue: (next) => {
          onCommit(next)
          return commitVeto ? false : undefined
        },
        onDiscardInputs,
        contentStore,
        popoverActionsRef: { current: null },
      })
      return <div data-open={String(open)} />
    }

    const root = createTestRoot()
    root.render(<ControlledExplicitHarness />)

    // 1. Explicit cancel() while dirty with dismissPolicy="commit":
    //    must fire onCancel once, onDiscardInputs once, never commit, and not double-settle on open: true -> false.
    act(() => {
      captured!.actions.select("13:00")
    })
    act(() => {
      captured!.actions.cancel()
    })
    expect(captured!.open).toBe(false)
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onDiscardInputs).toHaveBeenCalledTimes(1)
    expect(onCommit).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledTimes(1)

    // 2. Re-open with dismissPolicy="discard"; test commit() incomplete & veto returning false.
    onCancel.mockClear()
    onCommit.mockClear()
    onDiscardInputs.mockClear()
    onOpenChange.mockClear()
    act(() => {
      setHarnessDismissPolicy!("discard")
      setHarnessOpen!(true)
    })
    act(() => {
      captured!.actions.select("15:00")
    })

    // Incomplete input makes commit() return false without closing or committing.
    act(() => {
      setHarnessIncomplete!(true)
    })
    let commitResult = true
    act(() => {
      commitResult = captured!.actions.commit()
    })
    expect(commitResult).toBe(false)
    expect(onCommit).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(captured!.open).toBe(true)
    expect(captured!.snapshot.value).toBe("15:00")

    // Vetoed onCommitValue returning false makes commit() return false and preserves dirty draft.
    act(() => {
      setHarnessIncomplete!(false)
    })
    commitVeto = true
    act(() => {
      commitResult = captured!.actions.commit()
    })
    expect(commitResult).toBe(false)
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("15:00")
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(captured!.open).toBe(true)
    expect(captured!.snapshot.isDirty).toBe(true)

    // 3. Allowed explicit commit() with dismissPolicy="discard":
    //    commits once, closes, and pending.explicit === true prevents settleDismissal/onCancel/onDiscardInputs.
    onCommit.mockClear()
    commitVeto = false
    act(() => {
      commitResult = captured!.actions.commit()
    })
    expect(commitResult).toBe(true)
    expect(captured!.open).toBe(false)
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("15:00")
    expect(onCancel).not.toHaveBeenCalled()
    expect(onDiscardInputs).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledTimes(1)
  })

  it("preserves re-entrant onCommitValue draft updates via transitionSeqRef across immediate select, staged commit, and dismissPolicy='commit'", () => {
    // 1. Immediate mode select(): re-entrant select("invalid") inside onCommitValue
    //    must not be clobbered by INACTIVE_DRAFT or closeExplicitly().
    let sImmediateRef: ReturnType<typeof setupSession> | null = null
    const sImmediate = setupSession(
      {
        onCommitValue: (next) => {
          if (next === "12:00") {
            sImmediateRef!.hook.current.actions.select("invalid", {
              close: false,
            })
          }
        },
      },
      { commitMode: "immediate", dismissPolicy: "discard" },
    )
    sImmediateRef = sImmediate
    act(() => {
      sImmediate.hook.current.actions.select("12:00", { close: true })
    })
    expect(sImmediate.hook.current.open).toBe(true)
    expect(sImmediate.hook.current.snapshot.value).toBe("invalid")

    // 2. Staged mode commit(): re-entrant select("18:00") inside onCommitValue
    //    must return true while preserving the new staged draft and staying open.
    let sStagedRef: ReturnType<typeof setupSession> | null = null
    const sStaged = setupSession(
      {
        onCommitValue: (next) => {
          if (next === "14:00") {
            sStagedRef!.hook.current.actions.select("18:00")
          }
        },
      },
      { commitMode: "staged", dismissPolicy: "discard" },
    )
    sStagedRef = sStaged
    act(() => {
      sStaged.hook.current.actions.select("14:00")
    })
    let commitOutcome = false
    act(() => {
      commitOutcome = sStaged.hook.current.actions.commit()
    })
    expect(commitOutcome).toBe(true)
    expect(sStaged.hook.current.open).toBe(true)
    expect(sStaged.hook.current.snapshot.value).toBe("18:00")
    expect(sStaged.hook.current.snapshot.isDirty).toBe(true)

    // 3. dismissPolicy="commit" settleDismissal(): re-entrant select("19:00") inside
    //    onCommitValue must not be cleared back to INACTIVE_DRAFT.
    let sDismissRef: ReturnType<typeof setupSession> | null = null
    const sDismiss = setupSession(
      {
        onCommitValue: (next) => {
          if (next === "16:00") {
            sDismissRef!.hook.current.actions.select("19:00")
          }
        },
      },
      { commitMode: "staged", dismissPolicy: "commit" },
    )
    sDismissRef = sDismiss
    act(() => {
      sDismiss.hook.current.actions.select("16:00")
    })
    act(() => {
      sDismiss.hook.current.onOverlayOpenChange(
        false,
        makeOutsidePressDetails(),
      )
    })
    expect(sDismiss.hook.current.snapshot.value).toBe("19:00")
    expect(sDismiss.hook.current.snapshot.isDirty).toBe(true)
  })
})

describe("TemporalPicker integration: discard mousedown guard, incomplete resume, and split-context stability", () => {
  it("prevents default on left-button mousedown for Clear/Reset/Cancel (not Apply) and keeps Title/Cancel stable across staged edits", () => {
    const titleRender = vi.fn()
    const cancelRender = vi.fn()
    let setDraftRef: ((next: Time | null) => void) | null = null

    function Controls() {
      const { setDraft, draft } = useTemporalPicker<Time, Time | null>()
      setDraftRef = setDraft
      return <output data-testid="draft">{draft?.toString() ?? "empty"}</output>
    }

    function ObservedTitle() {
      titleRender()
      return <TemporalPickerTitle>Schedule</TemporalPickerTitle>
    }

    function ObservedCancel() {
      cancelRender()
      return <TemporalPickerCancel>Cancel</TemporalPickerCancel>
    }

    const root = createTestRoot()
    root.render(
      <TemporalPicker<Time, Time | null>
        slot="time-picker"
        defaultValue={new Time(9)}
        commitMode="staged"
        toDraft={(v) => v}
        resolve={(v) => ({ value: v })}
        format={(v) => v.toString()}
        serialize={(v) => v?.toString() ?? ""}
      >
        <TemporalPickerTrigger>
          <TemporalPickerValue />
        </TemporalPickerTrigger>
        <TemporalPickerPanel>
          <ObservedTitle />
          <Controls />
          <TemporalPickerFooter>
            <TemporalPickerClear />
            <TemporalPickerReset />
            <ObservedCancel />
            <TemporalPickerApply />
          </TemporalPickerFooter>
        </TemporalPickerPanel>
        <TemporalPickerContent />
      </TemporalPicker>,
    )

    const clearBtn = root.container.querySelector(
      '[data-slot="selection-commit-clear"]',
    ) as HTMLButtonElement
    const resetBtn = root.container.querySelector(
      '[data-slot="selection-commit-reset"]',
    ) as HTMLButtonElement
    const cancelBtn = root.container.querySelector(
      '[data-slot="selection-commit-cancel"]',
    ) as HTMLButtonElement
    const applyBtn = root.container.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement

    for (const btn of [clearBtn, cancelBtn]) {
      const ev = new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        button: 0,
      })
      btn.dispatchEvent(ev)
      expect(ev.defaultPrevented).toBe(true)
    }
    const applyEv = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      button: 0,
    })
    applyBtn.dispatchEvent(applyEv)
    expect(applyEv.defaultPrevented).toBe(false)

    const beforeTitle = titleRender.mock.calls.length
    const beforeCancel = cancelRender.mock.calls.length
    act(() => {
      setDraftRef!(new Time(11))
    })
    expect(
      root.container.querySelector('[data-testid="draft"]')?.textContent,
    ).toBe("11:00:00")
    expect(titleRender).toHaveBeenCalledTimes(beforeTitle)
    expect(cancelRender).toHaveBeenCalledTimes(beforeCancel)

    // Now that draft differs from defaultValue, Reset is enabled and also guards mousedown.
    expect(resetBtn.disabled).toBe(false)
    const resetEv = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      button: 0,
    })
    resetBtn.dispatchEvent(resetEv)
    expect(resetEv.defaultPrevented).toBe(true)
  })

  it("gates Apply and resumes a pending edit when a connected incomplete field completes", () => {
    const onValueChange = vi.fn()
    let setDraftRef: ((next: Time | null, finish?: boolean) => void) | null =
      null
    let toggleIncomplete: ((flag: boolean) => void) | null = null

    function FieldSim() {
      const [isIncomplete, setIsIncomplete] = useState(false)
      toggleIncomplete = setIsIncomplete
      const { setDraft, error } = useTemporalPicker<Time, Time | null>()
      setDraftRef = setDraft
      return (
        <IncompleteFieldContext.Consumer>
          {(register) => (
            <div
              data-testid="field-sim"
              ref={isIncomplete && register ? register : null}
              data-error={error ?? ""}
            />
          )}
        </IncompleteFieldContext.Consumer>
      )
    }

    const root = createTestRoot()
    root.render(
      <TemporalPicker<Time, Time | null>
        slot="time-picker"
        defaultValue={new Time(9)}
        commitMode="immediate"
        onValueChange={onValueChange}
        toDraft={(v) => v}
        resolve={(v) => ({ value: v })}
        format={(v) => v.toString()}
        serialize={(v) => v?.toString() ?? ""}
      >
        <TemporalPickerPanel>
          <FieldSim />
          <TemporalPickerFooter visibility="always">
            <TemporalPickerClear />
            <TemporalPickerReset />
          </TemporalPickerFooter>
        </TemporalPickerPanel>
      </TemporalPicker>,
    )

    // Enter incomplete state, issue a draft edit, then complete the segment.
    act(() => {
      toggleIncomplete!(true)
    })
    expect(
      root.container
        .querySelector('[data-testid="field-sim"]')
        ?.getAttribute("data-error"),
    ).toBe("Complete all segments.")

    act(() => {
      setDraftRef!(new Time(12), false)
    })
    expect(onValueChange).not.toHaveBeenCalled()

    act(() => {
      toggleIncomplete!(false)
    })
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(new Time(12))
  })

  it("stabilizes committedDraft across internal re-renders while distinguishing calendars, Date timestamps, arrays vs objects, and non-comparable objects", () => {
    const observedDrafts: unknown[] = []
    let toggleIncomplete: ((flag: boolean) => void) | null = null

    function DraftObserver<T, D>() {
      const [isIncomplete, setIsIncomplete] = useState(false)
      toggleIncomplete = setIsIncomplete
      const { draft } = useTemporalPicker<T, D>()
      observedDrafts.push(draft)
      return (
        <IncompleteFieldContext.Consumer>
          {(register) => (
            <div ref={isIncomplete && register ? register : null} />
          )}
        </IncompleteFieldContext.Consumer>
      )
    }

    // 1. Composite { start, end } + Time(9,0) vs Time(9,0,0,0) + internal re-render stability
    type TimeRangeDraft = {
      readonly start: Time | null
      readonly end: Time | null
    }
    const rangeRoot = createTestRoot()
    const renderRange = (value: TimeRangeDraft | null) =>
      rangeRoot.render(
        <TemporalPicker<TimeRangeDraft, TimeRangeDraft>
          slot="time-range-picker"
          value={value}
          toDraft={(v) =>
            v ? { start: v.start, end: v.end } : { start: null, end: null }
          }
          resolve={(d) => ({ value: d })}
          format={() => ""}
          serialize={() => ["", ""]}
        >
          <DraftObserver<TimeRangeDraft, TimeRangeDraft> />
        </TemporalPicker>,
      )

    renderRange({ start: new Time(9, 0), end: new Time(10, 0) })
    const initialRangeDraft = observedDrafts.at(-1)

    // Internal re-render from incomplete field registration must keep draft identity stable
    act(() => {
      toggleIncomplete!(true)
    })
    expect(observedDrafts.at(-1)).toBe(initialRangeDraft)
    act(() => {
      toggleIncomplete!(false)
    })
    expect(observedDrafts.at(-1)).toBe(initialRangeDraft)

    // Equivalent Time(9,0,0,0) inside a fresh { start, end } wrapper keeps draft identity stable
    renderRange({ start: new Time(9, 0, 0, 0), end: new Time(10, 0, 0, 0) })
    expect(observedDrafts.at(-1)).toBe(initialRangeDraft)

    // Distinct millisecond updates draft identity
    renderRange({ start: new Time(9, 0, 0, 500), end: new Time(10, 0) })
    expect(observedDrafts.at(-1)).not.toBe(initialRangeDraft)

    // 2. Composite { date, time, offset } draft stability
    type DateTimeDraft = {
      readonly date: CalendarDate | null
      readonly time: Time | null
      readonly offset?: number | undefined
    }
    observedDrafts.length = 0
    const dtRoot = createTestRoot()
    const renderDateTime = (value: DateTimeDraft | null) =>
      dtRoot.render(
        <TemporalPicker<DateTimeDraft, DateTimeDraft>
          slot="date-time-picker"
          value={value}
          toDraft={(v) =>
            v
              ? { date: v.date, time: v.time, offset: v.offset }
              : { date: null, time: null }
          }
          resolve={(d) => ({ value: d })}
          format={() => ""}
          serialize={() => ""}
        >
          <DraftObserver<DateTimeDraft, DateTimeDraft> />
        </TemporalPicker>,
      )

    renderDateTime({
      date: new CalendarDate(2025, 1, 15),
      time: new Time(9, 0),
      offset: 3_600_000,
    })
    const initialDtDraft = observedDrafts.at(-1)

    renderDateTime({
      date: new CalendarDate(2025, 1, 15),
      time: new Time(9, 0, 0, 0),
      offset: 3_600_000,
    })
    expect(observedDrafts.at(-1)).toBe(initialDtDraft)

    renderDateTime({
      date: new CalendarDate(2025, 1, 15),
      time: new Time(9, 0),
      offset: 7_200_000,
    })
    expect(observedDrafts.at(-1)).not.toBe(initialDtDraft)

    // 3. CalendarDate & ZonedDateTime across calendars (Gregorian vs Buddhist vs Japanese)
    observedDrafts.length = 0
    const calRoot = createTestRoot()
    const renderCalendar = (value: CalendarDate | ZonedDateTime | null) =>
      calRoot.render(
        <TemporalPicker<
          CalendarDate | ZonedDateTime,
          CalendarDate | ZonedDateTime | null
        >
          slot="date-picker"
          value={value}
          toDraft={(v) => v}
          resolve={(d) => ({ value: d })}
          format={(v) => v.toString()}
          serialize={(v) => v?.toString() ?? ""}
        >
          <DraftObserver<
            CalendarDate | ZonedDateTime,
            CalendarDate | ZonedDateTime | null
          > />
        </TemporalPicker>,
      )

    const gregorianDate = new CalendarDate(new GregorianCalendar(), 2025, 1, 15)
    const buddhistDate = toCalendar(gregorianDate, new BuddhistCalendar())
    const japaneseDate = toCalendar(gregorianDate, new JapaneseCalendar())
    expect(String(buddhistDate)).toBe(String(gregorianDate))

    renderCalendar(gregorianDate)
    const gregorianDraft = observedDrafts.at(-1)

    renderCalendar(buddhistDate)
    const buddhistDraft = observedDrafts.at(-1) as CalendarDate
    expect(buddhistDraft).not.toBe(gregorianDraft)
    expect(buddhistDraft.calendar.identifier).toBe("buddhist")

    // Equal Buddhist calendar date preserves identity
    renderCalendar(toCalendar(gregorianDate, new BuddhistCalendar()))
    expect(observedDrafts.at(-1)).toBe(buddhistDraft)

    renderCalendar(japaneseDate)
    const japaneseDraft = observedDrafts.at(-1) as CalendarDate
    expect(japaneseDraft).not.toBe(buddhistDraft)
    expect(japaneseDraft.calendar.identifier).toBe("japanese")

    const gregorianZdt = parseZonedDateTime("2025-01-15T09:00:00[Europe/Paris]")
    const buddhistZdt = toCalendar(gregorianZdt, new BuddhistCalendar())
    renderCalendar(gregorianZdt)
    const gregorianZdtDraft = observedDrafts.at(-1) as ZonedDateTime
    expect(gregorianZdtDraft.calendar.identifier).toBe("gregory")

    renderCalendar(buddhistZdt)
    const buddhistZdtDraft = observedDrafts.at(-1) as ZonedDateTime
    expect(buddhistZdtDraft).not.toBe(gregorianZdtDraft)
    expect(buddhistZdtDraft.calendar.identifier).toBe("buddhist")

    // 4. Date timestamps, arrays vs plain objects, prototype mismatches, and non-function compare
    class CustomBox {
      readonly a: number
      constructor(a: number) {
        this.a = a
      }
    }

    observedDrafts.length = 0
    const miscRoot = createTestRoot()
    const renderMisc = (value: unknown) =>
      miscRoot.render(
        <TemporalPicker<unknown, unknown>
          slot="misc-picker"
          value={value}
          toDraft={(v) => v}
          resolve={(d) => ({ value: d })}
          format={() => ""}
          serialize={() => ""}
        >
          <DraftObserver<unknown, unknown> />
        </TemporalPicker>,
      )

    renderMisc(new Date(1_736_931_600_000))
    const dateDraft1 = observedDrafts.at(-1)
    renderMisc(new Date(1_736_931_600_000))
    expect(observedDrafts.at(-1)).toBe(dateDraft1)

    renderMisc(new Date(1_736_931_600_001))
    const dateDraft2 = observedDrafts.at(-1) as Date
    expect(dateDraft2).not.toBe(dateDraft1)
    expect(dateDraft2.getTime()).toBe(1_736_931_600_001)

    renderMisc(new Date(Number.NaN))
    const nanDateDraft = observedDrafts.at(-1)
    renderMisc(new Date(Number.NaN))
    expect(observedDrafts.at(-1)).toBe(nanDateDraft)

    // Arrays vs equal arrays vs different arrays vs array-shaped plain objects
    renderMisc(["a", "b"])
    const arrDraft1 = observedDrafts.at(-1)
    renderMisc(["a", "b"])
    expect(observedDrafts.at(-1)).toBe(arrDraft1)

    renderMisc(["a"])
    const arrSingleDraft = observedDrafts.at(-1)
    expect(arrSingleDraft).not.toBe(arrDraft1)

    renderMisc({ 0: "a" })
    const objIndexedDraft = observedDrafts.at(-1)
    expect(objIndexedDraft).not.toBe(arrSingleDraft)
    expect(Array.isArray(objIndexedDraft)).toBe(false)

    // Prototype equality guard: class instance vs plain object with same own keys
    renderMisc(new CustomBox(1))
    const boxDraft = observedDrafts.at(-1)
    renderMisc({ a: 1 })
    expect(observedDrafts.at(-1)).not.toBe(boxDraft)

    // compare branch requires typeof b.compare === "function"
    renderMisc({ compare: () => 0 })
    const comparableDraft = observedDrafts.at(-1)
    renderMisc({ compare: 42 })
    expect(observedDrafts.at(-1)).not.toBe(comparableDraft)
  })
})
