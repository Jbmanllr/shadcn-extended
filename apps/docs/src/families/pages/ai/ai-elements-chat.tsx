import {
  ArrowUpIcon,
  BookmarkCheckIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  CpuIcon,
  FileCodeIcon,
  GaugeIcon,
  PaperclipIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useState } from "react"

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export interface ChatModelOption {
  readonly id: string
  readonly label: string
  readonly contextWindow: number
}

export const CHAT_MODELS: readonly ChatModelOption[] = [
  { id: "claude-sonnet", label: "Claude Sonnet 4.6", contextWindow: 200_000 },
  { id: "gpt-5", label: "GPT-5.4", contextWindow: 256_000 },
  { id: "gemini-pro", label: "Gemini 2.5 Pro", contextWindow: 1_000_000 },
] as const

export type ReasoningEffort = "low" | "medium" | "high"

const EFFORT_OPTIONS: readonly {
  readonly id: ReasoningEffort
  readonly label: string
}[] = [
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
] as const

function isReasoningEffort(value: unknown): value is ReasoningEffort {
  return value === "low" || value === "medium" || value === "high"
}

export interface ChatSuggestionItem {
  readonly id: string
  readonly label: string
  readonly prompt: string
}

export const CHAT_SUGGESTIONS: readonly ChatSuggestionItem[] = [
  {
    id: "contrast",
    label: "Audit dark-mode contrast",
    prompt: "Audit dark-mode Shiki token contrast in CodeBlock.",
  },
  {
    id: "trace",
    label: "Compose Trace timeline",
    prompt: "How should tool approvals pair with Trace rows?",
  },
  {
    id: "surfaces",
    label: "Compare Drawer vs Sheet",
    prompt: "When should an overlay adapt to Drawer versus Sheet?",
  },
] as const

export interface WorkbenchMessage {
  readonly id: string
  readonly role: "user" | "assistant"
  readonly text: string
  readonly timestamp: string
  readonly modelLabel?: string | undefined
  readonly attachments?: readonly string[] | undefined
  readonly checkpointLabel?: string | undefined
}

export const INITIAL_CHAT_MESSAGES: readonly WorkbenchMessage[] = [
  {
    id: "ai-msg-1",
    role: "user",
    text: "Compose a Base UI chat interface using stock primitives with zero third-party AI SDK runtime.",
    timestamp: "14:18",
    attachments: ["ai-family.tsx"],
  },
  {
    id: "ai-msg-2",
    role: "assistant",
    text: "Use MessageScroller for the scrollable thread, Message + Bubble for turns, InputGroup for the prompt bar, DropdownMenu for model and effort pickers, and HoverCard + Progress for context usage.",
    timestamp: "14:18",
    modelLabel: "Claude Sonnet 4.6",
    checkpointLabel: "Checkpoint · Architecture agreed",
  },
  {
    id: "ai-msg-3",
    role: "user",
    text: "Where do pending tool approvals live relative to Trace?",
    timestamp: "14:19",
  },
  {
    id: "ai-msg-4",
    role: "assistant",
    text: "Render pending approvals outside Trace as an Item with Approve and Deny buttons in ItemActions. Once answered, replace the prompt with a TraceLine in the run.",
    timestamp: "14:19",
    modelLabel: "Claude Sonnet 4.6",
  },
] as const

const ATTACHABLE_FILES = [
  "tokens.json",
  "trace.tsx",
  "app.css",
  "families-ai.test.tsx",
] as const

function buildSimulatedReplyChunks(
  prompt: string,
  modelLabel: string,
  effort: ReasoningEffort,
): readonly string[] {
  const lower = prompt.toLowerCase()
  if (lower.includes("contrast") || lower.includes("shiki")) {
    return [
      `[${modelLabel} · ${effort} effort] `,
      "CodeBlock overrides light and dark Shiki comment tokens on [data-slot=code-block-content] ",
      "so every syntax span holds WCAG AA contrast (>= 4.5:1) across all 5 styles.",
    ]
  }
  if (lower.includes("trace") || lower.includes("approval")) {
    return [
      `[${modelLabel} · ${effort} effort] `,
      "Group consecutive reasoning, tool, and source rows inside one Trace run. ",
      "Break the run for an Item approval prompt, then resume Trace once approved or denied.",
    ]
  }
  if (lower.includes("drawer") || lower.includes("sheet")) {
    return [
      `[${modelLabel} · ${effort} effort] `,
      "Use Drawer as the Default Fallback Surface when swipe-to-dismiss gestures feel natural on touch devices, ",
      "and Sheet when you need an anchored edge panel without drag physics.",
    ]
  }
  return [
    `[${modelLabel} · ${effort} effort] `,
    `Processed "${prompt.slice(0, 48)}${prompt.length > 48 ? "…" : ""}" `,
    "using 100% stock Base UI primitives with auto-scrolling enabled.",
  ]
}

export interface SubmitChatPromptInput {
  readonly prompt: string
  readonly modelId: string
  readonly effort: ReasoningEffort
  readonly attachments: readonly string[]
  readonly isStreaming?: boolean | undefined
}

export interface SubmitChatPromptResult {
  readonly messages: WorkbenchMessage[]
  readonly streamingMessageId: string | null
  readonly replyChunks: readonly string[]
}

export function shouldSubmitPromptKeyDown(event: {
  readonly key: string
  readonly shiftKey: boolean
  readonly isComposing: boolean
  readonly keyCode: number
  readonly isStreaming: boolean
}): boolean {
  return (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing &&
    event.keyCode !== 229 &&
    !event.isStreaming
  )
}

export function submitChatPrompt(
  messages: readonly WorkbenchMessage[],
  input: SubmitChatPromptInput,
): SubmitChatPromptResult {
  if (input.isStreaming) {
    return {
      messages: [...messages],
      streamingMessageId: null,
      replyChunks: [],
    }
  }

  const trimmed = input.prompt.trim()
  if (trimmed.length === 0) {
    return {
      messages: [...messages],
      streamingMessageId: null,
      replyChunks: [],
    }
  }

  const model =
    CHAT_MODELS.find((entry) => entry.id === input.modelId) ?? CHAT_MODELS[0]!
  const turnNumber = messages.length + 1
  const userMessage: WorkbenchMessage = {
    id: `ai-msg-${turnNumber}`,
    role: "user",
    text: trimmed,
    timestamp: "Just now",
    attachments:
      input.attachments.length > 0 ? [...input.attachments] : undefined,
  }
  const replyChunks = buildSimulatedReplyChunks(
    trimmed,
    model.label,
    input.effort,
  )
  const assistantId = `ai-msg-${turnNumber + 1}`
  const assistantMessage: WorkbenchMessage = {
    id: assistantId,
    role: "assistant",
    text: replyChunks[0] ?? "",
    timestamp: "Just now",
    modelLabel: model.label,
  }

  return {
    messages: [...messages, userMessage, assistantMessage],
    streamingMessageId: assistantId,
    replyChunks,
  }
}

export function restoreChatCheckpoint(
  messages: readonly WorkbenchMessage[],
  checkpointMessageId: string,
): WorkbenchMessage[] {
  const index = messages.findIndex((msg) => msg.id === checkpointMessageId)
  if (index < 0) {
    return [...messages]
  }
  return messages.slice(0, index + 1)
}

export interface ContextUsageSummary {
  readonly inputTokens: number
  readonly outputTokens: number
  readonly cachedTokens: number
  readonly totalTokens: number
  readonly windowLimit: number
  readonly percent: number
}

export function computeContextUsage(
  messages: readonly WorkbenchMessage[],
  modelId: string,
): ContextUsageSummary {
  const model =
    CHAT_MODELS.find((entry) => entry.id === modelId) ?? CHAT_MODELS[0]!
  const userChars = messages
    .filter((msg) => msg.role === "user")
    .reduce((sum, msg) => sum + msg.text.length, 0)
  const assistantChars = messages
    .filter((msg) => msg.role === "assistant")
    .reduce((sum, msg) => sum + msg.text.length, 0)

  const inputTokens = 18_400 + userChars * 14
  const outputTokens = 6_200 + assistantChars * 12
  const cachedTokens = 12_800
  const totalTokens = inputTokens + outputTokens + cachedTokens
  const percent = Math.min(
    100,
    Math.max(1, Math.round((totalTokens / model.contextWindow) * 100)),
  )

  return {
    inputTokens,
    outputTokens,
    cachedTokens,
    totalTokens,
    windowLimit: model.contextWindow,
    percent,
  }
}

const CHAT_PATTERN_SLUGS = [
  "chat",
  "prompt-input",
  "model-selector",
  "suggestion",
  "message",
  "checkpoint",
  "context",
] as const

interface ActiveStream {
  readonly messageId: string
  readonly chunks: readonly string[]
}

export function AiElementsChatSection() {
  const [messages, setMessages] = useState<readonly WorkbenchMessage[]>(
    INITIAL_CHAT_MESSAGES,
  )
  const [prompt, setPrompt] = useState("")
  const [modelId, setModelId] = useState<string>(CHAT_MODELS[0]!.id)
  const [effort, setEffort] = useState<ReasoningEffort>("medium")
  const [attachments, setAttachments] = useState<readonly string[]>([
    "ai-family.tsx",
  ])
  const [activeStream, setActiveStream] = useState<ActiveStream | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [restoredFromCheckpoint, setRestoredFromCheckpoint] = useState(false)

  const selectedModel =
    CHAT_MODELS.find((entry) => entry.id === modelId) ?? CHAT_MODELS[0]!
  const usage = computeContextUsage(messages, modelId)

  useEffect(() => {
    if (!activeStream) {
      return
    }
    let chunkIndex = 1
    const timer = setInterval(() => {
      const nextChunk = activeStream.chunks[chunkIndex]
      if (!nextChunk) {
        clearInterval(timer)
        setActiveStream(null)
        return
      }
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === activeStream.messageId
            ? { ...msg, text: msg.text + nextChunk }
            : msg,
        ),
      )
      chunkIndex += 1
    }, 220)

    return () => clearInterval(timer)
  }, [activeStream])

  const dispatchPrompt = (text: string) => {
    if (activeStream !== null) {
      return
    }
    const result = submitChatPrompt(messages, {
      prompt: text,
      modelId,
      effort,
      attachments,
      isStreaming: activeStream !== null,
    })
    if (!result.streamingMessageId) {
      return
    }
    setMessages(result.messages)
    setPrompt("")
    setRestoredFromCheckpoint(false)
    setActiveStream({
      messageId: result.streamingMessageId,
      chunks: result.replyChunks,
    })
  }

  const handleRegenerate = (targetId: string) => {
    if (activeStream !== null) {
      return
    }
    const targetIndex = messages.findIndex((msg) => msg.id === targetId)
    if (targetIndex < 0) {
      return
    }
    const precedingUser = messages
      .slice(0, targetIndex)
      .reverse()
      .find((msg) => msg.role === "user")
    const chunks = buildSimulatedReplyChunks(
      precedingUser?.text ?? "Regenerate answer",
      selectedModel.label,
      effort,
    )
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === targetId
          ? {
              ...msg,
              text: chunks[0] ?? "",
              modelLabel: selectedModel.label,
              timestamp: "Regenerated",
            }
          : msg,
      ),
    )
    setActiveStream({ messageId: targetId, chunks })
  }

  const handleRestoreCheckpoint = (checkpointId: string) => {
    setActiveStream(null)
    setMessages((prev) => restoreChatCheckpoint(prev, checkpointId))
    setRestoredFromCheckpoint(true)
  }

  const handleResetConversation = () => {
    setActiveStream(null)
    setMessages(INITIAL_CHAT_MESSAGES)
    setRestoredFromCheckpoint(false)
  }

  const handleAddAttachment = (filename: string) => {
    setAttachments((prev) =>
      prev.includes(filename) ? prev : [...prev, filename],
    )
  }

  const handleRemoveAttachment = (filename: string) => {
    setAttachments((prev) => prev.filter((item) => item !== filename))
  }

  return (
    <article
      data-ai-workbench="chat"
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Chat, Prompt Input, Model Selector, Checkpoint &amp; Context
            </h3>
            <Badge variant="secondary">7 patterns</Badge>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Submit a prompt or click a suggestion chip to run a simulated
            streaming turn loop with model switching, checkpoint rewind, and
            live token window accounting.
          </p>
          <div className="flex flex-wrap items-center gap-1 pt-1">
            {CHAT_PATTERN_SLUGS.map((pattern) => (
              <Badge key={pattern} variant="outline" className="font-mono">
                {pattern}
              </Badge>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            data-ai-element="model-selector"
            className="flex flex-wrap items-center gap-1.5"
          >
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button type="button" variant="outline" size="sm" />}
              >
                <CpuIcon aria-hidden="true" data-icon="inline-start" />
                <span>{selectedModel.label}</span>
                <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-auto min-w-48">
                <DropdownMenuRadioGroup
                  value={modelId}
                  onValueChange={setModelId}
                >
                  <DropdownMenuLabel>Model</DropdownMenuLabel>
                  {CHAT_MODELS.map((model) => (
                    <DropdownMenuRadioItem key={model.id} value={model.id}>
                      {model.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button type="button" variant="outline" size="sm" />}
              >
                <SparklesIcon aria-hidden="true" data-icon="inline-start" />
                <span>Effort: {effort}</span>
                <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-auto min-w-36">
                <DropdownMenuRadioGroup
                  value={effort}
                  onValueChange={(value) => {
                    if (isReasoningEffort(value)) {
                      setEffort(value)
                    }
                  }}
                >
                  <DropdownMenuLabel>Reasoning effort</DropdownMenuLabel>
                  {EFFORT_OPTIONS.map((option) => (
                    <DropdownMenuRadioItem key={option.id} value={option.id}>
                      {option.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div data-ai-element="context">
            <HoverCard>
              <HoverCardTrigger
                delay={120}
                render={<Button type="button" variant="outline" size="sm" />}
              >
                <GaugeIcon aria-hidden="true" data-icon="inline-start" />
                <span>{usage.percent}% context</span>
              </HoverCardTrigger>
              <HoverCardContent align="end" className="w-72">
                <div className="flex flex-col gap-3">
                  <Progress value={usage.percent}>
                    <ProgressLabel>Context window</ProgressLabel>
                    <ProgressValue />
                  </Progress>
                  <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                    <span>Input tokens</span>
                    <span className="text-right font-mono tabular-nums text-foreground">
                      {usage.inputTokens.toLocaleString("en-US")}
                    </span>
                    <span>Output tokens</span>
                    <span className="text-right font-mono tabular-nums text-foreground">
                      {usage.outputTokens.toLocaleString("en-US")}
                    </span>
                    <span>Cached prefix</span>
                    <span className="text-right font-mono tabular-nums text-foreground">
                      {usage.cachedTokens.toLocaleString("en-US")}
                    </span>
                    <span>Model limit</span>
                    <span className="text-right font-mono tabular-nums text-foreground">
                      {usage.windowLimit.toLocaleString("en-US")}
                    </span>
                  </div>
                </div>
              </HoverCardContent>
            </HoverCard>
          </div>
        </div>
      </div>

      <div className="docs-preview-surface flex min-w-0 flex-col gap-4 bg-background/60 p-4 sm:p-6">
        <TooltipProvider>
          <div
            data-ai-element="chat"
            className="relative h-80 w-full min-w-0 overflow-hidden rounded-lg border border-border bg-background/80 p-3"
          >
            <MessageScrollerProvider autoScroll defaultScrollPosition="end">
              <MessageScroller>
                <MessageScrollerViewport
                  aria-label="AI Elements live chat conversation"
                  className="px-1 py-1"
                >
                  <MessageScrollerContent className="gap-4">
                    {messages.map((message) => (
                      <MessageScrollerItem
                        key={message.id}
                        messageId={message.id}
                        scrollAnchor={message.role === "user"}
                      >
                        <div className="flex flex-col gap-3">
                          <div data-ai-element="message">
                            <Message
                              align={message.role === "user" ? "end" : "start"}
                            >
                              <MessageAvatar>
                                <Avatar size="sm">
                                  <AvatarFallback className="text-foreground/80">
                                    {message.role === "user" ? "JB" : "AI"}
                                  </AvatarFallback>
                                </Avatar>
                              </MessageAvatar>
                              <MessageContent>
                                <MessageHeader>
                                  {message.role === "user"
                                    ? "You"
                                    : (message.modelLabel ??
                                      selectedModel.label)}
                                </MessageHeader>

                                <Bubble
                                  variant={
                                    message.role === "user"
                                      ? "default"
                                      : "muted"
                                  }
                                  align={
                                    message.role === "user" ? "end" : "start"
                                  }
                                >
                                  <BubbleContent>{message.text}</BubbleContent>
                                </Bubble>

                                {message.attachments &&
                                  message.attachments.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                      {message.attachments.map((file) => (
                                        <Attachment
                                          key={file}
                                          size="xs"
                                          state="done"
                                        >
                                          <AttachmentMedia variant="icon">
                                            <FileCodeIcon aria-hidden="true" />
                                          </AttachmentMedia>
                                          <AttachmentContent>
                                            <AttachmentTitle>
                                              {file}
                                            </AttachmentTitle>
                                          </AttachmentContent>
                                        </Attachment>
                                      ))}
                                    </div>
                                  )}

                                <MessageFooter className="gap-1.5">
                                  <span>{message.timestamp}</span>
                                  {message.role === "assistant" && (
                                    <>
                                      <Tooltip>
                                        <TooltipTrigger
                                          render={
                                            <Button
                                              type="button"
                                              variant="ghost"
                                              size="icon-xs"
                                              aria-label="Copy assistant response"
                                              onClick={() =>
                                                setCopiedId(message.id)
                                              }
                                            />
                                          }
                                        >
                                          {copiedId === message.id ? (
                                            <CheckIcon aria-hidden="true" />
                                          ) : (
                                            <CopyIcon aria-hidden="true" />
                                          )}
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          {copiedId === message.id
                                            ? "Copied"
                                            : "Copy message"}
                                        </TooltipContent>
                                      </Tooltip>

                                      <Tooltip>
                                        <TooltipTrigger
                                          render={
                                            <Button
                                              type="button"
                                              variant="ghost"
                                              size="icon-xs"
                                              aria-label="Regenerate assistant response"
                                              onClick={() =>
                                                handleRegenerate(message.id)
                                              }
                                            />
                                          }
                                        >
                                          <RefreshCwIcon aria-hidden="true" />
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          Regenerate with {selectedModel.label}
                                        </TooltipContent>
                                      </Tooltip>
                                    </>
                                  )}
                                </MessageFooter>
                              </MessageContent>
                            </Message>
                          </div>

                          {message.checkpointLabel && (
                            <div
                              data-ai-element="checkpoint"
                              className="flex flex-wrap items-center gap-2"
                            >
                              <Marker variant="separator" className="flex-1">
                                <MarkerIcon>
                                  <BookmarkCheckIcon aria-hidden="true" />
                                </MarkerIcon>
                                <MarkerContent>
                                  {message.checkpointLabel}
                                </MarkerContent>
                              </Marker>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  handleRestoreCheckpoint(message.id)
                                }
                              >
                                <RotateCcwIcon
                                  aria-hidden="true"
                                  data-icon="inline-start"
                                />
                                Restore checkpoint
                              </Button>
                              {restoredFromCheckpoint && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  onClick={handleResetConversation}
                                >
                                  Reset thread
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </MessageScrollerItem>
                    ))}
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton />
              </MessageScroller>
            </MessageScrollerProvider>
          </div>
        </TooltipProvider>

        <div
          data-ai-element="suggestion"
          className="flex flex-wrap items-center gap-2"
        >
          {CHAT_SUGGESTIONS.map((suggestion) => (
            <Button
              key={suggestion.id}
              type="button"
              variant="outline"
              size="sm"
              disabled={activeStream !== null}
              onClick={() => dispatchPrompt(suggestion.prompt)}
            >
              <SparklesIcon aria-hidden="true" data-icon="inline-start" />
              {suggestion.label}
            </Button>
          ))}
        </div>

        <form
          data-ai-element="prompt-input"
          onSubmit={(event) => {
            event.preventDefault()
            if (activeStream !== null) {
              return
            }
            dispatchPrompt(prompt)
          }}
          className="min-w-0"
        >
          <InputGroup>
            {attachments.length > 0 && (
              <InputGroupAddon align="block-start" className="flex-wrap">
                {attachments.map((file) => (
                  <Attachment key={file} size="xs" state="done">
                    <AttachmentMedia variant="icon">
                      <FileCodeIcon aria-hidden="true" />
                    </AttachmentMedia>
                    <AttachmentContent>
                      <AttachmentTitle>{file}</AttachmentTitle>
                    </AttachmentContent>
                    <AttachmentActions>
                      <AttachmentAction
                        type="button"
                        aria-label={`Remove ${file} from prompt`}
                        onClick={() => handleRemoveAttachment(file)}
                      >
                        <XIcon aria-hidden="true" />
                      </AttachmentAction>
                    </AttachmentActions>
                  </Attachment>
                ))}
              </InputGroupAddon>
            )}

            <InputGroupTextarea
              aria-label="Message prompt"
              rows={2}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing &&
                  event.keyCode !== 229
                ) {
                  event.preventDefault()
                  if (
                    shouldSubmitPromptKeyDown({
                      key: event.key,
                      shiftKey: event.shiftKey,
                      isComposing: event.nativeEvent.isComposing,
                      keyCode: event.keyCode,
                      isStreaming: activeStream !== null,
                    })
                  ) {
                    dispatchPrompt(prompt)
                  }
                }
              }}
              placeholder="Ask about Base UI primitives or click a suggestion chip above…"
            />

            <InputGroupAddon align="block-end" className="justify-between">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<InputGroupButton size="xs" variant="ghost" />}
                >
                  <PaperclipIcon aria-hidden="true" data-icon="inline-start" />
                  <span>Attach</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-auto min-w-44">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Attach workspace file</DropdownMenuLabel>
                    {ATTACHABLE_FILES.map((file) => (
                      <DropdownMenuItem
                        key={file}
                        onClick={() => handleAddAttachment(file)}
                      >
                        <FileCodeIcon aria-hidden="true" />
                        <span>{file}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>

              <InputGroupButton
                type="submit"
                variant="default"
                size="icon-xs"
                disabled={prompt.trim().length === 0 || activeStream !== null}
                aria-label="Send message"
              >
                {activeStream ? (
                  <Spinner />
                ) : (
                  <ArrowUpIcon aria-hidden="true" />
                )}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
      </div>
    </article>
  )
}
