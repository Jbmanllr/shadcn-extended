import { formatPropertyKey } from "../../format-property-key"
import type {
  BuilderContainerAssignment,
  EffectiveBuilderPair,
  ResolvedBuilderTier,
} from "../adaptive-builder-catalog"
import type { ImportCollector } from "../adaptive-builder-imports"

type ReadSetting = (container: BuilderContainerAssignment) => string | boolean

// Only emit hooks for props the selected control actually uses. The first
// value covers base even when Adaptive mounts this surface at a later tier.
export function surfaceProps(
  groups: readonly [ResolvedBuilderTier, ...ResolvedBuilderTier[]][],
  imports: ImportCollector,
) {
  const declarations = new Map<string, string>()

  function value(pair: EffectiveBuilderPair, name: string, read: ReadSetting) {
    const [first, ...changes] = groups.find(
      ([tier]) => tier.effectivePair === pair,
    )!
    let previous = read(first.container.value)
    const values = new Set([previous])
    const entries = [`base: ${JSON.stringify(previous)}`]
    for (const tier of changes) {
      const current = read(tier.container.value)
      if (current === previous) continue
      const key = formatPropertyKey(tier.breakpoint)
      values.add(current)
      entries.push(`${key}: ${JSON.stringify(current)}`)
      previous = current
    }
    if (entries.length === 1) return undefined

    imports.add("@/hooks/use-responsive-surface", "useBreakpointValue")
    const variable = declarations.has(name)
      ? name + "_" + first.breakpoint
      : name
    // The hook otherwise widens string literals to string. Boolean props
    // need no type argument.
    const type =
      typeof previous === "string"
        ? `<${Array.from(values, (v) => JSON.stringify(v)).join(" | ")}>`
        : ""
    declarations.set(
      variable,
      `  const ${variable} = useBreakpointValue${type}({ ${entries.join(", ")} })`,
    )
    return variable
  }

  function attribute(
    pair: EffectiveBuilderPair,
    name: string,
    read: ReadSetting,
    defaultValue?: boolean,
  ) {
    const variable = value(pair, name, read)
    if (variable) return ` ${name}={${variable}}`
    const literal = read(pair.container)
    if (literal === defaultValue) return ""
    if (typeof literal === "boolean")
      return literal ? " " + name : ` ${name}={false}`
    return ` ${name}="${literal}"`
  }

  function popup(pair: EffectiveBuilderPair) {
    return (
      attribute(pair, "side", (c) => c.edge ?? "bottom") +
      attribute(pair, "align", (c) => c.align ?? "start")
    )
  }

  function visibility(
    pair: EffectiveBuilderPair,
    name: "showCloseButton" | "showFooterClose",
  ) {
    const read = (c: BuilderContainerAssignment) =>
      c[name] ?? name === "showFooterClose"
    return value(pair, name, read) ?? read(pair.container)
  }

  return { declarations, attribute, popup, visibility }
}

export function whenVisible(condition: boolean | string, jsx: string) {
  if (!condition) return ""
  return typeof condition === "string" ? `{${condition} && ${jsx}}` : jsx
}
