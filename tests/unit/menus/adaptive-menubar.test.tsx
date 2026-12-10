import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { AdaptiveMenubarDemo } from "../../../registry/shadcn/examples/menus/adaptive-menubar-demo"
import {
  ActionSheetMenuProvider,
  useActionSheetMenu,
} from "@/components/ui/action-sheet-core"
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { Button } from "@/components/ui/button"
import {
  AdaptiveMenubar,
  AdaptiveMenubarCheckboxItem,
  AdaptiveMenubarClose,
  AdaptiveMenubarContent,
  AdaptiveMenubarDescription,
  AdaptiveMenubarFooter,
  AdaptiveMenubarGroup,
  AdaptiveMenubarHeader,
  AdaptiveMenubarItem,
  AdaptiveMenubarLabel,
  AdaptiveMenubarMenu,
  AdaptiveMenubarMobileTrigger,
  AdaptiveMenubarPortal,
  AdaptiveMenubarRadioGroup,
  AdaptiveMenubarRadioItem,
  AdaptiveMenubarSeparator,
  AdaptiveMenubarShortcut,
  AdaptiveMenubarSub,
  AdaptiveMenubarSubContent,
  AdaptiveMenubarSubTrigger,
  AdaptiveMenubarTitle,
  AdaptiveMenubarTrigger,
  type AdaptiveMenubarCheckboxItemProps,
  type AdaptiveMenubarContentProps,
  type AdaptiveMenubarContentState,
  type AdaptiveMenubarItemProps,
  type AdaptiveMenubarItemState,
  type AdaptiveMenubarMobileTriggerProps,
  type AdaptiveMenubarProps,
  type AdaptiveMenubarRadioItemProps,
  type AdaptiveMenubarSelectableItemState,
  type AdaptiveMenubarSubContentProps,
  type AdaptiveMenubarSubContentState,
  type AdaptiveMenubarSubTriggerProps,
  type AdaptiveMenubarSubTriggerState,
  type AdaptiveMenubarTriggerProps,
} from "@/components/ui/adaptive-menubar"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

describe("AdaptiveMenubar SSR", () => {
  it("renders deterministically on the server as menubar at default ssrBreakpoint (md) with all 21 parts", () => {
    const html = renderToString(
      <AdaptiveMenubar>
        <AdaptiveMenubarHeader>
          <AdaptiveMenubarTitle>Application Menu</AdaptiveMenubarTitle>
          <AdaptiveMenubarDescription>
            File, edit, and view commands.
          </AdaptiveMenubarDescription>
        </AdaptiveMenubarHeader>
        <AdaptiveMenubarMenu>
          <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
          <AdaptiveMenubarPortal>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarLabel>Document</AdaptiveMenubarLabel>
                <AdaptiveMenubarItem>
                  New Tab
                  <AdaptiveMenubarShortcut>⌘T</AdaptiveMenubarShortcut>
                </AdaptiveMenubarItem>
                <AdaptiveMenubarCheckboxItem defaultChecked>
                  Show Bookmarks
                </AdaptiveMenubarCheckboxItem>
              </AdaptiveMenubarGroup>
              <AdaptiveMenubarSeparator />
              <AdaptiveMenubarRadioGroup defaultValue="comfortable">
                <AdaptiveMenubarRadioItem value="comfortable">
                  Comfortable
                </AdaptiveMenubarRadioItem>
              </AdaptiveMenubarRadioGroup>
              <AdaptiveMenubarSub>
                <AdaptiveMenubarSubTrigger>Share</AdaptiveMenubarSubTrigger>
                <AdaptiveMenubarSubContent>
                  <AdaptiveMenubarItem>Email link</AdaptiveMenubarItem>
                </AdaptiveMenubarSubContent>
              </AdaptiveMenubarSub>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarPortal>
        </AdaptiveMenubarMenu>
        <AdaptiveMenubarFooter>
          <AdaptiveMenubarClose render={<Button variant="outline" />}>
            Close
          </AdaptiveMenubarClose>
        </AdaptiveMenubarFooter>
      </AdaptiveMenubar>,
    )

    expect(html).toContain('role="menubar"')
    expect(html).toContain('data-slot="menubar"')
    expect(html).toContain('data-surface="menubar"')
    expect(html).toContain("File")
    expect(html).not.toContain("Application Menu")
    expect(html).not.toContain('data-slot="drawer-trigger"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders drawer, sheet, and menubar deterministically across ResponsiveProvider ssrBreakpoint overrides", () => {
    const responsive = {
      base: "drawer",
      sm: "sheet-left",
      lg: "menubar",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
          menuLabel="App Menu"
        >
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="adaptive-menubar"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    expect(drawerHtml).toContain("App Menu")
    expect(drawerHtml).not.toContain('role="menubar"')
    expect(drawerHtml).not.toContain('data-slot="menubar-trigger"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <AdaptiveMenubar
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveMenubarMobileTrigger render={<Button variant="secondary" />}>
            Custom Menu
          </AdaptiveMenubarMobileTrigger>
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>Edit</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>Undo</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="adaptive-menubar"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
    expect(sheetHtml).toContain('data-menubar-part="mobile-trigger"')
    expect(sheetHtml).toContain("Custom Menu")
    expect(sheetHtml).not.toContain('role="menubar"')

    const menubarHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <AdaptiveMenubar
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveMenubarMobileTrigger>
            Should Hide On Menubar
          </AdaptiveMenubarMobileTrigger>
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>View</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>Reload</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(menubarHtml).toContain('role="menubar"')
    expect(menubarHtml).toContain('data-surface="menubar"')
    expect(menubarHtml).toContain("View")
    expect(menubarHtml).not.toContain("Should Hide On Menubar")
    expect(menubarHtml).not.toContain('data-menubar-part="mobile-trigger"')
  })

  it("enforces compile-time sheetSurface narrowing and runtime fallback to drawer when sheet arrives without sheetSurface", () => {
    function _compileTimeTypeChecks() {
      return (
        <>
          {/* @ts-expect-error -- omitting sheetSurface rejects "sheet" in responsive */}
          <AdaptiveMenubar responsive={{ base: "sheet" }} />
          {/* @ts-expect-error -- omitting sheetSurface rejects "sheet-left" in responsive */}
          <AdaptiveMenubar responsive={{ base: "sheet-left" }} />
          {/* @ts-expect-error -- omitting sheetSurface rejects sheetProps */}
          <AdaptiveMenubar sheetProps={{ disablePointerDismissal: true }} />
          {/* Positive opt-in compiles cleanly */}
          <AdaptiveMenubar
            sheetSurface={actionSheetSheetSurface}
            responsive={{ base: "sheet-left", lg: "menubar" }}
            sheetProps={{ disablePointerDismissal: true }}
          />
        </>
      )
    }
    void _compileTimeTypeChecks

    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="base"
        defaultResponsive={{ base: "sheet-left" }}
      >
        <AdaptiveMenubar>
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).not.toContain('data-surface="sheet"')
  })

  it("renders AdaptiveMenubarDemo deterministically on the server across breakpoints", () => {
    const mobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubarDemo />
      </ResponsiveProvider>,
    )
    expect(mobileHtml).toContain('data-surface="drawer"')
    expect(mobileHtml).toContain("Menu")
    expect(mobileHtml).toContain("Workspace Commands")
    expect(mobileHtml).toContain('aria-label="Quick actions"')

    const desktopHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <AdaptiveMenubarDemo />
      </ResponsiveProvider>,
    )
    expect(desktopHtml).toContain('role="menubar"')
    expect(desktopHtml).toContain("File")
    expect(desktopHtml).toContain("Edit")
    expect(desktopHtml).toContain("View")
    expect(desktopHtml).not.toContain("Print...")
    expect(desktopHtml).not.toContain("Find...")
  })

  it("uses stock outline Button sizing with coarse touch expansion (no unconditional min-h-11 or size='lg'), omits aria-label when aria-labelledby is set, and propagates disabled/loopFocus/render", () => {
    function LoopFocusProbe() {
      const { state } = useActionSheetMenu()
      return <output data-loop-focus={String(state.loopFocus)} />
    }

    const mobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar
          disabled
          loopFocus={false}
          showCloseButton={false}
          menuLabel="App Menu"
        >
          <LoopFocusProbe />
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    const fallbackTriggerTag =
      /<button [^>]*data-menubar-fallback=""[^>]*>/.exec(mobileHtml)?.[0] ?? ""
    expect(fallbackTriggerTag).toContain("any-pointer-coarse:min-h-11")
    expect(fallbackTriggerTag).toContain("any-pointer-coarse:after:min-h-11")
    expect(fallbackTriggerTag).toContain("any-pointer-coarse:after:min-w-11")
    expect(fallbackTriggerTag).not.toMatch(
      /(?:^|[\s"])after:min-h-11(?=$|[\s"])/,
    )
    expect(fallbackTriggerTag).not.toMatch(/(?:^|[\s"])min-h-11(?=$|[\s"])/)
    expect(fallbackTriggerTag).not.toMatch(/(?:^|[\s"])h-10(?=$|[\s"])/)
    expect(mobileHtml).toContain('disabled=""')

    const iconOnlyMobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar menuLabel="   " aria-label="Workspace actions">
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )
    const iconTriggerTag =
      /<button [^>]*data-menubar-fallback=""[^>]*>/.exec(
        iconOnlyMobileHtml,
      )?.[0] ?? ""
    expect(iconTriggerTag).toContain('aria-label="Workspace actions"')
    expect(iconTriggerTag).toContain("any-pointer-coarse:min-h-11")
    expect(iconTriggerTag).not.toMatch(/(?:^|[\s"])min-h-11(?=$|[\s"])/)

    const labelledByHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <AdaptiveMenubar
          aria-label="Fallback Label"
          aria-labelledby="menubar-heading"
          loopFocus={false}
        >
          <LoopFocusProbe />
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(labelledByHtml).toContain('aria-labelledby="menubar-heading"')
    expect(labelledByHtml).not.toContain('aria-label="Fallback Label"')
    expect(labelledByHtml).toContain('data-loop-focus="false"')

    const adaptedPartsHtml = renderToString(
      <ActionSheetMenuProvider
        surface="sheet"
        edge="right"
        open
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveMenubarMenu disabled loopFocus={false}>
          <AdaptiveMenubarTrigger render={<div />}>
            Disabled Menu
          </AdaptiveMenubarTrigger>
        </AdaptiveMenubarMenu>
        <AdaptiveMenubarCheckboxItem render={<div />} defaultChecked>
          Custom Checkbox
        </AdaptiveMenubarCheckboxItem>
        <AdaptiveMenubarRadioGroup defaultValue="compact">
          <AdaptiveMenubarRadioItem render={<div />} value="compact">
            Custom Radio
          </AdaptiveMenubarRadioItem>
        </AdaptiveMenubarRadioGroup>
        <AdaptiveMenubarSub disabled loopFocus={false}>
          <AdaptiveMenubarSubTrigger render={<div />}>
            Disabled Sub
          </AdaptiveMenubarSubTrigger>
          <AdaptiveMenubarSubContent>
            <AdaptiveMenubarItem>Nested</AdaptiveMenubarItem>
          </AdaptiveMenubarSubContent>
          <AdaptiveMenubarItem>Direct Disabled Child</AdaptiveMenubarItem>
        </AdaptiveMenubarSub>
      </ActionSheetMenuProvider>,
    )

    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemcheckbox"/)
    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemradio"/)
    expect(adaptedPartsHtml).toMatch(
      /<div(?=[^>]*data-slot="action-sheet-sub-trigger")(?=[^>]*aria-disabled="true")[^>]*>/,
    )
    expect(adaptedPartsHtml).toMatch(
      /<button[^>]*aria-disabled="true"[^>]*>Direct Disabled Child<\/button>/,
    )

    const nativeCloseHtml = renderToString(
      <ActionSheetMenuProvider surface="menubar" open>
        <AdaptiveMenubarClose>Dismiss</AdaptiveMenubarClose>
      </ActionSheetMenuProvider>,
    )
    expect(nativeCloseHtml).toBe("")
  })

  it("supports composable AdaptiveMenubarMobileTrigger variants (children, element render, non-native render, disabled cascade) and rejects removed overlayTrigger/sheetProps.showCloseButton", () => {
    const customChildrenHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar disabled>
          <AdaptiveMenubarMobileTrigger>
            Open Workspace
          </AdaptiveMenubarMobileTrigger>
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(customChildrenHtml).toContain('data-menubar-part="mobile-trigger"')
    expect(customChildrenHtml).toContain('data-menubar-custom-trigger=""')
    expect(customChildrenHtml).toContain('data-surface="drawer"')
    expect(customChildrenHtml).toContain("Open Workspace")
    expect(customChildrenHtml).toContain('data-menubar-fallback=""')
    expect(customChildrenHtml).toContain(
      "[&amp;:has([data-menubar-custom-trigger])_[data-menubar-fallback]]:hidden",
    )
    expect(customChildrenHtml).toContain('disabled=""')

    function WrappedTrigger() {
      return (
        <span data-wrapped="true">
          <AdaptiveMenubarMobileTrigger>
            Wrapped Workspace
          </AdaptiveMenubarMobileTrigger>
        </span>
      )
    }

    const wrappedTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar>
          <WrappedTrigger />
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )
    expect(wrappedTriggerHtml).toContain('data-wrapped="true"')
    expect(wrappedTriggerHtml).toContain('data-menubar-custom-trigger=""')
    expect(wrappedTriggerHtml).toContain("Wrapped Workspace")
    expect(wrappedTriggerHtml).toContain('data-menubar-fallback=""')

    const nonNativeTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar>
          <AdaptiveMenubarMobileTrigger
            nativeButton={false}
            render={<span data-custom-trigger="true" />}
          >
            Span Launcher
          </AdaptiveMenubarMobileTrigger>
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(nonNativeTriggerHtml).toMatch(
      /<span[^>]*data-custom-trigger="true"[^>]*role="button"/,
    )
    expect(nonNativeTriggerHtml).toContain("Span Launcher")

    // Type-level contract checks: removed props must fail typechecking.
    const removedOverlayTriggerCheck = () => (
      <AdaptiveMenubar
        // @ts-expect-error overlayTrigger was replaced by AdaptiveMenubarMobileTrigger
        overlayTrigger={<Button>Legacy</Button>}
      />
    )
    const removedSheetCloseButtonCheck = () => (
      <AdaptiveMenubar
        sheetSurface={actionSheetSheetSurface}
        sheetProps={{
          // @ts-expect-error showCloseButton belongs on AdaptiveMenubar root, not sheetProps
          showCloseButton: false,
        }}
      />
    )
    expect(typeof removedOverlayTriggerCheck).toBe("function")
    expect(typeof removedSheetCloseButtonCheck).toBe("function")
  })

  it("derives AdaptiveMenubar, AdaptiveMenubarTrigger, and AdaptiveMenubarContent props from host Menubar primitives without leaking render onto adapted wrappers", () => {
    const nativeRootRenderHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <AdaptiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          render={<nav data-custom-root="true" />}
        >
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger
              type="button"
              name="file-menu"
              value="file"
              form="menubar-form"
            >
              File
            </AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent
              sideOffset={() => 12}
              render={<section data-custom-content="true" />}
            >
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(nativeRootRenderHtml).toMatch(
      /<nav[^>]*data-custom-root="true"[^>]*role="menubar"/,
    )
    expect(nativeRootRenderHtml).toContain('type="button"')
    expect(nativeRootRenderHtml).toContain('name="file-menu"')
    expect(nativeRootRenderHtml).toContain('value="file"')
    expect(nativeRootRenderHtml).toContain('form="menubar-form"')

    const adaptedRootRenderHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          render={<nav data-custom-root="true" />}
          style={(state) => ({
            opacity: state.hasSubmenuOpen ? 1 : 0.9,
          })}
        >
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger
              type="button"
              name="file-menu"
              value="file"
              form="menubar-form"
            >
              File
            </AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent
              render={<section data-custom-content="true" />}
            >
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(adaptedRootRenderHtml).toMatch(
      /<nav[^>]*data-custom-root="true"[^>]*data-slot="adaptive-menubar"/,
    )
    expect(adaptedRootRenderHtml).not.toContain("render=")
    expect(adaptedRootRenderHtml).toContain("opacity:0.9")

    const adaptedTriggerAttrsHtml = renderToString(
      <ActionSheetMenuProvider
        surface="sheet"
        edge="right"
        open
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveMenubarMenu>
          <AdaptiveMenubarTrigger
            type="button"
            name="file-menu"
            value="file"
            form="menubar-form"
            openOnHover
            delay={50}
            closeDelay={25}
          >
            File
          </AdaptiveMenubarTrigger>
          <AdaptiveMenubarContent
            render={<section data-custom-content="true" />}
          >
            <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
          </AdaptiveMenubarContent>
        </AdaptiveMenubarMenu>
      </ActionSheetMenuProvider>,
    )

    expect(adaptedTriggerAttrsHtml).toContain('name="file-menu"')
    expect(adaptedTriggerAttrsHtml).toContain('value="file"')
    expect(adaptedTriggerAttrsHtml).toContain('form="menubar-form"')
    expect(adaptedTriggerAttrsHtml).not.toContain("openOnHover")
    expect(adaptedTriggerAttrsHtml).not.toContain("closeDelay")

    // String className safety check: function className must remain rejected where cn() is used.
    const invalidClassNames: readonly unknown[] = [
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies AdaptiveMenubarProps["className"],
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies AdaptiveMenubarMobileTriggerProps["className"],
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies AdaptiveMenubarTriggerProps["className"],
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies AdaptiveMenubarContentProps["className"],
    ]
    expect(invalidClassNames).toHaveLength(4)
  })

  it("narrows cross-Surface render/style states to honest intersections and forwards Trigger type across Drawer and Sheet", () => {
    const validItemStyle: AdaptiveMenubarItemProps["style"] = (
      state: AdaptiveMenubarItemState,
    ) => ({ opacity: state.disabled ? 0.5 : 1 })
    const validCheckboxStyle: AdaptiveMenubarCheckboxItemProps["style"] = (
      state: AdaptiveMenubarSelectableItemState,
    ) => ({ opacity: state.checked && !state.disabled ? 1 : 0.7 })
    const validRadioRender: AdaptiveMenubarRadioItemProps["render"] = (
      props,
      state: AdaptiveMenubarSelectableItemState,
    ) => <div {...props} data-checked-flag={String(state.checked)} />
    const validSubTriggerStyle: AdaptiveMenubarSubTriggerProps["style"] = (
      state: AdaptiveMenubarSubTriggerState,
    ) => ({ opacity: state.open || !state.disabled ? 1 : 0.5 })
    const validSubContentStyle: AdaptiveMenubarSubContentProps["style"] = (
      state: AdaptiveMenubarSubContentState,
    ) => ({ opacity: state.open && state.nested ? 1 : 0.8 })
    const validContentRender: AdaptiveMenubarContentProps["render"] = (
      props,
      state: AdaptiveMenubarContentState,
    ) => (
      <section
        {...props}
        data-open-nested={`${String(state.open)}:${String(state.nested)}`}
      />
    )

    // Native-only Base UI state fields must NOT leak onto cross-Surface render/style callbacks
    const invalidStateAccess: readonly unknown[] = [
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetItem
        void state.highlighted
        return undefined
      }) satisfies AdaptiveMenubarItemProps["style"],
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetCheckboxItem
        void state.highlighted
        return undefined
      }) satisfies AdaptiveMenubarCheckboxItemProps["style"],
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetRadioItem
        void state.highlighted
        return undefined
      }) satisfies AdaptiveMenubarRadioItemProps["style"],
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetSubTrigger
        void state.highlighted
        return undefined
      }) satisfies AdaptiveMenubarSubTriggerProps["style"],
      ((state) => {
        // @ts-expect-error side is native-only and absent on ActionSheetSubContent
        void state.side
        return undefined
      }) satisfies AdaptiveMenubarSubContentProps["style"],
      ((state) => {
        // @ts-expect-error transitionStatus is native-only and absent on ActionSheetSubContent
        void state.transitionStatus
        return undefined
      }) satisfies AdaptiveMenubarContentProps["style"],
    ]
    expect([
      validItemStyle,
      validCheckboxStyle,
      validRadioRender,
      validSubTriggerStyle,
      validSubContentStyle,
      validContentRender,
      ...invalidStateAccess,
    ]).toHaveLength(12)

    // Trigger `type` forwarding on both Drawer and Sheet adapted Surfaces
    for (const surface of ["drawer", "sheet"] as const) {
      const explicitTypeHtml = renderToString(
        <ActionSheetMenuProvider
          surface={surface}
          edge={surface === "drawer" ? "bottom" : "right"}
          open
          sheetSurface={
            surface === "sheet" ? actionSheetSheetSurface : undefined
          }
        >
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger type="submit">
              Submit Menu
            </AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>Go</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </ActionSheetMenuProvider>,
      )
      expect(explicitTypeHtml).toContain('type="submit"')

      const defaultTypeHtml = renderToString(
        <ActionSheetMenuProvider
          surface={surface}
          edge={surface === "drawer" ? "bottom" : "right"}
          open
          sheetSurface={
            surface === "sheet" ? actionSheetSheetSurface : undefined
          }
        >
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>Default Menu</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>Go</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </ActionSheetMenuProvider>,
      )
      expect(defaultTypeHtml).toContain('type="button"')
    }
  })

  it("uses split Action Sheet surfaces and useAdaptiveOverlay with zero MenubarActionSheetBridge, responsive-drilldown, responsive-overlay, or responsive-menu-parts coupling", () => {
    const source = readFileSync(
      resolve(
        import.meta.dirname,
        "../../../registry/shadcn/ui/menus/adaptive-menubar.tsx",
      ),
      "utf8",
    )
    expect(source).not.toContain("MenubarActionSheetBridge")
    expect(source).not.toContain("DrilldownHostContext")
    expect(source).not.toContain("responsive-drilldown")
    expect(source).not.toContain("responsive-overlay")
    expect(source).not.toContain("responsive-menu-parts")
    expect(source).not.toContain("responsive-action-sheet")
    expect(source).toContain('from "@/lib/react-utils"')
    expect(source).toContain("useSlotRegistrationCounter")
    expect(source).toContain("useAdaptiveOverlay")
    expect(source).toContain("actionSheetDrawerSurface")
    expect(source).toContain("ActionSheetMenuProvider")
  })

  it("passes AdaptiveMenubarPortal children through on adapted surfaces and suppresses defaultOpen when disabled or on native menubar", () => {
    let observedOpen: boolean | undefined
    function OpenProbe() {
      observedOpen = useActionSheetMenu().state.open
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <AdaptiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          defaultOpen
        >
          <OpenProbe />
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )
    expect(observedOpen).toBe(false)

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          defaultOpen
          disabled
        >
          <OpenProbe />
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )
    expect(observedOpen).toBe(false)

    expect(
      renderToString(
        <ActionSheetMenuProvider
          surface="sheet"
          edge="right"
          open
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveMenubarPortal>
            <span data-testid="menubar-portal-child">Item</span>
          </AdaptiveMenubarPortal>
        </ActionSheetMenuProvider>,
      ),
    ).toBe('<span data-testid="menubar-portal-child">Item</span>')
  })

  it("wires capture-phase keydown/keyup and blur handlers on adapted container while preserving consumer forwarding and portal isolation", () => {
    class FakeNode {
      private readonly children: FakeNode[]
      constructor(children: FakeNode[] = []) {
        this.children = children
      }
      contains(target: unknown): boolean {
        return (
          target === this ||
          this.children.some((child) => child.contains(target))
        )
      }
    }

    const triggerNode = new FakeNode()
    const containerNode = new FakeNode([triggerNode])
    const externalPortalNode = new FakeNode()

    const defaultHandlers: Record<string, unknown> = {}
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          render={(props) => {
            Object.assign(defaultHandlers, props)
            return <div {...props} />
          }}
        >
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>Save</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    expect(typeof defaultHandlers.onKeyDownCapture).toBe("function")
    expect(typeof defaultHandlers.onKeyUpCapture).toBe("function")
    expect(typeof defaultHandlers.onBlur).toBe("function")

    const consumerBlur = vi.fn()
    const consumerKeyDownCapture = vi.fn()
    const consumerKeyUpCapture = vi.fn()
    const wrappedHandlers: Record<string, unknown> = {}

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          onBlur={consumerBlur}
          onKeyDownCapture={consumerKeyDownCapture}
          onKeyUpCapture={consumerKeyUpCapture}
          render={(props) => {
            Object.assign(wrappedHandlers, props)
            return <div {...props} />
          }}
        >
          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>Save</AdaptiveMenubarItem>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </ResponsiveProvider>,
    )

    vi.stubGlobal("Node", FakeNode)
    try {
      const invoke = (name: string, target: FakeNode) => {
        const fn = wrappedHandlers[name] as (event: {
          readonly target: FakeNode
          readonly currentTarget: FakeNode
        }) => void
        fn({ target, currentTarget: containerNode })
      }

      // Events targeting descendants inside currentTarget reach consumer handlers
      invoke("onBlur", triggerNode)
      invoke("onKeyDownCapture", triggerNode)
      invoke("onKeyUpCapture", triggerNode)
      expect(consumerBlur).toHaveBeenCalledTimes(1)
      expect(consumerKeyDownCapture).toHaveBeenCalledTimes(1)
      expect(consumerKeyUpCapture).toHaveBeenCalledTimes(1)

      // Events bubbling/capturing from external portals outside listElement and currentTarget are isolated
      invoke("onBlur", externalPortalNode)
      invoke("onKeyDownCapture", externalPortalNode)
      invoke("onKeyUpCapture", externalPortalNode)
      expect(consumerBlur).toHaveBeenCalledTimes(1)
      expect(consumerKeyDownCapture).toHaveBeenCalledTimes(1)
      expect(consumerKeyUpCapture).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("observes descendant childList mutations (subtree: true) so wrapped keyed menus reorder in place on adapted Surfaces", async () => {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    const observers = new Set<{
      readonly target: FakeElement
      readonly options: MutationObserverInit
      readonly callback: MutationCallback
    }>()
    let observerNotifications = 0

    function notifyChildList(mutatedParent: FakeElement) {
      for (const entry of observers) {
        if (!entry.options.childList) {
          continue
        }
        const matches =
          entry.target === mutatedParent ||
          (entry.options.subtree === true &&
            entry.target.contains(mutatedParent))
        if (matches) {
          observerNotifications += 1
          entry.callback(
            [] as unknown as MutationRecord[],
            {} as MutationObserver,
          )
        }
      }
    }

    class FakeElement {
      readonly nodeType = 1
      readonly tagName: string
      readonly namespaceURI = "http://www.w3.org/1999/xhtml"
      readonly ownerDocument: unknown
      readonly style: Record<string, string> = {}
      readonly attributes = new Map<string, string>()
      parentNode: FakeElement | null = null
      readonly childNodes: FakeElement[] = []

      constructor(tagName: string, ownerDocument: unknown) {
        this.tagName = tagName.toUpperCase()
        this.ownerDocument = ownerDocument
      }

      get firstChild(): FakeElement | null {
        return this.childNodes[0] ?? null
      }

      get lastChild(): FakeElement | null {
        return this.childNodes[this.childNodes.length - 1] ?? null
      }

      get nextSibling(): FakeElement | null {
        if (this.parentNode === null) {
          return null
        }
        const idx = this.parentNode.childNodes.indexOf(this)
        return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null
      }

      get isConnected(): boolean {
        if (this === rootEl) {
          return true
        }
        let cursor: FakeElement | null = this.parentNode
        while (cursor !== null) {
          if (cursor === rootEl) {
            return true
          }
          cursor = cursor.parentNode
        }
        return false
      }

      contains(other: unknown): boolean {
        if (other === this) {
          return true
        }
        return this.childNodes.some((child) => child.contains(other))
      }

      appendChild(child: FakeElement): FakeElement {
        return this.insertBefore(child, null)
      }

      insertBefore(
        child: FakeElement,
        reference: FakeElement | null,
      ): FakeElement {
        if (child.parentNode !== null) {
          const prevIdx = child.parentNode.childNodes.indexOf(child)
          if (prevIdx >= 0) {
            child.parentNode.childNodes.splice(prevIdx, 1)
          }
        }
        child.parentNode = this
        if (reference === null) {
          this.childNodes.push(child)
        } else {
          const refIdx = this.childNodes.indexOf(reference)
          if (refIdx >= 0) {
            this.childNodes.splice(refIdx, 0, child)
          } else {
            this.childNodes.push(child)
          }
        }
        notifyChildList(this)
        return child
      }

      removeChild(child: FakeElement): FakeElement {
        const idx = this.childNodes.indexOf(child)
        if (idx >= 0) {
          this.childNodes.splice(idx, 1)
        }
        child.parentNode = null
        notifyChildList(this)
        return child
      }

      setAttribute(name: string, value: string): void {
        this.attributes.set(name, String(value))
      }

      setAttributeNS(_ns: string | null, name: string, value: string): void {
        this.attributes.set(name, String(value))
      }

      removeAttribute(name: string): void {
        this.attributes.delete(name)
      }

      getAttribute(name: string): string | null {
        return this.attributes.get(name) ?? null
      }

      addEventListener(): void {}
      removeEventListener(): void {}

      compareDocumentPosition(other: FakeElement): number {
        const order: FakeElement[] = []
        const walk = (node: FakeElement) => {
          order.push(node)
          for (const child of node.childNodes) {
            walk(child)
          }
        }
        walk(rootEl)
        const a = order.indexOf(this)
        const b = order.indexOf(other)
        if (a < 0 || b < 0 || a === b) {
          return 0
        }
        return a < b ? 4 : 2
      }
    }

    const observedOptions: MutationObserverInit[] = []
    class FakeMutationObserver {
      private readonly callback: MutationCallback
      private activeEntry: {
        readonly target: FakeElement
        readonly options: MutationObserverInit
        readonly callback: MutationCallback
      } | null = null

      constructor(callback: MutationCallback) {
        this.callback = callback
      }

      observe(target: FakeElement, options: MutationObserverInit = {}): void {
        observedOptions.push(options)
        this.activeEntry = { target, options, callback: this.callback }
        observers.add(this.activeEntry)
      }

      disconnect(): void {
        if (this.activeEntry !== null) {
          observers.delete(this.activeEntry)
          this.activeEntry = null
        }
      }
    }

    const fakeDoc = {
      nodeType: 9,
      activeElement: null,
      createElement(tag: string) {
        return new FakeElement(tag, fakeDoc)
      },
      createElementNS(_ns: string, tag: string) {
        return new FakeElement(tag, fakeDoc)
      },
      createTextNode(text: string) {
        const node = new FakeElement("#text", fakeDoc)
        ;(node as unknown as { nodeType: number; nodeValue: string }).nodeType =
          3
        ;(node as unknown as { nodeValue: string }).nodeValue = text
        return node
      },
      createComment(text: string) {
        const node = new FakeElement("#comment", fakeDoc)
        ;(node as unknown as { nodeType: number; nodeValue: string }).nodeType =
          8
        ;(node as unknown as { nodeValue: string }).nodeValue = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }
    const rootEl = new FakeElement("div", fakeDoc)
    const fakeWin = {
      document: fakeDoc,
      Node: FakeElement,
      Element: FakeElement,
      HTMLElement: FakeElement,
      HTMLButtonElement: FakeElement,
      HTMLIFrameElement: class {},
      matchMedia: () => ({
        matches: false,
        media: "",
        addEventListener() {},
        removeEventListener() {},
        removeListener() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin

    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal(
      "Node",
      Object.assign(FakeElement, {
        DOCUMENT_POSITION_PRECEDING: 2,
        DOCUMENT_POSITION_FOLLOWING: 4,
      }),
    )
    vi.stubGlobal("Element", FakeElement)
    vi.stubGlobal("HTMLElement", FakeElement)
    vi.stubGlobal("MutationObserver", FakeMutationObserver)

    let menubarRenderCommits = 0

    function Harness({ items }: { readonly items: readonly string[] }) {
      return (
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveMenubar
            responsive={{ base: "drawer", lg: "menubar" }}
            render={(props) => {
              menubarRenderCommits += 1
              return <div {...props} />
            }}
          >
            <div data-testid="group-wrapper">
              {items.map((label) => (
                <AdaptiveMenubarMenu key={label}>
                  <AdaptiveMenubarTrigger>{label}</AdaptiveMenubarTrigger>
                  <AdaptiveMenubarContent>
                    <AdaptiveMenubarItem>{label} action</AdaptiveMenubarItem>
                  </AdaptiveMenubarContent>
                </AdaptiveMenubarMenu>
              ))}
            </div>
          </AdaptiveMenubar>
        </ResponsiveProvider>
      )
    }

    const root = createRoot(rootEl as unknown as HTMLElement)
    try {
      await act(async () => {
        root.render(<Harness items={["File", "Edit"]} />)
      })

      expect(observedOptions.length).toBeGreaterThanOrEqual(1)
      expect(observedOptions[observedOptions.length - 1]).toEqual(
        expect.objectContaining({ childList: true, subtree: true }),
      )

      // Collect the rendered hidden order-marker spans inside the wrapper div
      const findMarkers = (node: FakeElement): FakeElement[] => {
        const result: FakeElement[] = []
        if (node.getAttribute("data-menubar-menu-order") !== null) {
          result.push(node)
        }
        for (const child of node.childNodes) {
          result.push(...findMarkers(child))
        }
        return result
      }
      const initialMarkers = findMarkers(rootEl)
      expect(initialMarkers).toHaveLength(2)
      const [firstMarker, secondMarker] = initialMarkers

      // Reorder keyed menus in place inside the wrapper div without remounting markers
      const commitsBeforeReorder = menubarRenderCommits
      const notificationsBeforeReorder = observerNotifications
      await act(async () => {
        root.render(<Harness items={["Edit", "File"]} />)
      })
      const reorderedMarkers = findMarkers(rootEl)
      expect(reorderedMarkers[0]).toBe(secondMarker)
      expect(reorderedMarkers[1]).toBe(firstMarker)
      // Subtree MutationObserver fired on the descendant wrapper reorder,
      // invoking syncMenuOrder() and committing a new orderedMenuIds state update.
      expect(observerNotifications).toBeGreaterThan(notificationsBeforeReorder)
      expect(menubarRenderCommits).toBeGreaterThan(commitsBeforeReorder + 1)
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = undefined
    }
  })
})
