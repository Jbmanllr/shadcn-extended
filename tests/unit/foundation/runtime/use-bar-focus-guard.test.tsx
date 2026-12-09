import { describe, expect, it } from "vitest"

import {
  focusNavbarOnOpen,
  restoreFocusToTrigger,
} from "@/hooks/use-bar-focus-guard"

interface FakeDoc {
  activeElement: FakeEl | null
}

interface FakeEl {
  readonly tagName: string
  readonly tabIndex: number
  readonly disabled: boolean
  readonly isConnected: boolean
  readonly ownerDocument: FakeDoc
  parentElement: FakeEl | null
  children: FakeEl[]
  readonly attrs: Map<string, string>
  readonly focusCalls: Array<FocusOptions | undefined>
  readonly acceptFocus: boolean
  readonly supportsMatches: boolean
  readonly matchesDisabled: boolean
  getAttribute(name: string): string | null
  hasAttribute(name: string): boolean
  closest(selector: string): FakeEl | null
  matches?: (selector: string) => boolean
  getRootNode(): FakeDoc
  querySelectorAll(): FakeEl[]
  focus(options?: FocusOptions): void
}

function createFakeEl(
  doc: FakeDoc,
  options: {
    readonly tagName: string
    readonly tabIndex?: number
    readonly disabled?: boolean
    readonly isConnected?: boolean
    readonly attrs?: Record<string, string>
    readonly acceptFocus?: boolean
    readonly supportsMatches?: boolean
    readonly matchesDisabled?: boolean
    readonly queryCandidates?: () => FakeEl[]
  },
): FakeEl {
  const attrs = new Map<string, string>(Object.entries(options.attrs ?? {}))
  const focusCalls: Array<FocusOptions | undefined> = []

  const el: FakeEl = {
    tagName: options.tagName.toUpperCase(),
    tabIndex: options.tabIndex ?? 0,
    disabled: options.disabled ?? false,
    isConnected: options.isConnected ?? true,
    ownerDocument: doc,
    parentElement: null,
    children: [],
    attrs,
    focusCalls,
    acceptFocus: options.acceptFocus ?? true,
    supportsMatches: options.supportsMatches ?? true,
    matchesDisabled: options.matchesDisabled ?? false,
    getAttribute(name: string) {
      return attrs.get(name) ?? null
    },
    hasAttribute(name: string) {
      return attrs.has(name)
    },
    closest(selector: string) {
      if (selector.includes("inert") || selector.includes("hidden")) {
        let cur: FakeEl | null = el
        while (cur !== null) {
          if (
            cur.hasAttribute("inert") ||
            cur.hasAttribute("hidden") ||
            cur.getAttribute("aria-hidden") === "true"
          ) {
            return cur
          }
          cur = cur.parentElement
        }
      }
      return null
    },
    ...(options.supportsMatches !== false
      ? {
          matches(selector: string) {
            if (selector === ":disabled") {
              return el.disabled || el.matchesDisabled
            }
            return false
          },
        }
      : {}),
    getRootNode() {
      return doc
    },
    querySelectorAll() {
      return options.queryCandidates?.() ?? []
    },
    focus(focusOptions?: FocusOptions) {
      focusCalls.push(focusOptions)
      if (el.acceptFocus) {
        doc.activeElement = el
      }
    },
  }

  return el
}

function appendChild(parent: FakeEl, child: FakeEl): FakeEl {
  child.parentElement = parent
  parent.children.push(child)
  return child
}

describe("use-bar-focus-guard fieldset-disabled and activeElement verification", () => {
  it("skips controls disabled via ancestor <fieldset disabled> (via :disabled and fallback walk) and focuses the next enabled control", () => {
    const doc: FakeDoc = { activeElement: null }

    const disabledFieldset = createFakeEl(doc, {
      tagName: "fieldset",
      attrs: { disabled: "" },
    })
    const btnViaCssMatches = createFakeEl(doc, {
      tagName: "button",
      acceptFocus: false,
      matchesDisabled: true,
    })
    appendChild(disabledFieldset, btnViaCssMatches)

    const btnViaFallbackWalk = createFakeEl(doc, {
      tagName: "button",
      acceptFocus: false,
      supportsMatches: false,
    })
    appendChild(disabledFieldset, btnViaFallbackWalk)

    const enabledLink = createFakeEl(doc, {
      tagName: "a",
      attrs: { href: "/settings" },
    })

    const container = createFakeEl(doc, {
      tagName: "nav",
      tabIndex: -1,
      queryCandidates: () => [
        btnViaCssMatches,
        btnViaFallbackWalk,
        enabledLink,
      ],
    })

    const focused = focusNavbarOnOpen(
      container as unknown as HTMLElement,
      "first",
      "keyboard",
    )

    expect(focused).toBe(enabledLink)
    expect(doc.activeElement).toBe(enabledLink)
    expect(btnViaCssMatches.focusCalls).toHaveLength(0)
    expect(btnViaFallbackWalk.focusCalls).toHaveLength(0)
    expect(enabledLink.focusCalls).toEqual([{ preventScroll: true }])
  })

  it("honors HTML first-<legend> exemption and non-form <a> links inside <fieldset disabled>, while rejecting second-<legend> and nested-fieldset controls", () => {
    const doc: FakeDoc = { activeElement: null }

    const outerFieldset = createFakeEl(doc, {
      tagName: "fieldset",
      attrs: { disabled: "" },
      supportsMatches: false,
    })
    const firstLegend = appendChild(
      outerFieldset,
      createFakeEl(doc, { tagName: "legend", supportsMatches: false }),
    )
    const firstLegendBtn = appendChild(
      firstLegend,
      createFakeEl(doc, { tagName: "button", supportsMatches: false }),
    )
    const secondLegend = appendChild(
      outerFieldset,
      createFakeEl(doc, { tagName: "legend", supportsMatches: false }),
    )
    const secondLegendBtn = appendChild(
      secondLegend,
      createFakeEl(doc, {
        tagName: "button",
        acceptFocus: false,
        supportsMatches: false,
      }),
    )
    const innerFieldset = appendChild(
      outerFieldset,
      createFakeEl(doc, { tagName: "fieldset", supportsMatches: false }),
    )
    const innerLegend = appendChild(
      innerFieldset,
      createFakeEl(doc, { tagName: "legend", supportsMatches: false }),
    )
    const nestedLegendBtn = appendChild(
      innerLegend,
      createFakeEl(doc, {
        tagName: "button",
        acceptFocus: false,
        supportsMatches: false,
      }),
    )
    const linkInsideDisabledFieldset = appendChild(
      outerFieldset,
      createFakeEl(doc, {
        tagName: "a",
        attrs: { href: "/help" },
        supportsMatches: false,
      }),
    )

    // First legend button is enabled
    const container1 = createFakeEl(doc, {
      tagName: "nav",
      tabIndex: -1,
      queryCandidates: () => [firstLegendBtn],
    })
    expect(
      focusNavbarOnOpen(
        container1 as unknown as HTMLElement,
        "first",
        "keyboard",
      ),
    ).toBe(firstLegendBtn)

    // Second legend button & inner-fieldset legend button inside outer disabled fieldset are skipped; <a> succeeds
    const container2 = createFakeEl(doc, {
      tagName: "nav",
      tabIndex: -1,
      queryCandidates: () => [
        secondLegendBtn,
        nestedLegendBtn,
        linkInsideDisabledFieldset,
      ],
    })
    expect(
      focusNavbarOnOpen(
        container2 as unknown as HTMLElement,
        "first",
        "keyboard",
      ),
    ).toBe(linkInsideDisabledFieldset)
    expect(secondLegendBtn.focusCalls).toHaveLength(0)
    expect(nestedLegendBtn.focusCalls).toHaveLength(0)
  })

  it("verifies activeElement after focus() and advances to the next candidate or container fallback when a candidate rejects focus", () => {
    const doc: FakeDoc = { activeElement: null }

    const unfocusableBtn = createFakeEl(doc, {
      tagName: "button",
      acceptFocus: false,
    })
    const realBtn = createFakeEl(doc, {
      tagName: "button",
      acceptFocus: true,
    })
    const container = createFakeEl(doc, {
      tagName: "nav",
      tabIndex: -1,
      queryCandidates: () => [unfocusableBtn, realBtn],
    })

    const focused = focusNavbarOnOpen(
      container as unknown as HTMLElement,
      "first",
      "keyboard",
    )
    expect(focused).toBe(realBtn)
    expect(doc.activeElement).toBe(realBtn)

    // When every candidate fails to receive focus, fall back to container
    doc.activeElement = null
    const containerFallback = createFakeEl(doc, {
      tagName: "nav",
      tabIndex: -1,
      acceptFocus: true,
      queryCandidates: () => [unfocusableBtn],
    })
    expect(
      focusNavbarOnOpen(
        containerFallback as unknown as HTMLElement,
        "first",
        "keyboard",
      ),
    ).toBe(containerFallback)
    expect(doc.activeElement).toBe(containerFallback)

    // When container itself cannot receive focus, return null
    doc.activeElement = null
    const nonFocusableContainer = createFakeEl(doc, {
      tagName: "nav",
      tabIndex: -1,
      acceptFocus: false,
      queryCandidates: () => [unfocusableBtn],
    })
    expect(
      focusNavbarOnOpen(
        nonFocusableContainer as unknown as HTMLElement,
        "first",
        "keyboard",
      ),
    ).toBeNull()
  })

  it("rejects triggers disabled via ancestor <fieldset disabled> or unresponsive focus() in restoreFocusToTrigger", () => {
    const doc: FakeDoc = { activeElement: null }
    const disabledFieldset = createFakeEl(doc, {
      tagName: "fieldset",
      attrs: { disabled: "" },
    })
    const fieldsetTrigger = appendChild(
      disabledFieldset,
      createFakeEl(doc, {
        tagName: "button",
        acceptFocus: false,
        matchesDisabled: true,
      }),
    )
    const fallbackFieldsetTrigger = appendChild(
      disabledFieldset,
      createFakeEl(doc, {
        tagName: "button",
        acceptFocus: false,
        supportsMatches: false,
      }),
    )
    const unresponsiveTrigger = createFakeEl(doc, {
      tagName: "button",
      acceptFocus: false,
    })
    const validTrigger = createFakeEl(doc, {
      tagName: "button",
      acceptFocus: true,
    })

    expect(
      restoreFocusToTrigger(fieldsetTrigger as unknown as HTMLElement),
    ).toBe(false)
    expect(fieldsetTrigger.focusCalls).toHaveLength(0)

    expect(
      restoreFocusToTrigger(fallbackFieldsetTrigger as unknown as HTMLElement),
    ).toBe(false)
    expect(fallbackFieldsetTrigger.focusCalls).toHaveLength(0)

    expect(
      restoreFocusToTrigger(unresponsiveTrigger as unknown as HTMLElement),
    ).toBe(false)

    expect(restoreFocusToTrigger(validTrigger as unknown as HTMLElement)).toBe(
      true,
    )
    expect(doc.activeElement).toBe(validTrigger)
  })
})
