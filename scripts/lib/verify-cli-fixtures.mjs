import path from "node:path"

import {
  ALL_CAPABILITY_ISOLATION_RULES,
  ICON_LIBRARY_PACKAGES,
  resolveTransitiveRegistryGraph,
} from "./capability-isolation.mjs"
import {
  extractCssRuleBlocks,
  normalizeCssDeclarationValue,
  normalizeCssFragment,
  parseCssDeclarationMap,
  splitTopLevelCssSelectors,
  stripCssComments,
} from "./css-syntax.mjs"
import { FORBIDDEN_PACKAGES } from "./registry-scan.mjs"
import {
  buildActionBarSmokeSource,
  buildAdaptiveDialogSheetCssSmokeSource,
  buildBreadcrumbOverflowSmokeSource,
  buildContainerSmokeSource,
  buildCornerContainerGridSmokeSource,
  buildCornerMarksSmokeSource,
  buildDateTimePickerSmokeSource,
  buildDrawerKeyboardShellSmokeSource,
  buildGridIntersectionsSmokeSource,
  buildGridSmokeSource,
  buildMenuListSmokeSource,
  buildNavbarNavListSmokeSource,
  buildNavbarSmokeSource,
  buildNavEntriesSmokeSource,
  buildNavigationOverflowSmokeSource,
  buildNavListSmokeSource,
  buildPatternsSmokeSource,
  buildSectionSmokeSource,
  buildTimePickerSmokeSource,
  buildTimeRangePickerSmokeSource,
  FIELD_AND_DATE_FIXTURES,
} from "./verify-cli-smoke-sources.mjs"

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

const ZERO_DEP_CORE_HOOK_NAMES = ["use-staged-value"]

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
  "adaptive",
  "container",
  "corner-marks",
  "grid",
  "section",
  "drawer-keyboard-shell",
  "action-bar",
  "menu-list",
  "nav-entries",
  "navigation-menu-overflow-list",
  "nav-list",
  "breadcrumb-overflow-list",
  "faceted-filter",
  "navbar",
  "scroll-progress",
  "time-picker",
  "time-range-picker",
  "date-field",
  "time-field",
  "date-picker",
  "date-range-picker",
  "date-time-picker",
]

const T2_ISOLATED_HOOK_TARGETS = [
  "use-adaptive-overlay",
  ...ZERO_DEP_CORE_HOOK_NAMES,
  ...OPT_IN_FACET_HOOK_NAMES,
  ...ZERO_DEP_BAR_HOOK_NAMES,
]

const T2_ISOLATED_STYLE_TARGETS = ["adaptive-overlay-css", "patterns"]

const HOST_SEED_CSS = `@import "tailwindcss";
@import "tw-animate-css";
:root { --border: oklch(0.922 0 0); --background: oklch(1 0 0); }
.dark { --border: oklch(1 0 0 / 10%); --background: oklch(0.145 0 0); }
.host-custom-band { border-color: var(--border); }
`

const HOST_SEED_REQUIRED_RULES = Object.freeze([
  {
    selector: ":root",
    declarations: {
      "--border": "oklch(0.922 0 0)",
      "--background": "oklch(1 0 0)",
    },
  },
  {
    selector: ".dark",
    declarations: {
      "--border": "oklch(1 0 0 / 10%)",
      "--background": "oklch(0.145 0 0)",
    },
  },
  {
    selector: ".host-custom-band",
    declarations: { "border-color": "var(--border)" },
  },
])

const ADAPTIVE_OVERLAY_REQUIRED_CSS_RULES = Object.freeze([
  Object.freeze({
    selector:
      '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])',
    declarations: Object.freeze({ display: "none" }),
  }),
  Object.freeze({
    selector:
      '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal])',
    declarations: Object.freeze({ display: "none" }),
  }),
  Object.freeze({
    atRules: Object.freeze(["@media (any-pointer: coarse)"]),
    selector:
      ':where([data-slot="dialog-content"] > [data-slot="dialog-close"])::after',
    declarations: Object.freeze({
      "min-width": "2.75rem",
      "min-height": "2.75rem",
    }),
  }),
  Object.freeze({
    atRules: Object.freeze(["@media (any-pointer: coarse)"]),
    selector:
      ':where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after',
    declarations: Object.freeze({
      "min-width": "2.75rem",
      "min-height": "2.75rem",
    }),
  }),
  Object.freeze({
    atRules: Object.freeze(["@media (prefers-reduced-motion: reduce)"]),
    selector: '[data-slot="dialog-overlay"]',
    declarations: Object.freeze({
      animation: "none",
      "animation-duration": "0s",
      transition: "none",
      "transition-duration": "0s",
    }),
  }),
  Object.freeze({
    selector: "[data-adaptive-swapped][data-open]",
    declarations: Object.freeze({
      animation: "none",
      "animation-duration": "0s",
      "transition-duration": "0s",
    }),
  }),
  Object.freeze({
    selector: "[data-adaptive-swapped][data-starting-style]",
    declarations: Object.freeze({
      animation: "none",
      "animation-duration": "0s",
      "transition-duration": "0s",
    }),
  }),
])

const DRAWER_ENDING_STYLE_CSS_RULE = Object.freeze({
  selector: '[data-slot="drawer-popup"][data-ending-style]',
  declarations: Object.freeze({
    "transition-property": "transform, opacity, filter",
  }),
})

function requiredCssRulesFromItem(item) {
  const rules = []
  const visit = (obj, atRules) => {
    for (const [key, val] of Object.entries(obj ?? {})) {
      if (!val || typeof val !== "object" || Array.isArray(val)) continue
      if (key.trim().startsWith("@")) {
        visit(val, [...atRules, key.trim()])
        continue
      }
      const flat = Object.fromEntries(
        Object.entries(val).filter(([, v]) => typeof v === "string"),
      )
      if (Object.keys(flat).length > 0) {
        const frozenAtRules =
          atRules.length > 0 ? Object.freeze(atRules) : undefined
        const frozenDeclarations = Object.freeze(flat)
        const selectors = splitTopLevelCssSelectors(key)
        for (const selector of selectors.length > 0 ? selectors : [key]) {
          rules.push(
            Object.freeze({
              ...(frozenAtRules ? { atRules: frozenAtRules } : {}),
              selector,
              declarations: frozenDeclarations,
            }),
          )
        }
      }
    }
  }
  visit(item?.css, [])
  return Object.freeze(rules)
}

const MULTI_STYLE_ISOLATED_OVERLAY_TARGETS = [
  "grid",
  "navbar",
  "nav-list",
  "time-picker",
  "date-time-picker",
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

function normalizeCssMatchKey(fragment) {
  return normalizeCssFragment(fragment).replaceAll("'", '"')
}

function normalizeCssMatchDeclarationValue(value) {
  return normalizeCssDeclarationValue(value).replaceAll("'", '"').toLowerCase()
}

function filterConditionalAtRules(atRules) {
  return atRules
    .filter((rule) => !/^@layer\b/i.test(rule))
    .map((rule) => normalizeCssMatchKey(rule).toLowerCase())
}

export function validateInstalledConsumerCss(
  cssSource,
  { requiredCssRules = [], forbiddenCssSelectors = [] } = {},
) {
  const errors = []
  const blocks = extractCssRuleBlocks(stripCssComments(cssSource))
  const declsByRuleKey = new Map()
  const ruleCounts = new Map()
  const presentSelectors = new Set()

  for (const { prelude, directDecls, atRules } of blocks) {
    const parsedDecls = parseCssDeclarationMap(directDecls)
    const atKey = filterConditionalAtRules(atRules).join(" | ")
    for (const sel of splitTopLevelCssSelectors(prelude)) {
      const normalizedSel = normalizeCssMatchKey(sel)
      presentSelectors.add(normalizedSel)
      const ruleKey = `${atKey} :: ${normalizedSel}`
      ruleCounts.set(ruleKey, (ruleCounts.get(ruleKey) ?? 0) + 1)
      let merged = declsByRuleKey.get(ruleKey)
      if (!merged) {
        merged = new Map()
        declsByRuleKey.set(ruleKey, merged)
      }
      for (const [prop, val] of parsedDecls) {
        merged.set(prop, val.replaceAll("'", '"').toLowerCase())
      }
    }
  }

  for (const rule of requiredCssRules) {
    const expectedAtKey = filterConditionalAtRules(rule.atRules ?? []).join(
      " | ",
    )
    const context = expectedAtKey ? ` inside ${expectedAtKey}` : ""
    const expectedSelectors = splitTopLevelCssSelectors(rule.selector)
    for (const expectedSelector of expectedSelectors.length > 0
      ? expectedSelectors
      : [rule.selector]) {
      const normalizedSel = normalizeCssMatchKey(expectedSelector)
      const ruleKey = `${expectedAtKey} :: ${normalizedSel}`
      const actualDecls = declsByRuleKey.get(ruleKey)
      if (!actualDecls) {
        errors.push(
          `Consumer CSS missing required selector "${expectedSelector}"${context}.`,
        )
        continue
      }
      const copyCount = ruleCounts.get(ruleKey) ?? 0
      if (copyCount > 1) {
        errors.push(
          `Consumer CSS contains duplicate rule (${copyCount} copies) for selector "${expectedSelector}"${context}.`,
        )
      }
      for (const [prop, expectedVal] of Object.entries(
        rule.declarations ?? {},
      )) {
        const actualVal = actualDecls.get(prop.toLowerCase())
        const normalizedExpected =
          normalizeCssMatchDeclarationValue(expectedVal)
        if (actualVal !== normalizedExpected) {
          errors.push(
            `Consumer CSS declaration "${prop}" on "${expectedSelector}"${context} expected "${normalizedExpected}", got ${actualVal === undefined ? "missing" : `"${actualVal}"`}.`,
          )
        }
      }
    }
  }

  for (const forbiddenSelector of forbiddenCssSelectors) {
    const normalizedForbidden = normalizeCssMatchKey(forbiddenSelector)
    if (presentSelectors.has(normalizedForbidden)) {
      errors.push(
        `Consumer CSS contains forbidden selector "${forbiddenSelector}".`,
      )
    }
  }

  return errors
}

function buildFacetedFilterSmokeSource({ aliases }) {
  return `import { Checkbox as HostCheckbox } from "${aliases.ui}/checkbox"
import { Checkbox } from "${aliases.ui}/shadcn-extended/checkbox"
import { FacetedFilterSelectAll } from "${aliases.ui}/shadcn-extended/faceted-filter"

export const host = <HostCheckbox />
export const mixed = <Checkbox indeterminate />
export const selectAll = <FacetedFilterSelectAll />`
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

function resolveRootFiles(itemName, itemsByName) {
  const graph = resolveTransitiveRegistryGraph(itemName, itemsByName)
  const basenames = new Set()
  const stock = new Set()
  const extended = new Set()
  for (const internalName of graph.visitedInternal) {
    for (const file of itemsByName.get(internalName).files ?? []) {
      if (typeof file?.path === "string")
        basenames.add(path.basename(file.path))
      if (
        typeof file?.target === "string" &&
        path.posix.dirname(file.target) === "@ui/shadcn-extended"
      ) {
        extended.add(path.posix.basename(file.target))
      }
    }
  }
  for (const depName of graph.registryDependencies) {
    if (!itemsByName.has(depName)) {
      const base = `${depName}.tsx`
      stock.add(base)
      basenames.add(base)
    }
  }
  return { basenames, stock, extended }
}

function deriveForbiddenBasenames(
  itemNames,
  itemsByName,
  requiredSet,
  includeUtilsWhenZeroDep,
) {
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

export function planIsolatedFixtures({
  available,
  itemsByName,
  requested = [],
}) {
  const names = new Set(requested)
  const availableNames = available.map((fixture) => fixture.name)
  const unknown = [...names].filter((name) => !availableNames.includes(name))
  if (unknown.length) {
    throw new Error(
      `Unknown --fixture name(s): ${unknown.join(", ")} (available: ${availableNames.join(", ")})`,
    )
  }
  const selected = names.size
    ? available.filter(({ name }) => names.has(name))
    : available
  const filesByRoot = new Map()
  const basenamesByRule = new Map()

  function planBasenames(roots, basenameRoots, includeUtilsWhenZeroDep) {
    // Install order matters for steps, but ordinary file rules use a set of roots.
    const itemNames = (basenameRoots ?? [...roots]).toSorted()
    const requiredRoots = itemNames.filter((name) => roots.has(name))
    const key = JSON.stringify([
      itemNames,
      requiredRoots,
      Boolean(includeUtilsWhenZeroDep),
    ])
    const cached = basenamesByRule.get(key)
    if (cached) return cached

    const required = new Set()
    for (const root of requiredRoots) {
      for (const base of filesByRoot.get(root).basenames) required.add(base)
    }
    const plan = {
      requiredBasenames: [...required].sort((a, b) => a.localeCompare(b, "en")),
      forbiddenBasenames: deriveForbiddenBasenames(
        itemNames,
        itemsByName,
        required,
        includeUtilsWhenZeroDep,
      ),
    }
    basenamesByRule.set(key, plan)
    return plan
  }

  return selected.map(
    ({
      basenameRoots,
      includeUtilsWhenZeroDep,
      forbidIconImportsInBasenames,
      ...fixture
    }) => {
      const roots = new Set(fixture.installSteps.flat())
      const stock = new Set()
      const extended = new Set()
      for (const root of roots) {
        if (!filesByRoot.has(root)) {
          filesByRoot.set(root, resolveRootFiles(root, itemsByName))
        }
        const files = filesByRoot.get(root)
        for (const base of files.stock) stock.add(base)
        for (const base of files.extended) extended.add(base)
      }
      const plan = planBasenames(roots, basenameRoots, includeUtilsWhenZeroDep)
      const requiredBasenames = fixture.expectZeroNewFiles
        ? []
        : plan.requiredBasenames
      return {
        ...fixture,
        requiredBasenames,
        pairedBasenames: stock.intersection(extended),
        forbiddenBasenames: plan.forbiddenBasenames,
        forbidIconImportsInBasenames:
          forbidIconImportsInBasenames === "required"
            ? requiredBasenames
            : forbidIconImportsInBasenames,
      }
    },
  )
}

const LAYOUT_FORBIDDEN_PACKAGES = [
  "@base-ui/react",
  ...ICON_LIBRARY_PACKAGES,
  ...THIRD_PARTY_FORBIDDEN_PACKAGES,
]

function gridFixtures(itemsByName, mode) {
  const variants =
    mode === "t2"
      ? ["standard", "tilde"].map((aliasMode) => ({
          suffix: aliasMode,
          style: "base-nova",
          aliasMode,
        }))
      : [
          {
            suffix: "multi-style-base-vega",
            style: "base-vega",
            aliasMode: "standard",
          },
        ]
  const shared = {
    itemKind: "ui",
    initialCss: HOST_SEED_CSS,
    expectManualCssParity: true,
    forbidPackageJsonDeps: LAYOUT_FORBIDDEN_PACKAGES,
  }
  const grid = {
    ...shared,
    forbidIconImportsInBasenames: ["grid.tsx", "grid-parts.tsx"],
    requiredCssRules: [
      ...requiredCssRulesFromItem(itemsByName.get("patterns")),
      ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
      ...requiredCssRulesFromItem(itemsByName.get("grid")),
      ...HOST_SEED_REQUIRED_RULES,
    ],
    smokeSourceFactory: buildGridSmokeSource,
  }
  const fixtures = variants.map(({ suffix, ...variant }) => ({
    ...grid,
    ...variant,
    name: `grid-${suffix}`,
    installSteps: [["grid"]],
  }))
  if (mode === "t2" && itemsByName.has("patterns")) {
    for (const [first, second] of [
      ["patterns", "grid"],
      ["grid", "patterns"],
    ]) {
      fixtures.push({
        ...grid,
        name: `grid-${first}-then-${second}`,
        installSteps: [[first], [second]],
        basenameRoots: ["grid"],
        style: "base-nova",
        aliasMode: "standard",
        forbidIconImportsInBasenames: [
          ...grid.forbidIconImportsInBasenames,
          "grid-marks.tsx",
        ],
      })
    }
  }
  if (itemsByName.has("corner-marks") && itemsByName.has("container")) {
    const names = ["corner-marks", "container", "grid"]
    const requiredCssRules = [
      ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
      ...requiredCssRulesFromItem(itemsByName.get("container")),
      ...requiredCssRulesFromItem(itemsByName.get("patterns")),
      ...requiredCssRulesFromItem(itemsByName.get("grid")),
      ...HOST_SEED_REQUIRED_RULES,
    ]
    for (const [prefix, order] of [
      ["corner-container-grid", names],
      ["grid-container-corner", names.toReversed()],
    ]) {
      for (const { suffix, ...variant } of variants) {
        fixtures.push({
          ...shared,
          ...variant,
          name: `${prefix}-${suffix}`,
          installSteps: order.map((name) => [name]),
          forbidIconImportsInBasenames: "required",
          requiredCssRules,
          smokeSourceFactory: buildCornerContainerGridSmokeSource,
        })
      }
    }
  }
  return fixtures
}

export function buildIsolatedCapabilityFixtures({
  targets,
  mode,
  tier,
  registryObj,
  fixtures: requested = [],
}) {
  if (!registryObj) {
    throw new Error(
      "buildIsolatedCapabilityFixtures requires a registryObj argument",
    )
  }
  const itemsByName = buildRegistryItemsMap(registryObj)
  const targetOverlaySet = new Set(targets.overlays)
  const targetHookSet = new Set(targets.hooks)
  const targetStyleSet = new Set(targets.styles ?? [])

  if (tier === undefined) {
    const expectedOverlays =
      mode === "t2"
        ? T2_ISOLATED_OVERLAY_TARGETS
        : mode === "multi-style"
          ? MULTI_STYLE_ISOLATED_OVERLAY_TARGETS
          : []
    const expectedHooks = mode === "t2" ? T2_ISOLATED_HOOK_TARGETS : []
    const expectedStyles = mode === "t2" ? T2_ISOLATED_STYLE_TARGETS : []
    const missing = [
      ...expectedOverlays.filter((name) => !targetOverlaySet.has(name)),
      ...expectedHooks.filter((name) => !targetHookSet.has(name)),
      ...expectedStyles.filter((name) => !targetStyleSet.has(name)),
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
  const hasTargetStyle = (name) => targetStyleSet.has(name) && matchesTier(name)

  const fixtures = []
  const pushUiAliasPair = (itemName, rest) => {
    for (const aliasMode of ["standard", "tilde"]) {
      fixtures.push({
        name: `${itemName}-${aliasMode}`,
        installSteps: [[itemName]],
        itemKind: "ui",
        style: "base-nova",
        aliasMode,
        forbidIconImportsInBasenames: "required",
        ...rest,
      })
    }
  }

  const navbarCombinedBase = {
    installSteps: [["navbar", "nav-list"]],
    itemKind: "ui",
    forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
    installHostIconLibraryForTypecheck: true,
    smokeSourceFactory: buildNavbarNavListSmokeSource,
  }

  if (mode === "t2") {
    if (hasTargetStyle("patterns")) {
      fixtures.push({
        name: "patterns-standard",
        includeUtilsWhenZeroDep: true,
        installSteps: [["patterns"]],
        itemKind: "style",
        style: "base-nova",
        aliasMode: "standard",
        includeBaseShadcnDeps: false,
        initialCss: HOST_SEED_CSS,
        expectZeroNewFiles: true,
        expectUnchangedPackages: true,
        expectManualCssParity: true,
        forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
        requiredCssRules: [
          ...requiredCssRulesFromItem(itemsByName.get("patterns")),
          ...HOST_SEED_REQUIRED_RULES,
        ],
        forbiddenCssSelectors: [
          '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])',
        ],
        smokeSourceFactory: buildPatternsSmokeSource,
      })
    }

    if (
      hasTargetOverlay("adaptive") &&
      hasTargetHook("use-adaptive-overlay") &&
      hasTargetStyle("adaptive-overlay-css")
    ) {
      const zeroDrawerItems = [
        "adaptive",
        "use-adaptive-overlay",
        "adaptive-overlay-css",
      ]
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `adaptive-dialog-sheet-css-${aliasMode}`,
          installSteps: [zeroDrawerItems],
          includeUtilsWhenZeroDep: true,
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: "required",
          requiredCssRules: ADAPTIVE_OVERLAY_REQUIRED_CSS_RULES,
          forbiddenCssSelectors: [DRAWER_ENDING_STYLE_CSS_RULE.selector],
          smokeSourceFactory: buildAdaptiveDialogSheetCssSmokeSource,
        })
      }
    }

    if (hasTargetOverlay("container")) {
      const containerCssRules = [
        ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
        ...requiredCssRulesFromItem(itemsByName.get("container")),
        ...HOST_SEED_REQUIRED_RULES,
      ]
      pushUiAliasPair("container", {
        includeUtilsWhenZeroDep: true,
        includeBaseShadcnDeps: false,
        initialCss: HOST_SEED_CSS,
        expectManualCssParity: true,
        forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
        requiredCssRules: containerCssRules,
        smokeSourceFactory: buildContainerSmokeSource,
      })

      if (itemsByName.has("corner-marks")) {
        for (const [fixtureName, installSteps] of [
          [
            "corner-marks-then-container-standard",
            [["corner-marks"], ["container"]],
          ],
          [
            "container-then-corner-marks-standard",
            [["container"], ["corner-marks"]],
          ],
        ]) {
          fixtures.push({
            name: fixtureName,
            includeUtilsWhenZeroDep: true,
            installSteps,
            itemKind: "ui",
            style: "base-nova",
            aliasMode: "standard",
            includeBaseShadcnDeps: false,
            initialCss: HOST_SEED_CSS,
            expectManualCssParity: true,
            forbidIconImportsInBasenames: "required",
            forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
            requiredCssRules: containerCssRules,
            smokeSourceFactory: buildContainerSmokeSource,
          })
        }
      }
    }

    if (hasTargetOverlay("section")) {
      pushUiAliasPair("section", {
        initialCss: HOST_SEED_CSS,
        expectManualCssParity: true,
        forbidPackageJsonDeps: LAYOUT_FORBIDDEN_PACKAGES,
        forbidIconImportsInBasenames: ["section.tsx"],
        requiredCssRules: [
          ...requiredCssRulesFromItem(itemsByName.get("section")),
          ...HOST_SEED_REQUIRED_RULES,
        ],
        smokeSourceFactory: buildSectionSmokeSource,
      })
    }

    if (hasTargetOverlay("grid")) {
      fixtures.push(...gridFixtures(itemsByName, mode))
    }

    if (hasTargetOverlay("grid-intersections")) {
      const giCssRules = [
        ...requiredCssRulesFromItem(itemsByName.get("patterns")),
        ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
        ...requiredCssRulesFromItem(itemsByName.get("grid")),
        ...requiredCssRulesFromItem(itemsByName.get("grid-intersections")),
        ...HOST_SEED_REQUIRED_RULES,
      ]
      pushUiAliasPair("grid-intersections", {
        initialCss: HOST_SEED_CSS,
        expectManualCssParity: true,
        forbidPackageJsonDeps: LAYOUT_FORBIDDEN_PACKAGES,
        forbidIconImportsInBasenames: [
          "grid.tsx",
          "grid-intersections.tsx",
          "grid-intersections-marks.tsx",
        ],
        requiredCssRules: giCssRules,
        smokeSourceFactory: buildGridIntersectionsSmokeSource,
      })
      if (itemsByName.has("grid")) {
        fixtures.push({
          name: "grid-then-grid-intersections",
          installSteps: [["grid"], ["grid-intersections"]],
          basenameRoots: ["grid-intersections"],
          itemKind: "ui",
          style: "base-nova",
          aliasMode: "standard",
          initialCss: HOST_SEED_CSS,
          expectManualCssParity: true,
          forbidPackageJsonDeps: LAYOUT_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: [
            "grid.tsx",
            "grid-intersections.tsx",
            "grid-intersections-marks.tsx",
          ],
          requiredCssRules: giCssRules,
          smokeSourceFactory: buildGridIntersectionsSmokeSource,
        })
      }
    }

    if (hasTargetOverlay("drawer-keyboard-shell")) {
      pushUiAliasPair("drawer-keyboard-shell", {
        forbidPackageJsonDeps: [
          ...ICON_LIBRARY_PACKAGES,
          ...THIRD_PARTY_FORBIDDEN_PACKAGES,
        ],
        forbidIconImportsInBasenames: ["drawer-keyboard-shell.tsx"],
        requiredCssRules: [
          ...ADAPTIVE_OVERLAY_REQUIRED_CSS_RULES,
          DRAWER_ENDING_STYLE_CSS_RULE,
        ],
        smokeSourceFactory: buildDrawerKeyboardShellSmokeSource,
      })
    }

    if (hasTargetOverlay("action-bar")) {
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `action-bar-${aliasMode}`,
          installSteps: [["action-bar"]],
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          forbidPackageJsonDeps: [
            ...ICON_LIBRARY_PACKAGES,
            ...THIRD_PARTY_FORBIDDEN_PACKAGES,
          ],
          forbidIconImportsInBasenames: ["action-bar.tsx"],
          smokeSourceFactory: buildActionBarSmokeSource,
        })
      }
    }

    for (const coreHook of ZERO_DEP_CORE_HOOK_NAMES) {
      if (!hasTargetHook(coreHook)) {
        continue
      }
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `${coreHook}-${aliasMode}`,
          installSteps: [[coreHook]],
          includeUtilsWhenZeroDep: true,
          itemKind: "hook",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: "required",
        })
      }
    }

    if (hasTargetOverlay("menu-list")) {
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `menu-list-${aliasMode}`,
          installSteps: [["menu-list"]],
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: ["menu-list.tsx"],
          installHostIconLibraryForTypecheck: true,
          smokeSourceFactory: buildMenuListSmokeSource,
        })
      }
    }

    for (const [itemName, smokeSourceFactory] of [
      ["nav-entries", buildNavEntriesSmokeSource],
      ["navigation-menu-overflow-list", buildNavigationOverflowSmokeSource],
      ["nav-list", buildNavListSmokeSource],
      ["breadcrumb-overflow-list", buildBreadcrumbOverflowSmokeSource],
    ]) {
      if (!hasTargetOverlay(itemName)) continue
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `${itemName}-${aliasMode}`,
          installSteps: [[itemName]],
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: [`${itemName}.tsx`],
          installHostIconLibraryForTypecheck: true,
          smokeSourceFactory,
        })
      }
    }

    if (hasTargetOverlay("faceted-filter")) {
      const itemName = "faceted-filter"
      for (const [style, aliasMode] of [
        ["base-nova", "standard"],
        ["base-nova", "tilde"],
        ["base-vega", "standard"],
      ]) {
        fixtures.push({
          name: `${itemName}-${style}-${aliasMode}`,
          style,
          aliasMode,
          installSteps: [[itemName]],
          itemKind: "ui",
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
          smokeSourceFactory: buildFacetedFilterSmokeSource,
        })
      }
    }

    for (const facetHook of OPT_IN_FACET_HOOK_NAMES) {
      if (!hasTargetHook(facetHook)) {
        continue
      }
      const requiredPackageJsonDeps =
        facetHook === "use-virtual-facet-list"
          ? ["@tanstack/react-virtual"]
          : []
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `${facetHook}-${aliasMode}`,
          installSteps: [[facetHook]],
          itemKind: "hook",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          requiredPackageJsonDeps,
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES.filter(
            (dep) => !requiredPackageJsonDeps.includes(dep),
          ),
        })
      }
    }

    for (const itemName of ZERO_DEP_BAR_HOOK_NAMES) {
      if (!hasTargetHook(itemName)) {
        continue
      }
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `${itemName}-${aliasMode}`,
          installSteps: [[itemName]],
          includeUtilsWhenZeroDep: true,
          itemKind: "hook",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: "required",
        })
      }
    }

    if (hasTargetOverlay("navbar")) {
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `navbar-${aliasMode}`,
          installSteps: [["navbar"]],
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          forbidPackageJsonDeps: [
            ...ICON_LIBRARY_PACKAGES,
            ...THIRD_PARTY_FORBIDDEN_PACKAGES,
          ],
          forbidIconImportsInBasenames: "required",
          smokeSourceFactory: buildNavbarSmokeSource,
        })
      }
    }

    if (hasTargetOverlay("scroll-progress")) {
      pushUiAliasPair("scroll-progress", {
        forbidPackageJsonDeps: [
          ...ICON_LIBRARY_PACKAGES,
          ...THIRD_PARTY_FORBIDDEN_PACKAGES,
        ],
      })
    }

    if (hasTargetOverlay("corner-marks")) {
      pushUiAliasPair("corner-marks", {
        includeUtilsWhenZeroDep: true,
        includeBaseShadcnDeps: false,
        initialCss: HOST_SEED_CSS,
        expectManualCssParity: true,
        forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
        requiredCssRules: [
          ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
          ...HOST_SEED_REQUIRED_RULES,
        ],
        smokeSourceFactory: buildCornerMarksSmokeSource,
      })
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
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `time-picker-${aliasMode}`,
          installSteps: [["time-picker"]],
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
          smokeSourceFactory: buildTimePickerSmokeSource,
        })
      }
    }

    for (const [itemName, smokeSourceFactory] of Object.entries(
      FIELD_AND_DATE_FIXTURES,
    )) {
      if (!hasTargetOverlay(itemName)) continue
      fixtures.push({
        name: itemName + "-tilde",
        installSteps: [[itemName]],
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "tilde",
        forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
        smokeSourceFactory,
      })
    }

    if (hasTargetOverlay("time-range-picker")) {
      fixtures.push({
        name: "time-range-picker-tilde",
        installSteps: [["time-range-picker"]],
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "tilde",
        forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildTimeRangePickerSmokeSource,
      })
    }

    if (hasTargetOverlay("date-time-picker")) {
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `date-time-picker-${aliasMode}`,
          installSteps: [["date-time-picker"]],
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
          smokeSourceFactory: buildDateTimePickerSmokeSource,
        })
      }
    }
  } else if (mode === "multi-style") {
    if (hasTargetOverlay("grid")) {
      fixtures.push(...gridFixtures(itemsByName, mode))
    }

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

    if (hasTargetOverlay("time-picker")) {
      fixtures.push({
        name: "time-picker-multi-style-base-vega",
        installSteps: [["time-picker"]],
        itemKind: "ui",
        style: "base-vega",
        aliasMode: "standard",
        forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildTimePickerSmokeSource,
      })
    }

    if (hasTargetOverlay("date-time-picker")) {
      fixtures.push({
        name: "date-time-picker-multi-style-base-vega",
        installSteps: [["date-time-picker"]],
        itemKind: "ui",
        style: "base-vega",
        aliasMode: "standard",
        forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildDateTimePickerSmokeSource,
      })
    }
  }

  return planIsolatedFixtures({ available: fixtures, itemsByName, requested })
}

export function verifyInstalledFiles({ fixture, installedFiles, uiDir }) {
  const { name, requiredBasenames, forbiddenBasenames, pairedBasenames } =
    fixture
  const filesByBase = new Map()
  // Include declared pairs even when neither destination exists.
  for (const base of pairedBasenames) filesByBase.set(base, [])
  for (const file of installedFiles) {
    const base = path.basename(file)
    const group = filesByBase.get(base)
    if (group) group.push(file)
    else filesByBase.set(base, [file])
  }

  const missing = []
  const conflicts = []
  for (const [base, paths] of filesByBase) {
    if (pairedBasenames.has(base)) {
      const resolved = new Set(paths.map((file) => path.resolve(file)))
      const absent = [base, `shadcn-extended/${base}`].filter(
        (target) => !resolved.has(path.resolve(uiDir, target)),
      )
      missing.push(...absent)
      if (!absent.length && paths.length === 2) continue
    }
    if (paths.length > 1) {
      conflicts.push(
        `Isolated install "${name}" created duplicate file copies for "${base}": ${paths.join(paths.length === 2 ? " and " : ", ")}`,
      )
    }
  }
  if (missing.length)
    conflicts.push(
      `Isolated install "${name}" missing UI destinations: ${missing.join(", ")}`,
    )
  if (conflicts.length) throw new Error(conflicts.join("\n"))

  for (const base of requiredBasenames) {
    if (!filesByBase.has(base)) {
      throw new Error(
        `Isolated install "${name}" missing expected file "${base}" (found: ${[...filesByBase.keys()].sort().join(", ")})`,
      )
    }
  }
  for (const base of forbiddenBasenames) {
    if (filesByBase.has(base)) {
      throw new Error(
        `Capability isolation violation on installed "${name}": forbidden file "${base}" was installed`,
      )
    }
  }
  return filesByBase
}
