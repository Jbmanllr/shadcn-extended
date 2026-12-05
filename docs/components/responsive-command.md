# ResponsiveCommand & ResponsiveCommandDialog

Embedded command list (`ResponsiveCommand`) and 3-way `⌘K` command palette overlay (`ResponsiveCommandDialog`) built directly on `@base-ui/react/autocomplete` per **ADR-0007** — with zero `cmdk`, zero `@radix-ui/*`, zero `selection-commit` dependency, deduplicated global keyboard shortcuts, and in-place nested sub-pages.

## Prerequisites & ADR-0007 Exception

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- **Explicit ADR-0007 exception to host primitive wrapping**: stock `shadcn/ui` `command.tsx` wraps `cmdk` (which pulls four non-tree-shakable `@radix-ui/*` packages, mutates DOM order via `appendChild()`, breaks virtualization, and triggers `axe` `aria-required-children` errors). `ResponsiveCommand` does **not** wrap or overwrite any pre-existing host primitive `@/components/ui/command.tsx` file; instead it builds directly on `@base-ui/react/autocomplete` (`<Autocomplete.Root inline open autoHighlight>`) while composing Tier 1 `ResponsiveDialog`, `ResponsivePickerFrame`, `useInputCapability`, `keyboard-shortcut-store`, and unmodified host `breadcrumb`, `button`, `input-group`, and `kbd`.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-command
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-command-demo
```

## Usage

### 3-Way `⌘K` Overlay (`ResponsiveCommandDialog`)

```tsx
import { useState } from "react"
import { CalendarIcon, PaletteIcon, SearchIcon, SunIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveCommandBreadcrumb,
  ResponsiveCommandDialog,
  ResponsiveCommandDialogContent,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandPage,
  ResponsiveCommandPageTrigger,
  ResponsiveCommandShortcut,
  ResponsiveCommandTrigger,
} from "@/components/ui/responsive-command"

export function Example() {
  const [lastCommand, setLastCommand] = useState("None")

  return (
    <ResponsiveCommandDialog
      shortcut="mod+k"
      responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      drawerProps={{ showSwipeHandle: true }}
    >
      <ResponsiveCommandTrigger render={<Button variant="outline" />}>
        <SearchIcon data-icon="inline-start" />
        Open Command Palette
      </ResponsiveCommandTrigger>
      <ResponsiveCommandDialogContent>
        <ResponsiveCommandInput placeholder="Type a command or search..." />
        <ResponsiveCommandBreadcrumb />
        <ResponsiveCommandList>
          <ResponsiveCommandPage>
            <ResponsiveCommandGroup heading="Suggestions">
              <ResponsiveCommandItem
                value="calendar"
                keywords={["schedule", "date"]}
                onSelect={() => setLastCommand("Calendar")}
              >
                <CalendarIcon />
                <span>Calendar</span>
                <ResponsiveCommandShortcut>⌘C</ResponsiveCommandShortcut>
              </ResponsiveCommandItem>
              <ResponsiveCommandPageTrigger
                page="theme"
                pageLabel="Theme"
                value="change theme"
              >
                <PaletteIcon />
                <span>Change Theme</span>
              </ResponsiveCommandPageTrigger>
            </ResponsiveCommandGroup>
          </ResponsiveCommandPage>
          <ResponsiveCommandPage page="theme">
            <ResponsiveCommandGroup heading="Appearance">
              <ResponsiveCommandItem
                value="light"
                onSelect={() => setLastCommand("Theme: Light")}
              >
                <SunIcon />
                <span>Light</span>
              </ResponsiveCommandItem>
            </ResponsiveCommandGroup>
          </ResponsiveCommandPage>
        </ResponsiveCommandList>
        <ResponsiveCommandEmpty>No commands found.</ResponsiveCommandEmpty>
        <ResponsiveCommandFooter>
          <span>↑↓ Navigate</span>
          <span>↵ Select · Esc Close</span>
        </ResponsiveCommandFooter>
      </ResponsiveCommandDialogContent>
    </ResponsiveCommandDialog>
  )
}
```

### Embedded Core (`ResponsiveCommand`)

Mount `<ResponsiveCommand>` directly inside sidebars, cards, or `<ResponsiveFilters>` panels without nested focus traps. `ResponsiveCommand` uses fixed `"immediate"` **Selection Commit** (zero `selection-commit` bundle overhead).

## The `responsive` Prop & Resolution Cascade

`ResponsiveCommandDialog` composes Tier 1 `ResponsiveDialog` and accepts `responsive` as either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"dialog" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"dialog"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Surface, Edge Direction, Sub-Pages & Keyboard Behavior

- **Zero-DOM-mutation declarative filtering**: an internal `useSyncExternalStore` visibility registry registers items and groups in the commit phase and hides empty groups via `hidden` (zero DOM mutation, zero `useEffect`). Default filtering uses accent- and punctuation-insensitive `Intl.Collator` (`Autocomplete.useFilter`) across `value` and `keywords`, with custom `filter`, `shouldFilter={false}`, and `virtualized` escape hatches.
- **Base UI & `axe-core` hygiene**: `onValueChange` ignores `eventDetails.reason === "item-press"` so activating a command never overwrites the search query; `ResponsiveCommandEmpty` and `ResponsiveCommandLoading` render outside `role="listbox"` (`ResponsiveCommandList`) to guarantee zero `aria-required-children` violations.
- **Deduplicated `keyboard-shortcut-store`**: `ResponsiveCommandDialog` accepts opt-in `shortcut?: string | CommandShortcutOptions | false` (default `undefined`) backed by `useCommandShortcut`. The store attaches at most one `window` `keydown` listener across all subscribers, tears down cleanly at 0, dispatches LIFO, falls back to physical `event.code` on non-Latin keyboard layouts (e.g. Cyrillic, Greek, Arabic) for modified shortcuts (`mod+k`, `alt+...`, `ctrl+...`), guards `isComposing` / `defaultPrevented`, walks `event.composedPath()` to isolate open Shadow DOM editable targets while preserving `contenteditable="false"` islands, and defaults `ignoreEditable` to `"contenteditable"` for modified shortcuts and `"all"` for non-modifier shortcuts.
- **In-place nested sub-pages**: `ResponsiveCommandPageTrigger`, `ResponsiveCommandBreadcrumb` Back/segment controls, and programmatic navigation (`pushPage`, `popPage`, `goToPage`) consistently clear search, reset scroll, and refocus the search input only when **Input Capability** is fine or the input already holds focus (preventing virtual keyboard ambushes on coarse touch devices). Empty-search `Backspace` and embedded `Escape` ignore active IME compositions (`isComposing` / `keyCode === 229`); inside `ResponsiveCommandDialog`, `Escape` / `close-watcher` pops one page via `details.cancel()` when `pages.length > 0` and closes the overlay only at root, while actual `open: true -> false` transitions reset `pages` and `search` once cleanly (preserving both if a controlled parent ignores a close request). `ResponsiveCommandBreadcrumb` renders `min-h-11` touch-friendly Back navigation when `pages.length > 0`.
- **Input Capability & focus ergonomics**: keyboard/`⌘K` opens focus `ResponsiveCommandInput`, while touch opens via `ResponsiveCommandTrigger` focus the popup via `createTouchSafeInitialFocus` so the software keyboard does not cover results. `highlightItemOnHover` disables automatically on coarse pointers (`useInputCapability`). `ResponsiveCommandShortcut` and `ResponsiveCommandFooter` hide via `[@media(any-hover:none)]:hidden` on `"dialog"` and **Sheet** and render `null` on **Drawer**.

## Composable Parts & Hooks

- **Embedded core**: `ResponsiveCommand`, `ResponsiveCommandInput`, `ResponsiveCommandList`, `ResponsiveCommandEmpty`, `ResponsiveCommandLoading`, `ResponsiveCommandGroup`, `ResponsiveCommandItem` (`closeOnSelect`, default `true`), `ResponsiveCommandSeparator`, `ResponsiveCommandShortcut`, `ResponsiveCommandFooter`, `ResponsiveCommandPage`, `ResponsiveCommandPageTrigger`, `ResponsiveCommandBreadcrumb`.
- **3-way overlay**: `ResponsiveCommandDialog`, `ResponsiveCommandTrigger`, `ResponsiveCommandDialogContent` (supplies `sr-only` default `title="Command Palette"` and `description="Search for a command to run..."`; keeps `showCloseButton = false` by default while inheriting harmonized `ResponsiveShowCloseButton<"dialog" | "drawer" | "sheet">`, `closeIcon`, and logical RTL close alignment from `ResponsiveDialogContent`).
- **Hooks**: `useResponsiveCommand`, `useCommandShortcut` (from `@/lib/keyboard-shortcut-store`).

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

When `ResponsiveCommandDialog` resolves to a **Drawer**, it inherits Tier 1 `ResponsiveDialog`'s unconditional 4-edge `<Drawer.VirtualKeyboardProvider>` shell and mounts `ResponsivePickerFrame` with a pinned `16px` Zone 1 search input (`data-base-ui-swipe-ignore`), scrollable Zone 2 list (`overscroll-contain`), and CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`). On **Sheet**, it enforces `max-h-dvh overflow-hidden` and `env(safe-area-inset-bottom, 0px)`.

## Capability Isolation & Host Boundaries

- **Strict capability isolation**: `responsive-command` never pulls `selection-commit`, `cmdk`, `@radix-ui/*`, or host `command`.
- **Coexists with pre-existing host `command.tsx`**: consumers with an existing `@/components/ui/command.tsx` file experience zero overwrites and zero filename collisions.
- **Unmodified host primitives**: wraps host `@/components/ui/breadcrumb`, `@/components/ui/button`, `@/components/ui/input-group`, `@/components/ui/kbd`, and Tier 1 `ResponsiveDialog`'s host primitives untouched.
