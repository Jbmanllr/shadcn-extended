import { cn } from "cn"
import { BookmarkIcon, CheckIcon, CopyIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Link } from "react-router"

import type {
  AdaptationKind,
  CatalogComponentEntry,
} from "../.generated/catalog"
import { useBookmarks } from "../lib/bookmarks"
import {
  formatRegistryAddCommand,
  type PackageManager,
} from "../lib/cli-command"
import {
  normalizePackageManager,
  PM_STORAGE_KEY,
  type StorageLike,
} from "../lib/style-preference"
import { LiveVignette } from "./vignettes"

const ADAPTATION_LABELS: Readonly<Record<AdaptationKind, string>> = {
  breakpoint: "Breakpoint-Adaptive",
  hybrid: "Hybrid Component",
  standalone: "Standalone",
}

export function formatAdaptationLabel(adaptation: AdaptationKind): string {
  return ADAPTATION_LABELS[adaptation]
}

export function readPersistedPackageManager(
  storage?: StorageLike | null,
): PackageManager {
  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== "undefined"
        ? window.localStorage
        : null
  if (!targetStorage) {
    return "pnpm"
  }
  try {
    return (
      normalizePackageManager(targetStorage.getItem(PM_STORAGE_KEY)) ?? "pnpm"
    )
  } catch {
    return "pnpm"
  }
}

export function getComponentCliCommand(
  slug: string,
  storage?: StorageLike | null,
): string {
  const pm = readPersistedPackageManager(storage)
  return formatRegistryAddCommand(slug, pm)
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback below when Clipboard API is blocked.
    }
  }

  if (typeof document === "undefined") {
    return false
  }

  try {
    const textarea = document.createElement("textarea")
    textarea.value = text
    textarea.setAttribute("readonly", "")
    textarea.style.position = "fixed"
    textarea.style.opacity = "0"
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand("copy")
    textarea.remove()
    return copied
  } catch {
    return false
  }
}

export interface ComponentCardProps {
  readonly component: CatalogComponentEntry
  readonly headingLevel?: "h2" | "h3" | "div" | undefined
  readonly isBookmarked?: boolean | undefined
  readonly onToggleBookmark?: ((slug: string) => void) | undefined
  readonly className?: string | undefined
}

export function ComponentCard({
  component,
  headingLevel = "h2",
  isBookmarked: controlledBookmarked,
  onToggleBookmark,
  className,
}: ComponentCardProps) {
  const { isBookmarked: isStoredBookmarked, toggle: toggleStoredBookmark } =
    useBookmarks()
  const [copiedCommand, setCopiedCommand] = useState<string | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const bookmarked =
    controlledBookmarked !== undefined
      ? controlledBookmarked
      : isStoredBookmarked(component.name)

  const handleToggleBookmark = () => {
    if (onToggleBookmark) {
      onToggleBookmark(component.name)
      return
    }
    toggleStoredBookmark(component.name)
  }

  const handleCopyCli = () => {
    const command = getComponentCliCommand(component.name)
    void copyTextToClipboard(command).finally(() => {
      setCopiedCommand(command)
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedCommand(null)
        copyTimerRef.current = null
      }, 1800)
    })
  }

  const HeadingTag = headingLevel
  const adaptationLabel = formatAdaptationLabel(component.adaptation)
  const isCopied = copiedCommand !== null

  return (
    <article
      data-component-card={component.name}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground transition-[border-color,box-shadow] duration-150 hover:border-foreground/25 hover:shadow-xs",
        className,
      )}
    >
      <LiveVignette
        name={component.name}
        category={component.primaryCategory}
      />

      <div className="flex items-start justify-between gap-2.5 p-3.5">
        <div className="min-w-0 flex-1">
          <Link
            to={`/docs/components/${component.name}`}
            className="block rounded-sm outline-none after:absolute after:inset-0 after:z-0 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            <HeadingTag className="truncate text-sm font-semibold tracking-tight text-foreground">
              {component.title}
            </HeadingTag>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {adaptationLabel} · Tier {component.tier}
            </p>
          </Link>
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleCopyCli}
            aria-label={`Copy CLI install command for ${component.title}`}
            title={isCopied ? "Copied CLI command" : "Copy CLI command"}
            data-action="copy-cli"
            data-copied={isCopied ? "true" : "false"}
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-[transform,background-color,color,border-color] duration-150 outline-none select-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.95] motion-reduce:transition-none motion-reduce:active:transform-none",
              isCopied &&
                "border-emerald-500/50 text-emerald-600 dark:text-emerald-400",
            )}
          >
            {isCopied ? (
              <CheckIcon aria-hidden="true" className="size-3.5" />
            ) : (
              <CopyIcon aria-hidden="true" className="size-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-pressed={bookmarked}
            aria-label={
              bookmarked
                ? `Remove bookmark for ${component.title}`
                : `Bookmark ${component.title}`
            }
            title={bookmarked ? "Bookmarked locally" : "Bookmark locally"}
            data-action="toggle-bookmark"
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-md border border-border bg-background transition-[transform,background-color,color,border-color] duration-150 outline-none select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.95] motion-reduce:transition-none motion-reduce:active:transform-none",
              bookmarked
                ? "border-primary/40 bg-primary/10 text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <BookmarkIcon
              aria-hidden="true"
              className={cn("size-3.5", bookmarked && "fill-current")}
            />
          </button>
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {copiedCommand ? `Copied ${copiedCommand}` : ""}
      </span>
    </article>
  )
}
