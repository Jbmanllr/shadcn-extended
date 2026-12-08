import { cn } from "cn"
import {
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
} from "lucide-react"
import {
  createContext,
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"
import { Link } from "react-router"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  type AdaptationKind,
  CATALOG_COMPONENTS_BY_NAME,
} from "../.generated/catalog"
import { type DemoName, LAZY_DEMOS } from "../.generated/demos"
import {
  formatDlxCommand,
  getStockCliCommand,
  getStockDocsUrl,
  PACKAGE_MANAGERS,
  type PackageManager,
} from "./stock-catalog"
import type { FamilySlug } from "./taxonomy"
import {
  getFamilySummary,
  UNIFIED_COMPONENT_MAP,
  type UnifiedCatalogItem,
} from "./unified-catalog"

const ADAPTATION_LABELS: Readonly<Record<AdaptationKind, string>> = {
  breakpoint: "Breakpoint-Adaptive",
  hybrid: "Hybrid Component",
  standalone: "Standalone",
}

export type FamilyCliFormatter = (
  item: UnifiedCatalogItem,
  pm: PackageManager,
) => string

export interface FamilyShowcaseContextValue {
  readonly pm: PackageManager
  readonly setPm: (pm: PackageManager) => void
  readonly formatCliCommand: FamilyCliFormatter
}

function defaultFormatCliCommand(
  item: UnifiedCatalogItem,
  pm: PackageManager,
): string {
  if (item.source === "stock") {
    return getStockCliCommand(item.name, pm)
  }
  return formatDlxCommand(pm, `shadcn@latest add @shadcn-extended/${item.name}`)
}

const DEFAULT_FAMILY_SHOWCASE_CONTEXT: FamilyShowcaseContextValue = {
  pm: "pnpm",
  setPm: () => {},
  formatCliCommand: defaultFormatCliCommand,
}

const FamilyShowcaseContext = createContext<FamilyShowcaseContextValue>(
  DEFAULT_FAMILY_SHOWCASE_CONTEXT,
)

export interface FamilyShowcaseProviderProps {
  readonly pm: PackageManager
  readonly setPm: (pm: PackageManager) => void
  readonly formatCliCommand?: FamilyCliFormatter | undefined
  readonly children?: ReactNode | undefined
}

export function FamilyShowcaseProvider({
  pm,
  setPm,
  formatCliCommand = defaultFormatCliCommand,
  children,
}: FamilyShowcaseProviderProps) {
  const value = useMemo<FamilyShowcaseContextValue>(
    () => ({ pm, setPm, formatCliCommand }),
    [formatCliCommand, pm, setPm],
  )
  return <FamilyShowcaseContext value={value}>{children}</FamilyShowcaseContext>
}

export function useFamilyPackageManager(): readonly [
  PackageManager,
  (pm: PackageManager) => void,
] {
  const { pm, setPm } = use(FamilyShowcaseContext)
  return [pm, setPm] as const
}

function isPackageManager(value: unknown): value is PackageManager {
  return (
    typeof value === "string" &&
    (PACKAGE_MANAGERS as readonly string[]).includes(value)
  )
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall back to execCommand when Clipboard API is unavailable.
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

export interface FamilyPackageManagerControlProps {
  readonly className?: string | undefined
}

export function FamilyPackageManagerControl({
  className,
}: FamilyPackageManagerControlProps) {
  const [activePm, setActivePm] = useFamilyPackageManager()

  return (
    <ToggleGroup
      aria-label="Package manager"
      variant="outline"
      size="sm"
      spacing={0}
      value={[activePm]}
      onValueChange={(values) => {
        const next = values[0]
        if (isPackageManager(next)) {
          setActivePm(next)
        }
      }}
      className={className}
    >
      {PACKAGE_MANAGERS.map((pm) => (
        <ToggleGroupItem key={pm} value={pm} className="font-mono text-xs">
          {pm}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export interface FamilySectionProps {
  readonly id?: string | undefined
  readonly title: string
  readonly count?: number | undefined
  readonly description?: string | undefined
  readonly layout?: "grid" | "stack" | undefined
  readonly className?: string | undefined
  readonly gridClassName?: string | undefined
  readonly children?: ReactNode | undefined
}

export function FamilySection({
  id,
  title,
  count,
  description,
  layout = "grid",
  className,
  gridClassName,
  children,
}: FamilySectionProps) {
  const generatedId = useId()
  const headingId = id ? `${id}-heading` : generatedId

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn("flex min-w-0 flex-col gap-4", className)}
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2
            id={headingId}
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            {title}
          </h2>
          {count !== undefined && (
            <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs font-medium text-foreground/80">
              {count}
            </span>
          )}
        </div>
        {description && (
          <p className="max-w-3xl text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>

      <div
        className={cn(
          layout === "stack"
            ? "flex min-w-0 flex-col gap-4"
            : "grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2",
          gridClassName,
        )}
      >
        {children}
      </div>
    </section>
  )
}

export interface FamilyShowcaseCardProps {
  readonly slug: string
  readonly title?: string | undefined
  readonly source?: "extended" | "stock" | undefined
  readonly description?: string | undefined
  readonly docsHref?: string | undefined
  readonly cliCommand?: string | undefined
  readonly fullWidth?: boolean | undefined
  readonly canvasClassName?: string | undefined
  readonly className?: string | undefined
  readonly children?: ReactNode | undefined
}

function resolveCardMetadata(
  props: FamilyShowcaseCardProps,
  pm: PackageManager,
  formatCliCommand: FamilyCliFormatter,
): {
  readonly title: string
  readonly source: "extended" | "stock"
  readonly description: string
  readonly docsHref: string
  readonly isExternalDocs: boolean
  readonly cliCommand: string
} {
  const unified = UNIFIED_COMPONENT_MAP.get(props.slug)
  const source = props.source ?? unified?.source ?? "stock"
  const title = props.title ?? unified?.title ?? props.slug
  const description = props.description ?? unified?.description ?? ""

  const docsHref =
    props.docsHref ??
    (unified
      ? unified.source === "extended"
        ? unified.docsHref
        : unified.docsUrl
      : source === "extended"
        ? `/docs/components/${props.slug}`
        : getStockDocsUrl(props.slug))

  const isExternalDocs = /^https?:\/\//i.test(docsHref)
  const cliCommand =
    props.cliCommand ??
    (unified
      ? formatCliCommand(unified, pm)
      : source === "extended"
        ? formatDlxCommand(
            pm,
            `shadcn@latest add @shadcn-extended/${props.slug}`,
          )
        : getStockCliCommand(props.slug, pm))

  return {
    title,
    source,
    description,
    docsHref,
    isExternalDocs,
    cliCommand,
  }
}

export function FamilyShowcaseCard(props: FamilyShowcaseCardProps) {
  const {
    slug,
    fullWidth = false,
    canvasClassName,
    className,
    children,
  } = props
  const { pm: activePm, formatCliCommand } = use(FamilyShowcaseContext)
  const [copiedCommand, setCopiedCommand] = useState<string | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const meta = resolveCardMetadata(props, activePm, formatCliCommand)
  const isCopied = copiedCommand !== null

  const handleCopyCli = () => {
    void copyText(meta.cliCommand).finally(() => {
      setCopiedCommand(meta.cliCommand)
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedCommand(null)
        copyTimerRef.current = null
      }, 1800)
    })
  }

  return (
    <article
      id={slug}
      data-family-card={slug}
      data-source={meta.source}
      className={cn(
        "flex min-w-0 scroll-mt-24 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs",
        fullWidth && "lg:col-span-2",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              {meta.title}
            </h3>
            <Badge
              variant={meta.source === "extended" ? "default" : "secondary"}
              className="text-[10px]"
            >
              {meta.source === "extended" ? "Extended" : "Stock"}
            </Badge>
          </div>
          {meta.description.length > 0 && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {meta.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant={isCopied ? "secondary" : "outline"}
            size="xs"
            onClick={handleCopyCli}
            aria-label={
              isCopied
                ? `Copied CLI command for ${meta.title}`
                : `Copy CLI command for ${meta.title}`
            }
            title={meta.cliCommand}
            data-action="copy-cli"
            data-copied={isCopied ? "true" : "false"}
          >
            {isCopied ? (
              <CheckIcon aria-hidden="true" data-icon="inline-start" />
            ) : (
              <CopyIcon aria-hidden="true" data-icon="inline-start" />
            )}
            <span>{isCopied ? "Copied" : "Copy CLI"}</span>
          </Button>

          {meta.isExternalDocs ? (
            <a
              href={meta.docsHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`shadcn/ui docs for ${meta.title}`}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground shadow-2xs transition-[transform,background-color] duration-150 outline-none select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none"
            >
              <span>shadcn/ui</span>
              <ExternalLinkIcon
                aria-hidden="true"
                className="size-3 shrink-0"
              />
            </a>
          ) : (
            <Link
              to={meta.docsHref}
              aria-label={`Docs for ${meta.title}`}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground shadow-2xs transition-[transform,background-color] duration-150 outline-none select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none"
            >
              <span>Docs</span>
              <ArrowUpRightIcon
                aria-hidden="true"
                className="size-3 shrink-0"
              />
            </Link>
          )}
        </div>
      </div>

      <div
        data-slot="family-card-canvas"
        className={cn(
          "docs-preview-surface relative flex min-h-28 min-w-0 flex-1 items-center justify-center border-t border-border bg-background/60 p-4 sm:p-6",
          canvasClassName,
        )}
      >
        {children}
      </div>

      <div className="border-t border-border bg-muted/40 px-4 py-2">
        <code className="block truncate font-mono text-[11px] text-foreground/80">
          {meta.cliCommand}
        </code>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {copiedCommand ? `Copied ${copiedCommand}` : ""}
      </span>
    </article>
  )
}

function ExtendedDemoFallback() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading component demo"
      className="flex min-h-24 w-full items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 p-4 text-xs text-muted-foreground"
    >
      Loading interactive demo…
    </div>
  )
}

export interface ExtendedDemoCanvasProps {
  readonly name: string
  readonly className?: string | undefined
}

export function ExtendedDemoCanvas({
  name,
  className,
}: ExtendedDemoCanvasProps) {
  const catalogEntry = CATALOG_COMPONENTS_BY_NAME[name]
  const resolvedDemoName = catalogEntry?.demoName ?? name
  const DemoComponent = Object.hasOwn(LAZY_DEMOS, resolvedDemoName)
    ? LAZY_DEMOS[resolvedDemoName as DemoName]
    : null

  if (!DemoComponent) {
    return (
      <div
        className={cn(
          "docs-preview-surface flex min-h-24 w-full items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 p-4 text-xs text-muted-foreground",
          className,
        )}
      >
        Demo unavailable for <code>{name}</code>.
      </div>
    )
  }

  return (
    <div
      data-extended-demo={resolvedDemoName}
      className={cn(
        "docs-preview-surface flex min-w-0 w-full items-center justify-center",
        className,
      )}
    >
      <Suspense fallback={<ExtendedDemoFallback />}>
        <DemoComponent />
      </Suspense>
    </div>
  )
}

function FamilyItemListingSummary({
  item,
}: {
  readonly item: UnifiedCatalogItem
}) {
  if (item.source === "extended") {
    return (
      <div className="flex w-full flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">
            {ADAPTATION_LABELS[item.entry.adaptation]}
          </Badge>
          <Badge variant="secondary">Tier {item.entry.tier}</Badge>
          {item.entry.usesInputCapability && (
            <Badge variant="outline">Input Capability</Badge>
          )}
          {item.entry.hostDependencies.slice(0, 3).map((host) => (
            <Badge
              key={host}
              variant="outline"
              className="font-mono text-[10px]"
            >
              host:{host}
            </Badge>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            to={item.docsHref}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 font-medium text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <span>Open API reference</span>
            <ArrowUpRightIcon aria-hidden="true" className="size-3" />
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline">@shadcn Base UI</Badge>
        <Badge variant="secondary" className="font-mono text-[10px]">
          {item.name}
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <a
          href={item.docsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 font-medium text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
        >
          <span>View upstream docs</span>
          <ExternalLinkIcon aria-hidden="true" className="size-3" />
        </a>
      </div>
    </div>
  )
}

export interface FamilyShowcaseListingProps {
  readonly family: FamilySlug
}

export function FamilyShowcaseListing({ family }: FamilyShowcaseListingProps) {
  const summary = getFamilySummary(family)

  return (
    <div className="flex min-w-0 flex-col gap-8">
      {summary.extended.length > 0 && (
        <FamilySection
          id="extended"
          title="Extended Components"
          count={summary.extendedCount}
          description={`Adaptive shadcn-extended Base UI components in the ${summary.meta.label} family.`}
        >
          {summary.extended.map((item) => (
            <FamilyShowcaseCard key={item.name} slug={item.name}>
              <FamilyItemListingSummary item={item} />
            </FamilyShowcaseCard>
          ))}
        </FamilySection>
      )}

      <FamilySection
        id="stock"
        title="Stock shadcn/ui Components"
        count={summary.stockCount}
        description={`Official @shadcn Base UI primitives in the ${summary.meta.label} family, synced across all 5 visual styles.`}
      >
        {summary.stock.map((item) => (
          <FamilyShowcaseCard key={item.name} slug={item.name}>
            <FamilyItemListingSummary item={item} />
          </FamilyShowcaseCard>
        ))}
      </FamilySection>
    </div>
  )
}
