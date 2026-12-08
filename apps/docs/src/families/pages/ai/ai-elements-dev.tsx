import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  FileCodeIcon,
  FlaskConicalIcon,
  FolderTreeIcon,
  TerminalIcon,
  XCircleIcon,
} from "lucide-react"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"

type TerminalPresetId = "t1" | "sync"

const TERMINAL_PRESETS: Readonly<
  Record<
    TerminalPresetId,
    {
      readonly label: string
      readonly command: string
      readonly duration: string
      readonly output: string
    }
  >
> = {
  t1: {
    label: "T1 gate",
    command: "pnpm docs:check:t1",
    duration: "exit 0 · 4.2s",
    output: [
      "$ pnpm --filter @shadcn-extended/docs check:t1",
      "✓ prettier --check (0 issues)",
      "✓ eslint --cache . (0 warnings, 0 errors)",
      "✓ deslop-please: ok",
      "✓ tsc --noEmit (0 errors)",
      "✓ sync:styles --check (63 primitives × 5 styles verified)",
      "✓ vitest run (11 test files, 84 passed)",
    ].join("\n"),
  },
  sync: {
    label: "Style sync",
    command: "pnpm --filter @shadcn-extended/docs sync:styles --check",
    duration: "exit 0 · 0.6s",
    output: [
      "$ node scripts/sync-styles.mjs --check",
      "Verified SHA-256 parity for 63 stock Base UI primitives.",
      "Styles verified: nova, vega, maia, lyra, mira.",
      "Drift detected: 0 files.",
    ].join("\n"),
  },
}

function isTerminalPresetId(value: unknown): value is TerminalPresetId {
  return value === "t1" || value === "sync"
}

const STACK_TRACE_OUTPUT = [
  "Error: Base UI <DropdownMenuLabel> must be rendered inside <DropdownMenuGroup> or <DropdownMenuRadioGroup>.",
  "    at MenuGroupLabel (node_modules/@base-ui/react/menu/group-label/MenuGroupLabel.js:28:15)",
  "    at DropdownMenuLabel (apps/docs/src/styled-ui/dropdown-menu.tsx:61:5)",
  "    at ModelSelectorMenu (apps/docs/src/families/pages/ai/ai-elements-chat.tsx:346:19)",
  "    at AiElementsChatSection (apps/docs/src/families/pages/ai/ai-elements-chat.tsx:284:9)",
].join("\n")

export interface TestResultCase {
  readonly id: string
  readonly name: string
  readonly status: "passed" | "failed"
  readonly duration: string
  readonly diff?: string | undefined
}

export const TEST_RESULT_CASES: readonly TestResultCase[] = [
  {
    id: "tr-1",
    name: "renders all 8 stock AI/Chat/Code primitives with #slug anchors",
    status: "passed",
    duration: "42ms",
  },
  {
    id: "tr-2",
    name: "caps Shiki languages across /families/ai to tsx, bash, and json",
    status: "passed",
    duration: "118ms",
  },
  {
    id: "tr-3",
    name: "keeps unique aria-label on every MessageScrollerViewport region",
    status: "passed",
    duration: "19ms",
  },
  {
    id: "tr-4",
    name: "keeps unique aria-label across multiple MessageScrollerViewport regions",
    status: "failed",
    duration: "7ms",
    diff: [
      "AssertionError: duplicate region landmark label detected on /families/ai",
      '- Expected: unique aria-label per MessageScrollerViewport ("Message scroller live demo" vs "AI Elements live chat conversation")',
      '+ Received: duplicate default aria-label="Messages" on 2 region landmarks',
    ].join("\n"),
  },
] as const

export type TestResultFilter = "all" | "failed"

function isTestResultFilter(value: unknown): value is TestResultFilter {
  return value === "all" || value === "failed"
}

export function filterTestCases(
  cases: readonly TestResultCase[],
  filter: TestResultFilter,
): TestResultCase[] {
  if (filter === "failed") {
    return cases.filter((entry) => entry.status === "failed")
  }
  return [...cases]
}

export interface FileTreeFileNode {
  readonly kind: "file"
  readonly name: string
  readonly path: string
  readonly summary: string
  readonly preview: string
}

export interface FileTreeFolderNode {
  readonly kind: "folder"
  readonly name: string
  readonly path: string
  readonly children: readonly FileTreeNode[]
}

export type FileTreeNode = FileTreeFolderNode | FileTreeFileNode

export const AI_FILE_TREE: readonly FileTreeNode[] = [
  {
    kind: "folder",
    name: "apps/docs/src/families/pages/ai",
    path: "apps/docs/src/families/pages/ai",
    children: [
      {
        kind: "file",
        name: "index.tsx",
        path: "apps/docs/src/families/pages/ai/index.tsx",
        summary: "Composes stock primitives + AI Elements workbench",
        preview: [
          'import { FamilySection } from "../../family-section"',
          'import { AiPrimitivesSection } from "./primitives-section"',
          'import { AiElementsChatSection } from "./ai-elements-chat"',
          'import { AiElementsAgentSection } from "./ai-elements-agent"',
          'import { AiElementsDevSection } from "./ai-elements-dev"',
        ].join("\n"),
      },
      {
        kind: "file",
        name: "primitives-section.tsx",
        path: "apps/docs/src/families/pages/ai/primitives-section.tsx",
        summary: "Dedicated live demos for all 8 stock AI primitives",
        preview: [
          'export const AI_SHIKI_LANGUAGES = ["tsx", "bash", "json"] as const',
          "export function AiPrimitivesSection() {",
          '  return <FamilySection id="stock" title="Stock shadcn/ui Components" count={8} />',
          "}",
        ].join("\n"),
      },
      {
        kind: "file",
        name: "ai-elements-chat.tsx",
        path: "apps/docs/src/families/pages/ai/ai-elements-chat.tsx",
        summary: "Interactive chat, prompt input, model selector & context",
        preview: [
          "export function AiElementsChatSection() {",
          "  // MessageScroller + InputGroup + DropdownMenu + HoverCard + Progress",
          "}",
        ].join("\n"),
      },
      {
        kind: "file",
        name: "ai-elements-agent.tsx",
        path: "apps/docs/src/families/pages/ai/ai-elements-agent.tsx",
        summary: "Reasoning, tool approvals, plan/task/queue & citations",
        preview: [
          "export function AiElementsAgentSection() {",
          "  // Trace + Item approvals + HoverCard inline citations",
          "}",
        ].join("\n"),
      },
      {
        kind: "file",
        name: "ai-elements-dev.tsx",
        path: "apps/docs/src/families/pages/ai/ai-elements-dev.tsx",
        summary: "Terminal, stack trace, test results & collapsible file tree",
        preview: [
          "export function AiElementsDevSection() {",
          "  // Trace + CodeBlock + nested Collapsible tree",
          "}",
        ].join("\n"),
      },
    ],
  },
  {
    kind: "folder",
    name: "apps/docs/tests/unit/families",
    path: "apps/docs/tests/unit/families",
    children: [
      {
        kind: "file",
        name: "ai.test.tsx",
        path: "apps/docs/tests/unit/families/ai.test.tsx",
        summary: "Unit render, Shiki cap, heading order & state tests",
        preview: [
          'describe("AI family page", () => {',
          '  it("renders all 8 stock primitives and 21 AI Elements", () => {})',
          "})",
        ].join("\n"),
      },
    ],
  },
] as const

export const INITIAL_EXPANDED_FOLDERS: readonly string[] = [
  "apps/docs/src/families/pages/ai",
  "apps/docs/tests/unit/families",
] as const

export function toggleExpandedFolder(
  expanded: readonly string[],
  folderPath: string,
): string[] {
  if (expanded.includes(folderPath)) {
    return expanded.filter((entry) => entry !== folderPath)
  }
  return [...expanded, folderPath]
}

export function findTreeFileByPath(
  nodes: readonly FileTreeNode[],
  targetPath: string,
): FileTreeFileNode | null {
  for (const node of nodes) {
    if (node.kind === "file") {
      if (node.path === targetPath) {
        return node
      }
    } else {
      const match = findTreeFileByPath(node.children, targetPath)
      if (match) {
        return match
      }
    }
  }
  return null
}

function TerminalCard() {
  const [presetId, setPresetId] = useState<TerminalPresetId>("t1")
  const preset = TERMINAL_PRESETS[presetId]

  return (
    <article
      data-ai-element="terminal"
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Terminal Output
            </h3>
            <Badge variant="outline" className="font-mono">
              terminal
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Shell command trace wrapping plain CLI output inside a copyable
            CodeBlock.
          </p>
        </div>

        <ToggleGroup
          aria-label="Terminal output preset"
          variant="outline"
          size="sm"
          spacing={0}
          value={[presetId]}
          onValueChange={(values) => {
            const next = values[0]
            if (isTerminalPresetId(next)) {
              setPresetId(next)
            }
          }}
        >
          <ToggleGroupItem value="t1">
            {TERMINAL_PRESETS.t1.label}
          </ToggleGroupItem>
          <ToggleGroupItem value="sync">
            {TERMINAL_PRESETS.sync.label}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="docs-preview-surface flex min-w-0 flex-1 flex-col bg-background/60 p-4 sm:p-5">
        <Trace>
          <TraceCollapsible defaultOpen>
            <TraceCollapsibleTrigger>
              <TraceLine>
                <TraceIcon>
                  <TerminalIcon aria-hidden="true" />
                </TraceIcon>
                <TraceTitle>Ran {preset.command}</TraceTitle>
                <TraceDescription>{preset.duration}</TraceDescription>
              </TraceLine>
            </TraceCollapsibleTrigger>
            <TraceCollapsibleContent>
              <CodeBlock size="sm">
                <CodeBlockHeader>
                  <CodeBlockTitle>Terminal</CodeBlockTitle>
                  <CodeBlockActions>
                    <CodeBlockCopyButton value={preset.output} />
                  </CodeBlockActions>
                </CodeBlockHeader>
                <CodeBlockContent wrap className="max-h-56">
                  {preset.output}
                </CodeBlockContent>
              </CodeBlock>
            </TraceCollapsibleContent>
          </TraceCollapsible>
        </Trace>
      </div>
    </article>
  )
}

function StackTraceCard() {
  return (
    <article
      data-ai-element="stack-trace"
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Stack Trace
            </h3>
            <Badge variant="outline" className="font-mono">
              stack-trace
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Error TraceLine paired with destructive CodeBlock styling for
            runtime diagnostics.
          </p>
        </div>
      </div>

      <div className="docs-preview-surface flex min-w-0 flex-1 flex-col bg-background/60 p-4 sm:p-5">
        <Trace>
          <TraceCollapsible defaultOpen>
            <TraceCollapsibleTrigger>
              <TraceLine status="error">
                <TraceIcon>
                  <AlertTriangleIcon aria-hidden="true" />
                </TraceIcon>
                <TraceTitle>Failed to open DropdownMenu popup</TraceTitle>
                <TraceDescription>1 error</TraceDescription>
              </TraceLine>
            </TraceCollapsibleTrigger>
            <TraceCollapsibleContent>
              <CodeBlock variant="destructive" size="sm">
                <CodeBlockHeader>
                  <CodeBlockTitle>Runtime Stack Trace</CodeBlockTitle>
                  <CodeBlockActions>
                    <CodeBlockCopyButton value={STACK_TRACE_OUTPUT} />
                  </CodeBlockActions>
                </CodeBlockHeader>
                <CodeBlockContent wrap className="max-h-56">
                  {STACK_TRACE_OUTPUT}
                </CodeBlockContent>
              </CodeBlock>
            </TraceCollapsibleContent>
          </TraceCollapsible>
        </Trace>
      </div>
    </article>
  )
}

function TestResultsCard() {
  const [filter, setFilter] = useState<TestResultFilter>("all")
  const visibleCases = filterTestCases(TEST_RESULT_CASES, filter)
  const passedCount = TEST_RESULT_CASES.filter(
    (entry) => entry.status === "passed",
  ).length
  const failedCount = TEST_RESULT_CASES.length - passedCount

  return (
    <article
      data-ai-element="test-results"
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Test Results
            </h3>
            <Badge variant="outline" className="font-mono">
              test-results
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Collapsible Vitest summary with expandable assertion diff on failed
            specs.
          </p>
        </div>

        <ToggleGroup
          aria-label="Filter test results"
          variant="outline"
          size="sm"
          spacing={0}
          value={[filter]}
          onValueChange={(values) => {
            const next = values[0]
            if (isTestResultFilter(next)) {
              setFilter(next)
            }
          }}
        >
          <ToggleGroupItem value="all">
            All ({TEST_RESULT_CASES.length})
          </ToggleGroupItem>
          <ToggleGroupItem value="failed">
            Failed ({failedCount})
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="docs-preview-surface flex min-w-0 flex-1 flex-col bg-background/60 p-4 sm:p-5">
        <Trace>
          <TraceCollapsible defaultOpen>
            <TraceCollapsibleTrigger>
              <TraceLine status={failedCount > 0 ? "error" : undefined}>
                <TraceIcon>
                  <FlaskConicalIcon aria-hidden="true" />
                </TraceIcon>
                <TraceTitle>Vitest · families/ai.test.tsx</TraceTitle>
                <TraceDescription>
                  {passedCount} passed · {failedCount} failed
                </TraceDescription>
              </TraceLine>
            </TraceCollapsibleTrigger>
            <TraceCollapsibleContent>
              <Trace>
                {visibleCases.map((testCase) =>
                  testCase.diff ? (
                    <TraceCollapsible key={testCase.id} defaultOpen>
                      <TraceCollapsibleTrigger>
                        <TraceLine status="error">
                          <TraceIcon>
                            <XCircleIcon aria-hidden="true" />
                          </TraceIcon>
                          <TraceTitle>{testCase.name}</TraceTitle>
                          <TraceDescription>
                            {testCase.duration}
                          </TraceDescription>
                        </TraceLine>
                      </TraceCollapsibleTrigger>
                      <TraceCollapsibleContent>
                        <CodeBlock variant="destructive" size="sm">
                          <CodeBlockContent wrap className="max-h-40">
                            {testCase.diff}
                          </CodeBlockContent>
                        </CodeBlock>
                      </TraceCollapsibleContent>
                    </TraceCollapsible>
                  ) : (
                    <TraceLine key={testCase.id}>
                      <TraceIcon>
                        <CheckCircle2Icon aria-hidden="true" />
                      </TraceIcon>
                      <TraceTitle>{testCase.name}</TraceTitle>
                      <TraceDescription>{testCase.duration}</TraceDescription>
                    </TraceLine>
                  ),
                )}
              </Trace>
            </TraceCollapsibleContent>
          </TraceCollapsible>
        </Trace>
      </div>
    </article>
  )
}

function FileTreeBranch({
  nodes,
  expandedFolders,
  selectedPath,
  onToggleFolder,
  onSelectFile,
}: {
  readonly nodes: readonly FileTreeNode[]
  readonly expandedFolders: readonly string[]
  readonly selectedPath: string
  readonly onToggleFolder: (folderPath: string) => void
  readonly onSelectFile: (filePath: string) => void
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      {nodes.map((node) => {
        if (node.kind === "folder") {
          const isOpen = expandedFolders.includes(node.path)
          return (
            <Collapsible
              key={node.path}
              open={isOpen}
              onOpenChange={() => onToggleFolder(node.path)}
            >
              <CollapsibleTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="group/folder w-full justify-start"
                  />
                }
              >
                <ChevronRightIcon
                  aria-hidden="true"
                  data-icon="inline-start"
                  className="transition-transform group-data-panel-open/folder:rotate-90"
                />
                <span className="truncate font-mono text-xs">{node.name}/</span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="ml-3 border-l border-border pl-2">
                  <FileTreeBranch
                    nodes={node.children}
                    expandedFolders={expandedFolders}
                    selectedPath={selectedPath}
                    onToggleFolder={onToggleFolder}
                    onSelectFile={onSelectFile}
                  />
                </div>
              </CollapsibleContent>
            </Collapsible>
          )
        }

        const isSelected = node.path === selectedPath
        return (
          <Button
            key={node.path}
            type="button"
            variant={isSelected ? "secondary" : "ghost"}
            size="sm"
            className="w-full justify-start"
            onClick={() => onSelectFile(node.path)}
          >
            <FileCodeIcon aria-hidden="true" data-icon="inline-start" />
            <span className="truncate font-mono text-xs">{node.name}</span>
          </Button>
        )
      })}
    </div>
  )
}

function FileTreeCard() {
  const [expandedFolders, setExpandedFolders] = useState<readonly string[]>(
    INITIAL_EXPANDED_FOLDERS,
  )
  const [selectedPath, setSelectedPath] = useState<string>(
    "apps/docs/src/families/pages/ai/primitives-section.tsx",
  )

  const selectedFile = findTreeFileByPath(AI_FILE_TREE, selectedPath)

  return (
    <article
      data-ai-element="file-tree"
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              File Tree
            </h3>
            <Badge variant="outline" className="font-mono">
              file-tree
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Interactive folder explorer composed from nested Base UI Collapsible
            panels and file selection buttons.
          </p>
        </div>

        <Badge variant="secondary">
          <FolderTreeIcon aria-hidden="true" />
          {expandedFolders.length} open
        </Badge>
      </div>

      <div className="docs-preview-surface flex min-w-0 flex-1 flex-col gap-3 bg-background/60 p-4 sm:p-5">
        <div className="rounded-lg border border-border bg-background/80 p-2">
          <FileTreeBranch
            nodes={AI_FILE_TREE}
            expandedFolders={expandedFolders}
            selectedPath={selectedPath}
            onToggleFolder={(folderPath) =>
              setExpandedFolders((prev) =>
                toggleExpandedFolder(prev, folderPath),
              )
            }
            onSelectFile={setSelectedPath}
          />
        </div>

        {selectedFile && (
          <CodeBlock size="sm">
            <CodeBlockHeader>
              <CodeBlockTitle>
                <FileCodeIcon aria-hidden="true" />
                <span>{selectedFile.name}</span>
              </CodeBlockTitle>
              <CodeBlockActions>
                <CodeBlockCopyButton value={selectedFile.preview} />
              </CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent wrap className="max-h-36">
              {selectedFile.preview}
            </CodeBlockContent>
          </CodeBlock>
        )}
      </div>
    </article>
  )
}

export function AiElementsDevSection() {
  return (
    <div
      data-ai-workbench="dev"
      className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2"
    >
      <TerminalCard />
      <StackTraceCard />
      <TestResultsCard />
      <FileTreeCard />
    </div>
  )
}
