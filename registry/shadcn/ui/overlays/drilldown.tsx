"use client"

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  useDrilldown,
  type UseDrilldownOptions,
  type UseDrilldownResult,
} from "@/hooks/use-drilldown"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
} from "@/lib/react-utils"

interface DrilldownInternalContextValue {
  readonly push: (view: string) => void
  readonly registerView: () => void
  readonly registerBackButton: (node: HTMLButtonElement | null) => () => void
  readonly registerViewElement: (node: HTMLDivElement | null) => () => void
}

const DRILLDOWN_EASING = "cubic-bezier(0.22, 1, 0.36, 1)"
const DRILLDOWN_FORWARD_DURATION_MS = 300
const DRILLDOWN_BACK_DURATION_MS = 260
const DRILLDOWN_REDUCED_MOTION_DURATION_MS = 150
const DRILLDOWN_FORWARD_OFFSET_PX = 24
const DRILLDOWN_BACK_OFFSET_PX = 14
const DRILLDOWN_BACK_SCALE = 0.98
const DRILLDOWN_POINTER_FOCUS_ATTR = "data-drilldown-pointer-focus"
const DRILLDOWN_INACTIVE_ANCESTOR_SELECTOR =
  '[hidden], [inert], [aria-hidden="true"], [data-closed], [data-ending-style]'

const DrilldownContext =
  /*#__PURE__*/ createContext<UseDrilldownResult<string> | null>(null)

const DrilldownInternalContext =
  /*#__PURE__*/ createContext<DrilldownInternalContextValue | null>(null)

function areStacksEqual(
  prev: readonly string[],
  next: readonly string[],
): boolean {
  if (prev.length !== next.length) {
    return false
  }
  for (let i = 0; i < prev.length; i += 1) {
    if (prev[i] !== next[i]) {
      return false
    }
  }
  return true
}

function escapeAttributeValue(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value)
  }
  return value.replace(/["\\]/g, "\\$&")
}

function prefersReducedMotion(element: HTMLElement): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.getComputedStyle === "function" &&
    window
      .getComputedStyle(element)
      .getPropertyValue("--drilldown-reduced-motion")
      .trim() === "1"
  )
}

function isRtlElement(element: HTMLElement): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.getComputedStyle === "function" &&
    window.getComputedStyle(element).direction === "rtl"
  )
}

function isLiveVisibleContainer(element: HTMLElement): boolean {
  if (
    !element.isConnected ||
    element.closest(DRILLDOWN_INACTIVE_ANCESTOR_SELECTOR) !== null
  ) {
    return false
  }
  return (
    typeof element.checkVisibility !== "function" ||
    element.checkVisibility({ visibilityProperty: true }) !== false
  )
}

function focusElementSafely(element: HTMLElement): void {
  try {
    element.focus({ preventScroll: true })
  } catch {
    element.focus()
  }
}

function ChevronLeftIcon({ className }: { readonly className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        "size-3.5 shrink-0 transition-transform duration-150 ease-out rtl:rotate-180 [@media(hover:hover)_and_(pointer:fine)]:group-hover/drilldown-back:-translate-x-0.5 rtl:[@media(hover:hover)_and_(pointer:fine)]:group-hover/drilldown-back:translate-x-0.5",
        className,
      )}
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  )
}

function ChevronRightIcon({ className }: { readonly className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        "size-4 shrink-0 text-muted-foreground/75 transition-transform duration-150 ease-out rtl:rotate-180 [@media(hover:hover)_and_(pointer:fine)]:group-hover/drilldown-trigger:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover/drilldown-trigger:text-foreground rtl:[@media(hover:hover)_and_(pointer:fine)]:group-hover/drilldown-trigger:-translate-x-0.5",
        className,
      )}
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  )
}

/**
 * Reads the active `useDrilldown` controller from the nearest enclosing
 * `<Drilldown>` provider.
 */
export function useDrilldownContext(): UseDrilldownResult<string> {
  return useRequiredContext(
    DrilldownContext,
    "useDrilldownContext",
    "<Drilldown>",
  )
}

export type DrilldownFocusResolver = (
  reason: "forward" | "reset",
) => HTMLElement | null | undefined

interface DrilldownBaseProps extends Omit<ComponentProps<"div">, "children"> {
  /**
   * Optional custom focus resolver invoked after forward transitions or
   * programmatic `reset()` inside a live container. Return `null` or
   * `undefined` to fall back to `<DrilldownBack>` or the active `<DrilldownView>`.
   */
  readonly resolveFocus?: DrilldownFocusResolver | undefined
  readonly children?: ReactNode | undefined
}

type DrilldownControllerVariantProps<TView extends string = string> =
  | ({
      /**
       * Optional external controller returned by `useDrilldown()`. When omitted,
       * `<Drilldown>` creates and manages an internal controller for standalone or
       * inline usage.
       */
      readonly controller?: undefined
    } & UseDrilldownOptions<TView>)
  | {
      /**
       * Optional external controller returned by `useDrilldown()`. When omitted,
       * `<Drilldown>` creates and manages an internal controller for standalone or
       * inline usage.
       */
      readonly controller: UseDrilldownResult<TView>
      readonly defaultView?: never
      readonly stack?: never
      readonly onStackChange?: never
      readonly resetOnClose?: never
    }

export type DrilldownProps<TView extends string = string> = DrilldownBaseProps &
  DrilldownControllerVariantProps<TView>

interface DrilldownMotionRefs {
  readonly measuredHeight: { current: number }
  readonly isHeightAnimating: { current: boolean }
  readonly heightAnim: { current: Animation | null }
  readonly viewAnim: { current: Animation | null }
}

function cancelDrilldownAnimations(
  rootEl: HTMLDivElement | null,
  refs: DrilldownMotionRefs,
): void {
  if (refs.heightAnim.current !== null) {
    refs.heightAnim.current.cancel()
    refs.heightAnim.current = null
  }
  refs.isHeightAnimating.current = false
  if (refs.viewAnim.current !== null) {
    refs.viewAnim.current.cancel()
    refs.viewAnim.current = null
  }
  if (rootEl !== null) {
    rootEl.style.overflow = ""
    refs.measuredHeight.current = rootEl.offsetHeight
  }
}

function animateDrilldownTransition(
  rootEl: HTMLDivElement | null,
  viewEl: HTMLElement | null,
  direction: "forward" | "back",
  refs: DrilldownMotionRefs,
): void {
  if (rootEl === null) {
    return
  }

  const reduced = prefersReducedMotion(rootEl)
  const duration = reduced
    ? DRILLDOWN_REDUCED_MOTION_DURATION_MS
    : direction === "forward"
      ? DRILLDOWN_FORWARD_DURATION_MS
      : DRILLDOWN_BACK_DURATION_MS

  let prevHeight = refs.measuredHeight.current
  if (refs.heightAnim.current !== null) {
    prevHeight = rootEl.offsetHeight
    refs.heightAnim.current.cancel()
    refs.heightAnim.current = null
    refs.isHeightAnimating.current = false
    rootEl.style.overflow = ""
  }

  const nextHeight = rootEl.offsetHeight
  refs.measuredHeight.current = nextHeight

  if (
    !reduced &&
    prevHeight > 0 &&
    nextHeight > 0 &&
    Math.abs(prevHeight - nextHeight) > 1 &&
    typeof rootEl.animate === "function"
  ) {
    rootEl.style.overflow = "clip"
    refs.isHeightAnimating.current = true
    const heightAnim = rootEl.animate(
      [{ height: `${prevHeight}px` }, { height: `${nextHeight}px` }],
      { duration, easing: DRILLDOWN_EASING },
    )
    refs.heightAnim.current = heightAnim
    const finishHeight = () => {
      if (refs.heightAnim.current !== heightAnim) {
        return
      }
      refs.heightAnim.current = null
      refs.isHeightAnimating.current = false
      rootEl.style.overflow = ""
      refs.measuredHeight.current = rootEl.offsetHeight
    }
    heightAnim.addEventListener("finish", finishHeight, { once: true })
    heightAnim.addEventListener("cancel", finishHeight, { once: true })
  }

  if (refs.viewAnim.current !== null) {
    refs.viewAnim.current.cancel()
    refs.viewAnim.current = null
  }

  if (viewEl === null || typeof viewEl.animate !== "function") {
    return
  }

  const rtlSign = isRtlElement(rootEl) ? -1 : 1
  const keyframes: Keyframe[] = reduced
    ? [{ opacity: 0 }, { opacity: 1 }]
    : direction === "forward"
      ? [
          {
            opacity: 0,
            transform: `translate3d(${rtlSign * DRILLDOWN_FORWARD_OFFSET_PX}px, 0, 0)`,
          },
          { opacity: 1, transform: "translate3d(0, 0, 0)" },
        ]
      : [
          {
            opacity: 0,
            transform: `translate3d(${-rtlSign * DRILLDOWN_BACK_OFFSET_PX}px, 0, 0) scale(${DRILLDOWN_BACK_SCALE})`,
          },
          { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
        ]

  const viewAnim = viewEl.animate(keyframes, {
    duration,
    easing: DRILLDOWN_EASING,
  })
  refs.viewAnim.current = viewAnim
  const clearViewAnim = () => {
    if (refs.viewAnim.current === viewAnim) {
      refs.viewAnim.current = null
    }
  }
  viewAnim.addEventListener("finish", clearViewAnim, { once: true })
  viewAnim.addEventListener("cancel", clearViewAnim, { once: true })
}

interface DrilldownRootProps<
  TView extends string = string,
> extends DrilldownBaseProps {
  readonly controller: UseDrilldownResult<TView>
}

function DrilldownRoot<TView extends string = string>({
  controller: rawController,
  resolveFocus,
  className,
  children,
  onPointerDownCapture,
  onClickCapture,
  onKeyDownCapture,
  onFocusCapture,
  onBlurCapture,
  ref,
  ...props
}: DrilldownRootProps<TView>) {
  const rawPush = rawController.push
  const pushView = useCallback(
    (view: string) => {
      rawPush(view as TView)
    },
    [rawPush],
  )
  const activeController = useMemo<UseDrilldownResult<string>>(
    () => ({
      ...rawController,
      push: pushView,
    }),
    [pushView, rawController],
  )

  const rootRef = useRef<HTMLDivElement | null>(null)
  const backButtonRef = useRef<HTMLButtonElement | null>(null)
  const viewElementRef = useRef<HTMLDivElement | null>(null)
  const hasManagedViewRef = useRef(false)
  const lastRetreatedStackRef = useRef<readonly string[] | null>(null)
  const prevStackRef = useRef<readonly string[] | null>(null)
  const lastNavModalityRef = useRef<"pointer" | "keyboard">("keyboard")
  const pointerNavTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hadFocusWithinRef = useRef(false)
  const pointerFocusCleanupRef = useRef<(() => void) | null>(null)
  const measuredHeightRef = useRef<number>(0)
  const isHeightAnimatingRef = useRef<boolean>(false)
  const heightAnimRef = useRef<Animation | null>(null)
  const viewAnimRef = useRef<Animation | null>(null)
  const resolveFocusRef = useRef(resolveFocus)
  const mergedRootRef = useMergedRefs<HTMLDivElement>(rootRef, ref)

  useIsomorphicLayoutEffect(() => {
    resolveFocusRef.current = resolveFocus
  })

  const clearPointerFocusMarker = useCallback(() => {
    const cleanup = pointerFocusCleanupRef.current
    if (cleanup !== null) {
      pointerFocusCleanupRef.current = null
      cleanup()
    }
  }, [])

  const cancelPointerNavTimer = useCallback(() => {
    if (pointerNavTimerRef.current !== null) {
      clearTimeout(pointerNavTimerRef.current)
      pointerNavTimerRef.current = null
    }
  }, [])

  const markPointerNav = useCallback(() => {
    lastNavModalityRef.current = "pointer"
    cancelPointerNavTimer()
    // Reset in a macrotask so React 19's click flush (microtask or
    // MessageChannel) reads "pointer" first, while non-navigating clicks and
    // drag-outs revert to "keyboard" before any subsequent Escape/CloseWatcher.
    pointerNavTimerRef.current = setTimeout(() => {
      pointerNavTimerRef.current = null
      lastNavModalityRef.current = "keyboard"
    }, 0)
  }, [cancelPointerNavTimer])

  const focusWithModality = useCallback(
    (target: HTMLElement) => {
      clearPointerFocusMarker()
      cancelPointerNavTimer()
      const viaPointer = lastNavModalityRef.current === "pointer"
      lastNavModalityRef.current = "keyboard"
      if (viaPointer) {
        target.setAttribute(DRILLDOWN_POINTER_FOCUS_ATTR, "")
        const handleBlur = () => {
          cleanup()
        }
        const cleanup = () => {
          target.removeAttribute(DRILLDOWN_POINTER_FOCUS_ATTR)
          target.removeEventListener("blur", handleBlur)
          if (pointerFocusCleanupRef.current === cleanup) {
            pointerFocusCleanupRef.current = null
          }
        }
        pointerFocusCleanupRef.current = cleanup
        target.addEventListener("blur", handleBlur, { once: true })
      }
      focusElementSafely(target)
    },
    [cancelPointerNavTimer, clearPointerFocusMarker],
  )

  const registerView = useCallback(() => {
    hasManagedViewRef.current = true
  }, [])

  const registerBackButton = useCallback((node: HTMLButtonElement | null) => {
    backButtonRef.current = node
    return () => {
      if (backButtonRef.current === node) {
        backButtonRef.current = null
      }
    }
  }, [])

  const registerViewElement = useCallback((node: HTMLDivElement | null) => {
    viewElementRef.current = node
    return () => {
      if (viewElementRef.current === node) {
        viewElementRef.current = null
      }
    }
  }, [])

  const internalContextValue = useMemo<DrilldownInternalContextValue>(
    () => ({
      push: pushView,
      registerView,
      registerBackButton,
      registerViewElement,
    }),
    [pushView, registerBackButton, registerView, registerViewElement],
  )

  const activeStack = activeController.stack
  const activeDirection = activeController.direction
  const activeLastPoppedView = activeController.lastPoppedView

  useIsomorphicLayoutEffect(() => {
    const rootEl = rootRef.current
    let observer: ResizeObserver | null = null
    if (rootEl !== null) {
      measuredHeightRef.current = rootEl.offsetHeight
      if (typeof ResizeObserver === "function") {
        observer = new ResizeObserver(() => {
          if (!isHeightAnimatingRef.current && rootRef.current !== null) {
            measuredHeightRef.current = rootRef.current.offsetHeight
          }
        })
        observer.observe(rootEl)
      }
    }
    return () => {
      observer?.disconnect()
      cancelPointerNavTimer()
      clearPointerFocusMarker()
      heightAnimRef.current?.cancel()
      viewAnimRef.current?.cancel()
    }
  }, [cancelPointerNavTimer, clearPointerFocusMarker])

  useIsomorphicLayoutEffect(() => {
    const prevStack = prevStackRef.current
    prevStackRef.current = activeStack
    if (prevStack === null || areStacksEqual(prevStack, activeStack)) {
      return
    }

    const motionRefs: DrilldownMotionRefs = {
      measuredHeight: measuredHeightRef,
      isHeightAnimating: isHeightAnimatingRef,
      heightAnim: heightAnimRef,
      viewAnim: viewAnimRef,
    }

    if (activeDirection === "idle") {
      const rootEl = rootRef.current
      cancelDrilldownAnimations(rootEl, motionRefs)
      if (rootEl !== null) {
        const doc = rootEl.ownerDocument
        const activeEl = doc.activeElement
        const focusDropped =
          activeEl === null ||
          activeEl === doc.body ||
          activeEl === doc.documentElement
        if (
          hadFocusWithinRef.current &&
          focusDropped &&
          isLiveVisibleContainer(rootEl)
        ) {
          const customTarget = resolveFocusRef.current?.("reset")
          const target =
            customTarget != null && customTarget.isConnected
              ? customTarget
              : viewElementRef.current
          if (target !== null && target.isConnected) {
            focusWithModality(target)
            return
          }
        }
        if (!rootEl.contains(activeEl)) {
          hadFocusWithinRef.current = false
        }
      }
      return
    }

    const rootEl = rootRef.current
    if (rootEl === null || !isLiveVisibleContainer(rootEl)) {
      return
    }

    animateDrilldownTransition(
      rootEl,
      viewElementRef.current,
      activeDirection,
      motionRefs,
    )

    if (activeDirection === "forward") {
      const customTarget = resolveFocusRef.current?.("forward")
      if (customTarget != null && customTarget.isConnected) {
        focusWithModality(customTarget)
        return
      }
      const backBtn = backButtonRef.current
      if (backBtn !== null && backBtn.isConnected) {
        focusWithModality(backBtn)
        return
      }
      const viewEl = viewElementRef.current
      if (viewEl !== null && viewEl.isConnected) {
        focusWithModality(viewEl)
      }
      return
    }

    const poppedView = activeLastPoppedView ?? prevStack[activeStack.length]
    if (poppedView !== undefined) {
      const escaped = escapeAttributeValue(poppedView)
      const fallbackTrigger = rootEl.querySelector<HTMLElement>(
        `[data-drilldown-trigger-to="${escaped}"]`,
      )
      if (fallbackTrigger !== null && fallbackTrigger.isConnected) {
        focusWithModality(fallbackTrigger)
        return
      }
    }
    const viewEl = viewElementRef.current
    if (viewEl !== null && viewEl.isConnected) {
      focusWithModality(viewEl)
    }
  }, [activeDirection, activeLastPoppedView, activeStack, focusWithModality])

  useEffect(() => {
    if (
      viewElementRef.current !== null ||
      !activeController.canGoBack ||
      !hasManagedViewRef.current
    ) {
      lastRetreatedStackRef.current = null
      return
    }
    if (
      lastRetreatedStackRef.current !== null &&
      areStacksEqual(lastRetreatedStackRef.current, activeStack)
    ) {
      return
    }
    lastRetreatedStackRef.current = activeStack
    activeController.pop()
  })

  return (
    <DrilldownContext value={activeController}>
      <DrilldownInternalContext value={internalContextValue}>
        <div
          ref={mergedRootRef}
          data-slot="drilldown"
          data-view={activeController.currentView}
          data-depth={activeController.depth}
          data-direction={activeController.direction}
          className={cn(
            "relative -m-1 flex min-h-0 flex-col overflow-x-clip p-1 motion-reduce:[--drilldown-reduced-motion:1]",
            className,
          )}
          onPointerDownCapture={(event) => {
            markPointerNav()
            onPointerDownCapture?.(event)
          }}
          onClickCapture={(event) => {
            const nativeEvent = event.nativeEvent
            const isPointerClick =
              event.detail > 0 ||
              ("pointerType" in nativeEvent &&
                typeof nativeEvent.pointerType === "string" &&
                nativeEvent.pointerType.length > 0)
            if (isPointerClick) {
              markPointerNav()
            }
            onClickCapture?.(event)
          }}
          onKeyDownCapture={(event) => {
            cancelPointerNavTimer()
            lastNavModalityRef.current = "keyboard"
            clearPointerFocusMarker()
            onKeyDownCapture?.(event)
          }}
          onFocusCapture={(event) => {
            hadFocusWithinRef.current = true
            onFocusCapture?.(event)
          }}
          onBlurCapture={(event) => {
            const nextTarget = event.relatedTarget
            if (
              !(nextTarget instanceof Node) ||
              !event.currentTarget.contains(nextTarget)
            ) {
              hadFocusWithinRef.current = false
            }
            onBlurCapture?.(event)
          }}
          {...props}
        >
          {children}
        </div>
      </DrilldownInternalContext>
    </DrilldownContext>
  )
}

interface DrilldownUncontrolledProps<TView extends string = string>
  extends DrilldownBaseProps, UseDrilldownOptions<TView> {}

function DrilldownUncontrolled<TView extends string = string>({
  defaultView,
  stack,
  onStackChange,
  resetOnClose,
  ...rootProps
}: DrilldownUncontrolledProps<TView>) {
  const controller = useDrilldown<TView>({
    defaultView,
    stack,
    onStackChange,
    resetOnClose,
  })
  return <DrilldownRoot controller={controller} {...rootProps} />
}

/**
 * Overlay-agnostic multi-level drilldown container. Composes cleanly inside
 * stock `<DialogContent>`, `<SheetContent>`, `<DrawerContent>`, `<Adaptive>`,
 * or inline inside a `<Card>` with zero overlay primitive dependencies.
 */
export function Drilldown<TView extends string = string>(
  props: DrilldownProps<TView>,
) {
  if (props.controller !== undefined) {
    const {
      controller,
      defaultView: _defaultView,
      stack: _stack,
      onStackChange: _onStackChange,
      resetOnClose: _resetOnClose,
      ...rootProps
    } = props
    return <DrilldownRoot controller={controller} {...rootProps} />
  }
  const {
    controller: _controller,
    defaultView,
    stack,
    onStackChange,
    resetOnClose,
    ...rootProps
  } = props
  return (
    <DrilldownUncontrolled
      defaultView={defaultView}
      stack={stack}
      onStackChange={onStackChange}
      resetOnClose={resetOnClose}
      {...rootProps}
    />
  )
}

export interface DrilldownViewProps extends Omit<
  ComponentProps<"div">,
  "title"
> {
  /** Unique identifier matching entries in the drilldown stack. */
  readonly id: string
  /** Optional view title rendered in the built-in header. */
  readonly title?: ReactNode | undefined
  /** Optional description rendered beneath `title` in the built-in header. */
  readonly description?: ReactNode | undefined
  /** Accessible label for the built-in `<DrilldownBack>` button. Defaults to `"Back"`. */
  readonly backLabel?: string | undefined
  /** Controls whether the built-in header renders when `title` is provided. Defaults to `true`. */
  readonly showHeader?: boolean | undefined
  /**
   * Keeps inactive ancestor views mounted via `display: contents` while their
   * `id` remains in `controller.stack` so nested-tree callers preserve child
   * state without remounting. Defaults to `false`.
   */
  readonly nested?: boolean | undefined
}

export function DrilldownView({
  id,
  title,
  description,
  backLabel = "Back",
  showHeader = true,
  nested = false,
  className,
  children,
  ref,
  ...props
}: DrilldownViewProps) {
  const controller = useDrilldownContext()
  const internal = useRequiredContext(
    DrilldownInternalContext,
    "DrilldownView",
    "<Drilldown>",
  )
  const isActive = controller.currentView === id

  const viewNodeRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs<HTMLDivElement>(viewNodeRef, ref)

  useIsomorphicLayoutEffect(() => {
    internal.registerView()
  }, [internal])

  useIsomorphicLayoutEffect(() => {
    if (!isActive) {
      return
    }
    return internal.registerViewElement(viewNodeRef.current)
  }, [internal, isActive])

  if (!isActive) {
    if (nested && controller.stack.includes(id)) {
      return (
        <div ref={mergedRef} className="contents">
          {null}
          {children}
        </div>
      )
    }
    return null
  }

  const renderAutoHeader = showHeader && title !== undefined

  return (
    <div
      ref={mergedRef}
      tabIndex={-1}
      data-slot="drilldown-view"
      data-view={id}
      data-depth={controller.depth}
      data-direction={controller.direction}
      className={cn("flex min-h-0 flex-col gap-2 outline-none", className)}
      {...props}
    >
      {renderAutoHeader ? (
        <DrilldownHeader>
          {controller.depth > 0 ? (
            <>
              <DrilldownBack>{backLabel}</DrilldownBack>
              <span
                aria-hidden="true"
                className="h-4 w-px shrink-0 bg-border/70"
              />
            </>
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col">
            <DrilldownTitle>{title}</DrilldownTitle>
            {description !== undefined ? (
              <DrilldownDescription>{description}</DrilldownDescription>
            ) : null}
          </div>
        </DrilldownHeader>
      ) : null}
      {children}
    </div>
  )
}

export type DrilldownHeaderProps = ComponentProps<"div">

export function DrilldownHeader({ className, ...props }: DrilldownHeaderProps) {
  return (
    <div
      data-slot="drilldown-header"
      className={cn(
        "@container/drilldown flex shrink-0 items-center gap-2 border-b border-border/60 pt-0.5 pb-2",
        className,
      )}
      {...props}
    />
  )
}

export interface DrilldownBackProps extends ComponentProps<typeof Button> {
  /** Visible and accessible label when `children` is omitted. Defaults to `"Back"`. */
  readonly label?: string | undefined
}

export function DrilldownBack({
  label = "Back",
  variant = "ghost",
  size = "sm",
  disabled,
  className,
  children,
  onClick,
  ref,
  ...props
}: DrilldownBackProps) {
  const controller = useDrilldownContext()
  const internal = useRequiredContext(
    DrilldownInternalContext,
    "DrilldownBack",
    "<Drilldown>",
  )

  const attachBackRef = useCallback(
    (node: HTMLButtonElement | null) => internal.registerBackButton(node),
    [internal],
  )
  const mergedRef = useMergedRefs<HTMLButtonElement>(attachBackRef, ref)

  return (
    <Button
      ref={mergedRef}
      variant={variant}
      size={size}
      disabled={disabled ?? !controller.canGoBack}
      data-slot="drilldown-back"
      data-adaptive-focus={
        props.id || props.name
          ? undefined
          : `drilldown-back:${controller.currentView}`
      }
      className={cn(
        "group/drilldown-back h-auto min-h-11 min-w-11 shrink-0 gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground active:scale-97 focus-visible:border-ring/80 focus-visible:ring-2 focus-visible:ring-ring/50 data-[drilldown-pointer-focus]:border-transparent data-[drilldown-pointer-focus]:ring-0",
        className,
      )}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) {
          return
        }
        controller.requestBack({
          reason: "close-press",
          event: event.nativeEvent,
          trigger: event.currentTarget,
        })
      }}
      {...props}
    >
      <ChevronLeftIcon />
      <span>{children ?? label}</span>
    </Button>
  )
}

export type DrilldownTitleProps = ComponentProps<"div">

export function DrilldownTitle({ className, ...props }: DrilldownTitleProps) {
  return (
    <div
      data-slot="drilldown-title"
      className={cn(
        "min-w-0 truncate @max-[24rem]/drilldown:wrap-anywhere @max-[24rem]/drilldown:whitespace-normal font-heading text-sm font-medium tracking-tight text-foreground",
        className,
      )}
      {...props}
    />
  )
}

export type DrilldownDescriptionProps = ComponentProps<"p">

export function DrilldownDescription({
  className,
  ...props
}: DrilldownDescriptionProps) {
  return (
    <p
      data-slot="drilldown-description"
      className={cn(
        "truncate @max-[24rem]/drilldown:wrap-anywhere @max-[24rem]/drilldown:whitespace-normal text-xs text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

export interface DrilldownTriggerProps extends ComponentProps<typeof Button> {
  /** Target view identifier pushed onto the drilldown stack on press. */
  readonly to: string
  /** Whether to display the trailing RTL-aware chevron indicator. Defaults to `true`. */
  readonly showChevron?: boolean | undefined
}

export function DrilldownTrigger({
  to,
  showChevron = true,
  variant = "ghost",
  size = "default",
  className,
  children,
  onClick,
  ...props
}: DrilldownTriggerProps) {
  const internal = useRequiredContext(
    DrilldownInternalContext,
    "DrilldownTrigger",
    "<Drilldown>",
  )

  return (
    <Button
      variant={variant}
      size={size}
      data-slot="drilldown-trigger"
      data-drilldown-trigger-to={to}
      data-adaptive-focus={
        props.id || props.name ? undefined : `drilldown-trigger:${to}`
      }
      className={cn(
        "group/drilldown-trigger h-auto min-h-11 w-full justify-between gap-2.5 rounded-md px-3 py-2 text-start text-sm font-normal active:scale-98 focus-visible:border-ring/80 focus-visible:ring-2 focus-visible:ring-ring/50 data-[drilldown-pointer-focus]:border-transparent data-[drilldown-pointer-focus]:ring-0",
        className,
      )}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) {
          return
        }
        internal.push(to)
      }}
      {...props}
    >
      <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-start">
        {children}
      </span>
      {showChevron ? <ChevronRightIcon /> : null}
    </Button>
  )
}
