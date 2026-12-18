import {
  createShikiHighlighter,
  type ShikiHighlighter,
} from "fumadocs-core/highlight/shiki"
import { defaultShikiFactory } from "fumadocs-core/highlight/shiki/full"

type RawShikiHighlighter = Awaited<
  ReturnType<typeof defaultShikiFactory.getOrInit>
>

export const SHARED_SHIKI_THEMES = {
  light: "github-light",
  dark: "github-dark",
} as const

export interface SharedShikiServiceDeps {
  readonly createHighlighterFn?: typeof createShikiHighlighter | undefined
  readonly getOrInitHighlighter?:
    (() => Promise<RawShikiHighlighter>) | undefined
}

export interface SharedShikiService {
  readonly getHighlighter: () => ShikiHighlighter
  readonly highlightCodeToHtml: (code: string, lang: string) => Promise<string>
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
  ): Promise<string> => {
    const highlighter = getHighlighter()
    const normalizedLang = lang.trim() || "plaintext"
    await highlighter.loadLanguage(normalizedLang)
    const rawHighlighter = await getOrInit()
    const loadedLangs = rawHighlighter.getLoadedLanguages()
    const effectiveLang = loadedLangs.includes(normalizedLang)
      ? normalizedLang
      : "plaintext"
    return rawHighlighter.codeToHtml(code, {
      lang: effectiveLang,
      themes: SHARED_SHIKI_THEMES,
      defaultColor: false,
    })
  }

  return {
    getHighlighter,
    highlightCodeToHtml,
  }
}

const defaultShikiService = createSharedShikiService()

export function getSharedShikiHighlighter(): ShikiHighlighter {
  return defaultShikiService.getHighlighter()
}

export function highlightCodeToHtml(
  code: string,
  lang: string,
): Promise<string> {
  return defaultShikiService.highlightCodeToHtml(code, lang)
}
