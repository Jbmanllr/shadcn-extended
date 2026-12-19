import {
  collectManifestCssSelectors,
  findForbiddenThemeSelectorsInManifestCss,
  findForbiddenThemeTokensInManifestCss,
  flattenManifestCss,
  indexStylesheetRules,
  isStylesheetRuleIndex,
  verifyStylesheetRule,
} from "../css-syntax.mjs"
import {
  INTERNAL_GITHUB_PREFIX,
  normalizeRegistryDependencyName,
  toPosixPath,
} from "../registry-addressing.mjs"

export function validateManifestCssMirrors(manifestEntries, targets) {
  const errors = []
  const indexedTargets = targets.map(({ source, indexCssPath }) => ({
    indexCssPath,
    stylesheetIndex: indexStylesheetRules(source, { matchMode: "strict" }),
  }))

  for (const { relPath, item } of manifestEntries) {
    const relPosix = toPosixPath(relPath)
    const cssObj = item?.css
    if (!cssObj || typeof cssObj !== "object" || Array.isArray(cssObj)) {
      continue
    }

    for (const hit of findForbiddenThemeSelectorsInManifestCss(cssObj)) {
      errors.push(
        `[non-modal-has-css-sync] ${relPosix} "css" must not define theme selector "${hit.token}" ("${hit.selector}") — keep manifest CSS strictly functional (ADR-0015).`,
      )
    }

    for (const hit of findForbiddenThemeTokensInManifestCss(cssObj)) {
      errors.push(
        `[non-modal-has-css-sync] ${relPosix} "css" must not define non-functional theme ${hit.kind} "${hit.token}" ("${hit.selector}") — keep manifest CSS strictly functional (ADR-0015).`,
      )
    }

    const rules = flattenManifestCss(cssObj)
    for (const { indexCssPath, stylesheetIndex } of indexedTargets) {
      for (const rule of rules) {
        for (const issue of verifyStylesheetRule(stylesheetIndex, rule)) {
          const contextLabel =
            issue.atRules.length > 0
              ? ` inside ${issue.atRules.join(" > ")}`
              : ""
          if (issue.kind === "missing") {
            errors.push(
              `[non-modal-has-css-sync] ${indexCssPath} is missing manifest CSS selector "${issue.selector}"${contextLabel} from ${relPosix} (outside comments).`,
            )
          } else if (issue.kind === "duplicate") {
            errors.push(
              `[non-modal-has-css-sync] ${indexCssPath} contains duplicate rule (${issue.copyCount} copies) for manifest CSS selector "${issue.selector}"${contextLabel} from ${relPosix}.`,
            )
          } else {
            errors.push(
              `[non-modal-has-css-sync] ${indexCssPath} declaration "${issue.property}" on "${issue.selector}"${contextLabel} drifted from ${relPosix} (expected "${issue.expected}", got ${issue.actual === undefined ? "missing" : `"${issue.actual}"`}).`,
            )
          }
        }
      }
    }
  }

  return errors
}

export function validateManifestCssMirrorSync(
  manifestEntries,
  indexCssSource,
  { indexCssPath = "src/index.css" } = {},
) {
  return validateManifestCssMirrors(manifestEntries, [
    { source: indexCssSource, indexCssPath },
  ])
}

const NON_MODAL_SHEET_HAS_RULE_RE =
  /\[data-slot=["']sheet-overlay["']\]:has\(\s*~\s*\[data-slot=["']sheet-content["']\]\[data-non-modal\]\s*\)/
const NON_MODAL_DIALOG_HAS_RULE_RE =
  /\[data-slot=["']dialog-overlay["']\]:has\(\s*~\s*\[data-slot=["']dialog-content["']\]\[data-non-modal\]\s*\)/
const FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE =
  /\[data-slot=["'](?:sheet|dialog)-overlay["']\]:has\(\s*\+/
const DISPLAY_NONE_VALUE_RE = /^none(?:\s+!important)?$/i

const DRAWER_ENDING_STYLE_RULE_RE =
  /\[data-slot=["']drawer-popup["']\]\[data-ending-style\]/
const COARSE_MEDIA_QUERY_RE = /^@media\s*\(\s*any-pointer\s*:\s*coarse\s*\)$/i
const REDUCED_MOTION_MEDIA_QUERY_RE =
  /^@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/i
const SHEET_CLOSE_AFTER_RE =
  /:where\(\s*\[data-slot=["']sheet-content["']\]\s*>\s*\[data-slot=["']sheet-close["']\]\s*\)::after/
const DIALOG_CLOSE_AFTER_RE =
  /:where\(\s*\[data-slot=["']dialog-content["']\]\s*>\s*\[data-slot=["']dialog-close["']\]\s*\)::after/
const DIALOG_OVERLAY_SLOT_RE = /\[data-slot=["']dialog-overlay["']\]/
const ALERT_DIALOG_OVERLAY_SLOT_RE =
  /\[data-slot=["']alert-dialog-overlay["']\]/
const ADAPTIVE_SWAPPED_OPEN_RE = /\[data-adaptive-swapped\]\[data-open\]/
const ADAPTIVE_SWAPPED_STARTING_RE =
  /\[data-adaptive-swapped\]\[data-starting-style\]/
const SHARED_OVERLAY_DUPLICATE_SELECTOR_RE =
  /\[data-slot=["'](?:dialog|sheet)-(?:overlay|content|close)["']\]|\[data-adaptive-swapped\]/

const ADAPTIVE_OVERLAY_CSS_PATH =
  "registry/shadcn/styles/adaptive-overlay-css.manifest.json"
const DRAWER_KEYBOARD_SHELL_PATH =
  "registry/shadcn/ui/overlays/drawer-keyboard-shell.manifest.json"
const ALERT_DRAWER_PATH =
  "registry/shadcn/ui/overlays/alert-drawer.manifest.json"

function validateIndexCssNonModalHasRules(
  indexCssSource,
  indexCssPath,
  errors,
) {
  if (
    typeof indexCssSource !== "string" &&
    !isStylesheetRuleIndex(indexCssSource)
  ) {
    errors.push(
      `[non-modal-has-css-sync] Missing required stylesheet ${indexCssPath}.`,
    )
    return
  }
  const index = indexStylesheetRules(indexCssSource, { matchMode: "strict" })
  if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(index.strippedCss)) {
    errors.push(
      `[non-modal-has-css-sync] ${indexCssPath} uses adjacent sibling '+' in non-modal :has() selector — MUST use general sibling '~'.`,
    )
  }
  let hasIndexSheetRule = false
  let hasIndexDialogRule = false
  for (const entry of index.entries.values()) {
    if (
      entry.atRules.length > 0 ||
      !DISPLAY_NONE_VALUE_RE.test(entry.declarations.get("display") ?? "")
    ) {
      continue
    }
    if (NON_MODAL_SHEET_HAS_RULE_RE.test(entry.selector)) {
      hasIndexSheetRule = true
    }
    if (NON_MODAL_DIALOG_HAS_RULE_RE.test(entry.selector)) {
      hasIndexDialogRule = true
    }
  }
  if (!hasIndexSheetRule || !hasIndexDialogRule) {
    errors.push(
      `[non-modal-has-css-sync] ${indexCssPath} must mirror both non-modal Sheet and Dialog :has(~ ...[data-non-modal]) { display: none } backdrop rules outside comments.`,
    )
  }
}

function hasManifestCoarseCloseTargetRule(rules, selectorRe) {
  return rules.some(
    (rule) =>
      rule.atRules.length === 1 &&
      COARSE_MEDIA_QUERY_RE.test(rule.atRules[0]) &&
      selectorRe.test(rule.rawSelector) &&
      rule.declarations.get("min-width") === "2.75rem" &&
      rule.declarations.get("min-height") === "2.75rem",
  )
}

function hasManifestReducedMotionRule(rules, selectorRe) {
  return rules.some(
    (rule) =>
      rule.atRules.length === 1 &&
      REDUCED_MOTION_MEDIA_QUERY_RE.test(rule.atRules[0]) &&
      selectorRe.test(rule.rawSelector) &&
      rule.declarations.get("animation") === "none" &&
      rule.declarations.get("animation-duration") === "0s" &&
      rule.declarations.get("transition") === "none" &&
      rule.declarations.get("transition-duration") === "0s",
  )
}

function hasManifestDrawerEndingStyleFix(rules) {
  return rules.some(
    (rule) =>
      rule.atRules.length === 0 &&
      DRAWER_ENDING_STYLE_RULE_RE.test(rule.rawSelector) &&
      rule.declarations.get("transition-property") ===
        "transform, opacity, filter",
  )
}

function hasManifestAdaptiveSwappedRule(rules) {
  let hasOpen = false
  let hasStartingStyle = false
  for (const rule of rules) {
    if (
      rule.atRules.length !== 0 ||
      rule.declarations.get("animation") !== "none" ||
      rule.declarations.get("animation-duration") !== "0s" ||
      rule.declarations.get("transition-duration") !== "0s"
    ) {
      continue
    }
    if (ADAPTIVE_SWAPPED_OPEN_RE.test(rule.rawSelector)) {
      hasOpen = true
    }
    if (ADAPTIVE_SWAPPED_STARTING_RE.test(rule.rawSelector)) {
      hasStartingStyle = true
    }
  }
  return hasOpen && hasStartingStyle
}

function validateAdaptiveOverlayCssManifest(
  adaptiveOverlayCssManifest,
  adaptiveOverlayCssManifestPath,
  errors,
) {
  if (
    !adaptiveOverlayCssManifest ||
    typeof adaptiveOverlayCssManifest !== "object"
  ) {
    errors.push(
      `[split-surface-css-governance] Missing required surface style manifest ${adaptiveOverlayCssManifestPath}.`,
    )
    return
  }

  if (adaptiveOverlayCssManifest.type !== "registry:style") {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} must declare type "registry:style".`,
    )
  }
  if (
    Array.isArray(adaptiveOverlayCssManifest.files) &&
    adaptiveOverlayCssManifest.files.length > 0
  ) {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} must remain zero-file (CSS-only).`,
    )
  }

  for (const selector of collectManifestCssSelectors(
    adaptiveOverlayCssManifest.css,
  )) {
    if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(selector)) {
      errors.push(
        `[non-modal-has-css-sync] ${adaptiveOverlayCssManifestPath} uses adjacent sibling '+' in "${selector}" — MUST use general sibling '~' to cross Base UI FloatingFocusManager <FocusGuard> spans.`,
      )
    }
  }

  const rules = flattenManifestCss(adaptiveOverlayCssManifest.css)
  let hasDialogHasRule = false
  let hasSheetHasRule = false
  for (const rule of rules) {
    if (
      rule.atRules.length === 0 &&
      rule.declarations.get("display") === "none"
    ) {
      if (NON_MODAL_DIALOG_HAS_RULE_RE.test(rule.rawSelector)) {
        hasDialogHasRule = true
      }
      if (NON_MODAL_SHEET_HAS_RULE_RE.test(rule.rawSelector)) {
        hasSheetHasRule = true
      }
    }
  }
  if (!hasDialogHasRule) {
    errors.push(
      `[non-modal-has-css-sync] ${adaptiveOverlayCssManifestPath} "css" must hide [data-slot="dialog-overlay"] via :has(~ [data-slot="dialog-content"][data-non-modal]) { display: none }.`,
    )
  }
  if (!hasSheetHasRule) {
    errors.push(
      `[non-modal-has-css-sync] ${adaptiveOverlayCssManifestPath} "css" must hide [data-slot="sheet-overlay"] via :has(~ [data-slot="sheet-content"][data-non-modal]) { display: none }.`,
    )
  }
  if (!hasManifestCoarseCloseTargetRule(rules, DIALOG_CLOSE_AFTER_RE)) {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} "css" must define @media (any-pointer: coarse) 44x44px (2.75rem) ::after hit target on [data-slot="dialog-content"] > [data-slot="dialog-close"].`,
    )
  }
  if (!hasManifestCoarseCloseTargetRule(rules, SHEET_CLOSE_AFTER_RE)) {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} "css" must define @media (any-pointer: coarse) 44x44px (2.75rem) ::after hit target on [data-slot="sheet-content"] > [data-slot="sheet-close"].`,
    )
  }
  if (!hasManifestReducedMotionRule(rules, DIALOG_OVERLAY_SLOT_RE)) {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} "css" must disable animations/transitions on [data-slot="dialog-overlay"] under @media (prefers-reduced-motion: reduce).`,
    )
  }
  if (!hasManifestAdaptiveSwappedRule(rules)) {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} "css" must define anti-flash [data-adaptive-swapped][data-open] and [data-adaptive-swapped][data-starting-style] suppression rules.`,
    )
  }
}

export function readOverlayManifests(read) {
  return {
    adaptiveOverlayCssManifest: read(ADAPTIVE_OVERLAY_CSS_PATH),
    drawerKeyboardShellManifest: read(DRAWER_KEYBOARD_SHELL_PATH),
    alertDrawerOverlayManifest: read(ALERT_DRAWER_PATH),
  }
}

/**
 * Fail-fast distributed manifest CSS governance validator for the opt-in
 * shared overlay style manifest (`adaptive-overlay-css`), isolated overlay
 * shells (`drawer-keyboard-shell`, `alert-drawer`), and root stylesheet
 * (ADR-0018, Spec #368).
 */
export function validateSplitSurfaceCssGovernance({
  adaptiveOverlayCssManifest,
  drawerKeyboardShellManifest,
  alertDrawerOverlayManifest,
  indexCssSource,
  adaptiveOverlayCssManifestPath = ADAPTIVE_OVERLAY_CSS_PATH,
  drawerKeyboardShellManifestPath = DRAWER_KEYBOARD_SHELL_PATH,
  alertDrawerOverlayManifestPath = ALERT_DRAWER_PATH,
  indexCssPath = "src/index.css",
} = {}) {
  const errors = []

  validateAdaptiveOverlayCssManifest(
    adaptiveOverlayCssManifest,
    adaptiveOverlayCssManifestPath,
    errors,
  )

  if (
    !drawerKeyboardShellManifest ||
    typeof drawerKeyboardShellManifest !== "object"
  ) {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${drawerKeyboardShellManifestPath}.`,
    )
  } else {
    const regDeps = Array.isArray(
      drawerKeyboardShellManifest.registryDependencies,
    )
      ? drawerKeyboardShellManifest.registryDependencies
      : []
    const dependsOnAdaptiveOverlayCss = regDeps.some(
      (dep) => normalizeRegistryDependencyName(dep) === "adaptive-overlay-css",
    )
    if (!dependsOnAdaptiveOverlayCss) {
      errors.push(
        `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} must declare "${INTERNAL_GITHUB_PREFIX}adaptive-overlay-css" in registryDependencies so shared Dialog/Sheet/[data-adaptive-swapped] CSS has a single source of truth.`,
      )
    }

    const drawerRules = flattenManifestCss(drawerKeyboardShellManifest.css)
    if (!hasManifestDrawerEndingStyleFix(drawerRules)) {
      errors.push(
        `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} "css" must define [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter } (Chromium #12665).`,
      )
    }

    for (const selector of collectManifestCssSelectors(
      drawerKeyboardShellManifest.css,
    )) {
      if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(selector)) {
        errors.push(
          `[non-modal-has-css-sync] ${drawerKeyboardShellManifestPath} uses adjacent sibling '+' in "${selector}" — MUST use general sibling '~' to cross Base UI FloatingFocusManager <FocusGuard> spans.`,
        )
      }
      if (SHARED_OVERLAY_DUPLICATE_SELECTOR_RE.test(selector)) {
        errors.push(
          `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} "css" must not duplicate shared Dialog/Sheet/[data-adaptive-swapped] rule "${selector}" (owned by adaptive-overlay-css).`,
        )
      }
    }
  }

  if (
    !alertDrawerOverlayManifest ||
    typeof alertDrawerOverlayManifest !== "object"
  ) {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${alertDrawerOverlayManifestPath}.`,
    )
  } else {
    const alertRegDeps = Array.isArray(
      alertDrawerOverlayManifest.registryDependencies,
    )
      ? alertDrawerOverlayManifest.registryDependencies
      : []
    const inheritsSharedOverlayCss = alertRegDeps.some((dep) => {
      const normalized = normalizeRegistryDependencyName(dep)
      return (
        normalized === "drawer-keyboard-shell" ||
        normalized === "adaptive-overlay-css"
      )
    })
    if (!inheritsSharedOverlayCss) {
      errors.push(
        `[split-surface-css-governance] ${alertDrawerOverlayManifestPath} must declare "${INTERNAL_GITHUB_PREFIX}drawer-keyboard-shell" in registryDependencies so [data-adaptive-swapped] CSS has a single source of truth via adaptive-overlay-css.`,
      )
    }

    const alertRules = flattenManifestCss(alertDrawerOverlayManifest.css)
    if (
      !hasManifestReducedMotionRule(alertRules, ALERT_DIALOG_OVERLAY_SLOT_RE)
    ) {
      errors.push(
        `[split-surface-css-governance] ${alertDrawerOverlayManifestPath} "css" must disable animations/transitions on [data-slot="alert-dialog-overlay"] under @media (prefers-reduced-motion: reduce).`,
      )
    }
    for (const selector of collectManifestCssSelectors(
      alertDrawerOverlayManifest.css,
    )) {
      if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(selector)) {
        errors.push(
          `[non-modal-has-css-sync] ${alertDrawerOverlayManifestPath} uses adjacent sibling '+' in "${selector}" — MUST use general sibling '~' to cross Base UI FloatingFocusManager <FocusGuard> spans.`,
        )
      }
      if (SHARED_OVERLAY_DUPLICATE_SELECTOR_RE.test(selector)) {
        errors.push(
          `[split-surface-css-governance] ${alertDrawerOverlayManifestPath} "css" must not duplicate shared Dialog/Sheet/[data-adaptive-swapped] rule "${selector}" (owned by adaptive-overlay-css).`,
        )
      }
    }
  }

  validateIndexCssNonModalHasRules(indexCssSource, indexCssPath, errors)

  return errors
}
