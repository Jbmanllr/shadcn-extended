"use client"

import { useSyncExternalStore } from "react"

import { warnDevOnce } from "@/lib/responsive-engine"

export type NavbarOpenChangeReason =
  | "trigger-press"
  | "close-press"
  | "escape-key"
  | "shortcut"
  | "imperative-action"
  | "none"

export type BarOpenInteractionModality = "keyboard" | "mouse" | "touch"

export interface NavbarOpenChangeEventDetails {
  readonly reason: NavbarOpenChangeReason
  readonly event: Event | undefined
  readonly trigger: HTMLElement | null | undefined
  cancel(): void
  readonly isCanceled: boolean
}

export interface NavbarCloseOptions {
  /** Opts into `triggerRef` focus restoration on imperative closes when focus was inside the bar. Defaults to `false`. */
  readonly restoreFocus?: boolean | undefined
}

export interface NavbarHandleSnapshot {
  readonly open: boolean
  readonly toggleable: boolean
  readonly barId: string | null
  readonly attached: boolean
}

interface NavbarHandleBridgeState {
  readonly open: boolean
  readonly toggleable: boolean
  readonly barId: string
}

export interface NavbarHandleRootBridge {
  readonly getState: () => NavbarHandleBridgeState
  readonly open: (
    trigger?: HTMLElement | null,
    reason?: NavbarOpenChangeReason,
    event?: Event,
    modality?: BarOpenInteractionModality,
  ) => void
  readonly close: (
    options?: NavbarCloseOptions,
    reason?: NavbarOpenChangeReason,
    event?: Event,
  ) => void
  readonly toggle: (
    trigger?: HTMLElement | null,
    reason?: NavbarOpenChangeReason,
    event?: Event,
    modality?: BarOpenInteractionModality,
  ) => void
  readonly reveal: () => void
  readonly expand: () => void
  readonly minimize: () => void
}

export interface NavbarHandle {
  open(trigger?: HTMLElement | null): void
  close(options?: NavbarCloseOptions): void
  toggle(trigger?: HTMLElement | null): void
  reveal(): void
  expand(): void
  minimize(): void
  readonly isOpen: boolean
  subscribe(listener: () => void): () => void
  getSnapshot(): NavbarHandleSnapshot
  getServerSnapshot(): NavbarHandleSnapshot
}

interface NavbarHandleInternalBridge {
  readonly attachRoot: (bridge: NavbarHandleRootBridge) => () => void
  readonly syncBridgeState: (
    bridge: NavbarHandleRootBridge,
    state: NavbarHandleBridgeState,
  ) => void
  readonly dispatchTriggerPress: (
    trigger: HTMLElement | null,
    event: Event,
    modality: BarOpenInteractionModality,
  ) => void
  readonly dispatchClosePress: (event: Event) => void
}

const navbarHandleInternalBridges = new WeakMap<
  NavbarHandle,
  NavbarHandleInternalBridge
>()

const UNATTACHED_HANDLE_SNAPSHOT: NavbarHandleSnapshot = Object.freeze({
  open: false,
  toggleable: false,
  barId: null,
  attached: false,
})

const MAX_WARNED_HANDLE_COLLISIONS = 64
const warnedDuplicateHandles = new Set<string>()
let nextHandleId = 0

function noop(): void {}

function noopSubscribe(): () => void {
  return noop
}

function getUnattachedSnapshot(): NavbarHandleSnapshot {
  return UNATTACHED_HANDLE_SNAPSHOT
}

function snapshotsEqual(
  a: NavbarHandleSnapshot,
  b: NavbarHandleSnapshot,
): boolean {
  return (
    a.open === b.open &&
    a.toggleable === b.toggleable &&
    a.barId === b.barId &&
    a.attached === b.attached
  )
}

/**
 * Constructs a cancelable `NavbarOpenChangeEventDetails` payload matching
 * `CODING_STANDARDS.md` §1 veto semantics.
 */
export function createNavbarOpenChangeEventDetails(
  reason: NavbarOpenChangeReason,
  event?: Event,
  trigger?: HTMLElement | null,
): NavbarOpenChangeEventDetails {
  let canceled = false
  return {
    reason,
    event,
    trigger,
    cancel() {
      canceled = true
    },
    get isCanceled() {
      return canceled
    },
  }
}

/**
 * Creates a lightweight external store (`~0` Base UI imports, zero `Payload`
 * generic) for cross-bar `<NavbarTrigger handle={...}>` / `<NavbarClose handle={...}>`
 * controls and imperative `<Navbar>` orchestration with zero scroll re-renders.
 */
export function createNavbarHandle(): NavbarHandle {
  nextHandleId += 1
  const handleWarnKey = `navbar-handle:${nextHandleId}`

  let snapshot: NavbarHandleSnapshot = UNATTACHED_HANDLE_SNAPSHOT
  const listeners = new Set<() => void>()
  const attachedRoots: NavbarHandleRootBridge[] = []

  function commit(next: NavbarHandleSnapshot): void {
    const frozen = Object.freeze(next)
    if (snapshotsEqual(snapshot, frozen)) {
      return
    }
    snapshot = frozen
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  function getActiveBridge(): NavbarHandleRootBridge | undefined {
    return attachedRoots[attachedRoots.length - 1]
  }

  function syncFromActiveBridge(): void {
    const active = getActiveBridge()
    if (active === undefined) {
      commit(UNATTACHED_HANDLE_SNAPSHOT)
      return
    }
    const state = active.getState()
    commit({
      open: state.open,
      toggleable: state.toggleable,
      barId: state.barId,
      attached: true,
    })
  }

  const handle: NavbarHandle = {
    open(trigger?: HTMLElement | null): void {
      getActiveBridge()?.open(trigger, "imperative-action")
    },

    close(options?: NavbarCloseOptions): void {
      getActiveBridge()?.close(options, "imperative-action")
    },

    toggle(trigger?: HTMLElement | null): void {
      getActiveBridge()?.toggle(trigger, "imperative-action")
    },

    reveal(): void {
      getActiveBridge()?.reveal()
    },

    expand(): void {
      getActiveBridge()?.expand()
    },

    minimize(): void {
      getActiveBridge()?.minimize()
    },

    get isOpen(): boolean {
      return snapshot.open
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    getSnapshot(): NavbarHandleSnapshot {
      return snapshot
    },

    getServerSnapshot(): NavbarHandleSnapshot {
      return UNATTACHED_HANDLE_SNAPSHOT
    },
  }

  navbarHandleInternalBridges.set(handle, {
    attachRoot(bridge: NavbarHandleRootBridge): () => void {
      if (attachedRoots.length > 0 && !attachedRoots.includes(bridge)) {
        warnDevOnce(
          warnedDuplicateHandles,
          handleWarnKey,
          "[shadcn-extended] Multiple <NavbarProvider> / <Navbar> instances attached to the same `NavbarHandle`. Only the most recently mounted bar (LIFO) will respond; create a separate `createNavbarHandle()` per bar.",
          MAX_WARNED_HANDLE_COLLISIONS,
        )
      }
      attachedRoots.push(bridge)
      syncFromActiveBridge()

      let detached = false
      return () => {
        if (detached) {
          return
        }
        detached = true
        const idx = attachedRoots.lastIndexOf(bridge)
        if (idx !== -1) {
          attachedRoots.splice(idx, 1)
          syncFromActiveBridge()
        }
      }
    },

    syncBridgeState(
      bridge: NavbarHandleRootBridge,
      state: NavbarHandleBridgeState,
    ): void {
      if (getActiveBridge() !== bridge) {
        return
      }
      commit({
        open: state.open,
        toggleable: state.toggleable,
        barId: state.barId,
        attached: true,
      })
    },

    dispatchTriggerPress(
      trigger: HTMLElement | null,
      event: Event,
      modality: BarOpenInteractionModality,
    ): void {
      const active = getActiveBridge()
      if (active === undefined || !snapshot.toggleable) {
        return
      }
      active.toggle(trigger, "trigger-press", event, modality)
    },

    dispatchClosePress(event: Event): void {
      const active = getActiveBridge()
      if (active === undefined || !snapshot.toggleable) {
        return
      }
      active.close(undefined, "close-press", event)
    },
  })

  return handle
}

export function attachNavbarHandleRoot(
  handle: NavbarHandle,
  bridge: NavbarHandleRootBridge,
): () => void {
  return navbarHandleInternalBridges.get(handle)?.attachRoot(bridge) ?? noop
}

export function syncNavbarHandleBridgeState(
  handle: NavbarHandle,
  bridge: NavbarHandleRootBridge,
  state: NavbarHandleBridgeState,
): void {
  navbarHandleInternalBridges.get(handle)?.syncBridgeState(bridge, state)
}

export function dispatchNavbarHandleTriggerPress(
  handle: NavbarHandle,
  trigger: HTMLElement | null,
  event: Event,
  modality: BarOpenInteractionModality,
): void {
  navbarHandleInternalBridges
    .get(handle)
    ?.dispatchTriggerPress(trigger, event, modality)
}

export function dispatchNavbarHandleClosePress(
  handle: NavbarHandle,
  event: Event,
): void {
  navbarHandleInternalBridges.get(handle)?.dispatchClosePress(event)
}

/**
 * Subscribes a React component (`NavbarTrigger` / `NavbarClose`) to a detached
 * `NavbarHandle` via `useSyncExternalStore` with zero scroll re-renders and a
 * deterministic SSR snapshot. Incurs zero allocations when `handle` is `undefined`.
 */
export function useNavbarHandleSnapshot(
  handle: NavbarHandle | undefined,
): NavbarHandleSnapshot {
  return useSyncExternalStore(
    handle !== undefined ? handle.subscribe : noopSubscribe,
    handle !== undefined ? handle.getSnapshot : getUnattachedSnapshot,
    handle !== undefined ? handle.getServerSnapshot : getUnattachedSnapshot,
  )
}
