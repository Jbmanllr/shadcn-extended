import { extractCssRuleBlocks, stripCssComments } from "./css-syntax.mjs"
import { normalizeRegistryDependencyName } from "./registry-scan.mjs"

const NON_MODAL_SHEET_HAS_RULE_RE =
  /\[data-slot=["']sheet-overlay["']\]:has\(\s*~\s*\[data-slot=["']sheet-content["']\]\[data-non-modal\]\s*\)/
const NON_MODAL_DIALOG_HAS_RULE_RE =
  /\[data-slot=["']dialog-overlay["']\]:has\(\s*~\s*\[data-slot=["']dialog-content["']\]\[data-non-modal\]\s*\)/
const FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE =
  /\[data-slot=["'](?:sheet|dialog)-overlay["']\]:has\(\s*\+/
const CSS_DISPLAY_NONE_DECL_RE =
  /(?:^|;)\s*display\s*:\s*none(?:\s*!\s*important)?\s*(?:;|$)/i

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

function collectCssSelectors(cssObj) {
  if (!cssObj || typeof cssObj !== "object" || Array.isArray(cssObj)) {
    return []
  }
  const selectors = []
  for (const [key, value] of Object.entries(cssObj)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      continue
    }
    const trimmed = key.trim()
    if (trimmed.startsWith("@")) {
      selectors.push(...collectCssSelectors(value))
      continue
    }
    selectors.push(trimmed)
    selectors.push(...collectCssSelectors(value))
  }
  return selectors
}

function validateIndexCssNonModalHasRules(
  indexCssSource,
  indexCssPath,
  errors,
) {
  if (typeof indexCssSource !== "string") {
    errors.push(
      `[non-modal-has-css-sync] Missing required stylesheet ${indexCssPath}.`,
    )
    return
  }
  const strippedIndexCss = stripCssComments(indexCssSource)
  if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(strippedIndexCss)) {
    errors.push(
      `[non-modal-has-css-sync] ${indexCssPath} uses adjacent sibling '+' in non-modal :has() selector — MUST use general sibling '~'.`,
    )
  }
  let hasIndexSheetRule = false
  let hasIndexDialogRule = false
  for (const { prelude, directDecls, atRules } of extractCssRuleBlocks(
    strippedIndexCss,
  )) {
    if (atRules.length > 0 || !CSS_DISPLAY_NONE_DECL_RE.test(directDecls)) {
      continue
    }
    if (NON_MODAL_SHEET_HAS_RULE_RE.test(prelude)) hasIndexSheetRule = true
    if (NON_MODAL_DIALOG_HAS_RULE_RE.test(prelude)) hasIndexDialogRule = true
  }
  if (!hasIndexSheetRule || !hasIndexDialogRule) {
    errors.push(
      `[non-modal-has-css-sync] ${indexCssPath} must mirror both non-modal Sheet and Dialog :has(~ ...[data-non-modal]) { display: none } backdrop rules outside comments.`,
    )
  }
}

function hasManifestCoarseCloseTargetRule(cssObj, selectorRe) {
  if (!cssObj || typeof cssObj !== "object") {
    return false
  }
  for (const [key, value] of Object.entries(cssObj)) {
    if (
      !COARSE_MEDIA_QUERY_RE.test(key.trim()) ||
      !value ||
      typeof value !== "object"
    ) {
      continue
    }
    for (const [selector, decls] of Object.entries(value)) {
      if (
        selectorRe.test(selector) &&
        decls &&
        typeof decls === "object" &&
        decls["min-width"] === "2.75rem" &&
        decls["min-height"] === "2.75rem"
      ) {
        return true
      }
    }
  }
  return false
}

function hasManifestReducedMotionRule(cssObj, selectorRe) {
  if (!cssObj || typeof cssObj !== "object") {
    return false
  }
  for (const [key, value] of Object.entries(cssObj)) {
    if (
      !REDUCED_MOTION_MEDIA_QUERY_RE.test(key.trim()) ||
      !value ||
      typeof value !== "object"
    ) {
      continue
    }
    for (const [selector, decls] of Object.entries(value)) {
      if (
        selectorRe.test(selector) &&
        decls &&
        typeof decls === "object" &&
        decls.animation === "none" &&
        decls["animation-duration"] === "0s" &&
        decls.transition === "none" &&
        decls["transition-duration"] === "0s"
      ) {
        return true
      }
    }
  }
  return false
}

function hasManifestDrawerEndingStyleFix(cssObj) {
  if (!cssObj || typeof cssObj !== "object") {
    return false
  }
  for (const [selector, decls] of Object.entries(cssObj)) {
    if (
      DRAWER_ENDING_STYLE_RULE_RE.test(selector) &&
      decls &&
      typeof decls === "object" &&
      typeof decls["transition-property"] === "string" &&
      decls["transition-property"].replace(/\s+/g, " ").trim() ===
        "transform, opacity, filter"
    ) {
      return true
    }
  }
  return false
}

function hasManifestAdaptiveSwappedRule(cssObj) {
  if (!cssObj || typeof cssObj !== "object") {
    return false
  }
  let hasOpen = false
  let hasStartingStyle = false
  for (const [selector, decls] of Object.entries(cssObj)) {
    if (
      !decls ||
      typeof decls !== "object" ||
      decls.animation !== "none" ||
      decls["animation-duration"] !== "0s" ||
      decls["transition-duration"] !== "0s"
    ) {
      continue
    }
    if (ADAPTIVE_SWAPPED_OPEN_RE.test(selector)) {
      hasOpen = true
    }
    if (ADAPTIVE_SWAPPED_STARTING_RE.test(selector)) {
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

  const cssEntries =
    adaptiveOverlayCssManifest.css &&
    typeof adaptiveOverlayCssManifest.css === "object"
      ? Object.entries(adaptiveOverlayCssManifest.css)
      : []
  let hasDialogHasRule = false
  let hasSheetHasRule = false
  for (const [selector, decls] of cssEntries) {
    if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(selector)) {
      errors.push(
        `[non-modal-has-css-sync] ${adaptiveOverlayCssManifestPath} uses adjacent sibling '+' in "${selector}" — MUST use general sibling '~' to cross Base UI FloatingFocusManager <FocusGuard> spans.`,
      )
    }
    if (decls && typeof decls === "object" && decls.display === "none") {
      if (NON_MODAL_DIALOG_HAS_RULE_RE.test(selector)) {
        hasDialogHasRule = true
      }
      if (NON_MODAL_SHEET_HAS_RULE_RE.test(selector)) {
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
  if (
    !hasManifestCoarseCloseTargetRule(
      adaptiveOverlayCssManifest.css,
      DIALOG_CLOSE_AFTER_RE,
    )
  ) {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} "css" must define @media (any-pointer: coarse) 44x44px (2.75rem) ::after hit target on [data-slot="dialog-content"] > [data-slot="dialog-close"].`,
    )
  }
  if (
    !hasManifestCoarseCloseTargetRule(
      adaptiveOverlayCssManifest.css,
      SHEET_CLOSE_AFTER_RE,
    )
  ) {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} "css" must define @media (any-pointer: coarse) 44x44px (2.75rem) ::after hit target on [data-slot="sheet-content"] > [data-slot="sheet-close"].`,
    )
  }
  if (
    !hasManifestReducedMotionRule(
      adaptiveOverlayCssManifest.css,
      DIALOG_OVERLAY_SLOT_RE,
    )
  ) {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} "css" must disable animations/transitions on [data-slot="dialog-overlay"] under @media (prefers-reduced-motion: reduce).`,
    )
  }
  if (!hasManifestAdaptiveSwappedRule(adaptiveOverlayCssManifest.css)) {
    errors.push(
      `[split-surface-css-governance] ${adaptiveOverlayCssManifestPath} "css" must define anti-flash [data-adaptive-swapped][data-open] and [data-adaptive-swapped][data-starting-style] suppression rules.`,
    )
  }
}

const ADAPTIVE_OVERLAY_CSS_PATH =
  "registry/shadcn/styles/adaptive-overlay-css.manifest.json"
const DRAWER_KEYBOARD_SHELL_PATH =
  "registry/shadcn/ui/overlays/drawer-keyboard-shell.manifest.json"
const ALERT_DRAWER_PATH =
  "registry/shadcn/ui/overlays/alert-drawer.manifest.json"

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
        `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} must declare "Jbmanllr/shadcn-extended/adaptive-overlay-css" in registryDependencies so shared Dialog/Sheet/[data-adaptive-swapped] CSS has a single source of truth.`,
      )
    }

    if (!hasManifestDrawerEndingStyleFix(drawerKeyboardShellManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} "css" must define [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter } (Chromium #12665).`,
      )
    }

    for (const selector of collectCssSelectors(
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
    if (
      !hasManifestReducedMotionRule(
        alertDrawerOverlayManifest.css,
        ALERT_DIALOG_OVERLAY_SLOT_RE,
      )
    ) {
      errors.push(
        `[split-surface-css-governance] ${alertDrawerOverlayManifestPath} "css" must disable animations/transitions on [data-slot="alert-dialog-overlay"] under @media (prefers-reduced-motion: reduce).`,
      )
    }
    if (!hasManifestAdaptiveSwappedRule(alertDrawerOverlayManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${alertDrawerOverlayManifestPath} "css" must define anti-flash [data-adaptive-swapped][data-open] and [data-adaptive-swapped][data-starting-style] suppression rules.`,
      )
    }
  }

  validateIndexCssNonModalHasRules(indexCssSource, indexCssPath, errors)

  return errors
}
