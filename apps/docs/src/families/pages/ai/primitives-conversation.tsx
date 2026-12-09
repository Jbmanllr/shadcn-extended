import {
  ArrowUpIcon,
  BrainIcon,
  CheckCircle2Icon,
  CheckIcon,
  CopyIcon,
  FileCodeIcon,
  PlusIcon,
  RadioIcon,
  RotateCcwIcon,
  SquareIcon,
  TerminalIcon,
  ThumbsUpIcon,
  WrenchIcon,
} from "lucide-react"
import { useEffect, useState } from "react"

import { useCopyFeedback } from "../../clipboard"

import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
} from "@/components/ui/message-scroller"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire"
import { Toggle } from "@/components/ui/toggle"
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

const ASSISTANT_MESSAGE_TEXT =
  "Split the showcase into focused primitive and AI Elements modules under families/pages/ai/ so every file stays well within structural limits."

export function MessageDemo() {
  const [helpful, setHelpful] = useState(false)
  const { copied, copy } = useCopyFeedback()

  return (
    <MessageGroup className="w-full">
      <Message align="end">
        <MessageAvatar>
          <Avatar size="sm">
            <AvatarFallback className="text-foreground/80">JB</AvatarFallback>
          </Avatar>
        </MessageAvatar>
        <MessageContent>
          <MessageHeader>You</MessageHeader>
          <Bubble variant="default" align="end">
            <BubbleContent>
              Share the synced AI family module layout with attachments.
            </BubbleContent>
          </Bubble>
          <MessageFooter>14:21</MessageFooter>
        </MessageContent>
      </Message>

      <Message align="start">
        <MessageAvatar>
          <Avatar size="sm">
            <AvatarFallback className="text-foreground/80">AI</AvatarFallback>
          </Avatar>
        </MessageAvatar>
        <MessageContent>
          <MessageHeader>Assistant</MessageHeader>
          <Bubble variant="muted" align="start">
            <BubbleContent>
              Split the showcase into focused primitive and AI Elements modules
              under <code>families/pages/ai/</code> so every file stays well
              within structural limits.
            </BubbleContent>
          </Bubble>
          <Attachment size="sm" state="done">
            <AttachmentMedia variant="icon">
              <FileCodeIcon aria-hidden="true" />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>primitives-section.tsx</AttachmentTitle>
              <AttachmentDescription>TSX · 8 primitives</AttachmentDescription>
            </AttachmentContent>
          </Attachment>
          <MessageFooter className="gap-2">
            <span>14:21</span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                void copy(ASSISTANT_MESSAGE_TEXT)
              }}
            >
              {copied ? (
                <CheckIcon aria-hidden="true" data-icon="inline-start" />
              ) : (
                <CopyIcon aria-hidden="true" data-icon="inline-start" />
              )}
              {copied ? "Copied" : "Copy"}
            </Button>
            <Toggle
              size="sm"
              variant="outline"
              pressed={helpful}
              onPressedChange={setHelpful}
            >
              <ThumbsUpIcon aria-hidden="true" />
              {helpful ? "Helpful" : "Rate"}
              <span className="sr-only"> response</span>
            </Toggle>
          </MessageFooter>
        </MessageContent>
      </Message>
    </MessageGroup>
  )
}

export interface ScrollerDemoMessage {
  readonly id: string
  readonly role: "user" | "assistant"
  readonly text: string
}

export const INITIAL_SCROLLER_MESSAGES: readonly ScrollerDemoMessage[] = [
  {
    id: "sc-1",
    role: "user",
    text: "How does MessageScroller handle streaming replies without janky scroll jumps?",
  },
  {
    id: "sc-2",
    role: "assistant",
    text: "MessageScrollerProvider with autoScroll follows token growth at the bottom edge and yields immediately as soon as you scroll upward.",
  },
  {
    id: "sc-3",
    role: "user",
    text: "What keeps the jump-to-latest button in sync?",
  },
  {
    id: "sc-4",
    role: "assistant",
    text: "MessageScrollerButton subscribes to internal scroll edge state and reveals itself automatically whenever newer turns sit below the viewport.",
  },
]

const EXTRA_SCROLLER_TURNS: readonly ScrollerDemoMessage[] = [
  {
    id: "sc-extra-1",
    role: "user",
    text: "Append another turn to verify live edge tracking.",
  },
  {
    id: "sc-extra-2",
    role: "assistant",
    text: "New turn anchored cleanly. Scroll up to reveal the jump-to-latest MessageScrollerButton.",
  },
  {
    id: "sc-extra-3",
    role: "user",
    text: "Does it preserve scroll position when older messages load?",
  },
  {
    id: "sc-extra-4",
    role: "assistant",
    text: "Yes. MessageScrollerViewport enables preserveScrollOnPrepend by default.",
  },
]

const STREAMING_CHUNKS = [
  "Streaming Base UI tokens… ",
  "measuring viewport height, ",
  "anchoring the user turn, ",
  "and pinning the bottom edge while tokens arrive.",
] as const

export function appendScrollerDemoMessage(
  messages: readonly ScrollerDemoMessage[],
): ScrollerDemoMessage[] {
  const index =
    (messages.length - INITIAL_SCROLLER_MESSAGES.length) %
    EXTRA_SCROLLER_TURNS.length
  const template = EXTRA_SCROLLER_TURNS[Math.max(0, index)]!
  const nextNumber = messages.length + 1
  return [
    ...messages,
    {
      id: `sc-turn-${nextNumber}`,
      role: template.role,
      text: template.text,
    },
  ]
}

function ScrollerToolbar({
  messageCount,
  isStreaming,
  onAddMessage,
  onToggleStream,
}: {
  readonly messageCount: number
  readonly isStreaming: boolean
  readonly onAddMessage: () => void
  readonly onToggleStream: () => void
}) {
  const { scrollToStart } = useMessageScroller()

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={onAddMessage}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          Add message
        </Button>
        <Button
          type="button"
          variant={isStreaming ? "secondary" : "outline"}
          size="xs"
          onClick={onToggleStream}
        >
          {isStreaming ? (
            <SquareIcon aria-hidden="true" data-icon="inline-start" />
          ) : (
            <RadioIcon aria-hidden="true" data-icon="inline-start" />
          )}
          {isStreaming ? "Stop stream" : "Simulate stream"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => scrollToStart({ behavior: "smooth" })}
        >
          <ArrowUpIcon aria-hidden="true" data-icon="inline-start" />
          Scroll to top
        </Button>
      </div>
      <Badge variant="secondary">{messageCount} turns</Badge>
    </div>
  )
}

export function MessageScrollerDemo() {
  const [messages, setMessages] = useState<readonly ScrollerDemoMessage[]>(
    INITIAL_SCROLLER_MESSAGES,
  )
  const [streamingId, setStreamingId] = useState<string | null>(null)

  useEffect(() => {
    if (streamingId === null) {
      return
    }
    let chunkIndex = 1

    const interval = setInterval(() => {
      const nextChunk = STREAMING_CHUNKS[chunkIndex]
      if (!nextChunk) {
        clearInterval(interval)
        setStreamingId(null)
        return
      }
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === streamingId ? { ...msg, text: msg.text + nextChunk } : msg,
        ),
      )
      chunkIndex += 1
    }, 240)

    return () => clearInterval(interval)
  }, [streamingId])

  const handleToggleStream = () => {
    if (streamingId !== null) {
      setStreamingId(null)
      return
    }
    const nextId = `sc-stream-${messages.length + 1}`
    setMessages((prev) => [
      ...prev,
      { id: nextId, role: "assistant", text: STREAMING_CHUNKS[0] },
    ])
    setStreamingId(nextId)
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <MessageScrollerProvider autoScroll defaultScrollPosition="end">
        <ScrollerToolbar
          messageCount={messages.length}
          isStreaming={streamingId !== null}
          onAddMessage={() =>
            setMessages((prev) => appendScrollerDemoMessage(prev))
          }
          onToggleStream={handleToggleStream}
        />

        <div className="relative h-64 w-full min-w-0 overflow-hidden rounded-lg border border-border bg-background/80 p-3">
          <MessageScroller>
            <MessageScrollerViewport
              aria-label="Message scroller live demo"
              className="px-1 py-1"
            >
              <MessageScrollerContent className="gap-4">
                {messages.map((message) => (
                  <MessageScrollerItem
                    key={message.id}
                    messageId={message.id}
                    scrollAnchor={message.role === "user"}
                  >
                    <Message align={message.role === "user" ? "end" : "start"}>
                      <MessageContent>
                        <MessageHeader>
                          {message.role === "user" ? "You" : "Assistant"}
                        </MessageHeader>
                        <Bubble
                          variant={
                            message.role === "user" ? "default" : "muted"
                          }
                          align={message.role === "user" ? "end" : "start"}
                        >
                          <BubbleContent>{message.text}</BubbleContent>
                        </Bubble>
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                ))}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </div>
      </MessageScrollerProvider>
    </div>
  )
}

const SURFACE_LABELS: Readonly<Record<string, string>> = {
  drawer: "Drawer",
  sheet: "Sheet",
  native: "Native Surface",
}

const QUESTIONNAIRE_ITEMS = [
  {
    name: "surface",
    required: true,
    choices: [{ value: "drawer" }, { value: "sheet" }, { value: "native" }],
  },
  {
    name: "primitives",
    required: false,
    choices: [
      { value: "message-scroller" },
      { value: "trace" },
      { value: "code-block" },
    ],
  },
  {
    name: "notes",
    required: false,
  },
] as const

export interface QuestionnaireAnswers {
  readonly surface: string
  readonly primitives: readonly string[]
  readonly notes: string
}

export function summarizeQuestionnaireAnswers(answers: QuestionnaireAnswers): {
  readonly surfaceLabel: string
  readonly primitiveCount: number
  readonly notes: string
} {
  return {
    surfaceLabel: SURFACE_LABELS[answers.surface] ?? "Unselected",
    primitiveCount: answers.primitives.length,
    notes: answers.notes.trim() || "No extra constraints provided",
  }
}

export function QuestionnaireDemo() {
  const [surface, setSurface] = useState("drawer")
  const [primitives, setPrimitives] = useState<readonly string[]>([
    "message-scroller",
    "trace",
  ])
  const [notes, setNotes] = useState("")
  const [submitted, setSubmitted] = useState(false)

  const togglePrimitive = (value: string, checked: boolean) => {
    setPrimitives((prev) =>
      checked
        ? prev.includes(value)
          ? prev
          : [...prev, value]
        : prev.filter((item) => item !== value),
    )
  }

  if (submitted) {
    const summary = summarizeQuestionnaireAnswers({
      surface,
      primitives,
      notes,
    })

    return (
      <div className="flex w-full min-w-0 flex-col gap-3 rounded-lg border border-border bg-background/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <CheckCircle2Icon aria-hidden="true" className="size-4 shrink-0" />
            <span>Agent preferences recorded</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setSubmitted(false)}
          >
            <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
            Start over
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="default">Surface: {summary.surfaceLabel}</Badge>
          <Badge variant="secondary">
            {summary.primitiveCount} primitives selected
          </Badge>
        </div>

        <p className="text-xs text-muted-foreground">{summary.notes}</p>
      </div>
    )
  }

  return (
    <Questionnaire
      defaultItem="surface"
      items={QUESTIONNAIRE_ITEMS}
      shortcuts="numbers"
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(true)
      }}
    >
      <QuestionnaireProgress />

      <QuestionnaireItem name="surface" required>
        <QuestionnaireTitle>
          Which mobile surface should handle this overlay?
        </QuestionnaireTitle>
        <QuestionnaireDescription>
          Choose the fallback surface used below the md breakpoint.
        </QuestionnaireDescription>
        <QuestionnaireChoices>
          <QuestionnaireChoice
            value="drawer"
            checked={surface === "drawer"}
            onChange={(event) => {
              if (event.target.checked) {
                setSurface("drawer")
              }
            }}
          >
            <span>Drawer</span>
            <QuestionnaireChoiceDescription className="text-foreground/75">
              Edge-anchored overlay Surface with swipe-to-dismiss drag physics.
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
          <QuestionnaireChoice
            value="sheet"
            checked={surface === "sheet"}
            onChange={(event) => {
              if (event.target.checked) {
                setSurface("sheet")
              }
            }}
          >
            <span>Sheet</span>
            <QuestionnaireChoiceDescription className="text-foreground/75">
              Edge-anchored dialog Surface without swipe gestures.
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
          <QuestionnaireChoice
            value="native"
            checked={surface === "native"}
            onChange={(event) => {
              if (event.target.checked) {
                setSurface("native")
              }
            }}
          >
            <span>Native Surface</span>
            <QuestionnaireChoiceDescription className="text-foreground/75">
              Keep the centered dialog across every breakpoint.
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
        </QuestionnaireChoices>
        <QuestionnaireError />
      </QuestionnaireItem>

      <QuestionnaireItem name="primitives" multiple>
        <QuestionnaireTitle>
          Which AI primitives should be scaffolded?
        </QuestionnaireTitle>
        <QuestionnaireDescription>
          Pick any combination, or skip to install defaults later.
        </QuestionnaireDescription>
        <QuestionnaireChoices>
          <QuestionnaireChoice
            value="message-scroller"
            checked={primitives.includes("message-scroller")}
            onChange={(event) =>
              togglePrimitive("message-scroller", event.target.checked)
            }
          >
            <span>Message Scroller</span>
            <QuestionnaireChoiceDescription className="text-foreground/75">
              Auto-sticking viewport with jump-to-latest button.
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
          <QuestionnaireChoice
            value="trace"
            checked={primitives.includes("trace")}
            onChange={(event) => togglePrimitive("trace", event.target.checked)}
          >
            <span>Trace</span>
            <QuestionnaireChoiceDescription className="text-foreground/75">
              Collapsible timeline for reasoning, tools, and sources.
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
          <QuestionnaireChoice
            value="code-block"
            checked={primitives.includes("code-block")}
            onChange={(event) =>
              togglePrimitive("code-block", event.target.checked)
            }
          >
            <span>Code Block</span>
            <QuestionnaireChoiceDescription className="text-foreground/75">
              Dual-theme Shiki syntax highlighting with copy action.
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>

      <QuestionnaireItem name="notes">
        <QuestionnaireTitle>
          Any accessibility or token notes?
        </QuestionnaireTitle>
        <QuestionnaireDescription>
          Optional constraints captured for the implementation pass.
        </QuestionnaireDescription>
        <QuestionnaireInput
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="e.g. Maintain WCAG AA contrast in light and dark mode"
        />
      </QuestionnaireItem>

      <QuestionnaireActions>
        <QuestionnairePrevious size="sm" />
        <QuestionnaireSkip size="sm" />
        <QuestionnaireNext size="sm" />
        <QuestionnaireSubmit size="sm">Apply answers</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  )
}

type TraceDemoStatus = "done" | "running" | "error" | "pending"

const TRACE_DEMO_STATUSES: readonly TraceDemoStatus[] = [
  "done",
  "running",
  "error",
  "pending",
] as const

function isTraceDemoStatus(value: unknown): value is TraceDemoStatus {
  return (
    typeof value === "string" &&
    (TRACE_DEMO_STATUSES as readonly string[]).includes(value)
  )
}

const TRACE_STATUS_COPY: Readonly<Record<TraceDemoStatus, string>> = {
  done: "Ran registry invariant check",
  running: "Running registry invariant check",
  error: "Failed registry invariant check",
  pending: "Pending registry invariant check",
}

const TRACE_TOOL_OUTPUT = [
  "Checked 63 stock Base UI primitives (0 Radix imports, 0 cmdk imports).",
  "Verified 5 synced style mirrors (nova, vega, maia, lyra, mira).",
].join("\n")

export function TraceDemo() {
  const [status, setStatus] = useState<TraceDemoStatus>("done")

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <ToggleGroup
        aria-label="Trace line status"
        variant="outline"
        size="sm"
        spacing={0}
        value={[status]}
        onValueChange={(values) => {
          const next = values[0]
          if (isTraceDemoStatus(next)) {
            setStatus(next)
          }
        }}
      >
        {TRACE_DEMO_STATUSES.map((item) => (
          <ToggleGroupItem key={item} value={item}>
            {item}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <Trace>
        <TraceCollapsible defaultOpen>
          <TraceCollapsibleTrigger>
            <TraceLine>
              <TraceIcon>
                <BrainIcon aria-hidden="true" />
              </TraceIcon>
              <TraceTitle>Thought</TraceTitle>
              <TraceDescription>1.2s</TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            Verified Base UI primitives so every activity step nests inside a
            single Trace run without hand-rolled Collapsible wrappers.
          </TraceCollapsibleContent>
        </TraceCollapsible>

        <TraceCollapsible>
          <TraceCollapsibleTrigger>
            <TraceLine>
              <TraceIcon>
                <WrenchIcon aria-hidden="true" />
              </TraceIcon>
              <TraceTitle>Inspect src/components/ui/trace.tsx</TraceTitle>
              <TraceDescription>162 lines</TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            <CodeBlock size="sm">
              <CodeBlockContent wrap className="max-h-40">
                {TRACE_TOOL_OUTPUT}
              </CodeBlockContent>
            </CodeBlock>
          </TraceCollapsibleContent>
        </TraceCollapsible>

        <TraceLine status={status === "done" ? undefined : status}>
          <TraceIcon>
            <TerminalIcon aria-hidden="true" />
          </TraceIcon>
          <TraceTitle>{TRACE_STATUS_COPY[status]}</TraceTitle>
          <TraceDescription>
            {status === "done"
              ? "184ms"
              : status === "error"
                ? "exit 1"
                : status === "running"
                  ? "live"
                  : "queued"}
          </TraceDescription>
        </TraceLine>
      </Trace>
    </div>
  )
}
