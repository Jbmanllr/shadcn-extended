import {
  AlertCircleIcon,
  BookmarkIcon,
  BracesIcon,
  CheckCircle2Icon,
  CheckIcon,
  CopyIcon,
  FileCodeIcon,
  FileTextIcon,
  ImageIcon,
  RotateCcwIcon,
  SparklesIcon,
  TerminalIcon,
  ThumbsUpIcon,
  XIcon,
} from "lucide-react"
import { useState } from "react"

import { useCopyFeedback } from "../../clipboard"

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment"
import {
  Bubble,
  BubbleContent,
  BubbleGroup,
  BubbleReactions,
} from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockFooter,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import { Spinner } from "@/components/ui/spinner"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useHighlightedCode } from "@/hooks/use-highlighted-code"

import { FamilySection, FamilyShowcaseCard } from "../../family-section"
import {
  MessageDemo,
  MessageScrollerDemo,
  QuestionnaireDemo,
  TraceDemo,
} from "./primitives-conversation"

export const AI_SHIKI_LANGUAGES = ["tsx", "bash", "json"] as const
export type AiShikiLanguage = (typeof AI_SHIKI_LANGUAGES)[number]

type CodeLineVariant = "default" | "added" | "removed" | "highlighted"

export interface HighlightedCodeLinesProps {
  readonly code: string
  readonly language: AiShikiLanguage
  readonly lineVariants?: Readonly<Record<number, CodeLineVariant>> | undefined
}

export function HighlightedCodeLines({
  code,
  language,
  lineVariants,
}: HighlightedCodeLinesProps) {
  const lines = useHighlightedCode(code, language)

  return (
    <>
      {lines.map((line, index) => (
        <CodeBlockLine key={index} variant={lineVariants?.[index] ?? "default"}>
          {line}
        </CodeBlockLine>
      ))}
    </>
  )
}

export type AttachmentState =
  "done" | "uploading" | "processing" | "error" | "idle"

const ATTACHMENT_STATES: readonly AttachmentState[] = [
  "done",
  "uploading",
  "processing",
  "error",
  "idle",
] as const

function isAttachmentState(value: unknown): value is AttachmentState {
  return (
    typeof value === "string" &&
    (ATTACHMENT_STATES as readonly string[]).includes(value)
  )
}

export function cycleAttachmentState(state: AttachmentState): AttachmentState {
  const index = ATTACHMENT_STATES.indexOf(state)
  const nextIndex = (index + 1) % ATTACHMENT_STATES.length
  return ATTACHMENT_STATES[nextIndex] ?? "done"
}

export function removeAttachmentById<T extends { readonly id: string }>(
  items: readonly T[],
  id: string,
): T[] {
  return items.filter((item) => item.id !== id)
}

const PREVIEW_THUMBNAIL_URI =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">' +
      '<rect width="80" height="80" fill="#18181b"/>' +
      '<rect x="10" y="14" width="60" height="12" rx="4" fill="#3f3f46"/>' +
      '<rect x="10" y="34" width="42" height="10" rx="4" fill="#71717a"/>' +
      '<rect x="10" y="52" width="54" height="14" rx="4" fill="#27272a"/>' +
      "</svg>",
  )

interface RemovableAttachment {
  readonly id: string
  readonly kind: "image" | "chip"
  readonly title: string
  readonly description: string
}

const INITIAL_REMOVABLE_ATTACHMENTS: readonly RemovableAttachment[] = [
  {
    id: "preview",
    kind: "image",
    title: "surface-preview.svg",
    description: "SVG · 18 KB",
  },
  {
    id: "tokens",
    kind: "chip",
    title: "tokens.json",
    description: "JSON · 4 KB",
  },
]

const ATTACHMENT_STATE_DESCRIPTIONS: Readonly<Record<AttachmentState, string>> =
  {
    done: "PDF · 2.4 MB",
    uploading: "Uploading 64%…",
    processing: "Extracting sections…",
    error: "Upload failed · Retry",
    idle: "Queued for upload",
  }

function AttachmentDemo() {
  const [primaryState, setPrimaryState] = useState<AttachmentState>("done")
  const [extras, setExtras] = useState<readonly RemovableAttachment[]>(
    INITIAL_REMOVABLE_ATTACHMENTS,
  )

  const handleStateChange = (values: readonly string[]) => {
    const next = values[0]
    if (isAttachmentState(next)) {
      setPrimaryState(next)
    }
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          aria-label="Attachment upload state"
          variant="outline"
          size="sm"
          spacing={0}
          value={[primaryState]}
          onValueChange={handleStateChange}
        >
          {ATTACHMENT_STATES.map((state) => (
            <ToggleGroupItem key={state} value={state}>
              {state}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {extras.length < INITIAL_REMOVABLE_ATTACHMENTS.length && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setExtras(INITIAL_REMOVABLE_ATTACHMENTS)}
          >
            <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
            Restore
          </Button>
        )}
      </div>

      <AttachmentGroup>
        <Attachment state={primaryState}>
          <AttachmentMedia variant="icon">
            {primaryState === "uploading" || primaryState === "processing" ? (
              <Spinner />
            ) : primaryState === "error" ? (
              <AlertCircleIcon aria-hidden="true" />
            ) : (
              <FileTextIcon aria-hidden="true" />
            )}
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>adaptive-spec-288.pdf</AttachmentTitle>
            <AttachmentDescription>
              {ATTACHMENT_STATE_DESCRIPTIONS[primaryState]}
            </AttachmentDescription>
          </AttachmentContent>
          <AttachmentActions>
            <AttachmentAction
              type="button"
              aria-label="Cycle attachment status"
              onClick={() =>
                setPrimaryState((prev) => cycleAttachmentState(prev))
              }
            >
              <RotateCcwIcon aria-hidden="true" />
            </AttachmentAction>
          </AttachmentActions>
        </Attachment>

        {extras.map((item) =>
          item.kind === "image" ? (
            <Attachment key={item.id} state="done">
              <AttachmentMedia variant="image">
                <img src={PREVIEW_THUMBNAIL_URI} alt="Surface preview frame" />
              </AttachmentMedia>
              <AttachmentContent>
                <AttachmentTitle>{item.title}</AttachmentTitle>
                <AttachmentDescription>
                  {item.description}
                </AttachmentDescription>
              </AttachmentContent>
              <AttachmentActions>
                <AttachmentAction
                  type="button"
                  aria-label={`Remove ${item.title}`}
                  onClick={() =>
                    setExtras((prev) => removeAttachmentById(prev, item.id))
                  }
                >
                  <XIcon aria-hidden="true" />
                </AttachmentAction>
              </AttachmentActions>
            </Attachment>
          ) : (
            <Attachment key={item.id} size="xs" state="done">
              <AttachmentMedia variant="icon">
                <ImageIcon aria-hidden="true" />
              </AttachmentMedia>
              <AttachmentContent>
                <AttachmentTitle>{item.title}</AttachmentTitle>
              </AttachmentContent>
              <AttachmentActions>
                <AttachmentAction
                  type="button"
                  aria-label={`Remove ${item.title}`}
                  onClick={() =>
                    setExtras((prev) => removeAttachmentById(prev, item.id))
                  }
                >
                  <XIcon aria-hidden="true" />
                </AttachmentAction>
              </AttachmentActions>
            </Attachment>
          ),
        )}
      </AttachmentGroup>
    </div>
  )
}

type BubbleDemoVariant =
  "secondary" | "muted" | "tinted" | "outline" | "ghost" | "destructive"

const BUBBLE_DEMO_VARIANTS: readonly BubbleDemoVariant[] = [
  "muted",
  "secondary",
  "tinted",
  "outline",
  "ghost",
  "destructive",
] as const

function isBubbleDemoVariant(value: unknown): value is BubbleDemoVariant {
  return (
    typeof value === "string" &&
    (BUBBLE_DEMO_VARIANTS as readonly string[]).includes(value)
  )
}

export interface BubbleReactionItem {
  readonly id: string
  readonly label: string
  readonly count: number
  readonly active: boolean
}

const INITIAL_REACTIONS: readonly BubbleReactionItem[] = [
  { id: "helpful", label: "Helpful", count: 3, active: false },
  { id: "ship", label: "Ready", count: 1, active: false },
]

export function toggleBubbleReaction(
  reactions: readonly BubbleReactionItem[],
  id: string,
): BubbleReactionItem[] {
  return reactions.map((reaction) => {
    if (reaction.id !== id) {
      return reaction
    }
    const nextActive = !reaction.active
    return {
      ...reaction,
      active: nextActive,
      count: nextActive ? reaction.count + 1 : Math.max(0, reaction.count - 1),
    }
  })
}

function BubbleDemo() {
  const [variant, setVariant] = useState<BubbleDemoVariant>("muted")
  const [reactions, setReactions] =
    useState<readonly BubbleReactionItem[]>(INITIAL_REACTIONS)
  const { copied, copy } = useCopyFeedback()
  const assistantReplyText =
    variant === "destructive"
      ? "Blocked: target primitive requires @base-ui/react without Radix wrappers."
      : "Yes. Pair <Adaptive overlay={overlay}> with stock Drawer below md and stock Dialog at md and above."

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ToggleGroup
        aria-label="Assistant bubble variant"
        variant="outline"
        size="sm"
        spacing={0}
        value={[variant]}
        onValueChange={(values) => {
          const next = values[0]
          if (isBubbleDemoVariant(next)) {
            setVariant(next)
          }
        }}
        className="flex-wrap"
      >
        {BUBBLE_DEMO_VARIANTS.map((item) => (
          <ToggleGroupItem key={item} value={item}>
            {item}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <BubbleGroup className="pb-4">
        <Bubble variant="default" align="end">
          <BubbleContent>
            Can the overlay fall back to a bottom Drawer on phones?
          </BubbleContent>
        </Bubble>

        <Bubble variant={variant} align="start">
          <BubbleContent>{assistantReplyText}</BubbleContent>
          <BubbleReactions side="bottom" align="end">
            {reactions.map((reaction) => (
              <Toggle
                key={reaction.id}
                size="sm"
                variant="outline"
                pressed={reaction.active}
                onPressedChange={() =>
                  setReactions((prev) =>
                    toggleBubbleReaction(prev, reaction.id),
                  )
                }
              >
                <ThumbsUpIcon aria-hidden="true" />
                <span className="sr-only">{reaction.label} reaction </span>
                <span>{reaction.count}</span>
              </Toggle>
            ))}
          </BubbleReactions>
        </Bubble>
      </BubbleGroup>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => {
            void copy(assistantReplyText)
          }}
        >
          {copied ? (
            <CheckIcon aria-hidden="true" data-icon="inline-start" />
          ) : (
            <CopyIcon aria-hidden="true" data-icon="inline-start" />
          )}
          {copied ? "Copied reply" : "Copy reply"}
        </Button>
      </div>
    </div>
  )
}

interface CodeSnippet {
  readonly language: AiShikiLanguage
  readonly tabLabel: string
  readonly filename: string
  readonly startLine: number
  readonly code: string
  readonly lineVariants?: Readonly<Record<number, CodeLineVariant>>
}

const CODE_SNIPPETS: Readonly<Record<AiShikiLanguage, CodeSnippet>> = {
  tsx: {
    language: "tsx",
    tabLabel: "TSX + Diff",
    filename: "token-preview-dialog.tsx",
    startLine: 14,
    code: [
      'import { Adaptive } from "@/components/ui/adaptive"',
      'import { Dialog, DialogContent } from "@/components/ui/dialog"',
      'import { Drawer, DrawerContent } from "@/components/ui/drawer"',
      'import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"',
      "",
      "export function TokenPreviewDialog() {",
      "  const overlay = useAdaptiveOverlay()",
      "  return (",
      "    <Adaptive",
      "      overlay={overlay}",
      '      base={<Drawer {...overlay.root} swipeDirection="down"><DrawerContent {...overlay.content}>Sync 63 stock primitives.</DrawerContent></Drawer>}',
      "      md={",
      "        <Dialog {...overlay.root}>",
      "          <DialogContent",
      '            className="sm:max-w-md"',
      "          >",
      "            Sync all 63 stock Base UI primitives across styles.",
      "          </DialogContent>",
      "        </Dialog>",
      "      }",
      "    />",
      "  )",
      "}",
    ].join("\n"),
    lineVariants: {
      8: "removed",
      13: "added",
      16: "highlighted",
    },
  },
  bash: {
    language: "bash",
    tabLabel: "Bash CLI",
    filename: "install-ai-primitives.sh",
    startLine: 1,
    code: [
      "# Install official Base UI AI, chat, and code primitives",
      "pnpm dlx shadcn@latest add attachment bubble code-block marker",
      "pnpm dlx shadcn@latest add message message-scroller questionnaire trace",
      "pnpm --filter @systheme/docs sync:styles",
    ].join("\n"),
    lineVariants: {
      3: "highlighted",
    },
  },
  json: {
    language: "json",
    tabLabel: "JSON Config",
    filename: "components.json",
    startLine: 1,
    code: [
      "{",
      '  "style": "base-nova",',
      '  "rsc": false,',
      '  "tsx": true,',
      '  "iconLibrary": "lucide",',
      '  "aliases": {',
      '    "ui": "@/components/ui",',
      '    "hooks": "@/hooks"',
      "  }",
      "}",
    ].join("\n"),
    lineVariants: {
      1: "highlighted",
    },
  },
}

function isAiShikiLanguage(value: unknown): value is AiShikiLanguage {
  return (
    typeof value === "string" &&
    (AI_SHIKI_LANGUAGES as readonly string[]).includes(value)
  )
}

function CodeBlockDemo() {
  const [language, setLanguage] = useState<AiShikiLanguage>("tsx")
  const [showLineNumbers, setShowLineNumbers] = useState(true)
  const [wrapLines, setWrapLines] = useState(false)

  const snippet = CODE_SNIPPETS[language]
  const lineCount = snippet.code.split("\n").length

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          aria-label="Code block language"
          variant="outline"
          size="sm"
          spacing={0}
          value={[language]}
          onValueChange={(values) => {
            const next = values[0]
            if (isAiShikiLanguage(next)) {
              setLanguage(next)
            }
          }}
        >
          {AI_SHIKI_LANGUAGES.map((lang) => (
            <ToggleGroupItem key={lang} value={lang}>
              {CODE_SNIPPETS[lang].tabLabel}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <div className="flex flex-wrap items-center gap-1.5">
          <Toggle
            variant="outline"
            size="sm"
            pressed={showLineNumbers}
            onPressedChange={setShowLineNumbers}
          >
            Line numbers
          </Toggle>
          <Toggle
            variant="outline"
            size="sm"
            pressed={wrapLines}
            onPressedChange={setWrapLines}
          >
            Wrap
          </Toggle>
        </div>
      </div>

      <CodeBlock>
        <CodeBlockHeader>
          <CodeBlockTitle>
            {language === "tsx" ? (
              <FileCodeIcon aria-hidden="true" />
            ) : language === "bash" ? (
              <TerminalIcon aria-hidden="true" />
            ) : (
              <BracesIcon aria-hidden="true" />
            )}
            <span>{snippet.filename}</span>
          </CodeBlockTitle>
          <CodeBlockActions>
            <CodeBlockCopyButton value={snippet.code} />
          </CodeBlockActions>
        </CodeBlockHeader>

        <CodeBlockContent
          lineNumbers={showLineNumbers}
          wrap={wrapLines}
          startLine={snippet.startLine}
          className="max-h-72"
        >
          <HighlightedCodeLines
            code={snippet.code}
            language={snippet.language}
            lineVariants={snippet.lineVariants}
          />
        </CodeBlockContent>

        <CodeBlockFooter className="justify-between text-xs">
          <span>
            {snippet.language.toUpperCase()} · {lineCount} lines
          </span>
          <span>Singleton Shiki · github-light / github-dark</span>
        </CodeBlockFooter>
      </CodeBlock>
    </div>
  )
}

function MarkerDemo() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <Marker variant="separator">
        <MarkerContent>Today · 14:20</MarkerContent>
      </Marker>

      <Marker variant="default">
        <MarkerIcon>
          <CheckCircle2Icon aria-hidden="true" />
        </MarkerIcon>
        <MarkerContent>
          Synced 63 stock Base UI primitives across 5 visual styles
        </MarkerContent>
      </Marker>

      <Marker variant="default">
        <MarkerIcon>
          <SparklesIcon aria-hidden="true" />
        </MarkerIcon>
        <MarkerContent className="shimmer">
          Generating WCAG AA contrast audit…
        </MarkerContent>
      </Marker>

      <Marker variant="border">
        <MarkerIcon>
          <BookmarkIcon aria-hidden="true" />
        </MarkerIcon>
        <MarkerContent>Checkpoint · Base UI 1.9 contract locked</MarkerContent>
      </Marker>
    </div>
  )
}

export function AiPrimitivesSection() {
  return (
    <FamilySection
      id="stock"
      title="Stock shadcn/ui Components"
      count={8}
      description="All 8 official @shadcn Base UI AI, chat, and code primitives installed locally and synced across all 5 visual styles."
    >
      <FamilyShowcaseCard
        slug="attachment"
        canvasClassName="items-stretch justify-start"
      >
        <AttachmentDemo />
      </FamilyShowcaseCard>

      <FamilyShowcaseCard
        slug="bubble"
        canvasClassName="items-stretch justify-start"
      >
        <BubbleDemo />
      </FamilyShowcaseCard>

      <FamilyShowcaseCard
        slug="code-block"
        fullWidth
        canvasClassName="items-stretch justify-start"
      >
        <CodeBlockDemo />
      </FamilyShowcaseCard>

      <FamilyShowcaseCard
        slug="marker"
        canvasClassName="items-stretch justify-start"
      >
        <MarkerDemo />
      </FamilyShowcaseCard>

      <FamilyShowcaseCard
        slug="message"
        canvasClassName="items-stretch justify-start"
      >
        <MessageDemo />
      </FamilyShowcaseCard>

      <FamilyShowcaseCard
        slug="message-scroller"
        fullWidth
        canvasClassName="items-stretch justify-start"
      >
        <MessageScrollerDemo />
      </FamilyShowcaseCard>

      <FamilyShowcaseCard
        slug="questionnaire"
        canvasClassName="items-stretch justify-start"
      >
        <QuestionnaireDemo />
      </FamilyShowcaseCard>

      <FamilyShowcaseCard
        slug="trace"
        canvasClassName="items-stretch justify-start"
      >
        <TraceDemo />
      </FamilyShowcaseCard>
    </FamilySection>
  )
}
