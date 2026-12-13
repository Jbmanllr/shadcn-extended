import { createRequire } from "node:module"
import type { Browser, BrowserContext, Frame, Locator, Page } from "playwright"
import { expect } from "vitest"

const require = createRequire(import.meta.url)
const AXE_SCRIPT_PATH = require.resolve("axe-core")

export function getE2eBaseUrl(): string {
  const baseUrl = process.env.E2E_BASE_URL?.trim()
  if (!baseUrl) {
    throw new Error(
      "Missing E2E_BASE_URL. Run via apps/docs/scripts/run-wrangler-e2e.mjs or run-dev-e2e.mjs.",
    )
  }
  return baseUrl.replace(/\/+$/, "")
}

export interface MonitoredPageSession {
  readonly context: BrowserContext
  readonly page: Page
  readonly consoleErrors: string[]
  readonly consoleWarnings: string[]
  readonly pageErrors: string[]
  readonly serverErrors: string[]
  assertZeroErrors: (label?: string) => void
  clearErrors: () => void
  close: () => Promise<void>
}

export async function createMonitoredPage(
  browser: Browser,
  options: {
    readonly viewport?: { readonly width: number; readonly height: number }
    readonly grantClipboard?: boolean
    readonly hasTouch?: boolean
    readonly timezoneId?: string
  } = {},
): Promise<MonitoredPageSession> {
  const context = await browser.newContext({
    hasTouch: options.hasTouch ?? false,
    ...(options.timezoneId ? { timezoneId: options.timezoneId } : {}),
    viewport: options.viewport ?? { width: 1440, height: 900 },
    ...(options.grantClipboard
      ? { permissions: ["clipboard-read", "clipboard-write"] }
      : {}),
  })
  const page = await context.newPage()
  const consoleErrors: string[] = []
  const consoleWarnings: string[] = []
  const pageErrors: string[] = []
  const serverErrors: string[] = []

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text())
    } else if (msg.type() === "warning") {
      consoleWarnings.push(msg.text())
    }
  })
  page.on("pageerror", (error) => {
    pageErrors.push(error.message)
  })
  page.on("response", (response) => {
    if (response.status() >= 500) {
      serverErrors.push(`${response.status()} ${response.url()}`)
    }
  })

  return {
    context,
    page,
    consoleErrors,
    consoleWarnings,
    pageErrors,
    serverErrors,
    assertZeroErrors(label = "page") {
      expect(pageErrors, `${label} uncaught pageerrors`).toEqual([])
      expect(consoleErrors, `${label} console errors`).toEqual([])
      expect(serverErrors, `${label} HTTP 5xx responses`).toEqual([])
    },
    clearErrors() {
      consoleErrors.length = 0
      consoleWarnings.length = 0
      pageErrors.length = 0
      serverErrors.length = 0
    },
    async close() {
      await context.close()
    },
  }
}

interface AxeViolationSummary {
  readonly id: string
  readonly impact: string | null | undefined
  readonly description: string
  readonly nodes: readonly string[]
}

// Embedded /preview/* iframes render isolated component sandboxes inside a host
// page that already owns top-level <main> and <h1> landmarks (and demos start
// headings at <h4> per docs/agents/domain.md). Keep all WCAG and component rules
// (color-contrast, aria-*, label, button-name, nested-interactive, etc.) active.
const PREVIEW_IFRAME_SHELL_RULES: readonly string[] = [
  "landmark-one-main",
  "page-has-heading-one",
  "region",
]

async function runAxeInFrame(
  frame: Frame,
  options: {
    readonly includeRules?: readonly string[] | undefined
    readonly disableRules?: readonly string[] | undefined
  } = {},
): Promise<AxeViolationSummary[]> {
  const hasAxe = await frame.evaluate(() =>
    Boolean((window as unknown as { axe?: unknown }).axe),
  )
  if (!hasAxe) {
    await frame.addScriptTag({ path: AXE_SCRIPT_PATH })
  }
  return frame.evaluate(
    async ({ ruleIds, disabledRules }) => {
      const axe = (
        window as unknown as {
          axe: {
            run: (
              context: Document,
              opts?: Record<string, unknown>,
            ) => Promise<{
              violations: Array<{
                id: string
                impact?: string | null
                description: string
                nodes: Array<{ target: string[] }>
              }>
            }>
          }
        }
      ).axe

      const explicitRuleSet = new Set(Array.isArray(ruleIds) ? ruleIds : [])
      const rulesConfig: Record<string, { enabled: boolean }> = {}
      if (Array.isArray(disabledRules)) {
        for (const ruleId of disabledRules) {
          if (!explicitRuleSet.has(ruleId)) {
            rulesConfig[ruleId] = { enabled: false }
          }
        }
      }

      const runOptions: Record<string, unknown> = {
        iframes: false,
        ...(Array.isArray(ruleIds) && ruleIds.length > 0
          ? { runOnly: { type: "rule", values: ruleIds } }
          : {}),
        ...(Object.keys(rulesConfig).length > 0 ? { rules: rulesConfig } : {}),
      }

      const results = await axe.run(document, runOptions)
      return results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        description: v.description,
        nodes: v.nodes.map((n) => n.target.join(" > ")),
      }))
    },
    {
      ruleIds: options.includeRules ?? null,
      disabledRules: options.disableRules ?? null,
    },
  )
}

interface SameOriginChildFrame {
  readonly frame: Frame
  readonly pathname: string
  readonly isPreview: boolean
}

function getSameOriginChildFrames(page: Page): SameOriginChildFrame[] {
  let pageOrigin: string
  try {
    pageOrigin = new URL(page.url()).origin
  } catch {
    return []
  }

  const children: SameOriginChildFrame[] = []
  for (const frame of page.frames()) {
    if (frame === page.mainFrame() || frame.isDetached()) {
      continue
    }
    const frameUrl = frame.url()
    if (!frameUrl || frameUrl === "about:blank") {
      continue
    }
    let parsedFrameUrl: URL
    try {
      parsedFrameUrl = new URL(frameUrl)
    } catch {
      continue
    }
    if (parsedFrameUrl.origin !== pageOrigin) {
      continue
    }
    children.push({
      frame,
      pathname: parsedFrameUrl.pathname,
      isPreview:
        parsedFrameUrl.pathname === "/preview" ||
        parsedFrameUrl.pathname.startsWith("/preview/"),
    })
  }
  return children
}

export async function runAxeAudit(
  page: Page,
  options: {
    readonly label?: string
    readonly includeRules?: readonly string[]
  } = {},
): Promise<void> {
  const baseLabel = options.label ?? page.url()
  const mainViolations = await runAxeInFrame(page.mainFrame(), {
    includeRules: options.includeRules,
  })
  expect(mainViolations, `axe-core violations on ${baseLabel}`).toEqual([])

  for (const { frame, pathname, isPreview } of getSameOriginChildFrames(page)) {
    await frame.waitForLoadState("domcontentloaded").catch(() => {})
    if (frame.isDetached()) {
      continue
    }
    const frameViolations = await runAxeInFrame(frame, {
      includeRules: options.includeRules,
      disableRules: isPreview ? PREVIEW_IFRAME_SHELL_RULES : undefined,
    })
    expect(
      frameViolations,
      `axe-core violations on ${baseLabel} [iframe ${pathname}]`,
    ).toEqual([])
  }
}

export async function getModShortcutKey(page: Page): Promise<string> {
  const isApple = await page.evaluate(() =>
    /mac|iphone|ipad|ipod/i.test(navigator.platform),
  )
  return isApple ? "Meta+k" : "Control+k"
}

export async function waitForPreviewReady(previewRoot: Locator): Promise<void> {
  const iframe = previewRoot.locator(
    'iframe[data-slot="component-preview-iframe"]',
  )
  await iframe.waitFor({ state: "visible", timeout: 15_000 })
  const telemetry = previewRoot.locator('[data-slot="preview-telemetry"]')
  await expect
    .poll(async () => (await telemetry.textContent()) ?? "", {
      timeout: 15_000,
    })
    .not.toContain("connecting")
}

export async function measureClsDuringAction(
  page: Page,
  action: () => Promise<void>,
  options: {
    readonly includeRecentInput?: boolean
    readonly ignoreSourcesInside?: string
  } = {},
): Promise<number> {
  const includeRecentInput = Boolean(options.includeRecentInput)
  const ignoreSourcesInside = options.ignoreSourcesInside ?? null
  await page.evaluate(
    ({ countRecentInput, ignoredContainerSelector }) => {
      const w = window as unknown as {
        __e2eClsTotal?: number
        __e2eClsObserver?: PerformanceObserver
      }
      w.__e2eClsTotal = 0
      w.__e2eClsObserver?.disconnect()
      const isStrictlyInsideIgnored = (node: Node | null): boolean => {
        if (!ignoredContainerSelector || !node) {
          return false
        }
        const el = node instanceof Element ? node : node.parentElement
        if (!el) {
          return false
        }
        return Boolean(el.closest(ignoredContainerSelector))
      }
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & {
            value?: number
            hadRecentInput?: boolean
            sources?: ReadonlyArray<{ readonly node: Node | null }>
          }
          if (
            (countRecentInput || !shift.hadRecentInput) &&
            typeof shift.value === "number"
          ) {
            const sources = Array.isArray(shift.sources) ? shift.sources : []
            if (
              ignoredContainerSelector &&
              sources.length > 0 &&
              sources.every((source) => isStrictlyInsideIgnored(source.node))
            ) {
              continue
            }
            w.__e2eClsTotal = (w.__e2eClsTotal ?? 0) + shift.value
          }
        }
      })
      observer.observe({ type: "layout-shift", buffered: false })
      w.__e2eClsObserver = observer
    },
    {
      countRecentInput: includeRecentInput,
      ignoredContainerSelector: ignoreSourcesInside,
    },
  )

  await action()

  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const w = window as unknown as {
              __e2eClsTotal?: number
              __e2eClsObserver?: PerformanceObserver
            }
            w.__e2eClsObserver?.disconnect()
            resolve(w.__e2eClsTotal ?? 0)
          })
        })
      }),
  )
}

export async function assertRootCssTokens(
  page: Page,
  label = "page",
): Promise<void> {
  const tokens = await page.evaluate(() => {
    const styles = getComputedStyle(document.documentElement)
    return {
      spacing: styles.getPropertyValue("--spacing").trim(),
      textSm: styles.getPropertyValue("--text-sm").trim(),
      radiusSm: styles.getPropertyValue("--radius-sm").trim(),
      radiusMd: styles.getPropertyValue("--radius-md").trim(),
      radiusXl: styles.getPropertyValue("--radius-xl").trim(),
      radius4xl: styles.getPropertyValue("--radius-4xl").trim(),
    }
  })
  expect(tokens.spacing, `${label} --spacing token`).toMatch(/^0?\.25rem$/)
  expect(tokens.textSm, `${label} --text-sm token`).toMatch(/^0?\.875rem$/)
  expect(tokens.radiusSm, `${label} --radius-sm token`).not.toBe("")
  expect(tokens.radiusMd, `${label} --radius-md token`).not.toBe("")
  expect(tokens.radiusXl, `${label} --radius-xl token`).not.toBe("")
  expect(tokens.radius4xl, `${label} --radius-4xl token`).not.toBe("")
}

export async function assertFaviconServed(
  page: Page,
  baseUrl: string,
): Promise<void> {
  const iconHref = await page
    .locator('head link[rel="icon"]')
    .first()
    .getAttribute("href")
  expect(iconHref).toBe("/favicon.svg")
  const res = await page.request.get(`${baseUrl}/favicon.svg`)
  expect(res.status()).toBe(200)
  expect(res.headers()["content-type"]).toContain("image/svg+xml")
}

export async function assertNavbarGeometry(
  page: Page,
  options: { readonly desktop: boolean; readonly label?: string },
): Promise<void> {
  const label = options.label ?? page.url()
  const metrics = await page.evaluate(() => {
    const overflowX =
      document.documentElement.scrollWidth - window.innerWidth > 0
    const content = document.querySelector<HTMLElement>(
      '[data-slot="navbar-content"]',
    )
    const contentRect = content?.getBoundingClientRect()
    const navList =
      content?.querySelector<HTMLElement>('[data-slot="navbar-list"]') ?? null
    const navListGap = navList
      ? parseFloat(getComputedStyle(navList).columnGap || "0") ||
        parseFloat(getComputedStyle(navList).gap || "0")
      : 0

    const links = Array.from(
      content?.querySelectorAll<HTMLElement>('[data-slot="navbar-link"]') ?? [],
    )
      .map((el) => {
        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        return {
          text: (el.textContent ?? "").trim(),
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
          paddingLeft: parseFloat(cs.paddingLeft || "0"),
          paddingRight: parseFloat(cs.paddingRight || "0"),
        }
      })
      .filter((item) => item.width > 0 && item.height > 0)

    const controls = Array.from(
      content?.querySelectorAll<HTMLElement>(
        '[data-slot="site-search-trigger"], [role="radiogroup"][aria-label="Theme"], [aria-label="Design style"], [data-slot="navbar-link"], [data-slot="mobile-nav-trigger"]',
      ) ?? [],
    )
      .map((el) => {
        const r = el.getBoundingClientRect()
        return {
          name:
            el.getAttribute("data-slot") ||
            el.getAttribute("aria-label") ||
            el.tagName,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        }
      })
      .filter((item) => item.width > 0 && item.height > 0)

    const actionsEl =
      content?.querySelector<HTMLElement>('[data-slot="navbar-actions"]') ??
      null
    const actionsRect = actionsEl?.getBoundingClientRect()
    const navEl =
      content?.querySelector<HTMLElement>('[data-slot="navbar-nav"]') ?? null
    const navRect = navEl?.getBoundingClientRect()

    return {
      overflowX,
      contentHeight: contentRect?.height ?? 0,
      contentTop: contentRect?.top ?? 0,
      contentBottom: contentRect?.bottom ?? 0,
      navRight: navRect?.right ?? 0,
      actionsLeft: actionsRect?.left ?? 0,
      navListGap,
      links,
      controls,
    }
  })

  expect(metrics.overflowX, `${label} horizontal overflow`).toBe(false)
  expect(
    metrics.contentHeight,
    `${label} [data-slot="navbar-content"] height`,
  ).toBeGreaterThanOrEqual(52)

  for (const ctrl of metrics.controls) {
    const topClearance = ctrl.top - metrics.contentTop
    const bottomClearance = metrics.contentBottom - ctrl.bottom
    expect(
      topClearance,
      `${label} ${ctrl.name} top breathing room`,
    ).toBeGreaterThanOrEqual(6)
    expect(
      bottomClearance,
      `${label} ${ctrl.name} bottom breathing room`,
    ).toBeGreaterThanOrEqual(6)
  }

  if (options.desktop) {
    expect(
      metrics.navListGap,
      `${label} [data-slot="navbar-list"] gap`,
    ).toBeGreaterThan(0)
    expect(
      metrics.links.length,
      `${label} visible navbar links`,
    ).toBeGreaterThanOrEqual(4)
    for (const link of metrics.links) {
      expect(
        link.height,
        `${label} link "${link.text}" height`,
      ).toBeGreaterThanOrEqual(32)
      expect(
        link.paddingLeft,
        `${label} link "${link.text}" paddingLeft`,
      ).toBeGreaterThan(0)
      expect(
        link.paddingRight,
        `${label} link "${link.text}" paddingRight`,
      ).toBeGreaterThan(0)
    }
    for (let i = 1; i < metrics.links.length; i += 1) {
      const prev = metrics.links[i - 1]!
      const next = metrics.links[i]!
      expect(
        next.left - prev.right,
        `${label} gap between "${prev.text}" and "${next.text}"`,
      ).toBeGreaterThanOrEqual(2)
    }
    const lastLink = metrics.links[metrics.links.length - 1]
    if (lastLink && metrics.actionsLeft > 0) {
      expect(
        metrics.actionsLeft - lastLink.right,
        `${label} clearance between rightmost link "${lastLink.text}" and navbar actions`,
      ).toBeGreaterThanOrEqual(4)
    }
    if (lastLink && metrics.navRight > 0) {
      expect(
        lastLink.right,
        `${label} rightmost link "${lastLink.text}" must not clip past navbar-nav`,
      ).toBeLessThanOrEqual(metrics.navRight + 1)
    }
  } else {
    const mobileTrigger = metrics.controls.find(
      (ctrl) => ctrl.name === "mobile-nav-trigger",
    )
    expect(
      mobileTrigger,
      `${label} must render visible [data-slot="mobile-nav-trigger"] on non-desktop viewports`,
    ).toBeDefined()
    expect(
      mobileTrigger?.width ?? 0,
      `${label} [data-slot="mobile-nav-trigger"] width`,
    ).toBeGreaterThanOrEqual(24)
    expect(
      mobileTrigger?.height ?? 0,
      `${label} [data-slot="mobile-nav-trigger"] height`,
    ).toBeGreaterThanOrEqual(24)
  }
}

export async function assertDocsLayoutGeometry(
  page: Page,
  options: { readonly desktop: boolean; readonly label?: string },
): Promise<void> {
  const label = options.label ?? page.url()
  const metrics = await page.evaluate(() => {
    const overflowX =
      document.documentElement.scrollWidth - window.innerWidth > 0
    const ndPage = document.querySelector<HTMLElement>("#nd-page")
    const ndPageRect = ndPage?.getBoundingClientRect()
    const ndToc = document.querySelector<HTMLElement>("#nd-toc")
    const ndTocRect = ndToc?.getBoundingClientRect()
    const ndTocStyle = ndToc ? getComputedStyle(ndToc) : null

    const h1Rect = document
      .querySelector<HTMLElement>("#nd-page h1")
      ?.getBoundingClientRect()
    const badgesRect = document
      .querySelector<HTMLElement>('[data-slot="docs-component-badges"]')
      ?.getBoundingClientRect()
    const handoffBtn = document.querySelector<HTMLElement>(
      '[data-slot="ai-handoff-control"]',
    )
    const handoffRect = handoffBtn?.getBoundingClientRect()

    const tocText = ndToc?.textContent ?? ""
    const bodyHasObjectObject = (document.body.innerText ?? "").includes(
      "[object Object]",
    )

    const nestedSidebarLink = document.querySelector<HTMLElement>(
      '#nd-sidebar a[href^="/docs/components/"], #nd-sidebar a[href^="/docs/guides/"]',
    )
    const sidebarPaddingStart = nestedSidebarLink
      ? parseFloat(
          getComputedStyle(nestedSidebarLink).paddingInlineStart || "0",
        )
      : 0

    const rectsOverlap = (
      a: DOMRect | undefined,
      b: DOMRect | undefined,
    ): boolean => {
      if (!a || !b || a.width === 0 || b.width === 0) return false
      return !(
        a.right <= b.left + 1 ||
        b.right <= a.left + 1 ||
        a.bottom <= b.top + 1 ||
        b.bottom <= a.top + 1
      )
    }

    return {
      overflowX,
      ndPageWidth: ndPageRect?.width ?? 0,
      ndPageRight: ndPageRect?.right ?? 0,
      ndTocLeft: ndTocRect?.left ?? 0,
      ndTocWidth: ndTocRect?.width ?? 0,
      ndTocDisplay: ndTocStyle?.display ?? "none",
      tocHasObjectObject: tocText.includes("[object Object]"),
      bodyHasObjectObject,
      sidebarPaddingStart,
      handoffWidth: handoffRect?.width ?? 0,
      handoffHeight: handoffRect?.height ?? 0,
      overlapTitleBadges: rectsOverlap(h1Rect, badgesRect),
      overlapTitleHandoff: rectsOverlap(h1Rect, handoffRect),
      overlapBadgesHandoff: rectsOverlap(badgesRect, handoffRect),
      overlapPageToc:
        ndTocStyle?.display !== "none" && rectsOverlap(ndPageRect, ndTocRect),
    }
  })

  expect(metrics.overflowX, `${label} horizontal overflow`).toBe(false)
  expect(
    metrics.handoffWidth,
    `${label} [data-slot="ai-handoff-control"] rendered width`,
  ).toBeGreaterThan(0)
  expect(
    metrics.handoffHeight,
    `${label} [data-slot="ai-handoff-control"] rendered height`,
  ).toBeGreaterThan(0)
  expect(
    metrics.tocHasObjectObject,
    `${label} TOC contains [object Object]`,
  ).toBe(false)
  expect(
    metrics.bodyHasObjectObject,
    `${label} body contains [object Object]`,
  ).toBe(false)
  expect(metrics.overlapTitleBadges, `${label} title/badges overlap`).toBe(
    false,
  )
  expect(metrics.overlapTitleHandoff, `${label} title/handoff overlap`).toBe(
    false,
  )
  expect(metrics.overlapBadgesHandoff, `${label} badges/handoff overlap`).toBe(
    false,
  )

  if (options.desktop) {
    expect(
      metrics.ndPageWidth,
      `${label} desktop #nd-page width`,
    ).toBeGreaterThanOrEqual(600)
    expect(
      metrics.overlapPageToc,
      `${label} desktop #nd-page / #nd-toc overlap`,
    ).toBe(false)
    expect(
      metrics.ndTocLeft,
      `${label} desktop #nd-toc starts after #nd-page`,
    ).toBeGreaterThanOrEqual(metrics.ndPageRight - 2)
    expect(
      metrics.sidebarPaddingStart,
      `${label} sidebar nested item paddingInlineStart`,
    ).toBeGreaterThanOrEqual(12)
  } else {
    expect(
      metrics.ndPageWidth,
      `${label} mobile #nd-page width`,
    ).toBeGreaterThanOrEqual(320)
    expect(metrics.ndTocDisplay, `${label} mobile #nd-toc hidden`).toBe("none")
  }
}

async function waitForCssTransitions(frame: Frame): Promise<void> {
  if (frame.isDetached()) {
    return
  }
  await frame
    .evaluate(async () => {
      await Promise.race([
        (async () => {
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve()),
          )
          if (typeof document.getAnimations !== "function") {
            return
          }
          const transitions = document
            .getAnimations()
            .filter(
              (anim) =>
                anim.playState === "running" &&
                typeof (anim as CSSTransition).transitionProperty === "string",
            )
          await Promise.all(
            transitions.map((anim) => anim.finished.catch(() => {})),
          )
        })(),
        new Promise<void>((resolve) => setTimeout(resolve, 500)),
      ])
    })
    .catch(() => {})
}

export async function setColorTheme(
  page: Page,
  theme: "light" | "dark",
): Promise<void> {
  const wantDark = theme === "dark"
  await page.locator(`[data-theme-option="${theme}"]`).click()
  await expect
    .poll(async () =>
      page.evaluate(() => document.documentElement.classList.contains("dark")),
    )
    .toBe(wantDark)

  await waitForCssTransitions(page.mainFrame())

  for (const { frame, isPreview } of getSameOriginChildFrames(page)) {
    if (isPreview) {
      await expect
        .poll(async () =>
          frame.isDetached()
            ? wantDark
            : frame.evaluate(() =>
                document.documentElement.classList.contains("dark"),
              ),
        )
        .toBe(wantDark)
    }
    await waitForCssTransitions(frame)
  }
}

export async function waitForFamilyPageReady(
  page: Page,
  slug: string,
): Promise<void> {
  await page.locator(`[data-family-page="${slug}"]`).waitFor({
    state: "visible",
    timeout: 15_000,
  })
  await expect
    .poll(async () => page.locator('[aria-busy="true"]').count(), {
      timeout: 15_000,
    })
    .toBe(0)
  await expect
    .poll(
      async () =>
        page.evaluate(
          () =>
            document.querySelectorAll(
              '[role="combobox"][aria-expanded="true"]:not([aria-controls])',
            ).length,
        ),
      { timeout: 15_000 },
    )
    .toBe(0)

  if (slug === "ai") {
    // Wait for async Shiki highlighter tokens before running axe-core contrast checks.
    await expect
      .poll(
        async () =>
          page
            .locator(
              '[data-slot="code-block-content"] code span[style*="--shiki-light"]',
            )
            .count(),
        { timeout: 15_000 },
      )
      .toBeGreaterThan(0)
  }
}

export async function assertFamilyAnchorsPresent(
  page: Page,
  expectedSlugs: readonly string[],
  label: string,
): Promise<void> {
  const missing = await page.evaluate((slugs) => {
    return slugs.filter((slug) => document.getElementById(slug) === null)
  }, expectedSlugs)

  expect(missing, `${label} missing #slug anchors`).toEqual([])
}

const HEAVY_CHUNK_URL_RE =
  /(?:^|\/)(?:recharts|shiki|github-dark|github-light|shellscript)(?:[-_.][^/?]*)?\.js(?:\?|$)|\/families\/pages\/(?:data-display|ai)(?:\/|\.(?:ts|tsx|js))|\/node_modules\/.*\/(?:recharts|shiki)\//i
const HEAVY_CHUNK_BODY_RE =
  /\brecharts-(?:wrapper|surface|cartesian-grid|bar-rectangle)\b|\b(?:createHighlighterCore|createJavaScriptRegexEngine|ShikiError)\b/

export interface JsRequestTracker {
  readonly urls: string[]
  readonly detach: () => void
}

export function trackRequestedJsUrls(page: Page): JsRequestTracker {
  const urls: string[] = []
  const onResponse = (response: {
    url: () => string
    status: () => number
    headers: () => Record<string, string>
  }) => {
    if (response.status() >= 400) {
      return
    }
    const url = response.url()
    const contentType = response.headers()["content-type"] ?? ""
    if (/\.js(?:\?|$)/i.test(url) || contentType.includes("javascript")) {
      urls.push(url)
    }
  }
  page.on("response", onResponse)
  return {
    urls,
    detach: () => {
      page.off("response", onResponse)
    },
  }
}

export async function assertNoHeavyLazyChunksLoaded(
  page: Page,
  requestedJsUrls: readonly string[],
  label: string,
  options: { readonly inspectBodies?: boolean } = {},
): Promise<void> {
  const uniqueUrls = [...new Set(requestedJsUrls)]
  const leakedUrls = uniqueUrls.filter((url) => HEAVY_CHUNK_URL_RE.test(url))
  expect(
    leakedUrls,
    `${label} unexpectedly requested recharts/shiki lazy chunk URLs`,
  ).toEqual([])

  if (options.inspectBodies) {
    const leakedBodies: string[] = []
    for (const url of uniqueUrls) {
      if (!url.includes("/assets/")) {
        continue
      }
      const res = await page.request.get(url)
      if (!res.ok()) {
        continue
      }
      const body = await res.text()
      if (HEAVY_CHUNK_BODY_RE.test(body)) {
        leakedBodies.push(url)
      }
    }
    expect(
      leakedBodies,
      `${label} loaded built JS chunk containing recharts/shiki runtime`,
    ).toEqual([])
  }
}
