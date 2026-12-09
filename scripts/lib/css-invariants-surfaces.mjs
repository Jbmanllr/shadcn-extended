import ts from "typescript"

import {
  extractCssRuleBlocks,
  findObjectBindingPath,
  getLineNumber,
  isIdentifierShadowed,
  parseWithParents,
  resolveLexicalBindings,
  resolveLexicalPropertyName,
  resolveStaticKeyExpr,
  stripCssComments,
  unwrapTypeExpressions,
} from "./css-invariants-ast.mjs"
import { toPosixPath } from "./registry-scan.mjs"

const NON_MODAL_SHEET_HAS_RULE_RE =
  /\[data-slot=["']sheet-overlay["']\]:has\(\s*~\s*\[data-slot=["']sheet-content["']\]\[data-non-modal\]\s*\)/
const NON_MODAL_DIALOG_HAS_RULE_RE =
  /\[data-slot=["']dialog-overlay["']\]:has\(\s*~\s*\[data-slot=["']dialog-content["']\]\[data-non-modal\]\s*\)/
const FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE =
  /\[data-slot=["'](?:sheet|dialog)-overlay["']\]:has\(\s*\+/
const CSS_DISPLAY_NONE_DECL_RE =
  /(?:^|;)\s*display\s*:\s*none(?:\s*!\s*important)?\s*(?:;|$)/i
const BASE_UI_DIALOG_SPECIFIER = "@base-ui/react/dialog"
const FORBIDDEN_DIALOG_JSX_PARTS = new Set(["Portal", "Popup"])
const DIALOG_MODULE_EXPORTS = new Map([
  ["Dialog", "dialog"],
  ["Portal", "Portal"],
  ["DialogPortal", "Portal"],
  ["Popup", "Popup"],
  ["DialogPopup", "Popup"],
])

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

function stepDialogTargets(targets, propName, visited) {
  const next = new Set()
  for (const target of targets) {
    if (typeof target === "string") {
      const stepped =
        target === "namespace"
          ? (DIALOG_MODULE_EXPORTS.get(propName) ?? null)
          : target === "dialog" && FORBIDDEN_DIALOG_JSX_PARTS.has(propName)
            ? propName
            : null
      if (stepped !== null) next.add(stepped)
      continue
    }
    if (!ts.isObjectLiteralExpression(target)) continue
    for (const prop of target.properties) {
      let resolved = null
      if (
        ts.isPropertyAssignment(prop) &&
        resolveLexicalPropertyName(prop.name) === propName
      ) {
        resolved = resolveDialogTargets(prop.initializer, visited)
      } else if (
        ts.isShorthandPropertyAssignment(prop) &&
        prop.name.text === propName
      ) {
        resolved = resolveDialogTargets(prop.name, visited)
      } else if (ts.isSpreadAssignment(prop)) {
        resolved = stepDialogTargets(
          resolveDialogTargets(prop.expression, visited),
          propName,
          visited,
        )
      }
      if (resolved) for (const r of resolved) next.add(r)
    }
  }
  return next
}

function resolveDialogVariableBinding(decl, identifierName, visited) {
  if (visited.has(decl) || !decl.initializer) return new Set()
  const nextVisited = new Set([...visited, decl])
  if (ts.isIdentifier(decl.name)) {
    return resolveDialogTargets(decl.initializer, nextVisited)
  }
  const propPath = findObjectBindingPath(decl.name, identifierName)
  if (propPath === null) return new Set()
  let current = resolveDialogTargets(decl.initializer, nextVisited)
  for (const key of propPath) {
    current = stepDialogTargets(current, key, nextVisited)
    if (current.size === 0) break
  }
  return current
}

function resolveDialogImportInStatements(statements, identifierName) {
  for (const stmt of statements) {
    const clause = ts.isImportDeclaration(stmt) ? stmt.importClause : undefined
    if (!clause || clause.isTypeOnly) continue
    if (clause.name?.text === identifierName) return new Set()
    const bindings = clause.namedBindings
    if (!bindings) continue
    const isDialogMod =
      ts.isStringLiteral(stmt.moduleSpecifier) &&
      stmt.moduleSpecifier.text === BASE_UI_DIALOG_SPECIFIER
    if (
      ts.isNamespaceImport(bindings) &&
      bindings.name.text === identifierName
    ) {
      return isDialogMod ? new Set(["namespace"]) : new Set()
    }
    if (ts.isNamedImports(bindings)) {
      const spec = bindings.elements.find(
        (s) => !s.isTypeOnly && s.name.text === identifierName,
      )
      if (!spec) continue
      if (!isDialogMod) return new Set()
      const mapped = DIALOG_MODULE_EXPORTS.get(
        (spec.propertyName ?? spec.name).text,
      )
      return mapped ? new Set([mapped]) : new Set()
    }
  }
  return null
}

function resolveDialogIdentifierInScope(identifierName, fromNode, visited) {
  const bindings = resolveLexicalBindings(identifierName, fromNode, {
    constOnly: false,
    includeDestructured: true,
  })
  if (bindings.length > 0) {
    const targets = new Set()
    for (const { decl } of bindings) {
      for (const t of resolveDialogVariableBinding(
        decl,
        identifierName,
        visited,
      )) {
        targets.add(t)
      }
    }
    return targets
  }
  if (isIdentifierShadowed(identifierName, fromNode, { ignoreImports: true })) {
    return new Set()
  }
  for (let scope = fromNode?.parent; scope; scope = scope.parent) {
    if (ts.isSourceFile(scope) || ts.isModuleBlock(scope)) {
      const imported = resolveDialogImportInStatements(
        scope.statements,
        identifierName,
      )
      if (imported !== null) {
        return imported
      }
    }
  }
  return new Set()
}

function resolveDialogTargets(rawExpr, visited = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) return new Set()
  if (ts.isObjectLiteralExpression(expr)) return new Set([expr])
  if (ts.isIdentifier(expr)) {
    return resolveDialogIdentifierInScope(
      expr.text,
      expr,
      new Set([...visited, expr]),
    )
  }
  if (
    ts.isPropertyAccessExpression(expr) ||
    ts.isElementAccessExpression(expr)
  ) {
    const key = ts.isPropertyAccessExpression(expr)
      ? expr.name.text
      : resolveStaticKeyExpr(expr.argumentExpression)
    return key === null
      ? new Set()
      : stepDialogTargets(
          resolveDialogTargets(expr.expression, visited),
          key,
          visited,
        )
  }
  if (ts.isConditionalExpression(expr)) {
    return new Set([
      ...resolveDialogTargets(expr.whenTrue, visited),
      ...resolveDialogTargets(expr.whenFalse, visited),
    ])
  }
  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      return resolveDialogTargets(expr.right, visited)
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken
    ) {
      return new Set([
        ...resolveDialogTargets(expr.left, visited),
        ...resolveDialogTargets(expr.right, visited),
      ])
    }
  }
  return new Set()
}

function findRawDialogJsxViolations(sourceFile) {
  const violations = []
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      for (const target of resolveDialogTargets(node.tagName)) {
        if (
          typeof target === "string" &&
          FORBIDDEN_DIALOG_JSX_PARTS.has(target)
        ) {
          violations.push({
            part: target,
            tagText: node.tagName.getText(sourceFile),
            line: getLineNumber(sourceFile, node),
          })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return violations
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

/**
 * Fail-fast distributed manifest CSS governance validator for the isolated
 * per-Surface foundation layer (ADR-0018).
 */
export function validateSplitSurfaceCssGovernance({
  drawerManifest,
  sheetManifest,
  dialogManifest,
  popoverManifest,
  alertDrawerManifest,
  drawerKeyboardShellManifest,
  alertDrawerOverlayManifest,
  sheetSource,
  dialogSource,
  indexCssSource,
  drawerManifestPath = "registry/shadcn/ui/foundation/surfaces/drawer-surface.manifest.json",
  sheetManifestPath = "registry/shadcn/ui/foundation/surfaces/sheet-surface.manifest.json",
  dialogManifestPath = "registry/shadcn/ui/foundation/surfaces/dialog-surface.manifest.json",
  popoverManifestPath = "registry/shadcn/ui/foundation/surfaces/popover-surface.manifest.json",
  alertDrawerManifestPath = "registry/shadcn/ui/foundation/surfaces/alert-drawer-surface.manifest.json",
  drawerKeyboardShellManifestPath = "registry/shadcn/ui/overlays/drawer-keyboard-shell.manifest.json",
  alertDrawerOverlayManifestPath = "registry/shadcn/ui/overlays/alert-drawer.manifest.json",
  sheetSourcePath = "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
  dialogSourcePath = "registry/shadcn/ui/foundation/surfaces/dialog-surface.tsx",
  indexCssPath = "src/index.css",
  parsedSheetSource,
  parsedDialogSource,
} = {}) {
  const errors = []

  if (!drawerManifest || typeof drawerManifest !== "object") {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${drawerManifestPath}.`,
    )
  } else {
    if (!hasManifestDrawerEndingStyleFix(drawerManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${drawerManifestPath} "css" must define [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter } (Chromium #12665).`,
      )
    }
    if (!hasManifestAdaptiveSwappedRule(drawerManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${drawerManifestPath} "css" must define anti-flash [data-adaptive-swapped][data-open] and [data-adaptive-swapped][data-starting-style] suppression rules.`,
      )
    }
  }

  if (!sheetManifest || typeof sheetManifest !== "object") {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${sheetManifestPath}.`,
    )
  } else {
    const cssEntries =
      sheetManifest.css && typeof sheetManifest.css === "object"
        ? Object.entries(sheetManifest.css)
        : []
    let hasSheetHasRule = false
    for (const [selector, decls] of cssEntries) {
      if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(selector)) {
        errors.push(
          `[non-modal-has-css-sync] ${sheetManifestPath} uses adjacent sibling '+' in "${selector}" — MUST use general sibling '~' to cross Base UI FloatingFocusManager <FocusGuard> spans.`,
        )
      }
      if (
        decls &&
        typeof decls === "object" &&
        decls.display === "none" &&
        NON_MODAL_SHEET_HAS_RULE_RE.test(selector)
      ) {
        hasSheetHasRule = true
      }
    }
    if (!hasSheetHasRule) {
      errors.push(
        `[non-modal-has-css-sync] ${sheetManifestPath} "css" must hide [data-slot="sheet-overlay"] via :has(~ [data-slot="sheet-content"][data-non-modal]) { display: none }.`,
      )
    }
    if (
      !hasManifestCoarseCloseTargetRule(sheetManifest.css, SHEET_CLOSE_AFTER_RE)
    ) {
      errors.push(
        `[split-surface-css-governance] ${sheetManifestPath} "css" must define @media (any-pointer: coarse) 44x44px (2.75rem) ::after hit target on [data-slot="sheet-content"] > [data-slot="sheet-close"].`,
      )
    }
    if (!hasManifestAdaptiveSwappedRule(sheetManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${sheetManifestPath} "css" must define anti-flash [data-adaptive-swapped][data-open] and [data-adaptive-swapped][data-starting-style] suppression rules.`,
      )
    }
  }

  if (!dialogManifest || typeof dialogManifest !== "object") {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${dialogManifestPath}.`,
    )
  } else {
    const cssEntries =
      dialogManifest.css && typeof dialogManifest.css === "object"
        ? Object.entries(dialogManifest.css)
        : []
    let hasDialogHasRule = false
    for (const [selector, decls] of cssEntries) {
      if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(selector)) {
        errors.push(
          `[non-modal-has-css-sync] ${dialogManifestPath} uses adjacent sibling '+' in "${selector}" — MUST use general sibling '~' to cross Base UI FloatingFocusManager <FocusGuard> spans.`,
        )
      }
      if (
        decls &&
        typeof decls === "object" &&
        decls.display === "none" &&
        NON_MODAL_DIALOG_HAS_RULE_RE.test(selector)
      ) {
        hasDialogHasRule = true
      }
    }
    if (!hasDialogHasRule) {
      errors.push(
        `[non-modal-has-css-sync] ${dialogManifestPath} "css" must hide [data-slot="dialog-overlay"] via :has(~ [data-slot="dialog-content"][data-non-modal]) { display: none }.`,
      )
    }
    if (
      !hasManifestCoarseCloseTargetRule(
        dialogManifest.css,
        DIALOG_CLOSE_AFTER_RE,
      )
    ) {
      errors.push(
        `[split-surface-css-governance] ${dialogManifestPath} "css" must define @media (any-pointer: coarse) 44x44px (2.75rem) ::after hit target on [data-slot="dialog-content"] > [data-slot="dialog-close"].`,
      )
    }
    if (
      !hasManifestReducedMotionRule(dialogManifest.css, DIALOG_OVERLAY_SLOT_RE)
    ) {
      errors.push(
        `[split-surface-css-governance] ${dialogManifestPath} "css" must disable animations/transitions on [data-slot="dialog-overlay"] under @media (prefers-reduced-motion: reduce).`,
      )
    }
    if (!hasManifestAdaptiveSwappedRule(dialogManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${dialogManifestPath} "css" must define anti-flash [data-adaptive-swapped][data-open] and [data-adaptive-swapped][data-starting-style] suppression rules.`,
      )
    }
  }

  if (!popoverManifest || typeof popoverManifest !== "object") {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${popoverManifestPath}.`,
    )
  } else if (!hasManifestAdaptiveSwappedRule(popoverManifest.css)) {
    errors.push(
      `[split-surface-css-governance] ${popoverManifestPath} "css" must define anti-flash [data-adaptive-swapped][data-open] and [data-adaptive-swapped][data-starting-style] suppression rules.`,
    )
  }

  if (!alertDrawerManifest || typeof alertDrawerManifest !== "object") {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${alertDrawerManifestPath}.`,
    )
  } else {
    if (
      !hasManifestReducedMotionRule(
        alertDrawerManifest.css,
        ALERT_DIALOG_OVERLAY_SLOT_RE,
      )
    ) {
      errors.push(
        `[split-surface-css-governance] ${alertDrawerManifestPath} "css" must disable animations/transitions on [data-slot="alert-dialog-overlay"] under @media (prefers-reduced-motion: reduce).`,
      )
    }
    if (!hasManifestDrawerEndingStyleFix(alertDrawerManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${alertDrawerManifestPath} "css" must define [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter } (Chromium #12665).`,
      )
    }
    if (!hasManifestAdaptiveSwappedRule(alertDrawerManifest.css)) {
      errors.push(
        `[split-surface-css-governance] ${alertDrawerManifestPath} "css" must define anti-flash [data-adaptive-swapped][data-open] and [data-adaptive-swapped][data-starting-style] suppression rules.`,
      )
    }
  }

  if (
    !drawerKeyboardShellManifest ||
    typeof drawerKeyboardShellManifest !== "object"
  ) {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${drawerKeyboardShellManifestPath}.`,
    )
  } else if (
    !hasManifestDrawerEndingStyleFix(drawerKeyboardShellManifest.css)
  ) {
    errors.push(
      `[split-surface-css-governance] ${drawerKeyboardShellManifestPath} "css" must define [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter } (Chromium #12665).`,
    )
  }

  if (
    !alertDrawerOverlayManifest ||
    typeof alertDrawerOverlayManifest !== "object"
  ) {
    errors.push(
      `[split-surface-css-governance] Missing required surface manifest ${alertDrawerOverlayManifestPath}.`,
    )
  } else if (
    !hasManifestReducedMotionRule(
      alertDrawerOverlayManifest.css,
      ALERT_DIALOG_OVERLAY_SLOT_RE,
    )
  ) {
    errors.push(
      `[split-surface-css-governance] ${alertDrawerOverlayManifestPath} "css" must disable animations/transitions on [data-slot="alert-dialog-overlay"] under @media (prefers-reduced-motion: reduce).`,
    )
  }

  validateIndexCssNonModalHasRules(indexCssSource, indexCssPath, errors)

  for (const [source, relPath, stockName, preParsed] of [
    [sheetSource, sheetSourcePath, "SheetContent", parsedSheetSource],
    [dialogSource, dialogSourcePath, "DialogContent", parsedDialogSource],
  ]) {
    if (typeof source !== "string") {
      errors.push(
        `[non-modal-has-css-sync] Missing required surface source ${relPath}.`,
      )
      continue
    }
    const sf = preParsed ?? parseWithParents(source, toPosixPath(relPath))
    for (const v of findRawDialogJsxViolations(sf)) {
      errors.push(
        `[non-modal-has-css-sync] ${relPath}:${v.line} must not render raw @base-ui/react/dialog ${v.part} (<${v.tagText}>) — delegate to unmodified stock ${stockName} with data-non-modal (ADR-0015).`,
      )
    }
  }

  return errors
}
