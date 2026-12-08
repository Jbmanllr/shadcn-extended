import { createRequire } from "node:module"
import type { Browser, BrowserContext, Locator, Page } from "playwright"
import { expect } from "vitest"

const require = createRequire(import.meta.url)
const AXE_SCRIPT_PATH = require.resolve("axe-core")

export function getE2eBaseUrl(): string {
  const baseUrl = process.env.E2E_BASE_URL?.trim()
  if (!baseUrl) {
    throw new Error(
      "Missing E2E_BASE_URL. Run via apps/docs/scripts/run-wrangler-e2e.mjs.",
    )
  }
  return baseUrl.replace(/\/+$/, "")
}

export interface MonitoredPageSession {
  readonly context: BrowserContext
  readonly page: Page
  readonly consoleErrors: string[]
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
  } = {},
): Promise<MonitoredPageSession> {
  const context = await browser.newContext({
    viewport: options.viewport ?? { width: 1440, height: 900 },
    ...(options.grantClipboard
      ? { permissions: ["clipboard-read", "clipboard-write"] }
      : {}),
  })
  const page = await context.newPage()
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  const serverErrors: string[] = []

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text())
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
    pageErrors,
    serverErrors,
    assertZeroErrors(label = "page") {
      expect(pageErrors, `${label} uncaught pageerrors`).toEqual([])
      expect(consoleErrors, `${label} console errors`).toEqual([])
      expect(serverErrors, `${label} HTTP 5xx responses`).toEqual([])
    },
    clearErrors() {
      consoleErrors.length = 0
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

export async function runAxeAudit(
  page: Page,
  options: {
    readonly label?: string
    readonly includeRules?: readonly string[]
  } = {},
): Promise<void> {
  await page.addScriptTag({ path: AXE_SCRIPT_PATH })
  const violations = await page.evaluate(async (ruleIds) => {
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

    const runOptions =
      Array.isArray(ruleIds) && ruleIds.length > 0
        ? { runOnly: { type: "rule", values: ruleIds } }
        : {}

    const results = await axe.run(document, runOptions)
    return results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      nodes: v.nodes.map((n) => n.target.join(" > ")),
    }))
  }, options.includeRules ?? null)

  expect(
    violations as AxeViolationSummary[],
    `axe-core violations on ${options.label ?? page.url()}`,
  ).toEqual([])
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
): Promise<number> {
  await page.evaluate(() => {
    const w = window as unknown as {
      __e2eClsTotal?: number
      __e2eClsObserver?: PerformanceObserver
    }
    w.__e2eClsTotal = 0
    w.__e2eClsObserver?.disconnect()
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & {
          value?: number
          hadRecentInput?: boolean
        }
        if (!shift.hadRecentInput && typeof shift.value === "number") {
          w.__e2eClsTotal = (w.__e2eClsTotal ?? 0) + shift.value
        }
      }
    })
    observer.observe({ type: "layout-shift", buffered: false })
    w.__e2eClsObserver = observer
  })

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
