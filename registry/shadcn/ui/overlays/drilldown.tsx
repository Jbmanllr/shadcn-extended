"use client"

import {
  createContext,
  useCallback,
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
    window.getComputedStyle(element).transitionProperty === "none"
  )
}

function isRtlElement(element: HTMLElement): boolean {
  return (
    typeof window !== "undefined" &&
    window.getComputedStyle(element).direction === "rtl"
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

export interface DrilldownProps<TView extends string = string>
  extends Omit<ComponentProps<"div">, "children">, UseDrilldownOptions<TView> {
  /**
   * Optional external controller returned by `useDrilldown()`. When omitted,
   * `<Drilldown>` creates and manages an internal controller for standalone or
   * inline usage.
   */
  readonly controller?: UseDrilldownResult<TView> | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Overlay-agnostic multi-level drilldown container. Composes cleanly inside
 * stock `<DialogContent>`, `<SheetContent>`, `<DrawerContent>`, `<Adaptive>`,
 * or inline inside a `<Card>` with zero overlay primitive dependencies.
 */
interface DrilldownMotionRefs {
  readonly measuredHeight: { current: number }
  readonly isHeightAnimating: { current: boolean }
  readonly heightAnim: { current: Animation | null }
  readonly viewAnim: { current: Animation | null }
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
    prevHeight = rootEl.getBoundingClientRect().height
    refs.heightAnim.current.cancel()
    refs.heightAnim.current = null
    refs.isHeightAnimating.current = false
    rootEl.style.overflow = ""
  }

  const nextHeight = rootEl.getBoundingClientRect().height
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
      refs.measuredHeight.current = rootEl.getBoundingClientRect().height
    }
    heightAnim.addEventListener("finish", finishHeight, { once: true })
    heightAnim.addEventListener("cancel", finishHeight, { once: true })
  }

  if (refs.viewAnim.current !== null) {
    refs.viewAnim.current.cancel()
    refs.viewAnim.current = null
  }

  const animTarget =
    viewEl ?? rootEl.querySelector<HTMLElement>("[data-drilldown-panel]")
  if (animTarget === null || typeof animTarget.animate !== "function") {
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

  const viewAnim = animTarget.animate(keyframes, {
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

export function Drilldown<TView extends string = string>({
  controller,
  defaultView,
  stack,
  onStackChange,
  resetOnClose,
  className,
  children,
  onPointerDownCapture,
  onKeyDownCapture,
  ref,
  ...props
}: DrilldownProps<TView>) {
  const internalController = useDrilldown<TView>({
    defaultView,
    stack,
    onStackChange,
    resetOnClose,
  })
  const rawController = controller ?? internalController
  const pushView = useCallback(
    (view: string, triggerElement?: HTMLElement | null) => {
      rawController.push(view as TView, triggerElement)
    },
    [rawController],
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
  const prevStackRef = useRef<readonly string[] | null>(null)
  const lastNavModalityRef = useRef<"pointer" | "keyboard">("keyboard")
  const pointerFocusedElRef = useRef<HTMLElement | null>(null)
  const measuredHeightRef = useRef<number>(0)
  const isHeightAnimatingRef = useRef<boolean>(false)
  const heightAnimRef = useRef<Animation | null>(null)
  const viewAnimRef = useRef<Animation | null>(null)
  const mergedRootRef = useMergedRefs<HTMLDivElement>(rootRef, ref)

  const clearPointerFocusMarker = useCallback(() => {
    const prev = pointerFocusedElRef.current
    if (prev !== null) {
      prev.removeAttribute(DRILLDOWN_POINTER_FOCUS_ATTR)
      pointerFocusedElRef.current = null
    }
  }, [])

  const focusWithModality = useCallback(
    (target: HTMLElement) => {
      clearPointerFocusMarker()
      const viaPointer = lastNavModalityRef.current === "pointer"
      lastNavModalityRef.current = "keyboard"
      if (viaPointer) {
        target.setAttribute(DRILLDOWN_POINTER_FOCUS_ATTR, "")
        pointerFocusedElRef.current = target
        target.addEventListener(
          "blur",
          () => {
            target.removeAttribute(DRILLDOWN_POINTER_FOCUS_ATTR)
            if (pointerFocusedElRef.current === target) {
              pointerFocusedElRef.current = null
            }
          },
          { once: true },
        )
      }
      focusElementSafely(target)
    },
    [clearPointerFocusMarker],
  )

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
      registerBackButton,
      registerViewElement,
    }),
    [registerBackButton, registerViewElement],
  )

  const activeStack = activeController.stack
  const activeDirection = activeController.direction
  const consumeReturnFocusElement = activeController.consumeReturnFocusElement

  useIsomorphicLayoutEffect(() => {
    const rootEl = rootRef.current
    if (rootEl === null) {
      return
    }
    measuredHeightRef.current = rootEl.getBoundingClientRect().height
    if (typeof ResizeObserver !== "function") {
      return
    }
    const observer = new ResizeObserver(() => {
      if (!isHeightAnimatingRef.current && rootRef.current !== null) {
        measuredHeightRef.current =
          rootRef.current.getBoundingClientRect().height
      }
    })
    observer.observe(rootEl)
    return () => {
      observer.disconnect()
      heightAnimRef.current?.cancel()
      viewAnimRef.current?.cancel()
    }
  }, [])

  useIsomorphicLayoutEffect(() => {
    const prevStack = prevStackRef.current
    prevStackRef.current = activeStack
    if (prevStack === null || areStacksEqual(prevStack, activeStack)) {
      return
    }

    if (activeDirection === "forward" || activeDirection === "back") {
      animateDrilldownTransition(
        rootRef.current,
        viewElementRef.current,
        activeDirection,
        {
          measuredHeight: measuredHeightRef,
          isHeightAnimating: isHeightAnimatingRef,
          heightAnim: heightAnimRef,
          viewAnim: viewAnimRef,
        },
      )
    }

    if (activeDirection === "forward") {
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

    if (activeDirection === "back") {
      const poppedView = prevStack[activeStack.length]
      const savedTrigger = consumeReturnFocusElement()
      if (savedTrigger !== null && savedTrigger.isConnected) {
        focusWithModality(savedTrigger)
        return
      }
      if (poppedView !== undefined && rootRef.current !== null) {
        const escaped = escapeAttributeValue(poppedView)
        const fallbackTrigger = rootRef.current.querySelector<HTMLElement>(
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
    }
  }, [
    activeDirection,
    activeStack,
    consumeReturnFocusElement,
    focusWithModality,
  ])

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
            "relative -m-1 flex min-h-0 flex-col overflow-x-clip p-1 transition-opacity motion-reduce:transition-none",
            className,
          )}
          onPointerDownCapture={(event) => {
            lastNavModalityRef.current = "pointer"
            onPointerDownCapture?.(event)
          }}
          onKeyDownCapture={(event) => {
            lastNavModalityRef.current = "keyboard"
            clearPointerFocusMarker()
            onKeyDownCapture?.(event)
          }}
          {...props}
        >
          {children}
        </div>
      </DrilldownInternalContext>
    </DrilldownContext>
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
}

export function DrilldownView({
  id,
  title,
  description,
  backLabel = "Back",
  showHeader = true,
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

  const attachViewRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!isActive) {
        return
      }
      return internal.registerViewElement(node)
    },
    [internal, isActive],
  )
  const mergedRef = useMergedRefs<HTMLDivElement>(attachViewRef, ref)

  if (!isActive) {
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
              <DrilldownBack data-adaptive-focus={`drilldown-back:${id}`}>
                {backLabel}
              </DrilldownBack>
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
  type = "button",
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
      type={type}
      variant={variant}
      size={size}
      disabled={disabled ?? !controller.canGoBack}
      data-slot="drilldown-back"
      className={cn(
        "group/drilldown-back h-auto min-h-11 min-w-11 shrink-0 gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground active:scale-97 focus-visible:border-ring/80 focus-visible:ring-2 focus-visible:ring-ring/50 data-[drilldown-pointer-focus]:border-transparent data-[drilldown-pointer-focus]:ring-0",
        className,
      )}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) {
          return
        }
        controller.pop()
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
  type = "button",
  className,
  children,
  onClick,
  ...props
}: DrilldownTriggerProps) {
  const controller = useDrilldownContext()

  return (
    <Button
      type={type}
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
        controller.push(to, event.currentTarget)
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
