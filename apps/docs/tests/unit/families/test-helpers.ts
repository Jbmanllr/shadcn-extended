import { createElement, type ReactElement } from "react"
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter, Route, Routes } from "react-router"
import { expect } from "vitest"

import { FamilyShowcaseProvider } from "../../../src/families/family-section"
import FamilyDetailPage from "../../../src/routes/families.$family"

export async function renderStreamToString(
  element: ReactElement,
): Promise<string> {
  const stream = await renderToReadableStream(element)
  await stream.allReady
  return await new Response(stream).text()
}

export async function renderFamilyPage(
  element: ReactElement,
  route: string,
): Promise<string> {
  const tree = createElement(
    MemoryRouter,
    { initialEntries: [route] },
    createElement(
      FamilyShowcaseProvider,
      { pm: "pnpm", setPm: () => {} },
      element,
    ),
  )

  // First pass resolves any React.lazy() boundaries; second pass renders settled in-place markup.
  await renderStreamToString(tree)
  return renderToStaticMarkup(tree)
}

export async function renderFamilyRoute(slug: string): Promise<string> {
  return renderStreamToString(
    createElement(
      MemoryRouter,
      { initialEntries: [`/families/${slug}`] },
      createElement(
        Routes,
        null,
        createElement(Route, {
          path: "/families/:family",
          element: createElement(FamilyDetailPage),
        }),
      ),
    ),
  )
}

export function extractHeadingLevels(html: string): number[] {
  return Array.from(html.matchAll(/<h([1-6])\b/gi), (match) => Number(match[1]))
}

const OPENING_TAG_RE =
  /<[a-zA-Z][a-zA-Z0-9:-]*((?:\s+(?:[^"'>\s]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?))*)\s*\/?>/g
const TAG_ATTR_RE =
  /([a-zA-Z_:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

export function findDuplicateIds(html: string): string[] {
  const counts = new Map<string, number>()
  for (const tagMatch of html.matchAll(OPENING_TAG_RE)) {
    const attrsText = tagMatch[1] ?? ""
    for (const attrMatch of attrsText.matchAll(TAG_ATTR_RE)) {
      if (attrMatch[1]?.toLowerCase() !== "id") {
        continue
      }
      const id = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? ""
      if (id.length > 0) {
        counts.set(id, (counts.get(id) ?? 0) + 1)
      }
    }
  }
  return Array.from(counts.entries())
    .filter(([, count]) => count > 1)
    .map(([id, count]) => `${id} (${count}x)`)
}

export function assertValidHeadingHierarchy(
  html: string,
  options: {
    readonly allowH1: boolean
    readonly label?: string
  },
): number[] {
  const label = options.label ?? "family page"
  const levels = extractHeadingLevels(html)
  expect(levels.length, `${label} must render headings`).toBeGreaterThan(0)

  if (!options.allowH1) {
    expect(
      levels,
      `${label} must not emit <h1> (owned by route shell)`,
    ).not.toContain(1)
    expect(levels[0], `${label} must start with <h2>`).toBe(2)
  } else {
    expect(
      levels.filter((level) => level === 1),
      `${label} must render exactly one <h1>`,
    ).toHaveLength(1)
    expect(levels[0], `${label} must start with <h1>`).toBe(1)
  }

  for (let i = 1; i < levels.length; i += 1) {
    const prev = levels[i - 1]!
    const next = levels[i]!
    expect(
      next,
      `${label} heading jumped from <h${prev}> to <h${next}> in [${levels.join(", ")}]`,
    ).toBeLessThanOrEqual(prev + 1)
  }

  return levels
}

export function extractNavAriaLabels(html: string): string[] {
  return Array.from(html.matchAll(/<nav\b([^>]*)>/gi), (match) => {
    const attrs = match[1] ?? ""
    const labelMatch = /\baria-label="([^"]*)"/i.exec(attrs)
    return labelMatch ? labelMatch[1]!.trim() : ""
  })
}
