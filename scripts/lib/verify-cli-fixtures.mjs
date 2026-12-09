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
  ...FORBIDDEN_PACKAGES.filter(
    (pkg) => !pkg.endsWith("/") && pkg !== "motion/react",
  ),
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
  "faceted-filter",
  "responsive-faceted-filter",
  "responsive-combobox",
  "hybrid-tooltip",
  "responsive-alert-dialog",
  "responsive-hover-card",
  "navbar",
  "scroll-progress",
  "responsive-navigation-menu",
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
  "responsive-navigation-menu",
  "responsive-time-picker",
  "responsive-date-time-picker",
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

export function buildNavbarNavigationMenuSmokeSource(componentsJson) {
  return [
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
    "  ResponsiveNavigationMenu,",
    "  ResponsiveNavigationMenuContent,",
    "  ResponsiveNavigationMenuItem,",
    "  ResponsiveNavigationMenuLink,",
    "  ResponsiveNavigationMenuList,",
    "  ResponsiveNavigationMenuMobileTrigger,",
    "  ResponsiveNavigationMenuTrigger,",
    `} from "${componentsJson.aliases.ui}/responsive-navigation-menu"`,
    "",
    "export function NavbarNavigationMenuSmoke() {",
    "  return (",
    '    <NavbarProvider edge="top" landmark="banner">',
    "      <NavbarLayout>",
    "        <Navbar>",
    "          <NavbarContent>",
    "            <NavbarBrand>Brand</NavbarBrand>",
    '            <ResponsiveNavigationMenu aria-label="Primary">',
    "              <ResponsiveNavigationMenuMobileTrigger>",
    "                Menu",
    "              </ResponsiveNavigationMenuMobileTrigger>",
    "              <ResponsiveNavigationMenuList indicator>",
    '                <ResponsiveNavigationMenuItem value="product">',
    "                  <ResponsiveNavigationMenuTrigger>",
    "                    <NavbarLabel>Product</NavbarLabel>",
    "                  </ResponsiveNavigationMenuTrigger>",
    "                  <ResponsiveNavigationMenuContent>",
    '                    <ResponsiveNavigationMenuLink href="#overview">',
    "                      Overview",
    "                    </ResponsiveNavigationMenuLink>",
    "                  </ResponsiveNavigationMenuContent>",
    "                </ResponsiveNavigationMenuItem>",
    "              </ResponsiveNavigationMenuList>",
    "            </ResponsiveNavigationMenu>",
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

export function buildResponsiveTimePickerSmokeSource(componentsJson) {
  return [
    "import {",
    "  ResponsiveTimePicker,",
    "  ResponsiveTimePickerApply,",
    "  ResponsiveTimePickerClear,",
    "  ResponsiveTimePickerColumns,",
    "  ResponsiveTimePickerContent,",
    "  ResponsiveTimePickerFooter,",
    "  ResponsiveTimePickerHeader,",
    "  ResponsiveTimePickerInput,",
    "  ResponsiveTimePickerList,",
    "  ResponsiveTimePickerNow,",
    "  ResponsiveTimePickerTitle,",
    "  ResponsiveTimePickerTrigger,",
    "  ResponsiveTimePickerValue,",
    `} from "${componentsJson.aliases.ui}/responsive-time-picker"`,
    "",
    "export function ResponsiveTimePickerSmoke() {",
    "  return (",
    "    <ResponsiveTimePicker",
    '      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}',
    '      commitMode={{ drawer: "staged", sheet: "staged" }}',
    '      defaultValue="09:00"',
    "      minuteStep={15}",
    "    >",
    "      <ResponsiveTimePickerTrigger>",
    '        <ResponsiveTimePickerValue placeholder="Pick time" />',
    "      </ResponsiveTimePickerTrigger>",
    "      <ResponsiveTimePickerContent>",
    "        <ResponsiveTimePickerHeader>",
    "          <ResponsiveTimePickerTitle>Reminder time</ResponsiveTimePickerTitle>",
    '          <ResponsiveTimePickerInput aria-label="Reminder input" />',
    "        </ResponsiveTimePickerHeader>",
    "        <ResponsiveTimePickerColumns />",
    "        <ResponsiveTimePickerList />",
    "        <ResponsiveTimePickerFooter>",
    "          <ResponsiveTimePickerNow />",
    "          <ResponsiveTimePickerClear />",
    "          <ResponsiveTimePickerApply />",
    "        </ResponsiveTimePickerFooter>",
    "      </ResponsiveTimePickerContent>",
    "    </ResponsiveTimePicker>",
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
    'import { resolveWallDateTime } from "@shadcn-extended/time/dst"',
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

export function buildResponsiveDateTimePickerSmokeSource(componentsJson) {
  return [
    "import {",
    "  ResponsiveDateTimePicker,",
    "  ResponsiveDateTimePickerApply,",
    "  ResponsiveDateTimePickerCalendar,",
    "  ResponsiveDateTimePickerClear,",
    "  ResponsiveDateTimePickerContent,",
    "  ResponsiveDateTimePickerFooter,",
    "  ResponsiveDateTimePickerHeader,",
    "  ResponsiveDateTimePickerNow,",
    "  ResponsiveDateTimePickerTab,",
    "  ResponsiveDateTimePickerTabPanel,",
    "  ResponsiveDateTimePickerTabs,",
    "  ResponsiveDateTimePickerTabsList,",
    "  ResponsiveDateTimePickerTimeColumns,",
    "  ResponsiveDateTimePickerTitle,",
    "  ResponsiveDateTimePickerTrigger,",
    "  ResponsiveDateTimePickerValue,",
    `} from "${componentsJson.aliases.ui}/responsive-date-time-picker"`,
    'import { resolveWallDateTime } from "@shadcn-extended/time/dst"',
    "",
    "const INITIAL_SCHEDULE = new Date(",
    "  resolveWallDateTime(",
    "    { year: 2026, month: 7, day: 15, hour: 9, minute: 30, second: 0 },",
    '    { timeZone: "America/New_York" },',
    "  ).epochMs ?? Date.UTC(2026, 6, 15, 13, 30, 0),",
    ")",
    "",
    "export function ResponsiveDateTimePickerSmoke() {",
    "  return (",
    "    <ResponsiveDateTimePicker",
    '      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}',
    "      defaultValue={INITIAL_SCHEDULE}",
    '      timeZone="America/New_York"',
    '      locale="en-US"',
    "    >",
    "      <ResponsiveDateTimePickerTrigger>",
    '        <ResponsiveDateTimePickerValue placeholder="Schedule" />',
    "      </ResponsiveDateTimePickerTrigger>",
    "      <ResponsiveDateTimePickerContent>",
    "        <ResponsiveDateTimePickerHeader>",
    "          <ResponsiveDateTimePickerTitle>Schedule</ResponsiveDateTimePickerTitle>",
    "        </ResponsiveDateTimePickerHeader>",
    '        <ResponsiveDateTimePickerTabs layout="auto">',
    "          <ResponsiveDateTimePickerTabsList>",
    '            <ResponsiveDateTimePickerTab value="date" />',
    '            <ResponsiveDateTimePickerTab value="time" />',
    "          </ResponsiveDateTimePickerTabsList>",
    '          <ResponsiveDateTimePickerTabPanel value="date">',
    "            <ResponsiveDateTimePickerCalendar />",
    "          </ResponsiveDateTimePickerTabPanel>",
    '          <ResponsiveDateTimePickerTabPanel value="time">',
    "            <ResponsiveDateTimePickerTimeColumns />",
    "          </ResponsiveDateTimePickerTabPanel>",
    "        </ResponsiveDateTimePickerTabs>",
    "        <ResponsiveDateTimePickerFooter>",
    "          <ResponsiveDateTimePickerNow />",
    "          <ResponsiveDateTimePickerClear />",
    "          <ResponsiveDateTimePickerApply />",
    "        </ResponsiveDateTimePickerFooter>",
    "      </ResponsiveDateTimePickerContent>",
    "    </ResponsiveDateTimePicker>",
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
  authoredBasenames = [],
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
    itemNames: ["navbar", "responsive-navigation-menu"],
    itemKind: "ui",
    requiredBasenames: deriveRequiredBasenames(
      ["navbar", "responsive-navigation-menu"],
      itemsByName,
    ),
    forbiddenBasenames: deriveForbiddenBasenames(
      ["navbar", "responsive-navigation-menu"],
      itemsByName,
    ),
    forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
    smokeSourceFactory: buildNavbarNavigationMenuSmokeSource,
  }

  if (mode === "t2") {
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

    if (hasTargetOverlay("responsive-faceted-filter")) {
      fixtures.push({
        name: "responsive-faceted-filter",
        itemName: "responsive-faceted-filter",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["responsive-faceted-filter"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["responsive-faceted-filter"],
          itemsByName,
        ),
        forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
      })
    }

    if (hasTargetOverlay("responsive-combobox")) {
      fixtures.push({
        name: "responsive-combobox",
        itemName: "responsive-combobox",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["responsive-combobox"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["responsive-combobox"],
          itemsByName,
        ),
        forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
      })
    }

    if (hasTargetOverlay("hybrid-tooltip")) {
      fixtures.push({
        name: "hybrid-tooltip",
        itemName: "hybrid-tooltip",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["hybrid-tooltip"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["hybrid-tooltip"],
          itemsByName,
        ),
      })
    }

    if (hasTargetOverlay("responsive-alert-dialog")) {
      fixtures.push({
        name: "responsive-alert-dialog",
        itemName: "responsive-alert-dialog",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["responsive-alert-dialog"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["responsive-alert-dialog"],
          itemsByName,
        ),
        forbidPackageJsonDeps: ICON_LIBRARY_PACKAGES,
        installHostIconLibraryForTypecheck: true,
        forbidIconImportsInBasenames: [...authoredBasenames],
      })
    }

    if (hasTargetOverlay("responsive-hover-card")) {
      fixtures.push({
        name: "responsive-hover-card",
        itemName: "responsive-hover-card",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["responsive-hover-card"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["responsive-hover-card"],
          itemsByName,
        ),
        forbidPackageJsonDeps: [
          ...ICON_LIBRARY_PACKAGES,
          ...THIRD_PARTY_FORBIDDEN_PACKAGES,
        ],
        installHostIconLibraryForTypecheck: true,
        forbidIconImportsInBasenames: [...authoredBasenames],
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

    if (
      hasTargetOverlay("navbar") &&
      hasTargetOverlay("responsive-navigation-menu")
    ) {
      for (const variant of [
        {
          name: "navbar-nav-menu-base-nova-standard",
          style: "base-nova",
          aliasMode: "standard",
        },
        {
          name: "navbar-nav-menu-base-nova-tilde",
          style: "base-nova",
          aliasMode: "tilde",
        },
        {
          name: "navbar-nav-menu-base-vega-standard",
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
    if (
      hasTargetOverlay("navbar") &&
      hasTargetOverlay("responsive-navigation-menu")
    ) {
      for (const variant of [
        {
          name: "navbar-nav-menu-multi-style-base-nova",
          style: "base-nova",
          aliasMode: "standard",
        },
        {
          name: "navbar-nav-menu-multi-style-base-vega",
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

    if (hasTargetOverlay("responsive-time-picker")) {
      fixtures.push({
        name: "responsive-time-picker-multi-style-base-vega",
        itemName: "responsive-time-picker",
        itemKind: "ui",
        style: "base-vega",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["responsive-time-picker"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["responsive-time-picker"],
          itemsByName,
        ),
        forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildResponsiveTimePickerSmokeSource,
      })
    }

    if (hasTargetOverlay("responsive-date-time-picker")) {
      fixtures.push({
        name: "responsive-date-time-picker-multi-style-base-vega",
        itemName: "responsive-date-time-picker",
        itemKind: "ui",
        style: "base-vega",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["responsive-date-time-picker"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["responsive-date-time-picker"],
          itemsByName,
        ),
        forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildResponsiveDateTimePickerSmokeSource,
      })
    }
  }

  return fixtures
}
