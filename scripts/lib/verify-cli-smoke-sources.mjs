export function buildPatternsSmokeSource() {
  return `export function PatternsSmoke() {
  return (
    <div>
      <div className="pattern-hatched" />
      <div className="pattern-dotted" />
      <div data-slot="grid-cell" data-pattern="hatched" />
      <div data-slot="grid-cell" data-pattern="dotted" />
    </div>
  )
}
`
}

export function buildSectionSmokeSource(componentsJson) {
  return `import { createRef } from "react"
import { Section } from "${componentsJson.aliases.ui}/shadcn-extended/section"
export function SectionSmoke() {
  const formRef = createRef<HTMLFormElement>()
  return (
    <div>
      <Section aria-labelledby="smoke-heading" rules><h2 id="smoke-heading">Overview</h2></Section>
      <Section as="div" rules="top" data-testid="visual-band"><p>Copy</p></Section>
      <Section as="form" ref={formRef} action="/submit" method="post" rules="bottom" data-category="intake"><input name="email" type="email" /></Section>
      <Section rules={false}><p>Plain</p></Section>
    </div>
  )
}
`
}

export function buildGridSmokeSource(componentsJson) {
  return `import { createRef } from "react"
import { Grid, GridCell, GridMark } from "${componentsJson.aliases.ui}/shadcn-extended/grid"
export function GridSmoke() {
  const formRef = createRef<HTMLFormElement>()
  const linkRef = createRef<HTMLAnchorElement>()
  return (
    <Grid as="form" ref={formRef} action="/save" columns={3} rows={2} cornerMarks="crosshair">
      <GridCell colSpan={2} pattern="hatched">Feature</GridCell>
      <GridCell as="a" ref={linkRef} href="/projects">Projects</GridCell>
      <GridCell as="button">Inspect</GridCell>
      <GridCell as="button" type="submit">Save</GridCell>
      <GridCell pattern="dotted">Reserved</GridCell>
      <GridMark x={4} y={3} />
      <GridMark x={{ base: 2, md: 4 }} y={{ base: 1, lg: "end" }} finish="dots" />
      <GridMark<"viewport"> x={{ base: 1, md: "end" }} y={1}>
        <span aria-hidden="true">*</span>
      </GridMark>
    </Grid>
  )
}
`
}

export function buildGridIntersectionsSmokeSource(componentsJson) {
  return `import { Grid, GridCell } from "${componentsJson.aliases.ui}/shadcn-extended/grid"
import { GRID_INTERSECTIONS_FINISHES, GridIntersections } from "${componentsJson.aliases.ui}/shadcn-extended/grid-intersections"
export function GridIntersectionsSmoke() {
  return (
    <div>
      <Grid columns={3} rows={2} cornerMarks="crop">
        <GridCell>One</GridCell>
        <GridCell>Two</GridCell>
        <GridCell pattern="hatched">Three</GridCell>
        <GridCell>Four</GridCell>
        <GridCell colSpan={2}>Five</GridCell>
        <GridIntersections finish={GRID_INTERSECTIONS_FINISHES[1]} />
      </Grid>
      <Grid columns={2} rows={2}>
        <GridCell>A</GridCell>
        <GridCell>B</GridCell>
        <GridCell>C</GridCell>
        <GridCell>D</GridCell>
        <GridIntersections />
      </Grid>
    </div>
  )
}
`
}

export function buildCornerContainerGridSmokeSource(componentsJson) {
  return `import { Container } from "${componentsJson.aliases.ui}/shadcn-extended/container"
import { CornerMarks } from "${componentsJson.aliases.ui}/shadcn-extended/corner-marks"
import { Grid, GridCell, GridMark } from "${componentsJson.aliases.ui}/shadcn-extended/grid"
export function CornerContainerGridSmoke() {
  return (
    <div>
      <div className="relative border">
        Standalone
        <CornerMarks finish="crop" />
      </div>
      <Container rails cornerMarks="crosshair">
        <Grid columns={3} rows={2} frame={false} cornerMarks="dots">
          <GridCell pattern="hatched">One</GridCell>
          <GridCell colSpan={2} pattern="dotted">Two</GridCell>
          <GridMark x={2} y={2} finish="dots" />
          <GridMark x="end" y={1} />
        </Grid>
      </Container>
    </div>
  )
}
`
}

export function buildAdaptiveDialogSheetCssSmokeSource(componentsJson) {
  return [
    `import { Adaptive } from "${componentsJson.aliases.ui}/shadcn-extended/adaptive"`,
    `import { useAdaptiveOverlay } from "${componentsJson.aliases.hooks}/use-adaptive-overlay"`,
    "",
    "export function AdaptiveDialogSheetCssSmoke() {",
    "  const overlay = useAdaptiveOverlay({",
    '    nativeSurface: "dialog",',
    '    responsive: { base: "sheet", md: "dialog" },',
    "    modal: false,",
    "  })",
    "  const rootProps = overlay.getRootProps()",
    "  const contentProps = overlay.getContentProps()",
    "  return (",
    "    <Adaptive",
    "      overlay={overlay}",
    "      base={<div data-surface={overlay.surface} data-open={rootProps.open} {...contentProps} />}",
    "      md={<div data-surface={overlay.surface} data-open={rootProps.open} {...contentProps} />}",
    "    />",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildDrawerKeyboardShellSmokeSource(componentsJson) {
  return [
    `import { Drawer, DrawerTrigger } from "${componentsJson.aliases.ui}/drawer"`,
    "import {",
    "  DrawerKeyboardShell,",
    "  DrawerKeyboardShellBody,",
    `} from "${componentsJson.aliases.ui}/shadcn-extended/drawer-keyboard-shell"`,
    "",
    "export function DrawerKeyboardShellSmoke() {",
    "  return (",
    "    <Drawer>",
    "      <DrawerTrigger>Open</DrawerTrigger>",
    '      <DrawerKeyboardShell edge="bottom">',
    "        <DrawerKeyboardShellBody>Content</DrawerKeyboardShellBody>",
    "      </DrawerKeyboardShell>",
    "    </Drawer>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildNavbarSmokeSource(componentsJson) {
  return [
    "import {",
    "  createNavbarHandle,",
    "  Navbar,",
    "  NavbarAccessory,",
    "  NavbarActions,",
    "  NavbarBadge,",
    "  NavbarBrand,",
    "  NavbarContent,",
    "  NavbarInset,",
    "  NavbarItem,",
    "  NavbarLabel,",
    "  NavbarLayout,",
    "  NavbarLink,",
    "  NavbarList,",
    "  NavbarNav,",
    "  NavbarProvider,",
    "  NavbarSeparator,",
    "  NavbarTrigger,",
    `} from "${componentsJson.aliases.ui}/shadcn-extended/navbar"`,
    "",
    "const mobileNavbarHandle = createNavbarHandle()",
    "",
    "export function NavbarSmoke() {",
    "  return (",
    "    <NavbarProvider",
    "      handle={mobileNavbarHandle}",
    '      edge={{ base: "bottom", md: "left" }}',
    '      preset={{ base: "floating-pill", md: "rail" }}',
    '      landmark="navigation"',
    "    >",
    "      <NavbarLayout>",
    '        <Navbar aria-label="Primary">',
    "          <NavbarContent>",
    "            <NavbarBrand>Brand</NavbarBrand>",
    "            <NavbarNav>",
    "              <NavbarList>",
    "                <NavbarItem>",
    '                  <NavbarLink href="#docs" active>',
    "                    <NavbarLabel>Docs</NavbarLabel>",
    '                    <NavbarBadge count={3} srLabel="3 unread updates" />',
    "                  </NavbarLink>",
    "                </NavbarItem>",
    "              </NavbarList>",
    "            </NavbarNav>",
    "            <NavbarSeparator />",
    "            <NavbarActions>",
    "              <NavbarTrigger handle={mobileNavbarHandle}>Menu</NavbarTrigger>",
    "            </NavbarActions>",
    "          </NavbarContent>",
    '          <NavbarAccessory placement="trailing">',
    '            <a href="#search">Search</a>',
    "          </NavbarAccessory>",
    "        </Navbar>",
    "        <NavbarInset>",
    "          <main>Main content</main>",
    "        </NavbarInset>",
    "      </NavbarLayout>",
    "    </NavbarProvider>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildMenuListSmokeSource({ aliases }) {
  return `import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "${aliases.ui}/drawer"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "${aliases.ui}/dropdown-menu"
import { MenuCheckboxItem, MenuGroup, MenuItem, MenuLabel, MenuList, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuShortcut, MenuSub, MenuSubContent, MenuSubTrigger } from "${aliases.ui}/shadcn-extended/menu-list"

export function MenuListSmoke() {
  const items = (
    <>
      <MenuGroup>
        <MenuLabel>Actions</MenuLabel>
        <MenuItem>Duplicate <MenuShortcut>⌘D</MenuShortcut></MenuItem>
        <MenuCheckboxItem checked>Pinned</MenuCheckboxItem>
      </MenuGroup>
      <MenuSeparator />
      <MenuRadioGroup value="list"><MenuRadioItem value="list">List</MenuRadioItem></MenuRadioGroup>
      <MenuSub><MenuSubTrigger>Share</MenuSubTrigger><MenuSubContent><MenuItem>Copy link</MenuItem></MenuSubContent></MenuSub>
    </>
  )
  return (
    <>
      <DropdownMenu><DropdownMenuTrigger>Actions</DropdownMenuTrigger><DropdownMenuContent>{items}</DropdownMenuContent></DropdownMenu>
      <Drawer><DrawerTrigger>Actions</DrawerTrigger><DrawerContent><DrawerHeader><DrawerTitle>Actions</DrawerTitle></DrawerHeader><MenuList subMode="drilldown">{items}</MenuList></DrawerContent></Drawer>
    </>
  )
}
`
}

export function buildBreadcrumbOverflowSmokeSource({ aliases }) {
  return `import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage } from "${aliases.ui}/breadcrumb"
import { BreadcrumbOverflowList } from "${aliases.ui}/shadcn-extended/breadcrumb-overflow-list"

export function BreadcrumbOverflowSmoke() {
  return (
    <Breadcrumb aria-label="Project path">
      <BreadcrumbOverflowList separator="/" triggerLabel="Parents">
        <BreadcrumbItem><BreadcrumbLink href="/">Home</BreadcrumbLink></BreadcrumbItem>
        <BreadcrumbItem><BreadcrumbLink render={<a href="/api"/>}>API</BreadcrumbLink></BreadcrumbItem>
        <BreadcrumbItem><BreadcrumbPage>Settings</BreadcrumbPage></BreadcrumbItem>
      </BreadcrumbOverflowList>
    </Breadcrumb>
  )
}
`
}

const NESTED_NAV_SECTION = `<NavSection value="products" title="Products">
          <NavSection value="tools" title="Tools">
            <NavLink render={<a href="/sdk" />}>SDK</NavLink>
          </NavSection>
        </NavSection>`

export function buildNavEntriesSmokeSource({ aliases }) {
  return `import { NavLink, NavSection } from "${aliases.ui}/shadcn-extended/nav-entries"
import { NavigationMenu, NavigationMenuList } from "${aliases.ui}/navigation-menu"
import { isNavLinkActivation } from "${aliases.lib}/dom-utils"

export function NavEntriesSmoke() {
  return (
    <NavigationMenu aria-label="Resources">
      <NavigationMenuList>
        <NavLink href="/docs" active onClick={isNavLinkActivation}>Docs</NavLink>
        ${NESTED_NAV_SECTION}
      </NavigationMenuList>
    </NavigationMenu>
  )
}
`
}

export function buildNavigationOverflowSmokeSource({ aliases }) {
  return `import { NavLink, NavSection } from "${aliases.ui}/shadcn-extended/nav-entries"
import { NavigationMenu } from "${aliases.ui}/navigation-menu"
import { NavigationMenuOverflowList, useNavigationMenuOverflow } from "${aliases.ui}/shadcn-extended/navigation-menu-overflow-list"

export function Resources() {
  const navigation = useNavigationMenuOverflow()
  return (
    <NavigationMenu {...navigation.root} className="min-w-0 max-w-none">
      <NavigationMenuOverflowList {...navigation.list} triggerLabel="More links" triggerWidth={40}>
        <NavLink href="/home" active>Home</NavLink>
        ${NESTED_NAV_SECTION}
        <NavLink render={<a href="/docs" />}>Docs</NavLink>
      </NavigationMenuOverflowList>
    </NavigationMenu>
  )
}
`
}

export function buildNavListSmokeSource(componentsJson) {
  return [
    "import {",
    "  Drawer,",
    "  DrawerContent,",
    "  DrawerHeader,",
    "  DrawerTitle,",
    "  DrawerTrigger,",
    `} from "${componentsJson.aliases.ui}/drawer"`,
    "import {",
    "  NavigationMenu,",
    "  NavigationMenuList,",
    `} from "${componentsJson.aliases.ui}/navigation-menu"`,
    "import {",
    "  NavLink,",
    "  NavList,",
    "  NavSection,",
    `} from "${componentsJson.aliases.ui}/shadcn-extended/nav-list"`,
    "",
    "export function NavListSmoke() {",
    "  const items = (",
    "    <>",
    '      <NavSection value="product" title="Product">',
    '        <NavLink href="#overview">Overview</NavLink>',
    "      </NavSection>",
    '      <NavLink href="#pricing" active>',
    "        Pricing",
    "      </NavLink>",
    "    </>",
    "  )",
    "",
    "  return (",
    "    <>",
    "      <NavigationMenu>",
    "        <NavigationMenuList>{items}</NavigationMenuList>",
    "      </NavigationMenu>",
    "      <Drawer>",
    "        <DrawerTrigger>Navigation</DrawerTrigger>",
    "        <DrawerContent>",
    "          <DrawerHeader>",
    "            <DrawerTitle>Navigation</DrawerTitle>",
    "          </DrawerHeader>",
    '          <NavList mode="drilldown">{items}</NavList>',
    "        </DrawerContent>",
    "      </Drawer>",
    "    </>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildNavbarNavListSmokeSource(componentsJson) {
  return [
    "import {",
    "  Drawer,",
    "  DrawerContent,",
    "  DrawerHeader,",
    "  DrawerTitle,",
    "  DrawerTrigger,",
    `} from "${componentsJson.aliases.ui}/drawer"`,
    "import {",
    "  Navbar,",
    "  NavbarActions,",
    "  NavbarBrand,",
    "  NavbarContent,",
    "  NavbarInset,",
    "  NavbarLabel,",
    "  NavbarLayout,",
    "  NavbarProvider,",
    `} from "${componentsJson.aliases.ui}/shadcn-extended/navbar"`,
    "import {",
    "  NavigationMenu,",
    "  NavigationMenuList,",
    `} from "${componentsJson.aliases.ui}/navigation-menu"`,
    "import {",
    "  NavLink,",
    "  NavList,",
    "  NavSection,",
    `} from "${componentsJson.aliases.ui}/shadcn-extended/nav-list"`,
    "",
    "export function NavbarNavListSmoke() {",
    "  const navItems = (",
    "    <>",
    '      <NavSection value="product" title={<NavbarLabel>Product</NavbarLabel>}>',
    '        <NavLink href="#overview">Overview</NavLink>',
    "      </NavSection>",
    '      <NavLink href="#pricing">Pricing</NavLink>',
    "    </>",
    "  )",
    "",
    "  return (",
    '    <NavbarProvider edge="top" landmark="banner">',
    "      <NavbarLayout>",
    "        <Navbar>",
    "          <NavbarContent>",
    "            <NavbarBrand>Brand</NavbarBrand>",
    "            <NavigationMenu>",
    "              <NavigationMenuList>{navItems}</NavigationMenuList>",
    "            </NavigationMenu>",
    "            <Drawer>",
    "              <DrawerTrigger>Menu</DrawerTrigger>",
    "              <DrawerContent>",
    "                <DrawerHeader>",
    "                  <DrawerTitle>Navigation</DrawerTitle>",
    "                </DrawerHeader>",
    '                <NavList mode="drilldown">{navItems}</NavList>',
    "              </DrawerContent>",
    "            </Drawer>",
    "            <NavbarActions>",
    '              <a href="#signup">Sign up</a>',
    "            </NavbarActions>",
    "          </NavbarContent>",
    "        </Navbar>",
    "        <NavbarInset>",
    "          <main>Main content</main>",
    "        </NavbarInset>",
    "      </NavbarLayout>",
    "    </NavbarProvider>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildTimePickerSmokeSource({ aliases }) {
  return `import { Time } from "@internationalized/date"
import { TimePicker, TimePickerTrigger, TimePickerValue, TimePickerContent, TimePickerPanel, TimePickerField, TimePickerSlots, TimePickerList } from "${aliases.ui}/shadcn-extended/time-picker"
export const popup = <TimePicker defaultValue={new Time(9,30)}><TimePickerTrigger><TimePickerValue /></TimePickerTrigger><TimePickerContent><TimePickerField aria-label="Time"/><TimePickerSlots /></TimePickerContent></TimePicker>
export const inline = <TimePicker><TimePickerPanel><TimePickerList /></TimePickerPanel></TimePicker>`
}

export function buildTimeRangePickerSmokeSource({ aliases }) {
  return `import { Time } from "@internationalized/date"
import { TimeRangePicker, TimeRangePickerField, TimeRangePickerList } from "${aliases.ui}/shadcn-extended/time-range-picker"
export const range = <TimeRangePicker defaultValue={{start:new Time(9), end:new Time(11)}} startName="start" endName="end"><TimeRangePickerField bound="start" aria-label="Start"/><TimeRangePickerList bound="end"/></TimeRangePicker>`
}

export function buildActionBarSmokeSource(componentsJson) {
  return [
    "import {",
    "  ActionBar,",
    "  ActionBarAction,",
    "  ActionBarClear,",
    "  ActionBarContent,",
    "  ActionBarCount,",
    "  ActionBarGroup,",
    "  ActionBarInput,",
    "  ActionBarLink,",
    "  ActionBarSeparator,",
    `} from "${componentsJson.aliases.ui}/shadcn-extended/action-bar"`,
    "",
    "export function ActionBarSmoke() {",
    "  return (",
    "    <ActionBar defaultOpen>",
    '      <ActionBarContent aria-label="Bulk actions">',
    "        <ActionBarCount count={3}>3 selected</ActionBarCount>",
    "        <ActionBarSeparator />",
    "        <ActionBarGroup>",
    "          <ActionBarAction>Archive</ActionBarAction>",
    '          <ActionBarLink href="#export">Export</ActionBarLink>',
    '          <ActionBarInput aria-label="Filter selection" />',
    "        </ActionBarGroup>",
    "        <ActionBarClear />",
    "      </ActionBarContent>",
    "    </ActionBar>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildContainerSmokeSource(componentsJson) {
  return `import { createRef } from "react"
import { Container } from "${componentsJson.aliases.ui}/shadcn-extended/container"
export function ContainerSmoke() {
  const formRef = createRef<HTMLFormElement>()
  return (
    <div>
      <Container><p>Plain article</p></Container>
      <Container rails cornerMarks><p>Crosshair rails</p></Container>
      <Container as="nav" aria-label="Container outline" rails="start" cornerMarks="brackets"><a href="#top">Top</a></Container>
      <Container as="form" ref={formRef} action="/signup" method="post" rails="end" cornerMarks="crop" data-testid="intake"><input name="email" type="email" /></Container>
    </div>
  )
}
`
}

export function buildCornerMarksSmokeSource({ aliases }) {
  return `import { CORNER_MARKS_FINISHES, CornerMarks } from "${aliases.ui}/shadcn-extended/corner-marks"
export function CornerMarksSmoke() {
  return <div><button type="button" className="relative border">Default<CornerMarks /></button>{CORNER_MARKS_FINISHES.map((finish) => (<div key={finish} className="relative border">{finish}<CornerMarks finish={finish} className="text-foreground" /></div>))}</div>
}\n`
}

export function buildDateTimePickerSmokeSource({ aliases }) {
  return `import { parseZonedDateTime } from "@internationalized/date"
import { DateTimePicker, DateTimePickerPanel, DateTimePickerCalendar, DateTimePickerContent, DateTimePickerDateField, DateTimePickerTimeField, DateTimePickerOccurrence } from "${aliases.ui}/shadcn-extended/date-time-picker"
export const inline = <DateTimePicker timeZone="Europe/Paris" defaultValue={parseZonedDateTime("2026-03-28T09:00[Europe/Paris]")}><DateTimePickerPanel><DateTimePickerDateField aria-label="Date"/><DateTimePickerTimeField aria-label="Time"/><DateTimePickerOccurrence /></DateTimePickerPanel></DateTimePicker>
export const popup = <DateTimePicker timeZone="UTC"><DateTimePickerContent><DateTimePickerCalendar /></DateTimePickerContent></DateTimePicker>`
}

export function buildFacetedFilterSmokeSource({ aliases }) {
  return `import { Checkbox as HostCheckbox } from "${aliases.ui}/checkbox"
import { Checkbox } from "${aliases.ui}/shadcn-extended/checkbox"
import { FacetedFilterSelectAll } from "${aliases.ui}/shadcn-extended/faceted-filter"

export const host = <HostCheckbox />
export const mixed = <Checkbox indeterminate />
export const selectAll = <FacetedFilterSelectAll />`
}

export const FIELD_AND_DATE_FIXTURES = {
  "time-field": ({
    aliases,
  }) => `import { TimeField } from "${aliases.ui}/shadcn-extended/time-field"
import { Time } from "@internationalized/date"
export const field = <TimeField aria-label="Time" defaultValue={new Time(9,30)} />`,
  "date-field": ({
    aliases,
  }) => `import { DateField } from "${aliases.ui}/shadcn-extended/date-field"
import { CalendarDate } from "@internationalized/date"
export const field = <DateField aria-label="Date" defaultValue={new CalendarDate(2026,1,1)} />`,
  "date-picker": ({
    aliases,
  }) => `import { DatePicker, DatePickerCalendar, DatePickerPanel, DatePickerField } from "${aliases.ui}/shadcn-extended/date-picker"
export const date = <DatePicker><DatePickerPanel><DatePickerField aria-label="Date"/><DatePickerCalendar /></DatePickerPanel></DatePicker>`,
  "date-range-picker": ({
    aliases,
  }) => `import { DateRangePicker, DateRangePickerCalendar, DateRangePickerField } from "${aliases.ui}/shadcn-extended/date-range-picker"
export const range = <DateRangePicker startName="from" endName="to"><DateRangePickerField bound="start" aria-label="Start"/><DateRangePickerCalendar /></DateRangePicker>`,
}
