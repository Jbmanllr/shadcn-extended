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
  activeFold: {
    readonly id: number
    readonly explicitLabel: string | null
    readonly openedAtSourceLine: number
    readonly startCleanLine: number
  } | null,
  nextId: number,
  cleanLineCount: number,
  errors: CodeFoldError[],
): {
  readonly id: number
  readonly explicitLabel: string | null
  readonly openedAtSourceLine: number
  readonly startCleanLine: number
} | null {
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
  activeFold: {
    readonly id: number
    readonly explicitLabel: string | null
    readonly openedAtSourceLine: number
    readonly startCleanLine: number
  } | null,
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

  let activeFold: {
    readonly id: number
    readonly explicitLabel: string | null
    readonly openedAtSourceLine: number
    readonly startCleanLine: number
  } | null = null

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
