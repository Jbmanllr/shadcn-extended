// @vitest-environment jsdom
import {
  createElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react"
import { Links, Meta, Scripts, ScrollRestoration } from "react-router"
import { describe, expect, it, vi } from "vitest"

import { createTestRoot } from "../../../../../tests/setup/react-client"
import { ErrorBoundary, Layout } from "../../../src/root"

const ROUTER_HEAD_COMPONENTS = new Set<unknown>([
  Meta,
  Links,
  Scripts,
  ScrollRestoration,
])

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
})
