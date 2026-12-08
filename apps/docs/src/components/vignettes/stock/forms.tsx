import type { ReactNode } from "react"

export const STOCK_FORMS_VIGNETTE_SLUGS = [
  "button",
  "button-group",
  "checkbox",
  "field",
  "input",
  "input-group",
  "input-otp",
  "label",
  "radio-group",
  "slider",
  "switch",
  "textarea",
  "toggle",
  "toggle-group",
] as const

export type StockFormsVignetteSlug = (typeof STOCK_FORMS_VIGNETTE_SLUGS)[number]

const STOCK_FORMS_VIGNETTES: Readonly<
  Record<StockFormsVignetteSlug, () => ReactNode>
> = {
  button: () => (
    <div className="flex flex-wrap items-center justify-center gap-1.5 px-2">
      <span className="cn-button cn-button-variant-default inline-flex h-6 items-center px-2.5 text-[9.5px]">
        Primary
      </span>
      <span className="cn-button cn-button-variant-secondary inline-flex h-6 items-center px-2.5 text-[9.5px]">
        Secondary
      </span>
      <span className="cn-button cn-button-variant-outline inline-flex h-6 items-center px-2.5 text-[9.5px]">
        Outline
      </span>
      <span className="cn-button cn-button-variant-destructive inline-flex h-6 items-center px-2.5 text-[9.5px]">
        Delete
      </span>
    </div>
  ),

  "button-group": () => (
    <div className="flex flex-col items-center gap-2">
      <div className="inline-flex items-center overflow-hidden rounded-md border border-border bg-background shadow-2xs">
        <span className="border-r border-border bg-accent px-2.5 py-1 text-[9px] font-medium text-accent-foreground">
          Day
        </span>
        <span className="border-r border-border px-2.5 py-1 text-[9px] text-foreground">
          Week
        </span>
        <span className="px-2.5 py-1 text-[9px] text-muted-foreground">
          Month
        </span>
      </div>
      <div className="inline-flex items-center overflow-hidden rounded-md border border-border bg-background shadow-2xs">
        <span className="border-r border-border px-2 py-0.5 text-[9px] font-medium text-foreground">
          Merge PR
        </span>
        <span className="px-1.5 py-0.5 text-[8.5px] text-muted-foreground">
          ▾
        </span>
      </div>
    </div>
  ),

  checkbox: () => (
    <div className="cn-card flex w-[84%] flex-col gap-2 p-2.5 shadow-xs">
      <div className="flex items-center gap-2 text-[9.5px] text-foreground">
        <span className="inline-flex size-3.5 items-center justify-center rounded-xs bg-primary text-[8px] font-bold text-primary-foreground">
          ✓
        </span>
        <span className="font-medium">Email notifications</span>
      </div>
      <div className="flex items-center gap-2 text-[9.5px] text-foreground">
        <span className="inline-flex size-3.5 items-center justify-center rounded-xs bg-primary text-[8px] font-bold text-primary-foreground">
          –
        </span>
        <span>Security alerts</span>
      </div>
      <div className="flex items-center gap-2 text-[9.5px] text-muted-foreground">
        <span className="inline-flex size-3.5 rounded-xs border border-input bg-background" />
        <span>Marketing updates</span>
      </div>
    </div>
  ),

  field: () => (
    <div className="cn-card flex w-[86%] flex-col gap-1 p-2.5 shadow-xs">
      <span className="text-[9.5px] font-medium text-foreground">
        Workspace URL
      </span>
      <div className="flex h-6 items-center rounded-md border border-destructive/70 bg-background px-2 text-[9px] text-foreground">
        acme corp
      </div>
      <span className="text-[8px] text-destructive">
        Spaces are not allowed in slugs.
      </span>
    </div>
  ),

  input: () => (
    <div className="flex w-[84%] flex-col gap-2">
      <div className="flex h-7 items-center rounded-md border border-ring bg-background px-2.5 text-[9.5px] text-foreground ring-2 ring-ring/30">
        <span>jb@shadcn-extended.dev</span>
        <span className="ml-0.5 inline-block h-3 w-px bg-foreground" />
      </div>
      <div className="flex h-7 items-center rounded-md border border-input bg-background px-2.5 text-[9.5px] text-muted-foreground">
        Search components…
      </div>
    </div>
  ),

  "input-group": () => (
    <div className="flex w-[88%] flex-col gap-2">
      <div className="flex h-7 items-center overflow-hidden rounded-md border border-input bg-background shadow-2xs">
        <span className="flex h-full items-center border-r border-border bg-muted/60 px-2 font-mono text-[8.5px] text-muted-foreground">
          https://
        </span>
        <span className="flex-1 truncate px-2 text-[9px] text-foreground">
          ui.shadcn.com
        </span>
        <span className="mr-1 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[8px] text-foreground">
          .dev
        </span>
      </div>
      <div className="flex h-6 items-center justify-between rounded-md border border-input bg-background px-2 text-[8.5px] text-muted-foreground">
        <span>Ask AI anything…</span>
        <span className="cn-button cn-button-variant-default inline-flex h-4 items-center px-1.5 text-[8px]">
          Send
        </span>
      </div>
    </div>
  ),

  "input-otp": () => (
    <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-semibold">
      <div className="flex items-center overflow-hidden rounded-md border border-input bg-background shadow-2xs">
        <span className="flex size-6 items-center justify-center border-r border-border text-foreground">
          4
        </span>
        <span className="flex size-6 items-center justify-center border-r border-border text-foreground">
          8
        </span>
        <span className="flex size-6 items-center justify-center text-foreground">
          2
        </span>
      </div>
      <span className="text-muted-foreground">–</span>
      <div className="flex items-center overflow-hidden rounded-md border border-input bg-background shadow-2xs">
        <span className="flex size-6 items-center justify-center border-r border-border bg-accent/50 text-foreground ring-1 ring-ring inset-ring">
          |
        </span>
        <span className="flex size-6 items-center justify-center border-r border-border text-muted-foreground/40">
          •
        </span>
        <span className="flex size-6 items-center justify-center text-muted-foreground/40">
          •
        </span>
      </div>
    </div>
  ),

  label: () => (
    <div className="cn-card flex w-[84%] flex-col gap-1.5 p-2.5 shadow-xs">
      <div className="flex items-center justify-between text-[9.5px]">
        <span className="font-semibold text-foreground">Display name</span>
        <span className="font-mono text-[8px] text-muted-foreground">
          Required
        </span>
      </div>
      <div className="flex h-6 items-center rounded-md border border-input bg-background px-2 text-[9px] text-foreground">
        Ada Lovelace
      </div>
    </div>
  ),

  "radio-group": () => (
    <div className="cn-card flex w-[82%] flex-col gap-2 p-2.5 shadow-xs">
      <div className="flex items-center gap-2 text-[9.5px] font-medium text-foreground">
        <span className="inline-flex size-3.5 items-center justify-center rounded-full border border-primary">
          <span className="size-2 rounded-full bg-primary" />
        </span>
        <span>Default comfortable</span>
      </div>
      <div className="flex items-center gap-2 text-[9.5px] text-muted-foreground">
        <span className="inline-flex size-3.5 rounded-full border border-input bg-background" />
        <span>Compact density</span>
      </div>
      <div className="flex items-center gap-2 text-[9.5px] text-muted-foreground">
        <span className="inline-flex size-3.5 rounded-full border border-input bg-background" />
        <span>Spacious layout</span>
      </div>
    </div>
  ),

  slider: () => (
    <div className="cn-card flex w-[84%] flex-col gap-2.5 p-3 shadow-xs">
      <div className="flex items-center justify-between text-[9px]">
        <span className="font-medium text-foreground">Temperature</span>
        <span className="font-mono text-muted-foreground">0.70</span>
      </div>
      <div className="relative flex h-4 items-center">
        <div className="h-1.5 w-full rounded-full bg-muted">
          <div className="h-full w-[70%] rounded-full bg-primary" />
        </div>
        <span className="absolute left-[70%] size-3.5 -translate-x-1/2 rounded-full border-2 border-primary bg-background shadow-xs" />
      </div>
    </div>
  ),

  switch: () => (
    <div className="cn-card flex w-[84%] flex-col gap-2 p-2.5 shadow-xs">
      <div className="flex items-center justify-between gap-2 text-[9.5px]">
        <span className="font-medium text-foreground">Airplane mode</span>
        <span className="inline-flex h-4 w-7 items-center justify-end rounded-full bg-primary p-0.5">
          <span className="size-3 rounded-full bg-primary-foreground shadow-2xs" />
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-[9.5px]">
        <span className="text-muted-foreground">Strict contrast</span>
        <span className="inline-flex h-4 w-7 items-center justify-start rounded-full bg-input p-0.5">
          <span className="size-3 rounded-full bg-background shadow-2xs" />
        </span>
      </div>
    </div>
  ),

  textarea: () => (
    <div className="flex w-[86%] flex-col gap-1">
      <span className="text-[8.5px] font-medium text-foreground">Bio</span>
      <div className="flex h-16 flex-col justify-between rounded-md border border-input bg-background p-2 text-[8.5px] leading-snug text-foreground shadow-2xs">
        <span>Building adaptive Base UI registries with Tailwind v4…</span>
        <span className="self-end font-mono text-[7.5px] text-muted-foreground">
          56 / 160
        </span>
      </div>
    </div>
  ),

  toggle: () => (
    <div className="flex items-center gap-2">
      <span className="inline-flex size-7 items-center justify-center rounded-md border border-primary/40 bg-accent font-serif text-[11px] font-bold text-accent-foreground shadow-2xs">
        B
      </span>
      <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-background font-serif text-[11px] italic text-muted-foreground">
        I
      </span>
      <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-background text-[11px] underline text-muted-foreground">
        U
      </span>
    </div>
  ),

  "toggle-group": () => (
    <div className="inline-flex items-center overflow-hidden rounded-md border border-border bg-background p-0.5 shadow-2xs">
      <span className="rounded-sm bg-accent px-2.5 py-1 text-[9.5px] font-semibold text-accent-foreground">
        Left
      </span>
      <span className="px-2.5 py-1 text-[9.5px] text-muted-foreground">
        Center
      </span>
      <span className="px-2.5 py-1 text-[9.5px] text-muted-foreground">
        Right
      </span>
    </div>
  ),
}

export function StockFormsVignette({
  name,
}: {
  readonly name: StockFormsVignetteSlug
}) {
  const renderVignette = STOCK_FORMS_VIGNETTES[name]
  return <>{renderVignette()}</>
}
