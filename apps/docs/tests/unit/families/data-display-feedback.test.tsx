import fs from "node:fs"
import path from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import { toast as sonnerToast } from "sonner"
import { describe, expect, it } from "vitest"

import { toast as baseToast } from "@/components/ui/toast"

import DataDisplayFamilyPage from "../../../src/families/pages/data-display"
import FeedbackFamilyPage, {
  INITIAL_PROGRESS_VALUE,
  triggerBaseToast,
  triggerSonnerToast,
  updateProgressValue,
} from "../../../src/families/pages/feedback"
import { getFamilySummary } from "../../../src/families/unified-catalog"

const DOCS_SRC_DIR = path.resolve(import.meta.dirname, "../../../src")
const DATA_DISPLAY_SLUGS = [
  "avatar",
  "badge",
  "carousel",
  "chart",
  "item",
  "kbd",
  "table",
] as const
const FEEDBACK_SLUGS = [
  "alert",
  "empty",
  "progress",
  "skeleton",
  "sonner",
  "spinner",
  "toast",
] as const

const FORBIDDEN_FAMILY_IMPORT_RE =
  /from\s+["'](?:\.\.\/)+(?:lib|components|build|routes)(?:\/|["'])/

function extractHeadingLevels(html: string): number[] {
  const levels: number[] = []
  for (const match of html.matchAll(/<h([1-6])\b/g)) {
    levels.push(Number(match[1]))
  }
  return levels
}

function assertValidFamilyHeadingHierarchy(html: string): void {
  const levels = extractHeadingLevels(html)
  expect(levels.length).toBeGreaterThanOrEqual(2)
  expect(levels).not.toContain(1)
  expect(levels[0]).toBe(2)
  for (let index = 1; index < levels.length; index += 1) {
    const prev = levels[index - 1]!
    const current = levels[index]!
    expect(
      current,
      `Heading jumped from h${prev} to h${current}`,
    ).toBeLessThanOrEqual(prev + 1)
  }
}

function renderDataDisplayHtml(): string {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: ["/families/data-display"] },
      createElement(DataDisplayFamilyPage),
    ),
  )
}

describe("DataDisplayFamilyPage (/families/data-display)", () => {
  it("renders all 7 stock data-display primitives with anchors, upstream links, and strict h2->h3 heading hierarchy", () => {
    const summary = getFamilySummary("data-display")
    expect(summary.stock.map((item) => item.name)).toEqual([
      ...DATA_DISPLAY_SLUGS,
    ])

    const html = renderDataDisplayHtml()
    assertValidFamilyHeadingHierarchy(html)

    for (const slug of DATA_DISPLAY_SLUGS) {
      expect(html).toContain(`id="${slug}"`)
      expect(html).toContain(`data-family-card="${slug}"`)
      expect(html).toContain(
        `href="https://ui.shadcn.com/docs/components/base/${slug}"`,
      )
    }

    // Must render live showcases instead of the generic placeholder summary.
    expect(html).not.toContain("View upstream docs")
  })

  it("renders Avatar sizes with AvatarFallback on every avatar plus AvatarBadge and AvatarGroup", () => {
    const html = renderDataDisplayHtml()
    const avatarCount = (html.match(/data-slot="avatar"/g) ?? []).length
    const fallbackCount = (html.match(/data-slot="avatar-fallback"/g) ?? [])
      .length

    expect(avatarCount).toBeGreaterThanOrEqual(6)
    expect(fallbackCount).toBe(avatarCount)
    expect(html).toContain('data-size="sm"')
    expect(html).toContain('data-size="default"')
    expect(html).toContain('data-size="lg"')
    expect(html).toContain('data-slot="avatar-badge"')
    expect(html).toContain('data-slot="avatar-group"')
    expect(html).toContain('data-slot="avatar-group-count"')
  })

  it("renders Badge semantic variants (default, secondary, destructive, outline) with icons", () => {
    const html = renderDataDisplayHtml()
    expect(html).toContain("cn-badge-variant-default")
    expect(html).toContain("cn-badge-variant-secondary")
    expect(html).toContain("cn-badge-variant-destructive")
    expect(html).toContain("cn-badge-variant-outline")
    expect(html).toContain('data-icon="inline-start"')
  })

  it("wraps Carousel in a mobile-safe px-12 horizontal clearance frame with accessible navigation controls", () => {
    const html = renderDataDisplayHtml()
    const frameTag = /<div\b[^>]*data-carousel-frame="true"[^>]*>/.exec(
      html,
    )?.[0]
    expect(frameTag).toBeDefined()
    expect(frameTag).toContain("px-12")
    expect(frameTag).toContain("max-w-md")
    expect(frameTag).toContain("w-full")

    const carouselTag = /<div\b[^>]*data-slot="carousel"[^>]*>/.exec(html)?.[0]
    expect(carouselTag).toBeDefined()
    expect(carouselTag).toMatch(/aria-label="[^"]+"/)

    expect(html).toContain('data-slot="carousel-content"')
    expect(html).toContain('data-slot="carousel-previous"')
    expect(html).toContain('data-slot="carousel-next"')
    expect(
      (html.match(/data-slot="carousel-item"/g) ?? []).length,
    ).toBeGreaterThanOrEqual(3)
  })

  it("caps live Recharts ChartContainer instances to 1-2 with semantic --chart-1/--chart-2 tokens", () => {
    const html = renderDataDisplayHtml()
    const chartCount = (html.match(/data-slot="chart"/g) ?? []).length
    expect(chartCount).toBeGreaterThanOrEqual(1)
    expect(chartCount).toBeLessThanOrEqual(2)
    expect(html).toContain("var(--chart-1)")
    expect(html).toContain("var(--chart-2)")
    expect(html).toContain("recharts-responsive-container")
  })

  it("renders idiomatic ItemGroup with listitem semantics, presentational separators, Kbd groups, and full Table structure", () => {
    const html = renderDataDisplayHtml()

    // ItemGroup -> listitem + presentational separator (axe aria-required-children safe)
    expect(html).toContain('data-slot="item-group"')
    expect(html).toContain('data-slot="item"')
    expect(html).toContain('role="listitem"')
    expect(html).toContain('data-slot="item-media"')
    expect(html).toContain('data-slot="item-content"')
    expect(html).toContain('data-slot="item-title"')
    expect(html).toContain('data-slot="item-description"')
    expect(html).toContain('data-slot="item-actions"')
    const separatorTag = /<div\b[^>]*data-slot="item-separator"[^>]*>/.exec(
      html,
    )?.[0]
    expect(separatorTag).toBeDefined()
    expect(separatorTag).toContain('role="separator"')
    expect(separatorTag).toContain('aria-orientation="horizontal"')

    // Kbd & KbdGroup
    expect(html).toContain('data-slot="kbd-group"')
    expect(
      (html.match(/data-slot="kbd"/g) ?? []).length,
    ).toBeGreaterThanOrEqual(4)

    // Table with overflow container and semantic sections
    expect(html).toContain('data-slot="table-container"')
    expect(html).toContain('data-slot="table"')
    expect(html).toContain('data-slot="table-caption"')
    expect(html).toContain('data-slot="table-header"')
    expect(html).toContain('data-slot="table-body"')
    expect(html).toContain('data-slot="table-footer"')
    expect(html).toContain('data-slot="table-head"')
    expect(html).toContain('data-slot="table-cell"')
  })

  it("obeys the acyclic families DAG and structural file-size budget", () => {
    const filePath = path.join(DOCS_SRC_DIR, "families/pages/data-display.tsx")
    const source = fs.readFileSync(filePath, "utf8")
    expect(source.split("\n").length).toBeLessThan(1500)
    expect(source).not.toMatch(FORBIDDEN_FAMILY_IMPORT_RE)
  })
})

function renderFeedbackHtml(): string {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: ["/families/feedback"] },
      createElement(FeedbackFamilyPage),
    ),
  )
}

describe("FeedbackFamilyPage (/families/feedback)", () => {
  it("renders all 7 stock feedback primitives with anchors, upstream links, and strict h2->h3 heading hierarchy", () => {
    const summary = getFamilySummary("feedback")
    expect(summary.stock.map((item) => item.name)).toEqual([...FEEDBACK_SLUGS])

    const html = renderFeedbackHtml()
    assertValidFamilyHeadingHierarchy(html)

    for (const slug of FEEDBACK_SLUGS) {
      expect(html).toContain(`id="${slug}"`)
      expect(html).toContain(`data-family-card="${slug}"`)
      const expectedHref =
        slug === "sonner"
          ? "https://ui.shadcn.com/docs/components/radix/sonner"
          : `https://ui.shadcn.com/docs/components/base/${slug}`
      expect(html).toContain(`href="${expectedHref}"`)
    }

    // Must render live showcases instead of the generic placeholder summary.
    expect(html).not.toContain("View upstream docs")
  })

  it("renders Alert default and destructive variants plus full Empty state composition", () => {
    const html = renderFeedbackHtml()

    expect(html).toContain("cn-alert-variant-default")
    expect(html).toContain("cn-alert-variant-destructive")
    expect(html).toContain('data-slot="alert-title"')
    expect(html).toContain('data-slot="alert-description"')

    expect(html).toContain('data-slot="empty"')
    expect(html).toContain('data-slot="empty-header"')
    expect(html).toContain('data-slot="empty-icon"')
    expect(html).toContain('data-slot="empty-title"')
    expect(html).toContain('data-slot="empty-description"')
    expect(html).toContain('data-slot="empty-content"')
  })

  it("renders Progress with live value/label and steps, clamps, completes, and resets cleanly", () => {
    const html = renderFeedbackHtml()
    expect(html).toContain('data-slot="progress"')
    expect(html).toContain('data-slot="progress-label"')
    expect(html).toContain('data-slot="progress-value"')
    expect(html).toContain('data-slot="progress-track"')
    expect(html).toContain('data-slot="progress-indicator"')
    expect(html).toContain(`${INITIAL_PROGRESS_VALUE}%`)

    expect(updateProgressValue(60, "increment")).toBe(80)
    expect(updateProgressValue(90, "increment")).toBe(100)
    expect(updateProgressValue(60, "decrement")).toBe(40)
    expect(updateProgressValue(10, "decrement")).toBe(0)
    expect(updateProgressValue(25, "complete")).toBe(100)
    expect(updateProgressValue(100, "reset")).toBe(0)
  })

  it("renders Skeleton placeholders and Spinner sizes including inside disabled Buttons with data-icon", () => {
    const html = renderFeedbackHtml()
    expect(
      (html.match(/data-slot="skeleton"/g) ?? []).length,
    ).toBeGreaterThanOrEqual(6)

    expect(
      (html.match(/data-slot="spinner"/g) ?? []).length,
    ).toBeGreaterThanOrEqual(4)
    expect(html).toMatch(
      /<button\b[^>]*disabled=""[^>]*>[\s\S]*?data-slot="spinner"[\s\S]*?data-icon="inline-start"|<button\b[^>]*disabled=""[^>]*>[\s\S]*?data-icon="inline-start"[\s\S]*?data-slot="spinner"/,
    )
  })

  it("mounts coexisting Base UI Toast and Sonner viewports on distinct corners and triggers both cleanly", () => {
    const html = renderFeedbackHtml()
    // Sonner section renders during SSR with unique accessible label.
    expect(html).toContain('aria-label="Sonner notifications alt+T"')

    // Interactive trigger buttons exist for both Base UI Toast and Sonner.
    expect(html).toContain("Default toast")
    expect(html).toContain("Success toast")
    expect(html).toContain("Action toast")
    expect(html).toContain("Default Sonner")
    expect(html).toContain("Success Sonner")
    expect(html).toContain("Error Sonner")

    // Exercise the real Base UI toast manager cleanly.
    const baseEvents: Array<{
      readonly action: string
      readonly type?: string | undefined
      readonly hasActionProps?: boolean | undefined
    }> = []
    const unsubscribe = baseToast[" subscribe"]((event) => {
      baseEvents.push({
        action: event.action,
        type: event.options?.type,
        hasActionProps: Boolean(event.options?.actionProps),
      })
    })
    try {
      const defaultId = triggerBaseToast("default")
      const successId = triggerBaseToast("success")
      const actionId = triggerBaseToast("action")
      expect(defaultId).toBeTruthy()
      expect(successId).toBeTruthy()
      expect(actionId).toBeTruthy()
      expect(baseEvents).toEqual([
        { action: "add", type: undefined, hasActionProps: false },
        { action: "add", type: "success", hasActionProps: false },
        { action: "add", type: "info", hasActionProps: true },
      ])
      baseToast.close(defaultId)
      baseToast.close(successId)
      baseToast.close(actionId)
    } finally {
      unsubscribe()
    }

    // Exercise the real Sonner toast store cleanly.
    const sonnerDefaultId = triggerSonnerToast("default")
    const sonnerSuccessId = triggerSonnerToast("success")
    const sonnerErrorId = triggerSonnerToast("error")
    expect(sonnerDefaultId).toBeDefined()
    expect(sonnerSuccessId).toBeDefined()
    expect(sonnerErrorId).toBeDefined()
    sonnerToast.dismiss()
  })

  it("aliases BaseToaster and SonnerToaster cleanly, obeys the acyclic DAG, and stays within file-size budget", () => {
    const filePath = path.join(DOCS_SRC_DIR, "families/pages/feedback.tsx")
    const source = fs.readFileSync(filePath, "utf8")
    expect(source.split("\n").length).toBeLessThan(1500)
    expect(source).not.toMatch(FORBIDDEN_FAMILY_IMPORT_RE)
    expect(source).toContain("Toaster as BaseToaster")
    expect(source).toContain("Toaster as SonnerToaster")
    expect(source).toContain('position="bottom-left"')
  })
})
