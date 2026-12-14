import { createElement, type ComponentProps } from "react"

import {
  CornerMarks,
  type CornerMarksFinish,
  type CornerMarksOption,
} from "@/components/ui/shadcn-extended/corner-marks"

export const CONTAINER_ELEMENTS = [
  "div",
  "section",
  "article",
  "aside",
  "header",
  "footer",
  "main",
  "nav",
  "form",
] as const

export type ContainerElement = (typeof CONTAINER_ELEMENTS)[number]

export type ContainerRails = boolean | "start" | "end"

type ContainerOwnProps<T extends ContainerElement = "div"> = {
  /** Native HTML element rendered for the container. Defaults to `"div"`. */
  readonly as?: T | undefined
  /** Optional vertical Frame Rails along the inline edges, drawn without consuming layout space. */
  readonly rails?: ContainerRails | undefined
  /** Optional corner marks rendered through the shared `CornerMarks` renderer. Defaults to `"none"`. */
  readonly cornerMarks?: CornerMarksOption | undefined
  /** Reserved public slot attribute managed by `Container`. */
  readonly "data-slot"?: never
  /** Reserved rail eligibility attribute managed by `Container`. */
  readonly "data-rails"?: never
}

export type ContainerProps<T extends ContainerElement = "div"> = Omit<
  ComponentProps<T>,
  keyof ContainerOwnProps<T>
> &
  ContainerOwnProps<T>

const CONTAINER_ELEMENT_BY_NAME: Readonly<Record<string, ContainerElement>> = {
  div: "div",
  section: "section",
  article: "article",
  aside: "aside",
  header: "header",
  footer: "footer",
  main: "main",
  nav: "nav",
  form: "form",
}

const CORNER_MARKS_FINISH_BY_NAME: Readonly<Record<string, CornerMarksFinish>> =
  {
    crosshair: "crosshair",
    dots: "dots",
    brackets: "brackets",
    extend: "extend",
    crop: "crop",
  }

function resolveContainerElement(value: unknown): ContainerElement {
  if (
    typeof value === "string" &&
    Object.hasOwn(CONTAINER_ELEMENT_BY_NAME, value)
  ) {
    return CONTAINER_ELEMENT_BY_NAME[value]
  }
  return "div"
}

function resolveContainerRails(rails: unknown): string | undefined {
  if (rails === true) {
    return "start end"
  }
  if (rails === "start" || rails === "end") {
    return rails
  }
  return undefined
}

function resolveCornerMarksFinish(
  option: unknown,
): CornerMarksFinish | undefined {
  if (option === true) {
    return "crosshair"
  }
  if (
    typeof option === "string" &&
    Object.hasOwn(CORNER_MARKS_FINISH_BY_NAME, option)
  ) {
    return CORNER_MARKS_FINISH_BY_NAME[option]
  }
  return undefined
}

/**
 * Centered layout region controlling content width and alignment with optional
 * CSS Frame Rails and shared corner marks.
 *
 * Renders a single native element (default `<div data-slot="container">`)
 * capped at `var(--layout-max-width, var(--container-7xl, 80rem))` with zero
 * padding or minimum gutter.
 */
export function Container<T extends ContainerElement = "div">({
  as,
  rails,
  cornerMarks,
  children,
  "data-slot": _ignoredSlot,
  "data-rails": _ignoredRails,
  ...props
}: ContainerProps<T>) {
  const tag = resolveContainerElement(as)
  const dataRails = resolveContainerRails(rails)
  const cornerFinish = resolveCornerMarksFinish(cornerMarks)

  const hostProps = {
    ...props,
    "data-slot": "container",
    ...(dataRails !== undefined ? { "data-rails": dataRails } : {}),
  }

  if (cornerFinish !== undefined) {
    return createElement(
      tag,
      hostProps,
      children,
      createElement(CornerMarks, { finish: cornerFinish }),
    )
  }

  return createElement(tag, hostProps, children)
}
