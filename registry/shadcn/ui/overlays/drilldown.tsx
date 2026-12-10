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

const DrilldownContext = createContext<UseDrilldownResult<string> | null>(null)
DrilldownContext.displayName = "<Drilldown>"

const DrilldownInternalContext =
  createContext<DrilldownInternalContextValue | null>(null)
DrilldownInternalContext.displayName = "<Drilldown>"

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
      className={cn("size-4 shrink-0 rtl:rotate-180", className)}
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
        "size-4 shrink-0 text-muted-foreground rtl:rotate-180",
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
export function Drilldown<TView extends string = string>({
  controller,
  defaultView,
  stack,
  onStackChange,
  resetOnClose,
  className,
  children,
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
  const mergedRootRef = useMergedRefs<HTMLDivElement>(rootRef, ref)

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
    const prevStack = prevStackRef.current
    prevStackRef.current = activeStack
    if (prevStack === null || areStacksEqual(prevStack, activeStack)) {
      return
    }

    if (activeDirection === "forward") {
      const backBtn = backButtonRef.current
      if (backBtn !== null && backBtn.isConnected) {
        backBtn.focus()
        return
      }
      const viewEl = viewElementRef.current
      if (viewEl !== null && viewEl.isConnected) {
        viewEl.focus()
      }
      return
    }

    if (activeDirection === "back") {
      const poppedView = prevStack[activeStack.length]
      const savedTrigger = consumeReturnFocusElement()
      if (savedTrigger !== null && savedTrigger.isConnected) {
        savedTrigger.focus()
        return
      }
      if (poppedView !== undefined && rootRef.current !== null) {
        const escaped = escapeAttributeValue(poppedView)
        const fallbackTrigger = rootRef.current.querySelector<HTMLElement>(
          `[data-drilldown-trigger-to="${escaped}"]`,
        )
        if (fallbackTrigger !== null && fallbackTrigger.isConnected) {
          fallbackTrigger.focus()
          return
        }
      }
      const viewEl = viewElementRef.current
      if (viewEl !== null && viewEl.isConnected) {
        viewEl.focus()
      }
    }
  }, [activeDirection, activeStack, consumeReturnFocusElement])

  return (
    <DrilldownContext value={activeController}>
      <DrilldownInternalContext value={internalContextValue}>
        <div
          ref={mergedRootRef}
          data-slot="drilldown"
          data-view={activeController.currentView}
          data-depth={activeController.depth}
          data-direction={activeController.direction}
          className={cn("relative flex min-h-0 flex-col", className)}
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
  /** Optional view title rendered in the built-in sticky header. */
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
            <DrilldownBack>{backLabel}</DrilldownBack>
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
        "sticky top-0 z-10 flex shrink-0 items-center gap-2 border-b border-border bg-background/95 pb-2 supports-backdrop-filter:backdrop-blur-xs",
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
      className={cn("min-h-11 min-w-11 shrink-0 gap-1 px-2", className)}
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
        "min-w-0 truncate font-heading text-sm font-medium text-foreground",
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
      className={cn("text-xs text-muted-foreground", className)}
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
      className={cn("min-h-11 w-full justify-between gap-2 px-3", className)}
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
