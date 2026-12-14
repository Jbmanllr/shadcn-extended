declare const process: { readonly env: { readonly NODE_ENV?: string } }

export type GridStartValue = number | "auto"

// Read `process.env.NODE_ENV` directly so production bundlers statically fold
// it to `false` without requiring a `process` polyfill.
function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

export function warnGridDev(message: string): void {
  if (isDevEnvironment()) {
    console.warn(`[Grid] ${message}`)
  }
}

export function isFinitePositiveInt(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 1
  )
}

export function normalizeColumns(value: unknown, silent = false): number {
  if (value === undefined) {
    return 1
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`columns\` value (${String(value)}); expected a finite positive integer. Falling back to 1.`,
    )
  }
  return 1
}

export function normalizeRows(
  value: unknown,
  silent = false,
): number | undefined {
  if (value === undefined) {
    return undefined
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`rows\` value (${String(value)}); expected a finite positive integer. Falling back to content-created rows.`,
    )
  }
  return undefined
}

export function normalizeSpan(
  value: unknown,
  propName: "colSpan" | "rowSpan",
  silent = false,
): number {
  if (value === undefined) {
    return 1
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`${propName}\` value (${String(value)}); expected a finite positive integer. Falling back to 1.`,
    )
  }
  return 1
}

export function normalizeStart(
  value: unknown,
  propName: "colStart" | "rowStart",
  silent = false,
): GridStartValue {
  if (value === undefined || value === "auto") {
    return "auto"
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`${propName}\` value (${String(value)}); expected a finite positive integer or "auto". Falling back to "auto".`,
    )
  }
  return "auto"
}

export interface GridBreakpointClasses {
  readonly columns: string
  readonly rows: string
  readonly colStart: string
  readonly rowStart: string
  readonly colSpan: string
  readonly rowSpan: string
  readonly unitCell: string
  readonly cutV: string
  readonly cutH: string
  readonly markX: string
  readonly markY: string
}

/**
 * Single editable typed table of complete, statically discoverable Tailwind v4
 * utility classes grouped by responsive mode (`container` and `viewport`).
 *
 * Tailwind v4 compiles each entry from the host stylesheet's `@theme`
 * `--container-*` and `--breakpoint-*` tokens and silently drops removed
 * variants so the preceding tier stays active. To register a custom name (such
 * as `card` at `22rem` or `wide` at `40rem`), declare `--container-card` /
 * `--container-wide` in the host `@theme` and add matching entries here.
 */
export const GRID_BREAKPOINTS = {
  container: {
    "3xs": {
      columns: "@3xs/grid-space:[--_grid-cols:var(--_gc-3xs)]",
      rows: "@3xs/grid-space:[--_grid-rows:var(--_gr-3xs)]",
      colStart:
        "@3xs/grid-space:[--_c-start-cq:var(--_cs-3xs)] @3xs/grid-space:[--_c-start-num-cq:var(--_csn-3xs)]",
      rowStart: "@3xs/grid-space:[--_r-start-cq:var(--_rs-3xs)]",
      colSpan: "@3xs/grid-space:[--_c-span-cq:var(--_cp-3xs)]",
      rowSpan: "@3xs/grid-space:[--_r-span-cq:var(--_rp-3xs)]",
      unitCell: "@3xs/grid-space:[--_sq-a-cq:var(--_sqa-cq-3xs)]",
      cutV: "@3xs/grid-space:[--_cut-v:var(--_cv-3xs)] @3xs/grid-space:[--_cut-v-tier:var(--_cvt-3xs)]",
      cutH: "@3xs/grid-space:[--_cut-h:var(--_ch-3xs)] @3xs/grid-space:[--_cut-h-tier:var(--_cht-3xs)]",
      markX:
        "@3xs/grid-space:[--_mxc-cq:var(--_mxc-c-3xs)] @3xs/grid-space:[--_mxk-cq:var(--_mxk-c-3xs)]",
      markY:
        "@3xs/grid-space:[--_myc-cq:var(--_myc-c-3xs)] @3xs/grid-space:[--_myk-cq:var(--_myk-c-3xs)]",
    },
    "2xs": {
      columns: "@2xs/grid-space:[--_grid-cols:var(--_gc-2xs)]",
      rows: "@2xs/grid-space:[--_grid-rows:var(--_gr-2xs)]",
      colStart:
        "@2xs/grid-space:[--_c-start-cq:var(--_cs-2xs)] @2xs/grid-space:[--_c-start-num-cq:var(--_csn-2xs)]",
      rowStart: "@2xs/grid-space:[--_r-start-cq:var(--_rs-2xs)]",
      colSpan: "@2xs/grid-space:[--_c-span-cq:var(--_cp-2xs)]",
      rowSpan: "@2xs/grid-space:[--_r-span-cq:var(--_rp-2xs)]",
      unitCell: "@2xs/grid-space:[--_sq-a-cq:var(--_sqa-cq-2xs)]",
      cutV: "@2xs/grid-space:[--_cut-v:var(--_cv-2xs)] @2xs/grid-space:[--_cut-v-tier:var(--_cvt-2xs)]",
      cutH: "@2xs/grid-space:[--_cut-h:var(--_ch-2xs)] @2xs/grid-space:[--_cut-h-tier:var(--_cht-2xs)]",
      markX:
        "@2xs/grid-space:[--_mxc-cq:var(--_mxc-c-2xs)] @2xs/grid-space:[--_mxk-cq:var(--_mxk-c-2xs)]",
      markY:
        "@2xs/grid-space:[--_myc-cq:var(--_myc-c-2xs)] @2xs/grid-space:[--_myk-cq:var(--_myk-c-2xs)]",
    },
    xs: {
      columns: "@xs/grid-space:[--_grid-cols:var(--_gc-xs)]",
      rows: "@xs/grid-space:[--_grid-rows:var(--_gr-xs)]",
      colStart:
        "@xs/grid-space:[--_c-start-cq:var(--_cs-xs)] @xs/grid-space:[--_c-start-num-cq:var(--_csn-xs)]",
      rowStart: "@xs/grid-space:[--_r-start-cq:var(--_rs-xs)]",
      colSpan: "@xs/grid-space:[--_c-span-cq:var(--_cp-xs)]",
      rowSpan: "@xs/grid-space:[--_r-span-cq:var(--_rp-xs)]",
      unitCell: "@xs/grid-space:[--_sq-a-cq:var(--_sqa-cq-xs)]",
      cutV: "@xs/grid-space:[--_cut-v:var(--_cv-xs)] @xs/grid-space:[--_cut-v-tier:var(--_cvt-xs)]",
      cutH: "@xs/grid-space:[--_cut-h:var(--_ch-xs)] @xs/grid-space:[--_cut-h-tier:var(--_cht-xs)]",
      markX:
        "@xs/grid-space:[--_mxc-cq:var(--_mxc-c-xs)] @xs/grid-space:[--_mxk-cq:var(--_mxk-c-xs)]",
      markY:
        "@xs/grid-space:[--_myc-cq:var(--_myc-c-xs)] @xs/grid-space:[--_myk-cq:var(--_myk-c-xs)]",
    },
    sm: {
      columns: "@sm/grid-space:[--_grid-cols:var(--_gc-sm)]",
      rows: "@sm/grid-space:[--_grid-rows:var(--_gr-sm)]",
      colStart:
        "@sm/grid-space:[--_c-start-cq:var(--_cs-sm)] @sm/grid-space:[--_c-start-num-cq:var(--_csn-sm)]",
      rowStart: "@sm/grid-space:[--_r-start-cq:var(--_rs-sm)]",
      colSpan: "@sm/grid-space:[--_c-span-cq:var(--_cp-sm)]",
      rowSpan: "@sm/grid-space:[--_r-span-cq:var(--_rp-sm)]",
      unitCell: "@sm/grid-space:[--_sq-a-cq:var(--_sqa-cq-sm)]",
      cutV: "@sm/grid-space:[--_cut-v:var(--_cv-sm)] @sm/grid-space:[--_cut-v-tier:var(--_cvt-sm)]",
      cutH: "@sm/grid-space:[--_cut-h:var(--_ch-sm)] @sm/grid-space:[--_cut-h-tier:var(--_cht-sm)]",
      markX:
        "@sm/grid-space:[--_mxc-cq:var(--_mxc-c-sm)] @sm/grid-space:[--_mxk-cq:var(--_mxk-c-sm)]",
      markY:
        "@sm/grid-space:[--_myc-cq:var(--_myc-c-sm)] @sm/grid-space:[--_myk-cq:var(--_myk-c-sm)]",
    },
    md: {
      columns: "@md/grid-space:[--_grid-cols:var(--_gc-md)]",
      rows: "@md/grid-space:[--_grid-rows:var(--_gr-md)]",
      colStart:
        "@md/grid-space:[--_c-start-cq:var(--_cs-md)] @md/grid-space:[--_c-start-num-cq:var(--_csn-md)]",
      rowStart: "@md/grid-space:[--_r-start-cq:var(--_rs-md)]",
      colSpan: "@md/grid-space:[--_c-span-cq:var(--_cp-md)]",
      rowSpan: "@md/grid-space:[--_r-span-cq:var(--_rp-md)]",
      unitCell: "@md/grid-space:[--_sq-a-cq:var(--_sqa-cq-md)]",
      cutV: "@md/grid-space:[--_cut-v:var(--_cv-md)] @md/grid-space:[--_cut-v-tier:var(--_cvt-md)]",
      cutH: "@md/grid-space:[--_cut-h:var(--_ch-md)] @md/grid-space:[--_cut-h-tier:var(--_cht-md)]",
      markX:
        "@md/grid-space:[--_mxc-cq:var(--_mxc-c-md)] @md/grid-space:[--_mxk-cq:var(--_mxk-c-md)]",
      markY:
        "@md/grid-space:[--_myc-cq:var(--_myc-c-md)] @md/grid-space:[--_myk-cq:var(--_myk-c-md)]",
    },
    lg: {
      columns: "@lg/grid-space:[--_grid-cols:var(--_gc-lg)]",
      rows: "@lg/grid-space:[--_grid-rows:var(--_gr-lg)]",
      colStart:
        "@lg/grid-space:[--_c-start-cq:var(--_cs-lg)] @lg/grid-space:[--_c-start-num-cq:var(--_csn-lg)]",
      rowStart: "@lg/grid-space:[--_r-start-cq:var(--_rs-lg)]",
      colSpan: "@lg/grid-space:[--_c-span-cq:var(--_cp-lg)]",
      rowSpan: "@lg/grid-space:[--_r-span-cq:var(--_rp-lg)]",
      unitCell: "@lg/grid-space:[--_sq-a-cq:var(--_sqa-cq-lg)]",
      cutV: "@lg/grid-space:[--_cut-v:var(--_cv-lg)] @lg/grid-space:[--_cut-v-tier:var(--_cvt-lg)]",
      cutH: "@lg/grid-space:[--_cut-h:var(--_ch-lg)] @lg/grid-space:[--_cut-h-tier:var(--_cht-lg)]",
      markX:
        "@lg/grid-space:[--_mxc-cq:var(--_mxc-c-lg)] @lg/grid-space:[--_mxk-cq:var(--_mxk-c-lg)]",
      markY:
        "@lg/grid-space:[--_myc-cq:var(--_myc-c-lg)] @lg/grid-space:[--_myk-cq:var(--_myk-c-lg)]",
    },
    xl: {
      columns: "@xl/grid-space:[--_grid-cols:var(--_gc-xl)]",
      rows: "@xl/grid-space:[--_grid-rows:var(--_gr-xl)]",
      colStart:
        "@xl/grid-space:[--_c-start-cq:var(--_cs-xl)] @xl/grid-space:[--_c-start-num-cq:var(--_csn-xl)]",
      rowStart: "@xl/grid-space:[--_r-start-cq:var(--_rs-xl)]",
      colSpan: "@xl/grid-space:[--_c-span-cq:var(--_cp-xl)]",
      rowSpan: "@xl/grid-space:[--_r-span-cq:var(--_rp-xl)]",
      unitCell: "@xl/grid-space:[--_sq-a-cq:var(--_sqa-cq-xl)]",
      cutV: "@xl/grid-space:[--_cut-v:var(--_cv-xl)] @xl/grid-space:[--_cut-v-tier:var(--_cvt-xl)]",
      cutH: "@xl/grid-space:[--_cut-h:var(--_ch-xl)] @xl/grid-space:[--_cut-h-tier:var(--_cht-xl)]",
      markX:
        "@xl/grid-space:[--_mxc-cq:var(--_mxc-c-xl)] @xl/grid-space:[--_mxk-cq:var(--_mxk-c-xl)]",
      markY:
        "@xl/grid-space:[--_myc-cq:var(--_myc-c-xl)] @xl/grid-space:[--_myk-cq:var(--_myk-c-xl)]",
    },
    "2xl": {
      columns: "@2xl/grid-space:[--_grid-cols:var(--_gc-2xl)]",
      rows: "@2xl/grid-space:[--_grid-rows:var(--_gr-2xl)]",
      colStart:
        "@2xl/grid-space:[--_c-start-cq:var(--_cs-2xl)] @2xl/grid-space:[--_c-start-num-cq:var(--_csn-2xl)]",
      rowStart: "@2xl/grid-space:[--_r-start-cq:var(--_rs-2xl)]",
      colSpan: "@2xl/grid-space:[--_c-span-cq:var(--_cp-2xl)]",
      rowSpan: "@2xl/grid-space:[--_r-span-cq:var(--_rp-2xl)]",
      unitCell: "@2xl/grid-space:[--_sq-a-cq:var(--_sqa-cq-2xl)]",
      cutV: "@2xl/grid-space:[--_cut-v:var(--_cv-2xl)] @2xl/grid-space:[--_cut-v-tier:var(--_cvt-2xl)]",
      cutH: "@2xl/grid-space:[--_cut-h:var(--_ch-2xl)] @2xl/grid-space:[--_cut-h-tier:var(--_cht-2xl)]",
      markX:
        "@2xl/grid-space:[--_mxc-cq:var(--_mxc-c-2xl)] @2xl/grid-space:[--_mxk-cq:var(--_mxk-c-2xl)]",
      markY:
        "@2xl/grid-space:[--_myc-cq:var(--_myc-c-2xl)] @2xl/grid-space:[--_myk-cq:var(--_myk-c-2xl)]",
    },
    "3xl": {
      columns: "@3xl/grid-space:[--_grid-cols:var(--_gc-3xl)]",
      rows: "@3xl/grid-space:[--_grid-rows:var(--_gr-3xl)]",
      colStart:
        "@3xl/grid-space:[--_c-start-cq:var(--_cs-3xl)] @3xl/grid-space:[--_c-start-num-cq:var(--_csn-3xl)]",
      rowStart: "@3xl/grid-space:[--_r-start-cq:var(--_rs-3xl)]",
      colSpan: "@3xl/grid-space:[--_c-span-cq:var(--_cp-3xl)]",
      rowSpan: "@3xl/grid-space:[--_r-span-cq:var(--_rp-3xl)]",
      unitCell: "@3xl/grid-space:[--_sq-a-cq:var(--_sqa-cq-3xl)]",
      cutV: "@3xl/grid-space:[--_cut-v:var(--_cv-3xl)] @3xl/grid-space:[--_cut-v-tier:var(--_cvt-3xl)]",
      cutH: "@3xl/grid-space:[--_cut-h:var(--_ch-3xl)] @3xl/grid-space:[--_cut-h-tier:var(--_cht-3xl)]",
      markX:
        "@3xl/grid-space:[--_mxc-cq:var(--_mxc-c-3xl)] @3xl/grid-space:[--_mxk-cq:var(--_mxk-c-3xl)]",
      markY:
        "@3xl/grid-space:[--_myc-cq:var(--_myc-c-3xl)] @3xl/grid-space:[--_myk-cq:var(--_myk-c-3xl)]",
    },
    "4xl": {
      columns: "@4xl/grid-space:[--_grid-cols:var(--_gc-4xl)]",
      rows: "@4xl/grid-space:[--_grid-rows:var(--_gr-4xl)]",
      colStart:
        "@4xl/grid-space:[--_c-start-cq:var(--_cs-4xl)] @4xl/grid-space:[--_c-start-num-cq:var(--_csn-4xl)]",
      rowStart: "@4xl/grid-space:[--_r-start-cq:var(--_rs-4xl)]",
      colSpan: "@4xl/grid-space:[--_c-span-cq:var(--_cp-4xl)]",
      rowSpan: "@4xl/grid-space:[--_r-span-cq:var(--_rp-4xl)]",
      unitCell: "@4xl/grid-space:[--_sq-a-cq:var(--_sqa-cq-4xl)]",
      cutV: "@4xl/grid-space:[--_cut-v:var(--_cv-4xl)] @4xl/grid-space:[--_cut-v-tier:var(--_cvt-4xl)]",
      cutH: "@4xl/grid-space:[--_cut-h:var(--_ch-4xl)] @4xl/grid-space:[--_cut-h-tier:var(--_cht-4xl)]",
      markX:
        "@4xl/grid-space:[--_mxc-cq:var(--_mxc-c-4xl)] @4xl/grid-space:[--_mxk-cq:var(--_mxk-c-4xl)]",
      markY:
        "@4xl/grid-space:[--_myc-cq:var(--_myc-c-4xl)] @4xl/grid-space:[--_myk-cq:var(--_myk-c-4xl)]",
    },
    "5xl": {
      columns: "@5xl/grid-space:[--_grid-cols:var(--_gc-5xl)]",
      rows: "@5xl/grid-space:[--_grid-rows:var(--_gr-5xl)]",
      colStart:
        "@5xl/grid-space:[--_c-start-cq:var(--_cs-5xl)] @5xl/grid-space:[--_c-start-num-cq:var(--_csn-5xl)]",
      rowStart: "@5xl/grid-space:[--_r-start-cq:var(--_rs-5xl)]",
      colSpan: "@5xl/grid-space:[--_c-span-cq:var(--_cp-5xl)]",
      rowSpan: "@5xl/grid-space:[--_r-span-cq:var(--_rp-5xl)]",
      unitCell: "@5xl/grid-space:[--_sq-a-cq:var(--_sqa-cq-5xl)]",
      cutV: "@5xl/grid-space:[--_cut-v:var(--_cv-5xl)] @5xl/grid-space:[--_cut-v-tier:var(--_cvt-5xl)]",
      cutH: "@5xl/grid-space:[--_cut-h:var(--_ch-5xl)] @5xl/grid-space:[--_cut-h-tier:var(--_cht-5xl)]",
      markX:
        "@5xl/grid-space:[--_mxc-cq:var(--_mxc-c-5xl)] @5xl/grid-space:[--_mxk-cq:var(--_mxk-c-5xl)]",
      markY:
        "@5xl/grid-space:[--_myc-cq:var(--_myc-c-5xl)] @5xl/grid-space:[--_myk-cq:var(--_myk-c-5xl)]",
    },
    "6xl": {
      columns: "@6xl/grid-space:[--_grid-cols:var(--_gc-6xl)]",
      rows: "@6xl/grid-space:[--_grid-rows:var(--_gr-6xl)]",
      colStart:
        "@6xl/grid-space:[--_c-start-cq:var(--_cs-6xl)] @6xl/grid-space:[--_c-start-num-cq:var(--_csn-6xl)]",
      rowStart: "@6xl/grid-space:[--_r-start-cq:var(--_rs-6xl)]",
      colSpan: "@6xl/grid-space:[--_c-span-cq:var(--_cp-6xl)]",
      rowSpan: "@6xl/grid-space:[--_r-span-cq:var(--_rp-6xl)]",
      unitCell: "@6xl/grid-space:[--_sq-a-cq:var(--_sqa-cq-6xl)]",
      cutV: "@6xl/grid-space:[--_cut-v:var(--_cv-6xl)] @6xl/grid-space:[--_cut-v-tier:var(--_cvt-6xl)]",
      cutH: "@6xl/grid-space:[--_cut-h:var(--_ch-6xl)] @6xl/grid-space:[--_cut-h-tier:var(--_cht-6xl)]",
      markX:
        "@6xl/grid-space:[--_mxc-cq:var(--_mxc-c-6xl)] @6xl/grid-space:[--_mxk-cq:var(--_mxk-c-6xl)]",
      markY:
        "@6xl/grid-space:[--_myc-cq:var(--_myc-c-6xl)] @6xl/grid-space:[--_myk-cq:var(--_myk-c-6xl)]",
    },
    "7xl": {
      columns: "@7xl/grid-space:[--_grid-cols:var(--_gc-7xl)]",
      rows: "@7xl/grid-space:[--_grid-rows:var(--_gr-7xl)]",
      colStart:
        "@7xl/grid-space:[--_c-start-cq:var(--_cs-7xl)] @7xl/grid-space:[--_c-start-num-cq:var(--_csn-7xl)]",
      rowStart: "@7xl/grid-space:[--_r-start-cq:var(--_rs-7xl)]",
      colSpan: "@7xl/grid-space:[--_c-span-cq:var(--_cp-7xl)]",
      rowSpan: "@7xl/grid-space:[--_r-span-cq:var(--_rp-7xl)]",
      unitCell: "@7xl/grid-space:[--_sq-a-cq:var(--_sqa-cq-7xl)]",
      cutV: "@7xl/grid-space:[--_cut-v:var(--_cv-7xl)] @7xl/grid-space:[--_cut-v-tier:var(--_cvt-7xl)]",
      cutH: "@7xl/grid-space:[--_cut-h:var(--_ch-7xl)] @7xl/grid-space:[--_cut-h-tier:var(--_cht-7xl)]",
      markX:
        "@7xl/grid-space:[--_mxc-cq:var(--_mxc-c-7xl)] @7xl/grid-space:[--_mxk-cq:var(--_mxk-c-7xl)]",
      markY:
        "@7xl/grid-space:[--_myc-cq:var(--_myc-c-7xl)] @7xl/grid-space:[--_myk-cq:var(--_myk-c-7xl)]",
    },
  },
  viewport: {
    sm: {
      columns: "sm:[--_grid-cols:var(--_gc-sm)]",
      rows: "sm:[--_grid-rows:var(--_gr-sm)]",
      colStart:
        "sm:[--_c-start-vp:var(--_cs-sm)] sm:[--_c-start-num-vp:var(--_csn-sm)]",
      rowStart: "sm:[--_r-start-vp:var(--_rs-sm)]",
      colSpan: "sm:[--_c-span-vp:var(--_cp-sm)]",
      rowSpan: "sm:[--_r-span-vp:var(--_rp-sm)]",
      unitCell: "sm:[--_sq-a-vp:var(--_sqa-vp-sm)]",
      cutV: "sm:[--_cut-v:var(--_cv-sm)] sm:[--_cut-v-tier:var(--_cvt-sm)]",
      cutH: "sm:[--_cut-h:var(--_ch-sm)] sm:[--_cut-h-tier:var(--_cht-sm)]",
      markX: "sm:[--_mxc-vp:var(--_mxc-v-sm)] sm:[--_mxk-vp:var(--_mxk-v-sm)]",
      markY: "sm:[--_myc-vp:var(--_myc-v-sm)] sm:[--_myk-vp:var(--_myk-v-sm)]",
    },
    md: {
      columns: "md:[--_grid-cols:var(--_gc-md)]",
      rows: "md:[--_grid-rows:var(--_gr-md)]",
      colStart:
        "md:[--_c-start-vp:var(--_cs-md)] md:[--_c-start-num-vp:var(--_csn-md)]",
      rowStart: "md:[--_r-start-vp:var(--_rs-md)]",
      colSpan: "md:[--_c-span-vp:var(--_cp-md)]",
      rowSpan: "md:[--_r-span-vp:var(--_rp-md)]",
      unitCell: "md:[--_sq-a-vp:var(--_sqa-vp-md)]",
      cutV: "md:[--_cut-v:var(--_cv-md)] md:[--_cut-v-tier:var(--_cvt-md)]",
      cutH: "md:[--_cut-h:var(--_ch-md)] md:[--_cut-h-tier:var(--_cht-md)]",
      markX: "md:[--_mxc-vp:var(--_mxc-v-md)] md:[--_mxk-vp:var(--_mxk-v-md)]",
      markY: "md:[--_myc-vp:var(--_myc-v-md)] md:[--_myk-vp:var(--_myk-v-md)]",
    },
    lg: {
      columns: "lg:[--_grid-cols:var(--_gc-lg)]",
      rows: "lg:[--_grid-rows:var(--_gr-lg)]",
      colStart:
        "lg:[--_c-start-vp:var(--_cs-lg)] lg:[--_c-start-num-vp:var(--_csn-lg)]",
      rowStart: "lg:[--_r-start-vp:var(--_rs-lg)]",
      colSpan: "lg:[--_c-span-vp:var(--_cp-lg)]",
      rowSpan: "lg:[--_r-span-vp:var(--_rp-lg)]",
      unitCell: "lg:[--_sq-a-vp:var(--_sqa-vp-lg)]",
      cutV: "lg:[--_cut-v:var(--_cv-lg)] lg:[--_cut-v-tier:var(--_cvt-lg)]",
      cutH: "lg:[--_cut-h:var(--_ch-lg)] lg:[--_cut-h-tier:var(--_cht-lg)]",
      markX: "lg:[--_mxc-vp:var(--_mxc-v-lg)] lg:[--_mxk-vp:var(--_mxk-v-lg)]",
      markY: "lg:[--_myc-vp:var(--_myc-v-lg)] lg:[--_myk-vp:var(--_myk-v-lg)]",
    },
    xl: {
      columns: "xl:[--_grid-cols:var(--_gc-xl)]",
      rows: "xl:[--_grid-rows:var(--_gr-xl)]",
      colStart:
        "xl:[--_c-start-vp:var(--_cs-xl)] xl:[--_c-start-num-vp:var(--_csn-xl)]",
      rowStart: "xl:[--_r-start-vp:var(--_rs-xl)]",
      colSpan: "xl:[--_c-span-vp:var(--_cp-xl)]",
      rowSpan: "xl:[--_r-span-vp:var(--_rp-xl)]",
      unitCell: "xl:[--_sq-a-vp:var(--_sqa-vp-xl)]",
      cutV: "xl:[--_cut-v:var(--_cv-xl)] xl:[--_cut-v-tier:var(--_cvt-xl)]",
      cutH: "xl:[--_cut-h:var(--_ch-xl)] xl:[--_cut-h-tier:var(--_cht-xl)]",
      markX: "xl:[--_mxc-vp:var(--_mxc-v-xl)] xl:[--_mxk-vp:var(--_mxk-v-xl)]",
      markY: "xl:[--_myc-vp:var(--_myc-v-xl)] xl:[--_myk-vp:var(--_myk-v-xl)]",
    },
    "2xl": {
      columns: "2xl:[--_grid-cols:var(--_gc-2xl)]",
      rows: "2xl:[--_grid-rows:var(--_gr-2xl)]",
      colStart:
        "2xl:[--_c-start-vp:var(--_cs-2xl)] 2xl:[--_c-start-num-vp:var(--_csn-2xl)]",
      rowStart: "2xl:[--_r-start-vp:var(--_rs-2xl)]",
      colSpan: "2xl:[--_c-span-vp:var(--_cp-2xl)]",
      rowSpan: "2xl:[--_r-span-vp:var(--_rp-2xl)]",
      unitCell: "2xl:[--_sq-a-vp:var(--_sqa-vp-2xl)]",
      cutV: "2xl:[--_cut-v:var(--_cv-2xl)] 2xl:[--_cut-v-tier:var(--_cvt-2xl)]",
      cutH: "2xl:[--_cut-h:var(--_ch-2xl)] 2xl:[--_cut-h-tier:var(--_cht-2xl)]",
      markX:
        "2xl:[--_mxc-vp:var(--_mxc-v-2xl)] 2xl:[--_mxk-vp:var(--_mxk-v-2xl)]",
      markY:
        "2xl:[--_myc-vp:var(--_myc-v-2xl)] 2xl:[--_myk-vp:var(--_myk-v-2xl)]",
    },
  },
} as const satisfies Readonly<
  Record<
    "container" | "viewport",
    Readonly<Record<string, GridBreakpointClasses>>
  >
>

export type GridResponsiveMode = keyof typeof GRID_BREAKPOINTS

export type GridContainerBreakpoint = Extract<
  keyof (typeof GRID_BREAKPOINTS)["container"],
  string
>

export type GridViewportBreakpoint = Extract<
  keyof (typeof GRID_BREAKPOINTS)["viewport"],
  string
>

export type GridModeBreakpoint<M extends GridResponsiveMode> =
  M extends GridResponsiveMode
    ? Extract<keyof (typeof GRID_BREAKPOINTS)[M], string>
    : never

export type GridAnyBreakpoint = GridModeBreakpoint<GridResponsiveMode>

export type GridResponsiveObject<TValue, TKey extends string> = {
  readonly base: TValue
} & {
  readonly [K in TKey]?: TValue | undefined
}

export type GridResponsiveValue<TValue, TKey extends string> =
  TValue | GridResponsiveObject<TValue, TKey>

export interface ResolvedResponsive<T> {
  readonly base: T
  readonly tiers: Readonly<Record<string, T>>
  readonly tierKeys: readonly string[]
  readonly isResponsive: boolean
}

export function getModeBreakpointKeys(
  mode: GridResponsiveMode,
): readonly string[] {
  return Object.keys(GRID_BREAKPOINTS[mode])
}

export function getBreakpointEntry(
  mode: GridResponsiveMode,
  tier: string,
): GridBreakpointClasses | undefined {
  const table = GRID_BREAKPOINTS[mode] as Readonly<
    Record<string, GridBreakpointClasses>
  >
  return Object.hasOwn(table, tier) ? table[tier] : undefined
}

export function isPlainResponsiveMap(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function hasModeResponsiveKeys(
  value: unknown,
  mode: GridResponsiveMode,
): boolean {
  if (!isPlainResponsiveMap(value)) {
    return false
  }
  const table = GRID_BREAKPOINTS[mode]
  for (const key of Object.keys(value)) {
    if (
      key !== "base" &&
      value[key] !== undefined &&
      Object.hasOwn(table, key)
    ) {
      return true
    }
  }
  return false
}

export function resolveGridResponsiveMode(
  value: unknown,
  silent = false,
): GridResponsiveMode {
  if (value === undefined || value === "container") {
    return "container"
  }
  if (value === "viewport") {
    return "viewport"
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`responsive\` mode (${String(value)}); expected "container" or "viewport". Falling back to "container".`,
    )
  }
  return "container"
}

function resolveResponsiveProp<T>(
  input: unknown,
  propName: string,
  allowedModes: readonly GridResponsiveMode[],
  normalizeEntry: (raw: unknown, silent: boolean) => T,
  silent: boolean,
): ResolvedResponsive<T> {
  if (!isPlainResponsiveMap(input)) {
    return {
      base: normalizeEntry(input, silent),
      tiers: {},
      tierKeys: [],
      isResponsive: false,
    }
  }

  const hasBase = Object.hasOwn(input, "base") && input.base !== undefined
  if (!hasBase && !silent) {
    warnGridDev(
      `Missing \`base\` in responsive \`${propName}\`; using fallback at base width.`,
    )
  }
  const base = normalizeEntry(hasBase ? input.base : undefined, silent)

  const orderedAllowedKeys: string[] = []
  const allowedSet = new Set<string>()
  for (const mode of allowedModes) {
    for (const key of Object.keys(GRID_BREAKPOINTS[mode])) {
      if (!allowedSet.has(key)) {
        allowedSet.add(key)
        orderedAllowedKeys.push(key)
      }
    }
  }

  if (!silent) {
    for (const key of Object.keys(input)) {
      if (key === "base" || input[key] === undefined) {
        continue
      }
      if (!allowedSet.has(key)) {
        const modeLabel =
          allowedModes.length === 1
            ? `\`responsive="${allowedModes[0]}"\``
            : "registered Grid breakpoints"
        warnGridDev(
          `Unknown or inactive breakpoint "${key}" in \`${propName}\` for ${modeLabel}; ignoring it.`,
        )
      }
    }
  }

  const tiers: Record<string, T> = {}
  const tierKeys: string[] = []
  for (const key of orderedAllowedKeys) {
    if (Object.hasOwn(input, key) && input[key] !== undefined) {
      tiers[key] = normalizeEntry(input[key], silent)
      tierKeys.push(key)
    }
  }

  return {
    base,
    tiers,
    tierKeys,
    isResponsive: tierKeys.length > 0,
  }
}

export function resolveResponsiveColumns(
  value: unknown,
  mode: GridResponsiveMode,
  silent = false,
): ResolvedResponsive<number> {
  return resolveResponsiveProp(
    value,
    "columns",
    [mode],
    (raw, s) => normalizeColumns(raw, s),
    silent,
  )
}

export function resolveResponsiveRows(
  value: unknown,
  mode: GridResponsiveMode,
  silent = false,
): ResolvedResponsive<number | undefined> {
  return resolveResponsiveProp(
    value,
    "rows",
    [mode],
    (raw, s) => normalizeRows(raw, s),
    silent,
  )
}

export function resolveResponsiveSpan(
  value: unknown,
  propName: "colSpan" | "rowSpan",
  allowedModes: readonly GridResponsiveMode[],
  silent = false,
): ResolvedResponsive<number> {
  return resolveResponsiveProp(
    value,
    propName,
    allowedModes,
    (raw, s) => normalizeSpan(raw, propName, s),
    silent,
  )
}

export function resolveResponsiveStart(
  value: unknown,
  propName: "colStart" | "rowStart",
  allowedModes: readonly GridResponsiveMode[],
  silent = false,
): ResolvedResponsive<GridStartValue> {
  return resolveResponsiveProp(
    value,
    propName,
    allowedModes,
    (raw, s) => normalizeStart(raw, propName, s),
    silent,
  )
}

/**
 * Applies the mobile-first Resolution Cascade for a resolved responsive value
 * at a given tier (`"base"` or a registered key in `orderedModeKeys`),
 * inheriting the nearest lower configured value for omitted tiers.
 */
export function resolveCascadeAtTier<T>(
  resolved: ResolvedResponsive<T>,
  tier: "base" | string,
  orderedModeKeys: readonly string[],
): T {
  let current = resolved.base
  if (tier === "base") {
    return current
  }
  for (let i = 0; i < orderedModeKeys.length; i += 1) {
    const key = orderedModeKeys[i]
    if (key === undefined) {
      continue
    }
    if (Object.hasOwn(resolved.tiers, key)) {
      current = resolved.tiers[key] as T
    }
    if (key === tier) {
      return current
    }
  }
  return current
}
