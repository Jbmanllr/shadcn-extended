import { cn } from "cn"
import { ArrowRightIcon, CheckIcon, CopyIcon } from "lucide-react"
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { Link } from "react-router"

import type { Route } from "./+types/home"
import {
  CATALOG_COMPONENTS,
  CATALOG_STATS,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import { ComponentCard } from "../components/component-card"
import { ComponentPreview } from "../components/component-preview"
import { ShowcaseShell } from "../components/showcase-shell"
import { useBookmarks } from "../lib/bookmarks"
import {
  formatRegistryAddCommand,
  PACKAGE_MANAGERS,
  type PackageManager,
} from "../lib/cli-command"
import { buildPageMeta } from "../lib/seo"
import {
  normalizePackageManager,
  PM_STORAGE_KEY,
} from "../lib/style-preference"

export const CURATED_LANDING_SLUGS: readonly string[] = [
  "responsive-dialog",
  "navbar",
  "hybrid-tooltip",
  "responsive-time-picker",
  "responsive-faceted-filter",
  "responsive-command-dialog",
]

const ARCHITECTURE_PILLARS: ReadonlyArray<{
  readonly title: string
  readonly description: string
}> = [
  {
    title: "Resolution Cascade",
    description:
      "Configure per-Breakpoint maps once. Ascending tiers inherit upward while switching Surface resets cleanly to its own default Edge Direction.",
  },
  {
    title: "5 Base UI Styles Live",
    description:
      "Wraps your unmodified host primitives—automatically inheriting Nova, Vega, Maia, Lyra, or Mira geometry, density, and RTL close controls.",
  },
  {
    title: "Agent & LLM Ready",
    description:
      "Every page exports clean static Markdown (.md), llms.txt, and one-click Claude, ChatGPT, Cursor, v0, and MCP handoff.",
  },
]

const pmListeners = new Set<() => void>()

function subscribePackageManager(listener: () => void): () => void {
  pmListeners.add(listener)
  if (typeof window === "undefined") {
    return () => {
      pmListeners.delete(listener)
    }
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === PM_STORAGE_KEY) {
      listener()
    }
  }
  window.addEventListener("storage", handleStorage)
  return () => {
    pmListeners.delete(listener)
    window.removeEventListener("storage", handleStorage)
  }
}

function getPackageManagerSnapshot(): PackageManager {
  if (typeof window === "undefined") {
    return "pnpm"
  }
  try {
    return (
      normalizePackageManager(window.localStorage.getItem(PM_STORAGE_KEY)) ??
      "pnpm"
    )
  } catch {
    return "pnpm"
  }
}

function getServerPackageManagerSnapshot(): PackageManager {
  return "pnpm"
}

function setPackageManagerPreference(nextPm: PackageManager): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PM_STORAGE_KEY, nextPm)
    } catch {
      // Ignore storage write errors.
    }
  }
  for (const listener of pmListeners) {
    listener()
  }
}

async function copyInstallCommand(command: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(command)
      return true
    } catch {
      // Fallback below.
    }
  }
  if (typeof document === "undefined") {
    return false
  }
  try {
    const textarea = document.createElement("textarea")
    textarea.value = command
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

export function meta({ loaderData: _loaderData }: Route.MetaArgs) {
  return buildPageMeta({
    title: "shadcn-extended — Responsive Base UI Registry",
    description: `${CATALOG_STATS.publicComponents} Base UI components for shadcn/ui that resolve cleanly between Native Surface, Drawer, and Sheet by Breakpoint and Input Capability.`,
    pathname: "/",
    pageType: "home",
  })
}

export default function HomePage() {
  const activePm = useSyncExternalStore(
    subscribePackageManager,
    getPackageManagerSnapshot,
    getServerPackageManagerSnapshot,
  )
  const [copiedCommand, setCopiedCommand] = useState<string | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { bookmarkSet, toggle: toggleBookmark } = useBookmarks()

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const installCommand = formatRegistryAddCommand("responsive-dialog", activePm)

  const curatedComponents = useMemo(
    () =>
      CURATED_LANDING_SLUGS.map((slug) =>
        CATALOG_COMPONENTS.find((entry) => entry.name === slug),
      ).filter((entry): entry is CatalogComponentEntry => entry !== undefined),
    [],
  )

  const handleCopyInstall = () => {
    void copyInstallCommand(installCommand).finally(() => {
      setCopiedCommand(installCommand)
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedCommand(null)
        copyTimerRef.current = null
      }, 1800)
    })
  }

  const isCopied = copiedCommand !== null

  return (
    <ShowcaseShell
      activeNav="home"
      mainClassName="mx-auto w-full max-w-[1280px] px-4 pt-8 pb-16 sm:px-6 sm:pt-10"
    >
      {/* Asymmetric typographic hero */}
      <section className="grid grid-cols-1 items-end gap-6 pb-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl sm:leading-[1.06]">
            One component tree.
            <br />
            Every Surface it belongs on.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            {CATALOG_STATS.publicComponents} Base UI components for{" "}
            <code className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-[13px] text-foreground">
              shadcn/ui
            </code>{" "}
            that resolve cleanly between{" "}
            <strong className="font-semibold text-foreground">
              Native Surface
            </strong>
            , <strong className="font-semibold text-foreground">Drawer</strong>,
            and <strong className="font-semibold text-foreground">Sheet</strong>{" "}
            by{" "}
            <strong className="font-semibold text-foreground">
              Breakpoint
            </strong>{" "}
            and{" "}
            <strong className="font-semibold text-foreground">
              Input Capability
            </strong>
            —wrapping your host primitives unmodified.
          </p>
        </div>

        <div className="flex flex-col items-start gap-2.5 lg:items-end">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/components"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-[transform,background-color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/90"
            >
              <span>Explore {CATALOG_STATS.publicComponents} Components</span>
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </Link>
            <Link
              to="/docs"
              className="inline-flex h-10 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground shadow-2xs transition-[transform,background-color,color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent [@media(hover:hover)_and_(pointer:fine)]:hover:text-accent-foreground"
            >
              Read Docs
            </Link>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border border-border bg-muted/40 p-1">
            <div
              role="group"
              aria-label="Package manager"
              className="inline-flex items-center gap-0.5"
            >
              {PACKAGE_MANAGERS.map((pm) => {
                const selected = activePm === pm
                return (
                  <button
                    key={pm}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPackageManagerPreference(pm)}
                    className={cn(
                      "inline-flex h-6 items-center rounded-md px-2 font-mono text-[11px] font-medium transition-[transform,background-color,color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none",
                      selected
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {pm}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={handleCopyInstall}
              aria-label={`Copy install command: ${installCommand}`}
              className="inline-flex h-7 max-w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 font-mono text-xs text-muted-foreground transition-[transform,background-color,color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground"
            >
              {isCopied ? (
                <CheckIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                />
              ) : (
                <CopyIcon aria-hidden="true" className="size-3.5 shrink-0" />
              )}
              <span className="truncate">{installCommand}</span>
            </button>
            <span role="status" aria-live="polite" className="sr-only">
              {copiedCommand ? `Copied ${copiedCommand}` : ""}
            </span>
          </div>
        </div>
      </section>

      {/* Flagship interactive simulator */}
      <section aria-label="Interactive Resolution Cascade simulator">
        <ComponentPreview
          name="landing-hero"
          title="Resolution Cascade & Input Capability"
          heightTier="md"
          inputCapabilityControl="primary"
          eager
          className="my-0"
        />
      </section>

      {/* Curated 6-card live vignette strip */}
      <section aria-labelledby="curated-vignettes-heading" className="mt-12">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="curated-vignettes-heading"
              className="text-xl font-semibold tracking-tight text-foreground"
            >
              Built for real adaptive interfaces
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Switch Base UI styles above—every card renders real styled
              primitives live.
            </p>
          </div>
          <Link
            to="/components"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground shadow-2xs transition-[transform,background-color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent"
          >
            <span>View all {CATALOG_STATS.publicComponents}</span>
            <ArrowRightIcon aria-hidden="true" className="size-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {curatedComponents.map((component) => (
            <ComponentCard
              key={component.name}
              component={component}
              headingLevel="h3"
              isBookmarked={bookmarkSet.has(component.name)}
              onToggleBookmark={toggleBookmark}
            />
          ))}
        </div>
      </section>

      {/* 3-pillar architecture summary */}
      <section
        aria-label="Architecture pillars"
        className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3"
      >
        {ARCHITECTURE_PILLARS.map((pillar) => (
          <article
            key={pillar.title}
            className="rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xs"
          >
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              {pillar.title}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {pillar.description}
            </p>
          </article>
        ))}
      </section>
    </ShowcaseShell>
  )
}
