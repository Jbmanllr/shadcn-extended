import type { ReactNode } from "react"

export const STOCK_AI_VIGNETTE_SLUGS = [
  "attachment",
  "bubble",
  "code-block",
  "marker",
  "message",
  "message-scroller",
  "questionnaire",
  "trace",
] as const

export type StockAiVignetteSlug = (typeof STOCK_AI_VIGNETTE_SLUGS)[number]

const STOCK_AI_VIGNETTES: Readonly<
  Record<StockAiVignetteSlug, () => ReactNode>
> = {
  attachment: () => (
    <div className="flex w-[86%] flex-col gap-1.5">
      <div className="cn-card flex items-center justify-between gap-2 p-2 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/15 font-mono text-[8px] font-bold text-primary">
            PDF
          </span>
          <div className="flex flex-col">
            <span className="text-[9px] font-semibold text-foreground">
              spec-288.pdf
            </span>
            <span className="font-mono text-[7.5px] text-muted-foreground">
              248 KB
            </span>
          </div>
        </div>
        <span className="text-[9px] text-muted-foreground">×</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="cn-badge cn-badge-variant-secondary text-[8px]">
          schema.ts
        </span>
        <span className="cn-badge cn-badge-variant-outline text-[8px]">
          preview.png
        </span>
      </div>
    </div>
  ),

  bubble: () => (
    <div className="flex w-[88%] flex-col gap-1.5">
      <div className="self-end rounded-xl rounded-br-xs bg-primary px-2.5 py-1.5 text-[9px] text-primary-foreground shadow-2xs">
        Add Base UI code block
      </div>
      <div className="flex flex-col items-start gap-1 self-start">
        <div className="rounded-xl rounded-bl-xs border border-border bg-card px-2.5 py-1.5 text-[9px] text-foreground shadow-2xs">
          Installed &amp; synced across 5 styles.
        </div>
        <span className="cn-badge cn-badge-variant-secondary text-[7.5px]">
          👍 2
        </span>
      </div>
    </div>
  ),

  "code-block": () => (
    <div className="cn-card w-[90%] overflow-hidden p-0 shadow-sm">
      <div className="flex items-center justify-between border-b border-border bg-muted/50 px-2.5 py-1 font-mono text-[8px] text-muted-foreground">
        <span>theme.tsx</span>
        <span>Copy</span>
      </div>
      <div className="flex flex-col gap-0.5 bg-background p-2 font-mono text-[8px] leading-relaxed">
        <div>
          <span className="text-primary">export const</span>{" "}
          <span className="text-foreground">style</span>{" "}
          <span className="text-muted-foreground">=</span>{" "}
          <span className="text-foreground">&quot;nova&quot;</span>
        </div>
        <div className="rounded-xs bg-accent/60 px-1 text-foreground">
          <span className="text-muted-foreground">return</span>{" "}
          <span>&lt;CodeBlock /&gt;</span>
        </div>
      </div>
    </div>
  ),

  marker: () => (
    <div className="flex w-[88%] flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="h-px flex-1 bg-border" />
        <span className="cn-badge cn-badge-variant-secondary text-[8px]">
          Today · 09:42
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="flex items-center justify-center gap-1.5">
        <span className="cn-badge cn-badge-variant-outline font-mono text-[8px]">
          [1] ADR-0016
        </span>
        <span className="cn-badge cn-badge-variant-outline font-mono text-[8px]">
          [2] Base UI
        </span>
      </div>
    </div>
  ),

  message: () => (
    <div className="cn-card flex w-[88%] items-start gap-2 p-2.5 shadow-xs">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-[8.5px] font-bold text-primary-foreground">
        AI
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center justify-between text-[8px]">
          <span className="font-semibold text-foreground">Assistant</span>
          <span className="font-mono text-muted-foreground">09:42</span>
        </div>
        <div className="text-[8.5px] leading-snug text-foreground">
          All 63 primitives passed style sync.
        </div>
        <div className="flex items-center gap-1.5 text-[7.5px] text-muted-foreground">
          <span>Copy</span>
          <span>·</span>
          <span>Retry</span>
        </div>
      </div>
    </div>
  ),

  "message-scroller": () => (
    <div className="relative flex h-[86%] w-[88%] flex-col justify-between overflow-hidden rounded-lg border border-border bg-background p-2 shadow-xs">
      <div className="flex flex-col gap-1.5">
        <div className="w-3/4 rounded-md bg-muted px-2 py-1 text-[8px] text-muted-foreground">
          Running check:t1…
        </div>
        <div className="w-2/3 self-end rounded-md bg-primary/15 px-2 py-1 text-[8px] text-foreground">
          Show diff summary
        </div>
        <div className="w-4/5 rounded-md bg-muted px-2 py-1 text-[8px] text-foreground">
          0 errors across 9 families.
        </div>
      </div>
      <div className="flex justify-center">
        <span className="cn-button cn-button-variant-outline inline-flex h-4.5 items-center gap-1 rounded-full bg-background px-2 text-[7.5px] shadow-xs">
          ↓ Jump to latest
        </span>
      </div>
    </div>
  ),

  questionnaire: () => (
    <div className="cn-card flex w-[88%] flex-col gap-1.5 p-2.5 shadow-sm">
      <div className="flex items-center justify-between text-[8.5px]">
        <span className="font-semibold text-foreground">Choose style</span>
        <span className="font-mono text-[7.5px] text-muted-foreground">
          1 / 2
        </span>
      </div>
      <div className="flex items-center justify-between rounded-md border border-primary/50 bg-accent/60 px-2 py-1 text-[8.5px] font-medium text-foreground">
        <span>Nova · Geist</span>
        <span className="rounded-xs bg-primary px-1 font-mono text-[7.5px] text-primary-foreground">
          1
        </span>
      </div>
      <div className="flex items-center justify-between rounded-md border border-border bg-background px-2 py-1 text-[8.5px] text-muted-foreground">
        <span>Lyra · Mono</span>
        <span className="rounded-xs bg-muted px-1 font-mono text-[7.5px]">
          2
        </span>
      </div>
    </div>
  ),

  trace: () => (
    <div className="cn-card flex w-[88%] flex-col gap-1.5 p-2.5 shadow-xs">
      <div className="flex items-center justify-between text-[8.5px]">
        <span className="font-semibold text-foreground">Reasoning trace</span>
        <span className="font-mono text-[7.5px] text-muted-foreground">
          1.2s
        </span>
      </div>
      <div className="ml-1 flex flex-col gap-1 border-l border-border pl-2 text-[8px]">
        <div className="flex items-center justify-between text-foreground">
          <span>Read catalog manifest</span>
          <span className="font-mono text-muted-foreground">✓</span>
        </div>
        <div className="flex items-center justify-between text-muted-foreground">
          <span>Verify 78 vignettes</span>
          <span className="font-mono">✓</span>
        </div>
      </div>
    </div>
  ),
}

export function StockAiVignette({
  name,
}: {
  readonly name: StockAiVignetteSlug
}) {
  const renderVignette = STOCK_AI_VIGNETTES[name]
  return <>{renderVignette()}</>
}
