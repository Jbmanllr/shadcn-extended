import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { loadOverlayManifests } from "../../../setup/registry-test-helpers"
import { collectAdr0012BarIndicatorFiles } from "../../../../scripts/lib/invariants/css-invariants.mjs"
import { validateSplitSurfaceCssGovernance } from "../../../../scripts/lib/invariants/manifest-css-governance.mjs"
import {
  inspectPlaygroundSourceFile,
  inspectRegistrySourceFile,
} from "../../../../scripts/lib/invariants/source-inspection.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

describe(
  "check-registry-invariants CSS and AST static rules",
  { timeout: 15_000 },
  () => {
    it("forbids Base UI data-selected Tailwind variants in registry/shadcn/ui/ including the calendar adapter", () => {
      const badSource = `
      // Comment mentioning data-selected: should not trigger
      export function Item() {
        return (
          <div className="data-selected:bg-primary group-data-selected/row:text-white group-not-data-selected:opacity-0 not-data-selected:hidden" />
        )
      }
    `
      const errors = inspectRegistrySourceFile(
        badSource,
        "registry/shadcn/ui/pickers/faceted-filter-parts.tsx",
      ).errors
      expect(errors).toHaveLength(4)
      expect(errors[0]).toContain("no-base-ui-data-selected-variant")
      expect(errors[0]).toContain('data-selected="true"')
      expect(errors[0]).toContain("aria-selected:")
      expect(errors[0]).toContain("data-[selected]:")
      expect(errors.some((e) => e.includes("group-data-selected/row:"))).toBe(
        true,
      )
      expect(errors.some((e) => e.includes("group-not-data-selected:"))).toBe(
        true,
      )
      expect(errors.some((e) => e.includes("not-data-selected:"))).toBe(true)

      // Valid Base UI variants and attribute props pass cleanly.
      const goodSource = `
      export function Item({ isSelected }: { isSelected: boolean }) {
        return (
          <div
            data-selected={isSelected ? "" : undefined}
            className="aria-selected:bg-primary data-[selected]:text-primary-foreground group-aria-selected:opacity-100"
          />
        )
      }
    `
      expect(
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/pickers/faceted-filter-parts.tsx",
        ).errors,
      ).toEqual([])

      // All picker controls use attribute presence selectors.
      expect(
        inspectRegistrySourceFile(
          badSource,
          "registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx",
        ).errors,
      ).toHaveLength(4)

      // Non-calendar picker files are not exempted from data-selected bans.
      expect(
        inspectRegistrySourceFile(
          badSource,
          "registry/shadcn/ui/pickers/datetime/date-time-picker-base.tsx",
        ).errors,
      ).toHaveLength(4)

      // Examples and hooks under registry/ are also scanned (stock src/components/ui/ is outside scope).
      expect(
        inspectRegistrySourceFile(
          badSource,
          "registry/shadcn/examples/pickers/demo.tsx",
        ).errors,
      ).toHaveLength(4)
      expect(
        inspectRegistrySourceFile(badSource, "src/components/ui/select.tsx")
          .errors,
      ).toEqual([])
    })

    it("forbids passing data-slot directly on overlay content shells in registry/", () => {
      const badSource = `
      export function Demo() {
        return (
          <>
            <DrawerContent data-slot="custom-drawer">A</DrawerContent>
            <SheetContent data-slot="custom-sheet">B</SheetContent>
            <DialogContent data-slot="custom-dialog">C</DialogContent>
            <PopoverContent data-slot="custom-popover">D</PopoverContent>
            <DrawerKeyboardShell data-slot="custom-shell">E</DrawerKeyboardShell>
            <AlertDrawerContent data-slot="custom-alert-drawer">F</AlertDrawerContent>
            <TemporalPickerContent data-slot="custom-picker">G</TemporalPickerContent>
            <FacetedFilterContent data-slot="custom-ff">H</FacetedFilterContent>
            <TimePickerContent data-slot="custom-tp">I</TimePickerContent>
            <DateTimePickerContent data-slot="custom-dtp">J</DateTimePickerContent>
          </>
        )
      }
    `
      const errors = inspectRegistrySourceFile(
        badSource,
        "registry/shadcn/ui/pickers/faceted-filter.tsx",
      ).errors
      expect(errors).toHaveLength(10)
      expect(errors[0]).toContain("no-overlay-shell-data-slot-override")
      expect(errors[0]).toContain("DrawerContent")
      expect(errors[0]).toContain("data-<feature>-part")
      expect(errors[0]).toContain("12665")

      const goodSource = `
      export function Demo() {
        return (
          <FacetedFilterContent data-faceted-filter-part="content">
            <div data-slot="inner-frame" />
          </FacetedFilterContent>
        )
      }
    `
      expect(
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/pickers/faceted-filter.tsx",
        ).errors,
      ).toEqual([])
    })

    it("requires data-vertical:self-center or my-auto on vertical Separators with fixed height in registry/ and apps/docs/src/playgrounds/", () => {
      const badSource = `
      export function Trigger() {
        const dynamicDir = "vertical" as const
        return (
          <div>
            <Separator orientation="vertical" className="mx-1 h-4" />
            <Separator orientation="vertical" className="mx-1 h-[18px] self-center" />
            <Separator orientation={dynamicDir} className={cn(true ? "mx-1 h-5" : "my-1")} />
          </div>
        )
      }
    `
      const errors = inspectRegistrySourceFile(
        badSource,
        "registry/shadcn/ui/pickers/faceted-filter.tsx",
      ).errors
      expect(errors).toHaveLength(3)
      expect(errors[0]).toContain("vertical-separator-alignment")
      expect(errors[0]).toContain("data-vertical:self-center")
      expect(errors[0]).toContain("my-auto")

      // Applies to relocated apps/docs/src/playgrounds/ files (legacy dev/ shims retired).
      const devErrors = inspectPlaygroundSourceFile(
        `export const x = <Separator orientation="vertical" className="h-4" />`,
        "dev/faceted-filter-showcase.tsx",
      ).errors
      expect(devErrors).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          `export const x = <Separator orientation="vertical" className="h-4" />`,
          "apps/docs/src/playgrounds/faceted-filter-showcase.tsx",
        ).errors,
      ).toHaveLength(1)

      // Valid vertical separators and non-vertical separators pass.
      const goodSource = `
      export function Trigger() {
        return (
          <div>
            <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-center" />
            <Separator orientation="vertical" className="mx-1 h-4 my-auto" />
            <Separator orientation="vertical" className="mx-1" />
            <Separator orientation="horizontal" className="h-2" />
            <Separator className="my-1" />
          </div>
        )
      }
    `
      expect(
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/pickers/faceted-filter.tsx",
        ).errors,
      ).toEqual([])
    })

    it("requires horizontal padding or an explicit // overflow-y-auto: reason comment on overflow-y-auto in registry/shadcn/ui/", () => {
      const badSource = `
      export function Body() {
        return (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" />
            <div className="overflow-y-auto p-0" />
            <div className="overflow-y-auto py-2" />
          </>
        )
      }
    `
      const errors = inspectRegistrySourceFile(
        badSource,
        "registry/shadcn/ui/overlays/adaptive-dialog.tsx",
      ).errors
      expect(errors).toHaveLength(3)
      expect(errors[0]).toContain("overflow-y-auto-horizontal-clearance")
      expect(errors[0]).toContain("// overflow-y-auto:")

      const goodSource = `
      // overflow-y-auto: shared scroll body; callers supply px-4
      export const SHARED_SCROLL = "min-h-0 flex-1 overflow-y-auto"

      export function Body() {
        return (
          <>
            <div className="-mx-4 min-h-0 overflow-y-auto px-4 py-1" />
            <div className="min-h-0 overflow-y-auto p-1" />
            <div className={cn("min-h-0 overflow-y-auto", "px-2")} />
            <div
              // overflow-y-auto: inner list supplies p-1 horizontal padding
              className="min-h-0 flex-1 overflow-y-auto"
            />
          </>
        )
      }
    `
      expect(
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/overlays/adaptive-dialog.tsx",
        ).errors,
      ).toEqual([])
    })

    it("enforces lib data-selected ban, expanded overlay shells, and ADR-0012 bar/indicator CSS guard", () => {
      // 1. registry/core/lib/ is scanned for forbidden data-selected: variant
      expect(
        inspectRegistrySourceFile(
          'export const X = "data-selected:bg-accent"',
          "registry/core/lib/navigation/nav-indicator-engine.ts",
        ).errors.filter((e) =>
          e.includes("[no-base-ui-data-selected-variant]"),
        ),
      ).toHaveLength(1)

      // 2. Expanded overlay shell tags reject direct data-slot overrides
      expect(
        inspectRegistrySourceFile(
          'export function Demo() { return <NavigationMenuContent data-slot="custom" /> }',
          "registry/shadcn/ui/navigation/demo.tsx",
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export function Demo() { return <TimeRangePickerContent data-slot="custom" /> }',
          "registry/shadcn/ui/navigation/demo.tsx",
        ).errors,
      ).toHaveLength(1)

      // 3. ADR-0012 static CSS guard bans transition-all and scaleX/scaleY across bar & nav-indicator modules
      const barIndicatorFiles = collectAdr0012BarIndicatorFiles((relPath) => {
        const absPath = path.join(ROOT_DIR, relPath)
        return fs.existsSync(absPath)
          ? (JSON.parse(fs.readFileSync(absPath, "utf8")) as {
              readonly files?: readonly { readonly path?: string }[]
            })
          : undefined
      })
      for (const requiredModule of [
        "registry/shadcn/ui/navigation/navbar/navbar.tsx",
        "registry/shadcn/ui/navigation/navbar/navbar-core.tsx",
        "registry/shadcn/ui/navigation/navbar/navbar-parts.tsx",
        "registry/shadcn/ui/navigation/navbar/navbar-content.tsx",
        "registry/core/hooks/navigation/use-bar-disclosure.ts",
        "registry/core/lib/navigation/bar-axis-engine.ts",
        "registry/core/lib/navigation/nav-indicator-engine.ts",
      ]) {
        expect(barIndicatorFiles.has(requiredModule)).toBe(true)
      }
      expect(
        barIndicatorFiles.has(
          "registry/shadcn/ui/navigation/nav-indicator-classes.ts",
        ),
      ).toBe(false)

      const navIndicatorErrors = inspectRegistrySourceFile(
        'export const BAD = "transition-all scaleX(1.2)"',
        "registry/core/lib/navigation/nav-indicator-engine.ts",
        { barIndicatorFiles },
      ).errors
      expect(navIndicatorErrors).toHaveLength(2)
      expect(navIndicatorErrors[0]).toContain("[adr-0012-bar-css]")
      expect(navIndicatorErrors[0]).toContain("ADR-0012")

      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all scaleY(0.8)"',
          "registry/shadcn/ui/navigation/navbar/navbar-core.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(2)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all"',
          "registry/shadcn/ui/navigation/navbar/navbar-parts.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all"',
          "registry/shadcn/ui/navigation/navbar/navbar.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "scaleX(1.1)"',
          "registry/core/lib/navigation/bar-axis-engine.ts",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "scaleX(1.1)"',
          "registry/shadcn/ui/navigation/navbar/navbar-content.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all scaleX(1.1)"',
          "registry/core/hooks/navigation/use-bar-disclosure.ts",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(2)
      expect(
        inspectRegistrySourceFile(
          'export const OK = "transition-all scaleX(1)"',
          "registry/shadcn/ui/overlays/alert-drawer.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toEqual([])
    })

    it("enforces hardened overlay shell patterns, vertical SeparatorPrimitive/NavbarSeparator, overflow-y-scroll/overflow-auto, and dynamic ADR-0012 navigation CSS rules", () => {
      // 1. Pattern-matched overlay shells catch all wrapper Content/Shell tags & apps/docs/src/playgrounds/ while excluding NavbarContent
      const wrapperShellBad = `
      export function Shells() {
        return (
          <>
            <TooltipContent data-slot="bad-tip" />
            <SelectContent data-slot="bad-select" />
            <DropdownMenuSubContent data-slot="bad-dd-sub" />
            <ContextMenuSubContent data-slot="bad-cm-sub" />
            <MenubarSubContent data-slot="bad-mb-sub" />
            <DrawerKeyboardShell data-slot="bad-ks" />
            <AlertDrawerContent data-slot="bad-ad" />
            <FacetedFilterContent data-slot="bad-ff" />
            <TimePickerContent data-slot="bad-tp" />
            <TimeRangePickerContent data-slot="bad-trp" />
            <DateTimePickerContent data-slot="bad-dtp" />
            <TemporalPickerContent data-slot="bad-temp" />
            <DatePickerContent data-slot="bad-dp" />
            <NavbarContent data-slot="navbar-content" />
          </>
        )
      }
    `
      const shellErrors = inspectRegistrySourceFile(
        wrapperShellBad,
        "registry/shadcn/ui/overlays/sample.tsx",
      ).errors
      expect(shellErrors).toHaveLength(13)
      expect(shellErrors.some((e) => e.includes("NavbarContent"))).toBe(false)
      expect(
        inspectPlaygroundSourceFile(
          `export const D = <DrawerKeyboardShell data-slot="bad" />`,
          "dev/sample.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          `export const D = <DrawerKeyboardShell data-slot="bad" />`,
          "apps/docs/src/playgrounds/sample.tsx",
        ).errors,
      ).toHaveLength(1)

      // 2. Vertical SeparatorPrimitive and NavbarSeparator require vertical centering on fixed height (including const + arrow-function className)
      const sepBad = `
      const UNCENTERED_SEP_CLASS = "shrink-0 data-vertical:h-5 data-vertical:w-px"
      const CENTERED_SEP_CLASS = "shrink-0 data-vertical:h-5 data-vertical:w-px data-vertical:self-center"

      export function Dividers({ className }: { className?: ((s: unknown) => string) | string }) {
        return (
          <>
            <SeparatorPrimitive orientation="vertical" className="h-4" />
            <NavbarSeparator orientation="vertical" className="h-5" />
            <SeparatorPrimitive
              orientation="vertical"
              className={
                typeof className === "function"
                  ? (state) => cn(UNCENTERED_SEP_CLASS, className(state))
                  : cn(UNCENTERED_SEP_CLASS, className)
              }
            />
            <SeparatorPrimitive
              orientation="vertical"
              className={
                typeof className === "function"
                  ? (state) => cn(CENTERED_SEP_CLASS, className(state))
                  : cn(CENTERED_SEP_CLASS, className)
              }
            />
            <SeparatorPrimitive orientation="vertical" className="h-4 data-vertical:self-center" />
            <NavbarSeparator orientation="vertical" className="h-5 my-auto" />
          </>
        )
      }
    `
      expect(
        inspectRegistrySourceFile(
          sepBad,
          "registry/shadcn/ui/navigation/sample.tsx",
        ).errors,
      ).toHaveLength(3)

      // 3. overflow-y-scroll and overflow-auto also require horizontal padding or comment
      const scrollBad = `
      export function ScrollBoxes() {
        return (
          <>
            <div className="min-h-0 overflow-y-scroll" />
            <div className="min-h-0 overflow-auto" />
            <div className="min-h-0 overflow-y-scroll px-2" />
            <div className="min-h-0 overflow-auto p-1" />
          </>
        )
      }
    `
      const scrollErrors = inspectRegistrySourceFile(
        scrollBad,
        "registry/shadcn/ui/overlays/sample.tsx",
      ).errors
      expect(scrollErrors).toHaveLength(2)
      expect(scrollErrors[0]).toContain("overflow-y-scroll")
      expect(scrollErrors[1]).toContain("overflow-auto")

      // 4. collectAdr0012BarIndicatorFiles dynamically includes navbar & use-nav-indicator hooks and bans transition-all on all navigation/* while allowing scale on scroll-progress.tsx
      const barIndicatorFiles = collectAdr0012BarIndicatorFiles((relPath) => {
        const absPath = path.join(ROOT_DIR, relPath)
        return fs.existsSync(absPath)
          ? (JSON.parse(fs.readFileSync(absPath, "utf8")) as {
              readonly files?: readonly { readonly path?: string }[]
            })
          : undefined
      })
      for (const hookFile of [
        "registry/core/hooks/navigation/use-bar-disclosure.ts",
        "registry/core/hooks/navigation/use-bar-runtime.ts",
        "registry/core/hooks/navigation/use-nav-indicator.ts",
        "registry/shadcn/ui/navigation/navbar/navbar-content.tsx",
      ]) {
        expect(barIndicatorFiles.has(hookFile), hookFile).toBe(true)
      }
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all"',
          "registry/shadcn/ui/navigation/scroll-progress.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const OK = "scale-x-0 scaleX(0.5) scaleY(0.5)"',
          "registry/shadcn/ui/navigation/scroll-progress.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toEqual([])
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all"',
          "registry/core/hooks/navigation/use-bar-runtime.ts",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)

      // 5. apps/docs/src/playgrounds/ files are scanned for data-selected: variant (legacy dev/ shims retired)
      expect(
        inspectPlaygroundSourceFile(
          'export const BAD = "data-selected:bg-primary"',
          "dev/sample.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          'export const BAD = "data-selected:bg-primary"',
          "apps/docs/src/playgrounds/sample.tsx",
        ).errors,
      ).toHaveLength(1)
    })

    it("enforces [no-static-jsx-inspection], [no-direct-match-media], [no-as-never], and [non-modal-has-css-sync]", () => {
      // 1. [no-static-jsx-inspection]
      const jsxBad = `
      import { Children } from "react"
      import { containsElementOfType, partitionElementChildren } from "@/lib/responsive-overlay-helpers"
      export function Bad(props: { children: unknown }) {
        containsElementOfType(props.children, "div")
        partitionElementChildren(props.children, {})
        Children.toArray(props.children)
        React.Children.map(props.children, (x) => x)
        return null
      }
    `
      const jsxErrors = inspectRegistrySourceFile(
        jsxBad,
        "registry/shadcn/ui/overlays/bad.tsx",
      ).errors
      expect(jsxErrors.length).toBeGreaterThanOrEqual(4)
      expect(jsxErrors[0]).toContain("[no-static-jsx-inspection]")
      expect(
        inspectRegistrySourceFile(
          `// Children.toArray and containsElementOfType in comment\nexport function Good() { return <div /> }`,
          "registry/shadcn/ui/overlays/good.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectRegistrySourceFile(jsxBad, "registry/core/lib/not-ui.ts").errors,
      ).toEqual([])

      // 2. [no-direct-match-media]
      const matchMediaBad = `
      export function probe() {
        return window.matchMedia("(min-width: 768px)").matches || globalThis.matchMedia("(hover: hover)").matches
      }
    `
      const mmErrors = inspectRegistrySourceFile(
        matchMediaBad,
        "registry/core/hooks/use-bad.ts",
      ).errors
      expect(mmErrors).toHaveLength(2)
      expect(mmErrors[0]).toContain("[no-direct-match-media]")
      expect(
        inspectRegistrySourceFile(
          matchMediaBad,
          "registry/core/lib/media-query-store.ts",
        ).errors,
      ).toEqual([])

      // 4. [no-as-never]
      const asNeverBad = `export const x = ({} as never)`
      const asNeverErrors = inspectRegistrySourceFile(
        asNeverBad,
        "registry/shadcn/ui/overlays/bad.tsx",
      ).errors
      expect(asNeverErrors).toHaveLength(1)
      expect(asNeverErrors[0]).toContain("[no-as-never]")
      expect(
        inspectRegistrySourceFile(
          `// as never in comment\nexport type Empty = Record<string, never>`,
          "registry/shadcn/ui/overlays/good.tsx",
        ).errors,
      ).toEqual([])

      // 4b. [no-testid]
      const testIdBad = `
        export function Demo() {
          const obj = { "data-testid": "x", ["data-testid"]: "y" }
          return <div data-testid="demo" {...obj} />
        }
      `
      const testIdErrors = inspectRegistrySourceFile(
        testIdBad,
        "registry/shadcn/examples/navigation/bad-demo.tsx",
      ).errors
      expect(testIdErrors).toHaveLength(3)
      expect(testIdErrors[0]).toContain("[no-testid]")
      expect(
        inspectRegistrySourceFile(
          `// data-testid in comment\nexport interface Props { readonly "data-testid"?: string }\nexport function Ok(props: Props) { return <div {...props} /> }`,
          "registry/shadcn/ui/overlays/good.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          testIdBad,
          "apps/docs/src/playgrounds/navbar-playground.tsx",
        ).errors,
      ).toEqual([])

      // 5. [non-modal-has-css-sync] & overlay CSS governance
      const overlayManifests = loadOverlayManifests()
      const realIndexCssSource = fs.readFileSync(
        path.join(ROOT_DIR, "src/index.css"),
        "utf8",
      )
      expect(
        validateSplitSurfaceCssGovernance({
          ...overlayManifests,
          indexCssSource: realIndexCssSource,
        }),
      ).toEqual([])

      // Rejects adjacent sibling '+' combinator (breaks across Base UI FocusGuard)
      const adjacentCombinatorErrors = validateSplitSurfaceCssGovernance({
        ...overlayManifests,
        adaptiveOverlayCssManifest: {
          ...overlayManifests.adaptiveOverlayCssManifest,
          css: {
            '[data-slot="sheet-overlay"]:has(+ [data-slot="sheet-content"][data-non-modal])':
              { display: "none" },
          },
        },
        indexCssSource: realIndexCssSource,
      })
      expect(
        adjacentCombinatorErrors.some((e) =>
          e.includes("[non-modal-has-css-sync]"),
        ),
      ).toBe(true)

      // Rejects missing manifest "css" block
      const missingCssErrors = validateSplitSurfaceCssGovernance({
        ...overlayManifests,
        adaptiveOverlayCssManifest: {},
        indexCssSource: realIndexCssSource,
      })
      expect(
        missingCssErrors.some((e) => e.includes("[non-modal-has-css-sync]")),
      ).toBe(true)
    })

    it("rejects unconditional potentially-undefined style, aria-*, and href keys in mergeProps/mergePropsN while allowing guarded spreads and statically defined values", () => {
      const badDirect = `
        import { mergeProps } from "@base-ui/react/merge-props"
        export const out = mergeProps<"div">({
          id: "x",
          style: resolvedStyle,
          "aria-disabled": isDisabled || undefined,
          href: maybeHref,
        }, props)
      `
      const badShorthands = `
        import { mergeProps } from "@base-ui/react/merge-props"
        export const a = mergeProps<"div">({ style }, props)
        export const b = mergeProps<"a">({ href }, props)
      `
      const badHoistedAndJsx = `
        import { mergeProps } from "@base-ui/react/merge-props"
        const baseProps = { className: "a", style, "aria-controls": maybeControls }
        const hoistedLink = <a {...mergeProps<"a">({ href }, rest)} />
        export const out = mergeProps<"div">(baseProps, rest)
        export const view = hoistedLink
      `
      const goodGuardedAndStatic = `
        import { mergeProps } from "@base-ui/react/merge-props"
        const isSelected = listbox?.isSelected(value) ?? false
        export const a = mergeProps<"a">({
          id: "x",
          "aria-selected": isSelected,
          "aria-expanded": Boolean(isOpen),
          "aria-hidden": "true",
          href: "/docs",
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
          ...(isDisabled ? { "aria-disabled": true } : {}),
          ...(maybeHref !== undefined ? { href: maybeHref } : {}),
        }, props)
        export const b = mergeProps<"div">({ style: { color: "red" } }, props)
      `
      const goodScopedNonCollision = `
        import { mergeProps } from "@base-ui/react/merge-props"
        const props = { style, href, "aria-disabled": maybeDisabled }
        export function ComponentA() {
          const baseProps = { style, "aria-labelledby": maybeId }
          return <div {...baseProps} />
        }
        export function ComponentB(props: Record<string, unknown>) {
          const baseProps = { id: "safe", "aria-selected": true }
          return mergeProps<"div">(baseProps, props)
        }
      `
      const badCastComputedAndMergePropsN = `
        import { mergeProps, mergePropsN } from "@base-ui/react/merge-props"
        const ARIA_KEY = "aria-labelledby"
        const bag = [{ ["href"]: maybeHref } satisfies Record<string, unknown>]
        export const c = mergeProps<"div">({ style } as Record<string, unknown>, rest)
        export const d = mergeProps<"div">({ ["aria-disabled" as const]: maybeDisabled, [ARIA_KEY]: maybeLabel }, rest)
        export const e = mergePropsN([{ style }, rest])
        export const f = mergePropsN(bag)
      `

      expect(
        inspectRegistrySourceFile(
          badDirect,
          "registry/shadcn/ui/pickers/example.tsx",
        ).errors,
      ).toHaveLength(3)
      expect(
        inspectRegistrySourceFile(
          badShorthands,
          "registry/shadcn/ui/pickers/example.tsx",
        ).errors,
      ).toHaveLength(2)
      expect(
        inspectRegistrySourceFile(
          badHoistedAndJsx,
          "registry/shadcn/ui/navigation/example.tsx",
        ).errors,
      ).toHaveLength(3)
      expect(
        inspectRegistrySourceFile(
          goodGuardedAndStatic,
          "registry/shadcn/ui/pickers/example.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectRegistrySourceFile(
          goodScopedNonCollision,
          "registry/shadcn/ui/navigation/example.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectRegistrySourceFile(
          badCastComputedAndMergePropsN,
          "registry/shadcn/ui/pickers/example.tsx",
        ).errors,
      ).toHaveLength(5)
    })

    it("forbids safe-area/keyboard pb-[...] inset rules in picker zone constants, picker zones, and footers (including const bindings, as/satisfies, computed keys, hoisted JSX, shadowing, and duplicates)", () => {
      // 1. Direct violations in PICKER_*_CLASS constants & duplicate violations in one file
      const badConstantsAndFooters = `
        export const PICKER_SCROLL_BODY_CLASS =
          "min-h-0 flex-1 group-[[data-surface=drawer][data-edge=bottom]:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] group-[[data-surface=sheet]:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]"
        export const PICKER_FOOTER_CLASS =
          "shrink-0 group-data-[surface=sheet]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]"
        export function Footer() {
          return (
            <>
              <TemporalPickerFooter className="data-[surface=drawer]:data-[edge=bottom]:pb-[calc(0.625rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]" />
              <CommandPanelFooter className="data-[surface=sheet]:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]" />
            </>
          )
        }
      `
      const directErrors = inspectRegistrySourceFile(
        badConstantsAndFooters,
        "registry/shadcn/ui/pickers/shared/temporal-picker.tsx",
      ).errors
      expect(directErrors).toHaveLength(5)
      expect(directErrors[0]).toContain("[picker-zone-no-inset-override]")

      // 2. Same-file const bindings, as/satisfies unwrapping, computed keys, hoisted JSX variables, and same-const duplicate sites
      const badIndirect = `
        const SHEET_INSET =
          "data-[surface=sheet]:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]" as const
        const ZONE_PROPS = {
          ["data-picker-zone"]: "footer" as const,
          ["className"]: (
            "data-[surface=drawer]:pb-[var(--drawer-keyboard-inset,0px)]" satisfies string
          ),
        }
        export function Picker() {
          const hoistedFooter = <div {...ZONE_PROPS} />
          const hoistedBody = <DatePickerFooter className={cn("p-2", SHEET_INSET)} />
          const secondBody = <DateRangePickerFooter className={cn("p-2", SHEET_INSET)} />
          return (
            <div>
              {hoistedBody}
              {secondBody}
              {hoistedFooter}
            </div>
          )
        }
      `
      const indirectErrors = inspectRegistrySourceFile(
        badIndirect,
        "registry/shadcn/ui/pickers/bad-picker.tsx",
      ).errors
      expect(indirectErrors).toHaveLength(3)
      expect(
        indirectErrors.every((e) =>
          e.includes("[picker-zone-no-inset-override]"),
        ),
      ).toBe(true)

      // 3. Cross-function non-interference (parameter & local shadowing) and clean design padding
      const goodSource = `
        const ZONE_CLASS = "data-[surface=sheet]:pb-[env(safe-area-inset-bottom,0px)]"
        export function ShadowedParam(ZONE_CLASS: string) {
          return <DatePickerFooter className={cn("px-3 py-2", ZONE_CLASS)} />
        }
        export function ShadowedLocal() {
          const ZONE_CLASS = "px-3 py-2"
          return <TemporalPickerFooter className={ZONE_CLASS} />
        }
        export function CleanZones() {
          return (
            <div data-picker-zone="body" className="p-4">
              <DateRangePickerFooter className="px-3 py-2" />
            </div>
          )
        }
      `
      expect(
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/pickers/shared/temporal-picker.tsx",
        ).errors,
      ).toEqual([])

      // 4. Non-UI registry files are ignored; real shipped picker files pass cleanly
      expect(
        inspectRegistrySourceFile(
          badConstantsAndFooters,
          "registry/shadcn/examples/pickers/demo.tsx",
        ).errors,
      ).toEqual([])
      for (const realRelPath of [
        "registry/shadcn/ui/pickers/shared/temporal-picker.tsx",
        "registry/shadcn/ui/pickers/shared/temporal-picker-core.tsx",
        "registry/shadcn/ui/pickers/command-panel.tsx",
      ]) {
        const realSource = fs.readFileSync(
          path.join(ROOT_DIR, realRelPath),
          "utf8",
        )
        expect(
          inspectRegistrySourceFile(realSource, realRelPath).errors,
          realRelPath,
        ).toEqual([])
      }
    })

    it("requires both vertical and horizontal focus-ring clearance (or // overflow-x-auto: comment) on overflow-x-auto/scroll in registry/shadcn/ui/", () => {
      const badDirectAndDuplicates = `
        export function Strip() {
          return (
            <>
              <div className="flex overflow-x-auto" />
              <div className="flex overflow-x-auto px-2" />
              <div className="flex overflow-x-scroll py-1" />
              <div className="flex overflow-x-auto p-0" />
              <div className="flex overflow-x-auto px-0 py-0" />
              <div className="flex overflow-x-auto md:px-2 md:py-1" />
              <div className="flex overflow-x-auto" />
            </>
          )
        }
      `
      const directErrors = inspectRegistrySourceFile(
        badDirectAndDuplicates,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors
      expect(directErrors).toHaveLength(7)
      expect(directErrors[0]).toContain("[overflow-x-auto-clearance]")
      expect(directErrors[0]).toContain("// overflow-x-auto:")
      expect(directErrors[2]).toContain("overflow-x-scroll")

      // Same-file const bindings, hoisted JSX variables, TS casts/satisfies, computed keys, and conditional && non-pairing
      const badIndirect = `
        const UNPADDED_CONST = "flex overflow-x-auto px-1" as const
        const BARE_SCROLL = "flex overflow-x-scroll" satisfies string
        const hoistedStrip = <div className="flex overflow-x-auto py-1" />

        export function UsesBindings({ condA, condB }: { condA: boolean; condB: boolean }) {
          const computedProps = { ["className"]: ("flex overflow-x-auto px-2" as string) }
          return (
            <>
              {hoistedStrip}
              <div className={UNPADDED_CONST} />
              <div className={cn(BARE_SCROLL, "px-1")} />
              <div {...computedProps} />
              <div className={cn(condA && "overflow-x-auto", condB && "px-1 py-1")} />
            </>
          )
        }
      `
      const indirectErrors = inspectRegistrySourceFile(
        badIndirect,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors
      expect(indirectErrors).toHaveLength(5)
      expect(
        indirectErrors.every((e) => e.includes("[overflow-x-auto-clearance]")),
      ).toBe(true)

      // Lexical parameter shadowing & cross-function non-interference
      const scopingSource = `
        const SHARED_PAD = "px-2 py-1"
        const SHARED_SCROLL = "flex overflow-x-auto"

        export function SafeUsesOuterPad() {
          return <div className={cn(SHARED_SCROLL, SHARED_PAD)} />
        }

        export function BadShadowedParam(SHARED_PAD: string) {
          return <div className={cn(SHARED_SCROLL, SHARED_PAD)} />
        }

        export function BadShadowedLocal() {
          const SHARED_PAD = "px-2"
          return <div className={cn(SHARED_SCROLL, SHARED_PAD)} />
        }
      `
      const scopingErrors = inspectRegistrySourceFile(
        scopingSource,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors
      expect(scopingErrors).toHaveLength(2)

      // Exported unconsumed const without padding or comment fails too
      const exportedUnconsumed = `
        export const ORPHAN_SCROLL = "flex overflow-x-auto px-2"
      `
      expect(
        inspectRegistrySourceFile(
          exportedUnconsumed,
          "registry/shadcn/ui/navigation/sample.tsx",
        ).errors,
      ).toHaveLength(1)

      // Valid patterns: px+py, p-*, pl+pr+pt+pb, ps+pe+pt+pb, useRender props, const composed in cn(), and documented // overflow-x-auto: comment
      const goodSource = `
        const X_STRIP = "flex overflow-x-auto" as const
        // overflow-x-auto: shared helper; callers own focus-ring padding
        export const DOCUMENTED_STRIP = "flex overflow-x-auto"

        export function ValidStrips({ isTop }: { isTop: boolean }) {
          const rendered = useRender({
            props: {
              className: cn(
                "m-0 flex",
                isTop ? "min-w-0 overflow-x-auto -mx-1 -my-1 px-1 py-1" : "p-0",
              ),
            },
          })
          return (
            <>
              {rendered}
              <div className="flex overflow-x-auto -mx-1 -my-1 px-1 py-1" />
              <div className="flex overflow-x-scroll p-1" />
              <div className="flex overflow-x-auto pl-1 pr-1 pt-1 pb-1" />
              <div className="flex overflow-x-auto ps-1 pe-1 pt-1 pb-1" />
              <div className={cn(X_STRIP, "px-2 py-1")} />
              <div
                // overflow-x-auto: inner wrapper owns horizontal and vertical clearance
                className="flex overflow-x-auto"
              />
            </>
          )
        }
      `
      expect(
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/navigation/sample.tsx",
        ).errors,
      ).toEqual([])

      // Non-registry/shadcn/ui/ paths are ignored
      expect(
        inspectRegistrySourceFile(
          badDirectAndDuplicates,
          "registry/shadcn/examples/navigation/sample-demo.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          badDirectAndDuplicates,
          "apps/docs/src/playgrounds/sample.tsx",
        ).errors,
      ).toEqual([])
    })

    it("hardens [non-modal-has-css-sync] with comment-stripped CSS display: none and adjacent combinator checks", () => {
      const overlayManifests = loadOverlayManifests()
      const validIndexCss = [
        '/* Avoid [data-slot="sheet-overlay"]:has(+ ...) adjacent combinator */',
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]),',
        '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }',
      ].join("\n")

      // 1. Valid CSS with comment mentioning forbidden '+' passes cleanly
      expect(
        validateSplitSurfaceCssGovernance({
          ...overlayManifests,
          indexCssSource: validIndexCss,
        }),
      ).toEqual([])

      // 2. Rejects commented-out index.css rules and missing/partial display: none declarations
      for (const badCss of [
        '/* [data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; } */',
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { /* display: none; */ visibility: hidden; }',
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]) { display: none; }\n[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { opacity: 0; }',
      ]) {
        const cssErrors = validateSplitSurfaceCssGovernance({
          ...overlayManifests,
          indexCssSource: badCss,
        })
        expect(
          cssErrors.some((e) => e.includes("[non-modal-has-css-sync]")),
          badCss,
        ).toBe(true)
      }
    })
  },
)
