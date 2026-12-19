import fs from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  isEditableEventTarget,
  isEditableKeyboardEvent,
  isImeComposingEvent,
  isNodeInside,
  isRtlElement,
} from "@/lib/dom-utils"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

interface FakeNode {
  readonly tagName?: string
  readonly type?: string
  readonly disabled?: boolean
  readonly readOnly?: boolean
  readonly isContentEditable?: boolean
  readonly parentElement?: FakeNode | null
  readonly getAttribute?: (name: string) => string | null
  readonly closest?: (selector: string) => unknown
}

function createFakeElement(options: {
  tagName?: string
  type?: string
  disabled?: boolean
  readOnly?: boolean
  isContentEditable?: boolean
  attrs?: Readonly<Record<string, string>>
  parentElement?: FakeNode | null
  closest?: (selector: string) => unknown
}): FakeNode {
  const attrs = options.attrs ?? {}
  return {
    tagName: options.tagName ?? "DIV",
    ...(options.type !== undefined ? { type: options.type } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
    ...(options.readOnly !== undefined ? { readOnly: options.readOnly } : {}),
    ...(options.isContentEditable !== undefined
      ? { isContentEditable: options.isContentEditable }
      : {}),
    parentElement: options.parentElement ?? null,
    getAttribute(name: string) {
      const lower = name.toLowerCase()
      for (const [k, v] of Object.entries(attrs)) {
        if (k.toLowerCase() === lower) {
          return v
        }
      }
      return null
    },
    ...(options.closest !== undefined ? { closest: options.closest } : {}),
  }
}

describe("dom-utils", () => {
  describe("isEditableEventTarget", () => {
    it("recognizes native inputs, textareas, selects, ARIA editable roles, and contenteditable hosts/descendants by default", () => {
      expect(isEditableEventTarget(null)).toBe(false)
      expect(isEditableEventTarget(undefined)).toBe(false)

      const input = createFakeElement({ tagName: "INPUT" })
      const textarea = createFakeElement({ tagName: "TEXTAREA" })
      const select = createFakeElement({ tagName: "SELECT" })
      const button = createFakeElement({ tagName: "BUTTON" })

      expect(isEditableEventTarget(input as unknown as EventTarget)).toBe(true)
      expect(isEditableEventTarget(textarea as unknown as EventTarget)).toBe(
        true,
      )
      expect(isEditableEventTarget(select as unknown as EventTarget)).toBe(true)
      expect(isEditableEventTarget(button as unknown as EventTarget)).toBe(
        false,
      )

      for (const role of ["textbox", "combobox", "searchbox", "spinbutton"]) {
        const el = createFakeElement({ tagName: "DIV", attrs: { role } })
        expect(isEditableEventTarget(el as unknown as EventTarget)).toBe(true)
      }
      for (const role of ["button", "menuitem", "tab"]) {
        const el = createFakeElement({ tagName: "DIV", attrs: { role } })
        expect(isEditableEventTarget(el as unknown as EventTarget)).toBe(false)
      }

      // Text node (no tagName) inside an editable element inherits via parentElement
      const textNode: FakeNode = {
        parentElement: createFakeElement({
          tagName: "DIV",
          attrs: { role: "textbox" },
        }),
      }
      expect(isEditableEventTarget(textNode as unknown as EventTarget)).toBe(
        true,
      )
    })

    it("handles contenteditable '', 'true', 'plaintext-only', and 'false' islands across policies", () => {
      for (const attr of ["", "true", "plaintext-only"]) {
        const host = createFakeElement({
          tagName: "DIV",
          attrs: { contenteditable: attr },
        })
        const child = createFakeElement({
          tagName: "SPAN",
          parentElement: host,
        })
        const falseIsland = createFakeElement({
          tagName: "SPAN",
          isContentEditable: false,
          attrs: { contenteditable: "false" },
          parentElement: host,
        })
        const inputInsideFalseIsland = createFakeElement({
          tagName: "INPUT",
          isContentEditable: false,
          attrs: { contenteditable: "false" },
          parentElement: host,
        })

        expect(
          isEditableEventTarget(child as unknown as EventTarget, {
            policy: "contenteditable",
          }),
        ).toBe(true)
        expect(
          isEditableEventTarget(falseIsland as unknown as EventTarget, {
            policy: "all",
          }),
        ).toBe(false)
        // Native <input> inside a contenteditable="false" island is still editable under policy "all"
        expect(
          isEditableEventTarget(
            inputInsideFalseIsland as unknown as EventTarget,
            { policy: "all" },
          ),
        ).toBe(true)
        expect(
          isEditableEventTarget(
            inputInsideFalseIsland as unknown as EventTarget,
            { policy: "contenteditable" },
          ),
        ).toBe(false)
        expect(
          isEditableEventTarget(host as unknown as EventTarget, {
            policy: "none",
          }),
        ).toBe(false)
      }
    })

    it("supports nonTextInputTypes, ignoreDisabledOrReadOnly, includeSelect, ariaRoles, walkAncestors, and closest fallback", () => {
      for (const nonTextType of [
        "button",
        "checkbox",
        "color",
        "file",
        "hidden",
        "image",
        "radio",
        "range",
        "reset",
        "submit",
      ]) {
        const input = createFakeElement({ tagName: "INPUT", type: nonTextType })
        expect(
          isEditableEventTarget(input as unknown as EventTarget, {
            includeAllInputs: false,
          }),
        ).toBe(false)
        expect(
          isEditableEventTarget(input as unknown as EventTarget, {
            includeAllInputs: true,
          }),
        ).toBe(true)
      }
      for (const textType of ["text", "search", "email", "number"]) {
        const input = createFakeElement({ tagName: "INPUT", type: textType })
        expect(
          isEditableEventTarget(input as unknown as EventTarget, {
            includeAllInputs: false,
          }),
        ).toBe(true)
      }

      const customExclude = new Set(["password"])
      expect(
        isEditableEventTarget(
          createFakeElement({
            tagName: "INPUT",
            type: "password",
          }) as unknown as EventTarget,
          { includeAllInputs: false, nonTextInputTypes: customExclude },
        ),
      ).toBe(false)
      expect(
        isEditableEventTarget(
          createFakeElement({
            tagName: "INPUT",
            type: "checkbox",
          }) as unknown as EventTarget,
          { includeAllInputs: false, nonTextInputTypes: customExclude },
        ),
      ).toBe(true)

      const disabledInput = createFakeElement({
        tagName: "INPUT",
        type: "text",
        disabled: true,
      })
      const readonlyTextarea = createFakeElement({
        tagName: "TEXTAREA",
        attrs: { readonly: "" },
      })
      const selectEl = createFakeElement({ tagName: "SELECT" })

      expect(
        isEditableEventTarget(disabledInput as unknown as EventTarget, {
          ignoreDisabledOrReadOnly: true,
        }),
      ).toBe(false)
      expect(
        isEditableEventTarget(readonlyTextarea as unknown as EventTarget, {
          ignoreDisabledOrReadOnly: true,
        }),
      ).toBe(false)
      expect(
        isEditableEventTarget(selectEl as unknown as EventTarget, {
          includeSelect: false,
        }),
      ).toBe(false)

      const spinbutton = createFakeElement({
        tagName: "DIV",
        attrs: { role: "spinbutton" },
      })
      expect(
        isEditableEventTarget(spinbutton as unknown as EventTarget, {
          ariaRoles: false,
        }),
      ).toBe(false)
      expect(
        isEditableEventTarget(spinbutton as unknown as EventTarget, {
          ariaRoles: new Set(["textbox"]),
        }),
      ).toBe(false)

      // walkAncestors: false skips ancestor ARIA role while still walking contenteditable
      const buttonInCombobox = createFakeElement({
        tagName: "BUTTON",
        parentElement: createFakeElement({
          tagName: "DIV",
          attrs: { role: "combobox" },
        }),
      })
      expect(
        isEditableEventTarget(buttonInCombobox as unknown as EventTarget, {
          walkAncestors: false,
        }),
      ).toBe(false)
      expect(
        isEditableEventTarget(buttonInCombobox as unknown as EventTarget, {
          walkAncestors: true,
        }),
      ).toBe(true)

      // Mock element without parentElement property falls back to closest()
      const mockWithClosest: FakeNode = {
        tagName: "SPAN",
        closest: (selector) =>
          selector.includes("contenteditable") ? {} : null,
      }
      expect(
        isEditableEventTarget(mockWithClosest as unknown as EventTarget),
      ).toBe(true)
    })
  })

  describe("isEditableKeyboardEvent", () => {
    it("walks composedPath() across open ShadowRoot boundaries, respects contenteditable='false' islands, and falls back to event.target", () => {
      const shadowHost = createFakeElement({ tagName: "MY-WIDGET" })
      const shadowRoot = {}
      const shadowInput = createFakeElement({ tagName: "INPUT" })
      const shadowEditable = createFakeElement({
        tagName: "DIV",
        isContentEditable: true,
        attrs: { contenteditable: "true" },
      })
      const shadowEditableChild = createFakeElement({
        tagName: "SPAN",
        isContentEditable: true,
      })
      const shadowIsland = createFakeElement({
        tagName: "SPAN",
        isContentEditable: false,
        attrs: { contenteditable: "false" },
      })
      const shadowButton = createFakeElement({
        tagName: "BUTTON",
        isContentEditable: false,
      })

      expect(
        isEditableKeyboardEvent({
          target: shadowHost as unknown as EventTarget,
          composedPath: () =>
            [shadowInput, shadowRoot, shadowHost] as unknown as EventTarget[],
        }),
      ).toBe(true)

      expect(
        isEditableKeyboardEvent(
          {
            target: shadowHost as unknown as EventTarget,
            composedPath: () =>
              [
                shadowEditableChild,
                shadowEditable,
                shadowRoot,
                shadowHost,
              ] as unknown as EventTarget[],
          },
          { policy: "contenteditable" },
        ),
      ).toBe(true)

      // Explicit contenteditable="false" island blocks ancestor contenteditable="true"
      expect(
        isEditableKeyboardEvent(
          {
            target: shadowHost as unknown as EventTarget,
            composedPath: () =>
              [
                shadowButton,
                shadowIsland,
                shadowEditable,
                shadowRoot,
                shadowHost,
              ] as unknown as EventTarget[],
          },
          { policy: "contenteditable" },
        ),
      ).toBe(false)

      // policy: "none" short-circuits immediately
      expect(
        isEditableKeyboardEvent(
          {
            target: shadowInput as unknown as EventTarget,
            composedPath: () => [shadowInput] as unknown as EventTarget[],
          },
          { policy: "none" },
        ),
      ).toBe(false)

      // Empty or absent composedPath falls back to event.target
      expect(
        isEditableKeyboardEvent({
          target: shadowInput as unknown as EventTarget,
          composedPath: () => [],
        }),
      ).toBe(true)
      expect(
        isEditableKeyboardEvent({
          target: shadowHost as unknown as EventTarget,
        }),
      ).toBe(false)
    })
  })

  describe("isRtlElement", () => {
    it("returns false in SSR or for nullish elements and reads computed direction in browser environments", () => {
      const el = {} as unknown as Element
      expect(isRtlElement(null)).toBe(false)
      expect(isRtlElement(undefined)).toBe(false)
      expect(isRtlElement(el)).toBe(false)

      vi.stubGlobal("window", {
        getComputedStyle: () => ({ direction: "rtl" }),
      })
      expect(isRtlElement(el)).toBe(true)

      vi.stubGlobal("window", {
        getComputedStyle: () => ({ direction: "ltr" }),
      })
      expect(isRtlElement(el)).toBe(false)
    })
  })

  describe("isImeComposingEvent", () => {
    it("detects IME composition across native events, WebKit keyCode 229, and React synthetic wrappers without DOM globals", () => {
      expect(isImeComposingEvent(null)).toBe(false)
      expect(isImeComposingEvent(undefined)).toBe(false)
      expect(isImeComposingEvent("keydown")).toBe(false)
      expect(isImeComposingEvent(229)).toBe(false)
      expect(isImeComposingEvent({})).toBe(false)
      expect(isImeComposingEvent(Object.create(null))).toBe(false)
      expect(isImeComposingEvent({ isComposing: false, keyCode: 13 })).toBe(
        false,
      )
      expect(isImeComposingEvent({ isComposing: "yes", keyCode: "229" })).toBe(
        false,
      )
      expect(isImeComposingEvent({ isComposing: true })).toBe(true)
      expect(isImeComposingEvent({ keyCode: 229 })).toBe(true)
      expect(
        isImeComposingEvent({
          isComposing: false,
          keyCode: 13,
          nativeEvent: { isComposing: true, keyCode: 13 },
        }),
      ).toBe(true)
      expect(
        isImeComposingEvent({
          isComposing: false,
          keyCode: 13,
          nativeEvent: { isComposing: false, keyCode: 229 },
        }),
      ).toBe(true)
      expect(
        isImeComposingEvent({
          isComposing: false,
          keyCode: 13,
          nativeEvent: null,
        }),
      ).toBe(false)
      const nullProto = Object.assign(Object.create(null), { keyCode: 229 })
      expect(isImeComposingEvent(nullProto)).toBe(true)
    })
  })

  describe("isNodeInside", () => {
    it("checks cross-realm and synthetic DOM node containment without instanceof Node and rejects nullish or non-node targets", () => {
      const child = { nodeType: 1 } as unknown as EventTarget
      const crossRealmText = Object.assign(Object.create(null), {
        nodeType: 3,
      }) as unknown as EventTarget
      const outsider = { nodeType: 1 } as unknown as EventTarget
      const contains = vi.fn(
        (candidate: Node | null) =>
          candidate === (child as unknown as Node) ||
          candidate === (crossRealmText as unknown as Node),
      )
      const container = { contains } as unknown as Node

      expect(isNodeInside(null, child)).toBe(false)
      expect(isNodeInside(undefined, child)).toBe(false)
      expect(isNodeInside(container, null)).toBe(false)
      expect(isNodeInside(container, undefined)).toBe(false)
      expect(isNodeInside(container, {} as unknown as EventTarget)).toBe(false)
      expect(
        isNodeInside(container, Object.create(null) as unknown as EventTarget),
      ).toBe(false)
      expect(
        isNodeInside(container, { nodeType: "1" } as unknown as EventTarget),
      ).toBe(false)
      expect(contains).not.toHaveBeenCalled()

      expect(isNodeInside(container, child)).toBe(true)
      expect(isNodeInside(container, crossRealmText)).toBe(true)
      expect(isNodeInside(container, outsider)).toBe(false)
      expect(contains).toHaveBeenCalledTimes(3)
    })
  })

  describe("RSC-safe pure module contract", () => {
    it("contains no 'use client' directive and zero React imports", () => {
      const source = fs.readFileSync(
        path.resolve("registry/core/lib/runtime/dom-utils.ts"),
        "utf8",
      )
      expect(source).not.toMatch(/^\s*["']use client["']/m)
      expect(source).not.toMatch(/from\s+["']react(?:-dom)?["']/)
    })
  })
})
