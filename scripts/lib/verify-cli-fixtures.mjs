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
  buildSectionSmokeSource,
  buildTimePickerSmokeSource,
  buildTimeRangePickerSmokeSource,
  FIELD_AND_DATE_FIXTURES,
} from "./verify-cli-smoke-sources.mjs"

export {
  buildActionBarSmokeSource,
  buildAdaptiveDialogSheetCssSmokeSource,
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
  buildNavListSmokeSource,
  buildSectionSmokeSource,
  buildTimePickerSmokeSource,
  buildTimeRangePickerSmokeSource,
}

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
  const pushUiAliasPair = (itemName, { zeroDep = false, ...rest }) => {
    const requiredBasenames = deriveRequiredBasenames([itemName], itemsByName)
    const forbiddenBasenames = deriveForbiddenBasenames(
      [itemName],
      itemsByName,
      zeroDep ? { includeUtilsWhenZeroDep: true } : undefined,
    )
    for (const aliasMode of ["standard", "tilde"]) {
      fixtures.push({
        name: `${itemName}-${aliasMode}`,
        itemName,
        itemKind: "ui",
        style: "base-nova",
        aliasMode,
        requiredBasenames,
        forbiddenBasenames,
        forbidIconImportsInBasenames: requiredBasenames,
        ...rest,
      })
    }
  }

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
    installHostIconLibraryForTypecheck: true,
    smokeSourceFactory: buildNavbarNavListSmokeSource,
  }

  if (mode === "t2") {
    if (hasTargetStyle("patterns")) {
      const forbiddenBasenames = deriveForbiddenBasenames(
        ["patterns"],
        itemsByName,
        { includeUtilsWhenZeroDep: true },
      )
      fixtures.push({
        name: "patterns-standard",
        itemName: "patterns",
        itemKind: "style",
        style: "base-nova",
        aliasMode: "standard",
        includeBaseShadcnDeps: false,
        initialCss: HOST_SEED_CSS,
        expectZeroNewFiles: true,
        expectUnchangedPackages: true,
        expectManualCssParity: true,
        requiredBasenames: [],
        forbiddenBasenames,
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
      const requiredBasenames = deriveRequiredBasenames(
        zeroDrawerItems,
        itemsByName,
      )
      const forbiddenBasenames = deriveForbiddenBasenames(
        zeroDrawerItems,
        itemsByName,
        { includeUtilsWhenZeroDep: true },
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `adaptive-dialog-sheet-css-${aliasMode}`,
          itemNames: zeroDrawerItems,
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: requiredBasenames,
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
        zeroDep: true,
        includeBaseShadcnDeps: false,
        initialCss: HOST_SEED_CSS,
        expectManualCssParity: true,
        forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
        requiredCssRules: containerCssRules,
        smokeSourceFactory: buildContainerSmokeSource,
      })

      if (itemsByName.has("corner-marks")) {
        const pairRequiredBasenames = deriveRequiredBasenames(
          ["container", "corner-marks"],
          itemsByName,
        )
        const pairForbiddenBasenames = deriveForbiddenBasenames(
          ["container", "corner-marks"],
          itemsByName,
          { includeUtilsWhenZeroDep: true },
        )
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
            itemNames: installSteps.flat(),
            installSteps,
            itemKind: "ui",
            style: "base-nova",
            aliasMode: "standard",
            includeBaseShadcnDeps: false,
            initialCss: HOST_SEED_CSS,
            expectManualCssParity: true,
            requiredBasenames: pairRequiredBasenames,
            forbiddenBasenames: pairForbiddenBasenames,
            forbidIconImportsInBasenames: pairRequiredBasenames,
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
        forbidPackageJsonDeps: [
          "@base-ui/react",
          ...ICON_LIBRARY_PACKAGES,
          ...THIRD_PARTY_FORBIDDEN_PACKAGES,
        ],
        forbidIconImportsInBasenames: ["section.tsx"],
        requiredCssRules: [
          ...requiredCssRulesFromItem(itemsByName.get("section")),
          ...HOST_SEED_REQUIRED_RULES,
        ],
        smokeSourceFactory: buildSectionSmokeSource,
      })
    }

    if (hasTargetOverlay("grid")) {
      const gridCssRules = [
        ...requiredCssRulesFromItem(itemsByName.get("patterns")),
        ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
        ...requiredCssRulesFromItem(itemsByName.get("grid")),
        ...HOST_SEED_REQUIRED_RULES,
      ]
      const gridForbiddenPkgs = [
        "@base-ui/react",
        ...ICON_LIBRARY_PACKAGES,
        ...THIRD_PARTY_FORBIDDEN_PACKAGES,
      ]
      pushUiAliasPair("grid", {
        initialCss: HOST_SEED_CSS,
        expectManualCssParity: true,
        forbidPackageJsonDeps: gridForbiddenPkgs,
        forbidIconImportsInBasenames: ["grid.tsx", "grid-parts.tsx"],
        requiredCssRules: gridCssRules,
        smokeSourceFactory: buildGridSmokeSource,
      })
      if (itemsByName.has("patterns")) {
        const requiredBasenames = deriveRequiredBasenames(["grid"], itemsByName)
        const forbiddenBasenames = deriveForbiddenBasenames(
          ["grid"],
          itemsByName,
        )
        for (const [suffix, itemNames] of [
          ["patterns-then-grid", ["patterns", "grid"]],
          ["grid-then-patterns", ["grid", "patterns"]],
        ]) {
          fixtures.push({
            name: `grid-${suffix}`,
            itemNames,
            sequentialSteps: true,
            itemKind: "ui",
            style: "base-nova",
            aliasMode: "standard",
            initialCss: HOST_SEED_CSS,
            expectManualCssParity: true,
            requiredBasenames,
            forbiddenBasenames,
            forbidPackageJsonDeps: gridForbiddenPkgs,
            forbidIconImportsInBasenames: [
              "grid.tsx",
              "grid-parts.tsx",
              "grid-marks.tsx",
            ],
            requiredCssRules: gridCssRules,
            smokeSourceFactory: buildGridSmokeSource,
          })
        }
      }
      if (itemsByName.has("corner-marks") && itemsByName.has("container")) {
        const orderedBasenames = deriveRequiredBasenames(
          ["corner-marks", "container", "grid"],
          itemsByName,
        )
        const orderedForbiddenBasenames = deriveForbiddenBasenames(
          ["corner-marks", "container", "grid"],
          itemsByName,
        )
        const orderedCssRules = [
          ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
          ...requiredCssRulesFromItem(itemsByName.get("container")),
          ...requiredCssRulesFromItem(itemsByName.get("patterns")),
          ...requiredCssRulesFromItem(itemsByName.get("grid")),
          ...HOST_SEED_REQUIRED_RULES,
        ]
        for (const [suffix, installSteps] of [
          [
            "corner-container-grid",
            [["corner-marks"], ["container"], ["grid"]],
          ],
          [
            "grid-container-corner",
            [["grid"], ["container"], ["corner-marks"]],
          ],
        ]) {
          for (const aliasMode of ["standard", "tilde"]) {
            fixtures.push({
              name: `${suffix}-${aliasMode}`,
              itemNames: installSteps.flat(),
              installSteps,
              itemKind: "ui",
              style: "base-nova",
              aliasMode,
              initialCss: HOST_SEED_CSS,
              expectManualCssParity: true,
              requiredBasenames: orderedBasenames,
              forbiddenBasenames: orderedForbiddenBasenames,
              forbidPackageJsonDeps: gridForbiddenPkgs,
              forbidIconImportsInBasenames: orderedBasenames,
              requiredCssRules: orderedCssRules,
              smokeSourceFactory: buildCornerContainerGridSmokeSource,
            })
          }
        }
      }
    }

    if (hasTargetOverlay("grid-intersections")) {
      const giCssRules = [
        ...requiredCssRulesFromItem(itemsByName.get("patterns")),
        ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
        ...requiredCssRulesFromItem(itemsByName.get("grid")),
        ...requiredCssRulesFromItem(itemsByName.get("grid-intersections")),
        ...HOST_SEED_REQUIRED_RULES,
      ]
      const giForbiddenPkgs = [
        "@base-ui/react",
        ...ICON_LIBRARY_PACKAGES,
        ...THIRD_PARTY_FORBIDDEN_PACKAGES,
      ]
      pushUiAliasPair("grid-intersections", {
        initialCss: HOST_SEED_CSS,
        expectManualCssParity: true,
        forbidPackageJsonDeps: giForbiddenPkgs,
        forbidIconImportsInBasenames: [
          "grid.tsx",
          "grid-intersections.tsx",
          "grid-intersections-marks.tsx",
        ],
        requiredCssRules: giCssRules,
        smokeSourceFactory: buildGridIntersectionsSmokeSource,
      })
      if (itemsByName.has("grid")) {
        const requiredBasenames = deriveRequiredBasenames(
          ["grid-intersections"],
          itemsByName,
        )
        const forbiddenBasenames = deriveForbiddenBasenames(
          ["grid-intersections"],
          itemsByName,
        )
        fixtures.push({
          name: "grid-then-grid-intersections",
          itemNames: ["grid", "grid-intersections"],
          sequentialSteps: true,
          itemKind: "ui",
          style: "base-nova",
          aliasMode: "standard",
          initialCss: HOST_SEED_CSS,
          expectManualCssParity: true,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: giForbiddenPkgs,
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
      const requiredBasenames = deriveRequiredBasenames(
        ["action-bar"],
        itemsByName,
      )
      const forbiddenBasenames = deriveForbiddenBasenames(
        ["action-bar"],
        itemsByName,
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `action-bar-${aliasMode}`,
          itemName: "action-bar",
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          requiredBasenames,
          forbiddenBasenames,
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
      const requiredBasenames = deriveRequiredBasenames([coreHook], itemsByName)
      const forbiddenBasenames = deriveForbiddenBasenames(
        [coreHook],
        itemsByName,
        { includeUtilsWhenZeroDep: true },
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `${coreHook}-${aliasMode}`,
          itemName: coreHook,
          itemKind: "hook",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: requiredBasenames,
        })
      }
    }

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
      const requiredBasenames = deriveRequiredBasenames([itemName], itemsByName)
      const forbiddenBasenames = deriveForbiddenBasenames(
        [itemName],
        itemsByName,
      )
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `${itemName}-${aliasMode}`,
          itemName,
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: [`${itemName}.tsx`],
          installHostIconLibraryForTypecheck: true,
          smokeSourceFactory,
        })
      }
    }

    if (hasTargetOverlay("faceted-filter")) {
      const itemName = "faceted-filter"
      const requiredBasenames = deriveRequiredBasenames([itemName], itemsByName)
      const forbiddenBasenames = deriveForbiddenBasenames(
        [itemName],
        itemsByName,
      )
      for (const [style, aliasMode] of [
        ["base-nova", "standard"],
        ["base-nova", "tilde"],
        ["base-vega", "standard"],
      ]) {
        fixtures.push({
          name: `${itemName}-${style}-${aliasMode}`,
          style,
          aliasMode,
          itemName,
          itemKind: "ui",
          requiredBasenames,
          forbiddenBasenames,
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
          smokeSourceFactory: buildFacetedFilterSmokeSource,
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
      const requiredPackageJsonDeps =
        facetHook === "use-virtual-facet-list"
          ? ["@tanstack/react-virtual"]
          : []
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
          requiredPackageJsonDeps,
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES.filter(
            (dep) => !requiredPackageJsonDeps.includes(dep),
          ),
        })
      }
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
      pushUiAliasPair("scroll-progress", {
        forbidPackageJsonDeps: [
          ...ICON_LIBRARY_PACKAGES,
          ...THIRD_PARTY_FORBIDDEN_PACKAGES,
        ],
      })
    }

    if (hasTargetOverlay("corner-marks")) {
      pushUiAliasPair("corner-marks", {
        zeroDep: true,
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

    for (const [itemName, smokeSourceFactory] of Object.entries(
      FIELD_AND_DATE_FIXTURES,
    )) {
      if (!hasTargetOverlay(itemName)) continue
      fixtures.push({
        name: itemName + "-tilde",
        itemName,
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "tilde",
        requiredBasenames: deriveRequiredBasenames([itemName], itemsByName),
        forbiddenBasenames: deriveForbiddenBasenames([itemName], itemsByName),
        forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
        smokeSourceFactory,
      })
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
          forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
          smokeSourceFactory: buildDateTimePickerSmokeSource,
        })
      }
    }
  } else if (mode === "multi-style") {
    if (hasTargetOverlay("grid")) {
      fixtures.push({
        name: "grid-multi-style-base-vega",
        itemName: "grid",
        itemKind: "ui",
        style: "base-vega",
        aliasMode: "standard",
        initialCss: HOST_SEED_CSS,
        expectManualCssParity: true,
        requiredBasenames: deriveRequiredBasenames(["grid"], itemsByName),
        forbiddenBasenames: deriveForbiddenBasenames(["grid"], itemsByName),
        forbidPackageJsonDeps: [
          "@base-ui/react",
          ...ICON_LIBRARY_PACKAGES,
          ...THIRD_PARTY_FORBIDDEN_PACKAGES,
        ],
        forbidIconImportsInBasenames: ["grid.tsx", "grid-parts.tsx"],
        requiredCssRules: [
          ...requiredCssRulesFromItem(itemsByName.get("patterns")),
          ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
          ...requiredCssRulesFromItem(itemsByName.get("grid")),
          ...HOST_SEED_REQUIRED_RULES,
        ],
        smokeSourceFactory: buildGridSmokeSource,
      })
      if (itemsByName.has("corner-marks") && itemsByName.has("container")) {
        const orderedBasenames = deriveRequiredBasenames(
          ["corner-marks", "container", "grid"],
          itemsByName,
        )
        const orderedForbiddenBasenames = deriveForbiddenBasenames(
          ["corner-marks", "container", "grid"],
          itemsByName,
        )
        const orderedCssRules = [
          ...requiredCssRulesFromItem(itemsByName.get("corner-marks")),
          ...requiredCssRulesFromItem(itemsByName.get("container")),
          ...requiredCssRulesFromItem(itemsByName.get("patterns")),
          ...requiredCssRulesFromItem(itemsByName.get("grid")),
          ...HOST_SEED_REQUIRED_RULES,
        ]
        for (const [suffix, installSteps] of [
          [
            "corner-container-grid",
            [["corner-marks"], ["container"], ["grid"]],
          ],
          [
            "grid-container-corner",
            [["grid"], ["container"], ["corner-marks"]],
          ],
        ]) {
          fixtures.push({
            name: `${suffix}-multi-style-base-vega`,
            itemNames: installSteps.flat(),
            installSteps,
            itemKind: "ui",
            style: "base-vega",
            aliasMode: "standard",
            initialCss: HOST_SEED_CSS,
            expectManualCssParity: true,
            requiredBasenames: orderedBasenames,
            forbiddenBasenames: orderedForbiddenBasenames,
            forbidPackageJsonDeps: [
              "@base-ui/react",
              ...ICON_LIBRARY_PACKAGES,
              ...THIRD_PARTY_FORBIDDEN_PACKAGES,
            ],
            forbidIconImportsInBasenames: orderedBasenames,
            requiredCssRules: orderedCssRules,
            smokeSourceFactory: buildCornerContainerGridSmokeSource,
          })
        }
      }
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
        itemName: "time-picker",
        itemKind: "ui",
        style: "base-vega",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["time-picker"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["time-picker"],
          itemsByName,
        ),
        forbidPackageJsonDeps: TIME_PICKER_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildTimePickerSmokeSource,
      })
    }

    if (hasTargetOverlay("date-time-picker")) {
      fixtures.push({
        name: "date-time-picker-multi-style-base-vega",
        itemName: "date-time-picker",
        itemKind: "ui",
        style: "base-vega",
        aliasMode: "standard",
        requiredBasenames: deriveRequiredBasenames(
          ["date-time-picker"],
          itemsByName,
        ),
        forbiddenBasenames: deriveForbiddenBasenames(
          ["date-time-picker"],
          itemsByName,
        ),
        forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
        smokeSourceFactory: buildDateTimePickerSmokeSource,
      })
    }
  }

  return fixtures
}
