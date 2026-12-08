import {
  AlertCircleIcon,
  BellIcon,
  CheckCircle2Icon,
  InboxIcon,
  InfoIcon,
  MinusIcon,
  PlusIcon,
  RotateCcwIcon,
  SparklesIcon,
} from "lucide-react"
import { useState } from "react"
import { toast as sonnerToast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Toaster as SonnerToaster } from "@/components/ui/sonner"
import { Spinner } from "@/components/ui/spinner"
import { Toaster as BaseToaster, toast } from "@/components/ui/toast"

import { FamilySection, FamilyShowcaseCard } from "../family-section"
import { getFamilySummary } from "../unified-catalog"

export const INITIAL_PROGRESS_VALUE = 60
const PROGRESS_STEP = 20

export type ProgressAction = "increment" | "decrement" | "complete" | "reset"

export function updateProgressValue(
  current: number,
  action: ProgressAction,
): number {
  switch (action) {
    case "increment":
      return Math.min(100, current + PROGRESS_STEP)
    case "decrement":
      return Math.max(0, current - PROGRESS_STEP)
    case "complete":
      return 100
    case "reset":
      return 0
    default: {
      const _exhaustive: never = action
      return _exhaustive
    }
  }
}

export type BaseToastKind = "default" | "success" | "action"

export function triggerBaseToast(kind: BaseToastKind): string {
  switch (kind) {
    case "default":
      return toast.add({
        title: "Deployment queued",
        description: "Static bundle queued for edge distribution.",
      })
    case "success":
      return toast.add({
        type: "success",
        title: "Registry parity verified",
        description: "All 63 Base UI primitives match across 5 visual styles.",
      })
    case "action": {
      const toastId = toast.add({
        type: "info",
        title: "Style preset updated",
        description: "Preview surfaces now reflect the active design tokens.",
        actionProps: {
          children: "Undo",
          onClick: () => {
            toast.close(toastId)
          },
        },
      })
      return toastId
    }
    default: {
      const _exhaustive: never = kind
      return _exhaustive
    }
  }
}

export type SonnerToastKind = "default" | "success" | "error"

export function triggerSonnerToast(kind: SonnerToastKind): string | number {
  switch (kind) {
    case "default":
      return sonnerToast("Audit scheduled", {
        description: "Accessibility and contrast checks queued for next build.",
      })
    case "success":
      return sonnerToast.success("Style mirror synced", {
        description: "Nova, Vega, Maia, Lyra, and Mira tokens are up to date.",
      })
    case "error":
      return sonnerToast.error("Token parity check failed", {
        description: "Re-run sync:styles to regenerate mirrored CSS tokens.",
      })
    default: {
      const _exhaustive: never = kind
      return _exhaustive
    }
  }
}

function AlertShowcase() {
  return (
    <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-2">
      <Alert>
        <InfoIcon aria-hidden="true" />
        <AlertTitle>Multi-style mirror active</AlertTitle>
        <AlertDescription>
          Switch Nova, Vega, Maia, Lyra, or Mira in the header to inspect live
          alert typography and radius tokens.
        </AlertDescription>
      </Alert>

      <Alert variant="destructive">
        <AlertCircleIcon aria-hidden="true" />
        <AlertTitle>Manifest out of sync</AlertTitle>
        <AlertDescription>
          Run registry sync before verifying changes so schema checks stay
          current.
        </AlertDescription>
      </Alert>
    </div>
  )
}

function EmptyShowcase() {
  const [draftCount, setDraftCount] = useState(0)

  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <InboxIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          {draftCount === 0
            ? "No snapshots recorded yet"
            : `${draftCount} sample ${draftCount === 1 ? "snapshot" : "snapshots"} queued`}
        </EmptyTitle>
        <EmptyDescription>
          {draftCount === 0
            ? "Capture a visual baseline to compare style tokens across releases."
            : "Reset back to the empty state or queue another sample snapshot."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => setDraftCount((count) => count + 1)}
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            Create snapshot
          </Button>
          {draftCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDraftCount(0)}
            >
              <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
              Reset
            </Button>
          )}
        </div>
      </EmptyContent>
    </Empty>
  )
}

function ProgressShowcase() {
  const [value, setValue] = useState(INITIAL_PROGRESS_VALUE)

  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <Progress value={value} className="w-full">
        <ProgressLabel>Style sync progress</ProgressLabel>
        <ProgressValue />
      </Progress>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={value === 0}
          onClick={() =>
            setValue((current) => updateProgressValue(current, "decrement"))
          }
        >
          <MinusIcon aria-hidden="true" data-icon="inline-start" />
          20%
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={value === 100}
          onClick={() =>
            setValue((current) => updateProgressValue(current, "increment"))
          }
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          20%
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={value === 100}
          onClick={() =>
            setValue((current) => updateProgressValue(current, "complete"))
          }
        >
          Complete
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={value === 0}
          onClick={() =>
            setValue((current) => updateProgressValue(current, "reset"))
          }
        >
          <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
          Reset
        </Button>
      </div>
    </div>
  )
}

function SkeletonShowcase() {
  return (
    <div aria-hidden="true" className="flex w-full max-w-sm flex-col gap-4">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3 w-44" />
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
        <Skeleton className="h-20 w-full rounded-md" />
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  )
}

function SpinnerShowcase() {
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-5">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Spinner className="size-3.5" aria-label="Loading small" />
          <span>sm</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Spinner aria-label="Loading default" />
          <span>default</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Spinner className="size-6" aria-label="Loading large" />
          <span>lg</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button type="button" size="sm" disabled>
          <Spinner data-icon="inline-start" />
          Syncing…
        </Button>
        <Button type="button" variant="outline" size="sm" disabled>
          <Spinner data-icon="inline-start" />
          Verifying
        </Button>
      </div>
    </div>
  )
}

function ToastShowcase() {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => triggerBaseToast("default")}
        >
          <BellIcon aria-hidden="true" data-icon="inline-start" />
          Default toast
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => triggerBaseToast("success")}
        >
          <CheckCircle2Icon aria-hidden="true" data-icon="inline-start" />
          Success toast
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => triggerBaseToast("action")}
        >
          <SparklesIcon aria-hidden="true" data-icon="inline-start" />
          Action toast
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Base UI Toast viewport anchored bottom-right.
      </p>
    </div>
  )
}

function SonnerShowcase() {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => triggerSonnerToast("default")}
        >
          <BellIcon aria-hidden="true" data-icon="inline-start" />
          Default Sonner
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => triggerSonnerToast("success")}
        >
          <CheckCircle2Icon aria-hidden="true" data-icon="inline-start" />
          Success Sonner
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => triggerSonnerToast("error")}
        >
          <AlertCircleIcon aria-hidden="true" data-icon="inline-start" />
          Error Sonner
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Sonner viewport anchored bottom-left with live theme sync.
      </p>
    </div>
  )
}

export default function FeedbackFamilyPage() {
  const summary = getFamilySummary("feedback")

  return (
    <div className="flex min-w-0 flex-col gap-8">
      <FamilySection
        id="stock"
        title="Stock shadcn/ui Components"
        count={summary.stockCount}
        description="Official @shadcn Base UI feedback primitives rendered live across all 5 visual styles."
      >
        <FamilyShowcaseCard slug="alert" fullWidth>
          <AlertShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="empty">
          <EmptyShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="progress">
          <ProgressShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="skeleton">
          <SkeletonShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="spinner">
          <SpinnerShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="toast">
          <ToastShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="sonner">
          <SonnerShowcase />
        </FamilyShowcaseCard>
      </FamilySection>

      {/* Base UI Toast renders at bottom-right (stock ToastViewport); Sonner renders at bottom-left so both coexist cleanly. */}
      <BaseToaster />
      <SonnerToaster
        position="bottom-left"
        containerAriaLabel="Sonner notifications"
      />
    </div>
  )
}
