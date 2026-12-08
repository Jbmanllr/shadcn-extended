import {
  ArrowUpRightIcon,
  BotIcon,
  BrainIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  FileCodeIcon,
  FolderGit2Icon,
  GlobeIcon,
  ListTodoIcon,
  PlayIcon,
  RotateCcwIcon,
  SearchIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  ShieldXIcon,
  TerminalIcon,
  WrenchIcon,
  XIcon,
} from "lucide-react"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import { Separator } from "@/components/ui/separator"
import { Toggle } from "@/components/ui/toggle"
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

import { HighlightedCodeLines } from "./primitives-section"

export type ConfirmationDecision = "pending" | "approved" | "denied"

export interface ResolvedConfirmation {
  readonly decision: Exclude<ConfirmationDecision, "pending">
  readonly traceStatus: "error" | undefined
  readonly summary: string
}

export function resolveToolConfirmation(
  decision: Exclude<ConfirmationDecision, "pending">,
): ResolvedConfirmation {
  if (decision === "approved") {
    return {
      decision: "approved",
      traceStatus: undefined,
      summary: "Approved shell command: sync:styles --check",
    }
  }
  return {
    decision: "denied",
    traceStatus: "error",
    summary: "Denied shell command: sync:styles --check",
  }
}

export interface PlanStep {
  readonly id: string
  readonly title: string
  readonly detail: string
  readonly state: "done" | "running" | "pending"
}

export const INITIAL_PLAN_STEPS: readonly PlanStep[] = [
  {
    id: "step-1",
    title: "Verify 8 stock AI primitives",
    detail: "0.4s",
    state: "done",
  },
  {
    id: "step-2",
    title: "Compose Base UI AI Elements workbench",
    detail: "active",
    state: "running",
  },
  {
    id: "step-3",
    title: "Check WCAG AA contrast across light and dark modes",
    detail: "queued",
    state: "pending",
  },
  {
    id: "step-4",
    title: "Run docs T1 unit, lint, and deslop checks",
    detail: "queued",
    state: "pending",
  },
] as const

export function advancePlanSteps(steps: readonly PlanStep[]): PlanStep[] {
  const runningIndex = steps.findIndex((step) => step.state === "running")
  if (runningIndex >= 0) {
    return steps.map((step, index) => {
      if (index === runningIndex) {
        return { ...step, state: "done", detail: "0.8s" }
      }
      if (index === runningIndex + 1 && step.state === "pending") {
        return { ...step, state: "running", detail: "active" }
      }
      return step
    })
  }
  const firstPending = steps.findIndex((step) => step.state === "pending")
  if (firstPending < 0) {
    return [...steps]
  }
  return steps.map((step, index) =>
    index === firstPending ? { ...step, state: "done", detail: "0.6s" } : step,
  )
}

export interface QueuedAgentItem {
  readonly id: string
  readonly title: string
  readonly scope: string
}

export const INITIAL_QUEUE_ITEMS: readonly QueuedAgentItem[] = [
  {
    id: "q-1",
    title: "Verify Shiki language cap (tsx, bash, json)",
    scope: "ai/primitives-section.tsx",
  },
  {
    id: "q-2",
    title: "Audit unique region labels on /families/ai",
    scope: "tests/unit/families/ai.test.tsx",
  },
  {
    id: "q-3",
    title: "Check 390px mobile overflow across cards",
    scope: "families/pages/ai/*",
  },
] as const

export function dequeueAgentItem(
  items: readonly QueuedAgentItem[],
  id: string,
): QueuedAgentItem[] {
  return items.filter((item) => item.id !== id)
}

const CHAIN_JSON_SNIPPET = [
  "{",
  '  "base": "@base-ui/react",',
  '  "forbidden": ["@radix-ui/*", "cmdk", "motion"],',
  '  "shikiLangs": ["tsx", "bash", "json"]',
  "}",
].join("\n")

const TOOL_CHECK_OUTPUT = [
  "registry:check passed (30 extended, 63 stock Base UI primitives).",
  "Zero forbidden dependencies detected in package manifests or source.",
].join("\n")

const TASK_EDITED_FILES = [
  { file: "families/pages/ai/primitives-section.tsx", stat: "+92 -0" },
  { file: "families/pages/ai/ai-elements-chat.tsx", stat: "+64 -0" },
  { file: "families/pages/ai/ai-elements-agent.tsx", stat: "+58 -0" },
] as const

const AGENT_SOURCES = [
  {
    id: "1",
    title: "shadcn/ui Base UI Chat & Trace",
    domain: "ui.shadcn.com",
    href: "https://ui.shadcn.com/docs/components/base/trace",
    excerpt:
      "Compose reasoning, tool calls, plans, and sources as TraceLine items inside a single Trace run.",
  },
  {
    id: "2",
    title: "Base UI Preview Card Primitive",
    domain: "base-ui.com",
    href: "https://base-ui.com/react/components/preview-card",
    excerpt:
      "Accessible hover-activated preview card for inline citations and token budget summaries.",
  },
  {
    id: "3",
    title: "shadcn/ui Base UI Code Block",
    domain: "ui.shadcn.com",
    href: "https://ui.shadcn.com/docs/components/base/code-block",
    excerpt:
      "Dual-theme syntax highlighting with line numbers, diff variants, and clipboard copy controls.",
  },
] as const

function ReasoningAndChainCard() {
  const [isStreamingReasoning, setIsStreamingReasoning] = useState(false)

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Reasoning &amp; Chain of Thought
            </h3>
            <Badge variant="outline" className="font-mono">
              reasoning
            </Badge>
            <Badge variant="outline" className="font-mono">
              chain-of-thought
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Collapsible thinking disclosure paired with multi-step retrieval
            badges and structured constraint output.
          </p>
        </div>

        <Toggle
          variant="outline"
          size="sm"
          pressed={isStreamingReasoning}
          onPressedChange={setIsStreamingReasoning}
        >
          {isStreamingReasoning ? "Streaming" : "Preview thinking"}
        </Toggle>
      </div>

      <div className="docs-preview-surface flex min-w-0 flex-1 flex-col gap-4 bg-background/60 p-4 sm:p-5">
        <div data-ai-element="reasoning" className="flex flex-col gap-2">
          <h4 className="font-mono text-xs font-medium text-muted-foreground">
            reasoning
          </h4>
          <Trace>
            <TraceCollapsible defaultOpen>
              <TraceCollapsibleTrigger>
                <TraceLine
                  status={isStreamingReasoning ? "running" : undefined}
                >
                  <TraceIcon>
                    <BrainIcon aria-hidden="true" />
                  </TraceIcon>
                  <TraceTitle>
                    {isStreamingReasoning ? "Thinking" : "Thought"}
                  </TraceTitle>
                  <TraceDescription>
                    {isStreamingReasoning ? "streaming" : "2.1s"}
                  </TraceDescription>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                Checked installed stock components so every AI Elements pattern
                composes directly from Trace, Item, HoverCard, DropdownMenu, and
                CodeBlock without external SDK state wrappers.
              </TraceCollapsibleContent>
            </TraceCollapsible>
          </Trace>
        </div>

        <Separator />

        <div data-ai-element="chain-of-thought" className="flex flex-col gap-2">
          <h4 className="font-mono text-xs font-medium text-muted-foreground">
            chain-of-thought
          </h4>
          <Trace>
            <TraceLine>
              <TraceIcon>
                <SearchIcon aria-hidden="true" />
              </TraceIcon>
              <TraceTitle>Scanned Base UI constraints</TraceTitle>
              <TraceDescription>3 rules</TraceDescription>
            </TraceLine>

            <div className="flex flex-wrap items-center gap-1.5 pl-6">
              <Badge variant="secondary">Base UI 1.9</Badge>
              <Badge variant="outline">render prop</Badge>
              <Badge variant="outline">WCAG AA contrast</Badge>
            </div>

            <TraceCollapsible defaultOpen>
              <TraceCollapsibleTrigger>
                <TraceLine>
                  <TraceIcon>
                    <FileCodeIcon aria-hidden="true" />
                  </TraceIcon>
                  <TraceTitle>Validated guardrails manifest</TraceTitle>
                  <TraceDescription>JSON</TraceDescription>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                <CodeBlock size="sm">
                  <CodeBlockContent wrap className="max-h-40">
                    <HighlightedCodeLines
                      code={CHAIN_JSON_SNIPPET}
                      language="json"
                    />
                  </CodeBlockContent>
                </CodeBlock>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          </Trace>
        </div>
      </div>
    </article>
  )
}

function ToolAndConfirmationCard() {
  const [decision, setDecision] = useState<ConfirmationDecision>("pending")

  const resolved =
    decision === "pending" ? null : resolveToolConfirmation(decision)

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Tool Calls &amp; Confirmation Approval
            </h3>
            <Badge variant="outline" className="font-mono">
              tool
            </Badge>
            <Badge variant="outline" className="font-mono">
              confirmation
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Completed tool rows expand to CodeBlock output; pending approvals
            pause outside Trace inside an Item prompt.
          </p>
        </div>

        {decision !== "pending" && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setDecision("pending")}
          >
            <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
            Reset
          </Button>
        )}
      </div>

      <div className="docs-preview-surface flex min-w-0 flex-1 flex-col gap-4 bg-background/60 p-4 sm:p-5">
        <div data-ai-element="tool" className="flex flex-col gap-2">
          <h4 className="font-mono text-xs font-medium text-muted-foreground">
            tool
          </h4>
          <Trace>
            <TraceCollapsible defaultOpen>
              <TraceCollapsibleTrigger>
                <TraceLine>
                  <TraceIcon>
                    <WrenchIcon aria-hidden="true" />
                  </TraceIcon>
                  <TraceTitle>Ran pnpm registry:check</TraceTitle>
                  <TraceDescription>184ms</TraceDescription>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                <CodeBlock size="sm">
                  <CodeBlockContent wrap className="max-h-36">
                    {TOOL_CHECK_OUTPUT}
                  </CodeBlockContent>
                </CodeBlock>
              </TraceCollapsibleContent>
            </TraceCollapsible>

            <TraceLine status="running">
              <TraceIcon>
                <TerminalIcon aria-hidden="true" />
              </TraceIcon>
              <TraceTitle>Running style-sync verification</TraceTitle>
              <TraceDescription>live</TraceDescription>
            </TraceLine>
          </Trace>
        </div>

        <Separator />

        <div data-ai-element="confirmation" className="flex flex-col gap-2">
          <h4 className="font-mono text-xs font-medium text-muted-foreground">
            confirmation
          </h4>
          {resolved === null ? (
            <Item variant="outline" size="sm">
              <ItemMedia variant="icon">
                <ShieldAlertIcon aria-hidden="true" />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>Approve command execution</ItemTitle>
                <ItemDescription>
                  <code>
                    pnpm --filter @shadcn-extended/docs sync:styles --check
                  </code>
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDecision("denied")}
                >
                  Deny
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => setDecision("approved")}
                >
                  Approve
                </Button>
              </ItemActions>
            </Item>
          ) : (
            <Trace>
              <TraceLine status={resolved.traceStatus}>
                <TraceIcon>
                  {resolved.decision === "approved" ? (
                    <ShieldCheckIcon aria-hidden="true" />
                  ) : (
                    <ShieldXIcon aria-hidden="true" />
                  )}
                </TraceIcon>
                <TraceTitle>{resolved.summary}</TraceTitle>
                <TraceDescription>{resolved.decision}</TraceDescription>
              </TraceLine>
            </Trace>
          )}
        </div>
      </div>
    </article>
  )
}

function PlanTaskQueueCard() {
  const [steps, setSteps] = useState<readonly PlanStep[]>(INITIAL_PLAN_STEPS)
  const [queue, setQueue] =
    useState<readonly QueuedAgentItem[]>(INITIAL_QUEUE_ITEMS)
  const [lastDispatched, setLastDispatched] = useState<string | null>(null)

  const completedSteps = steps.filter((step) => step.state === "done").length
  const allComplete = completedSteps === steps.length

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Plan, Task &amp; Queue
            </h3>
            <Badge variant="outline" className="font-mono">
              plan
            </Badge>
            <Badge variant="outline" className="font-mono">
              task
            </Badge>
            <Badge variant="outline" className="font-mono">
              queue
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Nested Trace runs track multi-step plans and file tasks alongside an
            interactive follow-up queue.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={allComplete}
            onClick={() => setSteps((prev) => advancePlanSteps(prev))}
          >
            <PlayIcon aria-hidden="true" data-icon="inline-start" />
            Advance step
          </Button>
          {completedSteps > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setSteps(INITIAL_PLAN_STEPS)}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      <div className="docs-preview-surface flex min-w-0 flex-1 flex-col gap-4 bg-background/60 p-4 sm:p-5">
        <div data-ai-element="plan" className="flex flex-col gap-2">
          <h4 className="font-mono text-xs font-medium text-muted-foreground">
            plan
          </h4>
          <Trace>
            <TraceCollapsible defaultOpen>
              <TraceCollapsibleTrigger>
                <TraceLine status={allComplete ? undefined : "running"}>
                  <TraceIcon>
                    <ListTodoIcon aria-hidden="true" />
                  </TraceIcon>
                  <TraceTitle>Execution plan</TraceTitle>
                  <TraceDescription>
                    {completedSteps}/{steps.length} done
                  </TraceDescription>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                <Trace>
                  {steps.map((step) => (
                    <TraceLine
                      key={step.id}
                      status={step.state === "done" ? undefined : step.state}
                    >
                      <TraceIcon>
                        {step.state === "done" ? (
                          <CheckCircle2Icon aria-hidden="true" />
                        ) : (
                          <CircleDashedIcon aria-hidden="true" />
                        )}
                      </TraceIcon>
                      <TraceTitle>{step.title}</TraceTitle>
                      <TraceDescription>{step.detail}</TraceDescription>
                    </TraceLine>
                  ))}
                </Trace>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          </Trace>
        </div>

        <Separator />

        <div data-ai-element="task" className="flex flex-col gap-2">
          <h4 className="font-mono text-xs font-medium text-muted-foreground">
            task
          </h4>
          <Trace>
            <TraceCollapsible defaultOpen>
              <TraceCollapsibleTrigger>
                <TraceLine>
                  <TraceIcon>
                    <FolderGit2Icon aria-hidden="true" />
                  </TraceIcon>
                  <TraceTitle>Updated AI family showcase modules</TraceTitle>
                  <TraceDescription>3 files · +214</TraceDescription>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                <Trace>
                  {TASK_EDITED_FILES.map((entry) => (
                    <TraceLine key={entry.file}>
                      <TraceIcon>
                        <FileCodeIcon aria-hidden="true" />
                      </TraceIcon>
                      <TraceTitle>{entry.file}</TraceTitle>
                      <TraceDescription>{entry.stat}</TraceDescription>
                    </TraceLine>
                  ))}
                </Trace>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          </Trace>
        </div>

        <Separator />

        <div data-ai-element="queue" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-mono text-xs font-medium text-muted-foreground">
              queue ({queue.length} pending)
            </h4>
            {queue.length < INITIAL_QUEUE_ITEMS.length && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => {
                  setQueue(INITIAL_QUEUE_ITEMS)
                  setLastDispatched(null)
                }}
              >
                <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
                Restore queue
              </Button>
            )}
          </div>

          {queue.length > 0 ? (
            <ItemGroup>
              {queue.map((item, index) => (
                <Item key={item.id} role="listitem" variant="outline" size="xs">
                  <ItemMedia>
                    <Badge variant="secondary">{index + 1}</Badge>
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{item.title}</ItemTitle>
                    <ItemDescription>{item.scope}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setLastDispatched(item.title)
                        setQueue((prev) => dequeueAgentItem(prev, item.id))
                      }}
                    >
                      Run
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Remove ${item.title} from queue`}
                      onClick={() =>
                        setQueue((prev) => dequeueAgentItem(prev, item.id))
                      }
                    >
                      <XIcon aria-hidden="true" />
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <Marker variant="default">
              <MarkerIcon>
                <CheckCircle2Icon aria-hidden="true" />
              </MarkerIcon>
              <MarkerContent>
                Queue drained
                {lastDispatched ? ` · Last run: ${lastDispatched}` : ""}
              </MarkerContent>
            </Marker>
          )}
        </div>
      </div>
    </article>
  )
}

function SubagentSourcesCitationCard() {
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Subagent, Sources &amp; Inline Citations
            </h3>
            <Badge variant="outline" className="font-mono">
              subagent
            </Badge>
            <Badge variant="outline" className="font-mono">
              sources
            </Badge>
            <Badge variant="outline" className="font-mono">
              inline-citation
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Delegated subagent traces, external source link runs, and hoverable
            inline citation buttons.
          </p>
        </div>
      </div>

      <div className="docs-preview-surface flex min-w-0 flex-1 flex-col gap-4 bg-background/60 p-4 sm:p-5">
        <div data-ai-element="subagent" className="flex flex-col gap-2">
          <h4 className="font-mono text-xs font-medium text-muted-foreground">
            subagent
          </h4>
          <Trace>
            <TraceCollapsible defaultOpen>
              <TraceCollapsibleTrigger>
                <TraceLine>
                  <TraceIcon>
                    <BotIcon aria-hidden="true" />
                  </TraceIcon>
                  <TraceTitle>Subagent · Accessibility Auditor</TraceTitle>
                  <TraceDescription>3 checks · 1.4s</TraceDescription>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                <Trace>
                  <TraceLine>
                    <TraceIcon>
                      <CheckCircle2Icon aria-hidden="true" />
                    </TraceIcon>
                    <TraceTitle>Heading order h1 → h2 → h3 → h4</TraceTitle>
                    <TraceDescription>pass</TraceDescription>
                  </TraceLine>
                  <TraceLine>
                    <TraceIcon>
                      <CheckCircle2Icon aria-hidden="true" />
                    </TraceIcon>
                    <TraceTitle>Unique region &amp; nav labels</TraceTitle>
                    <TraceDescription>pass</TraceDescription>
                  </TraceLine>
                  <TraceLine>
                    <TraceIcon>
                      <CheckCircle2Icon aria-hidden="true" />
                    </TraceIcon>
                    <TraceTitle>Light &amp; dark Shiki AA contrast</TraceTitle>
                    <TraceDescription>pass</TraceDescription>
                  </TraceLine>
                </Trace>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          </Trace>
        </div>

        <Separator />

        <div data-ai-element="sources" className="flex flex-col gap-2">
          <h4 className="font-mono text-xs font-medium text-muted-foreground">
            sources
          </h4>
          <Trace>
            <TraceCollapsible defaultOpen>
              <TraceCollapsibleTrigger>
                <TraceLine>
                  <TraceIcon>
                    <GlobeIcon aria-hidden="true" />
                  </TraceIcon>
                  <TraceTitle>Used {AGENT_SOURCES.length} sources</TraceTitle>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                <Trace>
                  {AGENT_SOURCES.map((source) => (
                    <a
                      key={source.href}
                      href={source.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <TraceLine>
                        <TraceIcon>
                          <GlobeIcon aria-hidden="true" />
                        </TraceIcon>
                        <TraceTitle>
                          {source.title}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </TraceTitle>
                        <TraceIcon>
                          <ArrowUpRightIcon aria-hidden="true" />
                        </TraceIcon>
                      </TraceLine>
                    </a>
                  ))}
                </Trace>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          </Trace>
        </div>

        <Separator />

        <div data-ai-element="inline-citation" className="flex flex-col gap-2">
          <h4 className="font-mono text-xs font-medium text-muted-foreground">
            inline-citation
          </h4>
          <p className="text-sm leading-relaxed text-foreground">
            Assistant activity runs belong in a single <code>Trace</code>{" "}
            container{" "}
            <HoverCard>
              <HoverCardTrigger
                delay={120}
                render={
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    aria-label="Citation 1: shadcn/ui Base UI Chat & Trace"
                  />
                }
              >
                1
              </HoverCardTrigger>
              <HoverCardContent className="w-72">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {AGENT_SOURCES[0].title}
                    </span>
                    <Badge variant="outline">{AGENT_SOURCES[0].domain}</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {AGENT_SOURCES[0].excerpt}
                  </p>
                  <a
                    href={AGENT_SOURCES[0].href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-4"
                  >
                    <span>Open docs</span>
                    <ArrowUpRightIcon aria-hidden="true" className="size-3" />
                  </a>
                </div>
              </HoverCardContent>
            </HoverCard>{" "}
            while hover-triggered citations compose Base UI{" "}
            <code>PreviewCard</code>{" "}
            <HoverCard>
              <HoverCardTrigger
                delay={120}
                render={
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    aria-label="Citation 2: Base UI Preview Card Primitive"
                  />
                }
              >
                2
              </HoverCardTrigger>
              <HoverCardContent className="w-72">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {AGENT_SOURCES[1].title}
                    </span>
                    <Badge variant="outline">{AGENT_SOURCES[1].domain}</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {AGENT_SOURCES[1].excerpt}
                  </p>
                  <a
                    href={AGENT_SOURCES[1].href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-4"
                  >
                    <span>Open docs</span>
                    <ArrowUpRightIcon aria-hidden="true" className="size-3" />
                  </a>
                </div>
              </HoverCardContent>
            </HoverCard>{" "}
            with zero third-party citation libraries.
          </p>
        </div>
      </div>
    </article>
  )
}

export function AiElementsAgentSection() {
  return (
    <div
      data-ai-workbench="agent"
      className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2"
    >
      <ReasoningAndChainCard />
      <ToolAndConfirmationCard />
      <PlanTaskQueueCard />
      <SubagentSourcesCitationCard />
    </div>
  )
}
