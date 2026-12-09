import { Tabs } from "@base-ui/react/tabs"
import { cn } from "cn"
import { TypeTable } from "fumadocs-ui/components/type-table"
import defaultMdxComponents from "fumadocs-ui/mdx"
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  FileCode2Icon,
  Maximize2Icon,
  Minimize2Icon,
} from "lucide-react"
import {
  Children,
  createContext,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  use,
  useMemo,
  useState,
} from "react"

import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"

import {
  CATALOG_COMPONENTS_BY_NAME,
  CATALOG_ITEMS,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import type {
  HighlightedSourceFilePayload,
  ManualCssBlockPayload,
} from "../build/remark-expand-mdx"
import { useCopyFeedback } from "../families/clipboard"
import {
  formatPackageInstallCommand,
  formatRegistryAddCommand,
  formatRegistryCssTree,
  PACKAGE_MANAGERS,
  type PackageManager,
  type RegistryCssTree,
  type RegistryGraphItemLike,
  resolveRegistryItemDependencies,
  usePackageManager,
} from "../lib/cli-command"
import { ComponentCard } from "./component-card"
import { ComponentPreview } from "./component-preview"

function parseSourceFilesJson(
  rawJson: string | undefined,
): readonly HighlightedSourceFilePayload[] {
  if (!rawJson) {
    return []
  }
  try {
    const parsed = JSON.parse(rawJson)
    return Array.isArray(parsed)
      ? (parsed as HighlightedSourceFilePayload[])
      : []
  } catch {
    return []
  }
}

function parseNamesJson(rawJson: string | undefined): readonly string[] {
  if (!rawJson) {
    return []
  }
  try {
    const parsed = JSON.parse(rawJson)
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : []
  } catch {
    return []
  }
}

function parseCssBlocksJson(
  rawJson: string | undefined,
): readonly ManualCssBlockPayload[] {
  if (!rawJson) {
    return []
  }
  try {
    const parsed = JSON.parse(rawJson)
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed.filter(
      (item): item is ManualCssBlockPayload =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as ManualCssBlockPayload).name === "string" &&
        typeof (item as ManualCssBlockPayload).css === "string",
    )
  } catch {
    return []
  }
}

interface HighlightedSourceBlockProps {
  readonly file: HighlightedSourceFilePayload
  readonly collapsible?: boolean | undefined
  readonly defaultExpanded?: boolean | undefined
}

function HighlightedSourceBlock({
  file,
  collapsible = true,
  defaultExpanded = false,
}: HighlightedSourceBlockProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const { copied, copy } = useCopyFeedback()
  const label = file.target ?? file.path

  return (
    <div
      data-slot="source-file-block"
      className="my-4 overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 font-mono text-xs text-muted-foreground">
          <FileCode2Icon aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate">{label}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {collapsible && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
            >
              {expanded ? (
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
            onClick={() => copy(file.code)}
            aria-label={`Copy ${label}`}
            className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            {copied ? (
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
            )}
          </button>
        </div>
      </div>

      <div
        className={cn(
          "overflow-auto text-xs",
          collapsible && !expanded ? "max-h-72" : "max-h-[44rem]",
        )}
      >
        {file.highlightedHtml ? (
          <div
            className="[&_pre]:m-0 [&_pre]:overflow-x-auto [&_pre]:bg-transparent [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-xs [&_pre]:leading-relaxed"
            dangerouslySetInnerHTML={{ __html: file.highlightedHtml }}
          />
        ) : (
          <pre
            tabIndex={0}
            className="m-0 overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <code>{file.code}</code>
          </pre>
        )}
      </div>
    </div>
  )
}

export interface ComponentSourceProps {
  readonly name: string
  readonly files?: readonly HighlightedSourceFilePayload[] | undefined
  readonly filesJson?: string | undefined
}

export function ComponentSource({
  name,
  files,
  filesJson,
}: ComponentSourceProps) {
  const resolvedFiles = useMemo(
    () => files ?? parseSourceFilesJson(filesJson),
    [files, filesJson],
  )

  if (resolvedFiles.length === 0) {
    return (
      <div
        data-slot="component-source"
        data-item={name}
        className="my-4 rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground"
      >
        Source for <code>{name}</code> is embedded during MDX compilation.
      </div>
    )
  }

  return (
    <div data-slot="component-source" data-item={name} className="my-4">
      {resolvedFiles.map((file) => (
        <HighlightedSourceBlock key={file.path} file={file} />
      ))}
    </div>
  )
}

interface FetchedDependencyItem {
  readonly name: string
  readonly css?: RegistryCssTree | undefined
  readonly files: ReadonlyArray<{
    readonly path: string
    readonly target?: string | undefined
    readonly content: string
  }>
}

const fetchedDependencyCache = new Map<string, FetchedDependencyItem>()

function TransitiveDependencyDisclosure({
  depName,
}: {
  readonly depName: string
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [payload, setPayload] = useState<FetchedDependencyItem | null>(
    () => fetchedDependencyCache.get(depName) ?? null,
  )
  const { copiedValue: copiedPath, copy: copyFileContent } =
    useCopyFeedback(1600)

  const handleToggle = async () => {
    const nextOpen = !open
    setOpen(nextOpen)
    if (!nextOpen || payload !== null || loading) {
      return
    }
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(`/r/${depName}.json`)
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      const data = (await response.json()) as FetchedDependencyItem
      fetchedDependencyCache.set(depName, data)
      setPayload(data)
    } catch {
      setError(`Could not load /r/${depName}.json`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-lg border border-border bg-background">
      <button
        type="button"
        aria-expanded={open}
        data-dep-disclosure={depName}
        onClick={() => void handleToggle()}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-xs font-medium text-foreground transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
      >
        <span className="inline-flex items-center gap-2 font-mono">
          {open ? (
            <ChevronDownIcon aria-hidden="true" className="size-3.5" />
          ) : (
            <ChevronRightIcon aria-hidden="true" className="size-3.5" />
          )}
          <span>{depName}</span>
        </span>
        <span className="text-[11px] text-muted-foreground">
          {open ? "Hide source" : `Fetch /r/${depName}.json`}
        </span>
      </button>

      {open && (
        <div className="border-t border-border p-3">
          {loading && (
            <p className="text-xs text-muted-foreground">
              Fetching <code>/r/{depName}.json</code>…
            </p>
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}
          {payload && (
            <div className="flex flex-col gap-3">
              {payload.files.map((file) => {
                const label = file.target ?? file.path
                const isCopied = copiedPath === label
                return (
                  <div
                    key={file.path}
                    className="overflow-hidden rounded-lg border border-border bg-muted/20"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-2.5 py-1.5">
                      <code className="truncate font-mono text-[11px] text-muted-foreground">
                        {label}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => {
                          void copyFileContent(file.content, label)
                        }}
                        className="text-[11px]"
                      >
                        {isCopied ? (
                          <>
                            <CheckIcon
                              aria-hidden="true"
                              data-icon="inline-start"
                              className="text-emerald-600 dark:text-emerald-400"
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <CopyIcon
                              aria-hidden="true"
                              data-icon="inline-start"
                            />
                            <span>Copy</span>
                          </>
                        )}
                      </Button>
                    </div>
                    <pre
                      tabIndex={0}
                      className="m-0 max-h-64 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                    >
                      <code>{file.content}</code>
                    </pre>
                  </div>
                )
              })}
              {(() => {
                const cssText = formatRegistryCssTree(payload.css)
                if (cssText.length === 0) {
                  return null
                }
                const cssKey = `${depName}:css`
                const isCssCopied = copiedPath === cssKey
                return (
                  <div
                    data-slot="dependency-required-css"
                    className="overflow-hidden rounded-lg border border-border bg-muted/20"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-2.5 py-1.5">
                      <code className="truncate font-mono text-[11px] text-muted-foreground">
                        {depName} (required global CSS)
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => {
                          void copyFileContent(cssText, cssKey)
                        }}
                        className="text-[11px]"
                      >
                        {isCssCopied ? (
                          <>
                            <CheckIcon
                              aria-hidden="true"
                              data-icon="inline-start"
                              className="text-emerald-600 dark:text-emerald-400"
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <CopyIcon
                              aria-hidden="true"
                              data-icon="inline-start"
                            />
                            <span>Copy CSS</span>
                          </>
                        )}
                      </Button>
                    </div>
                    <pre
                      tabIndex={0}
                      className="m-0 max-h-64 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                    >
                      <code>{cssText}</code>
                    </pre>
                  </div>
                )
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export type InstallTabsProps =
  | {
      readonly name: string
      readonly package?: undefined
      readonly sourceFiles?: readonly HighlightedSourceFilePayload[] | undefined
      readonly sourceFilesJson?: string | undefined
      readonly cssBlocks?: readonly ManualCssBlockPayload[] | undefined
      readonly cssBlocksJson?: string | undefined
    }
  | {
      readonly name?: undefined
      readonly package: string
      readonly sourceFiles?: undefined
      readonly sourceFilesJson?: undefined
      readonly cssBlocks?: undefined
      readonly cssBlocksJson?: undefined
    }

function formatHostPrimitiveAddCommand(
  hostDeps: readonly string[],
  pm: PackageManager,
): string {
  const joined = hostDeps.join(" ")
  switch (pm) {
    case "pnpm":
      return `pnpm dlx shadcn@latest add ${joined}`
    case "npm":
      return `npx shadcn@latest add ${joined}`
    case "yarn":
      return `yarn dlx shadcn@latest add ${joined}`
    case "bun":
      return `bunx --bun shadcn@latest add ${joined}`
  }
}

export function InstallTabs(props: InstallTabsProps) {
  const [activeTab, setActiveTab] = useState<"cli" | "manual">("cli")
  const [activePm, setActivePm] = usePackageManager()
  const { copied: copiedCmd, copy: copyCmd } = useCopyFeedback()
  const { copied: copiedNpm, copy: copyNpm } = useCopyFeedback()
  const { copied: copiedHost, copy: copyHost } = useCopyFeedback()
  const { copiedValue: copiedCssName, copy: copyCss } = useCopyFeedback(1600)

  const itemName = props.name
  const packageName = props.package

  if (!itemName && !packageName) {
    throw new Error(
      '<InstallTabs /> requires either a "name" or "package" prop.',
    )
  }
  if (itemName && packageName) {
    throw new Error('<InstallTabs /> accepts "name" XOR "package", not both.')
  }

  const resolvedDeps = useMemo(
    () =>
      itemName
        ? resolveRegistryItemDependencies(
            itemName,
            CATALOG_ITEMS as readonly RegistryGraphItemLike[],
            CATALOG_COMPONENTS_BY_NAME,
          )
        : {
            internalDependencies: [],
            hostDependencies: [],
            npmDependencies: [],
          },
    [itemName],
  )

  const npmDeps = resolvedDeps.npmDependencies
  const hostDeps = resolvedDeps.hostDependencies
  const internalDeps = resolvedDeps.internalDependencies

  const resolvedCssBlocks = useMemo<readonly ManualCssBlockPayload[]>(() => {
    if (props.cssBlocks && props.cssBlocks.length > 0) {
      return props.cssBlocks
    }
    const fromJson = parseCssBlocksJson(props.cssBlocksJson)
    if (fromJson.length > 0) {
      return fromJson
    }
    if (!itemName) {
      return []
    }
    const itemsByName = new Map(
      (CATALOG_ITEMS as readonly RegistryGraphItemLike[]).map((entry) => [
        entry.name,
        entry,
      ]),
    )
    const blocks: ManualCssBlockPayload[] = []
    for (const candidateName of [...internalDeps, itemName]) {
      const candidate = itemsByName.get(candidateName)
      const cssText = formatRegistryCssTree(candidate?.css)
      if (cssText.length > 0) {
        blocks.push({ name: candidateName, css: cssText })
      }
    }
    return blocks
  }, [internalDeps, itemName, props.cssBlocks, props.cssBlocksJson])

  const resolvedSourceFiles = useMemo(
    () => props.sourceFiles ?? parseSourceFilesJson(props.sourceFilesJson),
    [props.sourceFiles, props.sourceFilesJson],
  )

  const cliCommand = itemName
    ? formatRegistryAddCommand(itemName, activePm)
    : formatPackageInstallCommand(packageName!, activePm)

  const npmInstallCommand =
    npmDeps.length > 0
      ? formatPackageInstallCommand(npmDeps.join(" "), activePm)
      : null

  const hostInstallCommand =
    hostDeps.length > 0
      ? formatHostPrimitiveAddCommand(hostDeps, activePm)
      : null

  return (
    <div
      data-slot="install-tabs"
      data-pm={activePm}
      className="not-prose my-6 overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
    >
      <Tabs.Root
        value={activeTab}
        onValueChange={(value) => {
          if (value === "cli" || value === "manual") {
            setActiveTab(value)
          }
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
          <Tabs.List
            aria-label="Installation method"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background p-0.5"
          >
            <Tabs.Tab
              value="cli"
              className="inline-flex h-7 items-center rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 data-[active]:bg-muted data-[active]:text-foreground data-[active]:shadow-2xs"
            >
              CLI
            </Tabs.Tab>
            <Tabs.Tab
              value="manual"
              className="inline-flex h-7 items-center rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 data-[active]:bg-muted data-[active]:text-foreground data-[active]:shadow-2xs"
            >
              Manual
            </Tabs.Tab>
          </Tabs.List>

          <div
            role="group"
            aria-label="Package manager"
            className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
          >
            {PACKAGE_MANAGERS.map((pm) => {
              const selected = activePm === pm
              return (
                <button
                  key={pm}
                  type="button"
                  aria-pressed={selected}
                  data-pm-option={pm}
                  onClick={() => setActivePm(pm)}
                  className={cn(
                    "inline-flex h-6 items-center rounded-md px-2 font-mono text-[11px] font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60",
                    selected
                      ? "bg-muted text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {pm}
                </button>
              )
            })}
          </div>
        </div>

        <Tabs.Panel value="cli" className="p-4">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/25 px-3 py-2.5">
            <pre
              tabIndex={0}
              className="m-0 min-w-0 flex-1 overflow-x-auto font-mono text-xs text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
            >
              <code>{cliCommand}</code>
            </pre>
            <button
              type="button"
              onClick={() => copyCmd(cliCommand)}
              aria-label={`Copy command: ${cliCommand}`}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
            >
              {copiedCmd ? (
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
              )}
            </button>
          </div>

          {itemName && (npmDeps.length > 0 || hostDeps.length > 0) && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              {hostDeps.length > 0 && (
                <span>
                  Host primitives:{" "}
                  {hostDeps.map((dep, idx) => (
                    <span key={dep}>
                      {idx > 0 ? ", " : ""}
                      <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
                        {dep}
                      </code>
                    </span>
                  ))}
                </span>
              )}
              {npmDeps.length > 0 && (
                <span>
                  npm packages:{" "}
                  {npmDeps.map((dep, idx) => (
                    <span key={dep}>
                      {idx > 0 ? ", " : ""}
                      <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
                        {dep}
                      </code>
                    </span>
                  ))}
                </span>
              )}
            </div>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="manual" className="p-4">
          {packageName ? (
            <div className="flex flex-col gap-2 text-xs text-muted-foreground">
              <p>
                Install{" "}
                <code className="font-mono text-foreground">{packageName}</code>{" "}
                directly and import from subpath entrypoints:
              </p>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/25 px-3 py-2.5">
                <pre
                  tabIndex={0}
                  className="m-0 min-w-0 flex-1 overflow-x-auto font-mono text-xs text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                >
                  <code>{cliCommand}</code>
                </pre>
                <button
                  type="button"
                  onClick={() => copyCmd(cliCommand)}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  {copiedCmd ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {npmInstallCommand && (
                <div>
                  <h3 className="text-xs font-semibold text-foreground">
                    1. Install npm dependencies
                  </h3>
                  <div className="mt-1.5 flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/25 px-3 py-2">
                    <pre
                      tabIndex={0}
                      className="m-0 min-w-0 flex-1 overflow-x-auto font-mono text-xs text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                    >
                      <code>{npmInstallCommand}</code>
                    </pre>
                    <button
                      type="button"
                      onClick={() => copyNpm(npmInstallCommand)}
                      className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      {copiedNpm ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              )}

              {hostInstallCommand && (
                <div>
                  <h3 className="text-xs font-semibold text-foreground">
                    {npmInstallCommand ? "2." : "1."} Ensure host Base UI
                    primitives
                  </h3>
                  <div className="mt-1.5 flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/25 px-3 py-2">
                    <pre
                      tabIndex={0}
                      className="m-0 min-w-0 flex-1 overflow-x-auto font-mono text-xs text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                    >
                      <code>{hostInstallCommand}</code>
                    </pre>
                    <button
                      type="button"
                      onClick={() => copyHost(hostInstallCommand)}
                      className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      {copiedHost ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              )}

              {resolvedSourceFiles.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-foreground">
                    Copy component source
                  </h3>
                  <div className="mt-1.5">
                    {resolvedSourceFiles.map((file) => (
                      <HighlightedSourceBlock key={file.path} file={file} />
                    ))}
                  </div>
                </div>
              )}

              {resolvedCssBlocks.length > 0 && (
                <div data-slot="install-required-css">
                  <h3 className="text-xs font-semibold text-foreground">
                    Required global CSS ({resolvedCssBlocks.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Add these rules to your global stylesheet when installing
                    manually (the CLI installs them automatically).
                  </p>
                  <div className="mt-2 flex flex-col gap-2">
                    {resolvedCssBlocks.map((block) => {
                      const isCopied = copiedCssName === block.name
                      return (
                        <div
                          key={block.name}
                          className="overflow-hidden rounded-lg border border-border bg-muted/20"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-2.5 py-1.5">
                            <code className="truncate font-mono text-[11px] text-muted-foreground">
                              {block.name} (globals.css)
                            </code>
                            <button
                              type="button"
                              onClick={() =>
                                void copyCss(block.css, block.name)
                              }
                              className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                            >
                              {isCopied ? "Copied" : "Copy CSS"}
                            </button>
                          </div>
                          <pre
                            tabIndex={0}
                            className="m-0 max-h-64 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                          >
                            <code>{block.css}</code>
                          </pre>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {internalDeps.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-foreground">
                    Shared registry foundations ({internalDeps.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Expand any shared foundation item to fetch its raw source on
                    demand.
                  </p>
                  <div className="mt-2 flex flex-col gap-2">
                    {internalDeps.map((dep) => (
                      <TransitiveDependencyDisclosure key={dep} depName={dep} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </Tabs.Panel>
      </Tabs.Root>
    </div>
  )
}

export interface MdxPageContextValue {
  readonly related?: readonly string[] | undefined
}

export const MdxPageContext = createContext<MdxPageContextValue>({})

export interface RelatedComponentsProps {
  readonly names?: readonly string[] | undefined
  readonly namesJson?: string | undefined
  readonly className?: string | undefined
}

export function RelatedComponents({
  names,
  namesJson,
  className,
}: RelatedComponentsProps) {
  const pageContext = use(MdxPageContext)
  const resolvedNames = useMemo(() => {
    if (names && names.length > 0) {
      return names
    }
    const fromJson = parseNamesJson(namesJson)
    if (fromJson.length > 0) {
      return fromJson
    }
    return pageContext.related ?? []
  }, [names, namesJson, pageContext.related])

  const entries = useMemo(
    () =>
      resolvedNames
        .map((slug) => CATALOG_COMPONENTS_BY_NAME[slug])
        .filter((entry): entry is CatalogComponentEntry => entry !== undefined),
    [resolvedNames],
  )

  if (entries.length === 0) {
    return null
  }

  return (
    <div
      data-slot="related-components"
      className={cn(
        "not-prose my-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      {entries.map((component) => (
        <ComponentCard
          key={component.name}
          component={component}
          headingLevel="h3"
        />
      ))}
    </div>
  )
}

const KEYBOARD_HEADER_RE = /^(?:key|keys|shortcut|shortcuts)$/i

const KeyboardTableContext = createContext<ReadonlySet<number>>(new Set())
const KeyboardCellContext = createContext<boolean>(false)

function extractPlainText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(extractPlainText).join("")
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    return extractPlainText(node.props.children)
  }
  return ""
}

function detectKeyboardColumns(children: ReactNode): ReadonlySet<number> {
  const cols = new Set<number>()
  const scan = (node: ReactNode) => {
    Children.forEach(node, (child) => {
      if (!isValidElement<{ readonly children?: ReactNode }>(child)) {
        return
      }
      if (child.type === "thead") {
        Children.forEach(child.props.children, (row) => {
          if (!isValidElement<{ readonly children?: ReactNode }>(row)) {
            return
          }
          let colIndex = 0
          Children.forEach(row.props.children, (cell) => {
            if (!isValidElement<{ readonly children?: ReactNode }>(cell)) {
              return
            }
            const label = extractPlainText(cell.props.children).trim()
            if (KEYBOARD_HEADER_RE.test(label)) {
              cols.add(colIndex)
            }
            colIndex += 1
          })
        })
        return
      }
      if (child.props.children) {
        scan(child.props.children)
      }
    })
  }
  scan(children)
  return cols
}

function MdxTable({ children, ...props }: ComponentProps<"table">) {
  const DefaultTable = defaultMdxComponents.table
  const keyColumns = useMemo(() => detectKeyboardColumns(children), [children])

  return (
    <KeyboardTableContext value={keyColumns}>
      <DefaultTable {...props}>{children}</DefaultTable>
    </KeyboardTableContext>
  )
}

function MdxTr({ children, ...props }: ComponentProps<"tr">) {
  const keyColumns = use(KeyboardTableContext)
  if (keyColumns.size === 0) {
    return <tr {...props}>{children}</tr>
  }

  const childArray = Children.toArray(children)
  const mapped: ReactNode[] = []
  let elementIndex = 0

  for (const child of childArray) {
    if (!isValidElement(child)) {
      mapped.push(child)
      continue
    }
    const isKeyCol = keyColumns.has(elementIndex)
    const currentIndex = elementIndex
    elementIndex += 1
    if (!isKeyCol) {
      mapped.push(child)
      continue
    }
    mapped.push(
      <KeyboardCellContext key={child.key ?? currentIndex} value={true}>
        {child as ReactElement}
      </KeyboardCellContext>,
    )
  }

  return <tr {...props}>{mapped}</tr>
}

function MdxCode({ className, children, ...props }: ComponentProps<"code">) {
  const isKeyCell = use(KeyboardCellContext)
  if (isKeyCell && !className?.includes("language-")) {
    return (
      <Kbd
        dir="ltr"
        className="border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground shadow-2xs [unicode-bidi:isolate]"
      >
        {children}
      </Kbd>
    )
  }

  return (
    <code className={className} {...props}>
      {children}
    </code>
  )
}

export function getMdxComponents() {
  return {
    ...defaultMdxComponents,
    table: MdxTable,
    tr: MdxTr,
    code: MdxCode,
    ComponentPreview,
    InstallTabs,
    ComponentSource,
    TypeTable,
    RelatedComponents,
  }
}
