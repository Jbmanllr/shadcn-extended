import path from "node:path"

import {
  ALL_CAPABILITY_ISOLATION_RULES,
  ICON_LIBRARY_PACKAGES,
  resolveTransitiveRegistryGraph,
} from "./capability-isolation.mjs"
import { FORBIDDEN_PACKAGES } from "./registry-scan.mjs"

const THIRD_PARTY_FORBIDDEN_PACKAGES = [
  "@tanstack/react-query",
  "@tanstack/react-virtual",
  "swr",
  ...FORBIDDEN_PACKAGES.filter((pkg) => pkg !== "motion/react"),
]

const ZERO_DEP_HOOK_FORBIDDEN_PACKAGES = [
  "@base-ui/react",
  "cn",
  "class-variance-authority",
  ...ICON_LIBRARY_PACKAGES,
  ...THIRD_PARTY_FORBIDDEN_PACKAGES,
]

const TIME_PICKER_FORBIDDEN_PACKAGES = [
  "date-fns",
  "react-day-picker",
  ...THIRD_PARTY_FORBIDDEN_PACKAGES,
]

const ZERO_DEP_BAR_HOOK_NAMES = [
  "use-scroll-state",
  "use-nav-indicator",
  "use-virtual-keyboard",
]

const OPT_IN_FACET_HOOK_NAMES = [
  "use-async-facet-items",
  "use-virtual-facet-list",
]

const T2_ISOLATED_OVERLAY_TARGETS = [
  "menu-list",
  "nav-list",
  "faceted-filter",
  "adaptive-faceted-filter",
  "adaptive-combobox",
  "navbar",
  "scroll-progress",
  "time-picker",
  "time-range-picker",
  "date-time-picker",
]

const T2_ISOLATED_HOOK_TARGETS = [
  ...OPT_IN_FACET_HOOK_NAMES,
  ...ZERO_DEP_BAR_HOOK_NAMES,
]

const MULTI_STYLE_ISOLATED_OVERLAY_TARGETS = [
  "navbar",
  "nav-list",
  "adaptive-time-picker",
  "adaptive-date-time-picker",
]

const ZERO_DEP_STOCK_HOST_FORBIDDEN_ITEMS = [
  "drawer",
  "sheet",
  "sidebar",
  "popover",
  "dialog",
  "navigation-menu",
  "toolbar",
]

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
    `} from "${componentsJson.aliases.ui}/navbar"`,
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

export function buildMenuListSmokeSource(componentsJson) {
  return [
    "import {",
    "  Drawer,",
    "  DrawerContent,",
    "  DrawerHeader,",
    "  DrawerTitle,",
    "  DrawerTrigger,",
    `} from "${componentsJson.aliases.ui}/drawer"`,
    "import {",
    "  DropdownMenu,",
    "  DropdownMenuContent,",
    "  DropdownMenuTrigger,",
    `} from "${componentsJson.aliases.ui}/dropdown-menu"`,
    "import {",
    "  MenuCheckboxItem,",
    "  MenuGroup,",
    "  MenuItem,",
    "  MenuLabel,",
    "  MenuList,",
    "  MenuRadioGroup,",
    "  MenuRadioItem,",
    "  MenuSeparator,",
    "  MenuShortcut,",
    "  MenuSub,",
    "  MenuSubContent,",
    "  MenuSubTrigger,",
    `} from "${componentsJson.aliases.ui}/menu-list"`,
    "",
    "export function MenuListSmoke() {",
    "  const items = (",
    "    <>",
    "      <MenuGroup>",
    "        <MenuLabel>Actions</MenuLabel>",
    "        <MenuItem>",
    "          Duplicate <MenuShortcut>⌘D</MenuShortcut>",
    "        </MenuItem>",
    "        <MenuCheckboxItem checked>Pinned</MenuCheckboxItem>",
    "      </MenuGroup>",
    "      <MenuSeparator />",
    '      <MenuRadioGroup value="list">',
    '        <MenuRadioItem value="list">List</MenuRadioItem>',
    "      </MenuRadioGroup>",
    "      <MenuSub>",
    "        <MenuSubTrigger>Share</MenuSubTrigger>",
    "        <MenuSubContent>",
    "          <MenuItem>Copy link</MenuItem>",
    "        </MenuSubContent>",
    "      </MenuSub>",
    "    </>",
    "  )",
    "",
    "  return (",
    "    <>",
    "      <DropdownMenu>",
    "        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>",
    "        <DropdownMenuContent>{items}</DropdownMenuContent>",
    "      </DropdownMenu>",
    "      <Drawer>",
    "        <DrawerTrigger>Actions</DrawerTrigger>",
    "        <DrawerContent>",
    "          <DrawerHeader>",
    "            <DrawerTitle>Actions</DrawerTitle>",
    "          </DrawerHeader>",
    '          <MenuList subMode="drilldown">{items}</MenuList>',
    "        </DrawerContent>",
    "      </Drawer>",
    "    </>",
    "  )",
    "}",
    "",
  ].join("\n")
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
    `} from "${componentsJson.aliases.ui}/nav-list"`,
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
    `} from "${componentsJson.aliases.ui}/navbar"`,
    "import {",
    "  NavigationMenu,",
    "  NavigationMenuList,",
    `} from "${componentsJson.aliases.ui}/navigation-menu"`,
    "import {",
    "  NavLink,",
    "  NavList,",
    "  NavSection,",
    `} from "${componentsJson.aliases.ui}/nav-list"`,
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

export function buildTimePickerSmokeSource(componentsJson) {
  return [
    "import {",
    "  TimePicker,",
    "  TimePickerApply,",
    "  TimePickerClear,",
    "  TimePickerColumns,",
    "  TimePickerContent,",
    "  TimePickerFooter,",
    "  TimePickerHeader,",
    "  TimePickerInput,",
    "  TimePickerList,",
    "  TimePickerNow,",
    "  TimePickerPanel,",
    "  TimePickerSlots,",
    "  TimePickerTitle,",
    "  TimePickerTrigger,",
    "  TimePickerValue,",
    `} from "${componentsJson.aliases.ui}/time-picker"`,
    "",
    "export function TimePickerSmoke() {",
    "  return (",
    "    <>",
    '      <TimePicker defaultValue="09:30" minuteStep={15}>',
    '        <TimePickerInput aria-label="Meeting time" />',
    "        <TimePickerTrigger>",
    '          <TimePickerValue placeholder="Select time" />',
    "        </TimePickerTrigger>",
    "        <TimePickerContent>",
    "          <TimePickerHeader>",
    "            <TimePickerTitle>Meeting time</TimePickerTitle>",
    "          </TimePickerHeader>",
    "          <TimePickerColumns />",
    "          <TimePickerFooter>",
    "            <TimePickerNow />",
    "            <TimePickerClear />",
    "            <TimePickerApply />",
    "          </TimePickerFooter>",
    "        </TimePickerContent>",
    "      </TimePicker>",
    '      <TimePicker defaultValue="14:00" min="09:00" max="17:00" minuteStep={30}>',
    "        <TimePickerPanel>",
    "          <TimePickerSlots />",
    "          <TimePickerList />",
    "        </TimePickerPanel>",
    "      </TimePicker>",
    "    </>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildTimeRangePickerSmokeSource(componentsJson) {
  return [
    "import {",
    "  TimeRangePicker,",
    "  TimeRangePickerApply,",
    "  TimeRangePickerClear,",
    "  TimeRangePickerContent,",
    "  TimeRangePickerDuration,",
    "  TimeRangePickerDurationPreset,",
    "  TimeRangePickerFooter,",
    "  TimeRangePickerHeader,",
    "  TimeRangePickerInput,",
    "  TimeRangePickerList,",
    "  TimeRangePickerPresets,",
    "  TimeRangePickerTab,",
    "  TimeRangePickerTabPanel,",
    "  TimeRangePickerTabs,",
    "  TimeRangePickerTabsList,",
    "  TimeRangePickerTitle,",
    "  TimeRangePickerTrigger,",
    "  TimeRangePickerValue,",
    `} from "${componentsJson.aliases.ui}/time-range-picker"`,
    "",
    "export function TimeRangePickerSmoke() {",
    "  return (",
    "    <TimeRangePicker",
    '      defaultValue={{ from: "09:00", to: "10:30" }}',
    '      durationPolicy="preserve"',
    "      minuteStep={15}",
    "    >",
    '      <TimeRangePickerInput bound="from" aria-label="Start time" />',
    '      <TimeRangePickerInput bound="to" aria-label="End time" />',
    "      <TimeRangePickerDuration />",
    "      <TimeRangePickerTrigger>",
    '        <TimeRangePickerValue placeholder="Select shift" />',
    "      </TimeRangePickerTrigger>",
    "      <TimeRangePickerContent>",
    "        <TimeRangePickerHeader>",
    "          <TimeRangePickerTitle>Shift window</TimeRangePickerTitle>",
    "        </TimeRangePickerHeader>",
    "        <TimeRangePickerPresets>",
    "          <TimeRangePickerDurationPreset durationSeconds={3600}>",
    "            1 hour",
    "          </TimeRangePickerDurationPreset>",
    "        </TimeRangePickerPresets>",
    "        <TimeRangePickerTabs>",
    "          <TimeRangePickerTabsList>",
    '            <TimeRangePickerTab bound="from" />',
    '            <TimeRangePickerTab bound="to" />',
    "          </TimeRangePickerTabsList>",
    '          <TimeRangePickerTabPanel bound="from">',
    "            <TimeRangePickerList />",
    "          </TimeRangePickerTabPanel>",
    '          <TimeRangePickerTabPanel bound="to">',
    "            <TimeRangePickerList />",
    "          </TimeRangePickerTabPanel>",
    "        </TimeRangePickerTabs>",
    "        <TimeRangePickerFooter>",
    "          <TimeRangePickerClear />",
    "          <TimeRangePickerApply />",
    "        </TimeRangePickerFooter>",
    "      </TimeRangePickerContent>",
    "    </TimeRangePicker>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildAdaptiveTimePickerSmokeSource(componentsJson) {
  return [
    "import {",
    "  AdaptiveTimePicker,",
    "  AdaptiveTimePickerApply,",
    "  AdaptiveTimePickerClear,",
    "  AdaptiveTimePickerColumns,",
    "  AdaptiveTimePickerContent,",
    "  AdaptiveTimePickerFooter,",
    "  AdaptiveTimePickerHeader,",
    "  AdaptiveTimePickerInput,",
    "  AdaptiveTimePickerList,",
    "  AdaptiveTimePickerNow,",
    "  AdaptiveTimePickerTitle,",
    "  AdaptiveTimePickerTrigger,",
    "  AdaptiveTimePickerValue,",
    `} from "${componentsJson.aliases.ui}/adaptive-time-picker"`,
    "",
    "export function AdaptiveTimePickerSmoke() {",
    "  return (",
    "    <AdaptiveTimePicker",
    '      responsive={{ base: "drawer", lg: "popover" }}',
    '      commitMode={{ drawer: "staged" }}',
    '      defaultValue="09:00"',
    "      minuteStep={15}",
    "    >",
    "      <AdaptiveTimePickerTrigger>",
    '        <AdaptiveTimePickerValue placeholder="Pick time" />',
    "      </AdaptiveTimePickerTrigger>",
    "      <AdaptiveTimePickerContent>",
    "        <AdaptiveTimePickerHeader>",
    "          <AdaptiveTimePickerTitle>Reminder time</AdaptiveTimePickerTitle>",
    '          <AdaptiveTimePickerInput aria-label="Reminder input" />',
    "        </AdaptiveTimePickerHeader>",
    "        <AdaptiveTimePickerColumns />",
    "        <AdaptiveTimePickerList />",
    "        <AdaptiveTimePickerFooter>",
    "          <AdaptiveTimePickerNow />",
    "          <AdaptiveTimePickerClear />",
    "          <AdaptiveTimePickerApply />",
    "        </AdaptiveTimePickerFooter>",
    "      </AdaptiveTimePickerContent>",
    "    </AdaptiveTimePicker>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildDateTimePickerSmokeSource(componentsJson) {
  return [
    "import {",
    "  DateTimePicker,",
    "  DateTimePickerApply,",
    "  DateTimePickerCalendar,",
    "  DateTimePickerClear,",
    "  DateTimePickerContent,",
    "  DateTimePickerFooter,",
    "  DateTimePickerHeader,",
    "  DateTimePickerNow,",
    "  DateTimePickerPanel,",
    "  DateTimePickerTimeColumns,",
    "  DateTimePickerTimeInput,",
    "  DateTimePickerTitle,",
    "  DateTimePickerTrigger,",
    "  DateTimePickerValue,",
    `} from "${componentsJson.aliases.ui}/date-time-picker"`,
    'import { resolveWallDateTime } from "@systheme/time/dst"',
    "",
    "const INITIAL_SCHEDULE = new Date(",
    "  resolveWallDateTime(",
    "    { year: 2026, month: 7, day: 15, hour: 9, minute: 30, second: 0 },",
    '    { timeZone: "America/New_York" },',
    "  ).epochMs ?? Date.UTC(2026, 6, 15, 13, 30, 0),",
    ")",
    "",
    "export function DateTimePickerSmoke() {",
    "  return (",
    "    <>",
    "      <DateTimePicker",
    "        defaultValue={INITIAL_SCHEDULE}",
    '        timeZone="America/New_York"',
    '        locale="en-US"',
    "      >",
    "        <DateTimePickerTrigger>",
    '          <DateTimePickerValue placeholder="Pick date and time" />',
    "        </DateTimePickerTrigger>",
    "        <DateTimePickerContent>",
    "          <DateTimePickerHeader>",
    "            <DateTimePickerTitle>Schedule event</DateTimePickerTitle>",
    "          </DateTimePickerHeader>",
    "          <DateTimePickerCalendar />",
    "          <DateTimePickerTimeColumns />",
    '          <DateTimePickerTimeInput aria-label="Event time" />',
    '          <DateTimePickerFooter visibility="always">',
    "            <DateTimePickerNow />",
    "            <DateTimePickerClear />",
    "            <DateTimePickerApply />",
    "          </DateTimePickerFooter>",
    "        </DateTimePickerContent>",
    "      </DateTimePicker>",
    "      <DateTimePicker",
    "        defaultValue={INITIAL_SCHEDULE}",
    '        timeZone="America/New_York"',
    '        locale="en-US"',
    "      >",
    "        <DateTimePickerPanel>",
    "          <DateTimePickerCalendar />",
    "          <DateTimePickerTimeColumns />",
    "        </DateTimePickerPanel>",
    "      </DateTimePicker>",
    "    </>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildAdaptiveDateTimePickerSmokeSource(componentsJson) {
  return [
    "import {",
    "  AdaptiveDateTimePicker,",
    "  AdaptiveDateTimePickerApply,",
    "  AdaptiveDateTimePickerCalendar,",
    "  AdaptiveDateTimePickerClear,",
    "  AdaptiveDateTimePickerContent,",
    "  AdaptiveDateTimePickerFooter,",
    "  AdaptiveDateTimePickerHeader,",
    "  AdaptiveDateTimePickerNow,",
    "  AdaptiveDateTimePickerTab,",
    "  AdaptiveDateTimePickerTabPanel,",
    "  AdaptiveDateTimePickerTabs,",
    "  AdaptiveDateTimePickerTabsList,",
    "  AdaptiveDateTimePickerTimeColumns,",
    "  AdaptiveDateTimePickerTitle,",
    "  AdaptiveDateTimePickerTrigger,",
    "  AdaptiveDateTimePickerValue,",
    `} from "${componentsJson.aliases.ui}/adaptive-date-time-picker"`,
    'import { resolveWallDateTime } from "@systheme/time/dst"',
    "",
    "const INITIAL_SCHEDULE = new Date(",
    "  resolveWallDateTime(",
    "    { year: 2026, month: 7, day: 15, hour: 9, minute: 30, second: 0 },",
    '    { timeZone: "America/New_York" },',
    "  ).epochMs ?? Date.UTC(2026, 6, 15, 13, 30, 0),",
    ")",
    "",
    "export function AdaptiveDateTimePickerSmoke() {",
    "  return (",
    "    <AdaptiveDateTimePicker",
    '      responsive={{ base: "drawer", lg: "popover" }}',
    "      defaultValue={INITIAL_SCHEDULE}",
    '      timeZone="America/New_York"',
    '      locale="en-US"',
    "    >",
    "      <AdaptiveDateTimePickerTrigger>",
    '        <AdaptiveDateTimePickerValue placeholder="Schedule" />',
    "      </AdaptiveDateTimePickerTrigger>",
    "      <AdaptiveDateTimePickerContent>",
    "        <AdaptiveDateTimePickerHeader>",
    "          <AdaptiveDateTimePickerTitle>Schedule</AdaptiveDateTimePickerTitle>",
    "        </AdaptiveDateTimePickerHeader>",
    '        <AdaptiveDateTimePickerTabs layout="auto">',
    "          <AdaptiveDateTimePickerTabsList>",
    '            <AdaptiveDateTimePickerTab value="date" />',
    '            <AdaptiveDateTimePickerTab value="time" />',
    "          </AdaptiveDateTimePickerTabsList>",
    '          <AdaptiveDateTimePickerTabPanel value="date">',
    "            <AdaptiveDateTimePickerCalendar />",
    "          </AdaptiveDateTimePickerTabPanel>",
    '          <AdaptiveDateTimePickerTabPanel value="time">',
    "            <AdaptiveDateTimePickerTimeColumns />",
    "          </AdaptiveDateTimePickerTabPanel>",
    "        </AdaptiveDateTimePickerTabs>",
    "        <AdaptiveDateTimePickerFooter>",
    "          <AdaptiveDateTimePickerNow />",
    "          <AdaptiveDateTimePickerClear />",
    "          <AdaptiveDateTimePickerApply />",
    "        </AdaptiveDateTimePickerFooter>",
    "      </AdaptiveDateTimePickerContent>",
    "    </AdaptiveDateTimePicker>",
    "  )",
    "}",
    "",
  ].join("\n")
}

function buildRegistryItemsMap(registryObj) {
  const map = new Map()
  for (const item of registryObj.items ?? []) {
    if (typeof item?.name === "string") {
      map.set(item.name, item)
    }
  }
  return map
}

function getItemBasenames(itemName, itemsByName) {
  const item = itemsByName.get(itemName)
  if (item) {
    return (item.files ?? [])
      .filter((file) => typeof file?.path === "string")
      .map((file) => path.basename(file.path))
  }
  return [`${itemName}.tsx`]
}

function deriveRequiredBasenames(itemNames, itemsByName) {
  const basenames = new Set()
  for (const itemName of itemNames) {
    const graph = resolveTransitiveRegistryGraph(itemName, itemsByName)
    for (const internalName of graph.visitedInternal) {
      for (const base of getItemBasenames(internalName, itemsByName)) {
        basenames.add(base)
      }
    }
    for (const depName of graph.registryDependencies) {
      if (!itemsByName.has(depName)) {
        basenames.add(`${depName}.tsx`)
      }
    }
  }
  return [...basenames].sort((a, b) => a.localeCompare(b, "en"))
}

function deriveForbiddenBasenames(
  itemNames,
  itemsByName,
  { includeUtilsWhenZeroDep = false } = {},
) {
  const requiredSet = new Set(deriveRequiredBasenames(itemNames, itemsByName))
  const itemNameSet = new Set(itemNames)
  const forbidden = new Set()

  const addItemBasenames = (targetName) => {
    for (const base of getItemBasenames(targetName, itemsByName)) {
      if (!requiredSet.has(base)) {
        forbidden.add(base)
      }
    }
  }

  for (const itemName of itemNames) {
    const rule = ALL_CAPABILITY_ISOLATION_RULES[itemName]
    if (!rule) {
      continue
    }

    if (rule.forbidAllRegistryDeps) {
      if (includeUtilsWhenZeroDep) {
        forbidden.add("utils.ts")
      }
      for (const [otherName, otherItem] of itemsByName.entries()) {
        if (
          !itemNameSet.has(otherName) &&
          otherItem.type !== "registry:component"
        ) {
          addItemBasenames(otherName)
        }
      }
      for (const stockHost of ZERO_DEP_STOCK_HOST_FORBIDDEN_ITEMS) {
        addItemBasenames(stockHost)
      }
    }

    if (Array.isArray(rule.allowedTransitiveRegistryDeps)) {
      const allowedSet = new Set([
        ...itemNames,
        ...rule.allowedTransitiveRegistryDeps,
      ])
      for (const [otherName, otherItem] of itemsByName.entries()) {
        if (
          !allowedSet.has(otherName) &&
          otherItem.type !== "registry:component"
        ) {
          addItemBasenames(otherName)
        }
      }
    }

    for (const forbiddenDep of rule.forbiddenTransitiveRegistryDeps ?? []) {
      addItemBasenames(forbiddenDep)
    }
  }

  return [...forbidden].sort((a, b) => a.localeCompare(b, "en"))
}

export function createZeroDepBarHookSpecs(registryObj) {
  const itemsByName = buildRegistryItemsMap(registryObj)
  return Object.freeze(
    ZERO_DEP_BAR_HOOK_NAMES.map((itemName) => {
      const files = Object.freeze(
        deriveRequiredBasenames([itemName], itemsByName),
      )
      const peerFiles = Object.freeze(
        deriveRequiredBasenames(
          ZERO_DEP_BAR_HOOK_NAMES.filter((peer) => peer !== itemName),
          itemsByName,
        ),
      )
      return Object.freeze({ itemName, files, peerFiles })
    }),
  )
}

export function buildIsolatedCapabilityFixtures({
  targets,
  mode,
  tier,
  registryObj,
}) {
  if (!registryObj) {
    throw new Error(
      "buildIsolatedCapabilityFixtures requires a registryObj argument",
    )
  }
  const itemsByName = buildRegistryItemsMap(registryObj)
  const targetOverlaySet = new Set(targets.overlays)
  const targetHookSet = new Set(targets.hooks)

  if (tier === undefined) {
    const expectedOverlays =
      mode === "t2"
        ? T2_ISOLATED_OVERLAY_TARGETS
        : mode === "multi-style"
          ? MULTI_STYLE_ISOLATED_OVERLAY_TARGETS
          : []
    const expectedHooks = mode === "t2" ? T2_ISOLATED_HOOK_TARGETS : []
    const missing = [
      ...expectedOverlays.filter((name) => !targetOverlaySet.has(name)),
      ...expectedHooks.filter((name) => !targetHookSet.has(name)),
    ]
    if (missing.length > 0) {
      throw new Error(
        `Missing isolated CLI capability fixture target(s) for mode "${mode}" (non-tiered run): ${missing.join(", ")}.`,
      )
    }
  }

  const matchesTier = (itemName) => {
    if (tier === undefined) {
      return true
    }
    const item = itemsByName.get(itemName)
    return item?.meta?.tier === undefined || item.meta.tier === tier
  }
  const hasTargetOverlay = (name) =>
    targetOverlaySet.has(name) && matchesTier(name)
  const hasTargetHook = (name) => targetHookSet.has(name) && matchesTier(name)

  const fixtures = []

  const navbarCombinedBase = {
    itemNames: ["navbar", "nav-list"],
    itemKind: "ui",
    requiredBasenames: deriveRequiredBasenames(
      ["navbar", "nav-list"],
      itemsByName,
    ),
    forbiddenBasenames: deriveForbiddenBasenames(
      ["navbar", "nav-list"],
      itemsByName,
    ),
    forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
    smokeSourceFactory: buildNavbarNavListSmokeSource,
  }

  if (mode === "t2") {
    if (hasTargetOverlay("menu-list")) {
      const requiredBasenames = deriveRequiredBasenames(
        ["menu-list"],
        itemsByName,
      )
      const forbiddenBasenames = deriveForbiddenBasenames(
        ["menu-list"],
        itemsByName,
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `menu-list-${aliasMode}`,
          itemName: "menu-list",
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: ["menu-list.tsx"],
          smokeSourceFactory: buildMenuListSmokeSource,
        })
      }
    }

    if (hasTargetOverlay("nav-list")) {
      const requiredBasenames = deriveRequiredBasenames(
        ["nav-list"],
        itemsByName,
      )
      const forbiddenBasenames = deriveForbiddenBasenames(
        ["nav-list"],
        itemsByName,
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `nav-list-${aliasMode}`,
          itemName: "nav-list",
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: ["nav-list.tsx"],
          smokeSourceFactory: buildNavListSmokeSource,
        })
      }
    }

    if (hasTargetOverlay("faceted-filter")) {
      const requiredBasenames = deriveRequiredBasenames(
        ["faceted-filter"],
        itemsByName,
      )
      const forbiddenBasenames = deriveForbiddenBasenames(
        ["faceted-filter"],
        itemsByName,
      )
      for (const variant of [
        {
          name: "faceted-filter-base-nova-standard",
          style: "base-nova",
          aliasMode: "standard",
        },
        {
          name: "faceted-filter-base-nova-tilde",
          style: "base-nova",
          aliasMode: "tilde",
        },
        {
          name: "faceted-filter-base-vega-standard",
          style: "base-vega",
          aliasMode: "standard",
        },
      ]) {
        fixtures.push({
          ...variant,
          itemName: "faceted-filter",
          itemKind: "ui",
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
        })
      }
    }

    for (const facetHook of OPT_IN_FACET_HOOK_NAMES) {
      if (!hasTargetHook(facetHook)) {
        continue
      }
      const requiredBasenames = deriveRequiredBasenames(
        [facetHook],
        itemsByName,
      )
      const forbiddenBasenames = deriveForbiddenBasenames(
        [facetHook],
        itemsByName,
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `${facetHook}-${aliasMode}`,
          itemName: facetHook,
          itemKind: "hook",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
        })
      }
    }

    if (hasTargetOverlay("adaptive-faceted-filter")) {
      fixtures.push({
        name: "adaptive-faceted-filter",
        itemName: "adaptive-faceted-filter",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["adaptive-faceted-filter"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["adaptive-faceted-filter"],
          itemsByName,
        ),
        forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
      })
    }

    if (hasTargetOverlay("adaptive-combobox")) {
      fixtures.push({
        name: "adaptive-combobox",
        itemName: "adaptive-combobox",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["adaptive-combobox"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["adaptive-combobox"],
          itemsByName,
        ),
        forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
      })
    }

    for (const spec of createZeroDepBarHookSpecs(registryObj)) {
      if (!hasTargetHook(spec.itemName)) {
        continue
      }
      const forbiddenBasenames = deriveForbiddenBasenames(
        [spec.itemName],
        itemsByName,
        { includeUtilsWhenZeroDep: true },
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `${spec.itemName}-${aliasMode}`,
          itemName: spec.itemName,
          itemKind: "hook",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          requiredBasenames: spec.files,
          forbiddenBasenames,
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: spec.files,
        })
      }
    }

    if (hasTargetOverlay("navbar")) {
      const requiredBasenames = deriveRequiredBasenames(["navbar"], itemsByName)
      const forbiddenBasenames = deriveForbiddenBasenames(
        ["navbar"],
        itemsByName,
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `navbar-${aliasMode}`,
          itemName: "navbar",
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: [
            ...ICON_LIBRARY_PACKAGES,
            ...THIRD_PARTY_FORBIDDEN_PACKAGES,
          ],
          forbidIconImportsInBasenames: requiredBasenames,
          smokeSourceFactory: buildNavbarSmokeSource,
        })
      }
    }

    if (hasTargetOverlay("scroll-progress")) {
      const requiredBasenames = deriveRequiredBasenames(
        ["scroll-progress"],
        itemsByName,
      )
      const forbiddenBasenames = deriveForbiddenBasenames(
        ["scroll-progress"],
        itemsByName,
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `scroll-progress-${aliasMode}`,
          itemName: "scroll-progress",
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: [
            ...ICON_LIBRARY_PACKAGES,
            ...THIRD_PARTY_FORBIDDEN_PACKAGES,
          ],
          forbidIconImportsInBasenames: requiredBasenames,
        })
      }
    }

    if (hasTargetOverlay("navbar") && itemsByName.has("nav-list")) {
      for (const variant of [
        {
          name: "navbar-nav-list-base-nova-standard",
          style: "base-nova",
          aliasMode: "standard",
        },
        {
          name: "navbar-nav-list-base-nova-tilde",
          style: "base-nova",
          aliasMode: "tilde",
        },
        {
          name: "navbar-nav-list-base-vega-standard",
          style: "base-vega",
          aliasMode: "standard",
        },
      ]) {
        fixtures.push({
          ...variant,
          ...navbarCombinedBase,
        })
      }
    }

    if (hasTargetOverlay("time-picker")) {
      const requiredBasenames = deriveRequiredBasenames(
        ["time-picker"],
        itemsByName,
      )
      const forbiddenBasenames = deriveForbiddenBasenames(
        ["time-picker"],
        itemsByName,
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `time-picker-${aliasMode}`,
          itemName: "time-picker",
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
          smokeSourceFactory: buildTimePickerSmokeSource,
        })
      }
    }

    if (hasTargetOverlay("time-range-picker")) {
      fixtures.push({
        name: "time-range-picker-tilde",
        itemName: "time-range-picker",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "tilde",
        requiredBasenames: deriveRequiredBasenames(
          ["time-range-picker"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["time-range-picker"],
          itemsByName,
        ),
        forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildTimeRangePickerSmokeSource,
      })
    }

    if (hasTargetOverlay("date-time-picker")) {
      const requiredBasenames = deriveRequiredBasenames(
        ["date-time-picker"],
        itemsByName,
      )
      const forbiddenBasenames = deriveForbiddenBasenames(
        ["date-time-picker"],
        itemsByName,
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `date-time-picker-${aliasMode}`,
          itemName: "date-time-picker",
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
          smokeSourceFactory: buildDateTimePickerSmokeSource,
        })
      }
    }
  } else if (mode === "multi-style") {
    if (hasTargetOverlay("navbar") && itemsByName.has("nav-list")) {
      for (const variant of [
        {
          name: "navbar-nav-list-multi-style-base-nova",
          style: "base-nova",
          aliasMode: "standard",
        },
        {
          name: "navbar-nav-list-multi-style-base-vega",
          style: "base-vega",
          aliasMode: "standard",
        },
      ]) {
        fixtures.push({
          ...variant,
          ...navbarCombinedBase,
        })
      }
    }

    if (hasTargetOverlay("adaptive-time-picker")) {
      fixtures.push({
        name: "adaptive-time-picker-multi-style-base-vega",
        itemName: "adaptive-time-picker",
        itemKind: "ui",
        style: "base-vega",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["adaptive-time-picker"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["adaptive-time-picker"],
          itemsByName,
        ),
        forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildAdaptiveTimePickerSmokeSource,
      })
    }

    if (hasTargetOverlay("adaptive-date-time-picker")) {
      fixtures.push({
        name: "adaptive-date-time-picker-multi-style-base-vega",
        itemName: "adaptive-date-time-picker",
        itemKind: "ui",
        style: "base-vega",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["adaptive-date-time-picker"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["adaptive-date-time-picker"],
          itemsByName,
        ),
        forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildAdaptiveDateTimePickerSmokeSource,
      })
    }
  }

  return fixtures
}
