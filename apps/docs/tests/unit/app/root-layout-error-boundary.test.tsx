// @vitest-environment jsdom
import {
  act,
  createElement,
  isValidElement,
  type ContextType,
  type ReactElement,
  type ReactNode,
} from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import {
  createMemoryRouter,
  Links,
  Meta,
  RouterProvider,
  Scripts,
  ScrollRestoration,
  UNSAFE_FrameworkContext,
} from "react-router"
import { describe, expect, it, vi } from "vitest"

import { createTestRoot } from "../../../../../tests/setup/react-client"
import { ErrorBoundary, Layout } from "../../../src/root"

type FrameworkContextValue = NonNullable<
  ContextType<typeof UNSAFE_FrameworkContext>
>

const ROUTER_HEAD_COMPONENTS = new Set<unknown>([
  Meta,
  Links,
  Scripts,
  ScrollRestoration,
])

function createJsonLdFrameworkContext(): FrameworkContextValue {
  return {
    manifest: {
      routes: {
        root: {
          id: "root",
          path: "",
          hasAction: false,
          hasLoader: false,
          hasClientAction: false,
          hasClientLoader: false,
          hasClientMiddleware: false,
          hasErrorBoundary: true,
          imports: [],
          module: "/root.js",
          clientActionModule: undefined,
          clientLoaderModule: undefined,
          clientMiddlewareModule: undefined,
          hydrateFallbackModule: undefined,
        },
      },
      entry: { module: "/entry.js", imports: [] },
      url: "/manifest.js",
      version: "test",
    },
    routeModules: {
      root: {
        default: () => null,
        meta: () => [
          { title: "shadcn-extended" },
          { name: "description", content: "Adaptive components" },
          {
            "script:ld+json": {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "shadcn-extended",
            },
          },
          {
            "script:ld+json": {
              "@context": "https://schema.org",
              "@type": "SoftwareSourceCode",
              name: "shadcn-extended",
            },
          },
        ],
        links: () => [{ rel: "stylesheet", href: "/assets/app.css" }],
      },
    },
    future: {},
    isSpaMode: false,
    ssr: true,
    routeDiscovery: { mode: "initial", manifestPath: "/__manifest" },
  }
}

function wrapLayoutWithRouter(
  children: ReactNode,
  frameworkContext: FrameworkContextValue,
): ReactElement {
  const router = createMemoryRouter(
    [
      {
        id: "root",
        path: "/",
        element: createElement(Layout, null, children),
      },
    ],
    { initialEntries: ["/"] },
  )
  return createElement(
    UNSAFE_FrameworkContext.Provider,
    { value: frameworkContext },
    createElement(RouterProvider, { router }),
  )
}

function extractHeadElements(tree: ReactNode): ReactElement[] {
  if (!isValidElement<{ readonly children?: ReactNode }>(tree)) {
    return []
  }
  const htmlChildren = Array.isArray(tree.props.children)
    ? tree.props.children
    : [tree.props.children]
  const head = htmlChildren.find(
    (child): child is ReactElement<{ readonly children?: ReactNode }> =>
      isValidElement(child) && child.type === "head",
  )
  if (!head) {
    return []
  }
  const headChildren = Array.isArray(head.props.children)
    ? head.props.children
    : [head.props.children]
  return headChildren.filter((child): child is ReactElement =>
    isValidElement(child),
  )
}

describe("root Layout & ErrorBoundary hardening", () => {
  it("wraps long unbroken ErrorBoundary messages so mobile viewports do not overflow", ({
    onTestFinished,
  }) => {
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
    })

    const longMessage =
      "Failed to fetch dynamically imported module: http://localhost:5173/@fs/Users/jb/Dev/shadcn-extended/registry/shadcn/examples/overlays/drilldown-demo.tsx"
    root.render(
      createElement(ErrorBoundary, {
        error: new Error(longMessage),
        params: {},
      }),
    )

    const messageEl = Array.from(root.container.querySelectorAll("p")).find(
      (p) => p.textContent === longMessage,
    )
    expect(messageEl).toBeDefined()
    expect(messageEl!.className).toContain("wrap-anywhere")
    expect(messageEl!.className).toContain("max-w-full")
  })

  it("omits the SSR-only anti-FOUC inline <script> during client Layout renders so ErrorBoundary recovery triggers zero React 19 script errors", ({
    onTestFinished,
  }) => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      errorSpy.mockRestore()
    })

    const tree = Layout({
      children: createElement(ErrorBoundary, {
        error: new Error("Client route error"),
        params: {},
      }),
    })
    const headElements = extractHeadElements(tree)
    expect(headElements.some((el) => el.type === "script")).toBe(false)

    // Mounting the non-router head elements on the client must emit zero console errors.
    const clientHeadElements = headElements.filter(
      (el) => !ROUTER_HEAD_COMPONENTS.has(el.type),
    )
    root.render(createElement("div", null, ...clientHeadElements))
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it("hydrates SSR Layout with zero mismatches when <Meta /> emits JSON-LD <script> tags before <Links />", ({
    onTestFinished,
  }) => {
    const frameworkContext = createJsonLdFrameworkContext()
    const scrollSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const prevActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    let hydratedRoot: Root | null = null
    onTestFinished(() => {
      if (hydratedRoot !== null) {
        const rootToUnmount = hydratedRoot
        act(() => {
          rootToUnmount.unmount()
        })
      }
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
      document.head.innerHTML = ""
      document.body.innerHTML = ""
      scrollSpy.mockRestore()
      errorSpy.mockRestore()
    })

    // Simulate SSR (typeof document === "undefined") to emit the blocking anti-FOUC <script>.
    vi.stubGlobal("document", undefined)
    expect(typeof document).toBe("undefined")
    const ssrHtml = renderToString(
      wrapLayoutWithRouter(
        createElement("main", { id: "hydrated-page" }, "Docs content"),
        frameworkContext,
      ),
    )
    vi.unstubAllGlobals()

    const antiFoucIndex = ssrHtml.indexOf("<script>")
    const stylesheetIndex = ssrHtml.indexOf(
      '<link rel="stylesheet" href="/assets/app.css"',
    )
    expect(antiFoucIndex).toBeGreaterThanOrEqual(0)
    expect(stylesheetIndex).toBeGreaterThan(antiFoucIndex)

    document.open()
    document.write(`<!doctype html>${ssrHtml}`)
    document.close()

    const recoverableErrors: string[] = []
    act(() => {
      hydratedRoot = hydrateRoot(
        document,
        wrapLayoutWithRouter(
          createElement("main", { id: "hydrated-page" }, "Docs content"),
          frameworkContext,
        ),
        {
          onRecoverableError(error) {
            recoverableErrors.push(
              error instanceof Error ? error.message : String(error),
            )
          },
        },
      )
    })

    expect(recoverableErrors).toEqual([])
    expect(errorSpy.mock.calls).toEqual([])
    expect(document.head.querySelectorAll("script")).toHaveLength(3)
    const ldJsonScripts = Array.from(
      document.head.querySelectorAll('script[type="application/ld+json"]'),
    )
    expect(ldJsonScripts).toHaveLength(2)
    expect(ldJsonScripts[0]?.textContent).toContain('"@type":"WebSite"')
    expect(ldJsonScripts[1]?.textContent).toContain(
      '"@type":"SoftwareSourceCode"',
    )
    expect(document.querySelector("#hydrated-page")?.textContent).toBe(
      "Docs content",
    )
  })
})
