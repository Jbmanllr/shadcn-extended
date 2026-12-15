import { createElement, type ComponentProps } from "react"
import { cn } from "cn"

export const SECTION_ELEMENTS = Object.freeze([
  "div",
  "section",
  "article",
  "aside",
  "header",
  "footer",
  "main",
  "nav",
  "form",
] as const)

export type SectionElement = (typeof SECTION_ELEMENTS)[number]

export type SectionRules = boolean | "top" | "bottom"

type SectionOwnProps<T extends SectionElement = "section"> = {
  /** Native HTML element rendered for the band. Defaults to `"section"`. */
  readonly as?: T | undefined
  /** Optional full-width horizontal rules drawn without consuming layout space. */
  readonly rules?: SectionRules | undefined
  /** Reserved public slot attribute managed by `Section`. */
  readonly "data-slot"?: never
  /** Reserved rule eligibility attribute managed by `Section`. */
  readonly "data-rules"?: never
}

export type SectionProps<T extends SectionElement = "section"> = Omit<
  ComponentProps<T>,
  keyof SectionOwnProps<T>
> &
  SectionOwnProps<T>

function resolveSectionElement(value: unknown): SectionElement {
  return SECTION_ELEMENTS.find((tag) => tag === value) ?? "section"
}

function resolveSectionRules(rules: unknown): string | undefined {
  if (rules === true) {
    return "top bottom"
  }
  if (rules === "top" || rules === "bottom") {
    return rules
  }
  return undefined
}

/**
 * Full-width page band grouping related content with optional CSS horizontal rules.
 *
 * Renders a single native element (default `<section data-slot="section">`) that fills
 * its parent width, grows with content, and starts transparent with visible overflow
 * and zero margin, padding, or rules.
 */
export function Section<T extends SectionElement = "section">({
  as,
  rules,
  className,
  "data-slot": _ignoredSlot,
  "data-rules": _ignoredRules,
  ...props
}: SectionProps<T>) {
  const tag = resolveSectionElement(as)
  const dataRules = resolveSectionRules(rules)

  return createElement(tag, {
    ...props,
    className: cn("relative w-full", className),
    "data-slot": "section",
    ...(dataRules !== undefined ? { "data-rules": dataRules } : {}),
  })
}
