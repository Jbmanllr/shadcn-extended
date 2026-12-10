import type { Breakpoint } from "@/lib/responsive-config"

import {
  BUILDER_BREAKPOINTS,
  componentSupportsBreadcrumbTrail,
  componentSupportsDrilldown,
  componentSupportsOverlayContent,
  configSupportsOverlayContent,
  configUsesBreadcrumbCollapse,
  configUsesDrilldown,
  configUsesOverlay,
  configUsesSelection,
  configUsesStagedValue,
  edgeToSwipeDirection,
  resolveOverlayContent,
  type AdaptiveBuilderConfig,
  type BuilderComponentId,
  type BuilderMenuSubMode,
  type BuilderNavMode,
  type BuilderOverlayContentId,
  type BuilderSlotAssignment,
} from "./adaptive-builder-model"

interface CodegenFlags {
  readonly syncOverlay: boolean
  readonly overlayContent: BuilderOverlayContentId
  readonly useDrilldownFlow: boolean
  readonly useStagedFlow: boolean
  readonly menuSubMode: BuilderMenuSubMode
  readonly navMode: BuilderNavMode
}

function getOverlayBodyExpr(
  component: BuilderComponentId,
  flags: CodegenFlags,
): string | null {
  if (!componentSupportsOverlayContent(component)) {
    return null
  }
  const { overlayContent, useDrilldownFlow, menuSubMode, navMode } = flags
  switch (overlayContent) {
    case "form":
      return null
    case "drilldown":
      return useDrilldownFlow && componentSupportsDrilldown(component)
        ? "{drilldownContent}"
        : null
    case "menu-list":
      return menuSubMode === "drilldown" &&
        componentSupportsDrilldown(component)
        ? `<MenuList subMode="drilldown" drilldown={drilldown}${flags.syncOverlay ? " onClose={overlay.close}" : ""}>{menuItems}</MenuList>`
        : `<MenuList subMode="${menuSubMode}"${flags.syncOverlay ? " onClose={overlay.close}" : ""}>{menuItems}</MenuList>`
    case "nav-list":
      return navMode === "drilldown" && componentSupportsDrilldown(component)
        ? `<NavList mode="drilldown" drilldown={drilldown}${flags.syncOverlay ? " onNavigate={overlay.close}" : ""}>{navItems}</NavList>`
        : `<NavList mode="${navMode}"${flags.syncOverlay ? " onNavigate={overlay.close}" : ""}>{navItems}</NavList>`
    case "command-panel":
      return "{commandPalette}"
    case "calendar":
      return `{calendarContent}`
    case "calendar-range":
      return `{calendarRangeContent}`
    case "time-picker":
      return `{timePickerPanel}`
    case "time-range-picker":
      return `{timeRangePickerPanel}`
    case "date-time-picker":
      return `{dateTimePickerPanel}`
    case "faceted-filter":
      return `{facetedFilterInline}`
    case "combobox-inline":
      return `{comboboxInline}`
    case "bulk-actions":
      return `{bulkActionsContent}`
    case "breadcrumb-trail":
      return `<MenuList${flags.syncOverlay ? " onClose={overlay.close}" : ""}>{collapsedItems}</MenuList>`
  }
}

function renderBreadcrumbTrailOverlayJsx(
  assignment: BuilderSlotAssignment,
  indent: string,
  flags: CodegenFlags,
): string {
  const i1 = `${indent}  `
  const i2 = `${indent}    `
  const i3 = `${indent}      `
  const { syncOverlay } = flags
  const rootSpread = syncOverlay ? " {...overlay.root}" : ""
  const triggerSpread = syncOverlay ? " {...overlay.trigger}" : ""
  const contentSpread = syncOverlay ? " {...overlay.content}" : ""
  const ellipsisBtnRender =
    'render={<button type="button" aria-label="Show collapsed breadcrumbs" />}'
  const menuListExpr = `<MenuList${syncOverlay ? " onClose={overlay.close}" : ""}>{collapsedItems}</MenuList>`

  switch (assignment.component) {
    case "drawer": {
      const dir = edgeToSwipeDirection(assignment.edge ?? "bottom")
      const handleProp = assignment.showSwipeHandle ? " showSwipeHandle" : ""
      return [
        `renderBreadcrumbTrail(`,
        `${i1}<Drawer${rootSpread} swipeDirection="${dir}"${handleProp}>`,
        `${i2}<DrawerTrigger${triggerSpread} ${ellipsisBtnRender}>`,
        `${i3}<BreadcrumbEllipsis />`,
        `${i2}</DrawerTrigger>`,
        `${i2}<DrawerContent${contentSpread}>`,
        `${i3}<DrawerHeader>`,
        `${i3}  <DrawerTitle>Navigate to</DrawerTitle>`,
        `${i3}  <DrawerDescription>Choose a collapsed breadcrumb level.</DrawerDescription>`,
        `${i3}</DrawerHeader>`,
        `${i3}<div className="px-4 pb-4">${menuListExpr}</div>`,
        `${i2}</DrawerContent>`,
        `${i1}</Drawer>`,
        `${indent})`,
      ].join("\n")
    }
    case "drawer-keyboard-shell": {
      const edge = assignment.edge ?? "bottom"
      const dir = edgeToSwipeDirection(edge)
      const handleProp = assignment.showSwipeHandle ? " showSwipeHandle" : ""
      return [
        `renderBreadcrumbTrail(`,
        `${i1}<Drawer${rootSpread} swipeDirection="${dir}"${handleProp}>`,
        `${i2}<DrawerTrigger${triggerSpread} ${ellipsisBtnRender}>`,
        `${i3}<BreadcrumbEllipsis />`,
        `${i2}</DrawerTrigger>`,
        `${i2}<DrawerKeyboardShell${contentSpread} edge="${edge}">`,
        `${i3}<DrawerHeader>`,
        `${i3}  <DrawerTitle>Navigate to</DrawerTitle>`,
        `${i3}  <DrawerDescription>Choose a collapsed breadcrumb level.</DrawerDescription>`,
        `${i3}</DrawerHeader>`,
        `${i3}<DrawerKeyboardShellBody>${menuListExpr}</DrawerKeyboardShellBody>`,
        `${i2}</DrawerKeyboardShell>`,
        `${i1}</Drawer>`,
        `${indent})`,
      ].join("\n")
    }
    case "sheet": {
      const side = assignment.edge ?? "right"
      const closeProp =
        assignment.showCloseButton === false ? " showCloseButton={false}" : ""
      return [
        `renderBreadcrumbTrail(`,
        `${i1}<Sheet${rootSpread}>`,
        `${i2}<SheetTrigger${triggerSpread} ${ellipsisBtnRender}>`,
        `${i3}<BreadcrumbEllipsis />`,
        `${i2}</SheetTrigger>`,
        `${i2}<SheetContent${contentSpread} side="${side}"${closeProp}>`,
        `${i3}<SheetHeader>`,
        `${i3}  <SheetTitle>Navigate to</SheetTitle>`,
        `${i3}  <SheetDescription>Choose a collapsed breadcrumb level.</SheetDescription>`,
        `${i3}</SheetHeader>`,
        `${i3}<div className="px-4 pb-4">${menuListExpr}</div>`,
        `${i2}</SheetContent>`,
        `${i1}</Sheet>`,
        `${indent})`,
      ].join("\n")
    }
    case "dialog": {
      const closeProp =
        assignment.showCloseButton === false ? " showCloseButton={false}" : ""
      return [
        `renderBreadcrumbTrail(`,
        `${i1}<Dialog${rootSpread}>`,
        `${i2}<DialogTrigger${triggerSpread} ${ellipsisBtnRender}>`,
        `${i3}<BreadcrumbEllipsis />`,
        `${i2}</DialogTrigger>`,
        `${i2}<DialogContent${contentSpread}${closeProp}>`,
        `${i3}<DialogHeader>`,
        `${i3}  <DialogTitle>Navigate to</DialogTitle>`,
        `${i3}  <DialogDescription>Choose a collapsed breadcrumb level.</DialogDescription>`,
        `${i3}</DialogHeader>`,
        `${i3}${menuListExpr}`,
        `${i2}</DialogContent>`,
        `${i1}</Dialog>`,
        `${indent})`,
      ].join("\n")
    }
    case "popover": {
      const side = assignment.edge ?? "bottom"
      const align = assignment.align ?? "start"
      return [
        `renderBreadcrumbTrail(`,
        `${i1}<Popover${rootSpread}>`,
        `${i2}<PopoverTrigger${triggerSpread} ${ellipsisBtnRender}>`,
        `${i3}<BreadcrumbEllipsis />`,
        `${i2}</PopoverTrigger>`,
        `${i2}<PopoverContent${contentSpread} side="${side}" align="${align}">`,
        `${i3}<PopoverHeader>`,
        `${i3}  <PopoverTitle>Navigate to</PopoverTitle>`,
        `${i3}  <PopoverDescription>Choose a collapsed breadcrumb level.</PopoverDescription>`,
        `${i3}</PopoverHeader>`,
        `${i3}${menuListExpr}`,
        `${i2}</PopoverContent>`,
        `${i1}</Popover>`,
        `${indent})`,
      ].join("\n")
    }
    case "dropdown-menu":
      return [
        `renderBreadcrumbTrail(`,
        `${i1}<DropdownMenu${rootSpread}>`,
        `${i2}<DropdownMenuTrigger${triggerSpread} ${ellipsisBtnRender}>`,
        `${i3}<BreadcrumbEllipsis />`,
        `${i2}</DropdownMenuTrigger>`,
        `${i2}<DropdownMenuContent${contentSpread} align="start">`,
        `${i3}{collapsedItems}`,
        `${i2}</DropdownMenuContent>`,
        `${i1}</DropdownMenu>`,
        `${indent})`,
      ].join("\n")
    default:
      return "renderBreadcrumbTrail()"
  }
}

function renderOverlayFooterActions(
  flags: CodegenFlags,
  closeControl: string | null,
  indent: string,
  buttonSize?: string,
): string[] {
  const sizeAttr = buttonSize !== undefined ? ` size="${buttonSize}"` : ""
  if (flags.useStagedFlow) {
    return [
      `${indent}<Button variant="outline"${sizeAttr} onClick={() => { staged.discard()${flags.syncOverlay ? "; overlay.close()" : ""} }}>Cancel</Button>`,
      `${indent}<Button${sizeAttr} onClick={() => { staged.commit()${flags.syncOverlay ? "; overlay.close()" : ""} }}>Apply</Button>`,
    ]
  }
  return [
    ...(closeControl !== null ? [`${indent}${closeControl}`] : []),
    `${indent}<Button${sizeAttr}>Save</Button>`,
  ]
}

function renderComponentBranchJsx(
  assignment: BuilderSlotAssignment,
  indent: string,
  flags: CodegenFlags,
): string {
  const i1 = `${indent}  `
  const i2 = `${indent}    `
  const { syncOverlay, useDrilldownFlow, useStagedFlow } = flags
  if (
    flags.overlayContent === "breadcrumb-trail" &&
    componentSupportsBreadcrumbTrail(assignment.component)
  ) {
    return renderBreadcrumbTrailOverlayJsx(assignment, indent, flags)
  }
  const bindDrilldown =
    useDrilldownFlow && componentSupportsDrilldown(assignment.component)
  const overlayRef = useStagedFlow && syncOverlay ? "stagedOverlay" : "overlay"
  const rootSpread = bindDrilldown
    ? syncOverlay
      ? ` {...drilldown.bindOverlay(${overlayRef}.root)}`
      : " {...drilldown.bindOverlay({})}"
    : syncOverlay
      ? ` {...${overlayRef}.root}`
      : ""
  const triggerSpread = syncOverlay ? ` {...${overlayRef}.trigger}` : ""
  const contentSpread = syncOverlay ? ` {...${overlayRef}.content}` : ""
  const hoverCardContentSpread = syncOverlay
    ? ` {...${overlayRef}.hoverCardContent}`
    : ""
  const bodyExpr = getOverlayBodyExpr(assignment.component, flags)

  switch (assignment.component) {
    case "drawer": {
      const dir = edgeToSwipeDirection(assignment.edge ?? "bottom")
      const handleProp = assignment.showSwipeHandle ? " showSwipeHandle" : ""
      const showCloseButton = assignment.showCloseButton === true
      const showFooterClose = assignment.showFooterClose ?? true
      const footerActions = renderOverlayFooterActions(
        flags,
        showFooterClose
          ? '<DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>'
          : null,
        `${i2}  `,
      )
      return [
        `<Drawer${rootSpread} swipeDirection="${dir}"${handleProp}>`,
        `${i1}<DrawerTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Edit profile`,
        `${i1}</DrawerTrigger>`,
        `${i1}<DrawerContent${contentSpread}>`,
        ...(showCloseButton
          ? [
              `${i2}<DrawerClose render={<Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" />}><XIcon /><span className="sr-only">Close</span></DrawerClose>`,
            ]
          : []),
        `${i2}<DrawerHeader>`,
        `${i2}  <DrawerTitle>Edit profile</DrawerTitle>`,
        `${i2}  <DrawerDescription>Changes sync across breakpoints.</DrawerDescription>`,
        `${i2}</DrawerHeader>`,
        ...(bodyExpr !== null
          ? [`${i2}<div className="px-4">${bodyExpr}</div>`]
          : []),
        `${i2}<DrawerFooter>`,
        ...footerActions,
        `${i2}</DrawerFooter>`,
        `${i1}</DrawerContent>`,
        `${indent}</Drawer>`,
      ].join("\n")
    }

    case "drawer-keyboard-shell": {
      const edge = assignment.edge ?? "bottom"
      const dir = edgeToSwipeDirection(edge)
      const handleProp = assignment.showSwipeHandle ? " showSwipeHandle" : ""
      const showCloseButton = assignment.showCloseButton === true
      const showFooterClose = assignment.showFooterClose ?? true
      const footerActions = renderOverlayFooterActions(
        flags,
        showFooterClose
          ? '<DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>'
          : null,
        `${i2}  `,
      )
      return [
        `<Drawer${rootSpread} swipeDirection="${dir}"${handleProp}>`,
        `${i1}<DrawerTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Open keyboard drawer`,
        `${i1}</DrawerTrigger>`,
        `${i1}<DrawerKeyboardShell${contentSpread} edge="${edge}">`,
        ...(showCloseButton
          ? [
              `${i2}<DrawerClose render={<Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" />}><XIcon /><span className="sr-only">Close</span></DrawerClose>`,
            ]
          : []),
        `${i2}<DrawerHeader>`,
        `${i2}  <DrawerTitle>Quick input</DrawerTitle>`,
        `${i2}  <DrawerDescription>Virtual-keyboard safe drawer shell.</DrawerDescription>`,
        `${i2}</DrawerHeader>`,
        `${i2}<DrawerKeyboardShellBody>`,
        `${i2}  ${bodyExpr ?? "<p>Keyboard-safe form fields</p>"}`,
        `${i2}</DrawerKeyboardShellBody>`,
        `${i2}<DrawerFooter>`,
        ...footerActions,
        `${i2}</DrawerFooter>`,
        `${i1}</DrawerKeyboardShell>`,
        `${indent}</Drawer>`,
      ].join("\n")
    }

    case "sheet": {
      const side = assignment.edge ?? "right"
      const closeProp =
        assignment.showCloseButton === false ? " showCloseButton={false}" : ""
      const showFooterClose = assignment.showFooterClose ?? true
      const footerActions = renderOverlayFooterActions(
        flags,
        showFooterClose
          ? '<SheetClose render={<Button variant="outline" />}>Close</SheetClose>'
          : null,
        `${i2}  `,
      )
      return [
        `<Sheet${rootSpread}>`,
        `${i1}<SheetTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Edit profile`,
        `${i1}</SheetTrigger>`,
        `${i1}<SheetContent${contentSpread} side="${side}"${closeProp}>`,
        `${i2}<SheetHeader>`,
        `${i2}  <SheetTitle>Edit profile</SheetTitle>`,
        `${i2}  <SheetDescription>Changes sync across breakpoints.</SheetDescription>`,
        `${i2}</SheetHeader>`,
        ...(bodyExpr !== null
          ? [`${i2}<div className="px-4">${bodyExpr}</div>`]
          : []),
        `${i2}<SheetFooter>`,
        ...footerActions,
        `${i2}</SheetFooter>`,
        `${i1}</SheetContent>`,
        `${indent}</Sheet>`,
      ].join("\n")
    }

    case "dialog": {
      const closeProp =
        assignment.showCloseButton === false ? " showCloseButton={false}" : ""
      const footerCloseProp =
        !useStagedFlow && (assignment.showFooterClose ?? true)
          ? " showCloseButton"
          : ""
      const footerLines = useStagedFlow
        ? renderOverlayFooterActions(flags, null, `${i2}  `)
        : [`${i2}  <Button>Save</Button>`]
      return [
        `<Dialog${rootSpread}>`,
        `${i1}<DialogTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Edit profile`,
        `${i1}</DialogTrigger>`,
        `${i1}<DialogContent${contentSpread}${closeProp}>`,
        `${i2}<DialogHeader>`,
        `${i2}  <DialogTitle>Edit profile</DialogTitle>`,
        `${i2}  <DialogDescription>Changes sync across breakpoints.</DialogDescription>`,
        `${i2}</DialogHeader>`,
        ...(bodyExpr !== null ? [`${i2}${bodyExpr}`] : []),
        `${i2}<DialogFooter${footerCloseProp}>`,
        ...footerLines,
        `${i2}</DialogFooter>`,
        `${i1}</DialogContent>`,
        `${indent}</Dialog>`,
      ].join("\n")
    }

    case "popover": {
      const side = assignment.edge ?? "bottom"
      const align = assignment.align ?? "start"
      const showFooterClose =
        syncOverlay && (assignment.showFooterClose ?? true)
      const footerActions = renderOverlayFooterActions(
        flags,
        showFooterClose
          ? `<Button variant="outline" size="sm" onClick={${overlayRef}.close}>Close</Button>`
          : null,
        `${i2}  `,
        "sm",
      )
      return [
        `<Popover${rootSpread}>`,
        `${i1}<PopoverTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Quick settings`,
        `${i1}</PopoverTrigger>`,
        `${i1}<PopoverContent${contentSpread} side="${side}" align="${align}">`,
        `${i2}<PopoverHeader>`,
        `${i2}  <PopoverTitle>Quick settings</PopoverTitle>`,
        `${i2}  <PopoverDescription>Anchored to the trigger.</PopoverDescription>`,
        `${i2}</PopoverHeader>`,
        ...(bodyExpr !== null ? [`${i2}${bodyExpr}`] : []),
        `${i2}<div className="mt-3 flex justify-end gap-2 border-t pt-3">`,
        ...footerActions,
        `${i2}</div>`,
        `${i1}</PopoverContent>`,
        `${indent}</Popover>`,
      ].join("\n")
    }

    case "hover-card": {
      const side = assignment.edge ?? "bottom"
      const align = assignment.align ?? "start"
      return [
        `<HoverCard${rootSpread}>`,
        `${i1}<HoverCardTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Preview project`,
        `${i1}</HoverCardTrigger>`,
        `${i1}<HoverCardContent${hoverCardContentSpread} side="${side}" align="${align}">`,
        ...(bodyExpr !== null
          ? [`${i2}${bodyExpr}`]
          : [
              `${i2}<p className="text-sm font-medium">Systheme Studio</p>`,
              `${i2}<p className="text-xs text-muted-foreground">Hover preview synced across breakpoints.</p>`,
            ]),
        `${i1}</HoverCardContent>`,
        `${indent}</HoverCard>`,
      ].join("\n")
    }

    case "alert-dialog":
      return [
        `<AlertDialog${rootSpread}>`,
        `${i1}<AlertDialogTrigger${triggerSpread} render={<Button variant="destructive" />}>`,
        `${i2}Delete project`,
        `${i1}</AlertDialogTrigger>`,
        `${i1}<AlertDialogContent${contentSpread}>`,
        `${i2}<AlertDialogHeader>`,
        `${i2}  <AlertDialogTitle>Delete project?</AlertDialogTitle>`,
        `${i2}  <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>`,
        `${i2}</AlertDialogHeader>`,
        `${i2}<AlertDialogFooter>`,
        `${i2}  <AlertDialogCancel>Cancel</AlertDialogCancel>`,
        `${i2}  <AlertDialogAction>Delete</AlertDialogAction>`,
        `${i2}</AlertDialogFooter>`,
        `${i1}</AlertDialogContent>`,
        `${indent}</AlertDialog>`,
      ].join("\n")

    case "alert-drawer": {
      const edge = assignment.edge ?? "bottom"
      return [
        `<AlertDrawer${rootSpread} edge="${edge}">`,
        `${i1}<AlertDrawerTrigger${triggerSpread} render={<Button variant="destructive" />}>`,
        `${i2}Delete project`,
        `${i1}</AlertDrawerTrigger>`,
        `${i1}<AlertDrawerContent${contentSpread} edge="${edge}">`,
        `${i2}<AlertDrawerHeader>`,
        `${i2}  <AlertDrawerTitle>Delete project?</AlertDrawerTitle>`,
        `${i2}  <AlertDrawerDescription>This action cannot be undone.</AlertDrawerDescription>`,
        `${i2}</AlertDrawerHeader>`,
        `${i2}<AlertDrawerFooter>`,
        `${i2}  <AlertDrawerCancel>Cancel</AlertDrawerCancel>`,
        `${i2}  <AlertDrawerAction>Delete</AlertDrawerAction>`,
        `${i2}</AlertDrawerFooter>`,
        `${i1}</AlertDrawerContent>`,
        `${indent}</AlertDrawer>`,
      ].join("\n")
    }

    case "dropdown-menu":
      return [
        `<DropdownMenu${syncOverlay ? ` {...${overlayRef}.root}` : ""}>`,
        `${i1}<DropdownMenuTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Document actions`,
        `${i1}</DropdownMenuTrigger>`,
        `${i1}<DropdownMenuContent${contentSpread} align="start" className="w-56">`,
        `${i2}{menuItems}`,
        `${i1}</DropdownMenuContent>`,
        `${indent}</DropdownMenu>`,
      ].join("\n")

    case "context-menu":
      return [
        `<ContextMenu>`,
        `${i1}<ContextMenuTrigger>`,
        `${i2}<div className="flex h-28 w-64 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Right-click here</div>`,
        `${i1}</ContextMenuTrigger>`,
        `${i1}<ContextMenuContent className="w-56">`,
        `${i2}{menuItems}`,
        `${i1}</ContextMenuContent>`,
        `${indent}</ContextMenu>`,
      ].join("\n")

    case "menubar":
      return [
        `<Menubar>`,
        `${i1}<MenubarMenu>`,
        `${i2}<MenubarTrigger>File</MenubarTrigger>`,
        `${i2}<MenubarContent>{menuItems}</MenubarContent>`,
        `${i1}</MenubarMenu>`,
        `${i1}<MenubarMenu>`,
        `${i2}<MenubarTrigger>Edit</MenubarTrigger>`,
        `${i2}<MenubarContent><MenuItem>Undo</MenuItem><MenuItem>Redo</MenuItem></MenubarContent>`,
        `${i1}</MenubarMenu>`,
        `${i1}<MenubarMenu>`,
        `${i2}<MenubarTrigger>View</MenubarTrigger>`,
        `${i2}<MenubarContent><MenuItem>Zoom in</MenuItem><MenuItem>Reset zoom</MenuItem></MenubarContent>`,
        `${i1}</MenubarMenu>`,
        `${indent}</Menubar>`,
      ].join("\n")

    case "navigation-menu":
      return [
        `<NavigationMenu aria-label="Workspace navigation">`,
        `${i1}<NavigationMenuList>{navItems}</NavigationMenuList>`,
        `${indent}</NavigationMenu>`,
      ].join("\n")

    case "breadcrumb":
      return "renderBreadcrumbTrail()"

    case "action-bar": {
      const position = assignment.actionBarPosition ?? "bottom"
      const anchor = assignment.actionBarAnchor ?? "center"
      return [
        `<ActionBar open={selectedCount > 0} onOpenChange={(open) => { if (!open) clearSelection() }} position="${position}" anchor="${anchor}">`,
        `${i1}<ActionBarContent aria-label="Selection actions">`,
        `${i2}<ActionBarCount count={selectedCount}>{selectedCount} selected</ActionBarCount>`,
        `${i2}<ActionBarSeparator />`,
        `${i2}<ActionBarGroup>`,
        `${i2}  <ActionBarAction onClick={() => runBulkAction("Archived")}>Archive</ActionBarAction>`,
        `${i2}  <ActionBarAction onClick={() => runBulkAction("Deleted")}>Delete</ActionBarAction>`,
        `${i2}</ActionBarGroup>`,
        `${i2}<ActionBarSeparator />`,
        `${i2}<ActionBarClear />`,
        `${i1}</ActionBarContent>`,
        `${indent}</ActionBar>`,
      ].join("\n")
    }

    case "navbar":
      return [
        `<NavbarProvider container={scrollContainerRef} edge="top" behavior="retractable" chrome="pill">`,
        `${i1}<NavbarLayout>`,
        `${i2}<Navbar aria-label="Studio preview navbar">`,
        `${i2}  <NavbarContent>`,
        `${i2}    <NavbarBrand>Systheme</NavbarBrand>`,
        `${i2}    <NavbarNav><NavbarList><NavbarItem><NavbarLink active href="#overview"><NavbarLabel>Overview</NavbarLabel></NavbarLink></NavbarItem></NavbarList></NavbarNav>`,
        `${i2}  </NavbarContent>`,
        `${i2}</Navbar>`,
        `${i2}<NavbarInset>Scrollable page content</NavbarInset>`,
        `${i1}</NavbarLayout>`,
        `${indent}</NavbarProvider>`,
      ].join("\n")

    case "scroll-progress": {
      const edge = assignment.edge ?? "top"
      return [
        `<ScrollProgress container={scrollContainerRef}>`,
        `${i1}<ScrollProgressBar edge="${edge}" position="sticky" size="sm" aria-label="Reading progress" />`,
        `${i1}<ScrollProgressRing size="sm" aria-label="Reading ring"><ScrollProgressValue /></ScrollProgressRing>`,
        `${i1}<div ref={scrollContainerRef} className="h-48 overflow-y-auto">Scrollable chapters</div>`,
        `${indent}</ScrollProgress>`,
      ].join("\n")
    }

    case "combobox":
      return [
        `<Combobox items={FRAMEWORK_OPTIONS} value={framework} onValueChange={setFramework}>`,
        `${i1}<ComboboxInput placeholder="Search frameworks..." className="w-64" />`,
        `${i1}<ComboboxContent>`,
        `${i2}<ComboboxEmpty>No framework found.</ComboboxEmpty>`,
        `${i2}<ComboboxList>{(item) => <ComboboxItem key={item} value={item}>{item}</ComboboxItem>}</ComboboxList>`,
        `${i1}</ComboboxContent>`,
        `${indent}</Combobox>`,
      ].join("\n")

    case "select":
      return [
        `<Select value={framework ?? "React Router"} onValueChange={(next) => setFramework(next)}>`,
        `${i1}<SelectTrigger className="w-56"><SelectValue placeholder="Choose framework" /></SelectTrigger>`,
        `${i1}<SelectContent>`,
        `${i2}<SelectItem value="React Router">React Router</SelectItem>`,
        `${i2}<SelectItem value="Next.js">Next.js</SelectItem>`,
        `${i2}<SelectItem value="TanStack Start">TanStack Start</SelectItem>`,
        `${i1}</SelectContent>`,
        `${indent}</Select>`,
      ].join("\n")

    case "calendar":
      return `<Calendar mode="single" selected={date} onSelect={setDate} className="rounded-lg border" />`

    case "time-picker":
      return [
        `<TimePicker value={time} onValueChange={setTime} hourCycle={12} minuteStep={5}>`,
        `${i1}<TimePickerTrigger className="w-44"><TimePickerValue placeholder="Pick time" /></TimePickerTrigger>`,
        `${i1}<TimePickerContent align="start">`,
        `${i2}<TimePickerHeader><TimePickerTitle>Meeting time</TimePickerTitle></TimePickerHeader>`,
        `${i2}<TimePickerColumns />`,
        `${i2}<TimePickerFooter visibility="always"><TimePickerNow className="me-auto" /></TimePickerFooter>`,
        `${i1}</TimePickerContent>`,
        `${indent}</TimePicker>`,
      ].join("\n")

    case "time-range-picker":
      return [
        `<TimeRangePicker value={timeRange} onValueChange={setTimeRange} min="08:00" max="18:00" minuteStep={15}>`,
        `${i1}<TimeRangePickerTrigger className="w-56"><TimeRangePickerValue placeholder="Pick range" /></TimeRangePickerTrigger>`,
        `${i1}<TimeRangePickerContent align="start">`,
        `${i2}<TimeRangePickerHeader><TimeRangePickerTitle>Focus block</TimeRangePickerTitle></TimeRangePickerHeader>`,
        `${i2}<TimeRangePickerSlots className="grid-cols-4" />`,
        `${i2}<TimeRangePickerFooter visibility="always"><TimeRangePickerDuration /></TimeRangePickerFooter>`,
        `${i1}</TimeRangePickerContent>`,
        `${indent}</TimeRangePicker>`,
      ].join("\n")

    case "date-time-picker":
      return [
        `<DateTimePicker value={dateTime} onValueChange={setDateTime} timeZone="America/New_York" minuteStep={15}>`,
        `${i1}<DateTimePickerTrigger className="w-60"><DateTimePickerValue placeholder="Pick date & time" /></DateTimePickerTrigger>`,
        `${i1}<DateTimePickerContent align="start">`,
        `${i2}<div className="flex flex-col sm:flex-row">`,
        `${i2}  <DateTimePickerCalendar />`,
        `${i2}  <DateTimePickerTimeColumns />`,
        `${i2}</div>`,
        `${i2}<DateTimePickerFooter visibility="always"><DateTimePickerNow className="me-auto" /></DateTimePickerFooter>`,
        `${i1}</DateTimePickerContent>`,
        `${indent}</DateTimePicker>`,
      ].join("\n")

    case "faceted-filter":
      return [
        `<FacetedFilter title="Status" items={FACET_ITEMS} value={selectedFacets} onValueChange={setSelectedFacets}>`,
        `${i1}<FacetedFilterTrigger />`,
        `${i1}<FacetedFilterContent className="w-64">`,
        `${i2}<FacetedFilterInput placeholder="Filter status..." />`,
        `${i2}<FacetedFilterSelectAll />`,
        `${i2}<FacetedFilterList>{(item) => <FacetedFilterItem key={item.value} value={item.value} count={item.count}>{item.label}</FacetedFilterItem>}</FacetedFilterList>`,
        `${i2}<FacetedFilterEmpty>No matching status.</FacetedFilterEmpty>`,
        `${i2}<FacetedFilterFooter><FacetedFilterClear /></FacetedFilterFooter>`,
        `${i1}</FacetedFilterContent>`,
        `${indent}</FacetedFilter>`,
      ].join("\n")

    case "accordion":
      return [
        `<Accordion {...section.accordion}>`,
        `${i1}<AccordionItem value="overview">`,
        `${i2}<AccordionTrigger>Overview</AccordionTrigger>`,
        `${i2}<AccordionContent>Project summary and status.</AccordionContent>`,
        `${i1}</AccordionItem>`,
        `${i1}<AccordionItem value="members">`,
        `${i2}<AccordionTrigger>Members</AccordionTrigger>`,
        `${i2}<AccordionContent>Active collaborators and roles.</AccordionContent>`,
        `${i1}</AccordionItem>`,
        `${indent}</Accordion>`,
      ].join("\n")

    case "tabs": {
      const orientationProp =
        assignment.orientation === "vertical" ? ' orientation="vertical"' : ""
      return [
        `<Tabs {...section.tabs}${orientationProp}>`,
        `${i1}<TabsList>`,
        `${i2}<TabsTrigger value="overview">Overview</TabsTrigger>`,
        `${i2}<TabsTrigger value="members">Members</TabsTrigger>`,
        `${i1}</TabsList>`,
        `${i1}<TabsContent value="overview">Project summary and status.</TabsContent>`,
        `${i1}<TabsContent value="members">Active collaborators and roles.</TabsContent>`,
        `${indent}</Tabs>`,
      ].join("\n")
    }

    case "card-list":
      return [
        `<div className="grid gap-3">`,
        `${i1}<Card size="sm">`,
        `${i2}<CardHeader>`,
        `${i2}  <CardTitle>Design System</CardTitle>`,
        `${i2}  <CardDescription>3 active milestones</CardDescription>`,
        `${i2}</CardHeader>`,
        `${i2}<CardFooter>Updated 2m ago</CardFooter>`,
        `${i1}</Card>`,
        `${indent}</div>`,
      ].join("\n")

    case "data-table":
      return [
        `<div className="overflow-x-auto rounded-lg border">`,
        `${i1}<table className="w-full text-left text-sm">`,
        `${i2}<thead>`,
        `${i2}  <tr className="border-b bg-muted/40">`,
        `${i2}    <th className="px-3 py-2 font-medium">Project</th>`,
        `${i2}    <th className="px-3 py-2 font-medium">Status</th>`,
        `${i2}  </tr>`,
        `${i2}</thead>`,
        `${i2}<tbody>`,
        `${i2}  <tr>`,
        `${i2}    <td className="px-3 py-2">Design System</td>`,
        `${i2}    <td className="px-3 py-2"><Badge variant="secondary">Active</Badge></td>`,
        `${i2}  </tr>`,
        `${i2}</tbody>`,
        `${i2}<tfoot>`,
        `${i2}  <tr className="border-t bg-muted/30 text-xs text-muted-foreground">`,
        `${i2}    <td colSpan={2} className="px-3 py-2">Showing 1 project</td>`,
        `${i2}  </tr>`,
        `${i2}</tfoot>`,
        `${i1}</table>`,
        `${indent}</div>`,
      ].join("\n")

    case "split-workbench":
      return [
        `<div className="grid grid-cols-[220px_1fr] gap-4">`,
        `${i1}<Card size="sm"><CardContent className="p-3 text-sm">Sidebar list</CardContent></Card>`,
        `${i1}<Card size="sm"><CardContent className="p-3 text-sm">Detail workbench</CardContent><CardFooter>Updated 2m ago</CardFooter></Card>`,
        `${indent}</div>`,
      ].join("\n")

    case "inline-panel":
      return [
        `<Card size="sm">`,
        `${i1}<CardHeader>`,
        `${i2}<CardTitle>Project settings</CardTitle>`,
        `${i2}<CardDescription>Rendered inline with 0 B overlay.</CardDescription>`,
        `${i1}</CardHeader>`,
        `${i1}<CardContent>Workspace configuration fields</CardContent>`,
        `${i1}<CardFooter>`,
        `${i2}<Button size="sm">Save changes</Button>`,
        `${i1}</CardFooter>`,
        `${indent}</Card>`,
      ].join("\n")

    case "command-panel":
      return [
        `<CommandPanel items={[{ value: "profile", label: "Edit profile" }, { value: "billing", label: "Billing" }]}>`,
        `${i1}<CommandPanelInput placeholder="Jump to..." />`,
        `${i1}<CommandPanelList>`,
        `${i2}<CommandPanelEmpty>No matches.</CommandPanelEmpty>`,
        `${i2}<CommandPanelCollection>`,
        `${i2}  {(item) => <CommandPanelItem key={item.value} value={item}>{item.label}</CommandPanelItem>}`,
        `${i2}</CommandPanelCollection>`,
        `${i1}</CommandPanelList>`,
        `${indent}</CommandPanel>`,
      ].join("\n")

    case "by-input":
      return [
        `<ByInput`,
        `${i1}fine={<Button variant="outline" size="sm">Save draft <Kbd>⌘S</Kbd></Button>}`,
        `${i1}coarse={<Button className="min-h-11 w-full">Tap to save draft</Button>}`,
        `${indent}/>`,
      ].join("\n")

    case "none":
      return "null"
  }
}

export function generateAdaptiveRuntimeCode(
  config: AdaptiveBuilderConfig,
): string {
  const usedComponents = new Set<BuilderComponentId>()
  const explicitTiers: Array<{
    readonly bp: Breakpoint
    readonly assignment: BuilderSlotAssignment
  }> = []

  for (const bp of BUILDER_BREAKPOINTS) {
    const entry = config.tiers[bp]
    if (entry !== null) {
      usedComponents.add(entry.component)
      explicitTiers.push({ bp, assignment: entry })
    }
  }

  const hasOverlay = configUsesOverlay(config)
  const syncOverlay = hasOverlay && config.includeOverlaySync
  const hasOverlayContentHost = configSupportsOverlayContent(config)
  const overlayContent = resolveOverlayContent(config)
  const useDrilldownFlow = configUsesDrilldown(config)
  const useStagedFlow = configUsesStagedValue(config)
  const hasSelection = configUsesSelection(config)
  const menuSubMode = config.menuSubMode ?? "drilldown"
  const navMode = config.navMode ?? "drilldown"

  const flags: CodegenFlags = {
    syncOverlay,
    overlayContent,
    useDrilldownFlow,
    useStagedFlow,
    menuSubMode,
    navMode,
  }

  const usesBreadcrumbCollapse = configUsesBreadcrumbCollapse(config)
  const usesBreadcrumbTrailOverlay =
    overlayContent === "breadcrumb-trail" &&
    explicitTiers.some(({ assignment }) =>
      componentSupportsBreadcrumbTrail(assignment.component),
    )
  const usesBreadcrumbMenuList =
    usesBreadcrumbTrailOverlay &&
    explicitTiers.some(
      ({ assignment }) =>
        componentSupportsBreadcrumbTrail(assignment.component) &&
        assignment.component !== "dropdown-menu",
    )

  const usesDrawerCornerClose =
    !usesBreadcrumbTrailOverlay &&
    explicitTiers.some(
      ({ assignment }) =>
        (assignment.component === "drawer" ||
          assignment.component === "drawer-keyboard-shell") &&
        assignment.showCloseButton === true,
    )
  const usesMenuItems =
    (usedComponents.has("dropdown-menu") && !usesBreadcrumbTrailOverlay) ||
    usedComponents.has("context-menu") ||
    usedComponents.has("menubar") ||
    (hasOverlayContentHost && overlayContent === "menu-list")
  const usesNavItems =
    usedComponents.has("navigation-menu") ||
    (hasOverlayContentHost && overlayContent === "nav-list")
  const usesCommandPanel =
    usedComponents.has("command-panel") ||
    (hasOverlayContentHost && overlayContent === "command-panel")
  const usesCalendar =
    usedComponents.has("calendar") ||
    (hasOverlayContentHost &&
      (overlayContent === "calendar" || overlayContent === "calendar-range"))
  const usesTimePicker =
    usedComponents.has("time-picker") ||
    (hasOverlayContentHost && overlayContent === "time-picker")
  const usesTimeRangePicker =
    usedComponents.has("time-range-picker") ||
    (hasOverlayContentHost && overlayContent === "time-range-picker")
  const usesDateTimePicker =
    usedComponents.has("date-time-picker") ||
    (hasOverlayContentHost && overlayContent === "date-time-picker")
  const usesFacetedFilter =
    usedComponents.has("faceted-filter") ||
    (hasOverlayContentHost && overlayContent === "faceted-filter")
  const usesCombobox =
    usedComponents.has("combobox") ||
    (hasOverlayContentHost && overlayContent === "combobox-inline")
  const usesBulkSelection =
    usedComponents.has("action-bar") ||
    (hasOverlayContentHost && overlayContent === "bulk-actions")
  const usesScrollContainer =
    usedComponents.has("navbar") || usedComponents.has("scroll-progress")

  const needsReactUseState =
    usesCombobox ||
    usedComponents.has("select") ||
    usesCalendar ||
    usesTimePicker ||
    usesTimeRangePicker ||
    usesDateTimePicker ||
    usesFacetedFilter ||
    usesBulkSelection ||
    usesMenuItems ||
    usesNavItems ||
    usesBreadcrumbCollapse
  const needsReactUseRef = usesScrollContainer
  const needsReactFragment = usesBreadcrumbCollapse
  const needsReactNodeType = usesBreadcrumbTrailOverlay

  const needsButton =
    (!usesBreadcrumbTrailOverlay &&
      (usedComponents.has("drawer") ||
        usedComponents.has("drawer-keyboard-shell") ||
        usedComponents.has("sheet") ||
        usedComponents.has("dialog") ||
        usedComponents.has("popover") ||
        usedComponents.has("dropdown-menu"))) ||
    usedComponents.has("hover-card") ||
    usedComponents.has("alert-dialog") ||
    usedComponents.has("alert-drawer") ||
    usedComponents.has("inline-panel") ||
    usedComponents.has("by-input") ||
    (hasOverlayContentHost && overlayContent === "bulk-actions")
  const needsCard =
    usedComponents.has("card-list") ||
    usedComponents.has("split-workbench") ||
    usedComponents.has("inline-panel")

  const imports: string[] = []
  if (
    needsReactFragment ||
    needsReactUseState ||
    needsReactUseRef ||
    needsReactNodeType
  ) {
    const reactImports = [
      ...(needsReactFragment ? ["Fragment"] : []),
      ...(needsReactUseRef ? ["useRef"] : []),
      ...(needsReactUseState ? ["useState"] : []),
      ...(needsReactNodeType ? ["type ReactNode"] : []),
    ]
    imports.push(`import { ${reactImports.join(", ")} } from "react"`)
  }
  if (usesDrawerCornerClose) {
    imports.push('import { XIcon } from "lucide-react"')
  }
  if (imports.length > 0) {
    imports.push("")
  }

  imports.push('import { Adaptive } from "@/components/ui/adaptive"')

  if (usedComponents.has("accordion")) {
    imports.push(
      'import {\n  Accordion,\n  AccordionContent,\n  AccordionItem,\n  AccordionTrigger,\n} from "@/components/ui/accordion"',
    )
  }
  if (usedComponents.has("action-bar")) {
    imports.push(
      'import {\n  ActionBar,\n  ActionBarAction,\n  ActionBarClear,\n  ActionBarContent,\n  ActionBarCount,\n  ActionBarGroup,\n  ActionBarSeparator,\n} from "@/components/ui/action-bar"',
    )
  }
  if (usedComponents.has("alert-dialog")) {
    imports.push(
      'import {\n  AlertDialog,\n  AlertDialogAction,\n  AlertDialogCancel,\n  AlertDialogContent,\n  AlertDialogDescription,\n  AlertDialogFooter,\n  AlertDialogHeader,\n  AlertDialogTitle,\n  AlertDialogTrigger,\n} from "@/components/ui/alert-dialog"',
    )
  }
  if (usedComponents.has("alert-drawer")) {
    imports.push(
      'import {\n  AlertDrawer,\n  AlertDrawerAction,\n  AlertDrawerCancel,\n  AlertDrawerContent,\n  AlertDrawerDescription,\n  AlertDrawerFooter,\n  AlertDrawerHeader,\n  AlertDrawerTitle,\n  AlertDrawerTrigger,\n} from "@/components/ui/alert-drawer"',
    )
  }
  if (usedComponents.has("data-table")) {
    imports.push('import { Badge } from "@/components/ui/badge"')
  }
  if (usesBreadcrumbCollapse) {
    imports.push(
      'import {\n  Breadcrumb,\n  BreadcrumbEllipsis,\n  BreadcrumbItem,\n  BreadcrumbLink,\n  BreadcrumbList,\n  BreadcrumbPage,\n  BreadcrumbSeparator,\n} from "@/components/ui/breadcrumb"',
    )
  }
  if (needsButton) {
    imports.push('import { Button } from "@/components/ui/button"')
  }
  if (usedComponents.has("by-input")) {
    imports.push('import { ByInput } from "@/components/ui/by-input"')
    imports.push('import { Kbd } from "@/components/ui/kbd"')
  }
  if (usesCalendar) {
    imports.push('import { Calendar } from "@/components/ui/calendar"')
  }
  if (needsCard) {
    const cardParts = new Set<string>(["Card"])
    if (usedComponents.has("card-list") || usedComponents.has("inline-panel")) {
      cardParts.add("CardDescription")
      cardParts.add("CardHeader")
      cardParts.add("CardTitle")
    }
    if (
      usedComponents.has("split-workbench") ||
      usedComponents.has("inline-panel")
    ) {
      cardParts.add("CardContent")
    }
    cardParts.add("CardFooter")
    imports.push(
      `import {\n  ${[...cardParts].sort().join(",\n  ")},\n} from "@/components/ui/card"`,
    )
  }
  if (usesCombobox) {
    const comboboxParts = [
      "Combobox",
      ...(usedComponents.has("combobox") ? ["ComboboxContent"] : []),
      "ComboboxEmpty",
      "ComboboxInput",
      "ComboboxItem",
      "ComboboxList",
    ]
    imports.push(
      `import {\n  ${comboboxParts.join(",\n  ")},\n} from "@/components/ui/combobox"`,
    )
  }
  if (usesCommandPanel) {
    imports.push(
      'import {\n  CommandPanel,\n  CommandPanelCollection,\n  CommandPanelEmpty,\n  CommandPanelInput,\n  CommandPanelItem,\n  CommandPanelList,\n} from "@/components/ui/command-panel"',
    )
  }
  if (usedComponents.has("context-menu")) {
    imports.push(
      'import {\n  ContextMenu,\n  ContextMenuContent,\n  ContextMenuTrigger,\n} from "@/components/ui/context-menu"',
    )
  }
  if (usesDateTimePicker) {
    imports.push(
      'import {\n  DateTimePicker,\n  DateTimePickerCalendar,\n  DateTimePickerContent,\n  DateTimePickerFooter,\n  DateTimePickerNow,\n  DateTimePickerPanel,\n  DateTimePickerTimeColumns,\n  DateTimePickerTimeSlots,\n  DateTimePickerTrigger,\n  DateTimePickerValue,\n} from "@/components/ui/date-time-picker"',
    )
  }
  if (usedComponents.has("dialog")) {
    const dialogParts = [
      "Dialog",
      "DialogContent",
      "DialogDescription",
      ...(!usesBreadcrumbTrailOverlay ? ["DialogFooter"] : []),
      "DialogHeader",
      "DialogTitle",
      "DialogTrigger",
    ]
    imports.push(
      `import {\n  ${dialogParts.join(",\n  ")},\n} from "@/components/ui/dialog"`,
    )
  }
  if (
    usedComponents.has("drawer") ||
    usedComponents.has("drawer-keyboard-shell")
  ) {
    const usesDrawerClose =
      !usesBreadcrumbTrailOverlay &&
      explicitTiers.some(
        ({ assignment }) =>
          (assignment.component === "drawer" ||
            assignment.component === "drawer-keyboard-shell") &&
          ((!useStagedFlow && (assignment.showFooterClose ?? true)) ||
            assignment.showCloseButton === true),
      )
    const drawerParts = [
      "Drawer",
      ...(usesDrawerClose ? ["DrawerClose"] : []),
      ...(usedComponents.has("drawer") ? ["DrawerContent"] : []),
      "DrawerDescription",
      ...(!usesBreadcrumbTrailOverlay ? ["DrawerFooter"] : []),
      "DrawerHeader",
      "DrawerTitle",
      "DrawerTrigger",
    ]
    imports.push(
      `import {\n  ${drawerParts.join(",\n  ")},\n} from "@/components/ui/drawer"`,
    )
  }
  if (usedComponents.has("drawer-keyboard-shell")) {
    imports.push(
      'import {\n  DrawerKeyboardShell,\n  DrawerKeyboardShellBody,\n} from "@/components/ui/drawer-keyboard-shell"',
    )
  }
  if (useDrilldownFlow && overlayContent === "drilldown") {
    imports.push(
      'import {\n  Drilldown,\n  DrilldownTrigger,\n  DrilldownView,\n} from "@/components/ui/drilldown"',
    )
  }
  if (usedComponents.has("dropdown-menu")) {
    imports.push(
      'import {\n  DropdownMenu,\n  DropdownMenuContent,\n  DropdownMenuTrigger,\n} from "@/components/ui/dropdown-menu"',
    )
  }
  if (usesFacetedFilter) {
    imports.push(
      'import {\n  FacetedFilter,\n  FacetedFilterClear,\n  FacetedFilterContent,\n  FacetedFilterEmpty,\n  FacetedFilterFooter,\n  FacetedFilterInline,\n  FacetedFilterInput,\n  FacetedFilterItem,\n  FacetedFilterList,\n  FacetedFilterSelectAll,\n  FacetedFilterTrigger,\n  createFacetItems,\n} from "@/components/ui/faceted-filter"',
    )
  }
  if (usedComponents.has("hover-card")) {
    imports.push(
      'import {\n  HoverCard,\n  HoverCardContent,\n  HoverCardTrigger,\n} from "@/components/ui/hover-card"',
    )
  }
  if (usesMenuItems) {
    imports.push(
      'import {\n  MenuCheckboxItem,\n  MenuGroup,\n  MenuItem,\n  MenuLabel,\n  MenuList,\n  MenuRadioGroup,\n  MenuRadioItem,\n  MenuSeparator,\n  MenuSub,\n  MenuSubContent,\n  MenuSubTrigger,\n} from "@/components/ui/menu-list"',
    )
  } else if (usesBreadcrumbTrailOverlay) {
    const breadcrumbMenuParts = [
      "MenuItem",
      ...(usesBreadcrumbMenuList ? ["MenuList"] : []),
    ]
    imports.push(
      `import { ${breadcrumbMenuParts.join(", ")} } from "@/components/ui/menu-list"`,
    )
  }
  if (usedComponents.has("menubar")) {
    imports.push(
      'import {\n  Menubar,\n  MenubarContent,\n  MenubarMenu,\n  MenubarTrigger,\n} from "@/components/ui/menubar"',
    )
  }
  if (usesNavItems) {
    imports.push(
      'import {\n  NavLink,\n  NavList,\n  NavSection,\n} from "@/components/ui/nav-list"',
    )
  }
  if (usedComponents.has("navbar")) {
    imports.push(
      'import {\n  Navbar,\n  NavbarBrand,\n  NavbarContent,\n  NavbarInset,\n  NavbarItem,\n  NavbarLabel,\n  NavbarLayout,\n  NavbarLink,\n  NavbarList,\n  NavbarNav,\n  NavbarProvider,\n} from "@/components/ui/navbar"',
    )
  }
  if (usedComponents.has("navigation-menu")) {
    imports.push(
      'import {\n  NavigationMenu,\n  NavigationMenuList,\n} from "@/components/ui/navigation-menu"',
    )
  }
  if (usedComponents.has("popover")) {
    imports.push(
      'import {\n  Popover,\n  PopoverContent,\n  PopoverDescription,\n  PopoverHeader,\n  PopoverTitle,\n  PopoverTrigger,\n} from "@/components/ui/popover"',
    )
  }
  if (usedComponents.has("scroll-progress")) {
    imports.push(
      'import {\n  ScrollProgress,\n  ScrollProgressBar,\n  ScrollProgressRing,\n  ScrollProgressValue,\n} from "@/components/ui/scroll-progress"',
    )
  }
  if (usedComponents.has("select")) {
    imports.push(
      'import {\n  Select,\n  SelectContent,\n  SelectItem,\n  SelectTrigger,\n  SelectValue,\n} from "@/components/ui/select"',
    )
  }
  if (usedComponents.has("sheet")) {
    const usesSheetClose =
      !usesBreadcrumbTrailOverlay &&
      explicitTiers.some(
        ({ assignment }) =>
          assignment.component === "sheet" &&
          !useStagedFlow &&
          (assignment.showFooterClose ?? true),
      )
    const sheetParts = [
      "Sheet",
      ...(usesSheetClose ? ["SheetClose"] : []),
      "SheetContent",
      "SheetDescription",
      ...(!usesBreadcrumbTrailOverlay ? ["SheetFooter"] : []),
      "SheetHeader",
      "SheetTitle",
      "SheetTrigger",
    ]
    imports.push(
      `import {\n  ${sheetParts.join(",\n  ")},\n} from "@/components/ui/sheet"`,
    )
  }
  if (usedComponents.has("tabs")) {
    imports.push(
      'import {\n  Tabs,\n  TabsContent,\n  TabsList,\n  TabsTrigger,\n} from "@/components/ui/tabs"',
    )
  }
  if (usesTimePicker) {
    imports.push(
      'import {\n  TimePicker,\n  TimePickerColumns,\n  TimePickerContent,\n  TimePickerFooter,\n  TimePickerHeader,\n  TimePickerNow,\n  TimePickerPanel,\n  TimePickerSlots,\n  TimePickerTitle,\n  TimePickerTrigger,\n  TimePickerValue,\n} from "@/components/ui/time-picker"',
    )
  }
  if (usesTimeRangePicker) {
    imports.push(
      'import {\n  TimeRangePicker,\n  TimeRangePickerContent,\n  TimeRangePickerDuration,\n  TimeRangePickerFooter,\n  TimeRangePickerHeader,\n  TimeRangePickerPanel,\n  TimeRangePickerSlots,\n  TimeRangePickerTitle,\n  TimeRangePickerTrigger,\n  TimeRangePickerValue,\n} from "@/components/ui/time-range-picker"',
    )
  }
  if (syncOverlay) {
    imports.push(
      'import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"',
    )
  }
  if (hasSelection) {
    imports.push(
      'import { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"',
    )
  }
  if (usesBreadcrumbCollapse) {
    imports.push(
      'import { useBreadcrumbCollapse } from "@/hooks/use-breadcrumb-collapse"',
    )
  }
  if (useDrilldownFlow) {
    imports.push('import { useDrilldown } from "@/hooks/use-drilldown"')
  }
  if (useStagedFlow) {
    imports.push('import { useStagedValue } from "@/hooks/use-staged-value"')
  }

  const hooks: string[] = []
  if (syncOverlay) {
    hooks.push("  const overlay = useAdaptiveOverlay()")
  }
  if (hasSelection) {
    hooks.push('  const section = useAdaptiveSelection("overview")')
  }
  if (useDrilldownFlow) {
    hooks.push('  const drilldown = useDrilldown({ defaultView: "root" })')
  }
  if (usesScrollContainer) {
    hooks.push("  const scrollContainerRef = useRef<HTMLDivElement>(null)")
  }
  if (usesCombobox || usedComponents.has("select")) {
    hooks.push(
      '  const FRAMEWORK_OPTIONS = ["React Router", "Next.js", "TanStack Start", "Astro"]',
    )
    hooks.push(
      '  const [framework, setFramework] = useState<string | null>("React Router")',
    )
  }
  if (usesCalendar) {
    hooks.push(
      "  const [date, setDate] = useState<Date | undefined>(new Date())",
    )
  }
  if (usesTimePicker) {
    hooks.push('  const [time, setTime] = useState<string | null>("09:30")')
  }
  if (usesTimeRangePicker) {
    hooks.push(
      '  const [timeRange, setTimeRange] = useState<{ from: string; to: string } | null>({ from: "09:00", to: "10:30" })',
    )
  }
  if (usesDateTimePicker) {
    hooks.push(
      '  const [dateTime, setDateTime] = useState<Date | undefined>(new Date("2026-06-15T14:30:00.000Z"))',
    )
  }
  if (usesFacetedFilter) {
    hooks.push(
      '  const FACET_ITEMS = createFacetItems([{ value: "todo", label: "Todo", count: 9 }, { value: "in-progress", label: "In Progress", count: 6 }, { value: "done", label: "Done", count: 23 }])',
    )
    hooks.push(
      '  const [selectedFacets, setSelectedFacets] = useState<readonly string[]>(["todo"])',
    )
  }
  if (usesBulkSelection) {
    hooks.push("  const [selectedCount, setSelectedCount] = useState(2)")
    hooks.push("  const clearSelection = () => setSelectedCount(0)")
    hooks.push("  const runBulkAction = (_action: string) => clearSelection()")
  }
  if (usesMenuItems) {
    hooks.push("  const [pinned, setPinned] = useState(true)")
    hooks.push('  const [density, setDensity] = useState("comfortable")')
  }
  if (usesNavItems) {
    hooks.push('  const [activePath, setActivePath] = useState("#analytics")')
  }
  if (usesBreadcrumbCollapse) {
    hooks.push(
      [
        "  const BREADCRUMB_ITEMS = [",
        '    { id: "home", label: "Home", href: "/" },',
        '    { id: "workspace", label: "Workspace", href: "/workspace" },',
        '    { id: "design-system", label: "Design System", href: "/workspace/design-system" },',
        '    { id: "components", label: "Components", href: "/workspace/design-system/components" },',
        '    { id: "breadcrumb", label: "Breadcrumb", href: "/workspace/design-system/components/breadcrumb" },',
        "  ] as const",
      ].join("\n"),
    )
    hooks.push('  const [activeCrumb, setActiveCrumb] = useState("breadcrumb")')
    hooks.push(
      "  const { head, collapsed, tail, isCollapsed } = useBreadcrumbCollapse(BREADCRUMB_ITEMS, { base: 2, sm: 3, md: 4, lg: Infinity })",
    )
  }

  if (useStagedFlow) {
    const stagedBinding = (() => {
      switch (overlayContent) {
        case "calendar":
          return "value: date, onValueChange: setDate"
        case "calendar-range":
          return "defaultValue: { from: date, to: date }"
        case "time-picker":
          return "value: time, onValueChange: setTime"
        case "time-range-picker":
          return "value: timeRange, onValueChange: setTimeRange"
        case "date-time-picker":
          return "value: dateTime, onValueChange: setDateTime"
        case "faceted-filter":
          return "value: selectedFacets, onValueChange: setSelectedFacets"
        case "combobox-inline":
          return "value: framework, onValueChange: setFramework"
        default:
          return "defaultValue: undefined"
      }
    })()
    hooks.push(`  const staged = useStagedValue({ ${stagedBinding} })`)
    if (syncOverlay) {
      hooks.push("  const stagedOverlay = staged.bindOverlay(overlay)")
    }
  }

  if (useDrilldownFlow && overlayContent === "drilldown") {
    hooks.push(
      [
        "  const drilldownContent = (",
        "    <Drilldown controller={drilldown}>",
        '      <DrilldownView id="root">',
        '        <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>',
        '        <DrilldownTrigger to="security">Security</DrilldownTrigger>',
        "      </DrilldownView>",
        '      <DrilldownView id="notifications" title="Notifications" backLabel="Edit project">',
        '        <DrilldownTrigger to="quiet-hours">Quiet hours</DrilldownTrigger>',
        "      </DrilldownView>",
        '      <DrilldownView id="quiet-hours" title="Quiet hours" backLabel="Notifications">',
        '        <p className="px-3 text-sm text-muted-foreground">Silence non-urgent alerts overnight.</p>',
        "      </DrilldownView>",
        '      <DrilldownView id="security" title="Security" backLabel="Edit project">',
        '        <DrilldownTrigger to="two-factor">Two-factor auth</DrilldownTrigger>',
        "      </DrilldownView>",
        '      <DrilldownView id="two-factor" title="Two-factor auth" backLabel="Security">',
        '        <p className="px-3 text-sm text-muted-foreground">Authenticator app enabled.</p>',
        "      </DrilldownView>",
        "    </Drilldown>",
        "  )",
      ].join("\n"),
    )
  }

  if (usesMenuItems) {
    hooks.push(
      [
        "  const menuItems = (",
        "    <>",
        "      <MenuGroup>",
        "        <MenuLabel>Document</MenuLabel>",
        "        <MenuItem>Rename</MenuItem>",
        '        <MenuSub id="share" label="Share">',
        "          <MenuSubTrigger>Share</MenuSubTrigger>",
        "          <MenuSubContent>",
        "            <MenuItem>Copy link</MenuItem>",
        "            <MenuItem>Export PDF</MenuItem>",
        "          </MenuSubContent>",
        "        </MenuSub>",
        "      </MenuGroup>",
        "      <MenuSeparator />",
        "      <MenuCheckboxItem checked={pinned} onCheckedChange={setPinned}>Pin to sidebar</MenuCheckboxItem>",
        "      <MenuRadioGroup value={density} onValueChange={(v) => { if (typeof v === 'string') setDensity(v) }}>",
        '        <MenuRadioItem value="compact">Compact</MenuRadioItem>',
        '        <MenuRadioItem value="comfortable">Comfortable</MenuRadioItem>',
        "      </MenuRadioGroup>",
        "    </>",
        "  )",
      ].join("\n"),
    )
  }

  if (usesNavItems) {
    hooks.push(
      [
        "  const navItems = (",
        "    <>",
        '      <NavSection value="products" title="Products">',
        '        <NavLink href="#analytics" active={activePath === "#analytics"} onClick={() => setActivePath("#analytics")}>Analytics</NavLink>',
        '        <NavLink href="#sdk" active={activePath === "#sdk"} onClick={() => setActivePath("#sdk")}>React SDK</NavLink>',
        "      </NavSection>",
        '      <NavLink href="#pricing" active={activePath === "#pricing"} onClick={() => setActivePath("#pricing")}>Pricing</NavLink>',
        "    </>",
        "  )",
      ].join("\n"),
    )
  }

  if (hasOverlayContentHost && overlayContent === "command-panel") {
    hooks.push(
      [
        "  const commandPalette = (",
        '    <CommandPanel items={[{ value: "profile", label: "Edit profile" }, { value: "billing", label: "Billing" }]}>',
        '      <CommandPanelInput placeholder="Jump to..." />',
        "      <CommandPanelList>",
        "        <CommandPanelEmpty>No matches.</CommandPanelEmpty>",
        "        <CommandPanelCollection>{(item) => <CommandPanelItem key={item.value} value={item}>{item.label}</CommandPanelItem>}</CommandPanelCollection>",
        "      </CommandPanelList>",
        "    </CommandPanel>",
        "  )",
      ].join("\n"),
    )
  }
  if (hasOverlayContentHost && overlayContent === "calendar") {
    hooks.push(
      `  const calendarContent = <Calendar mode="single" selected={${useStagedFlow ? "staged.draft" : "date"}} onSelect={${useStagedFlow ? "staged.setDraft" : "setDate"}} />`,
    )
  }
  if (hasOverlayContentHost && overlayContent === "calendar-range") {
    hooks.push(
      `  const calendarRangeContent = <Calendar mode="range" selected={${useStagedFlow ? "staged.draft" : "{ from: date, to: date }"}} onSelect={${useStagedFlow ? "staged.setDraft" : "() => {}"}} />`,
    )
  }
  if (hasOverlayContentHost && overlayContent === "time-picker") {
    hooks.push(
      `  const timePickerPanel = <TimePicker value={${useStagedFlow ? "staged.draft" : "time"}} onValueChange={${useStagedFlow ? "staged.setDraft" : "setTime"}} min="09:00" max="14:30" minuteStep={30}><TimePickerPanel><TimePickerSlots className="grid-cols-3" /></TimePickerPanel></TimePicker>`,
    )
  }
  if (hasOverlayContentHost && overlayContent === "time-range-picker") {
    hooks.push(
      `  const timeRangePickerPanel = <TimeRangePicker value={${useStagedFlow ? "staged.draft" : "timeRange"}} onValueChange={${useStagedFlow ? "staged.setDraft" : "setTimeRange"}} min="09:00" max="14:30" minuteStep={30}><TimeRangePickerPanel><TimeRangePickerSlots className="grid-cols-3" /></TimeRangePickerPanel></TimeRangePicker>`,
    )
  }
  if (hasOverlayContentHost && overlayContent === "date-time-picker") {
    hooks.push(
      `  const dateTimePickerPanel = <DateTimePicker value={${useStagedFlow ? "staged.draft" : "dateTime"}} onValueChange={${useStagedFlow ? "staged.setDraft" : "setDateTime"}} timeZone="America/New_York" minuteStep={30}><DateTimePickerPanel><DateTimePickerCalendar /><DateTimePickerTimeSlots className="grid-cols-2" /></DateTimePickerPanel></DateTimePicker>`,
    )
  }
  if (hasOverlayContentHost && overlayContent === "faceted-filter") {
    hooks.push(
      `  const facetedFilterInline = <FacetedFilterInline title="Status" items={FACET_ITEMS} value={${useStagedFlow ? "staged.draft" : "selectedFacets"}} onValueChange={${useStagedFlow ? "staged.setDraft" : "setSelectedFacets"}}><FacetedFilterInput placeholder="Filter status..." /><FacetedFilterSelectAll /><FacetedFilterList>{(item) => <FacetedFilterItem key={item.value} value={item.value} count={item.count}>{item.label}</FacetedFilterItem>}</FacetedFilterList></FacetedFilterInline>`,
    )
  }
  if (hasOverlayContentHost && overlayContent === "combobox-inline") {
    hooks.push(
      `  const comboboxInline = <Combobox inline open items={FRAMEWORK_OPTIONS} value={${useStagedFlow ? "staged.draft" : "framework"}} onValueChange={${useStagedFlow ? "staged.setDraft" : "setFramework"}}><ComboboxInput placeholder="Search frameworks..." /><ComboboxList>{(item) => <ComboboxItem key={item} value={item}>{item}</ComboboxItem>}</ComboboxList></Combobox>`,
    )
  }
  if (hasOverlayContentHost && overlayContent === "bulk-actions") {
    hooks.push(
      `  const bulkActionsContent = <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => runBulkAction("Archived")}>Archive ({selectedCount})</Button><Button size="sm" variant="destructive" onClick={() => runBulkAction("Deleted")}>Delete</Button></div>`,
    )
  }
  if (usesBreadcrumbTrailOverlay) {
    hooks.push(
      [
        "  const collapsedItems = collapsed.map((item) => (",
        `    <MenuItem key={item.id} onClick={() => { setActiveCrumb(item.id)${syncOverlay ? "; overlay.close()" : ""} }}>`,
        "      {item.label}",
        "    </MenuItem>",
        "  ))",
      ].join("\n"),
    )
  }
  if (usesBreadcrumbCollapse) {
    hooks.push(
      [
        `  const renderBreadcrumbTrail = (${usesBreadcrumbTrailOverlay ? "ellipsisOverlay?: ReactNode" : ""}) => (`,
        "    <Breadcrumb>",
        "      <BreadcrumbList>",
        "        {head.map((item, idx) => (",
        "          <Fragment key={item.id}>",
        "            <BreadcrumbItem>",
        "              {item.id === activeCrumb ? <BreadcrumbPage>{item.label}</BreadcrumbPage> : <BreadcrumbLink href={item.href} onClick={(e) => { e.preventDefault(); setActiveCrumb(item.id) }}>{item.label}</BreadcrumbLink>}",
        "            </BreadcrumbItem>",
        "            {isCollapsed || idx < head.length - 1 ? <BreadcrumbSeparator /> : null}",
        "          </Fragment>",
        "        ))}",
        "        {isCollapsed ? (",
        "          <>",
        `            <BreadcrumbItem>{${usesBreadcrumbTrailOverlay ? "ellipsisOverlay ?? <BreadcrumbEllipsis />" : "<BreadcrumbEllipsis />"}}</BreadcrumbItem>`,
        "            {tail.length > 0 ? <BreadcrumbSeparator /> : null}",
        "          </>",
        "        ) : null}",
        "        {tail.map((item, idx) => (",
        "          <Fragment key={item.id}>",
        "            <BreadcrumbItem>",
        "              {item.id === activeCrumb ? <BreadcrumbPage>{item.label}</BreadcrumbPage> : <BreadcrumbLink href={item.href} onClick={(e) => { e.preventDefault(); setActiveCrumb(item.id) }}>{item.label}</BreadcrumbLink>}",
        "            </BreadcrumbItem>",
        "            {idx < tail.length - 1 ? <BreadcrumbSeparator /> : null}",
        "          </Fragment>",
        "        ))}",
        "      </BreadcrumbList>",
        "    </Breadcrumb>",
        "  )",
      ].join("\n"),
    )
  }

  const propLines: string[] = []
  if (syncOverlay) {
    propLines.push(
      `      overlay={${useStagedFlow ? "stagedOverlay" : "overlay"}}`,
    )
  }
  for (const { bp, assignment } of explicitTiers) {
    const propName = bp === "2xl" ? '"2xl"' : bp
    if (assignment.component === "none") {
      if (bp === "2xl") {
        propLines.push('      {...{ "2xl": null }}')
      } else {
        propLines.push(`      ${propName}={null}`)
      }
      continue
    }
    const jsx = renderComponentBranchJsx(assignment, "        ", flags)
    if (bp === "2xl") {
      propLines.push(
        `      {...{\n        "2xl": (\n          ${jsx.replace(/\n/g, "\n  ")}\n        ),\n      }}`,
      )
    } else {
      propLines.push(`      ${propName}={\n        ${jsx}\n      }`)
    }
  }

  const adaptiveElement =
    propLines.length === 0
      ? "    <Adaptive />"
      : `    <Adaptive\n${propLines.join("\n")}\n    />`

  return [
    '"use client"',
    "",
    ...imports,
    "",
    "export function AdaptiveExample() {",
    ...(hooks.length > 0 ? [...hooks, ""] : []),
    "  return (",
    adaptiveElement,
    "  )",
    "}",
  ].join("\n")
}
