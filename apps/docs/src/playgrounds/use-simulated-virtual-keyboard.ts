"use client"

import { useEffect } from "react"

export interface SimulatedVirtualKeyboardOptions {
  readonly syncDrawerCssVar?: boolean | undefined
}

export function useSimulatedVirtualKeyboard(
  insetPx: number,
  options?: SimulatedVirtualKeyboardOptions,
): void {
  const syncDrawerCssVar = options?.syncDrawerCssVar ?? false

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const root =
      typeof document !== "undefined" ? document.documentElement : null
    const previousDescriptor = Object.getOwnPropertyDescriptor(
      window.navigator,
      "virtualKeyboard",
    )

    if (insetPx <= 0) {
      if (syncDrawerCssVar && root !== null) {
        delete root.dataset.playgroundOskActive
        root.style.removeProperty("--drawer-keyboard-inset")
      }
      return
    }

    let styleEl: HTMLStyleElement | null = null
    if (syncDrawerCssVar && root !== null) {
      root.dataset.playgroundOskActive = "true"
      root.style.setProperty("--drawer-keyboard-inset", `${insetPx}px`)
      styleEl = document.createElement("style")
      styleEl.dataset.playgroundOskStyle = ""
      styleEl.textContent = `[data-playground-osk-active="true"] [data-slot="drawer-popup"], [data-playground-osk-active="true"] [data-slot="drawer-content"] { --drawer-keyboard-inset: ${insetPx}px !important; }`
      document.head.appendChild(styleEl)
    }

    Object.defineProperty(window.navigator, "virtualKeyboard", {
      configurable: true,
      value: { boundingRect: { height: insetPx } },
    })
    window.dispatchEvent(new Event("resize"))

    return () => {
      styleEl?.remove()
      if (syncDrawerCssVar && root !== null) {
        delete root.dataset.playgroundOskActive
        root.style.removeProperty("--drawer-keyboard-inset")
      }
      if (previousDescriptor !== undefined) {
        Object.defineProperty(
          window.navigator,
          "virtualKeyboard",
          previousDescriptor,
        )
      } else {
        Reflect.deleteProperty(window.navigator, "virtualKeyboard")
      }
      window.dispatchEvent(new Event("resize"))
    }
  }, [insetPx, syncDrawerCssVar])
}
