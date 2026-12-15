import { recipeHref, relatedRecipes } from "../lib/catalog/recipes"
import { cn } from "cn"
import { BookmarkIcon, CheckIcon, CopyIcon } from "lucide-react"
import { Link } from "react-router"

import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"

import type {
  AdaptationKind,
  CatalogComponentEntry,
} from "../.generated/catalog"
import { useCopyFeedback } from "../shared/clipboard"
import { componentHref } from "../shared/catalog-search"
import { useBookmarks } from "../lib/bookmarks"
import { formatRegistryAddCommand } from "../lib/cli-command"
import { readStoredPackageManager } from "../lib/package-manager-store"
import type { StorageLike } from "../lib/preferences"
import { LiveVignette } from "./vignettes"

const ADAPTATION_LABELS: Readonly<Record<AdaptationKind, string>> = {
  breakpoint: "Breakpoint-Adaptive",
  hybrid: "Hybrid Component",
  standalone: "Standalone",
}

function formatAdaptationLabel(adaptation: AdaptationKind): string {
  return ADAPTATION_LABELS[adaptation]
}

export function getComponentCliCommand(
  name: string,
  storage?: StorageLike | null,
): string {
  return formatRegistryAddCommand(name, readStoredPackageManager(storage))
}

export interface ComponentCardProps {
  readonly component: CatalogComponentEntry
  readonly headingLevel?: "h2" | "h3" | "div" | undefined
  readonly eagerVignette?: boolean | undefined
  readonly isBookmarked?: boolean | undefined
  readonly onToggleBookmark?: ((slug: string) => void) | undefined
  readonly className?: string | undefined
}

interface ComponentCardViewProps {
  readonly item: CatalogComponentEntry
  readonly headingLevel: "h2" | "h3" | "div"
  readonly eagerVignette: boolean
  readonly bookmarked: boolean
  readonly onToggleBookmark: (slug: string) => void
  readonly className?: string | undefined
}

function ComponentCardView({
  item,
  headingLevel,
  eagerVignette,
  bookmarked,
  onToggleBookmark,
  className,
}: ComponentCardViewProps) {
  const {
    copied: isCopied,
    copiedValue: copiedCommand,
    copy,
  } = useCopyFeedback()

  const handleToggleBookmark = () => {
    onToggleBookmark(item.name)
  }

  const handleCopyCli = () => {
    void copy(getComponentCliCommand(item.name))
  }

  const HeadingTag = headingLevel
  const links = relatedRecipes(item.name)
  const subtitle = `${formatAdaptationLabel(item.adaptation)} · Tier ${item.tier}`

  return (
    <article
      data-component-card={item.name}
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 290px",
      }}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground transition-[border-color,box-shadow] duration-150 hover:border-foreground/25 hover:shadow-xs",
        className,
      )}
    >
      <LiveVignette name={item.name} eager={eagerVignette} />

      <div
        data-docs-host-chrome="true"
        className="flex items-start justify-between gap-2.5 p-3.5"
      >
        <div className="min-w-0 flex-1">
          <Link
            to={componentHref(item)}
            className="block rounded-sm outline-none after:absolute after:inset-0 after:z-0 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <HeadingTag className="truncate text-sm leading-5 font-semibold tracking-tight text-foreground">
                {item.title}
              </HeadingTag>
            </div>
          </Link>
          <div className="mt-0.5 flex items-center gap-2 text-xs leading-4 text-muted-foreground">
            <span className="truncate">{subtitle}</span>
            {links.length > 0 && (
              <Link
                className="relative z-10 shrink-0 text-foreground underline underline-offset-2"
                aria-label={
                  links.length === 1
                    ? "Recipe · " + links[0].title
                    : "Recipes for " + item.title
                }
                to={links.length === 1 ? recipeHref(links[0]) : "/recipes"}
              >
                {links.length === 1 ? "Recipe" : "Recipes"}
              </Link>
            )}
          </div>
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant={isCopied ? "secondary" : "outline"}
            size="icon-sm"
            onClick={handleCopyCli}
            aria-label={`Copy CLI install command for ${item.title}`}
            title={isCopied ? "Copied CLI command" : "Copy CLI command"}
            data-action="copy-cli"
            data-copied={isCopied ? "true" : "false"}
          >
            {isCopied ? (
              <CheckIcon aria-hidden="true" />
            ) : (
              <CopyIcon aria-hidden="true" />
            )}
          </Button>

          <Toggle
            variant="outline"
            size="sm"
            pressed={bookmarked}
            onPressedChange={handleToggleBookmark}
            aria-label={
              bookmarked
                ? `Remove bookmark for ${item.title}`
                : `Bookmark ${item.title}`
            }
            title={bookmarked ? "Bookmarked locally" : "Bookmark locally"}
            data-action="toggle-bookmark"
            className="px-0 data-pressed:border-primary/40 data-pressed:bg-primary/10 data-pressed:text-foreground"
          >
            <BookmarkIcon
              aria-hidden="true"
              className={cn(bookmarked && "fill-current")}
            />
          </Toggle>
        </div>
      </div>

      <output aria-live="polite" className="sr-only">
        {copiedCommand ? `Copied ${copiedCommand}` : ""}
      </output>
    </article>
  )
}

interface UncontrolledComponentCardProps {
  readonly item: CatalogComponentEntry
  readonly headingLevel: "h2" | "h3" | "div"
  readonly eagerVignette: boolean
  readonly isBookmarked?: boolean | undefined
  readonly onToggleBookmark?: ((slug: string) => void) | undefined
  readonly className?: string | undefined
}

function UncontrolledComponentCard({
  item,
  headingLevel,
  eagerVignette,
  isBookmarked: controlledBookmarked,
  onToggleBookmark,
  className,
}: UncontrolledComponentCardProps) {
  const { isBookmarked: isStoredBookmarked, toggle: toggleStoredBookmark } =
    useBookmarks()

  return (
    <ComponentCardView
      item={item}
      headingLevel={headingLevel}
      eagerVignette={eagerVignette}
      bookmarked={controlledBookmarked ?? isStoredBookmarked(item.name)}
      onToggleBookmark={onToggleBookmark ?? toggleStoredBookmark}
      className={className}
    />
  )
}

export function ComponentCard({
  component: item,
  headingLevel = "h2",
  eagerVignette = false,
  isBookmarked,
  onToggleBookmark,
  className,
}: ComponentCardProps) {
  if (isBookmarked !== undefined && onToggleBookmark !== undefined) {
    return (
      <ComponentCardView
        item={item}
        headingLevel={headingLevel}
        eagerVignette={eagerVignette}
        bookmarked={isBookmarked}
        onToggleBookmark={onToggleBookmark}
        className={className}
      />
    )
  }

  return (
    <UncontrolledComponentCard
      item={item}
      headingLevel={headingLevel}
      eagerVignette={eagerVignette}
      isBookmarked={isBookmarked}
      onToggleBookmark={onToggleBookmark}
      className={className}
    />
  )
}
