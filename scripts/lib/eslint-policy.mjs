export const BUTTON_NATIVE_BUTTON_RESTRICTIONS = [
  {
    selector:
      "JSXOpeningElement[name.name='Button']:has(JSXAttribute[name.name='render'] > JSXExpressionContainer > JSXElement > JSXOpeningElement[name.name=/^(Link|a|div|span)$/]):not(:has(JSXAttribute[name.name='nativeButton'][value.expression.value=false]))",
    message:
      "Base UI <Button render={<Link|a|div|span ...>} /> requires nativeButton={false} to avoid dev console errors and invalid button semantics.",
  },
  {
    selector:
      "JSXOpeningElement[name.name='Button']:has(JSXAttribute[name.name='nativeButton'][value.expression.value=false]):has(JSXAttribute[name.name='type'])",
    message:
      "Do not pass HTML button `type` alongside `nativeButton={false}` on <Button> (rendered host element is not a native <button>).",
  },
]

export const NO_EXIT_BEFORE_CLEANUP = {
  selector:
    "TryStatement[finalizer] CallExpression[callee.object.name='process'][callee.property.name='exit']",
  message:
    "Avoid process.exit() inside try/finally — it skips finally cleanup. Set process.exitCode and return instead.",
}

export const SHADCN_SETTINGS = {
  shadcn: {
    ui: "@/components/ui",
    note: "Follow AGENTS.md, GLOSSARY.md, and ADR-0004 (semantic theme tokens only; no raw colors or inline styles).",
  },
}

export const SHADCN_RULES = {
  "shadcn/no-raw-colors": "error",
  "shadcn/no-unknown-classes": "error",
  "shadcn/no-arbitrary-values": ["error", { allow: ["layout"] }],
  "shadcn/no-inline-styles": "error",
  "shadcn/require-static-classes": "error",
  "shadcn/no-restyle": ["error", { allow: ["layout"] }],
}

export const TYPESCRIPT_RULES = {
  "@typescript-eslint/no-unused-vars": [
    "error",
    {
      argsIgnorePattern: "^_",
      varsIgnorePattern: "^_",
    },
  ],
}
