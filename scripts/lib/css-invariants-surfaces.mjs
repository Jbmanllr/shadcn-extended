import {
  extractCssRuleBlocks,
  stripCssComments,
} from "./css-invariants-ast.mjs"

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

/**
 * Fail-fast distributed manifest CSS governance validator for the isolated
 * overlay shells (`drawer-keyboard-shell`, `alert-drawer`) and root stylesheet
 * (ADR-0018).
 */
export function validateSplitSurfaceCssGovernance({
  drawerKeyboardShellManifest,
  alertDrawerOverlayManifest,
  indexCssSource,
  drawerKeyboardShellManifestPath = "registry/shadcn/ui/overlays/drawer-keyboard-shell.manifest.json",
  alertDrawerOverlayManifestPath = "registry/shadcn/ui/overlays/alert-drawer.manifest.json",
  indexCssPath = "src/index.css",
} = {}) {
  const errors = []

  if (
    !drawerKeyboardShellManifest ||
    typeof drawerKeyboardShellManifest !== "object"
  ) {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${drawerKeyboardShellManifestPath}.`,
    )
  } else {
    if (!hasManifestDrawerEndingStyleFix(drawerKeyboardShellManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} "css" must define [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter } (Chromium #12665).`,
      )
    }
    const cssEntries =
      drawerKeyboardShellManifest.css &&
      typeof drawerKeyboardShellManifest.css === "object"
        ? Object.entries(drawerKeyboardShellManifest.css)
        : []
    let hasDialogHasRule = false
    let hasSheetHasRule = false
    for (const [selector, decls] of cssEntries) {
      if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(selector)) {
        errors.push(
          `[non-modal-has-css-sync] ${drawerKeyboardShellManifestPath} uses adjacent sibling '+' in "${selector}" — MUST use general sibling '~' to cross Base UI FloatingFocusManager <FocusGuard> spans.`,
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
        `[non-modal-has-css-sync] ${drawerKeyboardShellManifestPath} "css" must hide [data-slot="dialog-overlay"] via :has(~ [data-slot="dialog-content"][data-non-modal]) { display: none }.`,
      )
    }
    if (!hasSheetHasRule) {
      errors.push(
        `[non-modal-has-css-sync] ${drawerKeyboardShellManifestPath} "css" must hide [data-slot="sheet-overlay"] via :has(~ [data-slot="sheet-content"][data-non-modal]) { display: none }.`,
      )
    }
    if (
      !hasManifestCoarseCloseTargetRule(
        drawerKeyboardShellManifest.css,
        DIALOG_CLOSE_AFTER_RE,
      )
    ) {
      errors.push(
        `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} "css" must define @media (any-pointer: coarse) 44x44px (2.75rem) ::after hit target on [data-slot="dialog-content"] > [data-slot="dialog-close"].`,
      )
    }
    if (
      !hasManifestCoarseCloseTargetRule(
        drawerKeyboardShellManifest.css,
        SHEET_CLOSE_AFTER_RE,
      )
    ) {
      errors.push(
        `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} "css" must define @media (any-pointer: coarse) 44x44px (2.75rem) ::after hit target on [data-slot="sheet-content"] > [data-slot="sheet-close"].`,
      )
    }
    if (
      !hasManifestReducedMotionRule(
        drawerKeyboardShellManifest.css,
        DIALOG_OVERLAY_SLOT_RE,
      )
    ) {
      errors.push(
        `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} "css" must disable animations/transitions on [data-slot="dialog-overlay"] under @media (prefers-reduced-motion: reduce).`,
      )
    }
    if (!hasManifestAdaptiveSwappedRule(drawerKeyboardShellManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} "css" must define anti-flash [data-adaptive-swapped][data-open] and [data-adaptive-swapped][data-starting-style] suppression rules.`,
      )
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
