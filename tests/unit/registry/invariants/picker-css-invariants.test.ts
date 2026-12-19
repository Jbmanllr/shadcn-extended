import { describe, expect, it } from "vitest"

import { inspectRegistrySourceFile } from "../../../../scripts/lib/invariants/source-inspection.mjs"
import { parseSourceFile } from "../../../../scripts/lib/registry-scan.mjs"

describe("picker governance closures", () => {
  it("enforces [no-overlay-shell-data-slot-override] for TimePicker*, TimeRangePicker*, DateTimePicker*, TemporalPicker*, DatePicker*, and DateRangePicker* across lexical consts, hoisted JSX, as/satisfies, computed keys, shadowing, non-interference, and duplicates", () => {
    const directAndDuplicates = `
      export function Shells() {
        return (
          <>
            <TimePickerContent data-slot="bad-tp" />
            <TimePickerShell data-slot="bad-tp-shell" />
            <TimeRangePickerContent data-slot="bad-trp" />
            <DateTimePickerContent data-slot="bad-dtp" />
            <TemporalPickerContent data-slot="bad-temp" />
            <DatePickerContent data-slot="bad-dp" />
            <DrawerKeyboardShell data-slot="bad-dks" />
            <AlertDrawerContent data-slot="bad-adc" />
            <FacetedFilterContent data-slot="bad-ffc" />
            <TimePickerContent data-slot="bad-tp-duplicate" />
          </>
        )
      }
    `
    const parsedDirect = parseSourceFile(
      directAndDuplicates,
      "registry/shadcn/ui/pickers/time/sample.tsx",
      true,
    )
    const directErrors = inspectRegistrySourceFile(
      directAndDuplicates,
      "registry/shadcn/ui/pickers/time/sample.tsx",
      { parsedSourceFile: parsedDirect },
    ).errors
    expect(directErrors).toHaveLength(10)
    expect(
      directErrors.every((e) =>
        e.includes("[no-overlay-shell-data-slot-override]"),
      ),
    ).toBe(true)

    const indirectAndDuplicates = `
      const CONST_SLOT = { "data-slot": "bad-const" } as const
      const COMPUTED_SLOT = {
        ["data-slot"]: "bad-computed",
      } satisfies Record<string, string>
      const NESTED_CAST = {
        ...({ [("data-slot" as const)]: "bad-nested" } as Record<string, string>),
      }
      const hoistedShell = <TemporalPickerContent {...CONST_SLOT} />

      export function Indirect() {
        return (
          <>
            {hoistedShell}
            <TimePickerContent {...(CONST_SLOT as Record<string, unknown>)} />
            <TimeRangePickerContent {...(COMPUTED_SLOT satisfies Record<string, unknown>)} />
            <DateTimePickerContent {...NESTED_CAST} />
            <DateRangePickerContent {...CONST_SLOT} />
          </>
        )
      }
    `
    const indirectErrors = inspectRegistrySourceFile(
      indirectAndDuplicates,
      "registry/shadcn/ui/pickers/shared/sample.tsx",
    ).errors
    expect(indirectErrors).toHaveLength(5)
    expect(
      indirectErrors.every((e) =>
        e.includes("[no-overlay-shell-data-slot-override]"),
      ),
    ).toBe(true)

    const safeScopingAndNonShells = `
      const SHARED_PROPS = { "data-slot": "bad-outer" } as const

      export function ShadowedParam(SHARED_PROPS: Record<string, unknown>) {
        return <TimePickerContent {...SHARED_PROPS} />
      }

      export function ShadowedLocal() {
        const SHARED_PROPS = { "data-time-picker-part": "content" }
        return <TimeRangePickerContent {...SHARED_PROPS} />
      }

      export function UnrelatedFunctionA() {
        const localProps = { "data-slot": "inner-div" }
        return <div {...localProps} />
      }

      export function UnrelatedFunctionB() {
        const localProps = { "data-picker-shell-part": "content" }
        return <TemporalPickerContent {...localProps} />
      }

      export function ValidNonShellParts() {
        return (
          <>
            <TimePickerValue data-slot="time-picker-value" />
            <TimePickerPanel data-slot="time-picker-panel" />
            <TimePickerList data-slot="time-picker-list" />
            <TimeRangePickerContent data-time-range-picker-part="content" />
            <DateTimePickerContent data-date-time-picker-part="content" />
            <DatePickerContent data-date-picker-part="content" />
          </>
        )
      }
    `
    expect(
      inspectRegistrySourceFile(
        safeScopingAndNonShells,
        "registry/shadcn/ui/pickers/time/sample.tsx",
      ).errors,
    ).toEqual([])
  })

  it("enforces [picker-zone-no-inset-override] for *Time*Footer, *DateTime*Footer, TemporalPicker/Date*Footer, and *List across lexical consts, hoisted JSX, as/satisfies, computed keys, shadowing, non-interference, and duplicates", () => {
    const directAndDuplicates = `
      export function Zones() {
        return (
          <>
            <TimePickerFooter className="pb-[env(safe-area-inset-bottom,0px)]" />
            <TimeRangePickerFooter className="pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]" />
            <DateTimePickerFooter className="data-[surface=sheet]:pb-[env(safe-area-inset-bottom,0px)]" />
            <TemporalPickerFooter className="pb-[env(safe-area-inset-bottom,0px)]" />
            <TimePickerList className="pb-[env(safe-area-inset-bottom,0px)]" />
            <TimeRangePickerList className="pb-[var(--drawer-keyboard-inset,0px)]" />
            <DateTimePickerList className="pb-[env(safe-area-inset-bottom,0px)]" />
            <DatePickerFooter className="pb-[env(safe-area-inset-bottom,0px)]" />
          </>
        )
      }
    `
    const parsedDirect = parseSourceFile(
      directAndDuplicates,
      "registry/shadcn/ui/pickers/time/sample.tsx",
      true,
    )
    const directErrors = inspectRegistrySourceFile(
      directAndDuplicates,
      "registry/shadcn/ui/pickers/time/sample.tsx",
      { parsedSourceFile: parsedDirect },
    ).errors
    expect(directErrors).toHaveLength(8)
    expect(
      directErrors.every((e) => e.includes("[picker-zone-no-inset-override]")),
    ).toBe(true)

    const indirectAndDuplicates = `
      const FOOTER_INSET =
        "data-[surface=sheet]:pb-[env(safe-area-inset-bottom,0px)]" as const
      const LIST_INSET =
        "pb-[var(--drawer-keyboard-inset,0px)]" satisfies string
      const COMPUTED_FOOTER_PROPS = {
        ["className"]: ("pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]" as string),
      }
      const hoistedFooter = <DateRangePickerFooter className={cn("px-3", FOOTER_INSET)} />
      const hoistedList = <TimePickerList className={LIST_INSET} />

      export function Indirect() {
        return (
          <>
            {hoistedFooter}
            {hoistedList}
            <TimeRangePickerFooter {...COMPUTED_FOOTER_PROPS} />
            <DateTimePickerFooter className={FOOTER_INSET} />
            <TimePickerList className={LIST_INSET} />
          </>
        )
      }
    `
    const indirectErrors = inspectRegistrySourceFile(
      indirectAndDuplicates,
      "registry/shadcn/ui/pickers/shared/sample.tsx",
    ).errors
    expect(indirectErrors).toHaveLength(5)
    expect(
      indirectErrors.every((e) =>
        e.includes("[picker-zone-no-inset-override]"),
      ),
    ).toBe(true)

    const safeScopingAndDesignPadding = `
      const ZONE_CLASS = "pb-[env(safe-area-inset-bottom,0px)]"

      export function ShadowedParam(ZONE_CLASS: string) {
        return <TimePickerFooter className={cn("px-3 py-2", ZONE_CLASS)} />
      }

      export function ShadowedLocal() {
        const ZONE_CLASS = "px-3 py-2"
        return <DateTimePickerFooter className={ZONE_CLASS} />
      }

      export function UnrelatedFunctionA() {
        const localClass = "pb-[env(safe-area-inset-bottom,0px)]"
        return <span className={localClass} />
      }

      export function UnrelatedFunctionB() {
        const localClass = "px-2 py-1"
        return <TimePickerList className={localClass} />
      }

      export function CleanZones() {
        return (
          <>
            <TemporalPickerFooter className="px-3 py-2" />
            <TimePickerFooter className="px-3 pb-2" />
            <TimeRangePickerFooter className="px-3 py-2" />
            <DateTimePickerFooter className="px-3 py-2" />
            <TimePickerList className="p-1" />
          </>
        )
      }
    `
    expect(
      inspectRegistrySourceFile(
        safeScopingAndDesignPadding,
        "registry/shadcn/ui/pickers/time/sample.tsx",
      ).errors,
    ).toEqual([])
  })

  it("migrates [no-base-ui-data-selected-variant] exemption to calendar-adapter.tsx and covers lexical bindings, shadowing, as/satisfies, computed keys, hoisted JSX, cross-function non-interference, and duplicates", () => {
    const indirectAndDuplicates = [
      'const SHARED_CLASS = "data-selected:bg-primary" as const',
      'const SATISFIES_CLASS = "not-data-selected:opacity-50" satisfies string',
      "const COMPUTED_PROPS = {",
      '  ["className"]: ("group-data-selected/row:text-white" as string),',
      "} satisfies Record<string, string>",
      "const hoistedNode = <div className={cn(SHARED_CLASS, SATISFIES_CLASS)} />",
      "export function Indirect({ active }: { active: boolean }) {",
      "  return (",
      "    <>",
      "      {hoistedNode}",
      "      <div {...(COMPUTED_PROPS as Record<string, unknown>)} />",
      '      <span className={cn({ [("data-selected:font-medium" as const)]: active })} />',
      "      <div className={SHARED_CLASS} />",
      "    </>",
      "  )",
      "}",
    ].join("\n")

    const parsedIndirect = parseSourceFile(
      indirectAndDuplicates,
      "registry/shadcn/ui/pickers/datetime/date-time-picker-base.tsx",
      true,
    )
    const indirectErrors = inspectRegistrySourceFile(
      indirectAndDuplicates,
      "registry/shadcn/ui/pickers/datetime/date-time-picker-base.tsx",
      { parsedSourceFile: parsedIndirect },
    ).errors
    // Expect 5 distinct site-level violations:
    // line 6 (hoistedNode SHARED_CLASS + SATISFIES_CLASS = 2), line 11 (COMPUTED_PROPS), line 12 (computed cn key), line 13 (duplicate SHARED_CLASS usage)
    expect(indirectErrors).toHaveLength(5)
    expect(
      indirectErrors.every((e) =>
        e.includes("[no-base-ui-data-selected-variant]"),
      ),
    ).toBe(true)
    expect(indirectErrors.filter((e) => e.includes(":6 ")).length).toBe(2)
    expect(indirectErrors.some((e) => e.includes(":11 "))).toBe(true)
    expect(indirectErrors.some((e) => e.includes(":12 "))).toBe(true)
    expect(indirectErrors.some((e) => e.includes(":13 "))).toBe(true)

    // The React Aria adapter uses presence selectors like other controls.
    expect(
      inspectRegistrySourceFile(
        indirectAndDuplicates,
        "registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx",
        { parsedSourceFile: parsedIndirect },
      ).errors,
    ).toHaveLength(indirectErrors.length)

    // Parameter shadowing and cross-function non-interference:
    // - ShadowedParam(BAD_CLASS) must NOT attribute line 1's BAD_CLASS to line 4's JSX
    // - FnB's clean local `cls` must NOT inherit FnA's bad local `cls`
    const scopingSource = [
      'const BAD_CLASS = "data-selected:bg-primary" as const',
      "",
      "export function ShadowedParam(BAD_CLASS: string) {",
      "  return <div className={BAD_CLASS} />",
      "}",
      "",
      "export function ShadowedLocal() {",
      '  const BAD_CLASS = "aria-selected:bg-primary"',
      "  return <div className={BAD_CLASS} />",
      "}",
      "",
      "export function FnA() {",
      '  const cls = "data-selected:text-primary-foreground"',
      "  return <div className={cls} />",
      "}",
      "",
      "export function FnB() {",
      '  const cls = "aria-selected:text-primary-foreground"',
      "  return <div className={cls} />",
      "}",
    ].join("\n")

    const scopingErrors = inspectRegistrySourceFile(
      scopingSource,
      "registry/shadcn/ui/pickers/datetime/date-time-picker-base.tsx",
    ).errors
    // Line 1 (unused top-level forbidden constant) and line 14 (FnA JSX) are flagged;
    // lines 4 (ShadowedParam), 9 (ShadowedLocal), and 19 (FnB) are never flagged.
    expect(scopingErrors).toHaveLength(2)
    expect(scopingErrors.some((e) => e.includes(":1 "))).toBe(true)
    expect(scopingErrors.some((e) => e.includes(":14 "))).toBe(true)
    expect(scopingErrors.some((e) => e.includes(":4 "))).toBe(false)
    expect(scopingErrors.some((e) => e.includes(":9 "))).toBe(false)
    expect(scopingErrors.some((e) => e.includes(":19 "))).toBe(false)
  })

  it("enforces overlay shell data-slot and picker-zone inset invariants on DatePicker, DateRangePicker, and TemporalPicker tags", () => {
    const file = "registry/shadcn/ui/pickers/datetime/sample-date-picker.tsx"
    const source = [
      "export function Sample() {",
      "  return (",
      "    <>",
      '      <DatePickerContent data-slot="custom-date" />',
      '      <DateRangePickerContent data-slot="custom-range" />',
      '      <TemporalPickerContent data-slot="custom-temporal" />',
      '      <DatePickerFooter className="pb-[env(safe-area-inset-bottom)]" />',
      '      <DateRangePickerFooter className="pb-[calc(1rem+var(--picker-bottom-inset))]" />',
      '      <TemporalPickerFooter className="pb-[var(--drawer-keyboard-inset)]" />',
      "    </>",
      "  )",
      "}",
    ].join("\n")

    const errors = inspectRegistrySourceFile(source, file).errors
    const dataSlotErrors = errors.filter((e) =>
      e.includes("[no-overlay-shell-data-slot-override]"),
    )
    const insetErrors = errors.filter((e) =>
      e.includes("[picker-zone-no-inset-override]"),
    )
    expect(dataSlotErrors).toHaveLength(3)
    expect(insetErrors).toHaveLength(3)
  })
})
