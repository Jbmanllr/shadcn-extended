import {
  cloneElement,
  createRef,
  isValidElement,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import { Link, MemoryRouter, useLocation } from "react-router"
import { afterEach, expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"
import {
  BreadcrumbOverflowList,
  type BreadcrumbOverflowListProps,
} from "@/components/ui/shadcn-extended/breadcrumb-overflow-list"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { NavList } from "@/components/ui/shadcn-extended/nav-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  BarRetractionLockContext,
  createBarRetractionLockController,
} from "@/lib/bar-retraction-lock-context"
import {
  nextFrames,
  pressTab,
  tapOverflowTrigger,
} from "../../setup/browser-helpers"

afterEach(() => {
  vi.restoreAllMocks()
})

const path = ["Home", "Projects", "Atlas", "API"]
function Divider({ width = 10 }) {
  return (
    <span data-divider="" style={{ display: "block", width }}>
      /
    </span>
  )
}
function Trail({
  width = 480,
  names = path,
  root = 80,
  links = [],
  extra,
  ...props
}: BreadcrumbOverflowListProps & {
  width?: number
  root?: number | string
  names?: string[]
  links?: (ComponentProps<typeof BreadcrumbLink> & {
    "data-adaptive-focus"?: string
  })[]
  extra?: ReactNode
}) {
  return (
    <Breadcrumb aria-label="Project path">
      <BreadcrumbOverflowList
        style={{ width, columnGap: 5 }}
        separator={<Divider />}
        {...props}
      >
        <>
          {names.map((name, i) => (
            <BreadcrumbItem key={i} style={{ width: i === 0 ? root : 80 }}>
              <BreadcrumbLink href={"#" + i} {...links[i]}>
                {name}
              </BreadcrumbLink>
            </BreadcrumbItem>
          ))}
        </>
        {extra}
        <BreadcrumbItem style={{ width: 80 }}>
          <BreadcrumbPage>Settings</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbOverflowList>
    </Breadcrumb>
  )
}
const row = () => document.querySelector("ol")!
const button = () => page.getByRole("button", { name: "Show hidden ancestors" })
const item = (name: string) => page.getByRole("menuitem", { name, exact: true })
function visible() {
  return [...row().querySelectorAll("a,button,[aria-current]")].map((e) =>
    e.tagName === "BUTTON" ? "…" : e.textContent,
  )
}
async function resize(width: number) {
  row().style.width = width + "px"
  await nextFrames()
}

it("returns to the latest destination after a vetoed resize dismissal", async () => {
  const close = vi.fn()
  let veto = true
  await render(
    <Trail
      width={136}
      onOpenChange={(open, details) => {
        if (open) return
        close()
        if (veto) details.cancel()
      }}
    />,
  )
  await nextFrames()
  button().element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Home")).toHaveFocus()
  await resize(480)
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Projects")).toHaveFocus()
  expect(close).toHaveBeenCalledOnce()
  veto = false
  await userEvent.keyboard("{Escape}")
  await expect
    .element(page.getByRole("link", { name: "Projects" }))
    .toHaveFocus()
  expect(close).toHaveBeenCalledTimes(2)
})

it("uses ordinary Tab order, opens only the hidden ancestors and follows a focused ancestor back out", async () => {
  await render(<Trail width={336} />)
  await nextFrames()
  page.getByRole("link", { name: "Home" }).element().focus()
  await pressTab()
  await expect.element(button()).toHaveFocus()
  await pressTab()
  const api = page.getByRole("link", { name: "API", exact: true })
  await expect.element(api).toHaveFocus()
  await pressTab({ shift: true })
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Projects")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Atlas")).toHaveFocus()
  await resize(436)
  await expect.element(page.getByRole("link", { name: "Atlas" })).toHaveFocus()
  expect(visible()).toEqual(["Home", "…", "Atlas", "API", "Settings"])
  await expect.element(button()).toHaveAttribute("aria-expanded", "false")
})

it("defers removing the trigger until a controlled owner accepts closure", async () => {
  const requests = vi.fn()
  const { rerender } = await render(
    <Trail width={336} open={false} onOpenChange={requests} />,
  )
  await nextFrames()
  await button().click()
  await rerender(<Trail width={336} open onOpenChange={requests} />)
  await expect.element(item("Atlas")).toBeVisible()
  item("Atlas").element().focus()
  await resize(480)
  expect(requests.mock.calls.map(([open]) => open)).toEqual([true, false])
  expect(visible()).toEqual(["Home", "…", "API", "Settings"])
  await expect.element(item("Atlas")).toHaveFocus()
  await expect.element(button()).toHaveAttribute("aria-expanded", "true")
  await rerender(<Trail width={480} open={false} onOpenChange={requests} />)
  await expect.element(page.getByRole("link", { name: "Atlas" })).toHaveFocus()
  expect(visible()).toEqual([...path, "Settings"])
})

it("preserves both router render forms and native alternatives without invoking a hidden renderer", async () => {
  function Location() {
    return <output>{useLocation().pathname}</output>
  }
  const select = vi.fn()
  const renderer = vi.fn()
  const ref = createRef<HTMLAnchorElement>()
  await render(
    <MemoryRouter>
      <Trail
        width={136}
        links={[
          { target: "_blank" },
          { onClick: (event) => event.preventDefault() },
          { href: undefined, render: <Link to="/atlas" /> },
          {
            href: undefined,
            id: "api",
            ref,
            onClick: select,
            render: (props) => {
              renderer()
              return <Link {...props} to="/api" />
            },
          },
        ]}
      />
      <Location />
    </MemoryRouter>,
  )
  await nextFrames()
  expect(ref.current).toBeNull()
  renderer.mockClear()
  await resize(180)
  expect(renderer).not.toHaveBeenCalled()
  await button().click()
  await expect.element(item("Atlas")).toHaveAttribute("href", "/atlas")
  await expect.element(item("API")).toHaveAttribute("href", "/api")
  expect(ref.current).toBe(item("API").element())
  expect(document.querySelectorAll("#api")).toHaveLength(1)
  for (const [name, init] of [
    ["Home", {}],
    ["Atlas", { ctrlKey: true }],
    ["Atlas", { button: 1 }],
    ["Projects", {}],
  ] as const) {
    let cancelled = false
    document.addEventListener(
      "click",
      (event) => {
        cancelled = event.defaultPrevented
        event.preventDefault()
      },
      { once: true },
    )
    item(name)
      .element()
      .dispatchEvent(
        new MouseEvent("click", { ...init, bubbles: true, cancelable: true }),
      )
    await nextFrames()
    expect(cancelled).toBe(name === "Projects")
    await expect.element(button()).toHaveAttribute("aria-expanded", "true")
    expect(page.getByRole("status").element().textContent).toBe("/")
  }
  await item("API").click()
  await expect.element(page.getByRole("status")).toHaveTextContent("/api")
  expect(select).toHaveBeenCalledOnce()
  await expect.element(item("API")).not.toBeInTheDocument()
  expect(ref.current).toBeNull()
})

it("binds only the hidden links to the supplied panel and closes once on accepted activation", async () => {
  const changes = vi.fn()
  const navigate = vi.fn()
  function Bound() {
    const overlay = useAdaptiveOverlay({
      nativeSurface: "dropdown",
      responsive: { base: "drawer" },
      onOpenChange: changes,
    })
    return (
      <Trail
        width={336}
        links={[
          {},
          { onClick: (event) => event.preventDefault() },
          { render: <Link to="/atlas" />, href: undefined, onClick: navigate },
        ]}
        overlay={overlay}
        overflow={({ items, trigger }) => (
          <Drawer {...overlay.root}>
            <DrawerTrigger render={trigger} />
            <DrawerContent {...overlay.content}>
              <DrawerHeader>
                <DrawerTitle>Folders</DrawerTitle>
              </DrawerHeader>
              <NavList aria-label="Ancestors">{items}</NavList>
            </DrawerContent>
          </Drawer>
        )}
      />
    )
  }
  await render(
    <MemoryRouter>
      <Bound />
    </MemoryRouter>,
  )
  await nextFrames()
  await button().click()
  const panel = page.getByRole("dialog", { name: "Folders" })
  await expect.element(panel).toBeVisible()
  expect(
    Array.from(panel.element().querySelectorAll("a"), (a) => a.textContent),
  ).toEqual(["Projects", "Atlas"])
  await panel.getByRole("link", { name: "Projects" }).click()
  expect(changes.mock.calls.map(([open]) => open)).toEqual([true])
  await panel.getByRole("link", { name: "Atlas" }).click()
  expect(navigate).toHaveBeenCalledOnce()
  expect(changes.mock.calls.map(([open]) => open)).toEqual([true, false])
  await expect.element(panel).not.toBeInTheDocument()
})

it("tracks the link following a destination without href", async () => {
  await render(
    <Trail
      links={[
        { href: undefined, tabIndex: 0, ...{ "data-adaptive-focus": "first" } },
      ]}
    />,
  )
  await nextFrames()
  const next = page.getByRole("link", { name: "Projects" })
  next.element().focus()
  await resize(236)
  await expect.element(button()).toHaveFocus()
  await resize(480)
  await expect.element(next).toHaveFocus()
})

it("returns to the trigger after a veto when the next link stays hidden", async () => {
  let veto = true
  const close = vi.fn()
  await render(
    <Trail
      width={136}
      onOpenChange={(open, details) => {
        if (open) return
        close()
        if (veto) details.cancel()
      }}
    />,
  )
  await nextFrames()
  button().element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Home")).toHaveFocus()
  await resize(236)
  expect(close).toHaveBeenCalledOnce()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Projects")).toHaveFocus()
  veto = false
  await userEvent.keyboard("{Escape}")
  await expect.element(button()).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Projects")).toHaveFocus()
})

it("keeps a hidden router single through a sibling edit and vetoed restoration", async () => {
  const renderer = vi.fn()
  const ref = createRef<HTMLAnchorElement>()
  const close = vi.fn()
  let veto = true
  const projects = (
    <BreadcrumbItem>
      <BreadcrumbLink
        ref={ref}
        id="projects"
        data-adaptive-focus="projects"
        render={(props) => {
          renderer()
          return (
            <Link {...props} to="/projects" style={{ paddingInline: 32 }} />
          )
        }}
      >
        Projects
      </BreadcrumbLink>
    </BreadcrumbItem>
  )
  const trail = (sibling: string) => (
    <MemoryRouter>
      <Breadcrumb>
        <BreadcrumbOverflowList
          style={{ width: 180, columnGap: 0 }}
          separator={<Divider />}
          onOpenChange={(open, details) => {
            if (open) return
            close()
            if (veto) details.cancel()
          }}
        >
          {projects}
          <BreadcrumbItem>
            <BreadcrumbPage>{sibling}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbOverflowList>
      </Breadcrumb>
    </MemoryRouter>
  )
  const { rerender } = await render(trail("Preferences"))
  await nextFrames()
  expect(visible()).toEqual(["…", "Preferences"])
  renderer.mockClear()
  await rerender(trail("Preferences 2"))
  await nextFrames()
  expect(visible()).toEqual(["…", "Preferences 2"])
  expect(renderer).not.toHaveBeenCalled()
  await button().click()
  await expect.element(item("Projects")).toBeVisible()
  item("Projects").element().focus()
  await resize(300)
  expect(close).toHaveBeenCalledOnce()
  await expect.element(item("Projects")).toHaveFocus()
  expect(ref.current).toBe(item("Projects").element())
  expect(document.querySelectorAll("#projects")).toHaveLength(1)
  veto = false
  await userEvent.keyboard("{Escape}")
  await expect
    .element(page.getByRole("link", { name: "Projects" }))
    .toHaveFocus()
  expect(document.querySelectorAll("#projects")).toHaveLength(1)
})

it("keeps consumer BreadcrumbItem ref stable on router links across sibling edits", async () => {
  const attached = vi.fn()
  const renderTrail = (sibling: string) => (
    <MemoryRouter>
      <Breadcrumb>
        <BreadcrumbOverflowList
          style={{ width: 500, columnGap: 0 }}
          separator={<Divider />}
        >
          <BreadcrumbItem ref={attached}>
            <BreadcrumbLink
              render={<Link to="/" style={{ paddingInline: 5 }} />}
            >
              Root
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem style={{ width: 160 }}>
            <BreadcrumbLink href="/projects">{sibling}</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem style={{ width: 80 }}>
            <BreadcrumbPage>Settings</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbOverflowList>
      </Breadcrumb>
    </MemoryRouter>
  )
  const { rerender } = await render(renderTrail("Projects"))
  await nextFrames()
  expect(visible()).toEqual(["Root", "Projects", "Settings"])
  attached.mockClear()
  await rerender(renderTrail("Projects 2"))
  await nextFrames()
  expect(visible()).toEqual(["Root", "Projects 2", "Settings"])
  expect(attached).not.toHaveBeenCalled()
})

it("applies touch-safe NavList styles and closes on activation for controlled overflow panels without overlay", async () => {
  const closed = vi.fn()
  const navigate = vi.fn()
  function ControlledCustomPanel({ keepMounted = false }) {
    const [open, setOpen] = useState(false)
    return (
      <MemoryRouter>
        <Trail
          width={336}
          open={open}
          onOpenChange={(next) => {
            if (!next) closed()
            setOpen(next)
          }}
          links={[
            {},
            { onClick: (event) => event.preventDefault() },
            {
              href: undefined,
              render: <Link to="/atlas" />,
              onClick: navigate,
            },
          ]}
          overflow={({ items, trigger }) => (
            <>
              {isValidElement<ComponentProps<"button">>(trigger)
                ? cloneElement(trigger, {
                    onClick: () => setOpen((value) => !value),
                  })
                : trigger}
              {open || keepMounted ? (
                <div role="dialog" aria-label="Custom ancestors">
                  <NavList aria-label="Custom ancestors">{items}</NavList>
                </div>
              ) : null}
            </>
          )}
        />
      </MemoryRouter>
    )
  }
  const { rerender } = await render(<ControlledCustomPanel />)
  await nextFrames()
  await button().click()
  const panel = page.getByRole("dialog", { name: "Custom ancestors" })
  await expect.element(panel).toBeVisible()
  const atlas = panel.getByRole("link", { name: "Atlas" })
  expect(atlas.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(
    44,
  )
  await panel.getByRole("link", { name: "Projects" }).click()
  expect(closed).not.toHaveBeenCalled()
  await expect.element(panel).toBeVisible()
  await atlas.click()
  expect(navigate).toHaveBeenCalledOnce()
  expect(closed).toHaveBeenCalledOnce()
  await expect.element(panel).not.toBeInTheDocument()

  // Clicking an item while already closed (e.g. during a custom exit animation)
  // must not fire a spurious onOpenChange(false).
  await rerender(<ControlledCustomPanel keepMounted />)
  await expect.element(panel).toBeVisible()
  await panel.getByRole("link", { name: "Atlas" }).click()
  expect(closed).toHaveBeenCalledOnce()
})

it("preserves disambiguated and explicit-undefined data-adaptive-focus in DropdownMenu items", async () => {
  await render(
    <Trail
      width={136}
      links={[
        { href: "#0", "data-adaptive-focus": "dup" },
        { href: "#1", "data-adaptive-focus": "dup" },
        { href: "#2", "data-adaptive-focus": undefined },
        { href: "#3" },
      ]}
    />,
  )
  await nextFrames()
  await button().click()
  await expect.element(item("Home")).toBeVisible()
  expect(
    Array.from(document.querySelectorAll("[role=menuitem]"), (node) =>
      node.getAttribute("data-adaptive-focus"),
    ),
  ).toEqual(["dup", "dup#2", '["#2"]', '["#3"]'])
  item("Projects").element().focus()
  await resize(480)
  await expect
    .element(page.getByRole("link", { name: "Projects" }))
    .toHaveFocus()
})

it("disambiguates duplicate href and function-form router links across menu rendering and mutations without key errors", async () => {
  const errors = vi.spyOn(console, "error")
  const build = (flipped = false) => (
    <MemoryRouter>
      <Breadcrumb>
        <BreadcrumbOverflowList
          style={{ width: 136, columnGap: 5 }}
          separator={<Divider />}
        >
          <BreadcrumbItem style={{ width: 80 }}>
            <BreadcrumbLink href="#">
              {flipped ? "Start" : "Root"}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem style={{ width: 80 }}>
            <BreadcrumbLink href="#">Team</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem style={{ width: 80 }}>
            <BreadcrumbLink
              render={(props) => <Link {...props} to="/projects" />}
            >
              Projects
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem style={{ width: 80 }}>
            <BreadcrumbLink render={(props) => <Link {...props} to="/api" />}>
              API
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem style={{ width: 80 }}>
            <BreadcrumbPage>Settings</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbOverflowList>
      </Breadcrumb>
    </MemoryRouter>
  )
  const { rerender } = await render(build())
  await nextFrames()
  await button().click()
  await expect.element(item("Root")).toBeVisible()
  expect(
    Array.from(
      document.querySelectorAll("[role=menuitem]"),
      (node) => node.textContent,
    ),
  ).toEqual(["Root", "Team", "Projects", "API"])
  await userEvent.keyboard("{Escape}")
  await expect.element(item("Root")).not.toBeInTheDocument()
  await rerender(build(true))
  await resize(500)
  expect(visible()).toEqual(["Start", "Team", "Projects", "API", "Settings"])
  expect(errors).not.toHaveBeenCalled()
})

it("hands displaced focus to a closed trigger and restores only an uninterrupted visit", async () => {
  await render(
    <>
      <Trail
        links={[
          {},
          {},
          { href: "#shared", "data-adaptive-focus": "first" },
          { href: "#shared", "data-adaptive-focus": "second" },
        ]}
      />
      <input aria-label="Search" />
    </>,
  )
  await nextFrames()
  const api = page.getByRole("link", { name: "API", exact: true })
  api.element().focus()
  await resize(236)
  expect(document.activeElement).toBe(button().element())
  await expect.element(button()).toHaveAttribute("aria-expanded", "false")
  await resize(136)
  await resize(336)
  expect(document.activeElement).toBe(api.element())
  await resize(236)
  expect(document.activeElement).toBe(button().element())
  page.getByRole("textbox").element().focus()
  button().element().focus()
  await resize(336)
  expect(document.activeElement).toBe(button().element())
  page.getByRole("textbox").element().focus()
  await resize(480)
  await expect.element(page.getByRole("textbox")).toHaveFocus()
})

it("retains a surviving focus on widen and waits for a vetoed close with a single Retraction Lock", async () => {
  const lock = createBarRetractionLockController()
  const transition = vi.fn()
  lock.subscribe(() => transition(lock.isLocked()))
  let veto = true
  const close = vi.fn()
  const complete = vi.fn()
  const ref = createRef<HTMLAnchorElement>()
  const { unmount } = await render(
    <BarRetractionLockContext value={lock}>
      <Trail
        width={136}
        links={[{}, {}, { id: "atlas", ref }]}
        onOpenChange={(open, details) => {
          if (!open) {
            close()
            if (veto) details.cancel()
          }
        }}
        onOpenChangeComplete={complete}
      />
    </BarRetractionLockContext>,
  )
  await nextFrames()
  button().element().focus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Home")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Projects")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Atlas")).toHaveFocus()
  expect(lock.isLocked()).toBe(true)
  const focused = ref.current
  await resize(336)
  expect(document.activeElement).toBe(focused)
  expect(visible()).toEqual(["Home", "…", "API", "Settings"])
  expect(close).not.toHaveBeenCalled()
  await resize(436)
  expect(close).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(focused)
  expect(visible()).toEqual(["Home", "…", "API", "Settings"])
  expect(lock.isLocked()).toBe(true)
  expect(document.querySelectorAll("#atlas")).toHaveLength(1)
  veto = false
  await userEvent.keyboard("{Escape}")
  await expect.element(page.getByRole("link", { name: "Atlas" })).toHaveFocus()
  expect(ref.current).toBe(document.activeElement)
  expect(document.querySelectorAll("#atlas")).toHaveLength(1)
  expect(complete.mock.calls.filter(([open]) => !open)).toHaveLength(1)
  await unmount()
  expect(transition.mock.calls).toEqual([[true], [false]])
})

it("falls back to the first hidden entry when a pointer-opened controlled close removes the last trigger", async () => {
  const requests = vi.fn()
  const { rerender } = await render(
    <Trail width={336} open={false} onOpenChange={requests} />,
  )
  await nextFrames()
  await button().click()
  await expect.poll(() => requests.mock.calls[0]?.[0]).toBe(true)
  await rerender(<Trail width={336} open onOpenChange={requests} />)
  await expect.element(item("Projects")).toBeVisible()
  await resize(480)
  expect(requests.mock.calls.map(([open]) => open)).toEqual([true, false])
  expect(visible()).toEqual(["Home", "…", "API", "Settings"])
  await expect.element(item("Atlas")).toBeVisible()
  await rerender(<Trail width={480} open={false} onOpenChange={requests} />)
  await expect
    .element(page.getByRole("link", { name: "Projects" }))
    .toHaveFocus()
  expect(visible()).toEqual([...path, "Settings"])
})

it("binds a supplied session to a touch-opened dropdown and completes it once on redistribution", async () => {
  const complete = vi.fn()
  function Bound() {
    const overlay = useAdaptiveOverlay({
      nativeSurface: "dropdown",
      onOpenChangeComplete: complete,
    })
    return (
      <Trail
        width={336}
        overlay={overlay}
        overflow={({ dropdown }) => dropdown}
      />
    )
  }
  await render(<Bound />)
  await nextFrames()
  await tapOverflowTrigger(button().element())
  await expect.element(item("Atlas")).toBeVisible()
  item("Atlas").element().focus()
  await resize(436)
  await expect.element(page.getByRole("link", { name: "Atlas" })).toHaveFocus()
  expect(complete.mock.calls.filter(([open]) => !open)).toHaveLength(1)
})

it("exposes a decorated trigger preserving aria-label inside a BreadcrumbItem slot", async () => {
  await render(
    <Trail
      width={336}
      triggerLabel="Parents"
      triggerIcon="+"
      overflow={({ trigger }) =>
        isValidElement<ComponentProps<"button">>(trigger)
          ? cloneElement(trigger, { title: "Host trigger" })
          : trigger
      }
    />,
  )
  await nextFrames()
  const triggerEl = row().querySelector("button")
  expect(triggerEl?.ariaLabel).toBe("Parents")
  expect(row().querySelector("[title='Host trigger']")?.textContent).toBe("+")
  expect(triggerEl?.closest("li")?.getAttribute("data-slot")).toBe(
    "breadcrumb-item",
  )
})

it("keeps the original focus destination through further growth during a controlled exit", async () => {
  const requests = vi.fn()
  const { rerender } = await render(
    <Trail width={136} open={false} onOpenChange={requests} />,
  )
  await nextFrames()
  button().element().focus()
  await userEvent.keyboard("{Enter}")
  await rerender(<Trail width={136} open onOpenChange={requests} />)
  await expect.element(item("Home")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Projects")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Atlas")).toHaveFocus()
  await resize(436)
  expect(requests.mock.calls.map(([open]) => open)).toEqual([true, false])
  await rerender(<Trail width={436} open={false} onOpenChange={requests} />)
  await resize(480)
  await expect.element(page.getByRole("link", { name: "Atlas" })).toBeVisible()
  expect(document.activeElement).toBe(
    page.getByRole("link", { name: "Atlas" }).element(),
  )
})

it("does not acquire a Retraction Lock without a live panel", async () => {
  const lock = createBarRetractionLockController()
  const transition = vi.fn()
  lock.subscribe(transition)
  await render(
    <BarRetractionLockContext value={lock}>
      <Trail width={480} open />
    </BarRetractionLockContext>,
  )
  await nextFrames()
  expect(visible()).toEqual([...path, "Settings"])
  expect(transition).not.toHaveBeenCalled()
})
