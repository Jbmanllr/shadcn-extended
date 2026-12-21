export interface CodeFoldRegion {
  readonly id: number
  readonly label: string
  readonly startLine: number
  readonly endLine: number
  readonly lineCount: number
}

export type CodeFoldSummary = Pick<CodeFoldRegion, "id" | "label" | "lineCount">

export interface CodeFoldError {
  readonly line: number
  readonly message: string
}

export interface ParsedCodeFolds {
  readonly cleanCode: string
  readonly folds: readonly CodeFoldRegion[]
  readonly errors: readonly CodeFoldError[]
}

type FoldedLineSegment<T> =
  | {
      readonly kind: "fold"
      readonly fold: CodeFoldSummary
      readonly items: readonly T[]
    }
  | {
      readonly kind: "visible"
      readonly items: readonly T[]
    }

type MutableFoldedSegment<T> =
  | {
      readonly kind: "fold"
      readonly fold: CodeFoldSummary
      readonly items: T[]
    }
  | { readonly kind: "visible"; readonly items: T[] }

interface ActiveFoldState {
  readonly id: number
  readonly explicitLabel: string | null
  readonly openedAtSourceLine: number
  readonly startCleanLine: number
}

const FOLD_START_RE = /^\s*\/\/\s*#fold(?:\s+(.*?))?\s*$/
const FOLD_END_RE = /^\s*\/\/\s*#endfold\s*$/

function containsFoldMarker(code: string): boolean {
  return code.includes("#fold") || code.includes("#endfold")
}

function isSingleLineImport(line: string): boolean {
  return (
    /\bfrom\s+["'][^"']+["'];?$/.test(line) ||
    /^import\s+["'][^"']+["'];?$/.test(line)
  )
}

function isImportOnlyBlock(lines: readonly string[]): boolean {
  const nonEmpty = lines.map((line) => line.trim()).filter(Boolean)
  if (nonEmpty.length === 0) {
    return false
  }
  let inMultilineImport = false
  for (const line of nonEmpty) {
    if (/^["']use (?:client|server)["'];?$/.test(line)) {
      continue
    }
    if (/^import\b/.test(line)) {
      inMultilineImport = !isSingleLineImport(line)
      continue
    }
    if (inMultilineImport) {
      if (/\bfrom\s+["'][^"']+["'];?$/.test(line)) {
        inMultilineImport = false
      }
      continue
    }
    return false
  }
  return !inMultilineImport
}

function inferDefaultFoldLabel(lines: readonly string[]): string {
  return isImportOnlyBlock(lines) ? "Show imports" : "Show setup"
}

function openFoldRegion(
  match: RegExpExecArray,
  sourceLine: number,
  activeFold: ActiveFoldState | null,
  nextId: number,
  cleanLineCount: number,
  errors: CodeFoldError[],
): ActiveFoldState | null {
  if (activeFold !== null) {
    errors.push({
      line: sourceLine,
      message: `Nested "// #fold" is not allowed (previous fold opened on line ${activeFold.openedAtSourceLine})`,
    })
    return activeFold
  }
  const rawLabel = match[1]?.trim() ?? ""
  return {
    id: nextId,
    explicitLabel: rawLabel.length > 0 ? rawLabel : null,
    openedAtSourceLine: sourceLine,
    startCleanLine: cleanLineCount,
  }
}

function closeFoldRegion(
  sourceLine: number,
  activeFold: ActiveFoldState | null,
  cleanLines: readonly string[],
  folds: CodeFoldRegion[],
  errors: CodeFoldError[],
): null {
  if (activeFold === null) {
    errors.push({
      line: sourceLine,
      message: 'Unexpected "// #endfold" without a matching "// #fold"',
    })
    return null
  }
  const endCleanLine = cleanLines.length - 1
  if (endCleanLine < activeFold.startCleanLine) {
    errors.push({
      line: activeFold.openedAtSourceLine,
      message: 'Empty "// #fold" region contains no lines',
    })
    return null
  }
  const regionLines = cleanLines.slice(
    activeFold.startCleanLine,
    endCleanLine + 1,
  )
  folds.push({
    id: activeFold.id,
    label: activeFold.explicitLabel ?? inferDefaultFoldLabel(regionLines),
    startLine: activeFold.startCleanLine,
    endLine: endCleanLine,
    lineCount: endCleanLine - activeFold.startCleanLine + 1,
  })
  return null
}

export function parseCodeFolds(code: string): ParsedCodeFolds {
  const normalized = code.replaceAll("\r\n", "\n")
  if (!containsFoldMarker(normalized)) {
    return { cleanCode: normalized, folds: [], errors: [] }
  }

  const rawLines = normalized.split("\n")
  const cleanLines: string[] = []
  const folds: CodeFoldRegion[] = []
  const errors: CodeFoldError[] = []

  let activeFold: ActiveFoldState | null = null

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i] ?? ""
    const sourceLine = i + 1

    const startMatch = FOLD_START_RE.exec(line)
    if (startMatch) {
      activeFold = openFoldRegion(
        startMatch,
        sourceLine,
        activeFold,
        folds.length,
        cleanLines.length,
        errors,
      )
      continue
    }

    if (FOLD_END_RE.test(line)) {
      activeFold = closeFoldRegion(
        sourceLine,
        activeFold,
        cleanLines,
        folds,
        errors,
      )
      continue
    }

    cleanLines.push(line)
  }

  if (activeFold !== null) {
    errors.push({
      line: activeFold.openedAtSourceLine,
      message: 'Unclosed "// #fold" region; expected matching "// #endfold"',
    })
  }

  return {
    cleanCode: cleanLines.join("\n"),
    folds,
    errors,
  }
}

function groupFoldedLines<T>(
  items: readonly T[],
  getFold: (item: T, index: number) => CodeFoldSummary | undefined,
): MutableFoldedSegment<T>[] {
  const segments: MutableFoldedSegment<T>[] = []
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]!
    const fold = getFold(item, i)
    const last = segments[segments.length - 1]
    if (fold) {
      if (last && last.kind === "fold" && last.fold.id === fold.id) {
        last.items.push(item)
      } else {
        segments.push({ kind: "fold", fold, items: [item] })
      }
    } else if (last && last.kind === "visible") {
      last.items.push(item)
    } else {
      segments.push({ kind: "visible", items: [item] })
    }
  }
  return segments
}

function trimPostFoldBlankLines<T>(
  segments: readonly MutableFoldedSegment<T>[],
  isEmptyLine: (item: T) => boolean,
): readonly FoldedLineSegment<T>[] {
  // Drop a single leading blank separator line immediately following a fold so
  // the visual block starts cleanly right below the fold disclosure while full
  // copy text preserves the original blank line.
  for (let i = 1; i < segments.length; i += 1) {
    const prev = segments[i - 1]
    const curr = segments[i]
    if (
      prev?.kind === "fold" &&
      curr?.kind === "visible" &&
      curr.items.length >= 2 &&
      isEmptyLine(curr.items[0]!)
    ) {
      curr.items.shift()
    }
  }
  return segments.filter((segment) => segment.items.length > 0)
}

export function segmentFoldedLines<T>(options: {
  readonly items: readonly T[]
  readonly getFold: (item: T, index: number) => CodeFoldSummary | undefined
  readonly isEmptyLine: (item: T) => boolean
}): readonly FoldedLineSegment<T>[] {
  const grouped = groupFoldedLines(options.items, options.getFold)
  return trimPostFoldBlankLines(grouped, options.isEmptyLine)
}
