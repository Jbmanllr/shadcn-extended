import {
  createShikiHighlighter,
  type ShikiHighlighter,
} from "fumadocs-core/highlight/shiki"
import { defaultShikiFactory } from "fumadocs-core/highlight/shiki/full"
import type { ShikiTransformer } from "shiki"

import { parseCodeFolds, type CodeFoldSummary } from "../shared/code-folds.ts"

type RawShikiHighlighter = Awaited<
  ReturnType<typeof defaultShikiFactory.getOrInit>
>

export const SHARED_SHIKI_THEMES = {
  light: "github-light",
  dark: "github-dark",
} as const

export interface HighlightCodeOptions {
  readonly transformers?: readonly ShikiTransformer[] | undefined
}

export type HighlightedCodeSegment =
  | {
      readonly kind: "fold"
      readonly fold: CodeFoldSummary
      readonly html: string
    }
  | {
      readonly kind: "visible"
      readonly html: string
    }

export interface HighlightedFoldedCode {
  readonly cleanCode: string
  readonly cleanHighlightedHtml: string
  readonly segments: readonly HighlightedCodeSegment[]
}

export interface SharedShikiServiceDeps {
  readonly createHighlighterFn?: typeof createShikiHighlighter | undefined
  readonly getOrInitHighlighter?:
    (() => Promise<RawShikiHighlighter>) | undefined
}

export interface SharedShikiService {
  readonly getHighlighter: () => ShikiHighlighter
  readonly highlightCodeToHtml: (
    code: string,
    lang: string,
    options?: HighlightCodeOptions,
  ) => Promise<string>
  readonly highlightFoldedCode: (
    rawCode: string,
    lang: string,
    options?: HighlightCodeOptions,
  ) => Promise<HighlightedFoldedCode>
}

const FOLD_ATTR_RE = /\s+data-code-(?:folds|raw)="[^"]*"/g
const LINE_FOLD_ATTR_RE = /\s+data-code-fold="\d+"/g
const EMPTY_LINE_SPAN_RE = /^<span\b[^>]*><\/span>$/
const PRE_CLOSE_SUFFIX = "</code></pre>"

function findTagEnd(html: string, start: number): number {
  let quote: '"' | "'" | null = null
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i]
    if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === ">") {
      return i
    }
  }
  return -1
}

function splitPreCode(html: string): {
  readonly preAttrs: string
  readonly codeAttrs: string
  readonly innerCode: string
} | null {
  const trimmed = html.trim()
  if (!trimmed.startsWith("<pre") || !trimmed.endsWith(PRE_CLOSE_SUFFIX)) {
    return null
  }
  const preEnd = findTagEnd(trimmed, 4)
  if (preEnd < 0 || !trimmed.startsWith("<code", preEnd + 1)) {
    return null
  }
  const codeEnd = findTagEnd(trimmed, preEnd + 6)
  if (codeEnd < 0) return null
  return {
    preAttrs: trimmed.slice(4, preEnd),
    codeAttrs: trimmed.slice(preEnd + 6, codeEnd),
    innerCode: trimmed.slice(
      codeEnd + 1,
      trimmed.length - PRE_CLOSE_SUFFIX.length,
    ),
  }
}

function wrapHighlightedLines(
  preAttrs: string,
  codeAttrs: string,
  lines: readonly string[],
): string {
  return `<pre${preAttrs}><code${codeAttrs}>${lines.join("\n")}</code></pre>`
}

function buildHighlightedFoldSegments(
  rawCode: string,
  highlightedHtml: string,
): HighlightedFoldedCode {
  const parsed = parseCodeFolds(rawCode)
  const parts = splitPreCode(highlightedHtml)
  if (!parts) {
    return {
      cleanCode: parsed.cleanCode,
      cleanHighlightedHtml: highlightedHtml,
      segments: [{ kind: "visible", html: highlightedHtml }],
    }
  }

  const rawPreAttrs = parts.preAttrs
  const codeAttrs = parts.codeAttrs
  const innerCode = parts.innerCode
  const cleanPreAttrs = rawPreAttrs.replace(FOLD_ATTR_RE, "")
  const rawLines = innerCode.split("\n")
  const cleanLines = rawLines.map((line) => line.replace(LINE_FOLD_ATTR_RE, ""))
  const cleanHighlightedHtml = wrapHighlightedLines(
    cleanPreAttrs,
    codeAttrs,
    cleanLines,
  )

  if (parsed.errors.length > 0 || parsed.folds.length === 0) {
    return {
      cleanCode: parsed.cleanCode,
      cleanHighlightedHtml,
      segments: [{ kind: "visible", html: cleanHighlightedHtml }],
    }
  }

  const foldsById = new Map<number, CodeFoldSummary>(
    parsed.folds.map(({ id, label, lineCount }) => [
      id,
      { id, label, lineCount },
    ]),
  )

  const foldIdByLine = new Map<number, number>()
  for (const fold of parsed.folds) {
    for (let idx = fold.startLine; idx <= fold.endLine; idx += 1) {
      foldIdByLine.set(idx, fold.id)
    }
  }

  type DraftSegment =
    | {
        readonly kind: "fold"
        readonly fold: CodeFoldSummary
        readonly lines: string[]
      }
    | { readonly kind: "visible"; readonly lines: string[] }

  const draftSegments: DraftSegment[] = []
  for (let i = 0; i < cleanLines.length; i += 1) {
    const line = cleanLines[i] ?? ""
    const foldId = foldIdByLine.get(i)
    const fold = foldId !== undefined ? foldsById.get(foldId) : undefined
    const last = draftSegments[draftSegments.length - 1]
    if (fold) {
      if (last && last.kind === "fold" && last.fold.id === fold.id) {
        last.lines.push(line)
      } else {
        draftSegments.push({ kind: "fold", fold, lines: [line] })
      }
    } else if (last && last.kind === "visible") {
      last.lines.push(line)
    } else {
      draftSegments.push({ kind: "visible", lines: [line] })
    }
  }

  // Drop a single leading blank separator line immediately after a fold to
  // match MdxPre visual rhythm while keeping cleanCode verbatim for copying.
  for (let i = 1; i < draftSegments.length; i += 1) {
    const prev = draftSegments[i - 1]
    const curr = draftSegments[i]
    if (
      prev?.kind === "fold" &&
      curr?.kind === "visible" &&
      curr.lines.length >= 2 &&
      EMPTY_LINE_SPAN_RE.test(curr.lines[0] ?? "")
    ) {
      curr.lines.shift()
    }
  }

  const segments: HighlightedCodeSegment[] = draftSegments
    .filter((segment) => segment.lines.length > 0)
    .map((segment) => {
      const html = wrapHighlightedLines(cleanPreAttrs, codeAttrs, segment.lines)
      return segment.kind === "fold"
        ? { kind: "fold", fold: segment.fold, html }
        : { kind: "visible", html }
    })

  return {
    cleanCode: parsed.cleanCode,
    cleanHighlightedHtml,
    segments,
  }
}

export function createSharedShikiService(
  deps: SharedShikiServiceDeps = {},
): SharedShikiService {
  const createHighlighter = deps.createHighlighterFn ?? createShikiHighlighter
  const getOrInit =
    deps.getOrInitHighlighter ?? (() => defaultShikiFactory.getOrInit())

  let highlighterSingleton: ShikiHighlighter | undefined

  const getHighlighter = (): ShikiHighlighter => {
    if (!highlighterSingleton) {
      highlighterSingleton = createHighlighter(() => getOrInit(), {
        defaultColor: false,
        fallbackLanguage: "plaintext",
        transformers: [],
        themes: SHARED_SHIKI_THEMES,
      })
    }
    return highlighterSingleton
  }

  const highlightCodeToHtml = async (
    code: string,
    lang: string,
    options?: HighlightCodeOptions,
  ): Promise<string> => {
    const highlighter = getHighlighter()
    const normalizedLang = lang.trim() || "plaintext"
    await highlighter.loadLanguage(normalizedLang)
    const rawHighlighter = await getOrInit()
    const loadedLangs = rawHighlighter.getLoadedLanguages()
    const effectiveLang = loadedLangs.includes(normalizedLang)
      ? normalizedLang
      : "plaintext"
    const transformers = options?.transformers
    return rawHighlighter.codeToHtml(code, {
      lang: effectiveLang,
      themes: SHARED_SHIKI_THEMES,
      defaultColor: false,
      ...(transformers && transformers.length > 0
        ? { transformers: [...transformers] }
        : {}),
    })
  }

  const highlightFoldedCode = async (
    rawCode: string,
    lang: string,
    options?: HighlightCodeOptions,
  ): Promise<HighlightedFoldedCode> => {
    const parsed = parseCodeFolds(rawCode)
    const hasTransformers = Boolean(
      options?.transformers && options.transformers.length > 0,
    )
    const inputCode = hasTransformers ? rawCode : parsed.cleanCode
    const html = await highlightCodeToHtml(inputCode, lang, options)
    return buildHighlightedFoldSegments(rawCode, html)
  }

  return {
    getHighlighter,
    highlightCodeToHtml,
    highlightFoldedCode,
  }
}

const defaultShikiService = createSharedShikiService()

export function getSharedShikiHighlighter(): ShikiHighlighter {
  return defaultShikiService.getHighlighter()
}

export function highlightCodeToHtml(
  code: string,
  lang: string,
  options?: HighlightCodeOptions,
): Promise<string> {
  return defaultShikiService.highlightCodeToHtml(code, lang, options)
}

export function highlightFoldedCode(
  rawCode: string,
  lang: string,
  options?: HighlightCodeOptions,
): Promise<HighlightedFoldedCode> {
  return defaultShikiService.highlightFoldedCode(rawCode, lang, options)
}
