import { act, createElement, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { onTestFinished } from "vitest"

// Register cleanup before rendering so a throwing hook cannot strand the root.
export function createTestRoot() {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  const previous = env.IS_REACT_ACT_ENVIRONMENT
  env.IS_REACT_ACT_ENVIRONMENT = true
  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  let mounted = true
  function unmount() {
    if (!mounted) return
    mounted = false
    try {
      act(() => root.unmount())
    } finally {
      container.remove()
    }
  }
  onTestFinished(() => {
    try {
      unmount()
    } finally {
      if (previous === undefined) delete env.IS_REACT_ACT_ENVIRONMENT
      else env.IS_REACT_ACT_ENVIRONMENT = previous
    }
  })
  return {
    container,
    unmount,
    render(element: ReactElement) {
      return act(() => root.render(element))
    },
  }
}

export function renderHook<Options, Result>(
  useHook: (options: Options) => Result,
  initial: NoInfer<Options>,
) {
  const root = createTestRoot()
  let current: Result
  function Host({ options }: { readonly options: Options }) {
    current = useHook(options)
    return null
  }
  function rerender(options: Options) {
    root.render(createElement(Host, { options }))
  }
  rerender(initial)
  return {
    get current() {
      return current
    },
    rerender,
  }
}
