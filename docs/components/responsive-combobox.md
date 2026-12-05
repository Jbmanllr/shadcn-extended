# ResponsiveCombobox

Single and multi-select responsive combobox adapting across **Combobox** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint** on a single `<Combobox.Root inline={surface !== "combobox"}>` tree with **Selection Commit** / **Staged Draft** support, non-nested touch triggers, and async / virtualized list ergonomics.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`drawer`, `sheet`, `input-group`, `button`) are resolved from your project's configured `base-*` style and never overwritten. Uses direct `@base-ui/react/combobox` subpath imports (approved ADR-0002 exception) to avoid barrel bloat and neutralize stock inline `ComboboxEmpty` / `--available-height` clipping.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-combobox
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-combobox-demo
```

## Usage

### Pattern A — Page Input / Multi-Select Chips

```tsx
import { useState } from "react"

import {
  ResponsiveCombobox,
  ResponsiveComboboxApply,
  ResponsiveComboboxCancel,
  ResponsiveComboboxChip,
  ResponsiveComboboxChips,
  ResponsiveComboboxChipsInput,
  ResponsiveComboboxClear,
  ResponsiveComboboxContent,
  ResponsiveComboboxDescription,
  ResponsiveComboboxEmpty,
  ResponsiveComboboxFooter,
  ResponsiveComboboxHeader,
  ResponsiveComboboxItem,
  ResponsiveComboboxList,
  ResponsiveComboboxReset,
  ResponsiveComboboxSearch,
  ResponsiveComboboxTitle,
  ResponsiveComboboxValue,
  createComboboxItems,
  useComboboxAnchor,
} from "@/components/ui/responsive-combobox"

const FRAMEWORKS = createComboboxItems(
  [
    { id: "next", name: "Next.js" },
    { id: "vite", name: "Vite" },
    { id: "astro", name: "Astro" },
  ],
  { getValue: (item) => item.id, getLabel: (item) => item.name },
)

export function Example() {
  const [selected, setSelected] = useState<string[]>(["next"])
  const chipsAnchor = useComboboxAnchor()

  return (
    <ResponsiveCombobox
      multiple
      items={FRAMEWORKS}
      value={selected}
      onValueChange={setSelected}
      responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
    >
      <ResponsiveComboboxChips ref={chipsAnchor}>
        <ResponsiveComboboxValue>
          {(values: readonly string[]) => (
            <>
              {values.map((id) => (
                <ResponsiveComboboxChip key={id}>{id}</ResponsiveComboboxChip>
              ))}
              <ResponsiveComboboxChipsInput placeholder="Add frameworks..." />
            </>
          )}
        </ResponsiveComboboxValue>
      </ResponsiveComboboxChips>
      <ResponsiveComboboxContent anchor={chipsAnchor}>
        <ResponsiveComboboxHeader>
          <ResponsiveComboboxTitle>Select frameworks</ResponsiveComboboxTitle>
          <ResponsiveComboboxDescription>
            Edits stage in a Staged Draft on Drawer and Sheet until applied.
          </ResponsiveComboboxDescription>
        </ResponsiveComboboxHeader>
        <ResponsiveComboboxSearch placeholder="Filter frameworks..." />
        <ResponsiveComboboxList>
          {(item: { id: string; name: string }) => (
            <ResponsiveComboboxItem key={item.id} value={item.id}>
              {item.name}
            </ResponsiveComboboxItem>
          )}
        </ResponsiveComboboxList>
        <ResponsiveComboboxEmpty>No framework found.</ResponsiveComboboxEmpty>
        <ResponsiveComboboxFooter>
          <ResponsiveComboboxClear />
          <ResponsiveComboboxReset />
          <ResponsiveComboboxCancel />
          <ResponsiveComboboxApply />
        </ResponsiveComboboxFooter>
      </ResponsiveComboboxContent>
    </ResponsiveCombobox>
  )
}
```

### Pattern B — Button Trigger + Panel Input (Async / Large Lists)

Place `ResponsiveComboboxTrigger` on the page and `ResponsiveComboboxInput` inside `ResponsiveComboboxContent`. Combine `filter={null}`, `ResponsiveComboboxStatus`, `aria-busy`, and `virtualized` (disabling `[content-visibility:auto]` when pairing with `@tanstack/react-virtual` via React 19 `ref` forwarding on `ResponsiveComboboxList`).

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"combobox" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"combobox"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s configured default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Surface, Edge Direction & Selection Commit Behavior

- **Single `<Combobox.Input>` invariant**: `@base-ui/react/combobox` permits one `<Combobox.Input>` per root. In Pattern A, page `ResponsiveComboboxInput` / `ResponsiveComboboxChips` mounts `<Combobox.Input>` on `"combobox"` (while `ResponsiveComboboxSearch` returns `null`) and adapts into a non-nested trigger with sibling clear / `ChipRemove` buttons on **Drawer** and **Sheet** (zero `axe` `nested-interactive` violations, allowing closed chip removal without opening the overlay) while `ResponsiveComboboxSearch` mounts `<Combobox.Input>` in Zone 1 of `ResponsivePickerFrame`. In Pattern B, `ResponsiveComboboxInput` inside `Content` serves as the single `<Combobox.Input>` across all three **Surfaces**.
- **Selection Commit & Staged Draft (ADR-0005)**:
  - Single-select defaults to `"immediate"` across all 3 **Surfaces**.
  - `multiple` defaults to `{ native: "immediate", drawer: "staged", sheet: "staged" }`.
  - Page `ResponsiveComboboxValue` displays `committedValue` while staged so background chips never flicker before `Apply`, whereas in-`Content` `ResponsiveComboboxChips` render a live horizontal rail with `data-base-ui-swipe-ignore="x"` (preserving vertical **Drawer** swipe).
  - Resizing from a dirty staged **Drawer**/**Sheet** to `"combobox"` latches `mode` to `"staged"` until committed or discarded; `dismissPolicy` supports `"discard"` (default), `"commit"`, and `"prevent"`.
  - **Clear, Reset, `discard`, and Cancel**: `ResponsiveComboboxClear` empties selection without closing when `canClear` is true; `ResponsiveComboboxReset` restores `resetValue ?? defaultValue ?? emptyValue` in both `"immediate"` and `"staged"` modes without closing whenever `canReset` is true (configure `resetValue` on controlled instances); `ResponsiveComboboxCancel` discards the **Staged Draft** back to `committedValue` and closes (use `actions.discard()` programmatically to discard without closing).
- **Touch-safe focus & inline fixes**: `createTouchSafeInitialFocus` focuses the popup on `touch` (avoiding automatic software keyboard pop-up) and focuses the search input on keyboard/mouse open. Adapted **Drawer**/**Sheet** surfaces keep `ResponsiveComboboxEmpty` (`role="status" aria-live="polite"`) visible when empty and let `ResponsiveComboboxList` fill Zone 2 without `--available-height` clipping.
- **Cancelable input callbacks & valid trigger ARIA**: `onInputValueChange` executes before uncontrolled input mutation (including search clear) and respects `details.cancel()`, adapted **Drawer**/**Sheet** close resets notify `onInputValueChange` once exit transitions finish, and read-only button triggers expose `data-readonly` without emitting invalid `aria-readonly` on native `<button>` elements.
- **DOM attributes, host `data-slot` preservation & naming**: stamps `data-surface` (`"combobox" | "drawer" | "sheet"`), `data-edge` on **Drawer** and **Sheet**, and `data-combobox-part="input-group|header|title|description"` consistently across all three **Surfaces** while preserving stock host `data-slot` attributes (`input-group`, `drawer-*`, `sheet-*`) on adapted host primitives. Adapted `Content` defaults to `aria-label="Combobox"` superseded automatically by `ResponsiveComboboxTitle`, `aria-label`, or `aria-labelledby`. Both `ResponsiveComboboxTitle` (`h2` default) and `ResponsiveComboboxDescription` (`p` default) accept Base UI `render` across all three Surfaces, and adapted `ResponsiveComboboxChipsInput` composes WCAG 2.5.3 accessible names (`${ariaLabel}: ${visibleLabel}`) when both `aria-label` and `placeholder` are provided.
- **Committed-value HTML `<form>` & `<Field>` parity**: across adapted **Drawer**/**Sheet** **Surfaces** and whenever `commitMode` resolves to `"staged"` on `"combobox"`, `ResponsiveCombobox` serializes strictly from `committedValue` (silencing host `Combobox.Root` with `form=""` so uncommitted **Staged Drafts** never leak and `<Field.Root name>` never duplicates inputs), enforces strict HTML `form` attribute precedence (`form=""` or a missing ID dissociates cleanly while omitted `form` re-syncs late-mounted input/trigger refs), isolates in-content search inputs with `form=""`, forwards `aria-required`/`data-required` onto triggers and page inputs, and redirects `required` `onInvalid`/`onFocus` to the visible page input or trigger.

## Composable Parts & Helpers

- **Core parts**: `ResponsiveCombobox`, `ResponsiveComboboxValue`, `ResponsiveComboboxTrigger`, `ResponsiveComboboxInput`, `ResponsiveComboboxSearch`, `ResponsiveComboboxContent`, `ResponsiveComboboxHeader`, `ResponsiveComboboxTitle`, `ResponsiveComboboxDescription`, `ResponsiveComboboxList`, `ResponsiveComboboxItem`, `ResponsiveComboboxGroup`, `ResponsiveComboboxLabel`, `ResponsiveComboboxCollection`, `ResponsiveComboboxSeparator`, `ResponsiveComboboxEmpty`, `ResponsiveComboboxStatus`, `ResponsiveComboboxChips`, `ResponsiveComboboxChip`, `ResponsiveComboboxChipsInput`.
- **Selection Commit footer parts**: `ResponsiveComboboxFooter` (`visibility?: "staged" | "always"`, default `"staged"`), `ResponsiveComboboxApply`, `ResponsiveComboboxClear`, `ResponsiveComboboxReset`, `ResponsiveComboboxCancel`.
- **Helpers**: `createComboboxItems`, `useComboboxAnchor`, `useComboboxFilter`.

## Base UI Quick Start Peer CSS & Mobile Drawer Hygiene

Base UI recommends adding the following peer CSS rules in your application's global stylesheet for reliable iOS Safari stacking and Drawer transitions:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

Whenever `ResponsiveCombobox` resolves to a **Drawer**, it unconditionally wraps host `<DrawerContent>` in `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** and mounts `ResponsivePickerFrame` (which owns CSS-gated bottom safe-area and `--drawer-keyboard-inset` clearance directly at the frame level) with a pinned `16px` (`any-pointer-coarse:text-base`) Zone 1 header/search, scrollable Zone 2 list (`overscroll-contain`), and sticky Zone 3 footer carrying design padding only. On **Sheet**, `ResponsivePickerFrame` enforces `max-h-dvh overflow-hidden` and `env(safe-area-inset-bottom, 0px)`.

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host primitive files (`@/components/ui/drawer`, `@/components/ui/sheet`, `@/components/ui/input-group`, `@/components/ui/button`) untouched.
- **No `isLoading` or `creatable` root booleans**: compose async states via `filter={null}`, `aria-busy`, and `ResponsiveComboboxStatus`, and compose creation rows explicitly inside `ResponsiveComboboxList` or `ResponsiveComboboxEmpty`.
- **Drawer `snapPoints`**: automatically guarded to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on `"left"` | `"right"`.
