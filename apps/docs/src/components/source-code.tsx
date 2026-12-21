import { cn } from "cn"
import {
  CheckIcon,
  ChevronRightIcon,
  CopyIcon,
  FileCode2Icon,
  Maximize2Icon,
  Minimize2Icon,
} from "lucide-react"

import { useCopyFeedback } from "../shared/clipboard"
import type { HighlightedCodeSegment } from "../lib/shiki-highlight"

const ACTION_CLASS =
  "inline-flex h-6 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"

export function CopyButtonContent({ copied }: { readonly copied: boolean }) {
  return copied ? (
    <>
      <CheckIcon
        aria-hidden="true"
        className="size-3 text-emerald-600 dark:text-emerald-400"
      />
      <span>Copied</span>
    </>
  ) : (
    <>
      <CopyIcon aria-hidden="true" className="size-3" />
      <span>Copy</span>
    </>
  )
}

export interface SourceExpansion {
  readonly expanded: boolean
  readonly toggle: () => void
}

export function SourceCodeActions({
  expansion,
  copied,
  onCopy,
  copyDisabled,
  copyLabel,
}: {
  readonly expansion?: SourceExpansion | undefined
  readonly copied: boolean
  readonly onCopy: () => void
  readonly copyDisabled?: boolean
  readonly copyLabel: string
}) {
  return (
    <>
      {expansion && (
        <button
          type="button"
          onClick={expansion.toggle}
          aria-expanded={expansion.expanded}
          className={ACTION_CLASS}
        >
          {expansion.expanded ? (
            <>
              <Minimize2Icon aria-hidden="true" className="size-3" />
              <span>Collapse</span>
            </>
          ) : (
            <>
              <Maximize2Icon aria-hidden="true" className="size-3" />
              <span>Expand</span>
            </>
          )}
        </button>
      )}

      <button
        type="button"
        onClick={onCopy}
        disabled={copyDisabled}
        aria-label={copyLabel}
        className={cn(
          ACTION_CLASS,
          "disabled:pointer-events-none disabled:opacity-45",
        )}
      >
        <CopyButtonContent copied={copied} />
      </button>
    </>
  )
}

export function SourceCode({
  code,
  highlightedHtml,
}: {
  readonly code: string
  readonly highlightedHtml?: string | undefined
}) {
  return highlightedHtml ? (
    <div
      className="[&_pre]:m-0 [&_pre]:overflow-x-auto [&_pre]:bg-transparent [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-xs [&_pre]:leading-relaxed"
      dangerouslySetInnerHTML={{ __html: highlightedHtml }}
    />
  ) : (
    <pre
      tabIndex={0}
      className="m-0 overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
    >
      <code>{code}</code>
    </pre>
  )
}

export function FoldedCodeBlock({
  filename,
  code,
  segments,
}: {
  readonly filename: string
  readonly code: string
  readonly segments: readonly HighlightedCodeSegment[]
}) {
  const { copied, copy } = useCopyFeedback()

  return (
    <div
      data-slot="folded-code-block"
      className="not-prose overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 font-mono text-xs text-foreground/80">
          <FileCode2Icon aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate">{filename}</span>
        </div>
        <button
          type="button"
          data-slot="code-fold-copy"
          data-checked={copied || undefined}
          aria-live="polite"
          aria-label={copied ? `Copied ${filename}` : `Copy ${filename}`}
          onClick={() => void copy(code)}
          className={ACTION_CLASS}
        >
          <CopyButtonContent copied={copied} />
        </button>
      </div>

      {segments.length === 0 ? (
        <SourceCode code={code} />
      ) : (
        segments.map((segment, index) => {
          if (segment.kind === "fold") {
            return (
              <details
                key={`fold-${segment.fold.id}`}
                data-slot="code-fold"
                data-fold-id={segment.fold.id}
                className="group/fold border-b border-border/60 bg-muted/25 first:border-t-0 [&:not(:first-child)]:border-t"
              >
                <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-2 font-mono text-xs text-foreground/80 select-none transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-3.5 shrink-0 transition-transform duration-150 group-open/fold:rotate-90 motion-reduce:transition-none"
                  />
                  <span>{segment.fold.label}</span>
                  <span className="text-foreground/75">
                    ({segment.fold.lineCount}{" "}
                    {segment.fold.lineCount === 1 ? "line" : "lines"})
                  </span>
                </summary>
                <div className="border-t border-border/40 bg-background/40">
                  <SourceCode code="" highlightedHtml={segment.html} />
                </div>
              </details>
            )
          }

          return (
            <div key={`visible-${index}`}>
              <SourceCode code="" highlightedHtml={segment.html} />
            </div>
          )
        })
      )}
    </div>
  )
}
