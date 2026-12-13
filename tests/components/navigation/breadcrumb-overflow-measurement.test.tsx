import { BrowseAncestors } from "../../../apps/docs/src/recipes/navigation/browse-ancestors"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { createRef, type ComponentProps, type ReactNode } from "react"
import { Link, MemoryRouter, useLocation } from "react-router"
import { afterEach, describe, expect, it, vi } from "vitest"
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
  nextFrames,
  tapOverflowTrigger,
  pressTab,
  withHydratedRoot,
} from "../../setup/browser-helpers"
import { checkOverflow } from "../../setup/overflow-budget"
import { trackOverflowReads, unmeasured } from "../../setup/overflow-reads"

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
  links?: ComponentProps<typeof BreadcrumbLink>[]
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

it("keeps all entries at the exact painted width with fractional gaps", async () => {
  await render(<Trail style={{ width: 540, columnGap: 4.1 }} />)
  await nextFrames()
  const end = row().querySelector("[aria-current]")!.closest("li")!
  const width =
    end.getBoundingClientRect().right - row().getBoundingClientRect().left
  await resize(width)
  expect(visible()).toEqual([...path, "Settings"])
  await resize(width - 0.125)
  expect(row().querySelector("button")).not.toBeNull()
  row().style.columnGap = "5%"
  await nextFrames()
  expect(visible()).toEqual([...path, "Settings"])
  expect(getComputedStyle(row()).overflowX).toBe("auto")
})

it("reserves em lengths using the button font instead of the row font", async () => {
  await render(
    <Trail
      triggerWidth="3em"
      style={{ width: 242, columnGap: 5, fontSize: 20 }}
    />,
  )
  await nextFrames()
  expect(button().element().getBoundingClientRect().width).toBe(42)
  expect(visible()).toEqual(["Home", "…", "Settings"])
  await resize(241.875)
  expect(visible()).toEqual(["…", "Settings"])
})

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

describe("Breadcrumb overflow measurement", () => {
  it("counts both gaps per separator, fits fractional allocations and recovers from a scrollable minimum", async () => {
    const reads = trackOverflowReads()
    const ref = createRef<HTMLOListElement>()
    const { unmount } = await render(<Trail ref={ref} />)
    await nextFrames()
    const list = row()
    const initial = reads.counts(list)
    checkOverflow("Breadcrumb", "first layout", {
      ...initial,
      phase: "initial",
    })
    expect(initial.observers).toBe(1)
    expect(initial.boxes.size).toBe(7)
    expect(initial.styles.get(list)).toBe(1)
    expect(ref.current).toBe(list)
    expect(list.parentElement).toBe(
      page.getByRole("navigation", { name: "Project path" }).element(),
    )
    expect(visible()).toEqual([...path, "Settings"])
    const api = page.getByRole("link", { name: "API", exact: true })
    api.element().focus()
    for (const [width, shown, focused] of [
      [479.75, ["Home", "…", "Atlas", "API"], "API"],
      [336, ["Home", "…", "API"], "API"],
      [335.75, ["Home", "…"], "More"],
      [235.75, ["…"], "More"],
      [136, ["…"], "More"],
      [135.75, path, "API"],
      [337, ["Home", "…", "API"], "API"],
      [480, path, "API"],
    ] as const) {
      reads.reset()
      await resize(width)
      checkOverflow("Breadcrumb", "allocate " + width + " " + focused, {
        ...reads.counts(list),
        widthOnly: true,
      })
      expect(visible()).toEqual([...shown, "Settings"])
      expect(document.activeElement?.textContent).toBe(focused)
      expect(list.querySelectorAll("[data-divider]")).toHaveLength(shown.length)
      expect(list.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
      if (width === 135.75) {
        expect(getComputedStyle(list).overflowX).toBe("auto")
        expect(list.scrollWidth).toBeGreaterThan(list.clientWidth)
      } else {
        expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth)
        const bounds = list.getBoundingClientRect()
        expect(
          list.querySelector("[aria-current]")!.getBoundingClientRect().right,
        ).toBeLessThanOrEqual(bounds.right)
      }
    }
    await unmount()
    checkOverflow("Breadcrumb", "unmount", { remaining: reads.remaining(list) })
  })
  it("remeasures only the changed label or live separator and refreshes all text after a font change", async () => {
    function Local({ home = "Home", projects = "Projects", divider = 10 }) {
      return (
        <Breadcrumb>
          <BreadcrumbOverflowList
            triggerWidth={30}
            triggerLabel="Autres dossiers"
            triggerIcon="+"
            style={{ font: "10px monospace", columnGap: 5, width: 220 }}
            separator={<Divider width={divider} />}
          >
            {[home, projects, "Atlas", "API"].map((label, index) => (
              <BreadcrumbItem key={index}>
                <BreadcrumbLink href={"#" + index}>{label}</BreadcrumbLink>
              </BreadcrumbItem>
            ))}
            <BreadcrumbItem>
              <BreadcrumbPage>Settings</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbOverflowList>
        </Breadcrumb>
      )
    }
    const reads = trackOverflowReads()
    const { rerender } = await render(<Local />)
    await nextFrames()
    const list = row()
    const probes = Array.from(list.querySelector("[inert]")!.children).slice(2)
    expect(visible()).toEqual(["Home", "…", "API", "Settings"])
    expect(
      page.getByRole("button", { name: "Autres dossiers" }).element()
        .textContent,
    ).toBe("+")
    const home = "Portail"
    const projects = "Projets internationaux"
    async function check(
      phase: "visible" | "hidden" | "global" | "separator",
      affected: Element[],
    ) {
      await nextFrames()
      const counts = reads.counts(list)
      checkOverflow("Breadcrumb", phase, {
        ...counts,
        phase: phase === "separator" ? undefined : phase,
        affectedBoxes: new Set(affected),
        affectedStyles: new Set(),
      })
      expect(counts.boxes.size).toBe(affected.length)
      reads.reset()
    }
    reads.reset()
    await rerender(<Local home={home} />)
    await check("visible", [probes[0]])
    await rerender(<Local home={home} projects={projects} />)
    await check("hidden", [probes[1]])
    await rerender(<Local home={home} projects={projects} divider={30} />)
    const divider = Array.from(
      list.querySelectorAll("[data-slot=breadcrumb-separator]"),
    ).at(-1)!
    await check("separator", [divider])
    expect(visible()).toEqual([home, "…", "Settings"])
    list.style.fontSize = "16px"
    await check("global", [...probes, divider])
    expect(visible()).toEqual(["…", "API", "Settings"])
    await resize(460)
    expect(visible()).toEqual([home, "…", "Atlas", "API", "Settings"])
    await resize(800)
    expect(visible()).toEqual([home, projects, "Atlas", "API", "Settings"])
  })
})

it("keeps unsupported content in one scrollable trail with separators and recovers after replacements", async () => {
  function Label() {
    return <span id="opaque">Resources</span>
  }
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
  const { rerender } = await render(<Trail width={236} />)
  await nextFrames()
  const extra = (
    <BreadcrumbItem>
      <BreadcrumbLink href="#extra">
        <Label />
      </BreadcrumbLink>
    </BreadcrumbItem>
  )
  await rerender(<Trail width={236} extra={extra} />)
  await nextFrames()
  expect(getComputedStyle(row()).overflowX).toBe("auto")
  expect(visible()).toEqual([...path, "Resources", "Settings"])
  expect(row().querySelectorAll("[data-divider]")).toHaveLength(5)
  expect(row().querySelectorAll("#opaque")).toHaveLength(1)
  await rerender(<Trail width={236} extra={<li>Unmapped</li>} />)
  expect(row().textContent).toContain("Unmapped")
  expect(warn).toHaveBeenCalledOnce()
  await rerender(<Trail width={236} />)
  await nextFrames()
  expect(visible()).toEqual(["Home", "…", "Settings"])
})

it("hydrates the complete scrollable trail with default separators, a single current page and no warnings", async () => {
  const error = vi.spyOn(console, "error")
  const warn = vi.spyOn(console, "warn")
  const reads = trackOverflowReads()
  await withHydratedRoot(
    () => <Trail width={250} separator={undefined} />,
    async () => {
      expect(visible()).toEqual(["Home", "…", "Settings"])
      expect(
        row().querySelectorAll('[data-slot="breadcrumb-separator"] svg'),
      ).toHaveLength(2)
      expect(row().querySelectorAll('[aria-current="page"]')).toHaveLength(1)
      expect(
        row().querySelector("button [data-slot=breadcrumb-ellipsis]")
          ?.ariaHidden,
      ).toBe("true")
      expect(reads.counts(row()).observers).toBe(1)
    },
    {
      beforeHydrate() {
        expect(reads.counts(row())).toEqual(unmeasured)
        expect(visible()).toEqual([...path, "Settings"])
        expect(
          row().querySelectorAll('[data-slot="breadcrumb-separator"] svg'),
        ).toHaveLength(4)
        expect(getComputedStyle(row()).overflowX).toBe("auto")
        expect(reads.counts(row()).observers).toBe(0)
      },
    },
  )
  expect(error).not.toHaveBeenCalled()
  expect(warn).not.toHaveBeenCalled()
})

it("shows a lone page with no separator and returns root first in overflow when it no longer fits", async () => {
  const { rerender } = await render(<Trail width={80} names={[]} />)
  await nextFrames()
  expect(visible()).toEqual(["Settings"])
  expect(row().querySelector("[data-divider]")).toBeNull()
  await rerender(<Trail width={236} root={200} />)
  await nextFrames()
  expect(visible()).toEqual(["…", "API", "Settings"])
  await button().click()
  await expect.element(item("Home")).toBeVisible()
  expect(
    Array.from(
      document.querySelectorAll("[role=menuitem]"),
      (e) => e.textContent,
    ),
  ).toEqual(path.slice(0, 3))
  await userEvent.keyboard("{Escape}")
  await expect.element(button()).toHaveFocus()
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

function AdaptiveTrail({
  change,
  complete,
  ...props
}: ComponentProps<typeof Trail> & {
  change?: (open: boolean, details: { cancel: () => void }) => void
  complete?: (open: boolean) => void
}) {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dropdown",
    responsive: { base: "drawer", md: "dropdown" },
    onOpenChange: change,
    onOpenChangeComplete: complete,
  })
  return (
    <Trail
      {...props}
      overlay={overlay}
      overflow={({ items, trigger, dropdown }) => (
        <Adaptive.Surface
          overlay={overlay}
          fallback={dropdown}
          drawer={
            <Drawer {...overlay.root}>
              <DrawerTrigger render={trigger} />
              <DrawerContent {...overlay.content}>
                <DrawerHeader>
                  <DrawerTitle>Folders</DrawerTitle>
                </DrawerHeader>
                <NavList role="navigation" aria-label="Ancestors">
                  {items}
                </NavList>
              </DrawerContent>
            </Drawer>
          }
        />
      )}
    />
  )
}

describe("Breadcrumb overflow measurement with Adaptive", () => {
  afterEach(async () => {
    await page.viewport(1280, 900)
  })

  it.each(["ltr", "rtl"])(
    "keeps the closed trigger focused across both Surface changes in %s",
    async (dir) => {
      await page.viewport(1024, 800)
      await render(
        <div dir={dir}>
          <BrowseAncestors maxWidth={208} />
        </div>,
      )
      const home = page.getByRole("link", { name: "Home" })
      const trigger = page.getByRole("button", {
        name: "Show project ancestors",
      })
      await expect.element(trigger).toBeVisible()
      home.element().focus()
      await pressTab()
      await expect.element(trigger).toHaveFocus()
      for (const [width, popup] of [
        [390, "dialog"],
        [1024, "menu"],
      ] as const) {
        await page.viewport(width, 800)
        await expect.element(trigger).toHaveAttribute("aria-haspopup", popup)
        await expect.element(trigger).toHaveFocus()
        await expect.element(trigger).toHaveAttribute("aria-expanded", "false")
      }
      home.element().focus()
      await page.viewport(390, 800)
      await expect.element(trigger).toHaveAttribute("aria-haspopup", "dialog")
      await expect.element(home).toHaveFocus()
    },
  )

  it("keeps the recipe's trail, named destinations and focus across a Surface Swap in each direction", async () => {
    await page.viewport(1024, 800)
    await document.fonts.load('14px "Geist Variable"')
    const reads = trackOverflowReads()
    const { unmount } = await render(<BrowseAncestors />)
    await nextFrames()
    const list = row()
    const initial = reads.counts(list)
    checkOverflow("Breadcrumb", "recipe initial", {
      ...initial,
      phase: "initial",
    })
    expect(initial.observers).toBe(1)
    expect(initial.boxes.size).toBe(7)
    expect(initial.styles.get(list)).toBe(1)
    const trigger = page.getByRole("button", { name: "Show project ancestors" })
    const menu = page.getByRole("menu", { name: "Show project ancestors" })
    const dialog = page.getByRole("dialog", { name: "Project folders" })
    const ancestors = dialog.getByRole("navigation", {
      name: "Project ancestors",
    })
    const expected = [
      ["Projects", "#projects"],
      ["Atlas", "#atlas"],
      ["API", "#api"],
    ]
    const links = (node: Element) =>
      Array.from(node.querySelectorAll("a"), (link) => [
        link.textContent,
        link.getAttribute("href"),
      ])
    function trail() {
      expect(visible()).toEqual(["Home", "…", "Settings"])
      expect(
        list.querySelectorAll("[data-slot=breadcrumb-separator]"),
      ).toHaveLength(2)
      expect(list.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
      expect(reads.counts(list).observers).toBe(1)
    }
    trail()
    const width = list.clientWidth
    trigger.element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(item("Projects")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("Atlas")).toHaveFocus()
    expect(links(menu.element())).toEqual(expected)
    await page.viewport(390, 800)
    const atlas = ancestors.getByRole("link", { name: "Atlas" })
    await expect.element(atlas).toHaveFocus()
    expect(links(ancestors.element())).toEqual(expected)
    expect(list.clientWidth).toBe(width)
    trail()
    await page.viewport(1024, 800)
    await expect.element(item("Atlas")).toHaveFocus()
    expect(links(menu.element())).toEqual(expected)
    trail()
    await userEvent.keyboard("{Escape}")
    await expect.element(trigger).toHaveFocus()
    await unmount()
    checkOverflow("Breadcrumb", "recipe teardown", {
      remaining: reads.remaining(list),
    })
  })

  it("uses the same cache and preserves the focused link over consecutive width changes", async () => {
    await page.viewport(600, 800)
    const reads = trackOverflowReads()
    const { unmount } = await render(<AdaptiveTrail />)
    await nextFrames()
    const list = row()
    checkOverflow("Breadcrumb", "adaptive first layout", {
      ...reads.counts(list),
      phase: "initial",
    })
    page.getByRole("link", { name: "API", exact: true }).element().focus()
    for (const [width, shown, focused] of [
      [336, ["Home", "…", "API"], "API"],
      [236, ["Home", "…"], "More"],
      [136, ["…"], "More"],
      [480, path, "API"],
    ] as const) {
      reads.reset()
      await resize(width)
      checkOverflow("Breadcrumb", "adaptive " + width, {
        ...reads.counts(list),
        widthOnly: true,
      })
      expect(visible()).toEqual([...shown, "Settings"])
      expect(document.activeElement?.textContent).toBe(focused)
    }
    await unmount()
    checkOverflow("Breadcrumb", "adaptive teardown", {
      remaining: reads.remaining(list),
    })
  })

  it("remeasures only resized labels in the adaptive recipe before a global font change", async () => {
    await page.viewport(390, 800)
    await document.fonts.load('14px "Geist Variable"')
    const reads = trackOverflowReads()
    const { rerender } = await render(<BrowseAncestors />)
    await nextFrames()
    const list = row()
    const boxes = Array.from(list.querySelector("[inert]")!.children).slice(2)
    async function invalidation(
      phase: "visible" | "hidden" | "global",
      changed: Element[],
    ) {
      await nextFrames()
      const counts = reads.counts(list)
      checkOverflow("Breadcrumb", "adaptive " + phase, {
        ...counts,
        phase,
        affectedBoxes: new Set(changed),
        affectedStyles: new Set(),
      })
      expect(counts.boxes.size).toBe(changed.length)
      reads.reset()
    }
    function rename(projects: string) {
      return rerender(
        <BrowseAncestors
          ancestors={[
            ["Start", "#home"],
            [projects, "#projects"],
            ["Atlas", "#atlas"],
            ["API", "#api"],
          ]}
        />,
      )
    }
    reads.reset()
    await rename("Projects")
    await invalidation("visible", [boxes[0]])
    expect(visible()).toEqual(["Start", "…", "Settings"])
    await rename("Shared projects")
    await invalidation("hidden", [boxes[1]])
    list.style.fontSize = "18px"
    await invalidation("global", boxes)
    await resize(700)
    expect(visible()).toEqual([
      "Start",
      "Shared projects",
      "Atlas",
      "API",
      "Settings",
    ])
  })

  it("restores a focused ancestor from the Drawer while the trigger still has hidden links", async () => {
    await page.viewport(460, 800)
    await render(<AdaptiveTrail width={336} />)
    await nextFrames()
    button().element().focus()
    await userEvent.keyboard("{Enter}")
    const atlas = page.getByRole("link", { name: "Atlas" })
    await expect.element(atlas).toBeVisible()
    atlas.element().focus()
    await resize(436)
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await nextFrames()
    expect(visible()).toEqual(["Home", "…", "Atlas", "API", "Settings"])
    await expect.element(atlas).toHaveFocus()
    await expect.element(button()).toHaveAttribute("aria-expanded", "false")
  })

  it.each([false, true])(
    "keeps the anchor until the returning link can receive focus on a simultaneous Surface Swap (veto %s)",
    async (veto) => {
      await page.viewport(390, 800)
      const change = vi.fn((open: boolean, details: { cancel: () => void }) => {
        if (!open && veto) details.cancel()
      })
      const complete = vi.fn()
      await render(
        <AdaptiveTrail
          change={change}
          complete={complete}
          style={{ width: "clamp(336px, 50vw, 480px)", columnGap: 5 }}
        />,
      )
      await nextFrames()
      await button().click()
      const atlas = page.getByRole("link", { name: "Atlas" })
      await expect.element(atlas).toBeVisible()
      atlas.element().focus()
      await page.viewport(1024, 800)
      await expect
        .poll(() => change.mock.calls.map(([open]) => open))
        .toEqual([true, false])
      if (veto) {
        await expect.element(item("Atlas")).toHaveFocus()
        expect(visible()).toEqual(["Home", "…", "API", "Settings"])
        expect(row().querySelector("button")?.ariaExpanded).toBe("true")
        veto = false
        await userEvent.keyboard("{Escape}")
      }
      await expect.element(atlas).toHaveFocus()
      expect(visible()).toEqual([...path, "Settings"])
      expect(complete.mock.calls.filter(([open]) => !open)).toHaveLength(1)
      expect(row().querySelector("button")).toBeNull()
    },
  )

  it("keeps a router link through simultaneous changes before a single accepted navigation", async () => {
    function Location() {
      return <output>{useLocation().pathname}</output>
    }
    const navigate = vi.fn()
    const ref = createRef<HTMLAnchorElement>()
    await page.viewport(1024, 800)
    await render(
      <MemoryRouter>
        <AdaptiveTrail
          style={{ width: "clamp(236px, 40vw, 336px)", columnGap: 5 }}
          links={[
            {},
            { onClick: (event) => event.preventDefault() },
            {
              id: "atlas",
              ref,
              href: undefined,
              render: <Link to="/atlas" />,
              onClick: navigate,
            },
            {
              href: undefined,
              render: (props) => <Link {...props} to="/api" />,
            },
          ]}
        />
        <Location />
      </MemoryRouter>,
    )
    await nextFrames()
    await button().click()
    await expect.element(item("Atlas")).toBeVisible()
    item("Atlas").element().focus()
    await page.viewport(390, 800)
    const ancestors = page.getByRole("navigation", { name: "Ancestors" })
    const atlas = ancestors.getByRole("link", { name: "Atlas" })
    await expect.element(atlas).toHaveFocus()
    await expect
      .element(ancestors.getByRole("link", { name: "API", exact: true }))
      .toHaveAttribute("href", "/api")
    expect(visible()).toEqual(["Home", "…", "Settings"])
    await expect.element(atlas).toHaveFocus()
    expect(ref.current).toBe(atlas.element())
    expect(document.querySelectorAll("#atlas")).toHaveLength(1)
    await ancestors.getByRole("link", { name: "Projects" }).click()
    expect(document.querySelector("output")?.textContent).toBe("/")
    const api = ancestors.getByRole("link", { name: "API", exact: true })
    for (const init of [{ ctrlKey: true }, { button: 1 }]) {
      let cancelled = false
      document.addEventListener(
        "click",
        (event) => {
          cancelled = event.defaultPrevented
          event.preventDefault()
        },
        { once: true },
      )
      api
        .element()
        .dispatchEvent(
          new MouseEvent("click", { ...init, bubbles: true, cancelable: true }),
        )
      await nextFrames()
      expect(cancelled).toBe(false)
      expect(document.querySelector("output")?.textContent).toBe("/")
      await expect.element(ancestors).toBeVisible()
    }
    await atlas.click()
    expect(navigate).toHaveBeenCalledOnce()
    await expect.element(ancestors).not.toBeInTheDocument()
    expect(page.getByRole("status").element().textContent).toBe("/atlas")
  })

  it("opens the recipe Drawer by touch and returns focus on Escape", async () => {
    await page.viewport(390, 800)
    await render(<BrowseAncestors />)
    await nextFrames()
    const trigger = page.getByRole("button", { name: "Show project ancestors" })
    await tapOverflowTrigger(trigger.element())
    const ancestors = page.getByRole("navigation", {
      name: "Project ancestors",
    })
    await expect.element(ancestors).toBeVisible()
    ancestors.getByRole("link", { name: "Projects" }).element().focus()
    await pressTab()
    await expect
      .element(ancestors.getByRole("link", { name: "Atlas" }))
      .toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await expect.element(trigger).toHaveFocus()
  })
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

it.each(["dropdown", "drawer"] as const)(
  "follows a reordered destination across the same range in the %s recipe",
  async (surface) => {
    const folders = path.map((name) => [name, "#" + name] as const)
    const trail = (ancestors: typeof folders) => (
      <BrowseAncestors
        responsive={{ base: surface }}
        maxWidth={208}
        ancestors={ancestors}
      />
    )
    const { rerender } = await render(trail(folders))
    await nextFrames()
    page
      .getByRole("button", { name: "Show project ancestors" })
      .element()
      .focus()
    await userEvent.keyboard("{Enter}")
    const atlas = page.getByRole(surface === "dropdown" ? "menuitem" : "link", {
      name: "Atlas",
    })
    await expect.element(atlas).toBeVisible()
    atlas.element().focus()
    await rerender(trail([folders[2], folders[1], folders[0], folders[3]]))
    await expect
      .poll(
        () => row().querySelector('[href="#Atlas"]') === document.activeElement,
      )
      .toBe(true)
  },
)

it.each(["dropdown", "drawer"] as const)(
  "keeps Atlas focused when the path changes length in the %s recipe",
  async (surface) => {
    const trail = (names: string[]) => (
      <BrowseAncestors
        responsive={{ base: surface }}
        maxWidth={208}
        ancestors={names.map((name) => [name, "#" + name])}
      />
    )
    const { rerender } = await render(trail(path))
    await nextFrames()
    page
      .getByRole("button", { name: "Show project ancestors" })
      .element()
      .focus()
    await userEvent.keyboard("{Enter}")
    const atlas = page.getByRole(surface === "dropdown" ? "menuitem" : "link", {
      name: "Atlas",
    })
    await expect.element(atlas).toBeVisible()
    const focused = atlas.element()
    focused.focus()
    for (const names of [[...path, "Bench"], path.slice(0, -1)]) {
      await rerender(trail(names))
      await nextFrames()
      expect(document.activeElement).toBe(focused)
      expect(row().querySelector("button")?.ariaExpanded).toBe("true")
    }
  },
)

it("Breadcrumb overflow measurement includes live separator padding when the content stays fixed", async () => {
  const reads = trackOverflowReads()
  await render(<Trail />)
  await nextFrames()
  expect(visible()).toEqual([...path, "Settings"])
  const separators = row().querySelectorAll<HTMLElement>(
    "[data-slot=breadcrumb-separator]",
  )
  const last = separators[separators.length - 1]
  reads.reset()
  for (const separator of separators) separator.style.paddingInline = "10px"
  await nextFrames()
  checkOverflow("Breadcrumb", "separator padding", {
    ...reads.counts(row()),
    affectedBoxes: new Set([last]),
    affectedStyles: new Set(),
  })
  expect(visible()).toEqual(["Home", "…", "API", "Settings"])
  expect(row().scrollWidth).toBeLessThanOrEqual(row().clientWidth)
  for (const separator of separators) separator.style.paddingInline = ""
  await nextFrames()
  expect(visible()).toEqual([...path, "Settings"])
})

it.each(["element", "function"])(
  "Breadcrumb overflow measurement follows sizing on %s router render without mounting a second link",
  async (kind) => {
    const ref = createRef<HTMLAnchorElement>()
    const reads = trackOverflowReads()
    function pathWithStyle(style: React.CSSProperties) {
      return (
        <MemoryRouter>
          <Breadcrumb>
            <BreadcrumbOverflowList
              style={{ width: 180, columnGap: 0 }}
              separator={<Divider />}
            >
              <BreadcrumbItem>
                <BreadcrumbLink
                  id="router"
                  ref={ref}
                  data-adaptive-focus="projects"
                  render={
                    kind === "element" ? (
                      <Link to="/projects" style={style} />
                    ) : (
                      (props) => (
                        <Link {...props} to="/projects" style={style} />
                      )
                    )
                  }
                >
                  Projects
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbItem style={{ width: 90 }}>
                <BreadcrumbPage>Settings</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbOverflowList>
          </Breadcrumb>
        </MemoryRouter>
      )
    }
    const { rerender } = await render(pathWithStyle({}))
    await nextFrames()
    expect(visible()).toEqual(["Projects", "Settings"])
    for (const style of [{ paddingInline: 32 }, { fontSize: 28 }]) {
      await rerender(pathWithStyle(style))
      await nextFrames()
      expect(visible()).toEqual(["…", "Settings"])
      expect(ref.current).toBeNull()
      expect(document.querySelectorAll("#router")).toHaveLength(0)
      reads.reset()
      await rerender(pathWithStyle({ paddingInline: 0 }))
      await nextFrames()
      checkOverflow("Breadcrumb", kind + " hidden renderer", {
        ...reads.counts(row()),
        affectedBoxes: new Set([row().querySelector("[inert]")!.children[2]]),
        affectedStyles: new Set(),
      })
      expect(visible()).toEqual(["Projects", "Settings"])
      expect(document.querySelectorAll("#router")).toHaveLength(1)
      expect(row().scrollWidth).toBeLessThanOrEqual(row().clientWidth)
      await rerender(pathWithStyle(style))
      await nextFrames()
      expect(visible()).toEqual(["…", "Settings"])
      await resize(300)
      expect(visible()).toEqual(["Projects", "Settings"])
      expect(document.querySelectorAll("#router")).toHaveLength(1)
      expect(ref.current).toBe(
        page.getByRole("link", { name: "Projects" }).element(),
      )
      await rerender(pathWithStyle({}))
      await resize(180)
      expect(visible()).toEqual(["Projects", "Settings"])
    }
  },
)

it("Breadcrumb overflow measurement keeps the retained router ref stable across allocations", async () => {
  const attached = vi.fn()
  const reads = trackOverflowReads()
  await render(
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
            <BreadcrumbLink href="/projects">Projects</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem style={{ width: 80 }}>
            <BreadcrumbPage>Settings</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbOverflowList>
      </Breadcrumb>
    </MemoryRouter>,
  )
  await nextFrames()
  expect(visible()).toEqual(["Root", "Projects", "Settings"])
  attached.mockClear()
  const rootStyle = row().querySelector("a")!.style
  const snapshots = vi.spyOn(CSSStyleDeclaration.prototype, "cssText", "get")
  for (const width of [215, 500, 215]) {
    reads.reset()
    await resize(width)
    checkOverflow("Breadcrumb", "retained root " + width, {
      ...reads.counts(row()),
      widthOnly: true,
    })
    expect(visible()).toEqual([
      "Root",
      width === 215 ? "…" : "Projects",
      "Settings",
    ])
    expect(attached).not.toHaveBeenCalled()
    expect(snapshots.mock.contexts).not.toContain(rootStyle)
  }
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
