// @vitest-environment jsdom
import { act, createElement } from "react"
import { describe, expect, it, vi } from "vitest"

import { Accordion } from "@/components/ui/accordion"
import { Tabs } from "@/components/ui/tabs"
import {
  useAdaptiveSelection,
  type AdaptiveSelectionChangeEventDetails,
  type UseAdaptiveSelectionOptions,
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
    // Compile-time check: omitting value, defaultValue, and fallbackValue is rejected by TypeScript
    function useTypeCheck() {
      // @ts-expect-error uncontrolled useAdaptiveSelection requires defaultValue or fallbackValue
      useAdaptiveSelection<string>({})
    }
    expect(typeof useTypeCheck).toBe("function")

    // Runtime check: untyped JS omitting all three throws rather than letting Base UI Tabs flip uncontrolled->controlled
    const root = createTestRoot()
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    function BadHarness() {
      useAdaptiveSelection({} as unknown as UseAdaptiveSelectionOptions<string>)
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

    // Switch via Tabs to 2
    act(() => {
      numHook.current
        .getTabsProps()
        .onValueChange?.(2, createCancelableDetails() as never)
    })
    expect(numHook.current.value).toBe(2)
    expect(numHook.current.getTabsProps().value).toBe(2)
    expect(numHook.current.getAccordionProps().value).toEqual([2])

    // Switch back to 0 via Accordion
    act(() => {
      numHook.current
        .getAccordionProps()
        .onValueChange?.([0], createCancelableDetails() as never)
    })
    expect(numHook.current.value).toBe(0)
    expect(numHook.current.getTabsProps().value).toBe(0)
    expect(numHook.current.getAccordionProps().value).toEqual([0])

    // fallbackValue alone seeds uncontrolled state cleanly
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

    // Move to "billing"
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
    // Default single policy: keeps only the latest item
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

    // Expand "b" alongside "a" -> Tabs primary advances to newly added "b", Accordion holds ["a", "b"]
    act(() => {
      multi.current
        .getAccordionProps()
        .onValueChange?.(["a", "b"], createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("b")
    expect(multi.current.getTabsProps().value).toBe("b")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b"])

    // Switching Tabs to "a" (already in multi-set) preserves ["a", "b"]
    act(() => {
      multi.current
        .getTabsProps()
        .onValueChange?.("a", createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("a")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b"])

    // Switching Tabs to new tab "c" ensures "c" is expanded alongside preserved items on return
    act(() => {
      multi.current
        .getTabsProps()
        .onValueChange?.("c", createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("c")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b", "c"])

    // Collapsing "c" in Accordion updates primary Tabs value to remaining open item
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
    // Parent kept value="a", so value stays "a"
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

    // Parent updates value="b" -> both Tabs and Accordion reflect "b"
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

    // Expand "b" alongside "a" -> primary moves to "b", accordion holds ["a", "b"]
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

    // 1. Collapse non-primary "a" -> accordion drops "a" cleanly without wedging
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b"], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("b")
    expect(hook.current.accordionValue).toEqual(["b"])

    // Re-expand "a" alongside "b" -> primary moves to "a", accordion holds ["b", "a"]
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

    // 2. Veto collapsing primary "a" -> accordion preserves ["b", "a"]
    vetoNext = true
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b"], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["b", "a"])

    // 3. Allow collapsing primary "a" -> parent updates value to "b", accordion drops "a" cleanly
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

    // Mutate via direct spread-ready `tabs.onValueChange`
    act(() => {
      latestString.tabs.onValueChange("avis", createCancelableDetails())
    })
    expect(latestString.value).toBe("avis")
    expect(latestString.tabs.value).toBe("avis")
    expect(latestString.accordion.value).toEqual(["avis"])

    // Collapse all via direct spread-ready `accordion.onValueChange` -> keep-last retains "avis"
    act(() => {
      latestString.accordion.onValueChange([], createCancelableDetails())
    })
    expect(latestString.accordion.value).toEqual([])
    expect(latestString.value).toBe("avis")
    expect(latestString.tabs.value).toBe("avis")

    // Mutate numeric shorthand via `accordion.onValueChange`
    act(() => {
      latestNum.accordion.onValueChange([2], createCancelableDetails())
    })
    expect(latestNum.value).toBe(2)
    expect(latestNum.tabs.value).toBe(2)
    expect(latestNum.accordion.value).toEqual([2])

    // Compile-time check: direct spread onto unmodified stock Tabs & Accordion
    function CompileCheck() {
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
    expect(typeof CompileCheck).toBe("function")
  })
})
