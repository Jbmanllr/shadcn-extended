# ResponsiveCommandDialog

3-way `⌘K` command palette overlay (`"dialog" | "drawer" | "sheet"`) composing standalone [`ResponsiveCommand`](./responsive-command.md) (`@base-ui/react/autocomplete`, **ADR-0007**) with Tier 1 `ResponsiveDialog`, deduplicated global keyboard shortcuts (`keyboard-shortcut-store`), `ResponsivePickerFrame` 3-zone scrolling, touch-safe `initialFocus`, and in-place nested sub-pages.

## Prerequisites & ADR-0007 Exception

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- **Zero host `command.tsx` collision**: installs `responsive-command-dialog.tsx` alongside `responsive-command.tsx` / `responsive-command-core.tsx` (zero `cmdk`, zero `@radix-ui/*`, zero overwrite of any pre-existing `@/components/ui/command.tsx`).
- Wraps unmodified host `breadcrumb`, `button`, `input-group`, `kbd`, `separator`, and Tier 1 `ResponsiveDialog` primitives.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-command-dialog
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-command-dialog-demo
```

## Usage

```tsx
import { useState } from "react"
import { CalendarIcon, PaletteIcon, SearchIcon, SunIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import {
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandShortcut,
} from "@/components/ui/responsive-command"
import {
  ResponsiveCommandBreadcrumb,
  ResponsiveCommandDialog,
  ResponsiveCommandDialogContent,
  ResponsiveCommandPage,
  ResponsiveCommandPageTrigger,
  ResponsiveCommandTrigger,
} from "@/components/ui/responsive-command-dialog"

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
        <span>Open Command Palette</span>
        <Kbd>⌘K</Kbd>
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

## The `responsive` Prop & Resolution Cascade

`ResponsiveCommandDialog` composes Tier 1 `ResponsiveDialog` and accepts `responsive` as either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"dialog" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"dialog"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Shortcuts, Sub-Pages & Input Capability Behavior

- **Deduplicated `keyboard-shortcut-store`**: `ResponsiveCommandDialog` accepts opt-in `shortcut?: string | CommandShortcutOptions | false` (default `undefined`) backed by `useCommandShortcut`. The store attaches at most one `window` `keydown` listener across all subscribers, tears down cleanly at 0, dispatches LIFO, falls back to physical `event.code` on non-Latin keyboard layouts for modified shortcuts (`mod+k`, `alt+...`, `ctrl+...`), guards `isComposing` / `defaultPrevented`, walks `event.composedPath()` to isolate open Shadow DOM editable targets while preserving `contenteditable="false"` islands, and defaults `ignoreEditable` to `"contenteditable"` for modified shortcuts and `"all"` for non-modifier shortcuts.
- **In-place nested sub-pages**: `ResponsiveCommandPageTrigger`, `ResponsiveCommandBreadcrumb` Back/segment controls, and programmatic navigation (`pushPage`, `popPage`, `goToPage`) share `commitPageTransition` in `useCommandNavigation` to clear search, prune labels, reset list scroll, and refocus the search input only when **Input Capability** is fine or the input already holds focus (preventing virtual keyboard ambushes on coarse touch devices).
- **IME-safe `Backspace` & `Escape`**: empty-search `Backspace` and dialog `Escape` ignore active IME compositions (`isComposing` / `keyCode === 229`). When `pages.length > 0`, `Escape` / `close-watcher` pops one page via `details.cancel()` and closes the overlay only at root. Actual `open: true -> false` transitions reset `pages` and `search` once cleanly (preserving both when a controlled parent keeps `open={true}`).
- **Input Capability & focus ergonomics**: keyboard/`⌘K` opens focus `ResponsiveCommandInput`, while touch opens via `ResponsiveCommandTrigger` focus the popup via `useTouchSafeInitialFocus` so the software keyboard does not obscure results. `highlightItemOnHover` disables automatically on coarse pointers (`useInputCapability`). `ResponsiveCommandShortcut` and `ResponsiveCommandFooter` hide via `[@media(any-hover:none)]:hidden` on `"dialog"` and **Sheet** and render `null` on **Drawer**. `ResponsiveCommandBreadcrumb` keeps compact stock `Button size="xs"` height on fine pointers and expands to `min-h-11` on coarse pointers and **Drawer** **Surfaces**.

## Composable Parts & Hooks

- **3-way overlay & sub-pages** (`@/components/ui/responsive-command-dialog`): `ResponsiveCommandDialog`, `ResponsiveCommandTrigger`, `ResponsiveCommandDialogContent` (supplies `sr-only` default `title="Command Palette"` and `description="Search for a command to run..."`; keeps `showCloseButton = false` by default while inheriting harmonized `ResponsiveShowCloseButton<"dialog" | "drawer" | "sheet">`, `closeIcon`, and logical RTL close alignment from `ResponsiveDialogContent`), `ResponsiveCommandPage`, `ResponsiveCommandPageTrigger`, `ResponsiveCommandBreadcrumb`.
- **Hooks** (`@/components/ui/responsive-command-dialog` & `@/lib/keyboard-shortcut-store`): `useCommandNavigation`, `useCommandPages`, `useCommandPagesActions`, `useCommandShortcut`.
- **Embedded list parts** (`@/components/ui/responsive-command`): see [`ResponsiveCommand`](./responsive-command.md).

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

## Capability Isolation

- Never pulls `selection-commit`, `selection-commit-core`, `cmdk`, `@radix-ui/*`, or host `command`.
- Installing `responsive-command` standalone never pulls `responsive-command-dialog` or any overlay runtime.
