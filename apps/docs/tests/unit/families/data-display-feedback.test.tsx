import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import { toast as sonnerToast } from "sonner"
import { beforeAll, describe, expect, it } from "vitest"

import { toast as baseToast } from "@/components/ui/toast"

import DataDisplayFamilyPage from "../../../src/families/pages/data-display"
import FeedbackFamilyPage, {
  INITIAL_PROGRESS_VALUE,
  triggerBaseToast,
  triggerSonnerToast,
  updateProgressValue,
} from "../../../src/families/pages/feedback"
import { getFamilySummary } from "../../../src/families/unified-catalog"
import { assertValidHeadingHierarchy, findDuplicateIds } from "./test-helpers"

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

describe("DataDisplayFamilyPage (/families/data-display)", () => {
  let html = ""

  beforeAll(() => {
    html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/families/data-display"] },
        createElement(DataDisplayFamilyPage),
      ),
    )
  })

  it("renders all 7 stock data-display primitives with anchors, upstream links, unique IDs, and strict h2->h3 heading hierarchy", () => {
    const summary = getFamilySummary("data-display")
    expect(summary.stock.map((item) => item.name)).toEqual([
      ...DATA_DISPLAY_SLUGS,
    ])

    assertValidHeadingHierarchy(html, {
      allowH1: false,
      label: "DataDisplayFamilyPage",
    })
    expect(findDuplicateIds(html)).toEqual([])

    for (const slug of DATA_DISPLAY_SLUGS) {
      expect(html).toContain(`id="${slug}"`)
      expect(html).toContain(`data-family-card="${slug}"`)
      expect(html).toContain(
        `href="https://ui.shadcn.com/docs/components/base/${slug}"`,
      )
    }
  })

  it("renders Avatar sizes with AvatarFallback on every avatar plus AvatarBadge and AvatarGroup", () => {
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
    const badges = html.match(/<span\b[^>]*data-slot="badge"[^>]*>/g) ?? []
    for (const variant of ["default", "secondary", "destructive", "outline"]) {
      expect(
        badges.some((tag) => tag.includes(`data-variant="${variant}"`)),
      ).toBe(true)
    }
    expect(html).toContain('data-icon="inline-start"')
  })

  it("wraps Carousel in a mobile-safe px-12 horizontal clearance frame with accessible navigation controls", () => {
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
    const chartCount = (html.match(/data-slot="chart"/g) ?? []).length
    expect(chartCount).toBeGreaterThanOrEqual(1)
    expect(chartCount).toBeLessThanOrEqual(2)
    expect(html).toContain("var(--chart-1)")
    expect(html).toContain("var(--chart-2)")
    expect(html).toContain("recharts-responsive-container")
  })

  it("renders idiomatic ItemGroup with listitem semantics, presentational separators, Kbd groups, and full Table structure", () => {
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

    expect(html).toContain('data-slot="kbd-group"')
    expect(
      (html.match(/data-slot="kbd"/g) ?? []).length,
    ).toBeGreaterThanOrEqual(4)

    expect(html).toContain('data-slot="table-container"')
    expect(html).toContain('data-slot="table"')
    expect(html).toContain('data-slot="table-caption"')
    expect(html).toContain('data-slot="table-header"')
    expect(html).toContain('data-slot="table-body"')
    expect(html).toContain('data-slot="table-footer"')
    expect(html).toContain('data-slot="table-head"')
    expect(html).toContain('data-slot="table-cell"')
  })
})

describe("FeedbackFamilyPage (/families/feedback)", () => {
  let html = ""

  beforeAll(() => {
    html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/families/feedback"] },
        createElement(FeedbackFamilyPage),
      ),
    )
  })

  it("renders all 7 stock feedback primitives with anchors, upstream links, unique IDs, and strict h2->h3 heading hierarchy", () => {
    const summary = getFamilySummary("feedback")
    expect(summary.stock.map((item) => item.name)).toEqual([...FEEDBACK_SLUGS])

    assertValidHeadingHierarchy(html, {
      allowH1: false,
      label: "FeedbackFamilyPage",
    })
    expect(findDuplicateIds(html)).toEqual([])

    for (const slug of FEEDBACK_SLUGS) {
      expect(html).toContain(`id="${slug}"`)
      expect(html).toContain(`data-family-card="${slug}"`)
      const expectedHref =
        slug === "sonner"
          ? "https://ui.shadcn.com/docs/components/radix/sonner"
          : `https://ui.shadcn.com/docs/components/base/${slug}`
      expect(html).toContain(`href="${expectedHref}"`)
    }
  })

  it("renders Alert default and destructive variants plus full Empty state composition", () => {
    const alerts = html.match(/<div\b[^>]*data-slot="alert"[^>]*>/g) ?? []
    expect(alerts).toEqual(
      expect.arrayContaining([
        expect.stringContaining("text-card-foreground"),
        expect.stringContaining("text-destructive"),
      ]),
    )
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
    expect(html).toContain('aria-label="Sonner notifications alt+T"')

    expect(html).toContain("Default toast")
    expect(html).toContain("Success toast")
    expect(html).toContain("Action toast")
    expect(html).toContain("Default Sonner")
    expect(html).toContain("Success Sonner")
    expect(html).toContain("Error Sonner")

    const defaultId = triggerBaseToast("default")
    const successId = triggerBaseToast("success")
    const actionId = triggerBaseToast("action")
    expect(typeof defaultId).toBe("string")
    expect(defaultId.length).toBeGreaterThan(0)
    expect(typeof successId).toBe("string")
    expect(successId.length).toBeGreaterThan(0)
    expect(typeof actionId).toBe("string")
    expect(actionId.length).toBeGreaterThan(0)
    expect(new Set([defaultId, successId, actionId]).size).toBe(3)
    expect(() => {
      baseToast.close(defaultId)
      baseToast.close(successId)
      baseToast.close(actionId)
    }).not.toThrow()

    const sonnerDefaultId = triggerSonnerToast("default")
    const sonnerSuccessId = triggerSonnerToast("success")
    const sonnerErrorId = triggerSonnerToast("error")
    expect(sonnerDefaultId).toBeDefined()
    expect(sonnerSuccessId).toBeDefined()
    expect(sonnerErrorId).toBeDefined()
    sonnerToast.dismiss()
  })
})
