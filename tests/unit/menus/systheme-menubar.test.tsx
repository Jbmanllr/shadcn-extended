import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SysthemeMenubarDemo } from "../../../registry/shadcn/examples/menus/systheme-menubar-demo"
import { Button } from "@/components/ui/button"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
import {
  SysthemeMenubar,
  SysthemeMenubarCheckboxItem,
  SysthemeMenubarClose,
  SysthemeMenubarContent,
  SysthemeMenubarDescription,
  SysthemeMenubarFooter,
  SysthemeMenubarGroup,
  SysthemeMenubarHeader,
  SysthemeMenubarItem,
  SysthemeMenubarLabel,
  SysthemeMenubarMenu,
  SysthemeMenubarMobileTrigger,
  SysthemeMenubarPortal,
  SysthemeMenubarRadioGroup,
  SysthemeMenubarRadioItem,
  SysthemeMenubarSeparator,
  SysthemeMenubarShortcut,
  SysthemeMenubarSub,
  SysthemeMenubarSubContent,
  SysthemeMenubarSubTrigger,
  SysthemeMenubarTitle,
  SysthemeMenubarTrigger,
  type SysthemeMenubarCheckboxItemProps,
  type SysthemeMenubarContentProps,
  type SysthemeMenubarContentState,
  type SysthemeMenubarItemProps,
  type SysthemeMenubarItemState,
  type SysthemeMenubarMobileTriggerProps,
  type SysthemeMenubarProps,
  type SysthemeMenubarRadioItemProps,
  type SysthemeMenubarSelectableItemState,
  type SysthemeMenubarSubContentProps,
  type SysthemeMenubarSubContentState,
  type SysthemeMenubarSubTriggerProps,
  type SysthemeMenubarSubTriggerState,
  type SysthemeMenubarTriggerProps,
} from "@/components/ui/systheme-menubar"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

describe("SysthemeMenubar SSR", () => {
  it("renders deterministically on the server as menubar at default ssrBreakpoint (md) with all 21 parts", () => {
    const html = renderToString(
      <SysthemeMenubar>
        <SysthemeMenubarHeader>
          <SysthemeMenubarTitle>Application Menu</SysthemeMenubarTitle>
          <SysthemeMenubarDescription>
            File, edit, and view commands.
          </SysthemeMenubarDescription>
        </SysthemeMenubarHeader>
        <SysthemeMenubarMenu>
          <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
          <SysthemeMenubarPortal>
            <SysthemeMenubarContent>
              <SysthemeMenubarGroup>
                <SysthemeMenubarLabel>Document</SysthemeMenubarLabel>
                <SysthemeMenubarItem>
                  New Tab
                  <SysthemeMenubarShortcut>⌘T</SysthemeMenubarShortcut>
                </SysthemeMenubarItem>
                <SysthemeMenubarCheckboxItem defaultChecked>
                  Show Bookmarks
                </SysthemeMenubarCheckboxItem>
              </SysthemeMenubarGroup>
              <SysthemeMenubarSeparator />
              <SysthemeMenubarRadioGroup defaultValue="comfortable">
                <SysthemeMenubarRadioItem value="comfortable">
                  Comfortable
                </SysthemeMenubarRadioItem>
              </SysthemeMenubarRadioGroup>
              <SysthemeMenubarSub>
                <SysthemeMenubarSubTrigger>Share</SysthemeMenubarSubTrigger>
                <SysthemeMenubarSubContent>
                  <SysthemeMenubarItem>Email link</SysthemeMenubarItem>
                </SysthemeMenubarSubContent>
              </SysthemeMenubarSub>
            </SysthemeMenubarContent>
          </SysthemeMenubarPortal>
        </SysthemeMenubarMenu>
        <SysthemeMenubarFooter>
          <SysthemeMenubarClose render={<Button variant="outline" />}>
            Close
          </SysthemeMenubarClose>
        </SysthemeMenubarFooter>
      </SysthemeMenubar>,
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
        <SysthemeMenubar responsive={responsive} menuLabel="App Menu">
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="systheme-menubar"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    expect(drawerHtml).toContain("App Menu")
    expect(drawerHtml).not.toContain('role="menubar"')
    expect(drawerHtml).not.toContain('data-slot="menubar-trigger"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <SysthemeMenubar responsive={responsive}>
          <SysthemeMenubarMobileTrigger render={<Button variant="secondary" />}>
            Custom Menu
          </SysthemeMenubarMobileTrigger>
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>Edit</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>Undo</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="systheme-menubar"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
    expect(sheetHtml).toContain('data-menubar-part="mobile-trigger"')
    expect(sheetHtml).toContain("Custom Menu")
    expect(sheetHtml).not.toContain('role="menubar"')

    const menubarHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <SysthemeMenubar responsive={responsive}>
          <SysthemeMenubarMobileTrigger>
            Should Hide On Menubar
          </SysthemeMenubarMobileTrigger>
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>View</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>Reload</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
      </ResponsiveProvider>,
    )

    expect(menubarHtml).toContain('role="menubar"')
    expect(menubarHtml).toContain('data-surface="menubar"')
    expect(menubarHtml).toContain("View")
    expect(menubarHtml).not.toContain("Should Hide On Menubar")
    expect(menubarHtml).not.toContain('data-menubar-part="mobile-trigger"')
  })

  it("renders SysthemeMenubarDemo deterministically on the server across breakpoints", () => {
    const mobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeMenubarDemo />
      </ResponsiveProvider>,
    )
    expect(mobileHtml).toContain('data-surface="drawer"')
    expect(mobileHtml).toContain("Menu")
    expect(mobileHtml).toContain("Workspace Commands")
    expect(mobileHtml).toContain('aria-label="Quick actions"')

    const desktopHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <SysthemeMenubarDemo />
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
      const { state } = useResponsiveMenu()
      return <output data-loop-focus={String(state.loopFocus)} />
    }

    const mobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeMenubar
          disabled
          loopFocus={false}
          showCloseButton={false}
          menuLabel="App Menu"
        >
          <LoopFocusProbe />
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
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
        <SysthemeMenubar menuLabel="   " aria-label="Workspace actions">
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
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
        <SysthemeMenubar
          aria-label="Fallback Label"
          aria-labelledby="menubar-heading"
          loopFocus={false}
        >
          <LoopFocusProbe />
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
      </ResponsiveProvider>,
    )

    expect(labelledByHtml).toContain('aria-labelledby="menubar-heading"')
    expect(labelledByHtml).not.toContain('aria-label="Fallback Label"')
    expect(labelledByHtml).toContain('data-loop-focus="false"')

    const sheetContext: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "right" },
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => {},
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    }

    const adaptedPartsHtml = renderToString(
      <ResponsiveOverlayProvider value={sheetContext}>
        <SysthemeMenubarMenu disabled loopFocus={false}>
          <SysthemeMenubarTrigger render={<div />}>
            Disabled Menu
          </SysthemeMenubarTrigger>
        </SysthemeMenubarMenu>
        <SysthemeMenubarCheckboxItem render={<div />} defaultChecked>
          Custom Checkbox
        </SysthemeMenubarCheckboxItem>
        <SysthemeMenubarRadioGroup defaultValue="compact">
          <SysthemeMenubarRadioItem render={<div />} value="compact">
            Custom Radio
          </SysthemeMenubarRadioItem>
        </SysthemeMenubarRadioGroup>
        <SysthemeMenubarSub disabled loopFocus={false}>
          <SysthemeMenubarSubTrigger render={<div />}>
            Disabled Sub
          </SysthemeMenubarSubTrigger>
          <SysthemeMenubarSubContent>
            <SysthemeMenubarItem>Nested</SysthemeMenubarItem>
          </SysthemeMenubarSubContent>
          <SysthemeMenubarItem>Direct Disabled Child</SysthemeMenubarItem>
        </SysthemeMenubarSub>
      </ResponsiveOverlayProvider>,
    )

    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemcheckbox"/)
    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemradio"/)
    expect(adaptedPartsHtml).toMatch(
      /<div[^>]*data-slot="action-sheet-sub-trigger"[^>]*aria-disabled="true"/,
    )
    expect(adaptedPartsHtml).toMatch(
      /<button[^>]*aria-disabled="true"[^>]*>Direct Disabled Child<\/button>/,
    )

    const nativeMenubarContext: ResponsiveOverlayContextValue<"menubar"> = {
      ...sheetContext,
      state: {
        ...sheetContext.state,
        resolved: { surface: "menubar" },
        surface: "menubar",
      },
    }
    const nativeCloseHtml = renderToString(
      <ResponsiveOverlayProvider value={nativeMenubarContext}>
        <SysthemeMenubarClose>Dismiss</SysthemeMenubarClose>
      </ResponsiveOverlayProvider>,
    )
    expect(nativeCloseHtml).toBe("")
  })

  it("supports composable SysthemeMenubarMobileTrigger variants (children, element render, non-native render, disabled cascade) and rejects removed overlayTrigger/sheetProps.showCloseButton", () => {
    const customChildrenHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeMenubar disabled>
          <SysthemeMenubarMobileTrigger>
            Open Workspace
          </SysthemeMenubarMobileTrigger>
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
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
          <SysthemeMenubarMobileTrigger>
            Wrapped Workspace
          </SysthemeMenubarMobileTrigger>
        </span>
      )
    }

    const wrappedTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeMenubar>
          <WrappedTrigger />
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
      </ResponsiveProvider>,
    )
    expect(wrappedTriggerHtml).toContain('data-wrapped="true"')
    expect(wrappedTriggerHtml).toContain('data-menubar-custom-trigger=""')
    expect(wrappedTriggerHtml).toContain("Wrapped Workspace")
    expect(wrappedTriggerHtml).toContain('data-menubar-fallback=""')

    const nonNativeTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeMenubar>
          <SysthemeMenubarMobileTrigger
            nativeButton={false}
            render={<span data-custom-trigger="true" />}
          >
            Span Launcher
          </SysthemeMenubarMobileTrigger>
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
      </ResponsiveProvider>,
    )

    expect(nonNativeTriggerHtml).toMatch(
      /<span[^>]*data-custom-trigger="true"[^>]*role="button"/,
    )
    expect(nonNativeTriggerHtml).toContain("Span Launcher")

    // Type-level contract checks: removed props must fail typechecking.
    const removedOverlayTriggerCheck = () => (
      <SysthemeMenubar
        // @ts-expect-error overlayTrigger was replaced by SysthemeMenubarMobileTrigger
        overlayTrigger={<Button>Legacy</Button>}
      />
    )
    const removedSheetCloseButtonCheck = () => (
      <SysthemeMenubar
        sheetProps={{
          // @ts-expect-error showCloseButton belongs on SysthemeMenubar root, not sheetProps
          showCloseButton: false,
        }}
      />
    )
    expect(typeof removedOverlayTriggerCheck).toBe("function")
    expect(typeof removedSheetCloseButtonCheck).toBe("function")
  })

  it("derives SysthemeMenubar, SysthemeMenubarTrigger, and SysthemeMenubarContent props from host Menubar primitives without leaking render onto adapted wrappers", () => {
    const nativeRootRenderHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <SysthemeMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          render={<nav data-custom-root="true" />}
        >
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger
              type="button"
              name="file-menu"
              value="file"
              form="menubar-form"
            >
              File
            </SysthemeMenubarTrigger>
            <SysthemeMenubarContent
              sideOffset={() => 12}
              render={<section data-custom-content="true" />}
            >
              <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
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
        <SysthemeMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          render={<nav data-custom-root="true" />}
          style={(state) => ({
            opacity: state.hasSubmenuOpen ? 1 : 0.9,
          })}
        >
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger
              type="button"
              name="file-menu"
              value="file"
              form="menubar-form"
            >
              File
            </SysthemeMenubarTrigger>
            <SysthemeMenubarContent
              render={<section data-custom-content="true" />}
            >
              <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
      </ResponsiveProvider>,
    )

    expect(adaptedRootRenderHtml).toMatch(
      /<nav[^>]*data-custom-root="true"[^>]*data-slot="systheme-menubar"/,
    )
    expect(adaptedRootRenderHtml).not.toContain("render=")
    expect(adaptedRootRenderHtml).toContain("opacity:0.9")

    const sheetContext: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "right" },
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => {},
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    }

    const adaptedTriggerAttrsHtml = renderToString(
      <ResponsiveOverlayProvider value={sheetContext}>
        <SysthemeMenubarMenu>
          <SysthemeMenubarTrigger
            type="button"
            name="file-menu"
            value="file"
            form="menubar-form"
            openOnHover
            delay={50}
            closeDelay={25}
          >
            File
          </SysthemeMenubarTrigger>
          <SysthemeMenubarContent
            render={<section data-custom-content="true" />}
          >
            <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
          </SysthemeMenubarContent>
        </SysthemeMenubarMenu>
      </ResponsiveOverlayProvider>,
    )

    expect(adaptedTriggerAttrsHtml).toContain('name="file-menu"')
    expect(adaptedTriggerAttrsHtml).toContain('value="file"')
    expect(adaptedTriggerAttrsHtml).toContain('form="menubar-form"')
    expect(adaptedTriggerAttrsHtml).not.toContain("openOnHover")
    expect(adaptedTriggerAttrsHtml).not.toContain("closeDelay")

    // String className safety check: function className must remain rejected where cn() is used.
    const invalidClassNames: readonly unknown[] = [
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies SysthemeMenubarProps["className"],
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies SysthemeMenubarMobileTriggerProps["className"],
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies SysthemeMenubarTriggerProps["className"],
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies SysthemeMenubarContentProps["className"],
    ]
    expect(invalidClassNames).toHaveLength(4)
  })

  it("narrows cross-Surface render/style states to honest intersections and forwards Trigger type across Drawer and Sheet", () => {
    const validItemStyle: SysthemeMenubarItemProps["style"] = (
      state: SysthemeMenubarItemState,
    ) => ({ opacity: state.disabled ? 0.5 : 1 })
    const validCheckboxStyle: SysthemeMenubarCheckboxItemProps["style"] = (
      state: SysthemeMenubarSelectableItemState,
    ) => ({ opacity: state.checked && !state.disabled ? 1 : 0.7 })
    const validRadioRender: SysthemeMenubarRadioItemProps["render"] = (
      props,
      state: SysthemeMenubarSelectableItemState,
    ) => <div {...props} data-checked-flag={String(state.checked)} />
    const validSubTriggerStyle: SysthemeMenubarSubTriggerProps["style"] = (
      state: SysthemeMenubarSubTriggerState,
    ) => ({ opacity: state.open || !state.disabled ? 1 : 0.5 })
    const validSubContentStyle: SysthemeMenubarSubContentProps["style"] = (
      state: SysthemeMenubarSubContentState,
    ) => ({ opacity: state.open && state.nested ? 1 : 0.8 })
    const validContentRender: SysthemeMenubarContentProps["render"] = (
      props,
      state: SysthemeMenubarContentState,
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
      }) satisfies SysthemeMenubarItemProps["style"],
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetCheckboxItem
        void state.highlighted
        return undefined
      }) satisfies SysthemeMenubarCheckboxItemProps["style"],
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetRadioItem
        void state.highlighted
        return undefined
      }) satisfies SysthemeMenubarRadioItemProps["style"],
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetSubTrigger
        void state.highlighted
        return undefined
      }) satisfies SysthemeMenubarSubTriggerProps["style"],
      ((state) => {
        // @ts-expect-error side is native-only and absent on ActionSheetSubContent
        void state.side
        return undefined
      }) satisfies SysthemeMenubarSubContentProps["style"],
      ((state) => {
        // @ts-expect-error transitionStatus is native-only and absent on ActionSheetSubContent
        void state.transitionStatus
        return undefined
      }) satisfies SysthemeMenubarContentProps["style"],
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
      const ctx: ResponsiveOverlayContextValue<typeof surface> = {
        state: {
          resolved:
            surface === "drawer"
              ? { surface: "drawer", edge: "bottom", swipeDirection: "down" }
              : { surface: "sheet", edge: "right" },
          surface,
          open: true,
          modal: true,
          payload: undefined,
          activeTriggerId: null,
          openedWithoutTrigger: false,
        },
        actions: {
          setOpen: () => true,
          close: () => true,
          onOpenChange: () => {},
          setTriggerElement: () => {},
        },
        meta: {
          triggerRef: { current: null },
          handle: undefined,
          resolveFinalFocus: () => true,
        },
      }

      const explicitTypeHtml = renderToString(
        <ResponsiveOverlayProvider value={ctx}>
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger type="submit">
              Submit Menu
            </SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>Go</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </ResponsiveOverlayProvider>,
      )
      expect(explicitTypeHtml).toContain('type="submit"')

      const defaultTypeHtml = renderToString(
        <ResponsiveOverlayProvider value={ctx}>
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>Default Menu</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>Go</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </ResponsiveOverlayProvider>,
      )
      expect(defaultTypeHtml).toContain('type="button"')
    }
  })

  it("reuses Wave 1A seams (useSlotRegistrationCounter, resetUncontrolledOpenOnNative, MenubarActionSheetBridge, ResponsiveAdaptedMenuRoot) with zero legacy ActionSheet portal plumbing", () => {
    const source = readFileSync(
      resolve(
        import.meta.dirname,
        "../../../registry/shadcn/ui/menus/systheme-menubar.tsx",
      ),
      "utf8",
    )
    expect(source).not.toContain("toBaseUIEvent")
    expect(source).not.toContain("ActionSheetPortalContextProvider")
    expect(source).not.toContain("onPortalTargetChange")
    expect(source).toContain('from "@/lib/react-utils"')
    expect(source).toContain("useSlotRegistrationCounter")
    expect(source).toContain("resetUncontrolledOpenOnNative: true")
    expect(source).toContain("MenubarActionSheetBridge")
    expect(source).toContain("ResponsiveAdaptedMenuRoot")
    expect(source).toContain("useOptionalDrilldownStore")
    expect(source).not.toContain("useDrilldownSelector")
  })

  it("passes SysthemeMenubarPortal children through on adapted surfaces and suppresses defaultOpen when disabled or on native menubar", () => {
    let observedOpen: boolean | undefined
    function OpenProbe() {
      observedOpen = useResponsiveMenu().state.open
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <SysthemeMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          defaultOpen
        >
          <OpenProbe />
        </SysthemeMenubar>
      </ResponsiveProvider>,
    )
    expect(observedOpen).toBe(false)

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          defaultOpen
          disabled
        >
          <OpenProbe />
        </SysthemeMenubar>
      </ResponsiveProvider>,
    )
    expect(observedOpen).toBe(false)

    const sheetCtx: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "right" },
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => true,
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    }
    expect(
      renderToString(
        <ResponsiveOverlayProvider value={sheetCtx}>
          <SysthemeMenubarPortal>
            <span data-testid="menubar-portal-child">Item</span>
          </SysthemeMenubarPortal>
        </ResponsiveOverlayProvider>,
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
        <SysthemeMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          render={(props) => {
            Object.assign(defaultHandlers, props)
            return <div {...props} />
          }}
        >
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>Save</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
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
        <SysthemeMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          onBlur={consumerBlur}
          onKeyDownCapture={consumerKeyDownCapture}
          onKeyUpCapture={consumerKeyUpCapture}
          render={(props) => {
            Object.assign(wrappedHandlers, props)
            return <div {...props} />
          }}
        >
          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarItem>Save</SysthemeMenubarItem>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>
        </SysthemeMenubar>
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
})
