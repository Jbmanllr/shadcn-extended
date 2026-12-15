import type { ComponentProps, ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import * as NavbarPublicModule from "@/components/ui/shadcn-extended/navbar"
import {
  createNavbarHandle,
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarClose,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
  NavbarTrigger,
  type NavbarHandle,
} from "@/components/ui/shadcn-extended/navbar"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import {
  focusNavbarOnOpen,
  restoreFocusToTrigger,
} from "@/hooks/use-bar-focus-guard"
import { useNavbarToggleableController } from "@/hooks/use-navbar-toggleable"
import { compileBarTable } from "@/lib/bar-axis-engine"
import {
  attachNavbarHandleRoot,
  createNavbarOpenChangeEventDetails,
  syncNavbarHandleBridgeState,
  useNavbarHandleSnapshot,
  type NavbarCloseOptions,
  type NavbarHandleRootBridge,
  type NavbarOpenChangeReason,
} from "@/lib/navbar-handle"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("createNavbarHandle external store & LIFO root attachment", () => {
  it("exposes strictly the public imperative/external-store NavbarHandle surface and hides internal bridge methods behind a module-private WeakMap", () => {
    expectTypeOf<keyof NavbarHandle>().toEqualTypeOf<
      | "open"
      | "close"
      | "toggle"
      | "reveal"
      | "expand"
      | "minimize"
      | "isOpen"
      | "subscribe"
      | "getSnapshot"
      | "getServerSnapshot"
    >()

    const handle = createNavbarHandle()
    expect("attachRoot" in handle).toBe(false)
    expect("syncBridgeState" in handle).toBe(false)
    expect("dispatchTriggerPress" in handle).toBe(false)
    expect("dispatchClosePress" in handle).toBe(false)

    // Internal bridge helpers are never re-exported from the public Navbar entry point
    expect("attachNavbarHandleRoot" in NavbarPublicModule).toBe(false)
    expect("syncNavbarHandleBridgeState" in NavbarPublicModule).toBe(false)
    expect("dispatchNavbarHandleTriggerPress" in NavbarPublicModule).toBe(false)
    expect("dispatchNavbarHandleClosePress" in NavbarPublicModule).toBe(false)
  })

  it("exposes a deterministic unattached server/initial snapshot and supports useSyncExternalStore on SSR", () => {
    const handle = createNavbarHandle()

    expect(handle.isOpen).toBe(false)
    expect(handle.getServerSnapshot()).toEqual({
      open: false,
      toggleable: false,
      barId: null,
      attached: false,
    })
    expect(handle.getSnapshot()).toEqual({
      open: false,
      toggleable: false,
      barId: null,
      attached: false,
    })

    // Safe no-ops while unattached
    handle.open()
    handle.close()
    handle.toggle()
    handle.reveal()
    handle.expand()
    handle.minimize()
    expect(handle.isOpen).toBe(false)
    expect(handle.getSnapshot().attached).toBe(false)

    function HandleProbe() {
      const snap = useNavbarHandleSnapshot(handle)
      const emptySnap = useNavbarHandleSnapshot(undefined)
      return (
        <span
          data-open={String(snap.open)}
          data-toggleable={String(snap.toggleable)}
          data-attached={String(snap.attached)}
          data-bar-id={snap.barId ?? "none"}
          data-empty-attached={String(emptySnap.attached)}
        />
      )
    }

    const html = renderToString(<HandleProbe />)
    expect(html).toContain(
      'data-open="false" data-toggleable="false" data-attached="false" data-bar-id="none" data-empty-attached="false"',
    )
  })

  it("routes imperative calls through the attached provider's cancelable onOpenChange and supports LIFO attachment with deduplicated dev warning", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const handle = createNavbarHandle()
    const notifications: Array<{
      readonly open: boolean
      readonly toggleable: boolean
      readonly barId: string | null
      readonly attached: boolean
    }> = []

    const unsubscribe = handle.subscribe(() => {
      notifications.push(handle.getSnapshot())
    })

    let openA = false
    let vetoNextA = false
    const callsA: Array<{
      readonly action: string
      readonly reason?: NavbarOpenChangeReason
      readonly trigger?: HTMLElement | null
      readonly options?: NavbarCloseOptions
    }> = []

    const bridgeA: NavbarHandleRootBridge = {
      getState: () => ({ open: openA, toggleable: true, barId: "navbar-a" }),
      open: (trigger, reason = "imperative-action", event) => {
        const details = createNavbarOpenChangeEventDetails(
          reason,
          event,
          trigger,
        )
        if (vetoNextA) {
          details.cancel()
        }
        callsA.push({ action: "open", reason: details.reason, trigger })
        if (details.isCanceled) {
          return
        }
        openA = true
        syncNavbarHandleBridgeState(handle, bridgeA, {
          open: openA,
          toggleable: true,
          barId: "navbar-a",
        })
      },
      close: (options, reason = "imperative-action") => {
        const details = createNavbarOpenChangeEventDetails(reason)
        if (vetoNextA) {
          details.cancel()
        }
        callsA.push({ action: "close", reason: details.reason, options })
        if (details.isCanceled) {
          return
        }
        openA = false
        syncNavbarHandleBridgeState(handle, bridgeA, {
          open: openA,
          toggleable: true,
          barId: "navbar-a",
        })
      },
      toggle: (trigger, reason = "imperative-action") => {
        if (openA) {
          bridgeA.close(undefined, reason)
        } else {
          bridgeA.open(trigger, reason)
        }
      },
      reveal: () => {
        callsA.push({ action: "reveal" })
      },
      expand: () => {
        callsA.push({ action: "expand" })
      },
      minimize: () => {
        callsA.push({ action: "minimize" })
      },
    }

    const detachA = attachNavbarHandleRoot(handle, bridgeA)
    expect(warnSpy).not.toHaveBeenCalled()
    expect(handle.getSnapshot()).toEqual({
      open: false,
      toggleable: true,
      barId: "navbar-a",
      attached: true,
    })

    // Cancelable veto aborts state mutation
    vetoNextA = true
    handle.open(null)
    expect(handle.isOpen).toBe(false)
    expect(callsA).toHaveLength(1)
    expect(callsA[0]).toEqual({
      action: "open",
      reason: "imperative-action",
      trigger: null,
    })

    // Unvetoed open, close with restoreFocus, toggle, reveal, expand, minimize
    vetoNextA = false
    handle.open(null)
    expect(handle.isOpen).toBe(true)

    handle.close({ restoreFocus: true })
    expect(handle.isOpen).toBe(false)
    expect(callsA[2]).toEqual({
      action: "close",
      reason: "imperative-action",
      options: { restoreFocus: true },
    })

    handle.toggle()
    expect(handle.isOpen).toBe(true)

    handle.reveal()
    handle.expand()
    handle.minimize()
    expect(callsA.map((c) => c.action)).toEqual([
      "open",
      "open",
      "close",
      "open",
      "reveal",
      "expand",
      "minimize",
    ])

    // Second provider attaching emits deduplicated dev warning and takes LIFO precedence
    let openB = false
    const callsB: string[] = []
    const bridgeB: NavbarHandleRootBridge = {
      getState: () => ({ open: openB, toggleable: false, barId: "navbar-b" }),
      open: () => {
        openB = true
        callsB.push("open")
      },
      close: () => {
        openB = false
        callsB.push("close")
      },
      toggle: () => {
        callsB.push("toggle")
      },
      reveal: () => {
        callsB.push("reveal")
      },
      expand: () => {
        callsB.push("expand")
      },
      minimize: () => {
        callsB.push("minimize")
      },
    }

    const detachB = attachNavbarHandleRoot(handle, bridgeB)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(handle.getSnapshot()).toEqual({
      open: false,
      toggleable: false,
      barId: "navbar-b",
      attached: true,
    })

    // Syncing inactive bridgeA does NOT clobber active LIFO bridgeB
    syncNavbarHandleBridgeState(handle, bridgeA, {
      open: true,
      toggleable: true,
      barId: "navbar-a",
    })
    expect(handle.getSnapshot().barId).toBe("navbar-b")

    // Imperative reveal routes to active LIFO bridgeB even when non-toggleable
    handle.reveal()
    expect(callsB).toEqual(["reveal"])

    // Detaching bridgeB restores bridgeA's state cleanly
    detachB()
    expect(handle.getSnapshot()).toEqual({
      open: true,
      toggleable: true,
      barId: "navbar-a",
      attached: true,
    })

    // Re-attaching a second provider to the SAME handle deduplicates the warning
    const detachB2 = attachNavbarHandleRoot(handle, bridgeB)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    detachB2()

    // Detaching bridgeA resets handle to unattached snapshot
    detachA()
    expect(handle.getSnapshot()).toEqual({
      open: false,
      toggleable: false,
      barId: null,
      attached: false,
    })

    unsubscribe()
    expect(notifications.length).toBeGreaterThan(0)
  })
})

describe("Navbar toggleable SSR, offsets, warnings, NavbarTrigger, and NavbarClose", () => {
  it("renders closed toggleable bars on SSR with inert on Navbar, hidden on NavbarContent and sibling NavbarAccessory, and 0px --navbar-offset-*", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const closedHtml = renderToString(
      <NavbarProvider edge="bottom" behavior="toggleable" defaultOpen={false}>
        <NavbarLayout>
          <Navbar aria-label="Bottom drawer nav">
            <NavbarContent>
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="/home" active>
                      <NavbarLabel>Home</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
              <NavbarActions>
                <NavbarClose>Close</NavbarClose>
              </NavbarActions>
            </NavbarContent>
            <NavbarAccessory placement="trailing">FAB</NavbarAccessory>
          </Navbar>
          <NavbarInset>
            <NavbarTrigger>Open nav</NavbarTrigger>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    // Closed toggleable contributes 0px to --navbar-offset-bottom (omitted from style)
    expect(closedHtml).not.toContain("--navbar-offset-bottom:")

    const navMatch = /<nav [^>]+>/.exec(closedHtml)
    expect(navMatch?.[0]).toContain('data-behavior="toggleable"')
    expect(navMatch?.[0]).toContain('data-flow="overlay"')
    expect(navMatch?.[0]).toContain('data-closed=""')
    expect(navMatch?.[0]).toContain("inert")
    expect(navMatch?.[0]).toContain('tabindex="-1"')
    expect(navMatch?.[0]).not.toMatch(/ hidden=""/)

    const contentMatch = /<div [^>]*data-slot="navbar-content"[^>]*>/.exec(
      closedHtml,
    )
    expect(contentMatch?.[0]).toMatch(/ hidden=""/)

    const accessoryMatch = /<div [^>]*data-slot="navbar-accessory"[^>]*>/.exec(
      closedHtml,
    )
    expect(accessoryMatch?.[0]).toContain("inert")
    expect(accessoryMatch?.[0]).toMatch(/ hidden=""/)

    const triggerMatch = /<button [^>]*data-slot="navbar-trigger"[^>]*>/.exec(
      closedHtml,
    )
    expect(triggerMatch?.[0]).toContain('type="button"')
    expect(triggerMatch?.[0]).toContain('aria-expanded="false"')
    expect(triggerMatch?.[0]).toContain("aria-controls=")
    expect(triggerMatch?.[0]).toContain('data-closed=""')
    expect(triggerMatch?.[0]).toContain('data-toggleable=""')

    const closeMatch = /<button [^>]*data-slot="navbar-close"[^>]*>/.exec(
      closedHtml,
    )
    expect(closeMatch?.[0]).toContain('type="button"')
    expect(closeMatch?.[0]).not.toContain("aria-expanded=")
    expect(closeMatch?.[0]).toContain("aria-controls=")
    expect(closeMatch?.[0]).toContain('data-closed=""')
    expect(warnSpy).not.toHaveBeenCalled()

    // Open toggleable contributes non-zero --navbar-offset-bottom and has no inert/hidden
    const openHtml = renderToString(
      <NavbarProvider edge="bottom" behavior="toggleable" defaultOpen>
        <NavbarLayout>
          <Navbar aria-label="Open nav">
            <NavbarContent>Body</NavbarContent>
          </Navbar>
          <NavbarInset>
            <NavbarTrigger>Toggle</NavbarTrigger>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    expect(openHtml).toContain("--navbar-offset-bottom:")
    expect(openHtml).toContain('aria-expanded="true"')
    expect(openHtml).toContain('data-open=""')
    expect(openHtml).not.toContain("inert")
    expect(openHtml).not.toMatch(/ hidden=""/)
  })

  it("emits zero SSR warnings for dual open+defaultOpen (effect-guarded on client), allows scrollBehavior on responsive toggleable maps without false warnings, and warns on explicit flow='inline' compile-table normalization", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Both open and defaultOpen emits ZERO warnings during Node SSR renderToString (runs in client useEffect)
    renderToString(
      <Navbar
        edge="top"
        behavior="toggleable"
        open={false}
        defaultOpen={true}
        aria-label="Dual open"
      >
        <NavbarContent>Body</NavbarContent>
      </Navbar>,
    )
    expect(warnSpy).not.toHaveBeenCalled()

    // 2. Responsive Breakpoint map with toggleable on base + scrollBehavior="retractable" emits ZERO warnings
    const compiled = compileBarTable({
      edge: "top",
      behavior: { base: "toggleable", md: "pinned" },
      scrollBehavior: "retractable",
    })
    expect(compiled.table.base.behavior).toBe("toggleable")
    expect(compiled.table.base.scrollBehavior).toBe("retractable")
    expect(compiled.table.md.behavior).toBe("pinned")
    expect(compiled.table.md.scrollBehavior).toBe("pinned")
    expect(warnSpy).not.toHaveBeenCalled()

    // 3. Explicit flow="inline" on toggleable normalizes to "overlay" and warns once across all edges
    const forcedOverlayHtml = renderToString(
      <Navbar
        edge="left"
        behavior="toggleable"
        // @ts-expect-error flow="inline" is statically rejected when behavior="toggleable"
        flow="inline"
        aria-label="Forced overlay"
      >
        <NavbarContent>Rail</NavbarContent>
      </Navbar>,
    )
    expect(forcedOverlayHtml).toContain('data-flow="overlay"')
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })

  it("resolves ambient NavbarTrigger and NavbarClose deterministically via ssrBreakpoint (returning null off toggleable tiers) while keeping handle-wired controls mounted across SSR and overriding ambient providers", () => {
    const bottomHandle = createNavbarHandle()

    const tree = (ssrBreakpoint: "base" | "md") => (
      <ResponsiveProvider ssrBreakpoint={ssrBreakpoint}>
        <NavbarProvider
          edge="top"
          behavior={{ base: "toggleable", md: "pinned" }}
        >
          <Navbar aria-label="Top bar">
            <NavbarContent>
              <NavbarActions>
                <NavbarTrigger data-testid="ambient-trigger">
                  Top menu
                </NavbarTrigger>
                <NavbarClose data-testid="ambient-close">Close top</NavbarClose>
                <NavbarTrigger
                  handle={bottomHandle}
                  className="md:hidden"
                  render={<Button variant="outline" size="sm" />}
                  data-testid="cross-bar-trigger"
                >
                  Bottom menu
                </NavbarTrigger>
                <NavbarClose
                  handle={bottomHandle}
                  render={(props, state) => (
                    <button
                      {...props}
                      data-testid="cross-bar-close"
                      data-fn-open={String(state.open)}
                    />
                  )}
                >
                  Close bottom
                </NavbarClose>
              </NavbarActions>
            </NavbarContent>
          </Navbar>
        </NavbarProvider>
      </ResponsiveProvider>
    )

    // At ssrBreakpoint="base" (toggleable): both ambient and handle-wired render
    const mobileHtml = renderToString(tree("base"))
    expect(mobileHtml).toContain('data-testid="ambient-trigger"')
    expect(mobileHtml).toContain('data-testid="ambient-close"')
    expect(mobileHtml).toContain('data-testid="cross-bar-trigger"')
    expect(mobileHtml).toContain('data-testid="cross-bar-close"')

    // At ssrBreakpoint="md" (pinned, non-toggleable): ambient returns null, handle-wired stays mounted!
    const desktopHtml = renderToString(tree("md"))
    expect(desktopHtml).not.toContain('data-testid="ambient-trigger"')
    expect(desktopHtml).not.toContain('data-testid="ambient-close"')
    expect(desktopHtml).toContain('data-testid="cross-bar-trigger"')
    expect(desktopHtml).toContain('data-testid="cross-bar-close"')
    expect(desktopHtml).toContain('data-fn-open="false"')

    // Unattached handle-wired trigger on SSR omits data-toggleable and aria-controls
    const crossTriggerMatch =
      /<button [^>]*data-testid="cross-bar-trigger"[^>]*>/.exec(desktopHtml)
    expect(crossTriggerMatch?.[0]).toContain('aria-expanded="false"')
    expect(crossTriggerMatch?.[0]).toContain('data-closed=""')
    expect(crossTriggerMatch?.[0]).not.toContain("data-toggleable")
    expect(crossTriggerMatch?.[0]).not.toContain("aria-controls=")

    // Throwing guard when rendered without ambient NavbarProvider or explicit handle
    expect(() => renderToString(<NavbarTrigger>Orphan</NavbarTrigger>)).toThrow(
      /NavbarTrigger/,
    )
    expect(() => renderToString(<NavbarClose>Orphan</NavbarClose>)).toThrow(
      /NavbarClose/,
    )

    const toggleableBottom = (
      <Navbar
        edge="bottom"
        behavior="toggleable"
        scrollBehavior="minimizable"
        aria-label="Bottom toggleable min"
      />
    )
    expect(renderToString(toggleableBottom)).toContain(
      'data-behavior="toggleable"',
    )
    const invalidTop = (
      <Navbar
        edge="top"
        behavior="toggleable"
        // @ts-expect-error scrollBehavior="minimizable" is rejected off static edge="bottom"
        scrollBehavior="minimizable"
        aria-label="Bad top scrollBehavior"
      />
    )
  })

  it("validates focus guard helper contracts on null/disconnected/disabled targets safely in Node", () => {
    expect(focusNavbarOnOpen(null, "auto", "keyboard")).toBeNull()
    expect(restoreFocusToTrigger(null)).toBe(false)
    expect(restoreFocusToTrigger(undefined)).toBe(false)

    const focusCalls: Array<FocusOptions | undefined> = []
    const disconnectedTrigger = {
      isConnected: false,
      disabled: false,
      getAttribute: () => null,
      closest: () => null,
      focus: (opts?: FocusOptions) => {
        focusCalls.push(opts)
      },
    } as unknown as HTMLElement
    expect(restoreFocusToTrigger(disconnectedTrigger)).toBe(false)

    const disabledTrigger = {
      isConnected: true,
      disabled: true,
      getAttribute: () => null,
      closest: () => null,
      focus: (opts?: FocusOptions) => {
        focusCalls.push(opts)
      },
    } as unknown as HTMLElement
    expect(restoreFocusToTrigger(disabledTrigger)).toBe(false)

    const connectedTrigger = {
      isConnected: true,
      disabled: false,
      getAttribute: () => null,
      closest: () => null,
      focus: (opts?: FocusOptions) => {
        focusCalls.push(opts)
      },
    } as unknown as HTMLElement
    expect(restoreFocusToTrigger(connectedTrigger)).toBe(true)
    expect(focusCalls).toEqual([{ preventScroll: true }])
  })

  it("preserves Base UI ButtonPrimitive render parity across default, <button>, <Button>, intrinsic non-button, and function-form render props", () => {
    const receivedTriggerProps: Array<Record<string, unknown>> = []
    const receivedCloseProps: Array<Record<string, unknown>> = []

    const html = renderToString(
      <NavbarProvider edge="top" behavior="toggleable" defaultOpen>
        <Navbar aria-label="Render parity nav">
          <NavbarContent>
            <NavbarActions>
              <NavbarTrigger data-testid="default-trigger">
                Default trigger
              </NavbarTrigger>
              <NavbarClose data-testid="default-close">
                Default close
              </NavbarClose>
              <NavbarTrigger
                data-testid="intrinsic-btn-trigger"
                render={<button />}
              >
                Intrinsic trigger
              </NavbarTrigger>
              <NavbarTrigger
                data-testid="wrapped-button-trigger"
                render={<Button variant="outline" size="sm" />}
              >
                Wrapped button trigger
              </NavbarTrigger>
              <NavbarTrigger
                data-testid="intrinsic-div-trigger"
                render={<div />}
              >
                Intrinsic div trigger
              </NavbarTrigger>
              <NavbarTrigger
                data-testid="intrinsic-anchor-trigger"
                render={<a />}
              >
                Intrinsic anchor trigger
              </NavbarTrigger>
              <NavbarTrigger
                data-testid="fn-div-trigger"
                nativeButton={false}
                render={(props) => {
                  receivedTriggerProps.push({
                    ...(props as Record<string, unknown>),
                  })
                  return <div {...props} />
                }}
              >
                Function trigger
              </NavbarTrigger>
              <NavbarClose
                data-testid="fn-div-close"
                nativeButton={false}
                render={(props) => {
                  receivedCloseProps.push({
                    ...(props as Record<string, unknown>),
                  })
                  return <div {...props} />
                }}
              >
                Function close
              </NavbarClose>
              <NavbarTrigger
                data-testid="explicit-type-trigger"
                type="submit"
                render={(props) => <button {...props} />}
              >
                Explicit submit
              </NavbarTrigger>
            </NavbarActions>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )

    const defaultTrigger =
      /<button [^>]*data-testid="default-trigger"[^>]*>/.exec(html)?.[0]
    expect(defaultTrigger).toContain('type="button"')

    const defaultClose = /<button [^>]*data-testid="default-close"[^>]*>/.exec(
      html,
    )?.[0]
    expect(defaultClose).toContain('type="button"')

    const intrinsicBtnTrigger =
      /<button [^>]*data-testid="intrinsic-btn-trigger"[^>]*>/.exec(html)?.[0]
    expect(intrinsicBtnTrigger).toContain('type="button"')

    // Wrapped shadcn <Button /> stays a native button without redundant role="button"
    const wrappedButtonTrigger =
      /<button [^>]*data-testid="wrapped-button-trigger"[^>]*>/.exec(html)?.[0]
    expect(wrappedButtonTrigger).toContain('type="button"')
    expect(wrappedButtonTrigger).not.toContain('role="button"')

    // Intrinsic non-button <div /> and non-link <a /> auto-infer nativeButton={false}
    const intrinsicDivTrigger =
      /<div [^>]*data-testid="intrinsic-div-trigger"[^>]*>/.exec(html)?.[0]
    expect(intrinsicDivTrigger).toContain('role="button"')
    expect(intrinsicDivTrigger).toContain('tabindex="0"')
    expect(intrinsicDivTrigger).not.toContain("type=")

    const intrinsicAnchorTrigger =
      /<a [^>]*data-testid="intrinsic-anchor-trigger"[^>]*>/.exec(html)?.[0]
    expect(intrinsicAnchorTrigger).toContain('role="button"')
    expect(intrinsicAnchorTrigger).toContain('tabindex="0"')
    expect(intrinsicAnchorTrigger).not.toContain("type=")

    // Function-form non-button render with nativeButton={false} receives role="button", tabIndex=0, and no type
    const fnDivTrigger = /<div [^>]*data-testid="fn-div-trigger"[^>]*>/.exec(
      html,
    )?.[0]
    expect(fnDivTrigger).toContain('role="button"')
    expect(fnDivTrigger).toContain('tabindex="0"')
    expect(fnDivTrigger).not.toContain("type=")
    expect(receivedTriggerProps[0]?.["type"]).toBeUndefined()
    expect("type" in (receivedTriggerProps[0] ?? {})).toBe(false)

    const fnDivClose = /<div [^>]*data-testid="fn-div-close"[^>]*>/.exec(
      html,
    )?.[0]
    expect(fnDivClose).toContain('role="button"')
    expect(fnDivClose).toContain('tabindex="0"')
    expect(fnDivClose).not.toContain("type=")
    expect(receivedCloseProps[0]?.["type"]).toBeUndefined()
    expect("type" in (receivedCloseProps[0] ?? {})).toBe(false)

    const explicitTypeTrigger =
      /<button [^>]*data-testid="explicit-type-trigger"[^>]*>/.exec(html)?.[0]
    expect(explicitTypeTrigger).toContain('type="submit"')
  })

  it("rejects variant and size props alongside custom render on NavbarTrigger and NavbarClose at compile time", () => {
    const controls = (maybeRender?: ReactElement) => (
      <>
        <NavbarTrigger variant="outline" size="sm">
          Default styled trigger
        </NavbarTrigger>
        <NavbarTrigger render={undefined} variant="secondary" size="icon-sm">
          Explicit undefined render
        </NavbarTrigger>
        <NavbarTrigger render={<Button variant="outline" size="sm" />}>
          Styled via wrapped Button
        </NavbarTrigger>
        <NavbarTrigger
          render={(props, state) => (
            <button {...props} data-state-open={String(state.open)} />
          )}
        >
          Function render
        </NavbarTrigger>
        <NavbarTrigger render={maybeRender}>Optional render</NavbarTrigger>
        <NavbarClose variant="ghost" size="icon-sm">
          Default styled close
        </NavbarClose>
        <NavbarClose render={<Button variant="outline" size="sm" />}>
          Wrapped close
        </NavbarClose>
      </>
    )
    const html = renderToString(
      <NavbarProvider behavior="toggleable">
        {controls(<button />)}
      </NavbarProvider>,
    )
    expect(html).toContain('data-state-open="false"')
    expect(html).toContain("Wrapped close")
    expect(html).toContain("Optional render")

    const invalidControls = (maybeRender?: ReactElement) => (
      <>
        {/* @ts-expect-error variant is forbidden when custom render is passed to NavbarTrigger */}
        <NavbarTrigger variant="outline" render={<a href="#nav" />}>
          Bad trigger variant
        </NavbarTrigger>
        {/* @ts-expect-error size is forbidden when custom render is passed to NavbarTrigger */}
        <NavbarTrigger size="sm" render={<a href="#nav" />}>
          Bad trigger size
        </NavbarTrigger>
        {/* @ts-expect-error variant is forbidden when function-form render is passed to NavbarTrigger */}
        <NavbarTrigger
          variant="outline"
          render={(props: ComponentProps<"button">) => <button {...props} />}
        >
          Bad trigger fn variant
        </NavbarTrigger>
        {/* @ts-expect-error variant is forbidden when optional render may be defined */}
        <NavbarTrigger variant="outline" render={maybeRender}>
          Bad trigger optional render variant
        </NavbarTrigger>
        {/* @ts-expect-error variant is forbidden when custom render is passed to NavbarClose */}
        <NavbarClose variant="outline" render={<a href="#close" />}>
          Bad close variant
        </NavbarClose>
        {/* @ts-expect-error size is forbidden when custom render is passed to NavbarClose */}
        <NavbarClose size="sm" render={<a href="#close" />}>
          Bad close size
        </NavbarClose>
      </>
    )
  })

  it("forwards explicit standalone <Navbar id='main-nav'> and <NavbarProvider id='main-nav'> to aria-controls on SSR", () => {
    const standaloneHtml = renderToString(
      <Navbar
        id="main-nav"
        edge="top"
        behavior="toggleable"
        defaultOpen
        aria-label="Main nav"
      >
        <NavbarContent>
          <NavbarActions>
            <NavbarTrigger data-testid="standalone-trigger">
              Toggle
            </NavbarTrigger>
            <NavbarClose data-testid="standalone-close">Close</NavbarClose>
          </NavbarActions>
        </NavbarContent>
      </Navbar>,
    )

    expect(standaloneHtml).toContain('id="main-nav"')
    const triggerMatch =
      /<button [^>]*data-testid="standalone-trigger"[^>]*>/.exec(
        standaloneHtml,
      )?.[0]
    const closeMatch = /<button [^>]*data-testid="standalone-close"[^>]*>/.exec(
      standaloneHtml,
    )?.[0]
    expect(triggerMatch).toContain('aria-controls="main-nav"')
    expect(closeMatch).toContain('aria-controls="main-nav"')

    // Element-form custom render `id` also syncs aria-controls on SSR
    const customRenderIdHtml = renderToString(
      <Navbar
        render={<aside id="workspace-nav" aria-label="Workspace" />}
        edge="left"
        behavior="toggleable"
        defaultOpen
      >
        <NavbarContent>
          <NavbarActions>
            <NavbarTrigger
              data-testid="render-id-trigger"
              variant="outline"
              size="sm"
            >
              Toggle
            </NavbarTrigger>
            <NavbarClose data-testid="render-id-close" size="icon-sm">
              X
            </NavbarClose>
          </NavbarActions>
        </NavbarContent>
      </Navbar>,
    )

    expect(customRenderIdHtml).toContain('id="workspace-nav"')
    const renderIdTrigger =
      /<button [^>]*data-testid="render-id-trigger"[^>]*>/.exec(
        customRenderIdHtml,
      )?.[0]
    const renderIdClose =
      /<button [^>]*data-testid="render-id-close"[^>]*>/.exec(
        customRenderIdHtml,
      )?.[0]
    expect(renderIdTrigger).toContain('aria-controls="workspace-nav"')
    expect(renderIdTrigger).toContain("group/button")
    expect(renderIdTrigger).toContain("border-border")
    expect(renderIdTrigger).toContain("h-7")
    expect(renderIdClose).toContain('aria-controls="workspace-nav"')
    expect(renderIdClose).toContain("group/button")
    expect(renderIdClose).toContain("size-7")
  })

  it("cleans up ignored controlled open intents with requestAnimationFrame/microtask (never setTimeout) and cancels superseded frames", async () => {
    const queuedFrames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextFrameId++
      queuedFrames.set(id, cb)
      return id
    })
    const cafSpy = vi.fn((id: number) => {
      queuedFrames.delete(id)
    })
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")

    const createController = (onOpenChange: () => void) => {
      let captured: ReturnType<typeof useNavbarToggleableController> | null =
        null
      function Probe() {
        captured = useNavbarToggleableController({
          barId: "nav-raf-test",
          toggleable: true,
          open: false,
          defaultOpen: undefined,
          onOpenChange,
          onOpenChangeComplete: undefined,
          handle: undefined,
          shortcut: undefined,
          closeOnEscape: true,
          focusOnOpen: "auto",
          retractionLocked: false,
          isChildOverlayLocked: () => false,
          hasFocusWithin: false,
          focusGuardHandlers: {
            onPointerDownCapture: () => {},
            onKeyDownCapture: () => {},
            onFocus: () => {},
            onBlur: () => {},
            clearFocusWithin: () => {},
            markKeyboardFocusWithin: () => {},
          },
          navbarElementRef: { current: null },
          accessoryElementsRef: { current: new Set() },
          revealAction: () => {},
          revealScrollAction: () => {},
          retractAction: () => {},
        })
        return null
      }
      renderToString(<Probe />)
      return captured!
    }

    vi.stubGlobal("requestAnimationFrame", rafSpy)
    vi.stubGlobal("cancelAnimationFrame", cafSpy)
    try {
      const onOpenChange = vi.fn()
      const controller = createController(onOpenChange)
      setTimeoutSpy.mockClear()

      controller.openAction(null)
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      expect(setTimeoutSpy).not.toHaveBeenCalled()
      expect(rafSpy).toHaveBeenCalledTimes(1)
      const firstFrameId = [...queuedFrames.keys()][0]!

      // A superseded controlled open request cancels the prior frame before scheduling the next
      controller.openAction(null)
      expect(cafSpy).toHaveBeenCalledWith(firstFrameId)
      expect(rafSpy).toHaveBeenCalledTimes(2)
      expect(queuedFrames.size).toBe(1)

      // Drain frame 1 -> queues frame 2 (outlives React 19 startTransition yields) -> drain frame 2
      const [f1Id, f1Cb] = [...queuedFrames.entries()][0]!
      queuedFrames.delete(f1Id)
      f1Cb(16)
      expect(queuedFrames.size).toBe(1)
      const [f2Id, f2Cb] = [...queuedFrames.entries()][0]!
      queuedFrames.delete(f2Id)
      f2Cb(32)
      expect(queuedFrames.size).toBe(0)
      expect(setTimeoutSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }

    // Without requestAnimationFrame (pure Node), falls back to queueMicrotask without calling setTimeout
    const onOpenChangeNoRaf = vi.fn()
    const noRafController = createController(onOpenChangeNoRaf)
    setTimeoutSpy.mockClear()
    noRafController.openAction(null)
    await Promise.resolve()
    expect(onOpenChangeNoRaf).toHaveBeenCalledTimes(1)
    expect(setTimeoutSpy).not.toHaveBeenCalled()
    setTimeoutSpy.mockRestore()
  })
})
