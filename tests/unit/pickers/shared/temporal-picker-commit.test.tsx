// @vitest-environment jsdom
import {
  act,
  useImperativeHandle,
  useLayoutEffect,
  useState,
  type ReactNode,
  type Ref,
} from "react"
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
  DatePicker,
  DatePickerValue,
} from "@/components/ui/shadcn-extended/date-picker"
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
  type TemporalPickerProps,
} from "@/components/ui/shadcn-extended/temporal-picker"
import { IncompleteFieldContext } from "@/components/ui/shadcn-extended/temporal-segments"
import {
  TimePicker,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"
import { createTestRoot } from "../../../setup/react-client"

interface StringPickerHandle {
  draft: string | null
  value: string | null
  open: boolean
  resetKey: number
  error: string | undefined
  setDraft: (next: string | null, finish?: boolean) => void
  setIncomplete: (incomplete: boolean) => void
}

function StringPickerProbe({
  ref,
  initialIncomplete = false,
}: {
  readonly ref?: Ref<StringPickerHandle>
  readonly initialIncomplete?: boolean
}) {
  const [incomplete, setIncomplete] = useState(initialIncomplete)
  const picker = useTemporalPicker<string, string | null>()
  useImperativeHandle(
    ref,
    () => ({
      draft: picker.draft,
      value: picker.value,
      open: picker.open,
      resetKey: picker.resetKey,
      error: picker.error,
      setDraft: picker.setDraft,
      setIncomplete,
    }),
    [
      picker.draft,
      picker.value,
      picker.open,
      picker.resetKey,
      picker.error,
      picker.setDraft,
    ],
  )
  return (
    <IncompleteFieldContext.Consumer>
      {(register) => (
        <div
          data-testid="incomplete-probe"
          ref={incomplete && register ? register : null}
        />
      )}
    </IncompleteFieldContext.Consumer>
  )
}

function StringTemporalPicker({
  children,
  ...props
}: TemporalPickerProps<string> & { readonly children?: ReactNode }) {
  return (
    <TemporalPicker<string, string | null>
      slot="time-picker"
      defaultValue="09:00"
      toDraft={(v) => v}
      resolve={(v) =>
        v === "invalid"
          ? { value: null, error: "Invalid value." }
          : { value: v }
      }
      format={(v) => v}
      serialize={(v) => v ?? ""}
      {...props}
    >
      {children}
    </TemporalPicker>
  )
}

function pressEscape(target: EventTarget = document.body) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    )
  })
}

function pressOutside(outside: HTMLElement) {
  act(() => {
    outside.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        button: 0,
      }),
    )
    outside.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        button: 0,
      }),
    )
    outside.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        button: 0,
      }),
    )
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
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
    for (const slot of [
      "selection-commit-clear",
      "selection-commit-reset",
      "selection-commit-cancel",
      "selection-commit-apply",
    ]) {
      const buttonTag = new RegExp(
        `<button[^>]*data-slot="${slot}"[^>]*>`,
      ).exec(stagedHtml)?.[0]
      expect(buttonTag).toContain('type="button"')
    }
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

describe("TemporalPicker lifecycle contracts", () => {
  it("latches staged mode for dirty staged drafts across commitMode flips and never shows Apply for transient invalid immediate drafts", () => {
    let handle!: StringPickerHandle
    const root = createTestRoot()
    const renderMode = (commitMode: "immediate" | "staged") =>
      root.render(
        <StringTemporalPicker commitMode={commitMode}>
          <TemporalPickerPanel>
            <StringPickerProbe
              ref={(next) => {
                if (next) handle = next
              }}
            />
            <TemporalPickerFooter visibility="always">
              <TemporalPickerClear />
              <TemporalPickerReset />
              <TemporalPickerApply />
            </TemporalPickerFooter>
          </TemporalPickerPanel>
        </StringTemporalPicker>,
      )

    renderMode("staged")
    const getBtn = (slot: string) =>
      root.container.querySelector<HTMLButtonElement>(`[data-slot="${slot}"]`)
    expect(getBtn("selection-commit-clear")?.disabled).toBe(false)
    expect(getBtn("selection-commit-reset")?.disabled).toBe(true)
    expect(getBtn("selection-commit-apply")?.disabled).toBe(false)

    // Dirty staged draft latches staged mode even when commitMode flips to immediate.
    act(() => {
      handle.setDraft("11:00")
    })
    renderMode("immediate")
    expect(
      root.container
        .querySelector('[data-slot="selection-commit-footer"]')
        ?.getAttribute("data-mode"),
    ).toBe("staged")
    expect(getBtn("selection-commit-apply")).not.toBeNull()
    expect(getBtn("selection-commit-reset")?.disabled).toBe(false)

    // Committing drops the dirty staged latch back to immediate mode.
    act(() => {
      getBtn("selection-commit-apply")!.click()
    })
    expect(handle.value).toBe("11:00")
    expect(getBtn("selection-commit-apply")).toBeNull()
    expect(
      root.container
        .querySelector('[data-slot="selection-commit-footer"]')
        ?.getAttribute("data-mode"),
    ).toBe("immediate")

    // Transient invalid immediate draft never flashes Apply or switches footer mode to staged.
    act(() => {
      handle.setDraft("invalid")
    })
    expect(handle.draft).toBe("invalid")
    expect(handle.error).toBe("Invalid value.")
    expect(getBtn("selection-commit-apply")).toBeNull()
    expect(
      root.container
        .querySelector('[data-slot="selection-commit-footer"]')
        ?.getAttribute("data-mode"),
    ).toBe("immediate")
  })

  it("blocks opening before onOpenChange without TemporalPickerContent and enforces dismissPolicy='prevent' and cancelable onOpenChange", () => {
    // 1. preventOpen cancels open before notifying onOpenChange when TemporalPickerContent is absent.
    const onOpenWithoutContent = vi.fn()
    let noContentHandle!: StringPickerHandle
    const noContentRoot = createTestRoot()
    noContentRoot.render(
      <StringTemporalPicker onOpenChange={onOpenWithoutContent}>
        <TemporalPickerTrigger>Open</TemporalPickerTrigger>
        <StringPickerProbe
          ref={(next) => {
            if (next) noContentHandle = next
          }}
        />
      </StringTemporalPicker>,
    )
    act(() => {
      noContentRoot.container.querySelector("button")!.click()
    })
    expect(onOpenWithoutContent).not.toHaveBeenCalled()
    expect(noContentHandle.open).toBe(false)

    // 2. dismissPolicy='prevent' blocks Escape and outside-press while dirty staged or incomplete.
    const onOpenChange = vi.fn()
    const onDirtyDismissAttempt = vi.fn()
    const onCancel = vi.fn()
    let handle!: StringPickerHandle
    const root = createTestRoot()

    const renderOverlay = (dismissPolicy: "prevent" | "discard") =>
      root.render(
        <div>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <StringTemporalPicker
            defaultOpen
            commitMode="staged"
            dismissPolicy={dismissPolicy}
            onOpenChange={onOpenChange}
            onDirtyDismissAttempt={onDirtyDismissAttempt}
            onCancel={onCancel}
          >
            <TemporalPickerTrigger>Open</TemporalPickerTrigger>
            <TemporalPickerContent>
              <StringPickerProbe
                ref={(next) => {
                  if (next) handle = next
                }}
              />
            </TemporalPickerContent>
          </StringTemporalPicker>
        </div>,
      )

    renderOverlay("prevent")
    const outside = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="outside"]',
    )!
    expect(handle.open).toBe(true)

    act(() => {
      handle.setDraft("11:00")
    })
    pressEscape()
    pressOutside(outside)
    expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(2)
    expect(onDirtyDismissAttempt.mock.calls[0]?.[0]?.reason).toBe("escape-key")
    expect(onDirtyDismissAttempt.mock.calls[1]?.[0]?.reason).toBe(
      "outside-press",
    )
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(handle.open).toBe(true)

    // 3. dismissPolicy='prevent' also blocks when clean draft has a mounted incomplete field.
    act(() => {
      handle.setDraft("09:00")
      handle.setIncomplete(true)
    })
    pressOutside(outside)
    pressEscape()
    expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(4)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(handle.open).toBe(true)

    // 4. Uncontrolled onOpenChange details.cancel() preserves open state and draft with zero onCancel.
    act(() => {
      handle.setIncomplete(false)
    })
    renderOverlay("discard")
    act(() => {
      handle.setDraft("14:00")
    })
    const resetBeforeVeto = handle.resetKey
    onOpenChange.mockImplementationOnce((_nextOpen, details) => {
      details.cancel()
    })
    pressOutside(outside)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(handle.open).toBe(true)
    expect(handle.draft).toBe("14:00")
    expect(handle.resetKey).toBe(resetBeforeVeto)
    expect(onCancel).not.toHaveBeenCalled()

    // 5. Allowed close settles once and closes.
    pressOutside(outside)
    expect(handle.open).toBe(false)
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(handle.resetKey).toBe(resetBeforeVeto + 1)
    expect(handle.draft).toBe("09:00")
  })

  it("handles dismissPolicy='commit' veto ordering, incomplete rejection, readOnly veto, and valid commit on Escape", () => {
    // 1. Vetoed by onOpenChange preserves draft and skips commit; incomplete field blocks commit and cancels.
    const onOpenChange = vi.fn()
    const onValueChange = vi.fn()
    const onCancel = vi.fn()
    let handle!: StringPickerHandle
    const root1 = createTestRoot()
    root1.render(
      <StringTemporalPicker
        defaultOpen
        commitMode="staged"
        dismissPolicy="commit"
        onOpenChange={onOpenChange}
        onValueChange={onValueChange}
        onCancel={onCancel}
      >
        <TemporalPickerTrigger>Open</TemporalPickerTrigger>
        <TemporalPickerContent>
          <StringPickerProbe
            ref={(next) => {
              if (next) handle = next
            }}
          />
        </TemporalPickerContent>
      </StringTemporalPicker>,
    )

    act(() => {
      handle.setDraft("15:00")
    })
    onOpenChange.mockImplementationOnce((_nextOpen, details) => {
      details.cancel()
    })
    pressEscape()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(handle.open).toBe(true)
    expect(handle.draft).toBe("15:00")

    const resetBeforeIncomplete = handle.resetKey
    act(() => {
      handle.setIncomplete(true)
    })
    pressEscape()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(handle.resetKey).toBe(resetBeforeIncomplete + 1)
    expect(handle.open).toBe(false)

    // 2. readOnly returning false from onCommitValue discards inputs without calling onValueChange or onCancel.
    const onReadOnlyValueChange = vi.fn()
    const onReadOnlyCancel = vi.fn()
    let roHandle!: StringPickerHandle
    const root2 = createTestRoot()
    const renderReadOnly = (readOnly: boolean) =>
      root2.render(
        <StringTemporalPicker
          defaultOpen
          commitMode="staged"
          dismissPolicy="commit"
          readOnly={readOnly}
          onValueChange={onReadOnlyValueChange}
          onCancel={onReadOnlyCancel}
        >
          <TemporalPickerTrigger>Open</TemporalPickerTrigger>
          <TemporalPickerContent>
            <StringPickerProbe
              ref={(next) => {
                if (next) roHandle = next
              }}
            />
          </TemporalPickerContent>
        </StringTemporalPicker>,
      )

    renderReadOnly(false)
    act(() => {
      roHandle.setDraft("16:00")
    })
    renderReadOnly(true)
    const resetBeforeReadOnly = roHandle.resetKey
    pressEscape()
    expect(onReadOnlyValueChange).not.toHaveBeenCalled()
    expect(onReadOnlyCancel).not.toHaveBeenCalled()
    expect(roHandle.resetKey).toBe(resetBeforeReadOnly + 1)
    expect(roHandle.open).toBe(false)

    // 3. Valid dirty draft commits cleanly on Escape.
    const onValidValueChange = vi.fn()
    const onValidCancel = vi.fn()
    let validHandle!: StringPickerHandle
    const root3 = createTestRoot()
    root3.render(
      <StringTemporalPicker
        defaultOpen
        commitMode="staged"
        dismissPolicy="commit"
        onValueChange={onValidValueChange}
        onCancel={onValidCancel}
      >
        <TemporalPickerTrigger>Open</TemporalPickerTrigger>
        <TemporalPickerContent>
          <StringPickerProbe
            ref={(next) => {
              if (next) validHandle = next
            }}
          />
        </TemporalPickerContent>
      </StringTemporalPicker>,
    )
    act(() => {
      validHandle.setDraft("17:00")
    })
    pressEscape()
    expect(onValidValueChange).toHaveBeenCalledExactlyOnceWith("17:00")
    expect(validHandle.value).toBe("17:00")
    expect(onValidCancel).not.toHaveBeenCalled()
    expect(validHandle.open).toBe(false)
  })

  it("enables Clear and Reset to discard incomplete segments on empty or at-default pickers while keeping invalid required actions blocked", () => {
    // 1. Required picker with valid defaultValue: Clear stays disabled/no-op, Reset enables to restore defaultValue without onValueChange.
    const onRequiredValueChange = vi.fn()
    let requiredHandle!: StringPickerHandle
    const requiredRoot = createTestRoot()
    requiredRoot.render(
      <StringTemporalPicker
        required
        commitMode="immediate"
        onValueChange={onRequiredValueChange}
      >
        <TemporalPickerPanel>
          <StringPickerProbe
            initialIncomplete
            ref={(next) => {
              if (next) requiredHandle = next
            }}
          />
          <TemporalPickerFooter visibility="always">
            <TemporalPickerClear data-testid="default-clear" />
            <TemporalPickerClear disabled={false} data-testid="force-clear" />
            <TemporalPickerReset data-testid="default-reset" />
          </TemporalPickerFooter>
        </TemporalPickerPanel>
      </StringTemporalPicker>,
    )
    expect(
      requiredRoot.container.querySelector<HTMLButtonElement>(
        '[data-testid="default-clear"]',
      )?.disabled,
    ).toBe(true)
    const requiredResetBefore = requiredHandle.resetKey
    act(() => {
      requiredRoot.container
        .querySelector<HTMLButtonElement>('[data-testid="force-clear"]')!
        .click()
    })
    expect(requiredHandle.resetKey).toBe(requiredResetBefore)
    expect(onRequiredValueChange).not.toHaveBeenCalled()
    expect(requiredHandle.value).toBe("09:00")

    const requiredResetBtn =
      requiredRoot.container.querySelector<HTMLButtonElement>(
        '[data-testid="default-reset"]',
      )!
    expect(requiredResetBtn.disabled).toBe(false)
    act(() => {
      requiredResetBtn.click()
    })
    expect(requiredHandle.resetKey).toBe(requiredResetBefore + 1)
    expect(onRequiredValueChange).not.toHaveBeenCalled()
    expect(requiredHandle.value).toBe("09:00")

    // 2. Optional empty picker with incomplete input: default Clear is enabled and discards partial segments without calling onValueChange.
    const onEmptyValueChange = vi.fn()
    let emptyHandle!: StringPickerHandle
    const emptyRoot = createTestRoot()
    emptyRoot.render(
      <StringTemporalPicker
        defaultValue={null}
        commitMode="immediate"
        onValueChange={onEmptyValueChange}
      >
        <TemporalPickerPanel>
          <StringPickerProbe
            initialIncomplete
            ref={(next) => {
              if (next) emptyHandle = next
            }}
          />
          <TemporalPickerFooter visibility="always">
            <TemporalPickerClear data-testid="default-clear" />
            <TemporalPickerReset data-testid="default-reset" />
          </TemporalPickerFooter>
        </TemporalPickerPanel>
      </StringTemporalPicker>,
    )
    const emptyClearBtn = emptyRoot.container.querySelector<HTMLButtonElement>(
      '[data-testid="default-clear"]',
    )!
    expect(emptyClearBtn.disabled).toBe(false)
    expect(
      emptyRoot.container.querySelector<HTMLButtonElement>(
        '[data-testid="default-reset"]',
      )?.disabled,
    ).toBe(false)
    const emptyResetBefore = emptyHandle.resetKey
    act(() => {
      emptyClearBtn.click()
    })
    expect(emptyHandle.resetKey).toBe(emptyResetBefore + 1)
    expect(onEmptyValueChange).not.toHaveBeenCalled()

    // 3. Required picker with defaultValue={null} and incomplete input: both Clear and Reset stay disabled and no-op even when forced.
    const onRequiredEmptyChange = vi.fn()
    let requiredEmptyHandle!: StringPickerHandle
    const requiredEmptyRoot = createTestRoot()
    requiredEmptyRoot.render(
      <StringTemporalPicker
        required
        defaultValue={null}
        commitMode="immediate"
        onValueChange={onRequiredEmptyChange}
      >
        <TemporalPickerPanel>
          <StringPickerProbe
            initialIncomplete
            ref={(next) => {
              if (next) requiredEmptyHandle = next
            }}
          />
          <TemporalPickerFooter visibility="always">
            <TemporalPickerClear data-testid="default-clear" />
            <TemporalPickerReset data-testid="default-reset" />
            <TemporalPickerReset disabled={false} data-testid="force-reset" />
          </TemporalPickerFooter>
        </TemporalPickerPanel>
      </StringTemporalPicker>,
    )
    expect(
      requiredEmptyRoot.container.querySelector<HTMLButtonElement>(
        '[data-testid="default-clear"]',
      )?.disabled,
    ).toBe(true)
    expect(
      requiredEmptyRoot.container.querySelector<HTMLButtonElement>(
        '[data-testid="default-reset"]',
      )?.disabled,
    ).toBe(true)
    const requiredEmptyResetBefore = requiredEmptyHandle.resetKey
    act(() => {
      requiredEmptyRoot.container
        .querySelector<HTMLButtonElement>('[data-testid="force-reset"]')!
        .click()
    })
    expect(requiredEmptyHandle.resetKey).toBe(requiredEmptyResetBefore)
    expect(onRequiredEmptyChange).not.toHaveBeenCalled()
  })

  it("keeps immediate setDraft(next, false) open and closes on setDraft(next, true)", () => {
    const onValueChange = vi.fn()
    let handle!: StringPickerHandle
    const root = createTestRoot()
    root.render(
      <StringTemporalPicker
        defaultOpen
        commitMode="immediate"
        onValueChange={onValueChange}
      >
        <TemporalPickerTrigger>Open</TemporalPickerTrigger>
        <TemporalPickerContent>
          <StringPickerProbe
            ref={(next) => {
              if (next) handle = next
            }}
          />
        </TemporalPickerContent>
      </StringTemporalPicker>,
    )

    expect(handle.open).toBe(true)
    act(() => {
      handle.setDraft("12:00", false)
    })
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("12:00")
    expect(handle.value).toBe("12:00")
    expect(handle.open).toBe(true)

    act(() => {
      handle.setDraft("13:00", true)
    })
    expect(onValueChange).toHaveBeenLastCalledWith("13:00")
    expect(handle.value).toBe("13:00")
    expect(handle.open).toBe(false)
  })

  it("arms controlled close before notifying, rolls back on cancel or throw, survives re-entrant close, and expires via RAF or queueMicrotask without setTimeout", () => {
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

    const onOpenChange = vi.fn()
    const onCancel = vi.fn()
    let handle!: StringPickerHandle
    const root = createTestRoot()
    const renderControlled = (open: boolean) =>
      root.render(
        <div>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <StringTemporalPicker
            open={open}
            commitMode="staged"
            dismissPolicy="discard"
            onOpenChange={onOpenChange}
            onCancel={onCancel}
          >
            <TemporalPickerTrigger>Open</TemporalPickerTrigger>
            <TemporalPickerContent>
              <StringPickerProbe
                ref={(next) => {
                  if (next) handle = next
                }}
              />
            </TemporalPickerContent>
          </StringTemporalPicker>
        </div>,
      )

    renderControlled(true)
    act(() => {
      handle.setDraft("15:00")
    })
    queuedFrames.clear()
    setTimeoutSpy.mockClear()
    rafSpy.mockClear()
    cafSpy.mockClear()

    // 1. Pending close is armed BEFORE onOpenChange runs and expires after 2 frames without setTimeout.
    let armedDuringNotify = false
    onOpenChange.mockImplementationOnce(() => {
      armedDuringNotify = queuedFrames.size === 1
    })
    pressEscape()
    expect(armedDuringNotify).toBe(true)
    expect(setTimeoutSpy).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()

    const [f1Id, f1Cb] = [...queuedFrames.entries()][0]!
    queuedFrames.delete(f1Id)
    f1Cb(16)
    expect(rafSpy).toHaveBeenCalledTimes(2)
    const secondId = [...queuedFrames.keys()][0]!

    // 2. New setDraft cancels the queued expiry frame immediately.
    act(() => {
      handle.setDraft("16:00")
    })
    expect(cafSpy).toHaveBeenCalledWith(secondId)
    expect(queuedFrames.size).toBe(0)

    // 3. Consumer veto (details.cancel) rolls back armed close immediately.
    onOpenChange.mockImplementationOnce((_nextOpen, details) => {
      expect(queuedFrames.size).toBe(1)
      details.cancel()
    })
    pressEscape()
    expect(queuedFrames.size).toBe(0)

    // 4. Consumer throw rolls back armed close immediately.
    const caughtErrors: unknown[] = []
    const onWindowError = (event: ErrorEvent) => {
      caughtErrors.push(event.error)
      event.preventDefault()
    }
    window.addEventListener("error", onWindowError)
    onOpenChange.mockImplementationOnce(() => {
      expect(queuedFrames.size).toBe(1)
      throw new Error("consumer boom")
    })
    try {
      pressEscape()
    } finally {
      window.removeEventListener("error", onWindowError)
    }
    expect(caughtErrors).toHaveLength(1)
    expect((caughtErrors[0] as Error).message).toBe("consumer boom")
    expect(queuedFrames.size).toBe(0)

    // 5. Re-entrant close isn't clobbered by outer details.cancel().
    const outside = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="outside"]',
    )!
    const callsBeforeReentrant = onOpenChange.mock.calls.length
    onOpenChange.mockImplementationOnce((_nextOpen, details) => {
      outside.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          button: 0,
        }),
      )
      outside.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          cancelable: true,
          button: 0,
        }),
      )
      outside.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          button: 0,
        }),
      )
      details.cancel()
    })
    pressEscape()
    expect(onOpenChange).toHaveBeenCalledTimes(callsBeforeReentrant + 2)
    expect(queuedFrames.size).toBe(1)

    // 6. Fallback to queueMicrotask when requestAnimationFrame is unavailable.
    const nativeQueueMicrotask = globalThis.queueMicrotask.bind(globalThis)
    const queuedMicrotasks: Array<() => void> = []
    const microtaskSpy = vi.fn((cb: () => void) => {
      queuedMicrotasks.push(cb)
    })
    setTimeoutSpy.mockClear()

    act(() => {
      handle.setDraft("17:00")
    })
    vi.stubGlobal("requestAnimationFrame", undefined)
    vi.stubGlobal("queueMicrotask", microtaskSpy)
    try {
      pressEscape()
    } finally {
      vi.stubGlobal("requestAnimationFrame", rafSpy)
      vi.stubGlobal("queueMicrotask", nativeQueueMicrotask)
    }
    expect(setTimeoutSpy).not.toHaveBeenCalled()
    expect(microtaskSpy).toHaveBeenCalled()
    while (queuedMicrotasks.length > 0) {
      queuedMicrotasks.shift()!()
    }

    // 7. External open: true -> false after expiration discards silently without calling onCancel.
    const resetBeforeClose = handle.resetKey
    renderControlled(false)
    expect(onCancel).not.toHaveBeenCalled()
    expect(handle.resetKey).toBe(resetBeforeClose + 1)
    expect(handle.draft).toBe("09:00")
  })

  it("settles controlled dismissal synchronously on Escape when onOpenChange calls flushSync(() => setOpen(next))", () => {
    const onCancel = vi.fn()
    const onValueChange = vi.fn()
    let handle!: StringPickerHandle

    function FlushSyncHarness() {
      const [open, setOpen] = useState(true)
      return (
        <StringTemporalPicker
          open={open}
          onOpenChange={(next) => {
            flushSync(() => setOpen(next))
          }}
          commitMode="staged"
          dismissPolicy="commit"
          onValueChange={onValueChange}
          onCancel={onCancel}
        >
          <TemporalPickerTrigger>Open</TemporalPickerTrigger>
          <TemporalPickerContent>
            <StringPickerProbe
              ref={(next) => {
                if (next) handle = next
              }}
            />
          </TemporalPickerContent>
        </StringTemporalPicker>
      )
    }

    const root = createTestRoot()
    root.render(<FlushSyncHarness />)
    act(() => {
      handle.setDraft("14:30")
    })
    pressEscape()
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("14:30")
    expect(onCancel).not.toHaveBeenCalled()
    expect(handle.open).toBe(false)
  })

  it("handles external TemporalPickerPanel without TemporalPickerContent explicit Cancel under dismissPolicy='commit' and explicit Apply under dismissPolicy='discard'", () => {
    const onCancel = vi.fn()
    const onValueChange = vi.fn()
    const onOpenChange = vi.fn()
    let handle!: StringPickerHandle
    let setHarnessOpen!: (next: boolean) => void
    let setHarnessDismissPolicy!: (
      next: "discard" | "commit" | "prevent",
    ) => void
    let setHarnessReadOnly!: (next: boolean) => void

    function ExternalPanelHarness() {
      const [open, setOpen] = useState(true)
      const [dismissPolicy, setDismissPolicy] = useState<
        "discard" | "commit" | "prevent"
      >("commit")
      const [readOnly, setReadOnly] = useState(false)
      useLayoutEffect(() => {
        setHarnessOpen = setOpen
        setHarnessDismissPolicy = setDismissPolicy
        setHarnessReadOnly = setReadOnly
      }, [])
      return (
        <StringTemporalPicker
          open={open}
          onOpenChange={(next, details) => {
            onOpenChange(next, details)
            flushSync(() => setOpen(next))
          }}
          commitMode="staged"
          dismissPolicy={dismissPolicy}
          readOnly={readOnly}
          onValueChange={onValueChange}
          onCancel={onCancel}
        >
          <TemporalPickerPanel>
            <StringPickerProbe
              ref={(next) => {
                if (next) handle = next
              }}
            />
            <TemporalPickerFooter>
              <TemporalPickerCancel />
              <TemporalPickerApply />
            </TemporalPickerFooter>
          </TemporalPickerPanel>
        </StringTemporalPicker>
      )
    }

    const root = createTestRoot()
    root.render(<ExternalPanelHarness />)
    const getCancelBtn = () =>
      root.container.querySelector<HTMLButtonElement>(
        '[data-slot="selection-commit-cancel"]',
      )!
    const getApplyBtn = () =>
      root.container.querySelector<HTMLButtonElement>(
        '[data-slot="selection-commit-apply"]',
      )!

    // 1. Explicit Cancel while dirty with dismissPolicy="commit":
    //    fires onCancel once, discards inputs once, never commits, and does not double-settle.
    const resetBeforeCancel = handle.resetKey
    act(() => {
      handle.setDraft("13:00")
    })
    act(() => {
      getCancelBtn().click()
    })
    expect(handle.open).toBe(false)
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(handle.resetKey).toBe(resetBeforeCancel + 1)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledTimes(1)

    // 2. Re-open with dismissPolicy="discard"; incomplete and readOnly block Apply cleanly.
    onCancel.mockClear()
    onValueChange.mockClear()
    onOpenChange.mockClear()
    act(() => {
      setHarnessDismissPolicy("discard")
      setHarnessOpen(true)
    })
    act(() => {
      handle.setDraft("15:00")
      handle.setIncomplete(true)
    })
    expect(getApplyBtn().disabled).toBe(true)
    expect(handle.open).toBe(true)

    act(() => {
      handle.setIncomplete(false)
      setHarnessReadOnly(true)
    })
    expect(getApplyBtn().disabled).toBe(true)
    expect(handle.open).toBe(true)

    // 3. Allowed explicit Apply with dismissPolicy="discard":
    //    commits once, closes, and explicit close suppresses settleDismissal/onCancel/resetKey bump.
    act(() => {
      setHarnessReadOnly(false)
    })
    const resetBeforeApply = handle.resetKey
    act(() => {
      getApplyBtn().click()
    })
    expect(handle.open).toBe(false)
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("15:00")
    expect(onCancel).not.toHaveBeenCalled()
    expect(handle.resetKey).toBe(resetBeforeApply)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
  })

  it("preserves re-entrant setDraft updates inside onValueChange across immediate selection, staged Apply, and dismissPolicy='commit'", () => {
    // 1. Immediate mode: re-entrant setDraft("invalid", false) inside onValueChange
    //    must not be clobbered by INACTIVE_DRAFT or auto-close.
    let immediateHandle!: StringPickerHandle
    const root1 = createTestRoot()
    root1.render(
      <StringTemporalPicker
        defaultOpen
        commitMode="immediate"
        onValueChange={(next) => {
          if (next === "12:00") {
            immediateHandle.setDraft("invalid", false)
          }
        }}
      >
        <TemporalPickerTrigger>Open</TemporalPickerTrigger>
        <TemporalPickerContent>
          <StringPickerProbe
            ref={(next) => {
              if (next) immediateHandle = next
            }}
          />
        </TemporalPickerContent>
      </StringTemporalPicker>,
    )
    act(() => {
      immediateHandle.setDraft("12:00", true)
    })
    expect(immediateHandle.open).toBe(true)
    expect(immediateHandle.draft).toBe("invalid")

    // 2. Staged Apply: re-entrant setDraft("18:00") inside onValueChange
    //    preserves the new staged draft and stays open.
    let stagedHandle!: StringPickerHandle
    const root2 = createTestRoot()
    root2.render(
      <StringTemporalPicker
        defaultOpen
        commitMode="staged"
        onValueChange={(next) => {
          if (next === "14:00") {
            stagedHandle.setDraft("18:00")
          }
        }}
      >
        <TemporalPickerTrigger>Open</TemporalPickerTrigger>
        <TemporalPickerContent>
          <StringPickerProbe
            ref={(next) => {
              if (next) stagedHandle = next
            }}
          />
          <TemporalPickerFooter>
            <TemporalPickerApply />
          </TemporalPickerFooter>
        </TemporalPickerContent>
      </StringTemporalPicker>,
    )
    act(() => {
      stagedHandle.setDraft("14:00")
    })
    act(() => {
      document
        .querySelector<HTMLButtonElement>(
          '[data-slot="selection-commit-apply"]',
        )!
        .click()
    })
    expect(stagedHandle.open).toBe(true)
    expect(stagedHandle.draft).toBe("18:00")

    // 3. dismissPolicy="commit" Escape: re-entrant setDraft("19:00") inside onValueChange
    //    must not be cleared back to the committed value.
    let dismissHandle!: StringPickerHandle
    const root3 = createTestRoot()
    root3.render(
      <StringTemporalPicker
        defaultOpen
        commitMode="staged"
        dismissPolicy="commit"
        onValueChange={(next) => {
          if (next === "16:00") {
            dismissHandle.setDraft("19:00")
          }
        }}
      >
        <TemporalPickerTrigger>Open</TemporalPickerTrigger>
        <TemporalPickerContent>
          <StringPickerProbe
            ref={(next) => {
              if (next) dismissHandle = next
            }}
          />
        </TemporalPickerContent>
      </StringTemporalPicker>,
    )
    act(() => {
      dismissHandle.setDraft("16:00")
    })
    pressEscape()
    expect(dismissHandle.draft).toBe("19:00")
  })
})

describe("TemporalPicker integration: discard mousedown guard, incomplete resume, and split-context stability", () => {
  it("prevents default on left-button mousedown for Clear/Reset/Cancel (not Apply) and keeps Title/Cancel stable across staged edits", () => {
    const titleRender = vi.fn()
    const cancelRender = vi.fn()
    let setDraftRef: ((next: Time | null) => void) | null = null

    function Controls() {
      const { setDraft, draft } = useTemporalPicker<Time, Time | null>()
      useLayoutEffect(() => {
        setDraftRef = setDraft
      }, [setDraft])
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
      const { setDraft, error } = useTemporalPicker<Time, Time | null>()
      useLayoutEffect(() => {
        toggleIncomplete = setIsIncomplete
        setDraftRef = setDraft
      }, [setDraft])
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

  it("keeps useTemporalPicker() context reference stable across parent re-renders in DatePicker and TimePicker while updating TemporalPickerValue immediately on locale or hourCycle changes", () => {
    const dateValue = new CalendarDate(2025, 6, 15)
    const timeValue = new Time(15, 30)
    const dateContexts: unknown[] = []
    const timeContexts: unknown[] = []
    let bumpParent!: () => void
    let setDateLocale!: (locale: string) => void
    let setTimeLocale!: (locale: string) => void
    let setTimeHourCycle!: (hourCycle: 12 | 24) => void

    function DateObserver() {
      dateContexts.push(useTemporalPicker<CalendarDate, CalendarDate | null>())
      return null
    }

    function TimeObserver() {
      timeContexts.push(useTemporalPicker<Time, Time | null>())
      return null
    }

    function Parent() {
      const [tick, setTick] = useState(0)
      const [dateLocale, updateDateLocale] = useState("en-US")
      const [timeLocale, updateTimeLocale] = useState("en-US")
      const [hourCycle, updateHourCycle] = useState<12 | 24>(12)
      useLayoutEffect(() => {
        bumpParent = () => setTick((n) => n + 1)
        setDateLocale = updateDateLocale
        setTimeLocale = updateTimeLocale
        setTimeHourCycle = updateHourCycle
      }, [])
      return (
        <div data-tick={tick}>
          <DatePicker value={dateValue} locale={dateLocale}>
            <DatePickerValue data-testid="date-value" />
            <DateObserver />
          </DatePicker>
          <TimePicker
            value={timeValue}
            locale={timeLocale}
            hourCycle={hourCycle}
          >
            <TimePickerValue data-testid="time-value" />
            <TimeObserver />
          </TimePicker>
        </div>
      )
    }

    const root = createTestRoot()
    root.render(<Parent />)

    const initialDateCtx = dateContexts.at(-1)
    const initialTimeCtx = timeContexts.at(-1)
    const getDateText = () =>
      root.container.querySelector('[data-testid="date-value"]')?.textContent
    const getTimeText = () =>
      root.container.querySelector('[data-testid="time-value"]')?.textContent

    expect(getDateText()).toBe("Jun 15, 2025")
    expect(getTimeText()).toBe("3:30 PM")

    // Unrelated parent re-render with stable props preserves context identity on both pickers.
    act(() => {
      bumpParent()
    })
    expect(dateContexts.at(-1)).toBe(initialDateCtx)
    expect(timeContexts.at(-1)).toBe(initialTimeCtx)

    // Changing locale immediately refreshes DatePickerValue and context reference.
    act(() => {
      setDateLocale("fr-FR")
    })
    expect(dateContexts.at(-1)).not.toBe(initialDateCtx)
    expect(getDateText()).toBe("15 juin 2025")
    // Unchanged sibling TimePicker keeps its context identity.
    expect(timeContexts.at(-1)).toBe(initialTimeCtx)

    // Changing hourCycle and locale immediately refreshes TimePickerValue.
    act(() => {
      setTimeHourCycle(24)
    })
    const twentyFourHourCtx = timeContexts.at(-1)
    expect(twentyFourHourCtx).not.toBe(initialTimeCtx)
    expect(getTimeText()).toBe("15:30")

    act(() => {
      setTimeLocale("fr-FR")
      setTimeHourCycle(12)
    })
    expect(timeContexts.at(-1)).not.toBe(twentyFourHourCtx)
    expect(getTimeText()).not.toBe("15:30")
  })

  it("stabilizes committedDraft across internal re-renders while distinguishing calendars, Date timestamps, arrays vs objects, and non-comparable objects", () => {
    const observedDrafts: unknown[] = []
    let toggleIncomplete: ((flag: boolean) => void) | null = null

    function DraftObserver<T, D>() {
      const [isIncomplete, setIsIncomplete] = useState(false)
      const { draft } = useTemporalPicker<T, D>()
      useLayoutEffect(() => {
        toggleIncomplete = setIsIncomplete
      }, [])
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
