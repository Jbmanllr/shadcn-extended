// @vitest-environment jsdom
import {
  StrictMode,
  act,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactElement,
} from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { createTestRoot } from "../../setup/react-client"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuList,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  useMenuListContext,
  useMenuListSession,
  type MenuListSubMode,
} from "@/components/ui/shadcn-extended/menu-list"
import { RetainedBranch } from "@/lib/react-utils"
import { MenuListDemo } from "../../../registry/shadcn/examples/menus/menu-list-demo"

function ContextProbe() {
  const ctx = useMenuListContext()
  return (
    <span data-has-context={ctx !== null ? "true" : "false"}>
      {ctx === null ? "none" : ctx.subMode}
    </span>
  )
}

describe("menu-list unit contracts", () => {
  it("returns null from useMenuListContext outside <MenuList> and provides subMode inside", () => {
    const outsideHtml = renderToStaticMarkup(<ContextProbe />)
    expect(outsideHtml).toContain('data-has-context="false"')
    expect(outsideHtml).toContain(">none<")

    const drilldownHtml = renderToStaticMarkup(
      <MenuList>
        <ContextProbe />
      </MenuList>,
    )
    expect(drilldownHtml).toContain('data-has-context="true"')
    expect(drilldownHtml).toContain(">drilldown<")

    const nestedDrawerHtml = renderToStaticMarkup(
      <MenuList subMode="nested-drawer">
        <ContextProbe />
      </MenuList>,
    )
    expect(nestedDrawerHtml).toContain('data-has-context="true"')
    expect(nestedDrawerHtml).toContain(">nested-drawer<")
  })

  it("renders SSR-safe markup for all Menu* sub-parts inside <MenuList>", () => {
    const html = renderToStaticMarkup(
      <MenuList onClose={vi.fn()}>
        <MenuGroup>
          <MenuLabel>Document</MenuLabel>
          <MenuItem>
            Rename
            <MenuShortcut>⌘R</MenuShortcut>
          </MenuItem>
          <MenuItem variant="destructive">Delete</MenuItem>
          <MenuSub id="share" label="Share">
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuGroup>
        <MenuSeparator />
        <MenuCheckboxItem defaultChecked>Pinned</MenuCheckboxItem>
        <MenuRadioGroup defaultValue="comfortable">
          <MenuRadioItem value="compact">Compact</MenuRadioItem>
          <MenuRadioItem value="comfortable">Comfortable</MenuRadioItem>
        </MenuRadioGroup>
      </MenuList>,
    )

    expect(html).toContain('role="menu"')
    expect(html).toContain('role="group"')
    expect(html).toContain('role="menuitem"')
    expect(html).toContain('role="menuitemcheckbox"')
    expect(html).toContain('role="menuitemradio"')
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain('data-variant="destructive"')
    expect(html).toContain("[@media(any-hover:none)]:hidden")
    expect(html).toContain("Rename")
    expect(html).toContain("Share")
    // Inactive drilldown submenu content is not rendered at root
    expect(html).not.toContain("Copy link")
  })

  it("delegates SSR rendering cleanly to stock DropdownMenu parts outside <MenuList>", () => {
    const html = renderToStaticMarkup(
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <MenuGroup>
            <MenuLabel>Actions</MenuLabel>
            <MenuItem>Edit</MenuItem>
            <MenuSeparator />
            <MenuCheckboxItem defaultChecked>Pinned</MenuCheckboxItem>
            <MenuRadioGroup defaultValue="a">
              <MenuRadioItem value="a">Alpha</MenuRadioItem>
            </MenuRadioGroup>
          </MenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    )

    expect(html).toContain("Actions")
  })

  it("renders MenuListDemo cleanly in SSR with unique landmark and h4 heading", () => {
    const html = renderToStaticMarkup(<MenuListDemo />)
    expect(html).toContain('aria-label="Menu list interactive demo"')
    expect(html).toContain("<h4")
    expect(html).toContain("Drilldown")
    expect(html).toContain("Nested drawer")
    expect(html).toContain("Open in dialog")
  })

  it("supports ArrowDown/ArrowUp wrap-around, Home/End, disabled skipping, and container-focused entry in MenuList", () => {
    const root = createTestRoot()
    root.render(
      <MenuList aria-label="Document actions">
        <MenuItem>Rename</MenuItem>
        <MenuItem disabled>Archived</MenuItem>
        <MenuCheckboxItem defaultChecked>Pinned</MenuCheckboxItem>
        <MenuRadioGroup defaultValue="compact">
          <MenuRadioItem value="compact">Compact</MenuRadioItem>
        </MenuRadioGroup>
        <MenuItem variant="destructive">Delete</MenuItem>
      </MenuList>,
    )

    const menu = root.container.querySelector<HTMLElement>('[role="menu"]')
    expect(menu).not.toBeNull()
    const [rename, pinned, compact, del] = Array.from(
      root.container.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled]), [role="menuitemradio"]:not([disabled])',
      ),
    )
    expect([rename, pinned, compact, del].map((el) => el?.textContent)).toEqual(
      ["Rename", "Pinned", "Compact", "Delete"],
    )

    const press = (
      target: HTMLElement,
      key: string,
      init?: KeyboardEventInit,
    ) => {
      const event = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      })
      act(() => {
        target.dispatchEvent(event)
      })
      return event
    }

    // Starting from the menu container itself: ArrowDown enters first, ArrowUp enters last
    menu!.focus()
    expect(press(menu!, "ArrowDown").defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(rename)

    menu!.focus()
    expect(press(menu!, "ArrowUp").defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(del)

    // ArrowDown wraps from last item back to first enabled item
    expect(press(del!, "ArrowDown").defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(rename)

    // ArrowDown skips the disabled item between Rename and Pinned
    expect(press(rename!, "ArrowDown").defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(pinned)

    // ArrowUp skips back over the disabled item, then wraps from first to last
    expect(press(pinned!, "ArrowUp").defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(rename)
    expect(press(rename!, "ArrowUp").defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(del)

    // Home jumps to first enabled item; End jumps to last enabled item
    expect(press(del!, "Home").defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(rename)
    expect(press(rename!, "End").defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(del)

    // Unhandled keys leave focus unchanged and do not call preventDefault
    expect(press(del!, "ArrowLeft").defaultPrevented).toBe(false)
    expect(press(del!, "ArrowRight").defaultPrevented).toBe(false)
    expect(press(del!, "Enter").defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(del)
  })

  it("ignores roving navigation keys during IME composition or from editable targets", () => {
    const root = createTestRoot()
    root.render(
      <MenuList aria-label="Searchable menu">
        <input aria-label="Filter items" />
        <MenuItem>First</MenuItem>
        <MenuItem>Second</MenuItem>
      </MenuList>,
    )

    const input = root.container.querySelector<HTMLInputElement>("input")
    const [first] = Array.from(
      root.container.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    )
    expect(input).not.toBeNull()
    expect(first).not.toBeUndefined()

    input!.focus()
    const inputEvent = new KeyboardEvent("keydown", {
      key: "ArrowDown",
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      input!.dispatchEvent(inputEvent)
    })
    expect(inputEvent.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(input)

    first!.focus()
    const imeEvent = new KeyboardEvent("keydown", {
      key: "ArrowDown",
      isComposing: true,
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      first!.dispatchEvent(imeEvent)
    })
    expect(imeEvent.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(first)

    const webkitImeEvent = new KeyboardEvent("keydown", {
      key: "ArrowDown",
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      first!.dispatchEvent(webkitImeEvent)
    })
    expect(webkitImeEvent.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(first)
  })

  it("delivers live subMode and onClose updates to a retained MenuList across RetainedBranch", () => {
    const root = createTestRoot()
    const firstClose = vi.fn()
    const nextClose = vi.fn()

    function RetainedMenuHarness({
      subMode,
      onClose,
      retained,
    }: {
      readonly subMode: MenuListSubMode
      readonly onClose: () => void
      readonly retained: boolean
    }) {
      const overlay = useMemo(
        () => ({
          open: true,
          session: { id: 1, phase: "live" as const },
          close: onClose,
          root: { onOpenChangeComplete: () => {} },
          content: { ref: () => {} },
          hoverCardContent: { ref: () => {} },
          contentRef: { current: null },
        }),
        [onClose],
      )
      const menu = useMenuListSession(
        overlay,
        <>
          <ContextProbe />
          <MenuItem>Rename</MenuItem>
          <MenuSub id="share" label="Share">
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </>,
        subMode,
      )
      const liveElement = <MenuList {...menu.list} />
      const [held, setHeld] = useState<{
        readonly subMode: MenuListSubMode
        readonly element: ReactElement
      }>(() => ({ subMode, element: liveElement }))
      if (!retained && held.subMode !== subMode) {
        setHeld({ subMode, element: liveElement })
      }
      return (
        <RetainedBranch value={retained}>
          {retained ? held.element : liveElement}
        </RetainedBranch>
      )
    }

    root.render(
      <RetainedMenuHarness
        subMode="drilldown"
        onClose={firstClose}
        retained={false}
      />,
    )
    expect(
      root.container.querySelector("[data-has-context]")?.textContent,
    ).toBe("drilldown")

    // Freeze the MenuList element under RetainedBranch and update both subMode and onClose
    root.render(
      <RetainedMenuHarness
        subMode="nested-drawer"
        onClose={nextClose}
        retained
      />,
    )
    expect(
      root.container.querySelector("[data-has-context]")?.textContent,
    ).toBe("nested-drawer")
    expect(
      root.container.querySelector('[data-slot="menu-sub-trigger"]'),
    ).not.toBeNull()

    const rename = Array.from(
      root.container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    ).find((el) => el.textContent?.trim() === "Rename")
    expect(rename).toBeDefined()
    act(() => {
      rename!.click()
    })
    expect(nextClose).toHaveBeenCalledTimes(1)
    expect(firstClose).not.toHaveBeenCalled()
  })

  it("preserves useMenuListSession submenu path across Surface Swaps and resets cleanly on ended or mid-exit reopen", () => {
    const root = createTestRoot()
    let latestMenu!: ReturnType<typeof useMenuListSession>

    function SessionLifecycleHarness({
      open,
      session,
      controlledSubOpen,
    }: {
      readonly open: boolean
      readonly session: {
        readonly id: number
        readonly phase: "ended" | "live" | "withdrawing"
      }
      readonly controlledSubOpen?: boolean
    }) {
      const overlay = useMemo(
        () => ({
          open,
          session,
          close: () => {},
          root: { onOpenChangeComplete: () => {} },
          content: { ref: () => {} },
          hoverCardContent: { ref: () => {} },
          contentRef: { current: null },
        }),
        [open, session],
      )
      const menu = useMenuListSession(
        overlay,
        <>
          <MenuItem>Rename</MenuItem>
          <MenuSub id="share" label="Share" open={controlledSubOpen}>
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </>,
        "drilldown",
      )
      useLayoutEffect(() => {
        latestMenu = menu
      })
      return <MenuList {...menu.list} />
    }

    // Start open in session 1 and drill into "share"
    root.render(
      <SessionLifecycleHarness open session={{ id: 1, phase: "live" }} />,
    )
    act(() => {
      latestMenu.list.drilldown.push("share")
    })
    expect(latestMenu.list.drilldown.currentView).toBe("share")
    expect(root.container.textContent).toContain("Copy link")

    // Surface Swap (withdrawing -> live, same session id=1) preserves submenu path
    root.render(
      <SessionLifecycleHarness
        open
        session={{ id: 1, phase: "withdrawing" }}
      />,
    )
    expect(latestMenu.list.drilldown.currentView).toBe("share")
    root.render(
      <SessionLifecycleHarness open session={{ id: 1, phase: "live" }} />,
    )
    expect(latestMenu.list.drilldown.currentView).toBe("share")

    // Exiting (open: false, phase: "live") keeps submenu path intact during exit animation
    root.render(
      <SessionLifecycleHarness
        open={false}
        session={{ id: 1, phase: "live" }}
      />,
    )
    expect(latestMenu.list.drilldown.currentView).toBe("share")

    // Mid-exit reopen (id advances 1 -> 2 without passing through ended) resets to root with idle direction
    root.render(
      <SessionLifecycleHarness open session={{ id: 2, phase: "live" }} />,
    )
    expect(latestMenu.list.drilldown.canGoBack).toBe(false)
    expect(latestMenu.list.drilldown.direction).toBe("idle")
    expect(root.container.textContent).toContain("Rename")
    expect(root.container.textContent).not.toContain("Copy link")

    // Push again in session 2, then end session 2 -> resets to root
    act(() => {
      latestMenu.list.drilldown.push("share")
    })
    expect(latestMenu.list.drilldown.currentView).toBe("share")
    root.render(
      <SessionLifecycleHarness
        open={false}
        session={{ id: 2, phase: "ended" }}
      />,
    )
    expect(latestMenu.list.drilldown.canGoBack).toBe(false)

    // Opening session 3 directly onto a controlled MenuSub open={true} pushes "share" immediately
    root.render(
      <SessionLifecycleHarness
        open
        session={{ id: 3, phase: "live" }}
        controlledSubOpen
      />,
    )
    expect(latestMenu.list.drilldown.currentView).toBe("share")
    expect(root.container.textContent).toContain("Copy link")
  })

  it("omits type attribute on non-native render anchors while preserving type=button on native button controls", () => {
    const root = createTestRoot()
    root.render(
      <>
        <MenuList subMode="drilldown" aria-label="Drilldown menu">
          <MenuItem>Default Button</MenuItem>
          <MenuItem nativeButton render={<button type="submit" />}>
            Submit Button
          </MenuItem>
          <MenuItem render={<a href="/docs" data-link="item" />}>
            Docs Link
          </MenuItem>
          <MenuCheckboxItem render={<a href="/pin" data-link="checkbox" />}>
            Pin Link
          </MenuCheckboxItem>
          <MenuRadioGroup defaultValue="a">
            <MenuRadioItem value="a" render={<a href="/a" data-link="radio" />}>
              Alpha Link
            </MenuRadioItem>
          </MenuRadioGroup>
          <MenuSub id="more" label="More">
            <MenuSubTrigger>Default Sub</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Nested</MenuItem>
            </MenuSubContent>
          </MenuSub>
          <MenuSub id="more-link" label="More Link">
            <MenuSubTrigger render={<a href="#more" data-link="sub-dd" />}>
              Sub Link
            </MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Nested Link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuList>
        <MenuList subMode="nested-drawer" aria-label="Drawer menu">
          <MenuSub id="drawer-default" label="Drawer Default">
            <MenuSubTrigger>Drawer Default Sub</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Drawer Nested</MenuItem>
            </MenuSubContent>
          </MenuSub>
          <MenuSub id="drawer-link" label="Drawer Link">
            <MenuSubTrigger
              render={<a href="#drawer" data-link="sub-drawer" />}
            >
              Drawer Sub Link
            </MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Drawer Nested Link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuList>
      </>,
    )

    const buttons = Array.from(
      root.container.querySelectorAll<HTMLButtonElement>("button"),
    )
    const defaultItem = buttons.find(
      (b) => b.textContent?.trim() === "Default Button",
    )
    const submitItem = buttons.find(
      (b) => b.textContent?.trim() === "Submit Button",
    )
    const defaultSub = buttons.find(
      (b) => b.textContent?.trim() === "Default Sub",
    )
    const drawerDefaultSub = buttons.find(
      (b) => b.textContent?.trim() === "Drawer Default Sub",
    )
    expect(defaultItem?.getAttribute("type")).toBe("button")
    expect(submitItem?.getAttribute("type")).toBe("submit")
    expect(defaultSub?.getAttribute("type")).toBe("button")
    expect(drawerDefaultSub?.getAttribute("type")).toBe("button")

    for (const marker of [
      "item",
      "checkbox",
      "radio",
      "sub-dd",
      "sub-drawer",
    ]) {
      const anchor = root.container.querySelector<HTMLAnchorElement>(
        `a[data-link="${marker}"]`,
      )
      expect(anchor, `expected anchor for ${marker}`).not.toBeNull()
      expect(
        anchor!.hasAttribute("type"),
        `anchor ${marker} should omit type`,
      ).toBe(false)
    }
  })

  it("supports element-form and function-form render props on MenuGroup, MenuLabel, MenuRadioGroup, and MenuSeparator in adapted mode", () => {
    const root = createTestRoot()
    const groupRef: { current: HTMLElement | null } = { current: null }
    const labelRef: { current: HTMLElement | null } = { current: null }
    const radioGroupRef: { current: HTMLElement | null } = { current: null }
    const separatorRef: { current: HTMLElement | null } = { current: null }

    root.render(
      <MenuList aria-label="Custom rendered menu">
        <MenuGroup
          ref={groupRef as React.Ref<HTMLDivElement>}
          className="tracking-wide"
          render={<section data-custom-group="element" className="italic" />}
        >
          <MenuLabel
            ref={labelRef as React.Ref<HTMLDivElement>}
            render={(props) => (
              <h5
                {...props}
                id="custom-menu-label"
                data-custom-label="function"
              />
            )}
          >
            Custom Section
          </MenuLabel>
          <MenuItem>Action</MenuItem>
        </MenuGroup>
        <MenuSeparator
          ref={separatorRef as React.Ref<HTMLDivElement>}
          render={<hr data-custom-sep="element" />}
        />
        <MenuRadioGroup
          ref={radioGroupRef as React.Ref<HTMLDivElement>}
          defaultValue="a"
          disabled
          render={(props, state) => (
            <fieldset
              {...(props as React.ComponentProps<"fieldset">)}
              data-custom-radio="function"
              data-state-disabled={String(state.disabled)}
            />
          )}
        >
          <MenuRadioItem value="a">Alpha</MenuRadioItem>
        </MenuRadioGroup>
      </MenuList>,
    )

    const group = root.container.querySelector<HTMLElement>(
      'section[data-custom-group="element"]',
    )
    const label = root.container.querySelector<HTMLElement>(
      'h5[data-custom-label="function"]',
    )
    const separator = root.container.querySelector<HTMLElement>(
      'hr[data-custom-sep="element"]',
    )
    const radioGroup = root.container.querySelector<HTMLElement>(
      'fieldset[data-custom-radio="function"]',
    )

    expect(group).not.toBeNull()
    expect(groupRef.current).toBe(group)
    expect(group!.getAttribute("role")).toBe("group")
    expect(group!.getAttribute("data-slot")).toBe("menu-group")
    expect(group!.getAttribute("aria-labelledby")).toBe("custom-menu-label")
    expect(group!.className).toContain("tracking-wide")
    expect(group!.className).toContain("italic")

    expect(label).not.toBeNull()
    expect(labelRef.current).toBe(label)
    expect(label!.getAttribute("data-slot")).toBe("menu-label")
    expect(label!.textContent).toBe("Custom Section")

    expect(separator).not.toBeNull()
    expect(separatorRef.current).toBe(separator)
    expect(separator!.getAttribute("data-slot")).toBe("menu-separator")

    expect(radioGroup).not.toBeNull()
    expect(radioGroupRef.current).toBe(radioGroup)
    expect(radioGroup!.getAttribute("role")).toBe("group")
    expect(radioGroup!.getAttribute("data-slot")).toBe("menu-radio-group")
    expect(radioGroup!.getAttribute("data-state-disabled")).toBe("true")
  })

  it("preserves MenuSub fiber, captured label, and submenu items when drilling down inside custom-rendered MenuGroup", () => {
    function SectionFrame(props: React.ComponentProps<"section">) {
      return <section data-section-frame="" {...props} />
    }

    for (const [label, renderProp] of [
      ["element render", <section data-custom-group="section" />],
      [
        "function wrapper render",
        (props: React.ComponentProps<"div">) => (
          <SectionFrame {...(props as React.ComponentProps<"section">)} />
        ),
      ],
    ] as const) {
      const root = createTestRoot()
      try {
        root.render(
          <MenuList aria-label={`Drilldown ${label}`} subMode="drilldown">
            <MenuGroup render={renderProp}>
              <MenuSub>
                <MenuSubTrigger>Export</MenuSubTrigger>
                <MenuSubContent>
                  <MenuItem>CSV</MenuItem>
                </MenuSubContent>
              </MenuSub>
            </MenuGroup>
          </MenuList>,
        )

        const trigger = root.container.querySelector<HTMLButtonElement>(
          'button[role="menuitem"][aria-haspopup="menu"]',
        )
        expect(trigger, `${label} should mount sub trigger`).not.toBeNull()
        act(() => {
          trigger!.click()
        })

        const title = root.container.querySelector<HTMLElement>(
          '[data-slot="drilldown-title"]',
        )
        expect(
          title?.textContent,
          `${label} should preserve captured title`,
        ).toBe("Export")
        const csvItem = root.container.querySelector<HTMLElement>(
          '[data-slot="menu-item"]',
        )
        expect(
          csvItem?.textContent,
          `${label} should render submenu item`,
        ).toBe("CSV")
      } finally {
        root.unmount()
      }
    }
  })

  it("re-syncs MenuGroup aria-labelledby when a stable MenuLabel function render updates its DOM id", () => {
    const root = createTestRoot()
    const renderHeading = (
      props: React.ComponentProps<"div"> & { "data-heading-id"?: string },
    ) => {
      const { "data-heading-id": headingId, ...rest } = props
      return <h5 {...rest} id={headingId} />
    }

    const renderTree = (headingId: string) => (
      <MenuList aria-label="Dynamic label id menu">
        <MenuGroup>
          <MenuLabel
            render={renderHeading}
            {...({ "data-heading-id": headingId } as Record<string, string>)}
          >
            Actions
          </MenuLabel>
          <MenuItem>Run</MenuItem>
        </MenuGroup>
      </MenuList>
    )

    root.render(renderTree("heading-v1"))
    expect(
      root.container
        .querySelector('[data-slot="menu-group"]')
        ?.getAttribute("aria-labelledby"),
    ).toBe("heading-v1")

    root.render(renderTree("heading-v2"))
    expect(
      root.container
        .querySelector('[data-slot="menu-group"]')
        ?.getAttribute("aria-labelledby"),
    ).toBe("heading-v2")
  })

  it("skips menuList.onClose when MenuCheckboxItem or MenuRadioItem closeOnClick change is canceled via details.cancel()", () => {
    const onCloseCheckbox = vi.fn()
    const onCloseRadio = vi.fn()
    let cancelCheckbox = true
    let cancelRadio = true

    const root = createTestRoot()
    root.render(
      <div>
        <MenuList onClose={onCloseCheckbox}>
          <MenuCheckboxItem
            closeOnClick
            defaultChecked={false}
            onCheckedChange={(_next, details) => {
              if (cancelCheckbox) {
                details.cancel()
              }
            }}
          >
            Pin item
          </MenuCheckboxItem>
        </MenuList>
        <MenuList onClose={onCloseRadio}>
          <MenuRadioGroup
            defaultValue="a"
            onValueChange={(_next, details) => {
              if (cancelRadio) {
                details.cancel()
              }
            }}
          >
            <MenuRadioItem closeOnClick value="b">
              Option B
            </MenuRadioItem>
          </MenuRadioGroup>
        </MenuList>
      </div>,
    )

    const checkboxItem = root.container.querySelector<HTMLElement>(
      '[role="menuitemcheckbox"]',
    )
    const radioItem = root.container.querySelector<HTMLElement>(
      '[role="menuitemradio"]',
    )
    expect(checkboxItem).not.toBeNull()
    expect(radioItem).not.toBeNull()

    // Canceled checkbox and radio clicks must not mutate state or close the menu
    act(() => {
      checkboxItem!.click()
      radioItem!.click()
    })
    expect(onCloseCheckbox).not.toHaveBeenCalled()
    expect(onCloseRadio).not.toHaveBeenCalled()
    expect(checkboxItem!.getAttribute("aria-checked")).toBe("false")
    expect(radioItem!.getAttribute("aria-checked")).toBe("false")

    // Uncanceled clicks update state and invoke onClose once
    cancelCheckbox = false
    cancelRadio = false
    act(() => {
      checkboxItem!.click()
      radioItem!.click()
    })
    expect(onCloseCheckbox).toHaveBeenCalledTimes(1)
    expect(onCloseRadio).toHaveBeenCalledTimes(1)
    expect(checkboxItem!.getAttribute("aria-checked")).toBe("true")
    expect(radioItem!.getAttribute("aria-checked")).toBe("true")
  })

  it("forwards caller props and ref on MenuSubContent in drilldown and nested-drawer modes while preserving data-slot, aria-label, className, and stripping positioner props", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const drillRef: { current: HTMLDivElement | null } = { current: null }
    const drawerRef: { current: HTMLDivElement | null } = { current: null }
    const drillKeyDown = vi.fn()
    const drawerKeyDown = vi.fn()

    try {
      const root = createTestRoot()
      root.render(
        <div>
          <MenuList subMode="drilldown">
            <MenuSub id="share" label="Share">
              <MenuSubTrigger>Share drilldown</MenuSubTrigger>
              <MenuSubContent
                id="custom-drill-id"
                data-testid="drill-sub-content"
                className="tracking-wide"
                style={{ color: "rgb(255, 0, 0)" }}
                aria-label="Share submenu"
                align="start"
                alignOffset={-4}
                side="right"
                sideOffset={8}
                onKeyDown={drillKeyDown}
                ref={(node) => {
                  drillRef.current = node
                }}
              >
                <MenuItem>Copy link</MenuItem>
              </MenuSubContent>
            </MenuSub>
          </MenuList>

          <MenuList subMode="nested-drawer">
            <MenuSub id="share-drawer" label="Share drawer" defaultOpen>
              <MenuSubTrigger>Share drawer</MenuSubTrigger>
              <MenuSubContent
                id="custom-drawer-id"
                data-testid="drawer-sub-content"
                className="tracking-tight"
                style={{ color: "rgb(0, 0, 255)" }}
                aria-label="Share drawer menu"
                align="end"
                alignOffset={2}
                side="left"
                sideOffset={6}
                onKeyDown={drawerKeyDown}
                ref={(node) => {
                  drawerRef.current = node
                }}
              >
                <MenuItem>Copy drawer link</MenuItem>
              </MenuSubContent>
            </MenuSub>
          </MenuList>
        </div>,
      )

      const trigger = Array.from(
        root.container.querySelectorAll<HTMLButtonElement>("button"),
      ).find((button) => button.textContent?.includes("Share drilldown"))
      expect(trigger).toBeDefined()
      act(() => {
        trigger!.click()
      })

      // Drilldown mode: props and ref land on the active submenu menu surface without clobbering DrilldownView
      const drillView = root.container.querySelector<HTMLElement>(
        '[data-slot="drilldown-view"][data-view="share"]',
      )
      expect(drillView).not.toBeNull()
      const drillSurface = root.container.querySelector<HTMLDivElement>(
        '[data-testid="drill-sub-content"]',
      )
      expect(drillSurface).not.toBeNull()
      expect(drillRef.current).toBe(drillSurface)
      expect(drillSurface!.id).toBe("custom-drill-id")
      expect(drillSurface!.getAttribute("data-slot")).toBe("menu-list")
      expect(drillSurface!.getAttribute("aria-label")).toBe("Share submenu")
      expect(drillSurface!.className).toContain("tracking-wide")
      expect(drillSurface!.style.color).toBe("rgb(255, 0, 0)")

      act(() => {
        drillSurface!.dispatchEvent(
          new KeyboardEvent("keydown", { key: "a", bubbles: true }),
        )
      })
      expect(drillKeyDown).toHaveBeenCalledTimes(1)

      // Nested-drawer mode: props and ref land on DrawerContent (drawer-popup), aria-label on inner menu
      const drawerSurface = document.body.querySelector<HTMLDivElement>(
        '[data-testid="drawer-sub-content"]',
      )
      expect(drawerSurface).not.toBeNull()
      expect(drawerRef.current).toBe(drawerSurface)
      expect(drawerSurface!.id).toBe("custom-drawer-id")
      expect(drawerSurface!.getAttribute("data-slot")).toBe("drawer-popup")
      expect(drawerSurface!.className).toContain("tracking-tight")
      expect(drawerSurface!.style.color).toBe("rgb(0, 0, 255)")
      const nestedMenu = drawerSurface!.querySelector<HTMLElement>(
        '[role="menu"][aria-label="Share drawer menu"]',
      )
      expect(nestedMenu).not.toBeNull()

      act(() => {
        drawerSurface!.dispatchEvent(
          new KeyboardEvent("keydown", { key: "b", bubbles: true }),
        )
      })
      expect(drawerKeyDown).toHaveBeenCalledTimes(1)

      expect(consoleErrorSpy).not.toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it("supports initial MenuSub defaultOpen in drilldown mode across StrictMode, Back navigation, disabled, siblings, nested submenus, and session swaps", () => {
    // 1. Standalone + StrictMode: opens once on mount and stays at root after Back
    const root = createTestRoot()
    root.render(
      <StrictMode>
        <MenuList subMode="drilldown">
          <MenuItem>Rename</MenuItem>
          <MenuSub id="share" label="Share" defaultOpen>
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuList>
      </StrictMode>,
    )
    expect(root.container.textContent).toContain("Copy link")

    const backButton = root.container.querySelector<HTMLButtonElement>(
      '[data-slot="drilldown-back"]',
    )
    expect(backButton).not.toBeNull()
    act(() => {
      backButton!.click()
    })
    expect(root.container.textContent).toContain("Rename")
    expect(root.container.textContent).not.toContain("Copy link")

    // 2. Disabled defaultOpen stays at root; sibling defaultOpen opens first enabled sibling only
    const siblingRoot = createTestRoot()
    siblingRoot.render(
      <StrictMode>
        <MenuList subMode="drilldown">
          <MenuSub id="blocked" label="Blocked" defaultOpen disabled>
            <MenuSubTrigger>Blocked</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Blocked action</MenuItem>
            </MenuSubContent>
          </MenuSub>
          <MenuSub id="first" label="First" defaultOpen>
            <MenuSubTrigger>First</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>First action</MenuItem>
              <MenuSub id="nested" label="Nested" defaultOpen>
                <MenuSubTrigger>Nested</MenuSubTrigger>
                <MenuSubContent>
                  <MenuItem>Nested action</MenuItem>
                </MenuSubContent>
              </MenuSub>
            </MenuSubContent>
          </MenuSub>
          <MenuSub id="second" label="Second" defaultOpen>
            <MenuSubTrigger>Second</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Second action</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuList>
      </StrictMode>,
    )
    const drilldownEl = siblingRoot.container.querySelector<HTMLElement>(
      '[data-slot="drilldown"]',
    )
    expect(drilldownEl?.getAttribute("data-view")).toBe("nested")
    expect(siblingRoot.container.textContent).toContain("Nested action")
    expect(siblingRoot.container.textContent).not.toContain("Second action")

    // 3. useMenuListSession: opens once per session, does not reopen on Surface Swap after user Back, reopens on new session
    let latestSessionMenu!: ReturnType<typeof useMenuListSession>
    function SessionDefaultOpenHarness({
      open,
      session,
      mountKey,
    }: {
      readonly open: boolean
      readonly session: {
        readonly id: number
        readonly phase: "ended" | "live" | "withdrawing"
      }
      readonly mountKey: number
    }) {
      const overlay = useMemo(
        () => ({
          open,
          session,
          close: () => {},
          root: { onOpenChangeComplete: () => {} },
          content: { ref: () => {} },
          hoverCardContent: { ref: () => {} },
          contentRef: { current: null },
        }),
        [open, session],
      )
      const menu = useMenuListSession(
        overlay,
        <>
          <MenuItem>Rename</MenuItem>
          <MenuSub id="share" label="Share" defaultOpen>
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </>,
        "drilldown",
      )
      useLayoutEffect(() => {
        latestSessionMenu = menu
      })
      return <MenuList key={mountKey} {...menu.list} />
    }

    const sessionRoot = createTestRoot()
    sessionRoot.render(
      <SessionDefaultOpenHarness
        open
        session={{ id: 1, phase: "live" }}
        mountKey={1}
      />,
    )
    expect(latestSessionMenu.list.drilldown.currentView).toBe("share")
    expect(sessionRoot.container.textContent).toContain("Copy link")

    // User navigates back to root in session 1
    act(() => {
      latestSessionMenu.list.drilldown.pop()
    })
    expect(latestSessionMenu.list.drilldown.canGoBack).toBe(false)

    // Simulated Surface Swap remounts MenuList within same session 1 -> must NOT reopen "share"
    sessionRoot.render(
      <SessionDefaultOpenHarness
        open
        session={{ id: 1, phase: "live" }}
        mountKey={2}
      />,
    )
    expect(latestSessionMenu.list.drilldown.canGoBack).toBe(false)
    expect(sessionRoot.container.textContent).not.toContain("Copy link")

    // Closing session 1 and opening fresh session 2 -> opens defaultOpen "share" again
    sessionRoot.render(
      <SessionDefaultOpenHarness
        open={false}
        session={{ id: 1, phase: "ended" }}
        mountKey={2}
      />,
    )
    sessionRoot.render(
      <SessionDefaultOpenHarness
        open
        session={{ id: 2, phase: "live" }}
        mountKey={3}
      />,
    )
    expect(latestSessionMenu.list.drilldown.currentView).toBe("share")
    expect(sessionRoot.container.textContent).toContain("Copy link")
  })

  it("syncs MenuSub defaultOpen and controlled open with session drilldown in useMenuListSession nested-drawer mode", () => {
    // 1. defaultOpen inside useMenuListSession(..., "nested-drawer")
    let latestDefaultMenu!: ReturnType<typeof useMenuListSession>
    function NestedDrawerDefaultOpenHarness({
      open,
      session,
      mountKey,
    }: {
      readonly open: boolean
      readonly session: {
        readonly id: number
        readonly phase: "ended" | "live" | "withdrawing"
      }
      readonly mountKey: number
    }) {
      const overlay = useMemo(
        () => ({
          open,
          session,
          close: () => {},
          root: { onOpenChangeComplete: () => {} },
          content: { ref: () => {} },
          hoverCardContent: { ref: () => {} },
          contentRef: { current: null },
        }),
        [open, session],
      )
      const menu = useMenuListSession(
        overlay,
        <>
          <MenuItem>Rename</MenuItem>
          <MenuSub id="share" label="Share" defaultOpen>
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent data-testid="nested-session-default-sub">
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </>,
        "nested-drawer",
      )
      useLayoutEffect(() => {
        latestDefaultMenu = menu
      })
      return <MenuList key={mountKey} {...menu.list} />
    }

    const defaultRoot = createTestRoot()
    defaultRoot.render(
      <NestedDrawerDefaultOpenHarness
        open
        session={{ id: 1, phase: "live" }}
        mountKey={1}
      />,
    )
    expect(latestDefaultMenu.list.drilldown.currentView).toBe("share")
    expect(
      document.body.querySelector('[data-testid="nested-session-default-sub"]'),
    ).not.toBeNull()

    // Popping back and remounting within session 1 must not reopen defaultOpen
    act(() => {
      latestDefaultMenu.list.drilldown.pop()
    })
    expect(latestDefaultMenu.list.drilldown.canGoBack).toBe(false)
    defaultRoot.render(
      <NestedDrawerDefaultOpenHarness
        open
        session={{ id: 1, phase: "live" }}
        mountKey={2}
      />,
    )
    expect(latestDefaultMenu.list.drilldown.canGoBack).toBe(false)

    // Starting session 2 re-applies defaultOpen
    defaultRoot.render(
      <NestedDrawerDefaultOpenHarness
        open={false}
        session={{ id: 1, phase: "ended" }}
        mountKey={2}
      />,
    )
    defaultRoot.render(
      <NestedDrawerDefaultOpenHarness
        open
        session={{ id: 2, phase: "live" }}
        mountKey={3}
      />,
    )
    expect(latestDefaultMenu.list.drilldown.currentView).toBe("share")
    defaultRoot.unmount()

    // 2. Controlled open inside useMenuListSession(..., "nested-drawer")
    let latestControlledMenu!: ReturnType<typeof useMenuListSession>
    function NestedDrawerControlledHarness({
      subOpen,
    }: {
      readonly subOpen: boolean
    }) {
      const overlay = useMemo(
        () => ({
          open: true,
          session: { id: 1, phase: "live" as const },
          close: () => {},
          root: { onOpenChangeComplete: () => {} },
          content: { ref: () => {} },
          hoverCardContent: { ref: () => {} },
          contentRef: { current: null },
        }),
        [],
      )
      const menu = useMenuListSession(
        overlay,
        <>
          <MenuItem>Rename</MenuItem>
          <MenuSub id="export" label="Export" open={subOpen}>
            <MenuSubTrigger>Export</MenuSubTrigger>
            <MenuSubContent data-testid="nested-session-controlled-sub">
              <MenuItem>Export CSV</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </>,
        "nested-drawer",
      )
      useLayoutEffect(() => {
        latestControlledMenu = menu
      })
      return <MenuList {...menu.list} />
    }

    const controlledRoot = createTestRoot()
    controlledRoot.render(<NestedDrawerControlledHarness subOpen={false} />)
    expect(latestControlledMenu.list.drilldown.canGoBack).toBe(false)

    controlledRoot.render(<NestedDrawerControlledHarness subOpen={true} />)
    expect(latestControlledMenu.list.drilldown.currentView).toBe("export")
    expect(
      document.body.querySelector(
        '[data-testid="nested-session-controlled-sub"]',
      ),
    ).not.toBeNull()

    controlledRoot.render(<NestedDrawerControlledHarness subOpen={false} />)
    expect(latestControlledMenu.list.drilldown.canGoBack).toBe(false)
    controlledRoot.unmount()
  })
})
