export interface InstallVisualViewportOptions {
  /** Optional wrapper around resize listener emission (e.g. React `act` in jsdom). */
  readonly wrapEmit?: (run: () => void) => void
}

export interface VisualViewportStub {
  readonly listeners: Map<string, Set<EventListener>>
  readonly emitVisualViewportResize: (insetPx: number) => void
  readonly restore: () => void
}

export function installVisualViewport(
  options: InstallVisualViewportOptions = {},
): VisualViewportStub {
  const { wrapEmit } = options
  const listeners = new Map<string, Set<EventListener>>()
  const fakeVisualViewport = {
    width: window.innerWidth,
    height: window.innerHeight,
    offsetTop: 0,
    scale: 1,
    addEventListener(type: string, listener: EventListener) {
      let set = listeners.get(type)
      if (!set) {
        set = new Set()
        listeners.set(type, set)
      }
      set.add(listener)
    },
    removeEventListener(type: string, listener: EventListener) {
      listeners.get(type)?.delete(listener)
    },
  }

  const emitVisualViewportResize = (insetPx: number) => {
    const run = () => {
      fakeVisualViewport.width = window.innerWidth
      fakeVisualViewport.height = window.innerHeight - insetPx
      for (const listener of listeners.get("resize") ?? []) {
        listener(new Event("resize"))
      }
    }
    if (wrapEmit) {
      wrapEmit(run)
    } else {
      run()
    }
  }

  const originalVV = Object.getOwnPropertyDescriptor(window, "visualViewport")
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    get: () => fakeVisualViewport,
  })

  return {
    listeners,
    emitVisualViewportResize,
    restore() {
      if (originalVV) {
        Object.defineProperty(window, "visualViewport", originalVV)
      } else {
        Reflect.deleteProperty(window, "visualViewport")
      }
    },
  }
}
