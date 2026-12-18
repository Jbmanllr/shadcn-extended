import type { BuilderContainerId } from "../adaptive-builder-catalog"
import shellPartsSource from "./surface-shell-parts.tsx?raw"

const SCROLL_BODY_BASE =
  "flex min-h-0 flex-col scroll-py-4 overflow-y-auto overscroll-contain"

function extractFunctionSource(fnName: string): string {
  const marker = `export function ${fnName}(`
  const parts = shellPartsSource.split(marker)
  if (parts.length !== 2) {
    throw new Error(
      `Expected exactly 1 "${fnName}" declaration in surface-shell-parts.tsx, found ${parts.length - 1}.`,
    )
  }
  const rest = parts[1]!
  const nextExport = rest.indexOf("\nexport function ")
  return nextExport === -1 ? rest : rest.slice(0, nextExport)
}

function extractSingleClassName(fnName: string, tag?: string): string {
  const body = extractFunctionSource(fnName)
  const pattern = tag
    ? new RegExp(`<${tag}[\\s\\S]*?className="([^"]+)"`, "g")
    : /className="([^"]+)"/g
  const matches = [...body.matchAll(pattern)]
  if (matches.length !== 1) {
    throw new Error(
      `Expected exactly 1 static className${tag ? ` on <${tag}>` : ""} in "${fnName}", found ${matches.length}.`,
    )
  }
  return matches[0]![1]!
}

function extractTernaryClassNames(fnName: string): readonly [string, string] {
  const body = extractFunctionSource(fnName)
  const match = /className=\{\s*\w+\s*\?\s*"([^"]+)"\s*:\s*"([^"]+)"\s*\}/.exec(
    body,
  )
  if (!match) {
    throw new Error(
      `Expected a static ternary className in "${fnName}" inside surface-shell-parts.tsx.`,
    )
  }
  return [match[1]!, match[2]!]
}

const [drawerFormFooterClassName, drawerFooterClassName] =
  extractTernaryClassNames("StudioDrawerShellFooter")

/**
 * Single source of truth for Surface shell classes, footer wrappers, and host copy
 * shared by live Adaptive Composer Studio (`adaptive-builder-stage*.tsx`) and emitted
 * recipes (`codegen/*.ts`). Static `@/components/ui/*` classes are parsed fail-closed
 * from `surface-shell-parts.tsx?raw` so live components stay statically linted and
 * codegen can never drift from them.
 */
export const SURFACE_SHELL = Object.freeze({
  drawer: Object.freeze({
    cornerCloseClassName: extractSingleClassName(
      "StudioDrawerCornerClose",
      "Button",
    ),
    contentClassName: extractSingleClassName("StudioDrawerShellContent"),
    keyboardBodyClassName: extractSingleClassName(
      "StudioDrawerShellKeyboardBody",
    ),
    bodyScrollClassName: `${SCROLL_BODY_BASE} px-4 pt-2 pb-4`,
    formFooterClassName: drawerFormFooterClassName,
    footerClassName: drawerFooterClassName,
  }),
  sheet: Object.freeze({
    contentClassName: extractSingleClassName("StudioSheetShellContent"),
    bodyScrollClassName: `${SCROLL_BODY_BASE} px-4 py-1`,
    footerClassName: extractSingleClassName("StudioSheetShellFooter"),
  }),
  dialog: Object.freeze({
    contentClassName: extractSingleClassName("StudioDialogShellContent"),
    bodyScrollClassName: `${SCROLL_BODY_BASE} -m-1 min-w-0 p-1`,
  }),
  popover: Object.freeze({
    calendarContentClassName: "max-h-[var(--available-height)] w-auto",
    calendarBodyClassName: "overflow-auto",
    calendarScrollAttr: "calendar",
    footerClassName:
      "mt-2 flex items-center justify-end gap-2 border-t border-border pt-3",
    stagedPopupFooterClassName:
      "flex items-center justify-end gap-1.5 border-t border-border p-1.5",
  }),
  alertDrawer: Object.freeze({
    contentClassName: extractSingleClassName("StudioAlertDrawerShellContent"),
    headerClassName: extractSingleClassName("StudioAlertDrawerShellHeader"),
    footerClassName: extractSingleClassName("StudioAlertDrawerShellFooter"),
  }),
  menu: Object.freeze({
    contentWidthClassName: "w-56",
    contextTriggerPrompt: "Right-click or long-press here",
    navigationAriaLabel: "Workspace navigation",
    menubarPrimaryLabel: "File",
  }),
})

export function getOverlayFooterClassName(
  containerId: BuilderContainerId,
  isFormSaveFooter: boolean,
): string | undefined {
  if (containerId === "drawer" || containerId === "drawer-keyboard-shell") {
    return isFormSaveFooter
      ? SURFACE_SHELL.drawer.formFooterClassName
      : SURFACE_SHELL.drawer.footerClassName
  }
  if (containerId === "sheet") {
    return SURFACE_SHELL.sheet.footerClassName
  }
  return undefined
}

export function getOverlayContentClassName(
  containerId: BuilderContainerId,
  isCalendarPopover: boolean,
): string | undefined {
  switch (containerId) {
    case "drawer":
    case "drawer-keyboard-shell":
      return SURFACE_SHELL.drawer.contentClassName
    case "sheet":
      return SURFACE_SHELL.sheet.contentClassName
    case "dialog":
      return SURFACE_SHELL.dialog.contentClassName
    case "popover":
      return isCalendarPopover
        ? SURFACE_SHELL.popover.calendarContentClassName
        : undefined
    default:
      return undefined
  }
}

export function getOverlayScrollBodyClassName(
  containerId: "drawer" | "sheet" | "dialog",
): string {
  return SURFACE_SHELL[containerId].bodyScrollClassName
}
