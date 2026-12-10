import type { ReactNode } from "react"

export const MENU_VIGNETTE_SLUGS = ["menu-list"] as const

export type MenuVignetteSlug = (typeof MENU_VIGNETTE_SLUGS)[number]

const MENU_VIGNETTES: Readonly<Record<MenuVignetteSlug, () => ReactNode>> = {
  "menu-list": () => (
    <div className="flex w-[84%] flex-col items-start gap-1.5">
      <div className="flex w-full items-center justify-between gap-1">
        <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center gap-1 px-2 text-[9px]">
          Actions <span className="text-[8px] opacity-60">▾</span>
        </span>
        <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[8px] text-muted-foreground">
          drilldown · nested
        </span>
      </div>
      <div className="cn-popover-content w-full gap-0.5 p-1 shadow-sm">
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9.5px] font-medium text-accent-foreground">
          <span>Rename</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘R</span>
        </div>
        <div className="flex items-center justify-between rounded-sm px-2 py-0.5 text-[9.5px] text-foreground">
          <span>Share</span>
          <span className="text-[8.5px] text-muted-foreground">›</span>
        </div>
        <div className="my-0.5 h-px bg-border" />
        <div className="flex items-center justify-between rounded-sm px-2 py-0.5 text-[9.5px] text-foreground">
          <span>Pin to sidebar</span>
          <span className="font-mono text-[8px] text-primary">✓</span>
        </div>
      </div>
    </div>
  ),
}

export function MenuVignette({ name }: { readonly name: MenuVignetteSlug }) {
  const renderVignette = MENU_VIGNETTES[name]
  return <>{renderVignette()}</>
}
