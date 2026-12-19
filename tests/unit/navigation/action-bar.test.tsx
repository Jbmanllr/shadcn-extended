import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  bundleFixture,
  getRenderedLength,
} from "../../setup/rolldown-bundle-helper"
import { ActionBarDemo } from "../../../registry/shadcn/examples/navigation/action-bar-demo"

import {
  ActionBar,
  ActionBarAction,
  ActionBarClear,
  ActionBarContent,
  ActionBarCount,
  ActionBarGroup,
  ActionBarInput,
  ActionBarLink,
  ActionBarSeparator,
  useActionBarActions,
  useActionBarOpen,
} from "@/components/ui/shadcn-extended/action-bar"

describe("ActionBar unit contracts", () => {
  it("drops the entire unused Action Bar module during bundling", async () => {
    const file = "registry/shadcn/ui/navigation/action-bar.tsx"
    const unused = await bundleFixture(`
      import "@/components/ui/shadcn-extended/action-bar"
      export const control = true
    `)
    expect(unused.exports).toContain("control")
    expect(getRenderedLength(unused, file)).toBe(0)
    const used = await bundleFixture(
      'export {ActionBar} from "@/components/ui/shadcn-extended/action-bar"',
    )
    expect(getRenderedLength(used, file)).toBeGreaterThan(0)
  })

  it("renders deterministic SSR output for closed, open, position, anchor, orientation, and subparts", () => {
    const closedHtml = renderToString(
      <ActionBar>
        <ActionBarContent>
          <ActionBarCount count={0}>0 selected</ActionBarCount>
          <ActionBarClear />
        </ActionBarContent>
      </ActionBar>,
    )
    const closedHtmlRepeat = renderToString(
      <ActionBar>
        <ActionBarContent>
          <ActionBarCount count={0}>0 selected</ActionBarCount>
          <ActionBarClear />
        </ActionBarContent>
      </ActionBar>,
    )

    expect(closedHtml).toBe(closedHtmlRepeat)
    expect(closedHtml).toContain('data-slot="action-bar-content"')
    expect(closedHtml).toContain('data-closed=""')
    expect(closedHtml).not.toContain('data-open=""')
    expect(closedHtml).toContain('data-position="bottom"')
    expect(closedHtml).toContain('data-anchor="center"')
    expect(closedHtml).toContain('aria-hidden="true"')
    expect(closedHtml).toContain('data-slot="action-bar-live-region"')
    expect(closedHtml).toContain('role="status"')

    const openHtml = renderToString(
      <ActionBar defaultOpen position="top" anchor="end" orientation="vertical">
        <ActionBarContent
          aria-label="Bulk edit toolbar"
          render={<section data-custom-bar="true" />}
        >
          <ActionBarCount count={3}>3 selected</ActionBarCount>
          <ActionBarSeparator />
          <ActionBarGroup>
            <ActionBarAction>Archive</ActionBarAction>
            <ActionBarLink href="#export">Export</ActionBarLink>
            <ActionBarInput aria-label="Filter tag" placeholder="Add tag" />
          </ActionBarGroup>
          <ActionBarClear />
        </ActionBarContent>
      </ActionBar>,
    )

    expect(openHtml).toContain('data-open=""')
    expect(openHtml).not.toContain('data-closed=""')
    expect(openHtml).toContain('data-position="top"')
    expect(openHtml).toContain('data-anchor="end"')
    expect(openHtml).toContain('data-orientation="vertical"')
    expect(openHtml).toContain('data-custom-bar="true"')
    expect(openHtml).toContain('aria-label="Bulk edit toolbar"')
    expect(openHtml).toContain('data-slot="action-bar-count"')
    expect(openHtml).toContain('data-slot="action-bar-separator"')
    expect(openHtml).toContain('data-slot="action-bar-group"')
    expect(openHtml).toContain('data-slot="action-bar-action"')
    expect(openHtml).toContain('data-slot="action-bar-link"')
    expect(openHtml).toContain('data-slot="action-bar-input"')
    expect(openHtml).toContain('data-slot="action-bar-clear"')
    expect(openHtml).toContain('aria-label="Clear selection"')
  })

  it("suppresses the screen-reader live region when announcements={false}", () => {
    const html = renderToString(
      <ActionBar open announcements={false}>
        <ActionBarContent>
          <ActionBarCount count={2}>2 selected</ActionBarCount>
        </ActionBarContent>
      </ActionBar>,
    )

    expect(html).not.toContain('data-slot="action-bar-live-region"')
    expect(html).not.toContain('role="status"')
  })

  it("exposes open state via useActionBarOpen and throws clear context guard errors outside <ActionBar>", () => {
    let observedOpen: boolean | undefined
    function OpenProbe() {
      observedOpen = useActionBarOpen()
      return null
    }
    renderToString(
      <ActionBar defaultOpen>
        <OpenProbe />
      </ActionBar>,
    )
    expect(observedOpen).toBe(true)

    function ActionsProbe() {
      useActionBarActions()
      return null
    }

    expect(() => renderToString(<OpenProbe />)).toThrow(
      /useActionBarOpen must be used within <ActionBar>/,
    )
    expect(() => renderToString(<ActionsProbe />)).toThrow(
      /useActionBarActions must be used within <ActionBar>/,
    )
    expect(() =>
      renderToString(
        <ActionBarContent>
          <span>Orphan</span>
        </ActionBarContent>,
      ),
    ).toThrow(/ActionBarContent must be used within <ActionBar>/)
    expect(() => renderToString(<ActionBarCount count={1} />)).toThrow(
      /ActionBarCount must be used within <ActionBar>/,
    )
    expect(() => renderToString(<ActionBarClear />)).toThrow(
      /ActionBarClear must be used within <ActionBar>/,
    )
  })

  it("renders ActionBarDemo cleanly on SSR without landmark collisions", () => {
    const demoHtml = renderToString(<ActionBarDemo />)
    expect(demoHtml).toContain('aria-label="Action bar interactive demo"')
    expect(demoHtml).toContain("<h4")
    expect(demoHtml).not.toContain("<main")
    expect(demoHtml).not.toContain("<h1")
    expect(demoHtml).toContain("Q4 Launch Plan")
  })
})
