// @vitest-environment jsdom
import { act } from "react"
import { MemoryRouter } from "react-router"
import { RootProvider } from "fumadocs-ui/provider/react-router"
import { assert, describe, expect, it, vi } from "vitest"

vi.mock("fumadocs-mdx/macro", () => ({
  defineDocs: () => ({
    toFumadocsSource: () => ({ files: [] }),
  }),
}))

import {
  createTestRoot,
  renderHook,
} from "../../../../../tests/setup/react-client"
import { AIHandoffMenu } from "../../../src/components/ai-handoff-menu"
import { formatRegistryTarget } from "../../../src/lib/cli-command"
import { profileRecipe } from "../../../src/lib/catalog/recipes"
import { usePackageManager } from "../../../src/lib/preferences"
import { source as docsSource } from "../../../src/lib/source"
import { AdaptiveBuilderPlayground } from "../../../src/playgrounds/adaptive-builder-playground"
import RecipePage from "../../../src/routes/recipes.$slug"
import { useCopyFeedback } from "../../../src/shared/clipboard"
import {
  stubGetAnimations,
  stubIntersectionObserver,
  stubMatchMedia,
  stubResizeObserver,
} from "../infra/dom-stubs"

function stubClipboard(writeText: (text: string) => Promise<void>) {
  const originalClipboard = Object.getOwnPropertyDescriptor(
    navigator,
    "clipboard",
  )
  const originalExecCommand = Object.getOwnPropertyDescriptor(
    document,
    "execCommand",
  )
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  })
  Object.defineProperty(document, "execCommand", {
    value: () => false,
    configurable: true,
  })
  return () => {
    if (originalClipboard) {
      Object.defineProperty(navigator, "clipboard", originalClipboard)
    } else {
      Reflect.deleteProperty(navigator, "clipboard")
    }
    if (originalExecCommand) {
      Object.defineProperty(document, "execCommand", originalExecCommand)
    } else {
      Reflect.deleteProperty(document, "execCommand")
    }
  }
}

function deferred() {
  let resolve!: () => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe("useCopyFeedback outcome ownership", () => {
  it("tracks value-scoped success, increments attempt monotonically, and auto-clears after timeoutMs", async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers()
    const restoreClipboard = stubClipboard(async () => {})
    onTestFinished(() => {
      restoreClipboard()
      vi.useRealTimers()
    })

    const hook = renderHook(
      ({ timeoutMs }: { readonly timeoutMs: number }) =>
        useCopyFeedback(timeoutMs),
      { timeoutMs: 1200 },
    )

    expect(hook.current.copied).toBe(false)
    expect(hook.current.copiedValue).toBeNull()
    expect(hook.current.failedValue).toBeNull()
    expect(hook.current.attempt).toBe(0)

    let ok = false
    await act(async () => {
      ok = await hook.current.copy("pnpm add @shadcn-extended/adaptive")
    })
    expect(ok).toBe(true)
    expect(hook.current.copied).toBe(true)
    expect(hook.current.copiedValue).toBe("pnpm add @shadcn-extended/adaptive")
    expect(hook.current.failedValue).toBeNull()
    expect(hook.current.attempt).toBe(1)

    // A different displayed value does not inherit the stale copied status.
    expect(hook.current.copiedValue === "npm install something-else").toBe(
      false,
    )

    // Repeat copy of the same value increments attempt and refreshes the timer.
    await act(async () => {
      vi.advanceTimersByTime(800)
      await hook.current.copy("pnpm add @shadcn-extended/adaptive")
    })
    expect(hook.current.attempt).toBe(2)
    expect(hook.current.copiedValue).toBe("pnpm add @shadcn-extended/adaptive")

    await act(async () => {
      vi.advanceTimersByTime(800)
    })
    expect(hook.current.copied).toBe(true)

    await act(async () => {
      vi.advanceTimersByTime(400)
    })
    expect(hook.current.copied).toBe(false)
    expect(hook.current.copiedValue).toBeNull()
    expect(hook.current.failedValue).toBeNull()
    expect(hook.current.attempt).toBe(2)
  })

  it("clears prior success immediately on failure, cancels its expiry timer, and persists failure until the next attempt", async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers()
    let shouldFail = false
    const restoreClipboard = stubClipboard(async () => {
      if (shouldFail) throw new Error("Permission denied")
    })
    onTestFinished(() => {
      vi.restoreAllMocks()
      restoreClipboard()
      vi.useRealTimers()
    })

    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout")

    const hook = renderHook(
      ({ timeoutMs }: { readonly timeoutMs: number }) =>
        useCopyFeedback(timeoutMs),
      { timeoutMs: 1000 },
    )

    await act(async () => {
      await hook.current.copy("recipe-a")
    })
    expect(hook.current.copied).toBe(true)
    expect(hook.current.copiedValue).toBe("recipe-a")
    expect(hook.current.failedValue).toBeNull()
    expect(hook.current.attempt).toBe(1)
    const expiryCallsBeforeFailure = setTimeoutSpy.mock.calls.filter(
      ([, delay]) => delay === 1000,
    )
    expect(expiryCallsBeforeFailure).toHaveLength(1)
    const expiryTimerId = setTimeoutSpy.mock.results.at(-1)?.value

    shouldFail = true
    await act(async () => {
      vi.advanceTimersByTime(400)
      const ok = await hook.current.copy("recipe-a")
      expect(ok).toBe(false)
    })

    // Failure clears prior success immediately and cancels its expiry timer.
    expect(hook.current.copied).toBe(false)
    expect(hook.current.copiedValue).toBeNull()
    expect(hook.current.failedValue).toBe("recipe-a")
    expect(hook.current.attempt).toBe(2)
    expect(clearTimeoutSpy).toHaveBeenCalledWith(expiryTimerId)

    // Failure persists well past timeoutMs.
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })
    expect(hook.current.failedValue).toBe("recipe-a")
    expect(hook.current.copied).toBe(false)

    // Repeat failure increments attempt so live regions re-announce.
    await act(async () => {
      await hook.current.copy("recipe-a")
    })
    expect(hook.current.failedValue).toBe("recipe-a")
    expect(hook.current.attempt).toBe(3)

    // Subsequent success clears failure immediately.
    shouldFail = false
    await act(async () => {
      await hook.current.copy("recipe-a")
    })
    expect(hook.current.failedValue).toBeNull()
    expect(hook.current.copiedValue).toBe("recipe-a")
    expect(hook.current.copied).toBe(true)
    expect(hook.current.attempt).toBe(4)
  })

  it("allows only the latest-started copy attempt to settle state when promises finish out of order", async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers()
    const pending: Array<ReturnType<typeof deferred>> = []
    const restoreClipboard = stubClipboard(() => {
      const next = deferred()
      pending.push(next)
      return next.promise
    })
    onTestFinished(() => {
      vi.restoreAllMocks()
      restoreClipboard()
      vi.useRealTimers()
    })

    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")

    const hook = renderHook(
      ({ timeoutMs }: { readonly timeoutMs: number }) =>
        useCopyFeedback(timeoutMs),
      { timeoutMs: 1000 },
    )

    // Attempt 1 (slow, will fail) starts before attempt 2 (fast, succeeds).
    let firstCopy!: Promise<boolean>
    let secondCopy!: Promise<boolean>
    await act(async () => {
      firstCopy = hook.current.copy("first")
      secondCopy = hook.current.copy("second")
      pending[1]!.resolve()
      expect(await secondCopy).toBe(true)
    })

    expect(hook.current.copiedValue).toBe("second")
    expect(hook.current.failedValue).toBeNull()
    expect(hook.current.attempt).toBe(1)

    await act(async () => {
      pending[0]!.reject(new Error("stale failure"))
      expect(await firstCopy).toBe(false)
    })

    // Stale failure must not clobber the newer success or bump attempt.
    expect(hook.current.copiedValue).toBe("second")
    expect(hook.current.failedValue).toBeNull()
    expect(hook.current.attempt).toBe(1)

    // Reverse race: attempt 3 (slow, will succeed) starts before attempt 4 (fast, fails).
    let thirdCopy!: Promise<boolean>
    let fourthCopy!: Promise<boolean>
    await act(async () => {
      thirdCopy = hook.current.copy("third")
      fourthCopy = hook.current.copy("fourth")
      pending[3]!.reject(new Error("latest failure"))
      expect(await fourthCopy).toBe(false)
    })

    expect(hook.current.copiedValue).toBeNull()
    expect(hook.current.failedValue).toBe("fourth")
    expect(hook.current.attempt).toBe(2)

    const expiryTimersBeforeStaleSuccess = setTimeoutSpy.mock.calls.filter(
      ([, delay]) => delay === 1000,
    ).length

    await act(async () => {
      pending[2]!.resolve()
      expect(await thirdCopy).toBe(true)
    })

    // Stale success must not overwrite the newer failure or schedule a timer.
    expect(hook.current.copiedValue).toBeNull()
    expect(hook.current.failedValue).toBe("fourth")
    expect(hook.current.attempt).toBe(2)
    expect(
      setTimeoutSpy.mock.calls.filter(([, delay]) => delay === 1000),
    ).toHaveLength(expiryTimersBeforeStaleSuccess)
  })

  it("clears pending expiry timers on unmount and ignores post-unmount settlement", async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers()
    const inFlight = deferred()
    let callCount = 0
    const restoreClipboard = stubClipboard(() => {
      callCount += 1
      return callCount === 1 ? Promise.resolve() : inFlight.promise
    })
    onTestFinished(() => {
      restoreClipboard()
      vi.useRealTimers()
    })

    const root = createTestRoot()
    let latest!: ReturnType<typeof useCopyFeedback>
    function Harness() {
      latest = useCopyFeedback(1500)
      return null
    }
    await root.render(<Harness />)

    await act(async () => {
      await latest.copy("alpha")
    })
    expect(vi.getTimerCount()).toBe(1)

    const pendingCopy = latest.copy("beta")
    root.unmount()
    expect(vi.getTimerCount()).toBe(0)

    await act(async () => {
      inFlight.resolve()
      expect(await pendingCopy).toBe(true)
    })
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe("migrated clipboard feedback consumers", () => {
  it("drives StudioCopyButton status, alert, and repeat re-announcements solely from useCopyFeedback", async ({
    onTestFinished,
  }) => {
    let shouldFail = false
    const restoreClipboard = stubClipboard(async () => {
      if (shouldFail) throw new Error("Permission denied")
    })
    const restoreResizeObserver = stubResizeObserver()
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      restoreResizeObserver()
      restoreClipboard()
    })

    await root.render(
      <AdaptiveBuilderPlayground
        formatRegistryTarget={formatRegistryTarget}
        asMain={false}
      />,
    )

    const findCopyRecipeButton = () =>
      Array.from(
        root.container.querySelectorAll<HTMLButtonElement>("button"),
      ).find(
        (button) =>
          button.textContent?.trim() === "Copy recipe" ||
          button.textContent?.trim() === "Copied recipe",
      )

    const copyButton = findCopyRecipeButton()
    assert.isDefined(copyButton)

    // 1. Success updates button label and announces via role="status" with no alert.
    await act(async () => {
      copyButton.click()
    })
    expect(copyButton.textContent?.trim()).toBe("Copied recipe")
    const statusRegion = Array.from(
      root.container.querySelectorAll<HTMLElement>('[role="status"]'),
    ).find((node) => node.textContent?.includes("Copied recipe to clipboard."))
    assert.isDefined(statusRegion)
    expect(root.container.querySelector('[role="alert"]')).toBeNull()

    // 2. Repeat success swaps the inner span so screen readers re-announce identical text.
    const firstStatusChild = statusRegion.firstElementChild
    await act(async () => {
      copyButton.click()
    })
    expect(statusRegion.firstElementChild).not.toBe(firstStatusChild)
    expect(statusRegion.textContent).toBe("Copied recipe to clipboard.")

    // 3. Failure clears copied status immediately and switches to a single role="alert".
    shouldFail = true
    await act(async () => {
      copyButton.click()
    })
    expect(copyButton.textContent?.trim()).toBe("Copy recipe")
    expect(statusRegion.textContent).toBe("")
    const alertRegion =
      root.container.querySelector<HTMLElement>('[role="alert"]')
    assert.isNotNull(alertRegion)
    expect(alertRegion.textContent).toContain("Couldn’t copy the recipe.")
    expect(alertRegion.textContent).toContain("Open View code")

    // 4. Repeat failure swaps the inner span inside the persistent role="alert".
    const firstAlertChild = alertRegion.firstElementChild
    await act(async () => {
      copyButton.click()
    })
    expect(alertRegion.firstElementChild).not.toBe(firstAlertChild)
    expect(alertRegion.textContent).toContain("Couldn’t copy the recipe.")
  })

  it("binds RecipePage CopyAction status and failure strictly to the current displayed value", async ({
    onTestFinished,
  }) => {
    let shouldFail = false
    const copiedTexts: string[] = []
    const restoreClipboard = stubClipboard(async (text) => {
      if (shouldFail) throw new Error("Permission denied")
      copiedTexts.push(text)
    })
    const restoreGetAnimations = stubGetAnimations()
    const restoreIntersectionObserver = stubIntersectionObserver()
    const restoreMatchMedia = stubMatchMedia()
    const restoreResizeObserver = stubResizeObserver()
    const tree = await docsSource.serializePageTree(docsSource.getPageTree())
    const root = createTestRoot()
    let setPm: ((pm: "pnpm" | "npm" | "yarn" | "bun") => void) | undefined
    function PmBridge() {
      const [, updatePm] = usePackageManager()
      setPm = updatePm
      return null
    }
    onTestFinished(() => {
      root.unmount()
      setPm?.("pnpm")
      restoreResizeObserver()
      restoreMatchMedia()
      restoreIntersectionObserver()
      restoreGetAnimations()
      restoreClipboard()
    })

    await root.render(
      <MemoryRouter initialEntries={["/recipes/edit-profile"]}>
        <RootProvider search={{ enabled: false }} theme={{ enabled: false }}>
          <PmBridge />
          <RecipePage
            loaderData={{
              recipe: profileRecipe,
              source:
                "// #fold\nimport { useId } from 'react'\n// #endfold\nexport function EditProfile() { return null }",
              highlightedHtml:
                "<pre><code>export function EditProfile() {}</code></pre>",
              codeSegments: [
                {
                  kind: "visible",
                  html: "<pre><code>export function EditProfile() {}</code></pre>",
                },
              ],
              tree,
            }}
            params={{ slug: profileRecipe.slug }}
            matches={[] as never}
          />
        </RootProvider>
      </MemoryRouter>,
    )

    const copyRecipeButton = Array.from(
      root.container.querySelectorAll<HTMLButtonElement>("button"),
    ).find((button) => button.textContent?.includes("Copy recipe"))
    assert.isDefined(copyRecipeButton)
    await act(async () => {
      copyRecipeButton.click()
    })
    expect(copiedTexts.at(-1)).toBe(
      "import { useId } from 'react'\nexport function EditProfile() { return null }",
    )

    await act(async () => {
      setPm?.("pnpm")
    })

    const installButton = Array.from(
      root.container.querySelectorAll<HTMLButtonElement>("button"),
    ).find((button) => button.textContent?.includes("Install dependencies"))
    assert.isDefined(installButton)
    const statusRegion =
      installButton.parentElement?.querySelector<HTMLElement>('[role="status"]')
    assert.isNotNull(statusRegion)
    assert.isDefined(statusRegion)

    // 1. Copy succeeds for pnpm command, then switching to npm invalidates stale Copied status.
    await act(async () => {
      installButton.click()
    })
    expect(statusRegion.textContent).toBe("Copied")

    await act(async () => {
      setPm?.("npm")
    })
    expect(statusRegion.textContent).toBe("")

    // 2. Copy fails for npm command, then switching back to pnpm clears stale failure immediately.
    shouldFail = true
    await act(async () => {
      installButton.click()
    })
    expect(statusRegion.textContent).toBe("Select and copy the text below.")

    await act(async () => {
      setPm?.("pnpm")
    })
    expect(statusRegion.textContent).toBe("")
  })

  it("clears AIHandoffMenu copied status on failed retry, scopes errors to the current page, and keeps fetch failures distinct", async ({
    onTestFinished,
  }) => {
    let shouldFailClipboard = false
    let shouldFailFetch = false
    const restoreClipboard = stubClipboard(async () => {
      if (shouldFailClipboard) throw new Error("Permission denied")
    })
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        if (shouldFailFetch) {
          return new Response("Not found", { status: 500 })
        }
        return new Response(`# Markdown for ${String(input)}`, { status: 200 })
      })
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      fetchSpy.mockRestore()
      restoreClipboard()
    })

    await root.render(
      <AIHandoffMenu
        title="Alert Drawer"
        pathname="/docs/components/clipboard-test-a"
      />,
    )

    const getCopyButton = () =>
      root.container.querySelector<HTMLButtonElement>(
        '[data-slot="ai-handoff-copy"]',
      )
    const getStatusRegion = () =>
      root.container.querySelector<HTMLElement>('[role="status"]')

    // 1. Initial copy succeeds.
    await act(async () => {
      getCopyButton()?.click()
    })
    expect(getCopyButton()?.textContent).toContain("Copied")
    expect(getStatusRegion()?.textContent).toBe(
      "Copied Alert Drawer Markdown to clipboard",
    )

    // 2. Failed clipboard retry immediately clears prior "Copied ... Markdown" status.
    shouldFailClipboard = true
    await act(async () => {
      getCopyButton()?.click()
    })
    expect(getCopyButton()?.textContent).toContain("Copy Page")
    expect(getStatusRegion()?.textContent).toBe("Could not copy Markdown")

    // 3. Navigating to another page clears stale clipboard failure without needing an effect.
    await root.render(
      <AIHandoffMenu
        title="Command Panel"
        pathname="/docs/components/clipboard-test-b"
      />,
    )
    expect(getStatusRegion()?.textContent).toBe("")

    // 4. Fetch failure stays distinct from clipboard failure.
    shouldFailClipboard = false
    shouldFailFetch = true
    await act(async () => {
      getCopyButton()?.click()
    })
    expect(getStatusRegion()?.textContent).toBe("Could not load Markdown")
  })
})
