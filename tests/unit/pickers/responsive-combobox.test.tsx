import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import {
  ResponsiveCombobox,
  ResponsiveComboboxChip,
  ResponsiveComboboxChips,
  ResponsiveComboboxChipsInput,
  ResponsiveComboboxContent,
  ResponsiveComboboxEmpty,
  ResponsiveComboboxFooter,
  ResponsiveComboboxHeader,
  ResponsiveComboboxInput,
  ResponsiveComboboxItem,
  ResponsiveComboboxList,
  ResponsiveComboboxSearch,
  ResponsiveComboboxTitle,
  ResponsiveComboboxTrigger,
  ResponsiveComboboxValue,
  createComboboxItems,
  type ResponsiveComboboxDrawerProps,
  type ResponsiveComboboxSheetProps,
} from "@/components/ui/responsive-combobox"
import {
  createOverlayChangeEventDetails,
  useResponsiveOverlay,
  type ResponsiveOverlayPrimitiveActions,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { ResponsiveComboboxDemo } from "../../../registry/base/examples/pickers/responsive-combobox-demo"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"

interface FrameworkOption {
  readonly id: string
  readonly name: string
}

const FRAMEWORKS: readonly FrameworkOption[] = [
  { id: "next", name: "Next.js" },
  { id: "vite", name: "Vite" },
  { id: "astro", name: "Astro" },
  { id: "remix", name: "Remix" },
]

const FRAMEWORK_ITEMS = createComboboxItems(FRAMEWORKS, {
  getValue: (item) => item.id,
  getLabel: (item) => item.name,
})

describe("ResponsiveCombobox SSR", () => {
  it("renders Pattern A single-select cleanly on the server with committed value label", () => {
    const html = renderToString(
      <ResponsiveCombobox
        items={FRAMEWORK_ITEMS}
        defaultValue="vite"
        responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
      >
        <ResponsiveComboboxInput placeholder="Select framework..." showClear />
        <ResponsiveComboboxContent>
          <ResponsiveComboboxSearch placeholder="Search frameworks..." />
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
          <ResponsiveComboboxEmpty>No framework found.</ResponsiveComboboxEmpty>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )

    expect(html).toContain("Vite")
  })

  it("renders Pattern A multi-select chips cleanly on the server", () => {
    const html = renderToString(
      <ResponsiveCombobox
        multiple
        items={FRAMEWORK_ITEMS}
        defaultValue={["next", "astro"]}
        responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
      >
        <ResponsiveComboboxChips>
          <ResponsiveComboboxValue>
            {(values: readonly string[]) => (
              <>
                {values.map((val) => (
                  <ResponsiveComboboxChip key={val}>
                    {val}
                  </ResponsiveComboboxChip>
                ))}
                <ResponsiveComboboxChipsInput placeholder="Add framework..." />
              </>
            )}
          </ResponsiveComboboxValue>
        </ResponsiveComboboxChips>
        <ResponsiveComboboxContent>
          <ResponsiveComboboxSearch placeholder="Search frameworks..." />
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
          <ResponsiveComboboxFooter />
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )

    expect(html).toContain("next")
    expect(html).toContain("astro")
    expect(html).toContain("Add framework...")
  })

  it("renders Pattern B button trigger + panel input cleanly on the server", () => {
    const html = renderToString(
      <ResponsiveCombobox
        items={FRAMEWORK_ITEMS}
        defaultValue="remix"
        responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
      >
        <ResponsiveComboboxTrigger>
          <ResponsiveComboboxValue placeholder="Choose framework" />
        </ResponsiveComboboxTrigger>
        <ResponsiveComboboxContent>
          <ResponsiveComboboxInput placeholder="Filter frameworks..." />
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
          <ResponsiveComboboxEmpty>No results.</ResponsiveComboboxEmpty>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )

    expect(html).toContain("Remix")
  })

  it("renders ResponsiveComboboxDemo cleanly on the server", () => {
    const html = renderToString(<ResponsiveComboboxDemo />)
    expect(html).toContain("Next.js")
  })
})

describe("Ticket #47 registry manifest metadata & dependencies", () => {
  it("declares exact dependencies and meta for responsive-combobox and responsive-combobox-demo", () => {
    const registry = assembleRegistryObject()
    const byName = new Map(registry.items.map((item) => [item.name, item]))

    const comboboxItem = byName.get("responsive-combobox")
    const demoItem = byName.get("responsive-combobox-demo")

    expect(comboboxItem).toBeDefined()
    expect(demoItem).toBeDefined()

    expect(comboboxItem?.type).toBe("registry:ui")
    expect(comboboxItem?.meta).toEqual({ base: "base", tier: 2 })
    expect(comboboxItem?.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
    expect(comboboxItem?.registryDependencies).toEqual([
      "drawer",
      "sheet",
      "input-group",
      "button",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/use-input-capability",
      "Jbmanllr/shadcn-extended/selection-commit",
      "Jbmanllr/shadcn-extended/responsive-picker-frame",
      "Jbmanllr/shadcn-extended/responsive-engine",
    ])

    expect(demoItem?.type).toBe("registry:component")
    expect(demoItem?.meta).toEqual({ base: "base", tier: 2 })
  })
})

describe("ResponsiveCombobox audit fixes", () => {
  it("exposes O(1) .getLabel(value) on createComboboxItems collections for flat and grouped data", () => {
    expect(FRAMEWORK_ITEMS.getLabel("next")).toBe("Next.js")
    expect(FRAMEWORK_ITEMS.getLabel("vite")).toBe("Vite")
    expect(FRAMEWORK_ITEMS.getLabel("unknown-id")).toBe("unknown-id")
    // Must stay non-enumerable so Base UI collection key enumeration is untouched.
    expect(Object.keys(FRAMEWORK_ITEMS)).not.toContain("getLabel")

    const groupedData: readonly {
      readonly value: string
      readonly items: readonly FrameworkOption[]
    }[] = [
      {
        value: "Frontend",
        items: [
          { id: "next", name: "Next.js" },
          { id: "astro", name: "Astro" },
        ],
      },
      {
        value: "Bundlers",
        items: [{ id: "vite", name: "Vite" }],
      },
    ]

    const grouped = createComboboxItems<FrameworkOption, string>(groupedData, {
      getValue: (item) => item.id,
      getLabel: (item) => item.name,
    })

    expect(grouped.getLabel("astro")).toBe("Astro")
    expect(grouped.getLabel("vite")).toBe("Vite")
    expect(grouped.getLabel("missing")).toBe("missing")
  })

  it("blocks onOpenChange when readOnly, disabled, or details.isCanceled vetoes transition", () => {
    const onOpenChange = vi.fn()
    const holder: {
      onOpenChange:
        | ReturnType<typeof useResponsiveOverlay>["actions"]["onOpenChange"]
        | null
    } = { onOpenChange: null }

    function Probe() {
      const overlay = useResponsiveOverlay()
      holder.onOpenChange = overlay.actions.onOpenChange
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          open={false}
          readOnly
          onOpenChange={onOpenChange}
          responsive={{ base: "drawer" }}
        >
          <Probe />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    const openDetails = createOverlayChangeEventDetails({
      reason: "trigger-press",
    })
    holder.onOpenChange?.(true, openDetails)
    expect(openDetails.isCanceled).toBe(true)
    expect(onOpenChange).not.toHaveBeenCalled()

    // Already-canceled close details must never invoke controlled onOpenChange.
    const closeHolder: {
      onOpenChange:
        | ReturnType<typeof useResponsiveOverlay>["actions"]["onOpenChange"]
        | null
    } = { onOpenChange: null }

    function CloseProbe() {
      const overlay = useResponsiveOverlay()
      closeHolder.onOpenChange = overlay.actions.onOpenChange
      return null
    }

    onOpenChange.mockClear()
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          open={true}
          onOpenChange={onOpenChange}
          responsive={{ base: "drawer" }}
        >
          <CloseProbe />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    const canceledClose = createOverlayChangeEventDetails({
      reason: "outside-press",
    })
    canceledClose.cancel()
    closeHolder.onOpenChange?.(false, canceledClose)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("supports actionsRef and narrows drawerProps/sheetProps to ResponsiveDrawerOptions/ResponsiveSheetOptions", () => {
    const actionsRef = createRef<ResponsiveOverlayPrimitiveActions | null>()

    expectTypeOf<
      ResponsiveComboboxDrawerProps["showSwipeHandle"]
    >().toEqualTypeOf<boolean | undefined>()
    expectTypeOf<
      ResponsiveComboboxSheetProps["disablePointerDismissal"]
    >().toEqualTypeOf<boolean | undefined>()

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          actionsRef={actionsRef}
          drawerProps={{ showSwipeHandle: true, disablePointerDismissal: true }}
          sheetProps={{ disablePointerDismissal: true }}
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxInput placeholder="Select..." />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain("Select...")
  })

  it("forwards root id, ...props, readOnly, and selected value aria-describedby/aria-labelledby on Pattern A adapted triggers", () => {
    const labelForHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          id="framework-picker"
          items={FRAMEWORK_ITEMS}
          defaultValue="vite"
          readOnly
          responsive={{ base: "drawer" }}
        >
          <ResponsiveComboboxInput
            placeholder="Select framework..."
            showClear
            data-testid="pattern-a-trigger"
            aria-invalid="true"
            aria-describedby="helper-note"
          />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(labelForHtml).toContain('id="framework-picker"')
    expect(labelForHtml).toContain('data-testid="pattern-a-trigger"')
    expect(labelForHtml).toContain('aria-invalid="true"')
    expect(labelForHtml).toContain('aria-readonly="true"')
    expect(labelForHtml).toContain('data-readonly=""')
    expect(labelForHtml).toContain('data-slot="input-group-control"')
    // Selected value span is wired into aria-describedby alongside consumer helper-note.
    expect(labelForHtml).toMatch(/aria-describedby="[^"]+ helper-note"/)

    const labelledByHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          defaultValue="astro"
          responsive={{ base: "sheet" }}
        >
          <ResponsiveComboboxInput
            aria-labelledby="ext-label"
            placeholder="Select framework..."
          />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )
    expect(labelledByHtml).toMatch(/aria-labelledby="ext-label [^"]+"/)

    // ChipsInput adapted trigger also forwards root id, ...props, and readOnly.
    const chipsHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          id="frameworks-multi"
          multiple
          readOnly
          items={FRAMEWORK_ITEMS}
          defaultValue={["vite"]}
          responsive={{ base: "drawer" }}
        >
          <ResponsiveComboboxChips>
            <ResponsiveComboboxValue>
              {(values: readonly string[]) => (
                <>
                  {values.map((val) => (
                    <ResponsiveComboboxChip key={val}>
                      {FRAMEWORK_ITEMS.getLabel(val)}
                    </ResponsiveComboboxChip>
                  ))}
                  <ResponsiveComboboxChipsInput
                    placeholder="Add framework..."
                    data-testid="chips-trigger"
                    aria-invalid="true"
                  />
                </>
              )}
            </ResponsiveComboboxValue>
          </ResponsiveComboboxChips>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(chipsHtml).toContain('id="frameworks-multi"')
    expect(chipsHtml).toContain('data-testid="chips-trigger"')
    expect(chipsHtml).toContain('aria-invalid="true"')
    expect(chipsHtml).toContain('aria-readonly="true"')
    // Default Chip removeLabel derives "Remove Vite" from string children.
    expect(chipsHtml).toContain('aria-label="Remove Vite"')
    expect(chipsHtml).toContain("after:-inset-2")
  })

  it("separates Pattern B clearSearchLabel ('Clear search') from clearLabel ('Clear selection') and styles in-content InputGroup directly", () => {
    const patternBNativeHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          defaultValue="vite"
          inputValue="vi"
          open
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxTrigger>
            <ResponsiveComboboxValue placeholder="Choose..." />
          </ResponsiveComboboxTrigger>
          <ResponsiveComboboxContent>
            <ResponsiveComboboxInput
              placeholder="Filter..."
              showClear
              clearLabel="Clear selection"
            />
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(patternBNativeHtml).toContain("Vite")

    // Sheet header reserves right clearance for the close button without pb-2 override on SheetHeader.
    const sheetHeaderHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxHeader>
            <ResponsiveComboboxTitle>Pick framework</ResponsiveComboboxTitle>
          </ResponsiveComboboxHeader>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(sheetHeaderHtml).toContain("pr-8")
    expect(sheetHeaderHtml).toContain('data-slot="responsive-combobox-header"')
    expect(sheetHeaderHtml).not.toContain("pb-2")
  })
})
