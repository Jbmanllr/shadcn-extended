import { createRef } from "react"
import { Field } from "@base-ui/react/field"
import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import {
  ResponsiveCombobox,
  ResponsiveComboboxChip,
  ResponsiveComboboxChips,
  ResponsiveComboboxChipsInput,
  ResponsiveComboboxContent,
  ResponsiveComboboxDescription,
  ResponsiveComboboxEmpty,
  ResponsiveComboboxFooter,
  ResponsiveComboboxHeader,
  ResponsiveComboboxInput,
  ResponsiveComboboxItem,
  ResponsiveComboboxList,
  ResponsiveComboboxSearch,
  ResponsiveComboboxSeparator,
  ResponsiveComboboxTitle,
  ResponsiveComboboxTrigger,
  ResponsiveComboboxValue,
  createComboboxItems,
  type ResponsiveComboboxDrawerProps,
  type ResponsiveComboboxSheetProps,
} from "@/components/ui/responsive-combobox"
import { guardComboboxImeKeyDown } from "@/components/ui/responsive-combobox-core"
import {
  OverlaySlotsProvider,
  createOverlayChangeEventDetails,
  useResponsiveOverlay,
  type ResponsiveOverlayPrimitiveActions,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  useSelectionCommitContext,
  type SelectionCommitState,
} from "@/components/ui/selection-commit"
import { ResponsiveComboboxDemo } from "../../../registry/shadcn/examples/pickers/responsive-combobox-demo"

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
    expect(html).toContain("<form")
    expect(html).toContain("Next.js")
    expect(html).toContain("EU Central (Frankfurt)")
    expect(html).toContain("Production lock (read-only)")
    expect(html).toContain("Legacy target (disabled)")
    expect(html).not.toContain("...")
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
    expect(labelForHtml).not.toContain("aria-readonly")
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
    expect(chipsHtml).toContain('data-readonly=""')
    const chipsTriggerMatch = chipsHtml.match(
      /<button[^>]*data-testid="chips-trigger"[^>]*>/,
    )
    expect(chipsTriggerMatch?.[0]).toBeTruthy()
    expect(chipsTriggerMatch?.[0]).not.toContain("aria-readonly")
    // Default Chip removeLabel derives "Remove Vite" from string children.
    expect(chipsHtml).toContain('aria-label="Remove Vite"')
    expect(chipsHtml).toContain("after:min-h-11")
    expect(chipsHtml).toContain("after:min-w-11")

    // ResponsiveComboboxTrigger omits invalid aria-readonly on Drawer and Sheet plain buttons.
    for (const ssrBreakpoint of ["base", "sm"] as const) {
      const triggerHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint={ssrBreakpoint}>
          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            defaultValue="vite"
            readOnly
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxTrigger data-testid="ro-trigger">
              <ResponsiveComboboxValue placeholder="Select..." />
            </ResponsiveComboboxTrigger>
          </ResponsiveCombobox>
        </ResponsiveProvider>,
      )

      expect(triggerHtml).toContain('data-readonly=""')
      expect(triggerHtml).not.toContain("aria-readonly")
    }
  })

  it("forwards both normalized defaultValue and normalized resetValue to SelectionCommit despite local uncontrolled state", () => {
    let uncontrolledCommit: SelectionCommitState<unknown> | null = null
    let explicitResetCommit: SelectionCommitState<unknown> | null = null

    function UncontrolledProbe() {
      uncontrolledCommit = useSelectionCommitContext().state
      return null
    }

    function ExplicitResetProbe() {
      explicitResetCommit = useSelectionCommitContext().state
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          defaultValue={["next"]}
          responsive={{ base: "drawer" }}
        >
          <UncontrolledProbe />
        </ResponsiveCombobox>
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          value={["next", "vite"]}
          resetValue={["astro"]}
          onValueChange={() => {}}
          responsive={{ base: "drawer" }}
        >
          <ExplicitResetProbe />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(uncontrolledCommit!.resetValue).toEqual(["next"])
    expect(uncontrolledCommit!.canReset).toBe(false)

    expect(explicitResetCommit!.resetValue).toEqual(["astro"])
    expect(explicitResetCommit!.canReset).toBe(true)
    expect(explicitResetCommit!.canClear).toBe(true)
  })

  it("supports Base UI render on ResponsiveComboboxTitle and ResponsiveComboboxDescription on native combobox surface", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer", lg: "combobox" }}
        >
          <ResponsiveComboboxHeader>
            <ResponsiveComboboxTitle
              render={<h4 id="custom-combobox-title" />}
              className="tracking-tight"
            >
              Pick framework
            </ResponsiveComboboxTitle>
            <ResponsiveComboboxTitle
              render={(props) => (
                <h3 {...props} style={{ color: "blue", ...props.style }} />
              )}
            >
              Fn heading
            </ResponsiveComboboxTitle>
            <ResponsiveComboboxDescription render={<span />}>
              Choose one option
            </ResponsiveComboboxDescription>
          </ResponsiveComboboxHeader>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(html).toContain('<h4 id="custom-combobox-title"')
    expect(html).toContain('data-slot="responsive-combobox-title"')
    expect(html).toContain("tracking-tight")
    expect(html).toMatch(
      /<h3[^>]*data-slot="responsive-combobox-title"[^>]*id="[^"]+"[^>]*style="color:blue"/,
    )
    expect(html).toContain('<span data-slot="responsive-combobox-description"')
  })

  it("preserves stock host data-slot attributes while stamping data-combobox-part across all 3 Surfaces", () => {
    for (const surface of ["combobox", "drawer", "sheet"] as const) {
      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            defaultValue="vite"
            responsive={{ base: surface }}
          >
            <ResponsiveComboboxInput placeholder="Pick framework" />
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>Frameworks</ResponsiveComboboxTitle>
              <ResponsiveComboboxDescription>
                Choose a framework
              </ResponsiveComboboxDescription>
            </ResponsiveComboboxHeader>
          </ResponsiveCombobox>
        </ResponsiveProvider>,
      )

      expect(html).toContain('data-slot="input-group"')
      expect(html).not.toContain('data-slot="responsive-combobox-input-group"')
      expect(html).toContain('data-combobox-part="input-group"')
      expect(html).toContain('data-combobox-part="header"')
      expect(html).toContain('data-combobox-part="title"')
      expect(html).toContain('data-combobox-part="description"')

      if (surface === "drawer") {
        expect(html).toContain('data-slot="drawer-header"')
        expect(html).toContain('data-slot="drawer-title"')
        expect(html).toContain('data-slot="drawer-description"')
      } else if (surface === "sheet") {
        expect(html).toContain('data-slot="sheet-header"')
        expect(html).toContain('data-slot="sheet-title"')
        expect(html).toContain('data-slot="sheet-description"')
      }
    }
  })

  it("composes WCAG 2.5.3 accessible name on adapted ResponsiveComboboxChipsInput when aria-label and placeholder are both set", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer" }}
        >
          <ResponsiveComboboxChips>
            <ResponsiveComboboxChipsInput
              aria-label="Frameworks"
              placeholder="Add frameworks..."
            />
          </ResponsiveComboboxChips>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(html).toContain('aria-label="Frameworks: Add frameworks..."')
  })

  it("emits data-required across all triggers/inputs and role-gates aria-required on button triggers (native input keeps aria-required)", () => {
    for (const surface of ["combobox", "drawer", "sheet"] as const) {
      const inputHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            commitMode="staged"
            required
            name="framework"
            responsive={{ base: surface }}
          >
            <ResponsiveComboboxInput placeholder="Pick framework" />
          </ResponsiveCombobox>
        </ResponsiveProvider>,
      )

      expect(inputHtml).toContain('data-required=""')
      if (surface === "combobox") {
        expect(inputHtml).toContain('aria-required="true"')
      } else {
        expect(inputHtml).not.toContain("aria-required=")
      }

      const triggerHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            commitMode="staged"
            required
            name="framework"
            responsive={{ base: surface }}
          >
            <ResponsiveComboboxTrigger>
              <ResponsiveComboboxValue placeholder="Pick" />
            </ResponsiveComboboxTrigger>
          </ResponsiveCombobox>
        </ResponsiveProvider>,
      )

      expect(triggerHtml).toContain('data-required=""')
      expect(triggerHtml).not.toContain("aria-required=")

      const chipsHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveCombobox
            multiple
            items={FRAMEWORK_ITEMS}
            commitMode="staged"
            required
            name="frameworks"
            responsive={{ base: surface }}
          >
            <ResponsiveComboboxChips>
              <ResponsiveComboboxChipsInput placeholder="Add..." />
            </ResponsiveComboboxChips>
          </ResponsiveCombobox>
        </ResponsiveProvider>,
      )

      expect(chipsHtml).toContain('data-required=""')
      if (surface === "combobox") {
        expect(chipsHtml).toContain('aria-required="true"')
      } else {
        expect(chipsHtml).not.toContain("aria-required=")
      }
    }

    // Allowed WAI-ARIA role (`combobox`) or explicit `aria-required` opt-in emits `aria-required="true"` on button triggers
    const roleGatedTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          required
          name="framework"
          responsive={{ base: "drawer" }}
        >
          <ResponsiveComboboxTrigger role="combobox">
            <ResponsiveComboboxValue placeholder="Pick" />
          </ResponsiveComboboxTrigger>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )
    expect(roleGatedTriggerHtml).toContain('aria-required="true"')
    expect(roleGatedTriggerHtml).toContain('data-required=""')

    const explicitInputTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          required
          name="framework"
          responsive={{ base: "drawer" }}
        >
          <ResponsiveComboboxInput
            placeholder="Pick framework"
            aria-required={true}
          />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )
    expect(explicitInputTriggerHtml).toContain('aria-required="true"')
    expect(explicitInputTriggerHtml).toContain('data-required=""')

    const roleGatedChipsHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          required
          name="frameworks"
          responsive={{ base: "sheet" }}
        >
          <ResponsiveComboboxChips>
            <ResponsiveComboboxChipsInput
              placeholder="Add..."
              role="combobox"
            />
          </ResponsiveComboboxChips>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )
    expect(roleGatedChipsHtml).toContain('aria-required="true"')
    expect(roleGatedChipsHtml).toContain('data-required=""')
  })

  it("inherits Field.Root name, disabled, invalid, and label on adapted and staged surfaces with stock PickerCommittedFormProxy and isolated InputGroupInput", () => {
    for (const entry of [
      { surface: "drawer" as const, commitMode: "immediate" as const },
      { surface: "sheet" as const, commitMode: "staged" as const },
      { surface: "combobox" as const, commitMode: "staged" as const },
    ]) {
      const invalidHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <Field.Root name="framework" invalid>
            <Field.Label>Framework</Field.Label>
            <ResponsiveCombobox
              items={FRAMEWORK_ITEMS}
              defaultValue="vite"
              commitMode={entry.commitMode}
              required
              responsive={{ base: entry.surface }}
            >
              <ResponsiveComboboxInput placeholder="Pick framework" />
            </ResponsiveCombobox>
          </Field.Root>
        </ResponsiveProvider>,
      )

      const namedInputs = invalidHtml.match(/name="framework"/g) ?? []
      expect(namedInputs).toHaveLength(1)
      expect(invalidHtml).toContain('data-slot="picker-form-field"')
      expect(invalidHtml).toContain('aria-invalid="true"')
      if (entry.surface !== "combobox") {
        // Adapted Drawer/Sheet triggers bind <Field.Label for="..."> directly on SSR
        const labelFor = invalidHtml.match(/<label[^>]*for="([^"]+)"/)?.[1]
        expect(labelFor).toBeTruthy()
        expect(invalidHtml).toContain(`id="${labelFor}"`)
      } else {
        // Staged native combobox renders isolated InputGroupInput (zero duplicate name="framework")
        expect(invalidHtml).toMatch(
          /<input[^>]*data-slot="input-group-control"[^>]*id="[^"]+"|<input[^>]*id="[^"]+"[^>]*data-slot="input-group-control"/,
        )
      }

      const disabledHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <Field.Root name="framework" disabled>
            <ResponsiveCombobox
              items={FRAMEWORK_ITEMS}
              defaultValue="vite"
              commitMode={entry.commitMode}
              responsive={{ base: entry.surface }}
            >
              <ResponsiveComboboxTrigger>
                <ResponsiveComboboxValue placeholder="Pick" />
              </ResponsiveComboboxTrigger>
            </ResponsiveCombobox>
          </Field.Root>
        </ResponsiveProvider>,
      )

      expect(disabledHtml).toMatch(
        /<button[^>]*data-slot="combobox-trigger"[^>]*disabled=""|<button[^>]*disabled=""[^>]*data-slot="combobox-trigger"/,
      )
      expect(disabledHtml).toMatch(
        /<input[^>]*type="hidden"[^>]*name="framework"[^>]*disabled=""|<input[^>]*type="hidden"[^>]*disabled=""[^>]*name="framework"/,
      )
    }

    // Immediate native combobox inside Field.Root keeps single named input and preserves Base UI input id
    const nativeImmediateHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <Field.Root name="framework">
          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            defaultValue="vite"
            responsive={{ base: "combobox" }}
          >
            <ResponsiveComboboxInput placeholder="Pick framework" />
          </ResponsiveCombobox>
        </Field.Root>
      </ResponsiveProvider>,
    )
    expect(nativeImmediateHtml.match(/name="framework"/g) ?? []).toHaveLength(1)
    expect(nativeImmediateHtml).toMatch(
      /<input[^>]*data-slot="input-group-control"[^>]*id="[^"]+"|<input[^>]*id="[^"]+"[^>]*data-slot="input-group-control"/,
    )
  })

  it("composes stock InputGroup on Chips, Badge on Chip, Separator with role=presentation, inline-end trigger chevron, and coarse-scoped search header height", () => {
    const chipsHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          defaultValue={["vite"]}
          responsive={{ base: "combobox" }}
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
                  <ResponsiveComboboxChipsInput placeholder="Add..." />
                </>
              )}
            </ResponsiveComboboxValue>
          </ResponsiveComboboxChips>
          <ResponsiveComboboxSeparator />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(chipsHtml).toContain('data-slot="combobox-chips"')
    expect(chipsHtml).toContain("group/input-group")
    expect(chipsHtml).toContain('data-slot="combobox-chip"')
    expect(chipsHtml).toContain("group/badge")
    expect(chipsHtml).toContain("bg-secondary")
    expect(chipsHtml).toContain("overflow-visible")
    expect(chipsHtml).toContain('data-slot="combobox-separator"')
    expect(chipsHtml).toContain('role="presentation"')
    expect(chipsHtml).toContain('aria-hidden="true"')
    expect(chipsHtml).not.toContain('role="separator"')

    const triggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer" }}
        >
          <ResponsiveComboboxTrigger>
            <ResponsiveComboboxValue placeholder="Pick" />
          </ResponsiveComboboxTrigger>
          <ResponsiveComboboxSearch placeholder="Filter..." />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(triggerHtml).toContain('data-icon="inline-end"')
    expect(triggerHtml).toContain("any-pointer-coarse:min-h-11")
    expect(triggerHtml).not.toMatch(
      /class="[^"]*(?:^|\s)min-h-11(?:\s|$)[^"]*"/,
    )
  })

  it("guards CJK IME composition keys via guardComboboxImeKeyDown", () => {
    const userOnKeyDown = vi.fn()
    const handler = guardComboboxImeKeyDown(userOnKeyDown)!

    const preventBaseUIHandler = vi.fn()
    const stopPropagation = vi.fn()
    handler({
      key: "Escape",
      keyCode: 229,
      nativeEvent: { isComposing: true },
      preventBaseUIHandler,
      stopPropagation,
    } as unknown as Parameters<typeof handler>[0])

    expect(preventBaseUIHandler).toHaveBeenCalledTimes(1)
    expect(stopPropagation).toHaveBeenCalledTimes(1)
    expect(userOnKeyDown).toHaveBeenCalledTimes(1)

    // Backspace during composition prevents Base UI chip deletion without stopping unrelated propagation
    preventBaseUIHandler.mockClear()
    stopPropagation.mockClear()
    handler({
      key: "Backspace",
      keyCode: 229,
      nativeEvent: { isComposing: false },
      preventBaseUIHandler,
      stopPropagation,
    } as unknown as Parameters<typeof handler>[0])
    expect(preventBaseUIHandler).toHaveBeenCalledTimes(1)
    expect(stopPropagation).not.toHaveBeenCalled()

    // Non-composing key passes straight through
    preventBaseUIHandler.mockClear()
    handler({
      key: "Enter",
      keyCode: 13,
      nativeEvent: { isComposing: false },
      preventBaseUIHandler,
      stopPropagation,
    } as unknown as Parameters<typeof handler>[0])
    expect(preventBaseUIHandler).not.toHaveBeenCalled()
  })

  it("omits rounded-sm override on ResponsiveComboboxChip and locks open staged page ChipRemove via aria-disabled without HTML disabled", () => {
    const lockedHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          defaultValue={["next", "vite"]}
          commitMode="staged"
          open={true}
          responsive={{ base: "sheet" }}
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
                  <ResponsiveComboboxChipsInput placeholder="Add..." />
                </>
              )}
            </ResponsiveComboboxValue>
          </ResponsiveComboboxChips>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    const chipTag =
      lockedHtml.match(/<div[^>]*data-slot="combobox-chip"[^>]*>/)?.[0] ?? ""
    expect(chipTag).toBeTruthy()
    expect(chipTag).not.toMatch(/\brounded-sm\b/)

    const removeTag =
      lockedHtml.match(
        /<button[^>]*data-slot="combobox-chip-remove"[^>]*>/,
      )?.[0] ?? ""
    expect(removeTag).toBeTruthy()
    expect(removeTag).toContain('aria-disabled="true"')
    expect(removeTag).toContain('tabindex="-1"')
    expect(removeTag).toContain("cursor-not-allowed")
    expect(removeTag).not.toMatch(/\sdisabled(?:=""|\s|>)/)

    // When root is disabled, ChipRemove propagates native HTML disabled
    const disabledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          multiple
          disabled
          items={FRAMEWORK_ITEMS}
          defaultValue={["next"]}
          responsive={{ base: "sheet" }}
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
                  <ResponsiveComboboxChipsInput placeholder="Add..." />
                </>
              )}
            </ResponsiveComboboxValue>
          </ResponsiveComboboxChips>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )
    const disabledRemoveTag =
      disabledHtml.match(
        /<button[^>]*data-slot="combobox-chip-remove"[^>]*>/,
      )?.[0] ?? ""
    expect(disabledRemoveTag).toMatch(/\sdisabled=""/)
  })

  it("derives sheet ResponsiveComboboxHeader close clearance from ResponsiveAdaptedOverlayHeader instead of hardcoding pe-12", () => {
    const withCloseHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "sheet" }}
        >
          <OverlaySlotsProvider showCloseButton={true}>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>With close</ResponsiveComboboxTitle>
            </ResponsiveComboboxHeader>
            <ResponsiveComboboxHeader className="pe-4">
              <ResponsiveComboboxTitle>Override</ResponsiveComboboxTitle>
            </ResponsiveComboboxHeader>
          </OverlaySlotsProvider>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )
    const withCloseHeaders =
      withCloseHtml.match(/<div[^>]*data-combobox-part="header"[^>]*>/g) ?? []
    expect(withCloseHeaders).toHaveLength(2)
    expect(withCloseHeaders[0]).toContain('data-has-close=""')
    expect(withCloseHeaders[0]).toContain("pe-12")
    expect(withCloseHeaders[1]).toContain("pe-4")
    expect(withCloseHeaders[1]).not.toContain("pe-12")

    const withoutCloseHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "sheet" }}
        >
          <OverlaySlotsProvider showCloseButton={false}>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>No close</ResponsiveComboboxTitle>
            </ResponsiveComboboxHeader>
          </OverlaySlotsProvider>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )
    const withoutCloseHeader =
      withoutCloseHtml.match(
        /<div[^>]*data-combobox-part="header"[^>]*>/,
      )?.[0] ?? ""
    expect(withoutCloseHeader).toBeTruthy()
    expect(withoutCloseHeader).not.toContain("pe-12")
    expect(withoutCloseHeader).not.toContain("data-has-close")
  })

  it("uses RTL logical utilities on adapted trigger text, items, indicators, and chips", () => {
    const first = { value: "next", label: "Next.js" }
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          items={[first]}
          value={first}
          responsive={{ base: "sheet" }}
        >
          <ResponsiveComboboxInput placeholder="Pick framework" />
          <ResponsiveComboboxList>
            <ResponsiveComboboxItem value={first}>
              {first.label}
            </ResponsiveComboboxItem>
          </ResponsiveComboboxList>
        </ResponsiveCombobox>
        <ResponsiveCombobox
          items={[first]}
          multiple
          value={[first]}
          responsive={{ base: "sheet" }}
        >
          <ResponsiveComboboxChips>
            <ResponsiveComboboxChip>{first.label}</ResponsiveComboboxChip>
          </ResponsiveComboboxChips>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    expect(html).toContain("text-start")
    expect(html).toContain("ps-2 pe-8")
    expect(html).toContain("data-[surface=drawer]:pe-9")
    expect(html).toContain("data-[surface=sheet]:pe-9")
    expect(html).toContain("end-2")
    expect(html).toContain("has-data-[slot=combobox-chip-remove]:pe-0.5")
    expect(html).toContain("-ms-0.5")
    expect(html).not.toMatch(
      /\b(text-left|pr-8|pr-9|right-2|pr-0\.5)\b|-ml-0\.5/,
    )
  })

  it("cancels escape-key onOpenChange when underlying event reports isComposing or keyCode === 229", () => {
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
          open={true}
          onOpenChange={onOpenChange}
          responsive={{ base: "drawer" }}
        >
          <Probe />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    // WebKit CJK IME gap: isComposing === false, keyCode === 229
    const webkitImeDetails = createOverlayChangeEventDetails({
      reason: "escape-key",
      event: { isComposing: false, keyCode: 229 } as unknown as Event,
    })
    holder.onOpenChange?.(false, webkitImeDetails)
    expect(webkitImeDetails.isCanceled).toBe(true)
    expect(onOpenChange).not.toHaveBeenCalled()

    // Standard IME: isComposing === true
    const composingDetails = createOverlayChangeEventDetails({
      reason: "escape-key",
      event: { isComposing: true, keyCode: 27 } as unknown as Event,
    })
    holder.onOpenChange?.(false, composingDetails)
    expect(composingDetails.isCanceled).toBe(true)
    expect(onOpenChange).not.toHaveBeenCalled()

    // Normal Escape passes through
    const normalEscapeDetails = createOverlayChangeEventDetails({
      reason: "escape-key",
      event: { isComposing: false, keyCode: 27 } as unknown as Event,
    })
    holder.onOpenChange?.(false, normalEscapeDetails)
    expect(normalEscapeDetails.isCanceled).toBe(false)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
  })

  it("uses Unicode ellipsis placeholders, coarse 44px classes on native items and icon buttons, and :has(:focus-visible) on Chips", () => {
    const adaptedHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer" }}
        >
          <ResponsiveComboboxChips>
            <ResponsiveComboboxChipsInput />
          </ResponsiveComboboxChips>
          <ResponsiveComboboxSearch />
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )
    expect(adaptedHtml).toContain('placeholder="Search…"')
    expect(adaptedHtml).toContain("Add…")
    expect(adaptedHtml).not.toContain('placeholder="Search..."')
    expect(adaptedHtml).not.toContain("Add...")

    const nativeHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          defaultValue="vite"
          responsive={{ base: "drawer", lg: "combobox" }}
        >
          <ResponsiveComboboxInput showTrigger showClear />
          <ResponsiveComboboxList>
            <ResponsiveComboboxItem value="vite">Vite</ResponsiveComboboxItem>
          </ResponsiveComboboxList>
        </ResponsiveCombobox>
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          defaultValue={["vite"]}
          responsive={{ base: "drawer", lg: "combobox" }}
        >
          <ResponsiveComboboxChips>
            <ResponsiveComboboxChipsInput />
          </ResponsiveComboboxChips>
        </ResponsiveCombobox>
      </ResponsiveProvider>,
    )

    const itemTag =
      nativeHtml.match(/<div[^>]*data-slot="combobox-item"[^>]*>/)?.[0] ?? ""
    expect(itemTag).toContain("any-pointer-coarse:min-h-11")

    const triggerBtnTag =
      nativeHtml.match(/<button[^>]*aria-label="Toggle options"[^>]*>/)?.[0] ??
      ""
    expect(triggerBtnTag).toContain("after:min-h-11")
    expect(triggerBtnTag).toContain("after:min-w-11")
    expect(triggerBtnTag).toContain(
      "any-pointer-coarse:after:content-[&#x27;&#x27;]",
    )

    const clearBtnTag =
      nativeHtml.match(/<button[^>]*data-slot="combobox-clear"[^>]*>/)?.[0] ??
      ""
    expect(clearBtnTag).toContain("after:min-h-11")
    expect(clearBtnTag).toContain("after:min-w-11")
    expect(clearBtnTag).toContain(
      "any-pointer-coarse:after:content-[&#x27;&#x27;]",
    )

    const chipsTag =
      nativeHtml.match(/<div[^>]*data-slot="combobox-chips"[^>]*>/)?.[0] ?? ""
    expect(chipsTag).toContain("has-focus-visible:ring-3")
    expect(chipsTag).not.toContain("focus-within:ring-3")
  })
})
