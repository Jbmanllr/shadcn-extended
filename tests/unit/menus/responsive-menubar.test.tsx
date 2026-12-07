import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveMenubarDemo } from "../../../registry/base/examples/menus/responsive-menubar-demo"
import { Button } from "@/components/ui/button"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveMenubar,
  ResponsiveMenubarCheckboxItem,
  ResponsiveMenubarClose,
  ResponsiveMenubarContent,
  ResponsiveMenubarDescription,
  ResponsiveMenubarFooter,
  ResponsiveMenubarGroup,
  ResponsiveMenubarHeader,
  ResponsiveMenubarItem,
  ResponsiveMenubarLabel,
  ResponsiveMenubarMenu,
  ResponsiveMenubarMobileTrigger,
  ResponsiveMenubarPortal,
  ResponsiveMenubarRadioGroup,
  ResponsiveMenubarRadioItem,
  ResponsiveMenubarSeparator,
  ResponsiveMenubarShortcut,
  ResponsiveMenubarSub,
  ResponsiveMenubarSubContent,
  ResponsiveMenubarSubTrigger,
  ResponsiveMenubarTitle,
  ResponsiveMenubarTrigger,
  type ResponsiveMenubarCheckboxItemProps,
  type ResponsiveMenubarContentProps,
  type ResponsiveMenubarContentState,
  type ResponsiveMenubarItemProps,
  type ResponsiveMenubarItemState,
  type ResponsiveMenubarMobileTriggerProps,
  type ResponsiveMenubarProps,
  type ResponsiveMenubarRadioItemProps,
  type ResponsiveMenubarSelectableItemState,
  type ResponsiveMenubarSubContentProps,
  type ResponsiveMenubarSubContentState,
  type ResponsiveMenubarSubTriggerProps,
  type ResponsiveMenubarSubTriggerState,
  type ResponsiveMenubarTriggerProps,
} from "@/components/ui/responsive-menubar"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

describe("ResponsiveMenubar SSR", () => {
  it("renders deterministically on the server as menubar at default ssrBreakpoint (md) with all 21 parts", () => {
    const html = renderToString(
      <ResponsiveMenubar>
        <ResponsiveMenubarHeader>
          <ResponsiveMenubarTitle>Application Menu</ResponsiveMenubarTitle>
          <ResponsiveMenubarDescription>
            File, edit, and view commands.
          </ResponsiveMenubarDescription>
        </ResponsiveMenubarHeader>
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
          <ResponsiveMenubarPortal>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarGroup>
                <ResponsiveMenubarLabel>Document</ResponsiveMenubarLabel>
                <ResponsiveMenubarItem>
                  New Tab
                  <ResponsiveMenubarShortcut>⌘T</ResponsiveMenubarShortcut>
                </ResponsiveMenubarItem>
                <ResponsiveMenubarCheckboxItem defaultChecked>
                  Show Bookmarks
                </ResponsiveMenubarCheckboxItem>
              </ResponsiveMenubarGroup>
              <ResponsiveMenubarSeparator />
              <ResponsiveMenubarRadioGroup defaultValue="comfortable">
                <ResponsiveMenubarRadioItem value="comfortable">
                  Comfortable
                </ResponsiveMenubarRadioItem>
              </ResponsiveMenubarRadioGroup>
              <ResponsiveMenubarSub>
                <ResponsiveMenubarSubTrigger>Share</ResponsiveMenubarSubTrigger>
                <ResponsiveMenubarSubContent>
                  <ResponsiveMenubarItem>Email link</ResponsiveMenubarItem>
                </ResponsiveMenubarSubContent>
              </ResponsiveMenubarSub>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarPortal>
        </ResponsiveMenubarMenu>
        <ResponsiveMenubarFooter>
          <ResponsiveMenubarClose render={<Button variant="outline" />}>
            Close
          </ResponsiveMenubarClose>
        </ResponsiveMenubarFooter>
      </ResponsiveMenubar>,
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
      sm: { surface: "sheet", edge: "left" },
      lg: "menubar",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubar responsive={responsive} menuLabel="App Menu">
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="responsive-menubar"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    expect(drawerHtml).toContain("App Menu")
    expect(drawerHtml).not.toContain('role="menubar"')
    expect(drawerHtml).not.toContain('data-slot="menubar-trigger"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <ResponsiveMenubar responsive={responsive}>
          <ResponsiveMenubarMobileTrigger
            render={<Button variant="secondary" />}
          >
            Custom Menu
          </ResponsiveMenubarMobileTrigger>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Undo</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="responsive-menubar"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
    expect(sheetHtml).toContain('data-menubar-part="mobile-trigger"')
    expect(sheetHtml).toContain("Custom Menu")
    expect(sheetHtml).not.toContain('role="menubar"')

    const menubarHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveMenubar responsive={responsive}>
          <ResponsiveMenubarMobileTrigger>
            Should Hide On Menubar
          </ResponsiveMenubarMobileTrigger>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>View</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Reload</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )

    expect(menubarHtml).toContain('role="menubar"')
    expect(menubarHtml).toContain('data-surface="menubar"')
    expect(menubarHtml).toContain("View")
    expect(menubarHtml).not.toContain("Should Hide On Menubar")
    expect(menubarHtml).not.toContain('data-menubar-part="mobile-trigger"')
  })

  it("renders ResponsiveMenubarDemo deterministically on the server across breakpoints", () => {
    const mobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubarDemo />
      </ResponsiveProvider>,
    )
    expect(mobileHtml).toContain('data-surface="drawer"')
    expect(mobileHtml).toContain("Menu")
    expect(mobileHtml).toContain("Workspace Commands")
    expect(mobileHtml).toContain('aria-label="Quick actions"')

    const desktopHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveMenubarDemo />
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
        <ResponsiveMenubar
          disabled
          loopFocus={false}
          showCloseButton={false}
          menuLabel="App Menu"
        >
          <LoopFocusProbe />
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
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
        <ResponsiveMenubar menuLabel="   " aria-label="Workspace actions">
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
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
        <ResponsiveMenubar
          aria-label="Fallback Label"
          aria-labelledby="menubar-heading"
          loopFocus={false}
        >
          <LoopFocusProbe />
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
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
        <ResponsiveMenubarMenu disabled loopFocus={false}>
          <ResponsiveMenubarTrigger render={<div />}>
            Disabled Menu
          </ResponsiveMenubarTrigger>
        </ResponsiveMenubarMenu>
        <ResponsiveMenubarCheckboxItem render={<div />} defaultChecked>
          Custom Checkbox
        </ResponsiveMenubarCheckboxItem>
        <ResponsiveMenubarRadioGroup defaultValue="compact">
          <ResponsiveMenubarRadioItem render={<div />} value="compact">
            Custom Radio
          </ResponsiveMenubarRadioItem>
        </ResponsiveMenubarRadioGroup>
        <ResponsiveMenubarSub disabled loopFocus={false}>
          <ResponsiveMenubarSubTrigger render={<div />}>
            Disabled Sub
          </ResponsiveMenubarSubTrigger>
          <ResponsiveMenubarSubContent>
            <ResponsiveMenubarItem>Nested</ResponsiveMenubarItem>
          </ResponsiveMenubarSubContent>
          <ResponsiveMenubarItem>Direct Disabled Child</ResponsiveMenubarItem>
        </ResponsiveMenubarSub>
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
        <ResponsiveMenubarClose>Dismiss</ResponsiveMenubarClose>
      </ResponsiveOverlayProvider>,
    )
    expect(nativeCloseHtml).toBe("")
  })

  it("supports composable ResponsiveMenubarMobileTrigger variants (children, element render, non-native render, disabled cascade) and rejects removed overlayTrigger/sheetProps.showCloseButton", () => {
    const customChildrenHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubar disabled>
          <ResponsiveMenubarMobileTrigger>
            Open Workspace
          </ResponsiveMenubarMobileTrigger>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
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
          <ResponsiveMenubarMobileTrigger>
            Wrapped Workspace
          </ResponsiveMenubarMobileTrigger>
        </span>
      )
    }

    const wrappedTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubar>
          <WrappedTrigger />
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )
    expect(wrappedTriggerHtml).toContain('data-wrapped="true"')
    expect(wrappedTriggerHtml).toContain('data-menubar-custom-trigger=""')
    expect(wrappedTriggerHtml).toContain("Wrapped Workspace")
    expect(wrappedTriggerHtml).toContain('data-menubar-fallback=""')

    const nonNativeTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubar>
          <ResponsiveMenubarMobileTrigger
            nativeButton={false}
            render={<span data-custom-trigger="true" />}
          >
            Span Launcher
          </ResponsiveMenubarMobileTrigger>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )

    expect(nonNativeTriggerHtml).toMatch(
      /<span[^>]*data-custom-trigger="true"[^>]*role="button"/,
    )
    expect(nonNativeTriggerHtml).toContain("Span Launcher")

    // Type-level contract checks: removed props must fail typechecking.
    const removedOverlayTriggerCheck = () => (
      <ResponsiveMenubar
        // @ts-expect-error overlayTrigger was replaced by ResponsiveMenubarMobileTrigger
        overlayTrigger={<Button>Legacy</Button>}
      />
    )
    const removedSheetCloseButtonCheck = () => (
      <ResponsiveMenubar
        sheetProps={{
          // @ts-expect-error showCloseButton belongs on ResponsiveMenubar root, not sheetProps
          showCloseButton: false,
        }}
      />
    )
    expect(typeof removedOverlayTriggerCheck).toBe("function")
    expect(typeof removedSheetCloseButtonCheck).toBe("function")
  })

  it("derives ResponsiveMenubar, ResponsiveMenubarTrigger, and ResponsiveMenubarContent props from host Menubar primitives without leaking render onto adapted wrappers", () => {
    const nativeRootRenderHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          render={<nav data-custom-root="true" />}
        >
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger
              type="button"
              name="file-menu"
              value="file"
              form="menubar-form"
            >
              File
            </ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent
              sideOffset={() => 12}
              render={<section data-custom-content="true" />}
            >
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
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
        <ResponsiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          render={<nav data-custom-root="true" />}
          style={(state) => ({
            opacity: state.hasSubmenuOpen ? 1 : 0.9,
          })}
        >
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger
              type="button"
              name="file-menu"
              value="file"
              form="menubar-form"
            >
              File
            </ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent
              render={<section data-custom-content="true" />}
            >
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )

    expect(adaptedRootRenderHtml).toMatch(
      /<nav[^>]*data-custom-root="true"[^>]*data-slot="responsive-menubar"/,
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
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger
            type="button"
            name="file-menu"
            value="file"
            form="menubar-form"
            openOnHover
            delay={50}
            closeDelay={25}
          >
            File
          </ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent
            render={<section data-custom-content="true" />}
          >
            <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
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
      (() => "x") satisfies ResponsiveMenubarProps["className"],
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies ResponsiveMenubarMobileTriggerProps["className"],
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies ResponsiveMenubarTriggerProps["className"],
      // @ts-expect-error className must remain string where cn() is called
      (() => "x") satisfies ResponsiveMenubarContentProps["className"],
    ]
    expect(invalidClassNames).toHaveLength(4)
  })

  it("narrows cross-Surface render/style states to honest intersections and forwards Trigger type across Drawer and Sheet", () => {
    const validItemStyle: ResponsiveMenubarItemProps["style"] = (
      state: ResponsiveMenubarItemState,
    ) => ({ opacity: state.disabled ? 0.5 : 1 })
    const validCheckboxStyle: ResponsiveMenubarCheckboxItemProps["style"] = (
      state: ResponsiveMenubarSelectableItemState,
    ) => ({ opacity: state.checked && !state.disabled ? 1 : 0.7 })
    const validRadioRender: ResponsiveMenubarRadioItemProps["render"] = (
      props,
      state: ResponsiveMenubarSelectableItemState,
    ) => <div {...props} data-checked-flag={String(state.checked)} />
    const validSubTriggerStyle: ResponsiveMenubarSubTriggerProps["style"] = (
      state: ResponsiveMenubarSubTriggerState,
    ) => ({ opacity: state.open || !state.disabled ? 1 : 0.5 })
    const validSubContentStyle: ResponsiveMenubarSubContentProps["style"] = (
      state: ResponsiveMenubarSubContentState,
    ) => ({ opacity: state.open && state.nested ? 1 : 0.8 })
    const validContentRender: ResponsiveMenubarContentProps["render"] = (
      props,
      state: ResponsiveMenubarContentState,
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
      }) satisfies ResponsiveMenubarItemProps["style"],
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetCheckboxItem
        void state.highlighted
        return undefined
      }) satisfies ResponsiveMenubarCheckboxItemProps["style"],
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetRadioItem
        void state.highlighted
        return undefined
      }) satisfies ResponsiveMenubarRadioItemProps["style"],
      ((state) => {
        // @ts-expect-error highlighted is native-only and absent on ActionSheetSubTrigger
        void state.highlighted
        return undefined
      }) satisfies ResponsiveMenubarSubTriggerProps["style"],
      ((state) => {
        // @ts-expect-error side is native-only and absent on ActionSheetSubContent
        void state.side
        return undefined
      }) satisfies ResponsiveMenubarSubContentProps["style"],
      ((state) => {
        // @ts-expect-error transitionStatus is native-only and absent on ActionSheetSubContent
        void state.transitionStatus
        return undefined
      }) satisfies ResponsiveMenubarContentProps["style"],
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
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger type="submit">
              Submit Menu
            </ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Go</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveOverlayProvider>,
      )
      expect(explicitTypeHtml).toContain('type="submit"')

      const defaultTypeHtml = renderToString(
        <ResponsiveOverlayProvider value={ctx}>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>Default Menu</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Go</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveOverlayProvider>,
      )
      expect(defaultTypeHtml).toContain('type="button"')
    }
  })

  it("reuses Wave 1A seams (useSlotRegistrationCounter, resetUncontrolledOpenOnNative, MenubarActionSheetBridge, ResponsiveAdaptedMenuRoot) with zero legacy ActionSheet portal plumbing", () => {
    const source = readFileSync(
      resolve(
        import.meta.dirname,
        "../../../registry/base/ui/menus/responsive-menubar.tsx",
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

  it("passes ResponsiveMenubarPortal children through on adapted surfaces and suppresses defaultOpen when disabled or on native menubar", () => {
    let observedOpen: boolean | undefined
    function OpenProbe() {
      observedOpen = useResponsiveMenu().state.open
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          defaultOpen
        >
          <OpenProbe />
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )
    expect(observedOpen).toBe(false)

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          defaultOpen
          disabled
        >
          <OpenProbe />
        </ResponsiveMenubar>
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
          <ResponsiveMenubarPortal>
            <span data-testid="menubar-portal-child">Item</span>
          </ResponsiveMenubarPortal>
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
        <ResponsiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          render={(props) => {
            Object.assign(defaultHandlers, props)
            return <div {...props} />
          }}
        >
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Save</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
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
        <ResponsiveMenubar
          responsive={{ base: "drawer", lg: "menubar" }}
          onBlur={consumerBlur}
          onKeyDownCapture={consumerKeyDownCapture}
          onKeyUpCapture={consumerKeyUpCapture}
          render={(props) => {
            Object.assign(wrappedHandlers, props)
            return <div {...props} />
          }}
        >
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Save</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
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
