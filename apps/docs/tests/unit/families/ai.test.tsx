import fs from "node:fs"
import path from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import { beforeAll, describe, expect, it } from "vitest"

import { loadHighlighter } from "../../../../../src/lib/highlighter"
import {
  advancePlanSteps,
  dequeueAgentItem,
  INITIAL_PLAN_STEPS,
  INITIAL_QUEUE_ITEMS,
  resolveToolConfirmation,
} from "../../../src/families/pages/ai/ai-elements-agent"
import {
  CHAT_MODELS,
  CHAT_SUGGESTIONS,
  computeContextUsage,
  INITIAL_CHAT_MESSAGES,
  restoreChatCheckpoint,
  shouldSubmitPromptKeyDown,
  submitChatPrompt,
} from "../../../src/families/pages/ai/ai-elements-chat"
import {
  AI_FILE_TREE,
  filterTestCases,
  findTreeFileByPath,
  INITIAL_EXPANDED_FOLDERS,
  TEST_RESULT_CASES,
  toggleExpandedFolder,
} from "../../../src/families/pages/ai/ai-elements-dev"
import AiFamilyPage from "../../../src/families/pages/ai/index"
import {
  appendScrollerDemoMessage,
  INITIAL_SCROLLER_MESSAGES,
  summarizeQuestionnaireAnswers,
} from "../../../src/families/pages/ai/primitives-conversation"
import {
  AI_SHIKI_LANGUAGES,
  cycleAttachmentState,
  removeAttachmentById,
  toggleBubbleReaction,
} from "../../../src/families/pages/ai/primitives-section"
import {
  assertValidHeadingHierarchy,
  findDuplicateIds,
  renderFamilyRoute,
} from "./test-helpers"

const AI_PAGES_DIR = path.resolve(
  import.meta.dirname,
  "../../../src/families/pages/ai",
)

const STOCK_AI_SLUGS = [
  "attachment",
  "bubble",
  "code-block",
  "marker",
  "message",
  "message-scroller",
  "questionnaire",
  "trace",
] as const

const ALL_21_AI_ELEMENTS = [
  "chat",
  "prompt-input",
  "model-selector",
  "suggestion",
  "message",
  "checkpoint",
  "context",
  "reasoning",
  "chain-of-thought",
  "tool",
  "confirmation",
  "plan",
  "task",
  "queue",
  "subagent",
  "sources",
  "inline-citation",
  "terminal",
  "stack-trace",
  "test-results",
  "file-tree",
] as const

describe("AI family page (/families/ai)", () => {
  let aiHtml = ""

  beforeAll(() => {
    aiHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/families/ai"] },
        createElement(AiFamilyPage),
      ),
    )
  })

  describe("Part 1: 8 stock AI, Chat & Code primitives", () => {
    it("renders dedicated live interactive showcase cards for all 8 stock primitives with anchors, CLI copy, docs links, and prerender-safe CodeBlock lines", () => {
      for (const slug of STOCK_AI_SLUGS) {
        expect(aiHtml).toContain(`id="${slug}"`)
        expect(aiHtml).toContain(`data-family-card="${slug}"`)
        expect(aiHtml).toContain(
          `href="https://ui.shadcn.com/docs/components/base/${slug}"`,
        )
      }

      expect(aiHtml).toContain('data-slot="attachment"')
      expect(aiHtml).toContain('data-slot="attachment-group"')
      expect(aiHtml).toContain('data-slot="bubble"')
      expect(aiHtml).toContain('data-slot="bubble-reactions"')
      expect(aiHtml).toContain('data-slot="code-block"')
      expect(aiHtml).toContain('data-slot="code-block-line"')
      expect(aiHtml).toContain('data-slot="code-block-copy-button"')
      expect(aiHtml).toContain('data-slot="marker"')
      expect(aiHtml).toContain('data-slot="message"')
      expect(aiHtml).toContain('data-slot="message-scroller"')
      expect(aiHtml).toContain('data-slot="message-scroller-button"')
      expect(aiHtml).toContain('data-slot="questionnaire"')
      expect(aiHtml).toContain("Question 1 of 3")
      expect(aiHtml).toContain('data-slot="trace"')
      expect(aiHtml).toContain('data-slot="trace-collapsible"')
    })

    it("limits Shiki highlighting to at most 3 languages (tsx, bash, json) and tokenizes cleanly with dual-theme classes", async () => {
      expect(AI_SHIKI_LANGUAGES).toEqual(["tsx", "bash", "json"])

      for (const lang of AI_SHIKI_LANGUAGES) {
        const highlighter = await loadHighlighter(lang)
        expect(highlighter).not.toBeNull()
        const sample =
          lang === "tsx"
            ? 'export const label = "Base UI"'
            : lang === "bash"
              ? "pnpm dlx shadcn@latest add code-block"
              : '{"style": "base-nova"}'
        const result = highlighter!.highlight(sample)
        expect(result.lines.length).toBeGreaterThan(0)
        const rendered = renderToStaticMarkup(
          createElement("code", null, result.lines[0]),
        )
        expect(rendered).toContain("text-(--shiki-light)")
        expect(rendered).toContain("dark:text-(--shiki-dark)")
      }
    })

    it("updates attachment states, bubble reactions, scroller transcript, and questionnaire summary via pure state transitions", () => {
      expect(cycleAttachmentState("done")).toBe("uploading")
      expect(cycleAttachmentState("uploading")).toBe("processing")
      expect(cycleAttachmentState("processing")).toBe("error")
      expect(cycleAttachmentState("error")).toBe("idle")
      expect(cycleAttachmentState("idle")).toBe("done")

      const initialAttachments = [
        { id: "a", title: "spec.md" },
        { id: "b", title: "tokens.json" },
      ]
      expect(removeAttachmentById(initialAttachments, "a")).toEqual([
        { id: "b", title: "tokens.json" },
      ])

      const initialReactions = [
        { id: "helpful", label: "Helpful", count: 3, active: false },
      ]
      const toggledOn = toggleBubbleReaction(initialReactions, "helpful")
      expect(toggledOn[0]).toMatchObject({ count: 4, active: true })
      const toggledOff = toggleBubbleReaction(toggledOn, "helpful")
      expect(toggledOff[0]).toMatchObject({ count: 3, active: false })

      const nextMessages = appendScrollerDemoMessage(INITIAL_SCROLLER_MESSAGES)
      expect(nextMessages.length).toBe(INITIAL_SCROLLER_MESSAGES.length + 1)

      const summary = summarizeQuestionnaireAnswers({
        surface: "drawer",
        primitives: ["message-scroller", "trace"],
        notes: "Keep WCAG AA contrast",
      })
      expect(summary.surfaceLabel).toBe("Drawer")
      expect(summary.primitiveCount).toBe(2)
      expect(summary.notes).toBe("Keep WCAG AA contrast")
    })

    it("maintains strict h1 -> h2 -> h3 -> h4 heading hierarchy, unique IDs, and unique landmarks on /families/ai", async () => {
      const routeHtml = await renderFamilyRoute("ai")

      assertValidHeadingHierarchy(routeHtml, {
        allowH1: true,
        label: "/families/ai",
      })
      expect(findDuplicateIds(routeHtml)).toEqual([])

      const regionLabels = [
        ...routeHtml.matchAll(/role="region"[^>]*aria-label="([^"]+)"/g),
      ].map((match) => match[1])
      expect(new Set(regionLabels).size).toBe(regionLabels.length)
    })
  })

  describe("Part 2A: Chat, Prompt & Context AI Elements", () => {
    it("renders all 7 chat & prompt AI Elements patterns using stock Base UI primitives", () => {
      expect(aiHtml).toContain("Composed AI Elements (Base UI)")

      for (const pattern of [
        "chat",
        "prompt-input",
        "model-selector",
        "suggestion",
        "message",
        "checkpoint",
        "context",
      ]) {
        expect(aiHtml).toContain(`data-ai-element="${pattern}"`)
      }

      expect(aiHtml).toContain('data-slot="input-group"')
      expect(aiHtml).toContain(
        'aria-label="AI Elements live chat conversation"',
      )
      expect(aiHtml).toContain("Restore checkpoint")
    })

    it("handles chat submission, suggestion dispatch, checkpoint restore, and context token accounting", () => {
      const submitted = submitChatPrompt(INITIAL_CHAT_MESSAGES, {
        prompt: CHAT_SUGGESTIONS[0]!.prompt,
        modelId: CHAT_MODELS[0]!.id,
        effort: "high",
        attachments: ["tokens.json"],
      })

      expect(submitted.messages.length).toBe(INITIAL_CHAT_MESSAGES.length + 2)
      expect(submitted.messages.at(-2)?.role).toBe("user")
      expect(submitted.messages.at(-2)?.text).toBe(CHAT_SUGGESTIONS[0]!.prompt)
      expect(submitted.messages.at(-1)?.role).toBe("assistant")
      expect(submitted.replyChunks.length).toBeGreaterThan(1)

      const blank = submitChatPrompt(INITIAL_CHAT_MESSAGES, {
        prompt: "   ",
        modelId: CHAT_MODELS[0]!.id,
        effort: "medium",
        attachments: [],
      })
      expect(blank.messages).toEqual(INITIAL_CHAT_MESSAGES)
      expect(blank.replyChunks).toEqual([])

      const blockedWhileStreaming = submitChatPrompt(submitted.messages, {
        prompt: CHAT_SUGGESTIONS[1]!.prompt,
        modelId: CHAT_MODELS[0]!.id,
        effort: "high",
        attachments: [],
        isStreaming: true,
      })
      expect(blockedWhileStreaming.messages).toEqual(submitted.messages)
      expect(blockedWhileStreaming.streamingMessageId).toBeNull()
      expect(blockedWhileStreaming.replyChunks).toEqual([])

      expect(
        shouldSubmitPromptKeyDown({
          key: "Enter",
          shiftKey: false,
          isComposing: false,
          keyCode: 13,
          isStreaming: false,
        }),
      ).toBe(true)
      expect(
        shouldSubmitPromptKeyDown({
          key: "Enter",
          shiftKey: false,
          isComposing: false,
          keyCode: 13,
          isStreaming: true,
        }),
      ).toBe(false)
      expect(
        shouldSubmitPromptKeyDown({
          key: "Enter",
          shiftKey: true,
          isComposing: false,
          keyCode: 13,
          isStreaming: false,
        }),
      ).toBe(false)
      expect(
        shouldSubmitPromptKeyDown({
          key: "Enter",
          shiftKey: false,
          isComposing: true,
          keyCode: 13,
          isStreaming: false,
        }),
      ).toBe(false)
      expect(
        shouldSubmitPromptKeyDown({
          key: "Enter",
          shiftKey: false,
          isComposing: false,
          keyCode: 229,
          isStreaming: false,
        }),
      ).toBe(false)

      const restored = restoreChatCheckpoint(
        submitted.messages,
        INITIAL_CHAT_MESSAGES[1]!.id,
      )
      expect(restored).toHaveLength(2)
      expect(restored.at(-1)?.id).toBe(INITIAL_CHAT_MESSAGES[1]!.id)

      const usage = computeContextUsage(submitted.messages, CHAT_MODELS[0]!.id)
      expect(usage.percent).toBeGreaterThan(0)
      expect(usage.percent).toBeLessThanOrEqual(100)
      expect(usage.totalTokens).toBe(
        usage.inputTokens + usage.outputTokens + usage.cachedTokens,
      )
    })
  })

  describe("Part 2B: Agent Reasoning & Execution AI Elements", () => {
    it("renders all 10 agent reasoning, execution, and citation patterns cleanly", () => {
      for (const pattern of [
        "reasoning",
        "chain-of-thought",
        "tool",
        "confirmation",
        "plan",
        "task",
        "queue",
        "subagent",
        "sources",
        "inline-citation",
      ]) {
        expect(aiHtml).toContain(`data-ai-element="${pattern}"`)
      }

      expect(aiHtml).toContain('data-slot="item"')
      expect(aiHtml).toContain("Approve")
      expect(aiHtml).toContain("Deny")
      expect(aiHtml).toContain("(opens in a new tab)")
    })

    it("transitions confirmation approval, plan step progression, and task queue cleanly", () => {
      const approved = resolveToolConfirmation("approved")
      expect(approved).toEqual({
        decision: "approved",
        traceStatus: undefined,
        summary: "Approved shell command: sync:styles --check",
      })

      const denied = resolveToolConfirmation("denied")
      expect(denied).toEqual({
        decision: "denied",
        traceStatus: "error",
        summary: "Denied shell command: sync:styles --check",
      })

      const nextPlan = advancePlanSteps(INITIAL_PLAN_STEPS)
      const completedBefore = INITIAL_PLAN_STEPS.filter(
        (step) => step.state === "done",
      ).length
      const completedAfter = nextPlan.filter(
        (step) => step.state === "done",
      ).length
      expect(completedAfter).toBe(completedBefore + 1)

      const remainingQueue = dequeueAgentItem(
        INITIAL_QUEUE_ITEMS,
        INITIAL_QUEUE_ITEMS[0]!.id,
      )
      expect(remainingQueue).toHaveLength(INITIAL_QUEUE_ITEMS.length - 1)
    })
  })

  describe("Part 2C: Developer Outputs & Shiki Language Cap", () => {
    it("renders terminal, stack-trace, test-results, and file-tree plus all 21 official AI Elements patterns", () => {
      expect(ALL_21_AI_ELEMENTS).toHaveLength(21)
      for (const pattern of ALL_21_AI_ELEMENTS) {
        expect(aiHtml).toContain(`data-ai-element="${pattern}"`)
      }

      expect(aiHtml).toContain('data-variant="destructive"')
      expect(aiHtml).toContain('data-slot="collapsible"')
      expect(aiHtml).toContain("families/pages/ai")
    })

    it("toggles file-tree folders, resolves selected files, and filters test results", () => {
      expect(AI_FILE_TREE.length).toBeGreaterThan(0)
      const collapsed = toggleExpandedFolder(
        INITIAL_EXPANDED_FOLDERS,
        "apps/docs/src/families/pages/ai",
      )
      expect(collapsed.has("apps/docs/src/families/pages/ai")).toBe(false)
      const reopened = toggleExpandedFolder(
        collapsed,
        "apps/docs/src/families/pages/ai",
      )
      expect(reopened.has("apps/docs/src/families/pages/ai")).toBe(true)

      const selected = findTreeFileByPath(
        AI_FILE_TREE,
        "apps/docs/src/families/pages/ai/primitives-section.tsx",
      )
      expect(selected?.name).toBe("primitives-section.tsx")
      expect(selected?.preview.length).toBeGreaterThan(10)

      const allCases = filterTestCases(TEST_RESULT_CASES, "all")
      const failedCases = filterTestCases(TEST_RESULT_CASES, "failed")
      expect(allCases.length).toBeGreaterThan(failedCases.length)
      expect(failedCases.length).toBeGreaterThan(0)
      expect(failedCases.every((entry) => entry.status === "failed")).toBe(true)
    })

    it("caps Shiki languages across ai/ modules to at most 3 (tsx, bash, json)", () => {
      const files = fs
        .readdirSync(AI_PAGES_DIR)
        .filter((name) => /\.(ts|tsx)$/.test(name))
        .sort()

      const detectedShikiLanguages = new Set<string>()
      for (const file of files) {
        const content = fs.readFileSync(path.join(AI_PAGES_DIR, file), "utf8")
        for (const match of content.matchAll(
          /useHighlightedCode\([^,]+,\s*["']([^"']+)["']\)/g,
        )) {
          detectedShikiLanguages.add(match[1]!)
        }
        for (const match of content.matchAll(
          /<HighlightedCodeLines[^>]*language=["']([^"']+)["']/g,
        )) {
          detectedShikiLanguages.add(match[1]!)
        }
      }

      for (const lang of detectedShikiLanguages) {
        expect(["tsx", "bash", "json"]).toContain(lang)
      }
      expect(detectedShikiLanguages.size).toBeLessThanOrEqual(3)
    })
  })
})
