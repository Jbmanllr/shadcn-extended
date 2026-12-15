// @vitest-environment jsdom
import { act } from "react"
import { MemoryRouter } from "react-router"
import { expect, it, vi } from "vitest"

import { createTestRoot } from "../../../../../tests/setup/react-client"
import { CATALOG_COMPONENTS_BY_NAME } from "../../../src/.generated/catalog"
import { ComponentCard } from "../../../src/components/component-card"
import { BOOKMARKS_STORAGE_KEY } from "../../../src/lib/preferences"
import { readDomSurfaceState } from "../../../src/routes/preview.$demo"

it("only uncontrolled cards subscribe to bookmark storage and reflect changes from another tab", async ({
  onTestFinished,
}) => {
  const component = CATALOG_COMPONENTS_BY_NAME["menu-list"]
  const add = vi.spyOn(window, "addEventListener")
  const remove = vi.spyOn(window, "removeEventListener")
  onTestFinished(() => {
    vi.restoreAllMocks()
  })
  const root = createTestRoot()
  const toggle = vi.fn()
  const storageListeners = () =>
    add.mock.calls.filter(([name]) => name === "storage")
  await root.render(
    <MemoryRouter>
      <ComponentCard
        component={component}
        isBookmarked
        onToggleBookmark={toggle}
      />
    </MemoryRouter>,
  )
  const button = () =>
    root.container.querySelector<HTMLButtonElement>(
      '[data-action="toggle-bookmark"]',
    )
  expect(storageListeners()).toHaveLength(0)
  expect(button()?.getAttribute("aria-pressed")).toBe("true")
  act(() => button()?.click())
  expect(toggle).toHaveBeenCalledWith("menu-list")
  expect(button()?.getAttribute("aria-pressed")).toBe("true")
  await root.render(
    <MemoryRouter>
      <ComponentCard component={component} />
    </MemoryRouter>,
  )
  expect(storageListeners()).toHaveLength(1)
  expect(button()?.getAttribute("aria-pressed")).toBe("false")
  act(() => {
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: BOOKMARKS_STORAGE_KEY,
        newValue: '["menu-list"]',
      }),
    )
  })
  expect(button()?.getAttribute("aria-pressed")).toBe("true")
  root.unmount()
  expect(remove).toHaveBeenCalledWith("storage", storageListeners()[0][1])
})

it("prioritizes an open portal over an expanded trigger and then the first passive Surface", () => {
  const doc = document.implementation.createHTMLDocument()
  const root = doc.body.appendChild(doc.createElement("div"))
  root.innerHTML =
    '<button data-surface="sheet" data-edge="right"></button><button data-surface="popover" aria-expanded="true"></button>'
  const portal = doc.body.appendChild(doc.createElement("div"))
  portal.setAttribute("role", "alertdialog")
  portal.dataset.surface = "alert-dialog"
  portal.dataset.open = ""
  expect(readDomSurfaceState(root, doc)).toEqual({ surface: "alert-dialog" })
  portal.dataset.endingStyle = ""
  expect(readDomSurfaceState(root, doc)).toEqual({ surface: "popover" })
  root.querySelector("[aria-expanded]")?.removeAttribute("aria-expanded")
  expect(readDomSurfaceState(root, doc)).toEqual({
    surface: "sheet",
    edge: "right",
  })
})
