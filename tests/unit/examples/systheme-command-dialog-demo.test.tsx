import { act, createContext, createElement, use, useState } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { SysthemeCommandDialogProps } from "@/components/ui/systheme-command-dialog"
import {
  subscribeCommandShortcut,
  useCommandShortcut,
} from "@/lib/keyboard-shortcut-store"
import { SysthemeCommandDialogDemo } from "../../../registry/shadcn/examples/pickers/systheme-command-dialog-demo"

import { installFakeClientEnv } from "./demo-test-dom"

interface DialogHarnessRecord {
  readonly shortcut: SysthemeCommandDialogProps["shortcut"]
  open: boolean
}

const commandDemoHarness = vi.hoisted(() => ({
  active: false,
  dialogs: [] as DialogHarnessRecord[],
}))

const StubDialogOpenContext = createContext<boolean>(false)

vi.mock("@/components/ui/systheme-command-dialog", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/components/ui/systheme-command-dialog")
    >()

  function StubCommandDialog({
    shortcut,
    children,
  }: SysthemeCommandDialogProps) {
    const [open, setOpen] = useState(false)
    const [record] = useState<DialogHarnessRecord>(() => {
      const entry: DialogHarnessRecord = { shortcut, open: false }
      commandDemoHarness.dialogs.push(entry)
      return entry
    })
    record.open = open

    useCommandShortcut(shortcut, () => {
      setOpen((prev) => !prev)
    })

    const resolvedChildren =
      typeof children === "function"
        ? children({ payload: undefined })
        : children

    return createElement(
      StubDialogOpenContext,
      { value: open },
      resolvedChildren,
    )
  }

  return {
    ...actual,
    SysthemeCommandDialog(props: SysthemeCommandDialogProps) {
      if (!commandDemoHarness.active) {
        return actual.SysthemeCommandDialog(props)
      }
      return createElement(StubCommandDialog, props)
    },
    SysthemeCommandTrigger(
      props: Parameters<typeof actual.SysthemeCommandTrigger>[0],
    ) {
      if (!commandDemoHarness.active) {
        return actual.SysthemeCommandTrigger(props)
      }
      return createElement("button", { type: "button" }, props.children)
    },
    SysthemeCommandDialogContent(
      props: Parameters<typeof actual.SysthemeCommandDialogContent>[0],
    ) {
      if (!commandDemoHarness.active) {
        return actual.SysthemeCommandDialogContent(props)
      }
      const open = use(StubDialogOpenContext)
      if (!open) {
        return null
      }
      return createElement("div", { role: "dialog", "data-open": "true" })
    },
  }
})

afterEach(() => {
  commandDemoHarness.active = false
  commandDemoHarness.dialogs.length = 0
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("SysthemeCommandDialogDemo (F19 shortcut prop & F32 platform-aware label)", () => {
  it("renders a deterministic platform-neutral SSR shortcut badge (Ctrl/⌘ K) instead of hardcoded ⌘K", () => {
    const first = renderToString(<SysthemeCommandDialogDemo />)
    const second = renderToString(<SysthemeCommandDialogDemo />)

    expect(first).toBe(second)
    expect(first).toContain("Open Command Palette")
    expect(first).not.toMatch(/<h[123]\b/)
    expect(first).not.toContain("data-testid")

    const kbdMatch = first.match(
      /<kbd[^>]*data-slot="kbd"[^>]*>([\s\S]*?)<\/kbd>/,
    )
    expect(kbdMatch).not.toBeNull()
    expect(kbdMatch![0]).toContain('dir="ltr"')
    expect(kbdMatch![0]).toContain("[unicode-bidi:isolate]")
    expect(kbdMatch![1]).toContain("Ctrl/⌘ K")
    expect(kbdMatch![1]).not.toContain(">⌘K<")
  })

  it("updates SSR shortcut badge for custom shortcuts and omits <kbd> when shortcut is disabled", () => {
    const altHtml = renderToString(
      <SysthemeCommandDialogDemo shortcut="mod+j" />,
    )
    const altKbd = altHtml.match(
      /<kbd[^>]*data-slot="kbd"[^>]*>([\s\S]*?)<\/kbd>/,
    )
    expect(altKbd?.[1]).toContain("Ctrl/⌘ J")

    const optionsHtml = renderToString(
      <SysthemeCommandDialogDemo shortcut={{ key: "mod+shift+p" }} />,
    )
    const optionsKbd = optionsHtml.match(
      /<kbd[^>]*data-slot="kbd"[^>]*>([\s\S]*?)<\/kbd>/,
    )
    expect(optionsKbd?.[1]).toContain("Ctrl/⌘ Shift P")

    const disabledHtml = renderToString(
      <SysthemeCommandDialogDemo shortcut={false} />,
    )
    expect(disabledHtml).toContain("Open Command Palette")
    expect(disabledHtml).not.toContain('data-slot="kbd"')

    const disabledOptionsHtml = renderToString(
      <SysthemeCommandDialogDemo shortcut={{ key: "mod+k", enabled: false }} />,
    )
    expect(disabledOptionsHtml).not.toContain('data-slot="kbd"')

    const explicitCtrlHtml = renderToString(
      <SysthemeCommandDialogDemo shortcut="ctrl+k" />,
    )
    expect(
      explicitCtrlHtml.match(
        /<kbd[^>]*data-slot="kbd"[^>]*>([\s\S]*?)<\/kbd>/,
      )?.[1],
    ).toContain("Ctrl+K")

    const plusHtml = renderToString(
      <SysthemeCommandDialogDemo shortcut="mod++" />,
    )
    expect(
      plusHtml.match(/<kbd[^>]*data-slot="kbd"[^>]*>([\s\S]*?)<\/kbd>/)?.[1],
    ).toContain("Ctrl/⌘ +")
  })

  it("displays Ctrl+K on Windows/Linux and ⌘K on Apple platforms after client mount via useSyncExternalStore", async () => {
    const cases = [
      {
        label: "Windows",
        env: {
          platform: "Win32",
          userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        },
        shortcut: undefined,
        expected: "Ctrl+K",
      },
      {
        label: "Linux",
        env: {
          platform: "Linux x86_64",
          userAgent: "Mozilla/5.0 (X11; Linux x86_64)",
        },
        shortcut: "mod+j",
        expected: "Ctrl+J",
      },
      {
        label: "macOS",
        env: {
          platform: "MacIntel",
          userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        },
        shortcut: undefined,
        expected: "⌘K",
      },
      {
        label: "macOS userAgentData",
        env: {
          platform: "",
          userAgent: "Mozilla/5.0",
          userAgentData: { platform: "macOS" },
        },
        shortcut: "mod+shift+p",
        expected: "⇧⌘P",
      },
    ] as const

    for (const testCase of cases) {
      const env = installFakeClientEnv(testCase.env)
      commandDemoHarness.active = true
      commandDemoHarness.dialogs.length = 0
      const root = createRoot(env.container as unknown as HTMLElement)
      try {
        await act(async () => {
          root.render(
            testCase.shortcut === undefined ? (
              <SysthemeCommandDialogDemo />
            ) : (
              <SysthemeCommandDialogDemo shortcut={testCase.shortcut} />
            ),
          )
        })

        const kbdElements = env.container.findAll(
          (el) => el.getAttribute("data-slot") === "kbd",
        )
        expect(kbdElements, testCase.label).toHaveLength(1)
        expect(kbdElements[0]!.textContent, testCase.label).toBe(
          testCase.expected,
        )
      } finally {
        await act(async () => {
          root.unmount()
        })
        commandDemoHarness.active = false
        env.cleanup()
      }
    }
  })

  it("does not hijack a host mod+k SiteSearch listener when shortcut={false} or shortcut='mod+j' is passed", async () => {
    const env = installFakeClientEnv({
      platform: "Linux x86_64",
      userAgent: "Mozilla/5.0 (X11; Linux x86_64)",
    })
    const siteSearchTriggered = vi.fn()
    const unsubscribeSiteSearch = subscribeCommandShortcut(
      "mod+k",
      siteSearchTriggered,
    )

    commandDemoHarness.active = true
    commandDemoHarness.dialogs.length = 0
    const root = createRoot(env.container as unknown as HTMLElement)

    try {
      // 1. Embedded with shortcut={false} (Pickers family page): mod+k stays on site search and trigger omits <kbd>.
      await act(async () => {
        root.render(<SysthemeCommandDialogDemo shortcut={false} />)
      })

      expect(
        env.container.findAll((el) => el.getAttribute("data-slot") === "kbd"),
      ).toHaveLength(0)

      await act(async () => {
        env.win.dispatchKeyDown({ key: "k", code: "KeyK", ctrlKey: true })
      })
      expect(siteSearchTriggered).toHaveBeenCalledTimes(1)
      expect(commandDemoHarness.dialogs[0]?.open).toBe(false)

      // 2. Embedded with shortcut="mod+j": mod+k still hits site search; mod+j toggles the demo palette.
      await act(async () => {
        root.render(<SysthemeCommandDialogDemo shortcut="mod+j" />)
      })

      const kbds = env.container.findAll(
        (el) => el.getAttribute("data-slot") === "kbd",
      )
      expect(kbds).toHaveLength(1)
      expect(kbds[0]!.textContent).toBe("Ctrl+J")

      await act(async () => {
        env.win.dispatchKeyDown({ key: "k", code: "KeyK", ctrlKey: true })
      })
      expect(siteSearchTriggered).toHaveBeenCalledTimes(2)
      expect(commandDemoHarness.dialogs[0]?.open).toBe(false)

      await act(async () => {
        env.win.dispatchKeyDown({ key: "j", code: "KeyJ", ctrlKey: true })
      })
      expect(siteSearchTriggered).toHaveBeenCalledTimes(2)
      expect(commandDemoHarness.dialogs[0]?.open).toBe(true)

      // 3. Standalone default (no shortcut prop): binds mod+k so standalone consumers still open via Mod+K.
      await act(async () => {
        root.render(<SysthemeCommandDialogDemo />)
      })

      const standaloneKbds = env.container.findAll(
        (el) => el.getAttribute("data-slot") === "kbd",
      )
      expect(standaloneKbds).toHaveLength(1)
      expect(standaloneKbds[0]!.textContent).toBe("Ctrl+K")

      await act(async () => {
        env.win.dispatchKeyDown({ key: "k", code: "KeyK", ctrlKey: true })
      })
      expect(siteSearchTriggered).toHaveBeenCalledTimes(2)
      expect(commandDemoHarness.dialogs[0]?.open).toBe(false)
    } finally {
      await act(async () => {
        root.unmount()
      })
      unsubscribeSiteSearch()
      commandDemoHarness.active = false
      env.cleanup()
    }
  })
})
