import type { ReactNode } from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { afterEach, vi } from "vitest"

import { resetEmulation } from "../browser-helpers"

// Keep the pre-hydration host and its nodes alive until this suite's teardown.
export function setupPageEdgeTests() {
  const activeRoots: Root[] = []
  const activeContainers: HTMLElement[] = []

  function createScratchContainer(): HTMLDivElement {
    const host = document.createElement("div")
    document.body.append(host)
    activeContainers.push(host)
    return host
  }

  afterEach(async () => {
    while (activeRoots.length > 0) {
      activeRoots.pop()?.unmount()
    }
    while (activeContainers.length > 0) {
      activeContainers.pop()?.remove()
    }
    document.documentElement.classList.remove("dark")
    document.documentElement.dir = ""
    await resetEmulation()
    vi.restoreAllMocks()
  })

  return {
    createScratchContainer,
    hydrate(host: HTMLElement, children: ReactNode) {
      activeRoots.push(hydrateRoot(host, children))
    },
  }
}

export function validateHtmlTreeSeparatelyFromAxe(root: Element): string[] {
  const errors: string[] = []
  const seenIds = new Set<string>()
  const elements = [root, ...Array.from(root.querySelectorAll("*"))]

  for (const el of elements) {
    const id = el.getAttribute("id")
    if (id !== null) {
      if (id.trim().length === 0) {
        errors.push(`<${el.tagName.toLowerCase()}> has empty id attribute`)
      } else if (seenIds.has(id)) {
        errors.push(`Duplicate id="${id}"`)
      } else {
        seenIds.add(id)
      }
    }

    const labelledBy = el.getAttribute("aria-labelledby")
    if (labelledBy !== null) {
      for (const refId of labelledBy.trim().split(/\s+/)) {
        if (refId.length > 0 && !document.getElementById(refId)) {
          errors.push(
            `<${el.tagName.toLowerCase()}> aria-labelledby references missing id "${refId}"`,
          )
        }
      }
    }

    if (el.tagName === "FORM" && el.parentElement?.closest("form") !== null) {
      errors.push("Nested <form> element is invalid HTML")
    }
    if (
      (el.tagName === "UL" || el.tagName === "OL") &&
      Array.from(el.children).some(
        (child) =>
          child.tagName !== "LI" &&
          child.tagName !== "SCRIPT" &&
          child.tagName !== "TEMPLATE",
      )
    ) {
      errors.push(
        `<${el.tagName.toLowerCase()}> contains invalid non-<li> direct child`,
      )
    }
    if (el.tagName === "MAIN" && el.parentElement?.closest("main") !== null) {
      errors.push("Nested <main> element is invalid HTML")
    }
  }

  return errors
}
