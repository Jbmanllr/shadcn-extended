import vm from "node:vm"
import { createElement, isValidElement, type ReactElement } from "react"
import { Links } from "react-router"
import { describe, expect, it, vi } from "vitest"

import { buildAntiFoucBootScript } from "../../../src/lib/boot-script"
import {
  normalizeThemePreference,
  resolveInitialPreferences,
  syncActiveQueryParams,
  THEME_STORAGE_KEY,
} from "../../../src/lib/preferences"
import { Layout as RootLayout } from "../../../src/root"

function boot(
  pathname: string,
  search: string,
  script = buildAntiFoucBootScript(),
) {
  const values = new Map([
    [THEME_STORAGE_KEY, "light"],
    ["shadcn-extended:sidebar-variant", "floating"],
    ["shadcn-extended:style", "vega"],
  ])
  const attributes = new Map<string, string>()
  const documentElement = {
    classList: { remove: vi.fn(), add: vi.fn() },
    style: { colorScheme: "" },
    setAttribute: (key: string, value: string) => attributes.set(key, value),
  }
  const replaceState = vi.fn()
  const getItem = vi.fn((key: string) => values.get(key) ?? null)
  const setItem = vi.fn((key: string, value: string) => values.set(key, value))
  vm.runInNewContext(script, {
    document: { documentElement },
    window: {
      location: { pathname, search, hash: "#section" },
      history: { state: null, replaceState },
      matchMedia: () => ({ matches: true }),
    },
    localStorage: { getItem, setItem },
    URLSearchParams,
  })
  return { documentElement, attributes, replaceState, values, getItem, setItem }
}

describe("Docs preferences before hydration", () => {
  it("ignores style in links and storage while normalizing the theme and ignoring old sidebar settings", () => {
    const host = boot("/docs", "?theme=DARK&style=maia&sidebar=INSET")
    expect(host.documentElement.classList.add).toHaveBeenCalledWith("dark")
    expect(host.documentElement.style.colorScheme).toBe("dark")
    expect(host.attributes.has("data-sidebar-variant")).toBe(false)
    expect(host.values.get(THEME_STORAGE_KEY)).toBe("dark")
    expect(host.values.get("shadcn-extended:sidebar-variant")).toBe("floating")
    expect(host.getItem).not.toHaveBeenCalledWith(
      "shadcn-extended:sidebar-variant",
    )
    expect(host.getItem).not.toHaveBeenCalledWith("shadcn-extended:style")
    expect(host.values.get("shadcn-extended:style")).toBe("vega")
    expect(host.attributes.has("data-style")).toBe(false)
    expect(host.attributes.has("data-docs-scope")).toBe(false)
    expect(host.replaceState).toHaveBeenCalledWith(
      null,
      "",
      "/docs?theme=dark&style=maia&sidebar=INSET#section",
    )
  })

  it("applies preview-specific overrides without writing host storage or history", () => {
    const preview = boot(
      "/preview/adaptive-demo",
      "?theme=SYSTEM&dir=rtl&sidebar=INSET",
    )
    expect(preview.documentElement.classList.add).toHaveBeenCalledWith("dark")
    expect(preview.documentElement.style.colorScheme).toBe("dark")
    expect(preview.attributes.get("dir")).toBe("rtl")
    expect(preview.attributes.has("data-sidebar-variant")).toBe(false)
    expect(preview.setItem).not.toHaveBeenCalled()
    expect(preview.replaceState).not.toHaveBeenCalled()
  })

  it("uses the system theme when theme storage is inaccessible", () => {
    const storage = {
      getItem(key: string) {
        if (key === THEME_STORAGE_KEY)
          throw new DOMException("Storage denied", "SecurityError")
        return "inset"
      },
    }
    expect(resolveInitialPreferences({ storage })).toMatchObject({
      theme: "system",
    })
  })

  it("normalizes theme preferences", () => {
    expect(normalizeThemePreference("DARK")).toBe("dark")
    expect(normalizeThemePreference("light")).toBe("light")
    expect(normalizeThemePreference("system")).toBe("system")
    expect(normalizeThemePreference("midnight")).toBeNull()
  })

  it("resolves URL -> localStorage -> default precedence and normalizes active query via history.replaceState", () => {
    const store = new Map<string, string>([
      [THEME_STORAGE_KEY, "light"],
      ["shadcn-extended:sidebar-variant", "floating"],
    ])
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
    }

    expect(
      resolveInitialPreferences({
        search: "?theme=DARK&sidebar=INSET",
        storage,
      }),
    ).toMatchObject({
      theme: "dark",
      themeFromQuery: true,
    })

    expect(resolveInitialPreferences({ search: "", storage })).toMatchObject({
      theme: "light",
      themeFromQuery: false,
    })

    expect(
      resolveInitialPreferences({ search: "", storage: null }),
    ).toMatchObject({
      theme: "system",
    })

    const replaceState = vi.fn()
    const changed = syncActiveQueryParams({
      theme: "dark",
      location: {
        pathname: "/docs",
        search: "?theme=DARK&sidebar=FLOATING",
        hash: "#section",
      },
      history: { state: null, replaceState },
    })
    expect(changed).toBe(true)
    expect(replaceState).toHaveBeenCalledWith(
      null,
      "",
      "/docs?theme=dark&sidebar=FLOATING#section",
    )

    // /preview/* routes must not rewrite their URL query params
    const previewReplace = vi.fn()
    expect(
      syncActiveQueryParams({
        theme: "dark",
        location: { pathname: "/preview/dialog", search: "?theme=LIGHT" },
        history: { state: null, replaceState: previewReplace },
      }),
    ).toBe(false)
    expect(previewReplace).not.toHaveBeenCalled()
  })

  it("places a blocking synchronous anti-FOUC inline <script> inside <head> before <Links /> and <body>", () => {
    const rootTree = RootLayout({
      children: createElement("main", null, "Docs"),
    }) as ReactElement<{ readonly children: unknown }>

    expect(isValidElement(rootTree)).toBe(true)
    expect(rootTree.type).toBe("html")

    const htmlChildren = (
      Array.isArray(rootTree.props.children)
        ? rootTree.props.children
        : [rootTree.props.children]
    ).filter((child): child is ReactElement<{ readonly children?: unknown }> =>
      isValidElement(child),
    )

    const headIdx = htmlChildren.findIndex((child) => child.type === "head")
    const bodyIdx = htmlChildren.findIndex((child) => child.type === "body")
    expect(headIdx).toBeGreaterThanOrEqual(0)
    expect(bodyIdx).toBeGreaterThan(headIdx)

    const headEl = htmlChildren[headIdx]!
    const headChildren = (
      Array.isArray(headEl.props.children)
        ? headEl.props.children
        : [headEl.props.children]
    ).filter((child): child is ReactElement<Record<string, unknown>> =>
      isValidElement(child),
    )

    const scriptIdx = headChildren.findIndex((child) => child.type === "script")
    const linksIdx = headChildren.findIndex((child) => child.type === Links)
    expect(scriptIdx).toBeGreaterThanOrEqual(0)
    expect(linksIdx).toBeGreaterThan(scriptIdx)

    const scriptEl = headChildren[scriptIdx]!
    expect(scriptEl.props.async).toBeUndefined()
    expect(scriptEl.props.defer).toBeUndefined()
    expect(scriptEl.props.type).toBeUndefined()
    expect(scriptEl.props.src).toBeUndefined()

    const inlineHtml = (
      scriptEl.props.dangerouslySetInnerHTML as
        { readonly __html?: string } | undefined
    )?.__html
    expect(typeof inlineHtml).toBe("string")
    const page = boot("/", "?theme=dark", inlineHtml)
    expect(page.documentElement.classList.add).toHaveBeenCalledWith("dark")
    expect(page.attributes.has("data-sidebar-variant")).toBe(false)
  })
})
