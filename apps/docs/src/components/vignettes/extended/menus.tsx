import type { ReactNode } from "react"

export const MENU_VIGNETTE_SLUGS = [
  "responsive-context-menu",
  "responsive-dropdown-menu",
  "responsive-menubar",
] as const

export type MenuVignetteSlug = (typeof MENU_VIGNETTE_SLUGS)[number]

const MENU_VIGNETTES: Readonly<Record<MenuVignetteSlug, () => ReactNode>> = {
  "responsive-context-menu": () => (
    <div className="relative flex h-[88%] w-[90%] items-center justify-center rounded-lg border border-dashed border-border bg-background/50">
      <span className="text-[9px] text-muted-foreground">
        Right-click canvas
      </span>
      <div className="cn-popover-content absolute right-3 bottom-2 w-32 gap-0.5 p-1 shadow-md">
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-1 text-[9.5px] font-medium text-accent-foreground">
          <span>Copy</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘C</span>
        </div>
        <div className="flex items-center justify-between rounded-sm px-2 py-1 text-[9.5px] text-foreground">
          <span>Duplicate</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘D</span>
        </div>
        <div className="my-0.5 h-px bg-border" />
        <div className="flex items-center justify-between rounded-sm px-2 py-1 text-[9.5px] font-medium text-destructive">
          <span>Delete</span>
          <span className="font-mono text-[8px] opacity-70">⌫</span>
        </div>
      </div>
    </div>
  ),

  "responsive-dropdown-menu": () => (
    <div className="flex w-[74%] flex-col items-start gap-1.5">
      <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center gap-1 px-2 text-[9.5px]">
        Actions <span className="text-[8px] opacity-60">▾</span>
      </span>
      <div className="cn-popover-content w-full gap-0.5 p-1 shadow-sm">
        <div className="rounded-sm px-2 py-0.5 text-[9.5px] text-foreground">
          Profile
        </div>
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9.5px] font-medium text-accent-foreground">
          <span>Settings</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘,</span>
        </div>
        <div className="my-0.5 h-px bg-border" />
        <div className="rounded-sm px-2 py-0.5 text-[9.5px] text-muted-foreground">
          Sign out
        </div>
      </div>
    </div>
  ),

  "responsive-menubar": () => (
    <div className="flex w-[86%] flex-col items-start gap-1">
      <div className="inline-flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5 shadow-2xs">
        <span className="rounded-sm bg-accent px-2 py-0.5 text-[9.5px] font-medium text-accent-foreground">
          File
        </span>
        <span className="px-2 py-0.5 text-[9.5px] text-muted-foreground">
          Edit
        </span>
        <span className="px-2 py-0.5 text-[9.5px] text-muted-foreground">
          View
        </span>
      </div>
      <div className="cn-popover-content w-36 gap-0.5 p-1 shadow-sm">
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9.5px] font-medium text-accent-foreground">
          <span>New Tab</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘T</span>
        </div>
        <div className="flex items-center justify-between rounded-sm px-2 py-0.5 text-[9.5px] text-foreground">
          <span>Open…</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘O</span>
        </div>
        <div className="my-0.5 h-px bg-border" />
        <div className="rounded-sm px-2 py-0.5 text-[9.5px] text-muted-foreground">
          Export JSON
        </div>
      </div>
    </div>
  ),
}

export function MenuVignette({ name }: { readonly name: MenuVignetteSlug }) {
  const renderVignette = MENU_VIGNETTES[name]
  return <>{renderVignette()}</>
}
