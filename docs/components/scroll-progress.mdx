# ScrollProgress

Standalone, composable zero-re-render scroll progress primitives built on `use-scroll-state` (`subscribeScrollProgress` + `readScrollMetrics`) and `@base-ui/react/use-render`. Supports all four **Edge Directions** (`top`, `bottom`, `left`, `right`) across three distinct visual styles: a linear GPU-composited bar (`ScrollProgressBar`), a clockwise circular SVG ring (`ScrollProgressRing`), and a stepped multi-segment track (`ScrollProgressSegments`), plus a live `tabular-nums` readout (`ScrollProgressValue`).

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Zero `navbar`, `drawer`, `sheet`, `responsive-engine`, `motion/react`, or icon-library dependencies — installs only `scroll-progress` and `use-scroll-state`.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/scroll-progress
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/scroll-progress-demo
```

## Usage

### Sticky top bar (standalone, zero provider boilerplate)

```tsx
import { ScrollProgressBar } from "@/components/ui/scroll-progress"

export function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <ScrollProgressBar edge="top" position="sticky" />
      {children}
    </div>
  )
}
```

### Shared provider composing all 3 styles + live readout

Wrap multiple indicators in `<ScrollProgress>` to share a single passive scroll listener and rAF frame across every child with zero React re-renders per scroll pixel:

```tsx
import { ArrowUpIcon } from "lucide-react"

import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
} from "@/components/ui/scroll-progress"

export function ArticleProgress() {
  return (
    <ScrollProgress>
      <ScrollProgressBar edge="top" position="sticky" size="sm" />

      <ScrollProgressSegments
        edge="bottom"
        position="fixed"
        segments={5}
        size="xs"
      />

      <ScrollProgressRing
        size="md"
        placement="bottom-right"
        aria-label="Scroll back to top"
        render={
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          />
        }
      >
        <ArrowUpIcon aria-hidden="true" className="size-4" />
      </ScrollProgressRing>

      <ScrollProgressRing size="sm">
        <ScrollProgressValue />
      </ScrollProgressRing>
    </ScrollProgress>
  )
}
```

## Composable Parts & Key Exports

- **`ScrollProgress`**: Optional context provider accepting `container`, `range`, `enabled`, and `onProgress`. Shares a single rAF-batched subscription across any number of child indicators. Every indicator also works standalone outside `<ScrollProgress>` with the same props.
- **`ScrollProgressBar`**: Linear GPU-composited bar (CSS `scale` via `scale-x-0` on `top`/`bottom`, `scale-y-0` on `left`/`right`). Supports `edge` (`"top" | "bottom" | "left" | "right"`), `position` (`"sticky"` default on horizontal edges, `"fixed"` default on vertical edges, or `"static"` inline), `size` (`"xs" | "sm" | "md"`), `indicatorClassName`, and Base UI `render`.
- **`ScrollProgressRing`**: Clockwise SVG ring filling from 12 o'clock via normalized `pathLength={100}` `stroke-dashoffset`. Supports `size` (`"sm" | "md" | "lg"`), `placement` (`"inline" | "top-left" | "top-right" | "bottom-left" | "bottom-right"`), `strokeWidth` (`1`–`6`), `trackClassName`, `indicatorClassName`, centered `children`, `render` (auto-infers interactive mode from `<button>`/`<a>`, `onClick`, `href`, `to`, `role="button" | "link"`, or `type="button" | "submit" | "reset"`), and explicit `interactive?: boolean` for function-form `render` callbacks, encapsulated button/link wrappers, or opting out back to `role="progressbar"`.
- **`ScrollProgressSegments`**: Multi-segment stepped progress track (`segments` clamped to `2`–`24`, default `5`) anchored to any of the four edges (`top`, `bottom`, `left`, `right`) in `sticky`, `fixed`, or `static` flow. Each segment fills progressively across its `[i / N, (i + 1) / N]` slice via GPU transforms.
- **`ScrollProgressValue`**: Zero-re-render `tabular-nums` percentage readout (`<span>`) updating `textContent` imperatively, with an optional `format?: (progress: number) => string` prop.

## Scoped Containers & Custom Scroll Ranges

Pass a `RefObject<HTMLElement | null>` (or `HTMLElement`) to `container` to track any scrollable container instead of `window`, and pass `range={{ start, end }}` to map an arbitrary pixel slice (such as an article body) linearly onto `0%–100%`.

## Architecture & Capability Isolation

- **Zero React re-renders per scroll pixel**: All DOM writes (CSS `scale`, SVG `strokeDashoffset`, `textContent`, and deduplicated integer `aria-valuenow`) happen inside the passive `subscribeScrollProgress` rAF pipeline.
- **No coupling to `Navbar`**: `ScrollProgress` lives in its own registry item and never pulls in `navbar`, `drawer`, `sheet`, or Breakpoint/media-query stores.
