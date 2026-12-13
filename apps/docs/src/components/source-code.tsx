import { cn } from "cn"
import { CheckIcon, CopyIcon, Maximize2Icon, Minimize2Icon } from "lucide-react"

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
