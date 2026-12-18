import type {
  PreviewMessageEndpoint,
  PreviewMessageEnvelope,
} from "../../../src/lib/preview/bridge"

export interface MemoryPreviewChannelOptions {
  readonly hostOrigin?: string | undefined
  readonly frameOrigin?: string | undefined
  readonly attached?: boolean | undefined
}

export interface MemoryPreviewChannel {
  readonly hostEndpoint: PreviewMessageEndpoint
  readonly frameEndpoint: PreviewMessageEndpoint
  readonly hostOutbound: unknown[]
  readonly frameOutbound: unknown[]
  readonly deliverToHost: (
    envelope: Partial<PreviewMessageEnvelope> & { readonly data: unknown },
  ) => void
  readonly deliverToFrame: (
    envelope: Partial<PreviewMessageEnvelope> & { readonly data: unknown },
  ) => void
  readonly setFrameAttached: (attached: boolean) => void
}

function cloneWireData(value: unknown): unknown {
  return structuredClone(value)
}

export function createMemoryPreviewChannel(
  options: MemoryPreviewChannelOptions = {},
): MemoryPreviewChannel {
  const hostOrigin = options.hostOrigin ?? "https://docs.shadcn-extended.dev"
  const frameOrigin = options.frameOrigin ?? hostOrigin
  const hostToken = { role: "host" } as const
  const frameToken = { role: "frame" } as const
  let frameAttached = options.attached ?? true
  const hostListeners = new Set<(envelope: PreviewMessageEnvelope) => void>()
  const frameListeners = new Set<(envelope: PreviewMessageEnvelope) => void>()
  const hostOutbound: unknown[] = []
  const frameOutbound: unknown[] = []

  const deliverToHost: MemoryPreviewChannel["deliverToHost"] = (envelope) => {
    const message: PreviewMessageEnvelope = {
      origin: envelope.origin ?? frameOrigin,
      source: "source" in envelope ? envelope.source : frameToken,
      data: envelope.data,
    }
    for (const listener of [...hostListeners]) {
      listener(message)
    }
  }

  const deliverToFrame: MemoryPreviewChannel["deliverToFrame"] = (envelope) => {
    const message: PreviewMessageEnvelope = {
      origin: envelope.origin ?? hostOrigin,
      source: "source" in envelope ? envelope.source : hostToken,
      data: envelope.data,
    }
    for (const listener of [...frameListeners]) {
      listener(message)
    }
  }

  const hostEndpoint: PreviewMessageEndpoint = {
    origin: hostOrigin,
    peer: () => (frameAttached ? frameToken : null),
    postMessage(message) {
      if (!frameAttached) {
        return
      }
      const cloned = cloneWireData(message)
      hostOutbound.push(cloned)
      deliverToFrame({
        origin: hostOrigin,
        source: hostToken,
        data: cloneWireData(cloned),
      })
    },
    subscribe(listener) {
      hostListeners.add(listener)
      return () => {
        hostListeners.delete(listener)
      }
    },
  }

  const frameEndpoint: PreviewMessageEndpoint = {
    origin: frameOrigin,
    peer: () => hostToken,
    postMessage(message) {
      const cloned = cloneWireData(message)
      frameOutbound.push(cloned)
      deliverToHost({
        origin: frameOrigin,
        source: frameToken,
        data: cloneWireData(cloned),
      })
    },
    subscribe(listener) {
      frameListeners.add(listener)
      return () => {
        frameListeners.delete(listener)
      }
    },
  }

  return {
    hostEndpoint,
    frameEndpoint,
    hostOutbound,
    frameOutbound,
    deliverToHost,
    deliverToFrame,
    setFrameAttached(attached: boolean) {
      frameAttached = attached
    },
  }
}
