import {
  collectExecutableGlobImports,
  isDocsPlaygroundOrRecipePath,
  isRegistryPath,
  toPosixPath,
} from "../registry-scan.mjs"
import { checkCoreTargetAgnosticPurity } from "./core-purity-invariants.mjs"
import {
  checkBarAndIndicatorCssInvariants,
  checkNoBaseUiDataSelectedVariant,
  checkNoMergePropsUndefinedKeys,
  checkNoOverlayShellDataSlotOverride,
  checkOverflowClearance,
  checkPickerZoneNoInsetOverride,
  checkVerticalSeparatorAlignment,
} from "./css-invariants.mjs"
import {
  checkDateTimePurity,
  checkNoAsNever,
  checkNoDirectMatchMedia,
  checkNoRawUseLayoutEffect,
  checkNoStaticJsxInspection,
  checkNoTestId,
  checkStockFirstZeroRestyle,
  checkTemporalImports,
} from "./governance-invariants.mjs"
import {
  attachSourceContext,
  createSourceInspectionContext,
  hasUseClientDirective,
} from "./source-context.mjs"

export { hasUseClientDirective }

const EMPTY_BAR_INDICATOR_FILES = new Set()

function validateInspectionOptions(fnName, options) {
  if (options === undefined) {
    return {}
  }
  if (
    typeof options !== "object" ||
    options === null ||
    Array.isArray(options) ||
    "kind" in options
  ) {
    throw new TypeError(
      `${fnName} expects an optional plain options object (got ${options === null ? "null" : typeof options}).`,
    )
  }
  return options
}

export function inspectRegistrySourceFile(source, relPath, options) {
  const opts = validateInspectionOptions("inspectRegistrySourceFile", options)
  const barIndicatorFiles =
    opts.barIndicatorFiles === undefined
      ? EMPTY_BAR_INDICATOR_FILES
      : opts.barIndicatorFiles
  if (typeof barIndicatorFiles?.has !== "function") {
    throw new TypeError(
      "inspectRegistrySourceFile requires options.barIndicatorFiles to expose a Set-like has() predicate.",
    )
  }

  const relPosix = toPosixPath(relPath)
  const ctx = createSourceInspectionContext(
    source,
    relPosix,
    opts.parsedSourceFile,
  )
  const specifiers = ctx.sites.map((site) => site.specifier)
  const errors = isRegistryPath(relPosix)
    ? [
        ...checkDateTimePurity(ctx),
        ...checkTemporalImports(ctx),
        ...checkCoreTargetAgnosticPurity(ctx),
        ...checkStockFirstZeroRestyle(ctx),
        ...checkNoBaseUiDataSelectedVariant(ctx),
        ...checkNoOverlayShellDataSlotOverride(ctx),
        ...checkVerticalSeparatorAlignment(ctx),
        ...checkOverflowClearance(ctx),
        ...checkBarAndIndicatorCssInvariants(ctx, barIndicatorFiles),
        ...checkNoStaticJsxInspection(ctx),
        ...checkPickerZoneNoInsetOverride(ctx),
        ...checkNoDirectMatchMedia(ctx),
        ...checkNoRawUseLayoutEffect(ctx),
        ...checkNoAsNever(ctx),
        ...checkNoTestId(ctx),
        ...checkNoMergePropsUndefinedKeys(ctx),
      ]
    : []
  return attachSourceContext({ errors, specifiers }, ctx)
}

export function inspectPlaygroundSourceFile(source, relPath, options) {
  const opts = validateInspectionOptions("inspectPlaygroundSourceFile", options)
  const relPosix = toPosixPath(relPath)
  const ctx = createSourceInspectionContext(
    source,
    relPosix,
    opts.parsedSourceFile,
  )
  const globSpecifiers =
    opts.workspaceFiles !== undefined && source.includes("import.meta")
      ? collectExecutableGlobImports(
          ctx.sourceFile,
          relPosix,
          opts.workspaceFiles,
        )
      : []
  const specifiers =
    globSpecifiers.length > 0
      ? [
          ...new Set([
            ...ctx.sites.map((site) => site.specifier),
            ...globSpecifiers,
          ]),
        ]
      : ctx.sites.map((site) => site.specifier)
  const errors = []
  if (
    relPosix.startsWith("apps/docs/src/") ||
    relPosix.startsWith("tests/") ||
    relPosix.startsWith("apps/docs/tests/")
  ) {
    errors.push(...checkTemporalImports(ctx))
  }
  if (isDocsPlaygroundOrRecipePath(relPosix)) {
    errors.push(
      ...checkVerticalSeparatorAlignment(ctx),
      ...checkNoOverlayShellDataSlotOverride(ctx),
      ...checkNoBaseUiDataSelectedVariant(ctx),
    )
  }
  return { errors, specifiers }
}
