import {
  createShikiHighlighter,
  type ShikiHighlighter,
} from "fumadocs-core/highlight/shiki"
import { defaultShikiFactory } from "fumadocs-core/highlight/shiki/full"
import type { ShikiTransformer } from "shiki"

import {
  parseCodeFolds,
  segmentFoldedLines,
  type CodeFoldSummary,
  type ParsedCodeFolds,
} from "../shared/code-folds.ts"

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
  effectiveCode: string,
  parsed: ParsedCodeFolds,
  highlightedHtml: string,
): HighlightedFoldedCode {
  if (parsed.errors.length > 0 || parsed.folds.length === 0) {
    return {
      cleanCode: effectiveCode,
      cleanHighlightedHtml: highlightedHtml,
      segments: [{ kind: "visible", html: highlightedHtml }],
    }
  }

  const parts = splitPreCode(highlightedHtml)
  if (!parts) {
    return {
      cleanCode: effectiveCode,
      cleanHighlightedHtml: highlightedHtml,
      segments: [{ kind: "visible", html: highlightedHtml }],
    }
  }

  const { preAttrs, codeAttrs, innerCode } = parts
  const lines = innerCode.split("\n")
  const cleanHighlightedHtml = wrapHighlightedLines(preAttrs, codeAttrs, lines)

  const foldByLine = new Map<number, CodeFoldSummary>()
  for (const fold of parsed.folds) {
    const summary: CodeFoldSummary = {
      id: fold.id,
      label: fold.label,
      lineCount: fold.lineCount,
    }
    for (let idx = fold.startLine; idx <= fold.endLine; idx += 1) {
      foldByLine.set(idx, summary)
    }
  }

  const lineSegments = segmentFoldedLines({
    items: lines,
    getFold: (_line, index) => foldByLine.get(index),
    isEmptyLine: (line) => EMPTY_LINE_SPAN_RE.test(line),
  })

  const segments: HighlightedCodeSegment[] = lineSegments.map((segment) => {
    const html = wrapHighlightedLines(preAttrs, codeAttrs, segment.items)
    return segment.kind === "fold"
      ? { kind: "fold", fold: segment.fold, html }
      : { kind: "visible", html }
  })

  return {
    cleanCode: effectiveCode,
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
    const effectiveCode =
      parsed.errors.length === 0
        ? parsed.cleanCode
        : rawCode.replaceAll("\r\n", "\n")
    const html = await highlightCodeToHtml(effectiveCode, lang, options)
    return buildHighlightedFoldSegments(effectiveCode, parsed, html)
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
