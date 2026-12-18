import { Dialog } from "@base-ui/react/dialog"
import { Popover } from "@base-ui/react/popover"
import { cn } from "cn"
import {
  BotIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileTextIcon,
  SparklesIcon,
  TerminalIcon,
  XIcon,
} from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"

import { useCopyFeedback } from "../shared/clipboard"
import {
  buildAiHandoffLinks,
  buildMcpConfigSnippet,
  buildRegistryConfigSnippet,
} from "../lib/ai-handoff"
import { SITE_CONFIG } from "../lib/site-config"

const markdownCache = new Map<string, Promise<string>>()

function loadMarkdown(markdownPath: string): Promise<string> {
  const cached = markdownCache.get(markdownPath)
  if (cached !== undefined) {
    return cached
  }
  const request = (async () => {
    const res = await fetch(markdownPath)
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }
    return res.text()
  })().catch((error: unknown) => {
    if (markdownCache.get(markdownPath) === request) {
      markdownCache.delete(markdownPath)
    }
    throw error
  })
  markdownCache.set(markdownPath, request)
  return request
}

export interface AIHandoffMenuProps {
  readonly title: string
  readonly pathname: string
  readonly componentSlug?: string | undefined
  readonly className?: string | undefined
}

export function AIHandoffMenu({
  title,
  pathname,
  componentSlug,
  className,
}: AIHandoffMenuProps) {
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [mcpDialogOpen, setMcpDialogOpen] = useState(false)
  const [copyingState, setCopyingState] = useState<{
    readonly requestId: number
    readonly path: string
  } | null>(null)
  const [prevPathname, setPrevPathname] = useState(pathname)
  const [loadErrorPath, setLoadErrorPath] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  if (prevPathname !== pathname) {
    setPrevPathname(pathname)
    setCopyingState(null)
  }

  useIsomorphicLayoutEffect(() => {
    return () => {
      requestIdRef.current += 1
    }
  }, [pathname])

  const {
    copiedValue: copiedPagePath,
    failedValue: failedPagePath,
    attempt: pageCopyAttempt,
    copy: copyPage,
  } = useCopyFeedback()
  const { copied: copiedRegistrySnippet, copy: copyRegistrySnippet } =
    useCopyFeedback()
  const { copied: copiedMcpSnippet, copy: copyMcpSnippet } = useCopyFeedback()

  const links = useMemo(
    () =>
      buildAiHandoffLinks({
        title,
        pathname,
        componentSlug,
      }),
    [componentSlug, pathname, title],
  )

  const registrySnippet = useMemo(() => buildRegistryConfigSnippet(), [])
  const mcpSnippet = useMemo(() => buildMcpConfigSnippet(), [])

  const isCopying = copyingState?.path === links.markdownPath
  const loadFailed = loadErrorPath === links.markdownPath
  const copiedPage = !loadFailed && copiedPagePath === links.markdownPath
  const copyPageFailed = !loadFailed && failedPagePath === links.markdownPath

  const handleCopyPage = async () => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    const targetPath = links.markdownPath
    setCopyingState({ requestId, path: targetPath })
    setLoadErrorPath(null)
    try {
      const markdown = await loadMarkdown(targetPath)
      if (requestIdRef.current !== requestId) {
        return
      }
      await copyPage(markdown, targetPath)
    } catch {
      if (requestIdRef.current === requestId) {
        setLoadErrorPath(targetPath)
      }
    } finally {
      setCopyingState((current) =>
        current?.requestId === requestId ? null : current,
      )
    }
  }

  const handleCopyRegistrySnippet = () => {
    void copyRegistrySnippet(registrySnippet)
  }

  const handleCopyMcpSnippet = () => {
    void copyMcpSnippet(mcpSnippet)
  }

  return (
    <div
      data-slot="ai-handoff-control"
      className={cn("inline-flex items-center", className)}
    >
      <div className="inline-flex items-center rounded-lg border border-border bg-background shadow-2xs">
        <button
          type="button"
          onClick={() => void handleCopyPage()}
          disabled={isCopying}
          data-slot="ai-handoff-copy"
          className="inline-flex h-8 items-center gap-1.5 rounded-s-lg px-2.5 text-xs font-medium text-foreground transition-colors outline-none select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
        >
          {copiedPage ? (
            <>
              <CheckIcon
                aria-hidden="true"
                className="size-3.5 text-emerald-600 dark:text-emerald-400"
              />
              <span>Copied</span>
            </>
          ) : (
            <>
              <CopyIcon aria-hidden="true" className="size-3.5" />
              <span>Copy Page</span>
            </>
          )}
        </button>

        <span aria-hidden="true" className="h-4 w-px bg-border" />

        <Popover.Root open={popoverOpen} onOpenChange={setPopoverOpen}>
          <Popover.Trigger
            aria-label="Open AI handoff options"
            data-slot="ai-handoff-dropdown"
            className="inline-flex size-8 items-center justify-center rounded-e-lg text-muted-foreground transition-colors outline-none select-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <ChevronDownIcon aria-hidden="true" className="size-3.5" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner sideOffset={6} align="end" className="z-50">
              <Popover.Popup
                data-slot="ai-handoff-menu"
                className="w-56 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none"
              >
                <div className="flex flex-col gap-0.5">
                  <a
                    href={links.markdownPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setPopoverOpen(false)}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <FileTextIcon
                      aria-hidden="true"
                      className="size-3.5 text-muted-foreground"
                    />
                    <span>View as Markdown</span>
                    <ExternalLinkIcon
                      aria-hidden="true"
                      className="ms-auto size-3 text-muted-foreground"
                    />
                  </a>

                  <a
                    href={links.claudeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setPopoverOpen(false)}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <SparklesIcon
                      aria-hidden="true"
                      className="size-3.5 text-muted-foreground"
                    />
                    <span>Open in Claude</span>
                    <ExternalLinkIcon
                      aria-hidden="true"
                      className="ms-auto size-3 text-muted-foreground"
                    />
                  </a>

                  <a
                    href={links.chatgptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setPopoverOpen(false)}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <BotIcon
                      aria-hidden="true"
                      className="size-3.5 text-muted-foreground"
                    />
                    <span>Open in ChatGPT</span>
                    <ExternalLinkIcon
                      aria-hidden="true"
                      className="ms-auto size-3 text-muted-foreground"
                    />
                  </a>

                  <a
                    href={links.cursorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setPopoverOpen(false)}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <TerminalIcon
                      aria-hidden="true"
                      className="size-3.5 text-muted-foreground"
                    />
                    <span>Open in Cursor</span>
                    <ExternalLinkIcon
                      aria-hidden="true"
                      className="ms-auto size-3 text-muted-foreground"
                    />
                  </a>

                  <a
                    href={links.v0Url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setPopoverOpen(false)}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <SparklesIcon
                      aria-hidden="true"
                      className="size-3.5 text-muted-foreground"
                    />
                    <span>Open in v0</span>
                    <ExternalLinkIcon
                      aria-hidden="true"
                      className="ms-auto size-3 text-muted-foreground"
                    />
                  </a>

                  <div className="my-1 h-px bg-border" />

                  <button
                    type="button"
                    onClick={() => {
                      setPopoverOpen(false)
                      setMcpDialogOpen(true)
                    }}
                    className="inline-flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-xs font-medium text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <TerminalIcon
                      aria-hidden="true"
                      className="size-3.5 text-muted-foreground"
                    />
                    <span>MCP &amp; llms.txt</span>
                  </button>
                </div>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </div>

      <Dialog.Root open={mcpDialogOpen} onOpenChange={setMcpDialogOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
          <Dialog.Popup
            data-slot="ai-handoff-mcp-dialog"
            className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,34rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl outline-none"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-base font-semibold text-foreground">
                  MCP &amp; llms.txt Endpoints
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-xs text-muted-foreground">
                  Connect AI coding assistants directly to this registry and
                  static Markdown documentation.
                </Dialog.Description>
              </div>
              <Dialog.Close
                aria-label="Close MCP dialog"
                className="inline-flex size-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
              >
                <XIcon aria-hidden="true" className="size-4" />
              </Dialog.Close>
            </div>

            <div className="mt-4 flex flex-col gap-3 text-xs">
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="font-medium text-foreground">
                  Static LLM &amp; Markdown Endpoints
                </div>
                <ul className="mt-2 flex flex-col gap-1.5 font-mono text-[11px] text-muted-foreground">
                  <li>
                    <a
                      href="/llms.txt"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-foreground"
                    >
                      {SITE_CONFIG.siteUrl}/llms.txt
                    </a>
                  </li>
                  <li>
                    <a
                      href="/llms-full.txt"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-foreground"
                    >
                      {SITE_CONFIG.siteUrl}/llms-full.txt
                    </a>
                  </li>
                  <li>
                    <a
                      href={links.markdownPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-foreground"
                    >
                      {links.markdownUrl}
                    </a>
                  </li>
                </ul>
              </div>

              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-medium text-foreground">
                      Project Registry (<code>components.json</code>)
                    </span>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Add the <code>registries</code> entry to your project{" "}
                      <code>components.json</code>.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-slot="ai-handoff-copy-registry"
                    onClick={handleCopyRegistrySnippet}
                    className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    {copiedRegistrySnippet ? (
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
                        <span>Copy JSON</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto rounded-md border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                  <code>{registrySnippet}</code>
                </pre>
              </div>

              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-medium text-foreground">
                      MCP Client Config (<code>.mcp.json</code> /{" "}
                      <code>.cursor/mcp.json</code>)
                    </span>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Add <code>mcpServers</code> to your AI client MCP config
                      (keep separate from <code>components.json</code>).
                    </p>
                  </div>
                  <button
                    type="button"
                    data-slot="ai-handoff-copy-mcp"
                    onClick={handleCopyMcpSnippet}
                    className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    {copiedMcpSnippet ? (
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
                        <span>Copy JSON</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto rounded-md border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                  <code>{mcpSnippet}</code>
                </pre>
              </div>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <span role="status" aria-live="polite" className="sr-only">
        {loadFailed ? (
          "Could not load Markdown"
        ) : copyPageFailed ? (
          <span key={pageCopyAttempt}>Could not copy Markdown</span>
        ) : copiedPage ? (
          <span key={pageCopyAttempt}>
            Copied {title} Markdown to clipboard
          </span>
        ) : null}
      </span>
    </div>
  )
}
