import { Tabs } from "@base-ui/react/tabs"
import { cn } from "cn"
import { CodeBlock, Pre } from "fumadocs-ui/components/codeblock"
import { TypeTable } from "fumadocs-ui/components/type-table"
import defaultMdxComponents from "fumadocs-ui/mdx"
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  FileCode2Icon,
} from "lucide-react"
import {
  Children,
  createContext,
  isValidElement,
  type ComponentProps,
  type ReactNode,
  use,
  useMemo,
  useState,
} from "react"

import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"

import {
  CATALOG_COMPONENTS_BY_NAME,
  CATALOG_ITEMS_BY_NAME,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import {
  type HighlightedSourceFilePayload,
  type ManualCssBlockPayload,
  getOwnRecordValue,
  manualCssBlocks,
} from "../lib/catalog/installation"
import { useCopyFeedback } from "../shared/clipboard"
import { type CodeFoldSummary } from "../shared/code-folds"
import {
  loadDependencySource,
  type DependencySource,
} from "../lib/catalog/dependency-source"
import { formatRegistryAddCommand } from "../lib/cli-command"
import {
  formatPackageInstallCommand,
  formatShadcnAddCommand,
  PACKAGE_MANAGERS,
} from "../shared/package-manager"
import { usePackageManager } from "../lib/preferences"
import { ComponentCard } from "./component-card"
import { ComponentPreview } from "./component-preview"
import { CopyButtonContent, SourceCode, SourceCodeActions } from "./source-code"

function decodeList<T>(
  json: string | undefined,
  accepts: (value: unknown) => value is T,
): readonly T[] {
  if (!json) return []
  let list: unknown
  try {
    list = JSON.parse(json)
  } catch {
    return []
  }
  return Array.isArray(list) ? list.filter(accepts) : []
}

function isSourceFile(value: unknown): value is HighlightedSourceFilePayload {
  return (
    typeof value === "object" &&
    value !== null &&
    "path" in value &&
    typeof value.path === "string" &&
    "code" in value &&
    typeof value.code === "string" &&
    "highlightedHtml" in value &&
    typeof value.highlightedHtml === "string" &&
    (!("target" in value) ||
      value.target === undefined ||
      typeof value.target === "string")
  )
}

function isCssBlock(value: unknown): value is ManualCssBlockPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    typeof value.name === "string" &&
    "css" in value &&
    typeof value.css === "string"
  )
}

function isCodeFoldSummary(value: unknown): value is CodeFoldSummary {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    Number.isInteger(value.id) &&
    value.id >= 0 &&
    "label" in value &&
    typeof value.label === "string" &&
    value.label.trim().length > 0 &&
    "lineCount" in value &&
    typeof value.lineCount === "number" &&
    Number.isInteger(value.lineCount) &&
    value.lineCount > 0
  )
}

function HighlightedSourceBlock({
  file,
}: {
  readonly file: HighlightedSourceFilePayload
}) {
  const [expanded, setExpanded] = useState(false)
  const { copied, copy } = useCopyFeedback()
  const label = file.target ?? file.path

  return (
    <div
      data-slot="source-file-block"
      className="not-prose my-4 overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 font-mono text-xs text-muted-foreground">
          <FileCode2Icon aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate">{label}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <SourceCodeActions
            expansion={{ expanded, toggle: () => setExpanded((prev) => !prev) }}
            copied={copied}
            onCopy={() => copy(file.code)}
            copyLabel={`Copy ${label}`}
          />
        </div>
      </div>

      <div
        className={cn(
          "overflow-auto text-xs",
          !expanded ? "max-h-72" : "max-h-[44rem]",
        )}
      >
        <SourceCode code={file.code} highlightedHtml={file.highlightedHtml} />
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
    () => files ?? decodeList(filesJson, isSourceFile),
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

function InstallCodeBlock({
  label,
  content,
  action,
  slot,
}: {
  readonly label: string
  readonly content: string
  readonly action: ReactNode
  readonly slot?: string | undefined
}) {
  return (
    <div
      data-slot={slot}
      className="overflow-hidden rounded-lg border border-border bg-muted/20"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-2.5 py-1.5">
        <code className="truncate font-mono text-[11px] text-muted-foreground">
          {label}
        </code>
        {action}
      </div>
      <pre
        tabIndex={0}
        className="m-0 max-h-64 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
      >
        <code>{content}</code>
      </pre>
    </div>
  )
}

function TransitiveDependencyDisclosure({
  depName,
}: {
  readonly depName: string
}) {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<
    "idle" | "loading" | "error" | DependencySource
  >("idle")
  const { copiedValue, copy } = useCopyFeedback(1600)

  const handleToggle = async () => {
    setOpen(!open)
    if (open || (source !== "idle" && source !== "error")) return

    setSource("loading")
    try {
      setSource(await loadDependencySource(depName))
    } catch {
      setSource("error")
    }
  }

  function copyButton(content: string, key: string, label: string) {
    const copied = copiedValue === key
    return (
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() => void copy(content, key)}
        className="text-[11px]"
      >
        {copied ? (
          <CheckIcon
            aria-hidden="true"
            data-icon="inline-start"
            className="text-emerald-600 dark:text-emerald-400"
          />
        ) : (
          <CopyIcon aria-hidden="true" data-icon="inline-start" />
        )}
        <span>{copied ? "Copied" : label}</span>
      </Button>
    )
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
          {source === "loading" && (
            <p className="text-xs text-muted-foreground">
              Fetching <code>/r/{depName}.json</code>…
            </p>
          )}
          {source === "error" && (
            <p className="text-xs text-destructive">
              Could not load /r/{depName}.json
            </p>
          )}
          {typeof source === "object" && (
            <div className="flex flex-col gap-3">
              {source.files.map((file) => {
                const label = file.target ?? file.path
                return (
                  <InstallCodeBlock
                    key={file.path}
                    label={label}
                    content={file.content}
                    action={copyButton(file.content, label, "Copy")}
                  />
                )
              })}
              {source.css && (
                <InstallCodeBlock
                  slot="dependency-required-css"
                  label={`${depName} (required global CSS)`}
                  content={source.css}
                  action={copyButton(source.css, `${depName}:css`, "Copy CSS")}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function renderDependencyLabel(label: string, dependencies: readonly string[]) {
  if (dependencies.length === 0) return null
  return (
    <span>
      {`${label}:`}{" "}
      {dependencies.map((dep, idx) => (
        <span key={dep}>
          {idx > 0 ? ", " : ""}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
            {dep}
          </code>
        </span>
      ))}
    </span>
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

  const { item, resolvedCssBlocks } = useMemo(() => {
    const item = itemName
      ? getOwnRecordValue(CATALOG_ITEMS_BY_NAME, itemName)
      : undefined
    const supplied = props.cssBlocks?.length
      ? props.cssBlocks
      : decodeList(props.cssBlocksJson, isCssBlock)
    const resolvedCssBlocks =
      supplied.length || !item
        ? supplied
        : manualCssBlocks(
            item.name,
            item.internalDependencies,
            CATALOG_ITEMS_BY_NAME,
          )
    return { item, resolvedCssBlocks }
  }, [itemName, props.cssBlocks, props.cssBlocksJson])

  const npmDeps = item?.npmDependencies ?? []
  const hostDeps = item?.hostDependencies ?? []
  const internalDeps = item?.internalDependencies ?? []

  const resolvedSourceFiles = useMemo(
    () => props.sourceFiles ?? decodeList(props.sourceFilesJson, isSourceFile),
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
    hostDeps.length > 0 ? formatShadcnAddCommand(hostDeps, activePm) : null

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
              <CopyButtonContent copied={copiedCmd} />
            </button>
          </div>

          {itemName && (npmDeps.length > 0 || hostDeps.length > 0) && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              {renderDependencyLabel("Host primitives", hostDeps)}
              {renderDependencyLabel("npm packages", npmDeps)}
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
                    {resolvedCssBlocks.map((block) => (
                      <InstallCodeBlock
                        key={block.name}
                        label={`${block.name} (globals.css)`}
                        content={block.css}
                        action={
                          <button
                            type="button"
                            onClick={() => void copyCss(block.css, block.name)}
                            className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            {copiedCssName === block.name
                              ? "Copied"
                              : "Copy CSS"}
                          </button>
                        }
                      />
                    ))}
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
    const fromJson = decodeList(namesJson, (value) => typeof value === "string")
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

export function extractPlainText(node: ReactNode): string {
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
        {child}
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

type CodeSegment =
  | {
      readonly kind: "fold"
      readonly fold: CodeFoldSummary
      readonly nodes: ReactNode[]
    }
  | {
      readonly kind: "visible"
      readonly nodes: ReactNode[]
    }

function isEmptyLineElement(node: ReactNode): boolean {
  if (
    !isValidElement<{
      readonly className?: string
      readonly children?: ReactNode
    }>(node)
  ) {
    return false
  }
  return extractPlainText(node.props.children).length === 0
}

function getLineFoldId(node: ReactNode): number | null {
  if (!isValidElement<Record<string, unknown>>(node)) {
    return null
  }
  const raw = node.props["data-code-fold"]
  if (typeof raw !== "string" && typeof raw !== "number") {
    return null
  }
  const parsed = Number(raw)
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null
}

function partitionFoldedCodeChildren(
  codeChildren: ReactNode,
  foldsById: ReadonlyMap<number, CodeFoldSummary>,
): readonly CodeSegment[] {
  const rawNodes = Children.toArray(codeChildren)
  const segments: CodeSegment[] = []

  const pushNode = (foldId: number | null, node: ReactNode) => {
    const fold = foldId !== null ? foldsById.get(foldId) : undefined
    const last = segments[segments.length - 1]
    if (fold) {
      if (last && last.kind === "fold" && last.fold.id === fold.id) {
        last.nodes.push("\n", node)
      } else {
        segments.push({ kind: "fold", fold, nodes: [node] })
      }
      return
    }
    if (last && last.kind === "visible") {
      last.nodes.push("\n", node)
    } else {
      segments.push({ kind: "visible", nodes: [node] })
    }
  }

  for (const node of rawNodes) {
    if (typeof node === "string" && node === "\n") {
      continue
    }
    pushNode(getLineFoldId(node), node)
  }

  // Drop a single leading blank separator line immediately following a fold so
  // the visual block starts cleanly right below the fold disclosure (full copy
  // text still preserves the original blank line).
  for (let i = 1; i < segments.length; i += 1) {
    const prev = segments[i - 1]
    const curr = segments[i]
    if (
      prev?.kind === "fold" &&
      curr?.kind === "visible" &&
      curr.nodes.length >= 2 &&
      isEmptyLineElement(curr.nodes[0])
    ) {
      curr.nodes.splice(0, curr.nodes[1] === "\n" ? 2 : 1)
    }
  }

  return segments.filter((segment) => segment.nodes.length > 0)
}

function FoldedCodeCopyButton({ rawCode }: { readonly rawCode: string }) {
  const { copied, copy } = useCopyFeedback()

  return (
    <button
      type="button"
      data-slot="code-fold-copy"
      data-checked={copied || undefined}
      aria-live="polite"
      aria-label={copied ? "Copied code" : "Copy code"}
      onClick={() => void copy(rawCode)}
      className="inline-flex size-7 items-center justify-center rounded-md text-foreground/75 transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
    >
      {copied ? (
        <CheckIcon
          aria-hidden="true"
          className="size-3.5 text-emerald-600 dark:text-emerald-400"
        />
      ) : (
        <CopyIcon aria-hidden="true" className="size-3.5" />
      )}
      <span className="sr-only">{copied ? "Copied code" : "Copy code"}</span>
    </button>
  )
}

type MdxPreProps = ComponentProps<"pre"> & {
  readonly title?: string | undefined
  readonly icon?: ReactNode
  readonly allowCopy?: boolean | "true" | "false" | undefined
  readonly keepBackground?: boolean | undefined
  readonly "data-code-folds"?: string | undefined
  readonly "data-code-raw"?: string | undefined
}

function MdxPre({
  children,
  "data-code-folds": foldsJson,
  "data-code-raw": rawCodeAttr,
  ...props
}: MdxPreProps) {
  const folds = useMemo(
    () => decodeList(foldsJson, isCodeFoldSummary),
    [foldsJson],
  )

  if (folds.length === 0) {
    return (
      <CodeBlock {...props}>
        <Pre>{children}</Pre>
      </CodeBlock>
    )
  }

  const codeElement = isValidElement<{
    readonly className?: string
    readonly children?: ReactNode
  }>(children)
    ? children
    : null

  const foldsById = new Map(folds.map((fold) => [fold.id, fold]))
  const segments = codeElement
    ? partitionFoldedCodeChildren(codeElement.props.children, foldsById)
    : []

  if (segments.length === 0) {
    return (
      <CodeBlock {...props}>
        <Pre>{children}</Pre>
      </CodeBlock>
    )
  }

  const rawCode = rawCodeAttr ?? extractPlainText(children)
  const allowCopy = props.allowCopy !== false && props.allowCopy !== "false"
  const codeClassName = codeElement?.props.className

  return (
    <CodeBlock
      {...props}
      allowCopy={false}
      viewportProps={{ className: "py-0" }}
      Actions={(actionProps) => (
        <div
          {...actionProps}
          className={cn("empty:hidden", actionProps.className)}
        >
          {allowCopy ? <FoldedCodeCopyButton rawCode={rawCode} /> : null}
        </div>
      )}
    >
      {segments.map((segment, index) => {
        if (segment.kind === "fold") {
          return (
            <details
              key={`fold-${segment.fold.id}`}
              data-slot="code-fold"
              data-fold-id={segment.fold.id}
              className="group/fold border-b border-border/60 bg-muted/25 first:border-t-0 [&:not(:first-child)]:border-t"
            >
              <summary
                className={cn(
                  "flex cursor-pointer list-none items-center gap-1.5 px-4 py-2 font-mono text-xs text-foreground/80 select-none transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60 focus-visible:outline-none [&::-webkit-details-marker]:hidden",
                  !props.title && index === 0 && "pr-12",
                )}
              >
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
              <div className="border-t border-border/40 bg-background/40 py-2">
                <Pre>
                  <code className={codeClassName}>{segment.nodes}</code>
                </Pre>
              </div>
            </details>
          )
        }

        return (
          <div key={`visible-${index}`} className="py-3.5">
            <Pre>
              <code className={codeClassName}>{segment.nodes}</code>
            </Pre>
          </div>
        )
      })}
    </CodeBlock>
  )
}

export interface AsideProps {
  readonly title: string
  readonly children?: ReactNode
  readonly className?: string | undefined
}

export function Aside({ title, children, className }: AsideProps) {
  return (
    <details
      data-slot="aside"
      className={cn(
        "group/aside my-6 rounded-xl border border-border bg-muted/30 text-sm text-foreground",
        className,
      )}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 font-medium text-foreground select-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none group-open/aside:rounded-b-none group-open/aside:border-b group-open/aside:border-border/70 [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-foreground/75 transition-transform duration-150 group-open/aside:rotate-90 motion-reduce:transition-none"
        />
        <span>{title}</span>
      </summary>
      <div className="px-4 py-3 text-foreground/90 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
        {children}
      </div>
    </details>
  )
}

export function getMdxComponents() {
  return {
    ...defaultMdxComponents,
    pre: MdxPre,
    table: MdxTable,
    tr: MdxTr,
    code: MdxCode,
    Aside,
    ComponentPreview,
    InstallTabs,
    ComponentSource,
    TypeTable,
    RelatedComponents,
  }
}
