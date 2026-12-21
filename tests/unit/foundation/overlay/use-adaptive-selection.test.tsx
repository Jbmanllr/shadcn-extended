// @vitest-environment jsdom
import {
  act,
  createElement,
  startTransition,
  StrictMode,
  useState,
} from "react"
import { flushSync } from "react-dom"
import { describe, expect, it, vi } from "vitest"

import { Accordion } from "@/components/ui/accordion"
import { Tabs } from "@/components/ui/tabs"
import {
  useAdaptiveSelection,
  type AdaptiveSelectionChangeEventDetails,
  type UseAdaptiveSelectionResult,
} from "@/hooks/use-adaptive-selection"

import { createTestRoot, renderHook } from "../../../setup/react-client"

function createCancelableDetails(
  reason = "none",
): AdaptiveSelectionChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: new Event("change"),
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

describe("useAdaptiveSelection<T>", () => {
  it("enforces mandatory defaultValue or fallbackValue when uncontrolled (compile-time & runtime)", () => {
    const root = createTestRoot()
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    function BadHarness() {
      // @ts-expect-error uncontrolled useAdaptiveSelection requires defaultValue or fallbackValue
      useAdaptiveSelection<string>({})
      return null
    }
    try {
      expect(() => {
        root.render(createElement(BadHarness))
      }).toThrow(/defaultValue|fallbackValue/i)
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it("supports string and numeric values (including falsy 0) without ever producing undefined Tabs value", () => {
    const numHook = renderHook(useAdaptiveSelection<0 | 1 | 2>, {
      defaultValue: 0,
    })

    expect(numHook.current.value).toBe(0)
    expect(numHook.current.getTabsProps().value).toBe(0)
    expect(numHook.current.getAccordionProps().value).toEqual([0])
    expect(numHook.current.getAccordionProps().multiple).toBe(false)

    act(() => {
      numHook.current
        .getTabsProps()
        .onValueChange?.(2, createCancelableDetails() as never)
    })
    expect(numHook.current.value).toBe(2)
    expect(numHook.current.getTabsProps().value).toBe(2)
    expect(numHook.current.getAccordionProps().value).toEqual([2])

    act(() => {
      numHook.current
        .getAccordionProps()
        .onValueChange?.([0], createCancelableDetails() as never)
    })
    expect(numHook.current.value).toBe(0)
    expect(numHook.current.getTabsProps().value).toBe(0)
    expect(numHook.current.getAccordionProps().value).toEqual([0])

    const fallbackHook = renderHook(useAdaptiveSelection<"a" | "b">, {
      fallbackValue: "b",
    })
    expect(fallbackHook.current.value).toBe("b")
    expect(fallbackHook.current.getTabsProps().value).toBe("b")
    expect(fallbackHook.current.getAccordionProps().value).toEqual(["b"])
  })

  it("reconciles empty accordion collapse under emptyPolicy='keep-last' (default) vs emptyPolicy='allow-null'", () => {
    const keepLastOnChange = vi.fn()
    const keepLast = renderHook(
      useAdaptiveSelection<"overview" | "billing" | "security">,
      {
        defaultValue: "overview",
        onValueChange: keepLastOnChange,
      },
    )

    act(() => {
      keepLast.current
        .getTabsProps()
        .onValueChange?.("billing", createCancelableDetails() as never)
    })
    expect(keepLast.current.value).toBe("billing")
    expect(keepLastOnChange).toHaveBeenCalledTimes(1)

    // Collapse all accordion items -> Accordion collapses to [], Tabs keeps last active "billing" (never empty!)
    act(() => {
      keepLast.current
        .getAccordionProps()
        .onValueChange?.([], createCancelableDetails() as never)
    })
    expect(keepLast.current.accordionValue).toEqual([])
    expect(keepLast.current.getAccordionProps().value).toEqual([])
    expect(keepLast.current.value).toBe("billing")
    expect(keepLast.current.getTabsProps().value).toBe("billing")
    // Canonical single value did not change under keep-last, so onValueChange does not emit null
    expect(keepLastOnChange).toHaveBeenCalledTimes(1)

    // emptyPolicy="allow-null": collapsing all accordion items emits null and sets Tabs value to null (still controlled!)
    const allowNullOnChange = vi.fn()
    const allowNull = renderHook(
      useAdaptiveSelection<"overview" | "billing", "allow-null">,
      {
        defaultValue: "overview",
        emptyPolicy: "allow-null",
        onValueChange: allowNullOnChange,
      },
    )

    act(() => {
      allowNull.current
        .getAccordionProps()
        .onValueChange?.([], createCancelableDetails() as never)
    })
    expect(allowNull.current.value).toBeNull()
    expect(allowNull.current.getTabsProps().value).toBeNull()
    expect(allowNull.current.getAccordionProps().value).toEqual([])
    expect(allowNullOnChange).toHaveBeenCalledTimes(1)
    expect(allowNullOnChange.mock.calls[0]?.[0]).toBeNull()
  })

  it("supports multiPolicy='single' (default) vs multiPolicy='preserve-on-return'", () => {
    const single = renderHook(useAdaptiveSelection<"a" | "b" | "c">, {
      defaultValue: "a",
    })
    expect(single.current.getAccordionProps().multiple).toBe(false)

    act(() => {
      single.current
        .getAccordionProps()
        .onValueChange?.(["a", "b"], createCancelableDetails() as never)
    })
    expect(single.current.value).toBe("b")
    expect(single.current.getAccordionProps().value).toEqual(["b"])

    // preserve-on-return: allows multiple open accordion items and preserves them across Tabs visits
    const multi = renderHook(useAdaptiveSelection<"a" | "b" | "c">, {
      defaultValue: "a",
      multiPolicy: "preserve-on-return",
    })
    expect(multi.current.getAccordionProps().multiple).toBe(true)

    act(() => {
      multi.current
        .getAccordionProps()
        .onValueChange?.(["a", "b"], createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("b")
    expect(multi.current.getTabsProps().value).toBe("b")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b"])

    act(() => {
      multi.current
        .getTabsProps()
        .onValueChange?.("a", createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("a")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b"])

    act(() => {
      multi.current
        .getTabsProps()
        .onValueChange?.("c", createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("c")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b", "c"])

    act(() => {
      multi.current
        .getAccordionProps()
        .onValueChange?.(["a", "b"], createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("b")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b"])
  })

  it("enforces synchronous details.isCanceled vetoes before uncontrolled state mutation and merges caller handlers", () => {
    const order: string[] = []
    let blockNext = true

    const hook = renderHook(useAdaptiveSelection<"a" | "b">, {
      defaultValue: "a",
      onValueChange: (next, details) => {
        order.push(`root:${String(next)}`)
        if (blockNext) {
          details.cancel()
        }
      },
    })

    // 1. Vetoed Tabs change must NOT mutate uncontrolled state
    const tabsDetails = createCancelableDetails()
    const tabsProps = hook.current.getTabsProps({
      onValueChange: (next) => {
        order.push(`tabs:${String(next)}`)
      },
    })
    act(() => {
      tabsProps.onValueChange?.("b", tabsDetails as never)
    })
    expect(tabsDetails.isCanceled).toBe(true)
    expect(hook.current.value).toBe("a")
    expect(hook.current.getAccordionProps().value).toEqual(["a"])
    expect(order).toEqual(["tabs:b", "root:b"])

    // 2. Vetoed Accordion change must NOT mutate uncontrolled state
    order.length = 0
    const accDetails = createCancelableDetails()
    const accProps = hook.current.getAccordionProps({
      onValueChange: (next) => {
        order.push(`acc:${next.join(",")}`)
      },
    })
    act(() => {
      accProps.onValueChange?.(["b"], accDetails as never)
    })
    expect(accDetails.isCanceled).toBe(true)
    expect(hook.current.value).toBe("a")
    expect(hook.current.getAccordionProps().value).toEqual(["a"])
    expect(order).toEqual(["acc:b", "root:b"])

    // 3. Per-getter caller veto prevents root onValueChange from even running and blocks mutation
    order.length = 0
    blockNext = false
    const callerVetoDetails = createCancelableDetails()
    const vetoTabsProps = hook.current.getTabsProps({
      onValueChange: (_next, details) => {
        order.push("tabs-veto")
        details.cancel()
      },
    })
    act(() => {
      vetoTabsProps.onValueChange?.("b", callerVetoDetails as never)
    })
    expect(callerVetoDetails.isCanceled).toBe(true)
    expect(hook.current.value).toBe("a")
    expect(order).toEqual(["tabs-veto"])

    // 4. Unvetoed change commits cleanly
    order.length = 0
    act(() => {
      hook.current
        .getTabsProps()
        .onValueChange?.("b", createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("b")
    expect(hook.current.getAccordionProps().value).toEqual(["b"])
    expect(order).toEqual(["root:b"])
  })

  it("honors controlled value without mutating internal single value when parent refuses update", () => {
    const onValueChange = vi.fn()
    const hook = renderHook(useAdaptiveSelection<"a" | "b">, {
      value: "a",
      onValueChange,
    })

    act(() => {
      hook.current
        .getTabsProps()
        .onValueChange?.("b", createCancelableDetails() as never)
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange.mock.calls[0]?.[0]).toBe("b")
    expect(hook.current.value).toBe("a")
    expect(hook.current.getTabsProps().value).toBe("a")
    expect(hook.current.getAccordionProps().value).toEqual(["a"])

    act(() =>
      hook.current.accordion.onValueChange([], createCancelableDetails()),
    )
    expect(hook.current.accordion.value).toEqual([])
    expect(hook.current.tabs.value).toBe("a")
    act(() =>
      hook.current.accordion.onValueChange(["b"], createCancelableDetails()),
    )
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(hook.current.accordion.value).toEqual([])
    act(() =>
      hook.current.accordion.onValueChange(["a"], createCancelableDetails()),
    )
    expect(hook.current.accordion.value).toEqual(["a"])
    expect(hook.current.tabs.value).toBe("a")
    expect(onValueChange).toHaveBeenCalledTimes(2)

    hook.rerender({ value: "b", onValueChange })
    expect(hook.current.value).toBe("b")
    expect(hook.current.getTabsProps().value).toBe("b")
    expect(hook.current.getAccordionProps().value).toEqual(["b"])
  })

  it("allows controlled multiPolicy='preserve-on-return' to collapse both non-primary and primary items without wedging", () => {
    let controlledValue: "a" | "b" = "a"
    let vetoNext = false
    const onValueChange = vi.fn(
      (next: "a" | "b", details: AdaptiveSelectionChangeEventDetails) => {
        if (vetoNext) {
          details.cancel()
          return
        }
        controlledValue = next
      },
    )

    const hook = renderHook(useAdaptiveSelection<"a" | "b">, {
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })

    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["a", "b"], createCancelableDetails() as never)
    })
    hook.rerender({
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })
    expect(hook.current.value).toBe("b")
    expect(hook.current.accordionValue).toEqual(["a", "b"])

    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b"], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("b")
    expect(hook.current.accordionValue).toEqual(["b"])

    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b", "a"], createCancelableDetails() as never)
    })
    hook.rerender({
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["b", "a"])

    vetoNext = true
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b"], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["b", "a"])

    vetoNext = false
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b"], createCancelableDetails() as never)
    })
    hook.rerender({
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })
    expect(hook.current.value).toBe("b")
    expect(hook.current.accordionValue).toEqual(["b"])
  })

  it("prevents controlled multiPolicy='preserve-on-return' from desyncing Accordion when parent ignores onValueChange without canceling", () => {
    let controlledValue: "a" | "b" | "c" = "a"
    let acceptUpdates = false
    const onValueChange = vi.fn((next: "a" | "b" | "c") => {
      if (acceptUpdates) {
        controlledValue = next
      }
    })

    const hook = renderHook(useAdaptiveSelection<"a" | "b" | "c">, {
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })

    // 1. Parent ignores expanding "c" -> Accordion must not desync or later drop "a"
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["a", "c"], createCancelableDetails() as never)
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange.mock.calls[0]?.[0]).toBe("c")
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["a"])

    // Even if a caller directly passes ["c"] attempting to drop "a" while parent rejects
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["c"], createCancelableDetails() as never)
    })
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["a"])

    // 2. When parent DOES accept "c" and Tabs switches back to "a", both ["a", "c"] are expanded
    acceptUpdates = true
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["a", "c"], createCancelableDetails() as never)
    })
    hook.rerender({
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })
    expect(hook.current.value).toBe("c")
    expect(hook.current.accordionValue).toEqual(["a", "c"])

    act(() => {
      hook.current
        .getTabsProps()
        .onValueChange?.("a", createCancelableDetails() as never)
    })
    hook.rerender({
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["a", "c"])

    // 3. Now parent rejects again: collapsing primary "a" must keep ["a", "c"] containing active "a"
    acceptUpdates = false
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["c"], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["a", "c"])

    // Collapsing non-primary "c" does not change primary "a" and succeeds immediately
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["a"], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["a"])

    // 4. Collapsing all items to [] under keep-last still works; rejected expansion from [] stays []
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.([], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual([])

    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["c"], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual([])

    // Re-expanding the active controlled value "a" from [] succeeds without calling onValueChange
    const callsBeforeReopenActive = onValueChange.mock.calls.length
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["a"], createCancelableDetails() as never)
    })
    expect(onValueChange).toHaveBeenCalledTimes(callsBeforeReopenActive)
    expect(hook.current.accordionValue).toEqual(["a"])

    // 5. Controlled preserve-on-return with emptyPolicy="allow-null" respects parent rejection of null
    let nullableValue: "a" | "b" | null = "a"
    let acceptNullable = false
    const onNullableChange = vi.fn((next: "a" | "b" | null) => {
      if (acceptNullable) {
        nullableValue = next
      }
    })
    const nullableHook = renderHook(
      useAdaptiveSelection<"a" | "b", "allow-null">,
      {
        value: nullableValue,
        emptyPolicy: "allow-null",
        multiPolicy: "preserve-on-return",
        onValueChange: onNullableChange,
      },
    )

    act(() => {
      nullableHook.current
        .getAccordionProps()
        .onValueChange?.([], createCancelableDetails() as never)
    })
    expect(onNullableChange).toHaveBeenCalledTimes(1)
    expect(onNullableChange.mock.calls[0]?.[0]).toBeNull()
    expect(nullableHook.current.value).toBe("a")
    expect(nullableHook.current.accordionValue).toEqual(["a"])

    acceptNullable = true
    act(() => {
      nullableHook.current
        .getAccordionProps()
        .onValueChange?.([], createCancelableDetails() as never)
    })
    nullableHook.rerender({
      value: nullableValue,
      emptyPolicy: "allow-null",
      multiPolicy: "preserve-on-return",
      onValueChange: onNullableChange,
    })
    expect(nullableHook.current.value).toBeNull()
    expect(nullableHook.current.accordionValue).toEqual([])
  })

  it("reconciles controlled multiPolicy='preserve-on-return' cleanly under React StrictMode and flushSync", () => {
    const root = createTestRoot()
    let latest!: UseAdaptiveSelectionResult<"a" | "b" | "c", "keep-last">
    let useSyncFlush = false

    function ControlledStrictHarness() {
      const [val, setVal] = useState<"a" | "b" | "c">("a")
      latest = useAdaptiveSelection<"a" | "b" | "c">({
        value: val,
        multiPolicy: "preserve-on-return",
        onValueChange(next) {
          if (useSyncFlush) {
            flushSync(() => setVal(next))
          } else {
            setVal(next)
          }
        },
      })
      return null
    }

    root.render(
      createElement(StrictMode, null, createElement(ControlledStrictHarness)),
    )
    expect(latest.value).toBe("a")
    expect(latest.accordionValue).toEqual(["a"])

    // Expand sibling "b" under StrictMode
    act(() => {
      latest.accordion.onValueChange(["a", "b"], createCancelableDetails())
    })
    expect(latest.value).toBe("b")
    expect(latest.accordionValue).toEqual(["a", "b"])

    // Collapse primary "b" under StrictMode -> must not wedge
    act(() => {
      latest.accordion.onValueChange(["a"], createCancelableDetails())
    })
    expect(latest.value).toBe("a")
    expect(latest.accordionValue).toEqual(["a"])

    // Expand sibling "c" and collapse primary "c" with synchronous flushSync inside onValueChange
    useSyncFlush = true
    act(() => {
      latest.accordion.onValueChange(["a", "c"], createCancelableDetails())
    })
    expect(latest.value).toBe("c")
    expect(latest.accordionValue).toEqual(["a", "c"])

    act(() => {
      latest.accordion.onValueChange(["a"], createCancelableDetails())
    })
    expect(latest.value).toBe("a")
    expect(latest.accordionValue).toEqual(["a"])
  })

  it("keeps cancellation and propagation local to each programmatic selection", () => {
    const changes: AdaptiveSelectionChangeEventDetails[] = []
    const hook = renderHook(useAdaptiveSelection<"a" | "b">, {
      defaultValue: "a",
      onValueChange: (_next, details) => {
        changes.push(details)
        if (changes.length === 1) {
          details.allowPropagation()
          details.cancel()
        }
      },
    })

    act(() => hook.current.setValue("b"))
    expect(hook.current.value).toBe("a")
    act(() => hook.current.setValue("b"))
    expect(hook.current.value).toBe("b")
    expect(changes).toHaveLength(2)
    expect(changes[0]).toMatchObject({
      reason: "none",
      event: { type: "change" },
      isCanceled: true,
      isPropagationAllowed: true,
    })
    expect(changes[1]).toMatchObject({
      isCanceled: false,
      isPropagationAllowed: false,
    })
    expect(Object.hasOwn(changes[0], "trigger")).toBe(false)
  })

  it("always forwards defined synthesized details to caller onValueChange overrides when eventDetails is omitted", () => {
    const rootOnValueChange = vi.fn()
    const hook = renderHook(useAdaptiveSelection<"a" | "b">, {
      defaultValue: "a",
      onValueChange: rootOnValueChange,
    })

    const tabsCaller = vi.fn(
      (
        _next: "a" | "b" | null,
        details: AdaptiveSelectionChangeEventDetails,
      ) => {
        expect(details).toBeDefined()
        expect(details.reason).toBe("none")
        details.cancel()
      },
    )
    act(() => {
      hook.current
        .getTabsProps({ onValueChange: tabsCaller })
        .onValueChange?.("b", undefined as never)
    })
    expect(tabsCaller).toHaveBeenCalledTimes(1)
    expect(hook.current.value).toBe("a")
    expect(rootOnValueChange).not.toHaveBeenCalled()

    const accCaller = vi.fn(
      (_next: ("a" | "b")[], details: AdaptiveSelectionChangeEventDetails) => {
        expect(details).toBeDefined()
        expect(details.reason).toBe("none")
        details.cancel()
      },
    )
    act(() => {
      hook.current
        .getAccordionProps({ onValueChange: accCaller })
        .onValueChange?.(["b"], undefined as never)
    })
    expect(accCaller).toHaveBeenCalledTimes(1)
    expect(hook.current.value).toBe("a")
    expect(rootOnValueChange).not.toHaveBeenCalled()
  })

  it("supports positional shorthand defaultValue (string & falsy 0), exposes spread-ready tabs/accordion props, and compiles against unmodified stock Tabs and Accordion", () => {
    const root = createTestRoot()
    let latestString!: UseAdaptiveSelectionResult<"infos" | "avis", "keep-last">
    let latestNum!: UseAdaptiveSelectionResult<number, "keep-last">

    function ShorthandHarness() {
      latestString = useAdaptiveSelection<"infos" | "avis">("infos")
      latestNum = useAdaptiveSelection<number>(0)
      return null
    }

    root.render(createElement(ShorthandHarness))

    expect(latestString.value).toBe("infos")
    expect(latestString.tabs.value).toBe("infos")
    expect(latestString.accordion.value).toEqual(["infos"])
    expect(latestString.accordion.multiple).toBe(false)

    expect(latestNum.value).toBe(0)
    expect(latestNum.tabs.value).toBe(0)
    expect(latestNum.accordion.value).toEqual([0])

    act(() => {
      latestString.tabs.onValueChange("avis", createCancelableDetails())
    })
    expect(latestString.value).toBe("avis")
    expect(latestString.tabs.value).toBe("avis")
    expect(latestString.accordion.value).toEqual(["avis"])

    act(() => {
      latestString.accordion.onValueChange([], createCancelableDetails())
    })
    expect(latestString.accordion.value).toEqual([])
    expect(latestString.value).toBe("avis")
    expect(latestString.tabs.value).toBe("avis")

    act(() => {
      latestNum.accordion.onValueChange([2], createCancelableDetails())
    })
    expect(latestNum.value).toBe(2)
    expect(latestNum.tabs.value).toBe(2)
    expect(latestNum.accordion.value).toEqual([2])

    function StockControls() {
      const section = useAdaptiveSelection("infos")
      const numSection = useAdaptiveSelection(0)
      const nullableSection = useAdaptiveSelection<"a" | "b", "allow-null">({
        defaultValue: "a",
        emptyPolicy: "allow-null",
      })
      return (
        <>
          <Tabs {...section.tabs} />
          <Accordion {...section.accordion} />
          <Tabs {...numSection.tabs} />
          <Accordion {...numSection.accordion} />
          <Tabs {...nullableSection.tabs} />
          <Accordion {...nullableSection.accordion} />
        </>
      )
    }
    root.render(<StockControls />)
    expect(root.container.querySelectorAll('[data-slot="tabs"]')).toHaveLength(
      3,
    )
    expect(
      root.container.querySelectorAll('[data-slot="accordion"]'),
    ).toHaveLength(3)
  })

  it("collapses multi-valued accordion state to the active single item when multiPolicy transitions to single", () => {
    const uncontrolled = renderHook(useAdaptiveSelection<"a" | "b" | "c">, {
      defaultValue: "a",
      multiPolicy: "preserve-on-return",
    })

    act(() => {
      uncontrolled.current.accordion.onValueChange(
        ["a", "b", "c"],
        createCancelableDetails(),
      )
    })
    expect(uncontrolled.current.value).toBe("c")
    expect(uncontrolled.current.accordion.value).toEqual(["a", "b", "c"])

    // Tabs switches primary to "b" while preserving ["a", "b", "c"]
    act(() => {
      uncontrolled.current.tabs.onValueChange("b", createCancelableDetails())
    })
    expect(uncontrolled.current.value).toBe("b")
    expect(uncontrolled.current.accordion.value).toEqual(["a", "b", "c"])

    // Switching multiPolicy -> "single" collapses accordion.value to the active single item ["b"]
    uncontrolled.rerender({
      defaultValue: "a",
      multiPolicy: "single",
    })
    expect(uncontrolled.current.accordion.multiple).toBe(false)
    expect(uncontrolled.current.value).toBe("b")
    expect(uncontrolled.current.accordion.value).toEqual(["b"])

    // Already-collapsed [] under keep-last stays [] when transitioning to "single"
    const collapsed = renderHook(useAdaptiveSelection<"a" | "b">, {
      defaultValue: "a",
      multiPolicy: "preserve-on-return",
    })
    act(() => {
      collapsed.current.accordion.onValueChange([], createCancelableDetails())
    })
    expect(collapsed.current.accordion.value).toEqual([])
    collapsed.rerender({ defaultValue: "a", multiPolicy: "single" })
    expect(collapsed.current.accordion.multiple).toBe(false)
    expect(collapsed.current.accordion.value).toEqual([])
  })

  it("preserves deferred startTransition controlled accordion commits and expires declined updates after double-rAF without cancel()", async () => {
    // 1. React 19 startTransition controlled commit with an intermediate sync parent commit
    const transitionRoot = createTestRoot()
    let transitionLatest!: UseAdaptiveSelectionResult<
      "a" | "b" | "c",
      "keep-last"
    >

    function TransitionControlledHarness() {
      const [value, setValue] = useState<"a" | "b" | "c">("a")
      const [, setTick] = useState(0)
      transitionLatest = useAdaptiveSelection<"a" | "b" | "c">({
        value,
        multiPolicy: "preserve-on-return",
        onValueChange(next) {
          setTick((t) => t + 1)
          startTransition(() => {
            setValue(next)
          })
        },
      })
      return null
    }

    transitionRoot.render(createElement(TransitionControlledHarness))

    // Expand "b" via startTransition -> value="b", accordion=["a", "b"]
    act(() => {
      transitionLatest.accordion.onValueChange(
        ["a", "b"],
        createCancelableDetails(),
      )
    })
    expect(transitionLatest.value).toBe("b")
    expect(transitionLatest.accordion.value).toEqual(["a", "b"])

    // Collapse primary "b" via startTransition -> value="a", accordion=["a"] (not wedged at ["a", "b"])
    act(() => {
      transitionLatest.accordion.onValueChange(["a"], createCancelableDetails())
    })
    expect(transitionLatest.value).toBe("a")
    expect(transitionLatest.accordion.value).toEqual(["a"])
    transitionRoot.unmount()

    // 2. Parent declines onValueChange without cancel() -> expires after double-rAF
    const root = createTestRoot()
    let latest!: UseAdaptiveSelectionResult<"a" | "b" | "c", "keep-last">
    let setExternalValue!: (next: "a" | "b" | "c") => void
    let allowChange = true

    function ControlledDeclineHarness() {
      const [value, setValue] = useState<"a" | "b" | "c">("a")
      setExternalValue = setValue
      latest = useAdaptiveSelection<"a" | "b" | "c">({
        value,
        multiPolicy: "preserve-on-return",
        onValueChange(next) {
          if (allowChange) {
            setValue(next)
          }
        },
      })
      return null
    }

    root.render(createElement(ControlledDeclineHarness))

    // Expand "b" -> value="b", accordion=["a", "b"]
    act(() => {
      latest.accordion.onValueChange(["a", "b"], createCancelableDetails())
    })
    expect(latest.value).toBe("b")
    expect(latest.accordion.value).toEqual(["a", "b"])

    // Parent silently declines collapsing ["a", "b"] into ["c"] without details.cancel()
    allowChange = false
    act(() => {
      latest.accordion.onValueChange(["c"], createCancelableDetails())
    })
    expect(latest.value).toBe("b")
    expect(latest.accordion.value).toEqual(["a", "b"])

    // Flush two animation frames so pendingControlledAccordion expires cleanly
    await act(async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve())
        })
      })
    })

    // Later external update to "c" must reconcile via preserve-on-return (["a", "b", "c"])
    act(() => {
      setExternalValue("c")
    })
    expect(latest.value).toBe("c")
    expect(latest.accordion.value).toEqual(["a", "b", "c"])
  })
})
