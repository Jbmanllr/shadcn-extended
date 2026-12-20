import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  normalizeKeyboardEvent,
  normalizeShortcutKey,
  subscribeCommandShortcut,
  useCommandShortcut,
} from "@/lib/keyboard-shortcut-store"

interface FakeTarget {
  readonly tagName?: string
  readonly isContentEditable?: boolean
  readonly contentEditableAttr?: string | null
  readonly role?: string | null
  readonly parentElement?: FakeTarget | null
  getAttribute?(name: string): string | null
}

function createFakeElement(options: {
  tagName?: string
  isContentEditable?: boolean
  contentEditableAttr?: string | null
  role?: string | null
  parentElement?: FakeTarget | null
}): FakeTarget {
  return {
    tagName: options.tagName ?? "DIV",
    isContentEditable: options.isContentEditable,
    contentEditableAttr: options.contentEditableAttr,
    role: options.role,
    parentElement: options.parentElement ?? null,
    getAttribute(name: string) {
      const lower = name.toLowerCase()
      if (lower === "contenteditable") {
        return options.contentEditableAttr ?? null
      }
      if (lower === "role") {
        return options.role ?? null
      }
      return null
    },
  }
}

function createFakeWindow() {
  const listeners = new Set<EventListener>()
  let addCalls = 0
  let removeCalls = 0

  const win = {
    addEventListener(type: string, listener: EventListener) {
      if (type === "keydown") {
        addCalls += 1
        listeners.add(listener)
      }
    },
    removeEventListener(type: string, listener: EventListener) {
      if (type === "keydown") {
        removeCalls += 1
        listeners.delete(listener)
      }
    },
  }

  function dispatchKeyDown(init: {
    key: string
    code?: string
    metaKey?: boolean
    ctrlKey?: boolean
    altKey?: boolean
    shiftKey?: boolean
    repeat?: boolean
    isComposing?: boolean
    keyCode?: number
    defaultPrevented?: boolean
    target?: FakeTarget | null
    composedPath?: () => unknown[]
  }) {
    let defaultPrevented = init.defaultPrevented ?? false
    const preventDefault = vi.fn(() => {
      defaultPrevented = true
    })

    const event = {
      type: "keydown",
      key: init.key,
      code: init.code ?? "",
      metaKey: init.metaKey ?? false,
      ctrlKey: init.ctrlKey ?? false,
      altKey: init.altKey ?? false,
      shiftKey: init.shiftKey ?? false,
      repeat: init.repeat ?? false,
      isComposing: init.isComposing ?? false,
      keyCode: init.keyCode ?? 0,
      target: init.target ?? createFakeElement({ tagName: "BODY" }),
      ...(init.composedPath !== undefined
        ? { composedPath: init.composedPath }
        : {}),
      get defaultPrevented() {
        return defaultPrevented
      },
      preventDefault,
    } as unknown as KeyboardEvent

    for (const listener of [...listeners]) {
      listener(event)
    }

    return {
      event,
      preventDefault,
      getDefaultPrevented: () => defaultPrevented,
    }
  }

  return {
    win,
    dispatchKeyDown,
    get addCalls() {
      return addCalls
    },
    get removeCalls() {
      return removeCalls
    },
    get activeListenerCount() {
      return listeners.size
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("keyboard-shortcut-store", () => {
  it("normalizes shortcut keys with mod resolving to Meta on macOS and Ctrl elsewhere", () => {
    expect(normalizeShortcutKey("mod+k", true)).toBe("meta+k")
    expect(normalizeShortcutKey("mod+k", false)).toBe("ctrl+k")
    expect(normalizeShortcutKey("Shift+Mod+K", true)).toBe("meta+shift+k")
    expect(normalizeShortcutKey("Shift+Mod+K", false)).toBe("ctrl+shift+k")
    expect(normalizeShortcutKey("Cmd+Option+P", true)).toBe("meta+alt+p")
    expect(normalizeShortcutKey("  Ctrl + / ", false)).toBe("ctrl+/")
    expect(normalizeShortcutKey("   ", true)).toBe("")

    const macEvent = {
      key: "K",
      metaKey: true,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
    } as unknown as KeyboardEvent
    expect(normalizeKeyboardEvent(macEvent)).toBe("meta+k")
  })

  it("returns no-op unsubscribe with zero server-side mutable state when window is undefined", () => {
    expect(typeof window).toBe("undefined")

    const serverHandler = vi.fn()
    const unsubServer = subscribeCommandShortcut("mod+k", serverHandler)
    unsubServer()
    expect(serverHandler).not.toHaveBeenCalled()

    function SsrHarness() {
      useCommandShortcut("mod+k", serverHandler)
      useCommandShortcut(false, serverHandler)
      useCommandShortcut(undefined, serverHandler)
      return <div data-ssr="ok" />
    }

    expect(renderToString(<SsrHarness />)).toContain('data-ssr="ok"')

    // Mounting on client later must attach freshly with zero leftover server state.
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const clientHandler = vi.fn()
    const unsubClient = subscribeCommandShortcut("mod+k", clientHandler)
    expect(fake.addCalls).toBe(1)
    expect(fake.activeListenerCount).toBe(1)

    fake.dispatchKeyDown({ key: "k", metaKey: true })
    expect(clientHandler).toHaveBeenCalledTimes(1)
    expect(serverHandler).not.toHaveBeenCalled()

    unsubClient()
    expect(fake.removeCalls).toBe(1)
    expect(fake.activeListenerCount).toBe(0)
  })

  it("attaches exactly 1 window keydown listener across N subscribers and tears it down cleanly at 0", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const h1 = vi.fn()
    const h2 = vi.fn()
    const h3 = vi.fn()

    const u1 = subscribeCommandShortcut("mod+k", h1)
    const u2 = subscribeCommandShortcut("mod+k", h2)
    const u3 = subscribeCommandShortcut("mod+p", h3)

    expect(fake.addCalls).toBe(1)
    expect(fake.removeCalls).toBe(0)
    expect(fake.activeListenerCount).toBe(1)

    u1()
    u1()
    u2()
    expect(fake.removeCalls).toBe(0)
    expect(fake.activeListenerCount).toBe(1)

    fake.dispatchKeyDown({ key: "p", metaKey: true })
    expect(h3).toHaveBeenCalledTimes(1)

    u3()
    expect(fake.removeCalls).toBe(1)
    expect(fake.activeListenerCount).toBe(0)

    const h4 = vi.fn()
    const u4 = subscribeCommandShortcut("mod+k", h4)
    expect(fake.addCalls).toBe(2)
    expect(fake.activeListenerCount).toBe(1)
    u4()
    expect(fake.removeCalls).toBe(2)
    expect(fake.activeListenerCount).toBe(0)
  })

  it("dispatches in LIFO order and restores shadowed handlers on unsubscribe", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "Linux x86_64" })

    const calls: string[] = []
    const uFirst = subscribeCommandShortcut("mod+k", () => {
      calls.push("first")
    })
    const uSecond = subscribeCommandShortcut("mod+k", () => {
      calls.push("second")
    })
    const uThird = subscribeCommandShortcut("mod+k", () => {
      calls.push("third")
    })

    // Non-Apple platform matches Ctrl+K (and ignores Meta+K).
    fake.dispatchKeyDown({ key: "k", metaKey: true })
    expect(calls).toEqual([])

    const res1 = fake.dispatchKeyDown({ key: "k", ctrlKey: true })
    expect(calls).toEqual(["third"])
    expect(res1.preventDefault).toHaveBeenCalledTimes(1)

    uThird()
    fake.dispatchKeyDown({ key: "k", ctrlKey: true })
    expect(calls).toEqual(["third", "second"])

    uSecond()
    fake.dispatchKeyDown({ key: "k", ctrlKey: true })
    expect(calls).toEqual(["third", "second", "first"])

    uFirst()
    expect(fake.activeListenerCount).toBe(0)
  })

  it("ignores events with isComposing or defaultPrevented", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const handler = vi.fn()
    const unsub = subscribeCommandShortcut("mod+k", handler)

    fake.dispatchKeyDown({ key: "k", metaKey: true, isComposing: true })
    fake.dispatchKeyDown({ key: "k", metaKey: true, keyCode: 229 })
    fake.dispatchKeyDown({ key: "k", metaKey: true, defaultPrevented: true })
    expect(handler).not.toHaveBeenCalled()

    fake.dispatchKeyDown({ key: "k", metaKey: true })
    expect(handler).toHaveBeenCalledTimes(1)

    unsub()
  })

  it("defaults ignoreEditable to contenteditable while allowing input/textarea and supporting all/none", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const defaultHandler = vi.fn()
    const unsubDefault = subscribeCommandShortcut("mod+k", defaultHandler)

    const editableDiv = createFakeElement({
      tagName: "DIV",
      isContentEditable: true,
      contentEditableAttr: "true",
    })
    const nestedInEditable = createFakeElement({
      tagName: "SPAN",
      parentElement: editableDiv,
    })
    const nonEditableIsland = createFakeElement({
      tagName: "SPAN",
      isContentEditable: false,
      contentEditableAttr: "false",
      parentElement: editableDiv,
    })
    const inputEl = createFakeElement({ tagName: "INPUT" })
    const textareaEl = createFakeElement({ tagName: "TEXTAREA" })

    // Default ("contenteditable"): suppresses contenteditable + descendants, allows input/textarea + explicit false island.
    fake.dispatchKeyDown({ key: "k", metaKey: true, target: editableDiv })
    fake.dispatchKeyDown({ key: "k", metaKey: true, target: nestedInEditable })
    expect(defaultHandler).not.toHaveBeenCalled()

    fake.dispatchKeyDown({ key: "k", metaKey: true, target: inputEl })
    fake.dispatchKeyDown({ key: "k", metaKey: true, target: textareaEl })
    fake.dispatchKeyDown({
      key: "k",
      metaKey: true,
      target: nonEditableIsland,
    })
    expect(defaultHandler).toHaveBeenCalledTimes(3)
    unsubDefault()

    // ignoreEditable: "all" suppresses input, textarea, select, and contenteditable.
    const allHandler = vi.fn()
    const unsubAll = subscribeCommandShortcut("mod+k", allHandler, {
      ignoreEditable: "all",
    })
    fake.dispatchKeyDown({ key: "k", metaKey: true, target: inputEl })
    fake.dispatchKeyDown({ key: "k", metaKey: true, target: textareaEl })
    fake.dispatchKeyDown({
      key: "k",
      metaKey: true,
      target: createFakeElement({ tagName: "SELECT" }),
    })
    fake.dispatchKeyDown({ key: "k", metaKey: true, target: editableDiv })
    expect(allHandler).not.toHaveBeenCalled()

    fake.dispatchKeyDown({
      key: "k",
      metaKey: true,
      target: createFakeElement({ tagName: "BUTTON" }),
    })
    expect(allHandler).toHaveBeenCalledTimes(1)
    unsubAll()

    // ignoreEditable: "none" fires even inside contenteditable.
    const noneHandler = vi.fn()
    const unsubNone = subscribeCommandShortcut("mod+k", noneHandler, {
      ignoreEditable: "none",
    })
    fake.dispatchKeyDown({ key: "k", metaKey: true, target: editableDiv })
    expect(noneHandler).toHaveBeenCalledTimes(1)
    unsubNone()
  })

  it("ignores repeated keydown events by default and allows opt-in allowRepeat", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const defaultHandler = vi.fn()
    const unsubDefault = subscribeCommandShortcut("mod+k", defaultHandler)

    fake.dispatchKeyDown({ key: "k", metaKey: true, repeat: false })
    fake.dispatchKeyDown({ key: "k", metaKey: true, repeat: true })
    fake.dispatchKeyDown({ key: "k", metaKey: true, repeat: true })
    expect(defaultHandler).toHaveBeenCalledTimes(1)
    unsubDefault()

    const repeatHandler = vi.fn()
    const unsubRepeat = subscribeCommandShortcut("mod+k", repeatHandler, {
      allowRepeat: true,
    })
    fake.dispatchKeyDown({ key: "k", metaKey: true, repeat: false })
    fake.dispatchKeyDown({ key: "k", metaKey: true, repeat: true })
    expect(repeatHandler).toHaveBeenCalledTimes(2)
    unsubRepeat()
  })

  it("defaults ignoreEditable to 'all' for non-modifier shortcuts while keeping 'contenteditable' for modified shortcuts", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const inputEl = createFakeElement({ tagName: "INPUT" })
    const textareaEl = createFakeElement({ tagName: "TEXTAREA" })
    const buttonEl = createFakeElement({ tagName: "BUTTON" })

    const slashHandler = vi.fn()
    const unsubSlash = subscribeCommandShortcut("/", slashHandler)

    fake.dispatchKeyDown({ key: "/", code: "Slash", target: inputEl })
    fake.dispatchKeyDown({ key: "/", code: "Slash", target: textareaEl })
    expect(slashHandler).not.toHaveBeenCalled()

    fake.dispatchKeyDown({ key: "/", code: "Slash", target: buttonEl })
    expect(slashHandler).toHaveBeenCalledTimes(1)
    unsubSlash()

    // Shift-only shortcuts also default to ignoreEditable: "all" so typing "?" in an input is not hijacked.
    const shiftSlashHandler = vi.fn()
    const unsubShiftSlash = subscribeCommandShortcut(
      "shift+/",
      shiftSlashHandler,
    )
    fake.dispatchKeyDown({
      key: "?",
      code: "Slash",
      shiftKey: true,
      target: inputEl,
    })
    expect(shiftSlashHandler).not.toHaveBeenCalled()

    fake.dispatchKeyDown({
      key: "?",
      code: "Slash",
      shiftKey: true,
      target: buttonEl,
    })
    expect(shiftSlashHandler).toHaveBeenCalledTimes(1)
    unsubShiftSlash()
  })

  it("matches shifted punctuation (shift+/ and ?) and macOS Alt/Option keys cleanly", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    // Shifted punctuation: normalizeKeyboardEvent resolves shift+/ via event.code
    expect(
      normalizeKeyboardEvent({
        key: "?",
        code: "Slash",
        ctrlKey: false,
        metaKey: true,
        altKey: false,
        shiftKey: true,
      } as unknown as KeyboardEvent),
    ).toBe("meta+shift+/")

    // macOS Option+P produces key "π" with code "KeyP"
    expect(
      normalizeKeyboardEvent({
        key: "π",
        code: "KeyP",
        ctrlKey: false,
        metaKey: true,
        altKey: true,
        shiftKey: false,
      } as unknown as KeyboardEvent),
    ).toBe("meta+alt+p")

    // macOS Option+E produces key "Dead" with code "KeyE"
    expect(
      normalizeKeyboardEvent({
        key: "Dead",
        code: "KeyE",
        ctrlKey: false,
        metaKey: false,
        altKey: true,
        shiftKey: false,
      } as unknown as KeyboardEvent),
    ).toBe("alt+e")

    const questionHandler = vi.fn()
    const unsubQuestion = subscribeCommandShortcut("?", questionHandler)
    fake.dispatchKeyDown({ key: "?", code: "Slash", shiftKey: true })
    expect(questionHandler).toHaveBeenCalledTimes(1)
    unsubQuestion()

    const optPHandler = vi.fn()
    const unsubOptP = subscribeCommandShortcut("Cmd+Option+P", optPHandler)
    fake.dispatchKeyDown({
      key: "π",
      code: "KeyP",
      metaKey: true,
      altKey: true,
    })
    expect(optPHandler).toHaveBeenCalledTimes(1)
    unsubOptP()
  })

  it("matches mod+k and ctrl+k on Russian, Greek, and Arabic layouts while preserving Latin layouts and raw fallback candidates", () => {
    // Non-Latin modified events resolve via event.code under metaKey / ctrlKey / altKey.
    expect(
      normalizeKeyboardEvent({
        key: "л",
        code: "KeyK",
        ctrlKey: false,
        metaKey: true,
        altKey: false,
        shiftKey: false,
      } as unknown as KeyboardEvent),
    ).toBe("meta+k")
    expect(
      normalizeKeyboardEvent({
        key: "л",
        code: "KeyK",
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
      } as unknown as KeyboardEvent),
    ).toBe("ctrl+k")
    expect(
      normalizeKeyboardEvent({
        key: "κ",
        code: "KeyK",
        ctrlKey: false,
        metaKey: true,
        altKey: false,
        shiftKey: false,
      } as unknown as KeyboardEvent),
    ).toBe("meta+k")
    expect(
      normalizeKeyboardEvent({
        key: "ن",
        code: "KeyK",
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
      } as unknown as KeyboardEvent),
    ).toBe("ctrl+k")
    expect(
      normalizeKeyboardEvent({
        key: "Л",
        code: "KeyK",
        ctrlKey: false,
        metaKey: true,
        altKey: false,
        shiftKey: true,
      } as unknown as KeyboardEvent),
    ).toBe("meta+shift+k")
    expect(
      normalizeKeyboardEvent({
        key: "Dead",
        code: "KeyE",
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
      } as unknown as KeyboardEvent),
    ).toBe("ctrl+e")

    // Latin layout resolution (e.g. AZERTY "a" on physical KeyQ) stays keyed by event.key, not event.code.
    expect(
      normalizeKeyboardEvent({
        key: "a",
        code: "KeyQ",
        ctrlKey: false,
        metaKey: true,
        altKey: false,
        shiftKey: false,
      } as unknown as KeyboardEvent),
    ).toBe("meta+a")

    // Unmodified non-Latin keys do not remap to Latin physical keys.
    expect(
      normalizeKeyboardEvent({
        key: "л",
        code: "KeyK",
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
      } as unknown as KeyboardEvent),
    ).toBe("л")

    // subscribeCommandShortcut dispatches mod+k on macOS across Russian, Greek, and Arabic layouts.
    const fakeMac = createFakeWindow()
    vi.stubGlobal("window", fakeMac.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const macModK = vi.fn()
    const unsubMacModK = subscribeCommandShortcut("mod+k", macModK)
    fakeMac.dispatchKeyDown({ key: "л", code: "KeyK", metaKey: true })
    fakeMac.dispatchKeyDown({ key: "κ", code: "KeyK", metaKey: true })
    fakeMac.dispatchKeyDown({ key: "ن", code: "KeyK", metaKey: true })
    expect(macModK).toHaveBeenCalledTimes(3)
    unsubMacModK()

    // Raw non-Latin fallback candidate still matches when explicitly subscribed.
    const rawCyrillic = vi.fn()
    const unsubRaw = subscribeCommandShortcut("mod+л", rawCyrillic)
    fakeMac.dispatchKeyDown({ key: "л", code: "KeyK", metaKey: true })
    expect(rawCyrillic).toHaveBeenCalledTimes(1)
    unsubRaw()

    // Non-Apple platform dispatches mod+k and ctrl+k across Russian, Greek, and Arabic layouts.
    const fakeLinux = createFakeWindow()
    vi.stubGlobal("window", fakeLinux.win)
    vi.stubGlobal("navigator", { platform: "Linux x86_64" })

    const linuxCtrlK = vi.fn()
    const unsubLinux = subscribeCommandShortcut("mod+k", linuxCtrlK)
    fakeLinux.dispatchKeyDown({ key: "л", code: "KeyK", ctrlKey: true })
    fakeLinux.dispatchKeyDown({ key: "κ", code: "KeyK", ctrlKey: true })
    fakeLinux.dispatchKeyDown({ key: "ن", code: "KeyK", ctrlKey: true })
    expect(linuxCtrlK).toHaveBeenCalledTimes(3)
    unsubLinux()
  })

  it("falls through stacked Escape subscribers in LIFO order strictly when preventDefault is false and event.defaultPrevented remains false", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const calls: string[] = []
    let topConsumes = false
    let middleConsumes = false

    const uFloor = subscribeCommandShortcut(
      "escape",
      (event) => {
        calls.push("floor")
        event.preventDefault()
      },
      { preventDefault: false },
    )
    const uBottom = subscribeCommandShortcut(
      "escape",
      (event) => {
        calls.push("bottom")
        event.preventDefault()
      },
      { preventDefault: false },
    )
    const uMiddle = subscribeCommandShortcut(
      "escape",
      (event) => {
        calls.push("middle")
        if (middleConsumes) {
          event.preventDefault()
        }
      },
      { preventDefault: false },
    )
    const uTop = subscribeCommandShortcut(
      "escape",
      (event) => {
        calls.push("top")
        if (topConsumes) {
          event.preventDefault()
        }
      },
      { preventDefault: false },
    )

    try {
      const res1 = fake.dispatchKeyDown({ key: "Escape" })
      expect(calls).toEqual(["top", "middle", "bottom"])
      expect(res1.getDefaultPrevented()).toBe(true)

      calls.length = 0
      middleConsumes = true
      const res2 = fake.dispatchKeyDown({ key: "Escape" })
      expect(calls).toEqual(["top", "middle"])
      expect(res2.getDefaultPrevented()).toBe(true)

      calls.length = 0
      topConsumes = true
      const res3 = fake.dispatchKeyDown({ key: "Escape" })
      expect(calls).toEqual(["top"])
      expect(res3.getDefaultPrevented()).toBe(true)
    } finally {
      uTop()
      uMiddle()
      uBottom()
      uFloor()
    }
    expect(fake.activeListenerCount).toBe(0)
  })

  it("preserves single-dispatch LIFO behavior for preventDefault: true shortcuts (including CommandPanel mod+k) and non-Escape shortcuts", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const calls: string[] = []

    // Stacked preventDefault: true Escape stops at top subscriber without falling through.
    const uEscLower = subscribeCommandShortcut(
      "escape",
      () => {
        calls.push("esc-lower")
      },
      { preventDefault: false },
    )
    const uEscUpper = subscribeCommandShortcut(
      "escape",
      () => {
        calls.push("esc-upper")
      },
      { preventDefault: true },
    )
    const escRes = fake.dispatchKeyDown({ key: "Escape" })
    expect(calls).toEqual(["esc-upper"])
    expect(escRes.getDefaultPrevented()).toBe(true)
    uEscUpper()
    uEscLower()

    // Stacked mod+k command shortcuts (e.g. CommandPanel) preserve single-dispatch under default preventDefault: true.
    calls.length = 0
    const uCmdLower = subscribeCommandShortcut("mod+k", () => {
      calls.push("cmd-lower")
    })
    const uCmdUpper = subscribeCommandShortcut("mod+k", () => {
      calls.push("cmd-upper")
    })
    const cmdRes = fake.dispatchKeyDown({ key: "k", metaKey: true })
    expect(calls).toEqual(["cmd-upper"])
    expect(cmdRes.getDefaultPrevented()).toBe(true)
    uCmdUpper()
    uCmdLower()

    // Non-Escape shortcut with preventDefault: false still single-dispatches (no fallthrough outside Escape).
    calls.length = 0
    const uSlashLower = subscribeCommandShortcut(
      "/",
      () => {
        calls.push("slash-lower")
      },
      { preventDefault: false },
    )
    const uSlashUpper = subscribeCommandShortcut(
      "/",
      () => {
        calls.push("slash-upper")
      },
      { preventDefault: false },
    )
    const slashRes = fake.dispatchKeyDown({ key: "/", code: "Slash" })
    expect(calls).toEqual(["slash-upper"])
    expect(slashRes.getDefaultPrevented()).toBe(false)
    uSlashUpper()
    uSlashLower()
    expect(fake.activeListenerCount).toBe(0)
  })

  it("suppresses shortcuts on ARIA textbox, combobox, searchbox, and spinbutton widgets under ignoreEditable: 'all' while permitting 'contenteditable' and 'none' policies", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const textbox = createFakeElement({ tagName: "DIV", role: "textbox" })
    const combobox = createFakeElement({ tagName: "DIV", role: "combobox" })
    const searchboxChild = createFakeElement({
      tagName: "SPAN",
      parentElement: createFakeElement({ tagName: "DIV", role: "searchbox" }),
    })
    const spinbutton = createFakeElement({
      tagName: "SPAN",
      role: "spinbutton",
    })
    const spinbuttonChild = createFakeElement({
      tagName: "SPAN",
      parentElement: spinbutton,
    })
    const plainButton = createFakeElement({ tagName: "BUTTON" })

    const escAllHandler = vi.fn()
    const slashAllHandler = vi.fn()
    const contentEditableOnlyHandler = vi.fn()
    const allowAllHandler = vi.fn()

    const unsubEsc = subscribeCommandShortcut("escape", escAllHandler, {
      ignoreEditable: "all",
    })
    const unsubSlash = subscribeCommandShortcut("/", slashAllHandler)
    const unsubContentEditable = subscribeCommandShortcut(
      "k",
      contentEditableOnlyHandler,
      { ignoreEditable: "contenteditable" },
    )
    const unsubNone = subscribeCommandShortcut("j", allowAllHandler, {
      ignoreEditable: "none",
    })

    try {
      for (const target of [
        textbox,
        combobox,
        searchboxChild,
        spinbutton,
        spinbuttonChild,
      ]) {
        const escRes = fake.dispatchKeyDown({ key: "Escape", target })
        const slashRes = fake.dispatchKeyDown({
          key: "/",
          code: "Slash",
          target,
        })
        expect(escRes.getDefaultPrevented()).toBe(false)
        expect(slashRes.getDefaultPrevented()).toBe(false)
      }
      expect(escAllHandler).not.toHaveBeenCalled()
      expect(slashAllHandler).not.toHaveBeenCalled()

      // Non-editable target and null target still dispatch under policy "all"
      const btnEscRes = fake.dispatchKeyDown({
        key: "Escape",
        target: plainButton,
      })
      const btnSlashRes = fake.dispatchKeyDown({
        key: "/",
        code: "Slash",
        target: plainButton,
      })
      fake.dispatchKeyDown({ key: "Escape", target: null })
      expect(btnEscRes.getDefaultPrevented()).toBe(true)
      expect(btnSlashRes.getDefaultPrevented()).toBe(true)
      expect(escAllHandler).toHaveBeenCalledTimes(2)
      expect(slashAllHandler).toHaveBeenCalledTimes(1)

      // Policies "contenteditable" and "none" do not block ARIA editable roles
      fake.dispatchKeyDown({ key: "k", target: textbox })
      fake.dispatchKeyDown({ key: "k", target: spinbutton })
      expect(contentEditableOnlyHandler).toHaveBeenCalledTimes(2)

      fake.dispatchKeyDown({ key: "j", target: textbox })
      fake.dispatchKeyDown({ key: "j", target: spinbutton })
      expect(allowAllHandler).toHaveBeenCalledTimes(2)
    } finally {
      unsubEsc()
      unsubSlash()
      unsubContentEditable()
      unsubNone()
    }
    expect(fake.activeListenerCount).toBe(0)
  })

  it("walks event.composedPath() for open ShadowRoot editable targets, preserves contenteditable=false islands, and falls back to event.target when composedPath is unavailable or empty", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const shadowHost = createFakeElement({ tagName: "MY-WIDGET" })
    const shadowRoot = {} // non-element node in composedPath
    const shadowInput = createFakeElement({ tagName: "INPUT" })
    const shadowEditable = createFakeElement({
      tagName: "DIV",
      isContentEditable: true,
      contentEditableAttr: "true",
    })
    const shadowEditableChild = createFakeElement({
      tagName: "SPAN",
      isContentEditable: true,
    })
    const shadowIsland = createFakeElement({
      tagName: "SPAN",
      isContentEditable: false,
      contentEditableAttr: "false",
    })
    const shadowIslandButton = createFakeElement({
      tagName: "BUTTON",
      isContentEditable: false,
    })

    const slashHandler = vi.fn()
    const modKHandler = vi.fn()
    const unsubSlash = subscribeCommandShortcut("/", slashHandler)
    const unsubModK = subscribeCommandShortcut("mod+k", modKHandler)

    try {
      // Open ShadowRoot <input> retargets event.target to shadowHost, but composedPath() exposes shadowInput
      fake.dispatchKeyDown({
        key: "/",
        code: "Slash",
        target: shadowHost,
        composedPath: () => [shadowInput, shadowRoot, shadowHost],
      })
      expect(slashHandler).not.toHaveBeenCalled()

      // Open ShadowRoot contenteditable suppresses both "/" and "mod+k"
      fake.dispatchKeyDown({
        key: "k",
        metaKey: true,
        target: shadowHost,
        composedPath: () => [
          shadowEditableChild,
          shadowEditable,
          shadowRoot,
          shadowHost,
        ],
      })
      expect(modKHandler).not.toHaveBeenCalled()

      // Explicit contenteditable="false" island inside contenteditable="true" allows shortcuts
      fake.dispatchKeyDown({
        key: "k",
        metaKey: true,
        target: shadowHost,
        composedPath: () => [
          shadowIslandButton,
          shadowIsland,
          shadowEditable,
          shadowRoot,
          shadowHost,
        ],
      })
      expect(modKHandler).toHaveBeenCalledTimes(1)

      fake.dispatchKeyDown({
        key: "/",
        code: "Slash",
        target: shadowInput,
        composedPath: () => [],
      })
      expect(slashHandler).not.toHaveBeenCalled()

      fake.dispatchKeyDown({
        key: "/",
        code: "Slash",
        target: shadowHost,
        composedPath: () => [],
      })
      expect(slashHandler).toHaveBeenCalledTimes(1)
    } finally {
      unsubSlash()
      unsubModK()
    }
  })

  it("parses literal trailing plus shortcuts (mod++, ctrl+shift++, bare +) and dispatches matching events", () => {
    expect(normalizeShortcutKey("mod++", true)).toBe("meta++")
    expect(normalizeShortcutKey("mod++", false)).toBe("ctrl++")
    expect(normalizeShortcutKey("mod + +", true)).toBe("meta++")
    expect(normalizeShortcutKey("ctrl+shift++", true)).toBe("ctrl+shift++")
    expect(normalizeShortcutKey("Shift+Mod++", true)).toBe("meta+shift++")
    expect(normalizeShortcutKey("Shift+Mod++", false)).toBe("ctrl+shift++")
    expect(normalizeShortcutKey("+", true)).toBe("+")
    expect(normalizeShortcutKey(" + ", false)).toBe("+")
    expect(normalizeShortcutKey("mod+", true)).toBe("")

    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const modPlusHandler = vi.fn()
    const barePlusHandler = vi.fn()
    const unsubModPlus = subscribeCommandShortcut("mod++", modPlusHandler)
    const unsubBarePlus = subscribeCommandShortcut("+", barePlusHandler)

    try {
      // Shifted Equal producing "+" with Meta matches "mod++"
      fake.dispatchKeyDown({
        key: "+",
        code: "Equal",
        metaKey: true,
        shiftKey: true,
      })
      expect(modPlusHandler).toHaveBeenCalledTimes(1)
      expect(barePlusHandler).not.toHaveBeenCalled()

      // Direct "+" key with Meta (e.g. numpad or German/JIS layout) matches "mod++"
      fake.dispatchKeyDown({
        key: "+",
        code: "NumpadAdd",
        metaKey: true,
      })
      expect(modPlusHandler).toHaveBeenCalledTimes(2)

      // Bare "+" matches outside editable inputs, ignored inside <input>
      fake.dispatchKeyDown({
        key: "+",
        code: "Equal",
        shiftKey: true,
        target: createFakeElement({ tagName: "INPUT" }),
      })
      expect(barePlusHandler).not.toHaveBeenCalled()

      fake.dispatchKeyDown({
        key: "+",
        code: "Equal",
        shiftKey: true,
        target: createFakeElement({ tagName: "BUTTON" }),
      })
      expect(barePlusHandler).toHaveBeenCalledTimes(1)
    } finally {
      unsubModPlus()
      unsubBarePlus()
    }
    expect(fake.activeListenerCount).toBe(0)
  })

  it("dispatches cross-alias shortcuts (shift+/ vs ? and mod+shift+= vs mod++) in true global LIFO order", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const calls: string[] = []
    const uShiftSlash = subscribeCommandShortcut("shift+/", () => {
      calls.push("shift+/")
    })
    const uQuestion = subscribeCommandShortcut("?", () => {
      calls.push("?")
    })
    const uShiftQuestion = subscribeCommandShortcut("shift+?", () => {
      calls.push("shift+?")
    })

    try {
      fake.dispatchKeyDown({ key: "?", code: "Slash", shiftKey: true })
      expect(calls).toEqual(["shift+?"])

      uShiftQuestion()
      calls.length = 0
      fake.dispatchKeyDown({ key: "?", code: "Slash", shiftKey: true })
      expect(calls).toEqual(["?"])

      uQuestion()
      calls.length = 0
      fake.dispatchKeyDown({ key: "?", code: "Slash", shiftKey: true })
      expect(calls).toEqual(["shift+/"])
    } finally {
      uShiftQuestion()
      uQuestion()
      uShiftSlash()
    }

    // Reverse registration order ("?" first, then "shift+/") dispatches "shift+/" first
    calls.length = 0
    const uOlderQuestion = subscribeCommandShortcut("?", () => {
      calls.push("older:?")
    })
    const uNewerShiftSlash = subscribeCommandShortcut("shift+/", () => {
      calls.push("newer:shift+/")
    })
    try {
      fake.dispatchKeyDown({ key: "?", code: "Slash", shiftKey: true })
      expect(calls).toEqual(["newer:shift+/"])

      uNewerShiftSlash()
      calls.length = 0
      fake.dispatchKeyDown({ key: "?", code: "Slash", shiftKey: true })
      expect(calls).toEqual(["older:?"])
    } finally {
      uNewerShiftSlash()
      uOlderQuestion()
    }

    // Cross-alias LIFO also applies to "mod+shift+=" vs "mod++"
    calls.length = 0
    const uModShiftEq = subscribeCommandShortcut("mod+shift+=", () => {
      calls.push("mod+shift+=")
    })
    const uModPlus = subscribeCommandShortcut("mod++", () => {
      calls.push("mod++")
    })
    try {
      fake.dispatchKeyDown({
        key: "+",
        code: "Equal",
        metaKey: true,
        shiftKey: true,
      })
      expect(calls).toEqual(["mod++"])
    } finally {
      uModPlus()
      uModShiftEq()
    }

    expect(fake.activeListenerCount).toBe(0)
  })

  it("checks subscriber liveness in O(1) without per-entry bucket scans on ignored repeats while preserving unsubscribe-during-dispatch safety", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const unsubs: Array<() => void> = []
    const repeatCalls: number[] = []
    for (let i = 0; i < 200; i += 1) {
      unsubs.push(
        subscribeCommandShortcut(
          "Escape",
          () => {
            repeatCalls.push(i)
          },
          { preventDefault: false, allowRepeat: false },
        ),
      )
    }

    const includesSpy = vi.spyOn(Array.prototype, "includes")
    try {
      fake.dispatchKeyDown({ key: "Escape", repeat: true })
      expect(repeatCalls).toEqual([])
      expect(includesSpy).not.toHaveBeenCalled()
    } finally {
      includesSpy.mockRestore()
      for (const unsub of unsubs) {
        unsub()
      }
    }

    // Unsubscribing a lower-priority Escape subscriber during fallthrough prevents it from running
    const invoked: string[] = []
    const unsubLower = subscribeCommandShortcut(
      "Escape",
      () => {
        invoked.push("lower")
      },
      { preventDefault: false },
    )
    const unsubMiddle = subscribeCommandShortcut(
      "Escape",
      () => {
        invoked.push("middle")
      },
      { preventDefault: false },
    )
    const unsubTop = subscribeCommandShortcut(
      "Escape",
      () => {
        invoked.push("top")
        unsubMiddle()
        unsubMiddle()
      },
      { preventDefault: false },
    )

    try {
      fake.dispatchKeyDown({ key: "Escape" })
      expect(invoked).toEqual(["top", "lower"])
    } finally {
      unsubTop()
      unsubMiddle()
      unsubLower()
    }
    expect(fake.activeListenerCount).toBe(0)
  })

  it("blocks shadowed lower-layer handlers when the topmost non-Escape or exclusive Escape owner suppresses repeat or editable events, while keeping cooperative Escape fallthrough", () => {
    const fake = createFakeWindow()
    vi.stubGlobal("window", fake.win)
    vi.stubGlobal("navigator", { platform: "MacIntel" })

    const inputEl = createFakeElement({ tagName: "INPUT" })
    const editableDiv = createFakeElement({
      tagName: "DIV",
      isContentEditable: true,
      contentEditableAttr: "true",
    })
    const calls: string[] = []

    // 1. Repeat suppression on topmost non-Escape owner must not bleed through to lower allowRepeat: true handler
    const uRepeatLower = subscribeCommandShortcut(
      "mod+k",
      () => {
        calls.push("lower-repeat")
      },
      { allowRepeat: true },
    )
    const uRepeatUpper = subscribeCommandShortcut(
      "mod+k",
      () => {
        calls.push("upper-no-repeat")
      },
      { allowRepeat: false },
    )
    try {
      const initialRes = fake.dispatchKeyDown({
        key: "k",
        metaKey: true,
        repeat: false,
      })
      const repeatRes = fake.dispatchKeyDown({
        key: "k",
        metaKey: true,
        repeat: true,
      })
      expect(calls).toEqual(["upper-no-repeat"])
      expect(initialRes.getDefaultPrevented()).toBe(true)
      expect(repeatRes.getDefaultPrevented()).toBe(false)
    } finally {
      uRepeatUpper()
      uRepeatLower()
    }

    // 2. Editable suppression on topmost non-Escape owner must not bleed through to a more permissive lower handler
    calls.length = 0
    const uEditLower = subscribeCommandShortcut(
      "mod+k",
      () => {
        calls.push("lower-editable-none")
      },
      { ignoreEditable: "none" },
    )
    const uEditUpper = subscribeCommandShortcut(
      "mod+k",
      () => {
        calls.push("upper-editable-all")
      },
      { ignoreEditable: "all" },
    )
    try {
      const inputRes = fake.dispatchKeyDown({
        key: "k",
        metaKey: true,
        target: inputEl,
      })
      const ceRes = fake.dispatchKeyDown({
        key: "k",
        metaKey: true,
        target: editableDiv,
      })
      expect(calls).toEqual([])
      expect(inputRes.getDefaultPrevented()).toBe(false)
      expect(ceRes.getDefaultPrevented()).toBe(false)
    } finally {
      uEditUpper()
      uEditLower()
    }

    // 3. Cross-alias shadowing ("?" below "shift+/") also blocks bleed-through on editable target
    calls.length = 0
    const uAliasLower = subscribeCommandShortcut(
      "?",
      () => {
        calls.push("lower-question")
      },
      { ignoreEditable: "none" },
    )
    const uAliasUpper = subscribeCommandShortcut(
      "shift+/",
      () => {
        calls.push("upper-shift-slash")
      },
      { ignoreEditable: "all" },
    )
    try {
      const res = fake.dispatchKeyDown({
        key: "?",
        code: "Slash",
        shiftKey: true,
        target: inputEl,
      })
      expect(calls).toEqual([])
      expect(res.getDefaultPrevented()).toBe(false)
    } finally {
      uAliasUpper()
      uAliasLower()
    }

    // 4. Exclusive Escape (preventDefault: true) blocks bleed-through, while cooperative Escape (preventDefault: false) still falls through
    calls.length = 0
    const uEscLower = subscribeCommandShortcut(
      "escape",
      () => {
        calls.push("esc-lower")
      },
      { preventDefault: false, ignoreEditable: "none", allowRepeat: true },
    )
    const uEscExclusiveUpper = subscribeCommandShortcut(
      "escape",
      () => {
        calls.push("esc-exclusive")
      },
      { preventDefault: true, ignoreEditable: "all", allowRepeat: false },
    )
    try {
      fake.dispatchKeyDown({ key: "Escape", repeat: true })
      fake.dispatchKeyDown({ key: "Escape", target: inputEl })
      expect(calls).toEqual([])
    } finally {
      uEscExclusiveUpper()
    }

    const uEscCoopUpper = subscribeCommandShortcut(
      "escape",
      () => {
        calls.push("esc-coop-upper")
      },
      { preventDefault: false, ignoreEditable: "all", allowRepeat: false },
    )
    try {
      fake.dispatchKeyDown({ key: "Escape", target: inputEl })
      expect(calls).toEqual(["esc-lower"])
    } finally {
      uEscCoopUpper()
      uEscLower()
    }

    expect(fake.activeListenerCount).toBe(0)
  })
})
